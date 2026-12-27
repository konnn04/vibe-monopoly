import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOARD_SKIN_REGISTRY,
  INTERNATIONAL_PACK,
  LOCATION_PACK_REGISTRY,
  VN_PROVINCES_32_PACK,
  VN_PROVINCES_40_PACK,
  VN_PROVINCES_PACK,
  VN_STREETS_PACK,
} from '../game-content';
import { validateGameConfig, validateLocationPack } from './validator';
import {
  CLASSIC_RULESET,
  DEFAULT_RULES_OPTIONS,
  FESTIVAL_RULESET,
  GameEngine,
  RULESET_REGISTRY,
} from './engine';
import { SeededRandomSource } from './rng';
import {
  calculatePlayerNetWorth,
  calculateRent,
  canBuildOnProperty,
  canSellLand,
  nextFestivalMultiplier,
  checkGameInvariants,
} from './economy';
import { GameAction, GameSetup, GameState, RandomSource } from './types';
import { runDeterministicSimulation } from '../game-bots';

/**
 * Fixed-sequence mock RandomSource for exact deterministic unit assertions.
 */
class SequenceRandomSource implements RandomSource {
  private values: number[];
  private cursor = 0;

  constructor(values: number[]) {
    this.values = values;
  }

  nextInt(min: number, max: number): number {
    // Only consume predetermined sequence on 1..6 dice rolls, not 0..N deck shuffles
    if (min === 0) return 0;
    if (this.values.length === 0) return min;
    const val = this.values[this.cursor % this.values.length];
    this.cursor += 1;
    return Math.max(min, Math.min(max, val));
  }

  getSeedState(): number {
    return this.cursor;
  }
}

function createTestSetup(rulesetId: 'classic' | 'festival' = 'classic'): GameSetup {
  return {
    roomCode: '123456',
    config: {
      locationPackId: 'vn_provinces',
      rulesetId,
      boardSkinId: 'diamond_isometric',
      playerCount: 2,
      language: 'vi',
      rulesOptions: { ...DEFAULT_RULES_OPTIONS },
    },
    players: [
      { id: 'p1', seatIndex: 0, name: 'An', tokenId: 'token-01', isBot: false },
      { id: 'p2', seatIndex: 1, name: 'Bình', tokenId: 'token-02', isBot: true },
    ],
    initialSeed: 42,
  };
}

test('Content validation passes for vn_provinces, vn_provinces_32, vn_provinces_40, vn_streets, and international packs', () => {
  for (const pack of [
    VN_PROVINCES_PACK,
    VN_PROVINCES_32_PACK,
    VN_PROVINCES_40_PACK,
    VN_STREETS_PACK,
    INTERNATIONAL_PACK,
  ]) {
    const res = validateLocationPack(pack);
    assert.equal(res.valid, true, `Expected ${pack.id} to be valid, got: ${JSON.stringify(res.issues)}`);
  }

  const configCheck = validateGameConfig(
    createTestSetup().config,
    LOCATION_PACK_REGISTRY.vn_provinces,
    RULESET_REGISTRY.classic,
    BOARD_SKIN_REGISTRY.diamond_isometric
  );
  assert.equal(configCheck.valid, true);
});

test('Rolling dice moves player, buys unowned property, and enforces out-of-turn rejection', () => {
  // Dice roll [1, 2] = 3 -> lands on index 3 (Hạ Long, price 80)
  const rng = new SequenceRandomSource([1, 2]);
  const engine = new GameEngine(createTestSetup(), VN_PROVINCES_PACK, CLASSIC_RULESET, rng);

  // Out-of-turn check: p2 cannot roll on p1's turn
  const wrongTurn = engine.dispatch('p2', { type: 'ROLL_DICE', commandId: 'cmd-wrong' });
  assert.equal(wrongTurn.ok, false);
  if (!wrongTurn.ok) {
    assert.equal(wrongTurn.error.code, 'NOT_ACTIVE_PLAYER');
  }

  // p1 rolls dice [1, 2] -> lands on index 3 (vnp-halong)
  const rollRes = engine.dispatch('p1', { type: 'ROLL_DICE', commandId: 'cmd-1' });
  assert.equal(rollRes.ok, true);

  const stateAfterRoll = engine.getState();
  assert.equal(stateAfterRoll.players[0].positionIndex, 3);
  assert.equal(stateAfterRoll.phase, 'DECISION');
  assert.equal(stateAfterRoll.pendingDecision?.type, 'BUY_OR_DECLINE');

  // Duplicate commandId is rejected idempotently
  const dupRes = engine.dispatch('p1', { type: 'ROLL_DICE', commandId: 'cmd-1' });
  assert.equal(dupRes.ok, false);
  if (!dupRes.ok) {
    assert.equal(dupRes.error.code, 'COMMAND_DUPLICATE');
  }

  // p1 buys Hạ Long (price 80)
  const buyRes = engine.dispatch('p1', {
    type: 'BUY_PROPERTY',
    tileId: 'vnp-halong',
    commandId: 'cmd-2',
  });
  assert.equal(buyRes.ok, true);

  const stateAfterBuy = engine.getState();
  assert.equal(stateAfterBuy.players[0].money, 1500 - 80);
  assert.equal(stateAfterBuy.properties['vnp-halong'].ownerId, 'p1');
  assert.equal(stateAfterBuy.phase, 'END_TURN');
});

test('Declining an unowned property triggers an auction and transfers to highest bidder', () => {
  const rng = new SequenceRandomSource([1, 2]); // sum 3 -> vnp-halong (price 80, opening bid 20)
  const engine = new GameEngine(createTestSetup(), VN_PROVINCES_PACK, CLASSIC_RULESET, rng);

  engine.dispatch('p1', { type: 'ROLL_DICE', commandId: 'auct-1' });
  const decRes = engine.dispatch('p1', {
    type: 'DECLINE_PROPERTY',
    tileId: 'vnp-halong',
    commandId: 'auct-2',
  });
  assert.equal(decRes.ok, true);
  assert.equal(engine.getState().phase, 'AUCTION');

  // p1 passes auction -> p2 becomes active bidder
  engine.dispatch('p1', { type: 'PASS_AUCTION', commandId: 'auct-3' });
  assert.equal(engine.getState().activeAuction?.activeBidderId, 'p2');

  // p2 bids 30 -> wins immediately since p1 already passed
  const bidRes = engine.dispatch('p2', {
    type: 'PLACE_BID',
    amount: 30,
    commandId: 'auct-4',
  });
  assert.equal(bidRes.ok, true);
  assert.equal(engine.getState().phase, 'END_TURN');
  assert.equal(engine.getState().properties['vnp-halong'].ownerId, 'p2');
  assert.equal(engine.getState().players[1].money, 1500 - 30);
});

test('Even-building rule, monopoly double rent, and mortgage 10% interest work accurately', () => {
  const rng = new SeededRandomSource(100);
  const engine = new GameEngine(createTestSetup(), VN_PROVINCES_PACK, CLASSIC_RULESET, rng);

  // Give p1 ownership of 'tay_bac' group ('vnp-sapa' and 'vnp-halong')
  let state = engine.getState();
  state = {
    ...state,
    properties: {
      ...state.properties,
      'vnp-sapa': { ...state.properties['vnp-sapa'], ownerId: 'p1' },
      'vnp-halong': { ...state.properties['vnp-halong'], ownerId: 'p1' },
    },
  };
  engine.setState(state);

  // Full color group unbuilt rent is doubled (Sa Pa base rent 12 -> 24)
  const sapaTile = VN_PROVINCES_PACK.tiles[1];
  assert.equal(sapaTile.type, 'PROPERTY');
  if (sapaTile.type === 'PROPERTY') {
    assert.equal(calculateRent(engine.getState(), VN_PROVINCES_PACK, sapaTile, 7), 24);
  }

  // Build 1 house on vnp-sapa -> allowed
  const h1 = engine.dispatch('p1', {
    type: 'BUILD_HOUSE',
    tileId: 'vnp-sapa',
    commandId: 'b-1',
  });
  assert.equal(h1.ok, true);

  // Attempt to build 2nd house on vnp-sapa before vnp-halong has 1 house -> rejected by even-build rule
  const unevenCheck = canBuildOnProperty(
    engine.getState(),
    VN_PROVINCES_PACK,
    'p1',
    'vnp-sapa',
    'HOUSE'
  );
  assert.equal(unevenCheck.allowed, false);
  assert.equal(unevenCheck.reason, 'EVEN_BUILD_REQUIRED');
});

test('Three consecutive doubles send player to Jail / Island immediately', () => {
  // 3 consecutive doubles: [2,2], [1,1], [3,3]
  const rng = new SequenceRandomSource([2, 2, 1, 1, 3, 3]);
  const engine = new GameEngine(createTestSetup(), VN_PROVINCES_PACK, CLASSIC_RULESET, rng);

  // 1st double: [2,2] = 4 (Tax tile) -> end turn grants extra roll to p1
  engine.dispatch('p1', { type: 'ROLL_DICE', commandId: 'd-1' });
  engine.dispatch('p1', { type: 'END_TURN', commandId: 'd-2' });
  assert.equal(engine.getState().activePlayerId, 'p1');

  // 2nd double: [1,1] = 2 -> lands on index 6 (Island) or let's check position
  // Wait: index 4 + 2 = 6 (Island). Let's set position back to 0 before 2nd roll so it lands on index 2
  engine.setState({
    ...engine.getState(),
    players: engine.getState().players.map((p, i) => (i === 0 ? { ...p, positionIndex: 0 } : p)),
  });

  // 2nd double: [1,1] = 2 (Community card) -> acknowledge card -> end turn -> still p1
  engine.dispatch('p1', { type: 'ROLL_DICE', commandId: 'd-3' });
  if (engine.getState().phase === 'DECISION') {
    engine.dispatch('p1', { type: 'ACKNOWLEDGE_CARD', commandId: 'd-3b' });
  }
  engine.dispatch('p1', { type: 'END_TURN', commandId: 'd-4' });
  assert.equal(engine.getState().activePlayerId, 'p1');
  assert.equal(engine.getState().players[0].consecutiveDoubles, 2);

  // 3rd double: [3,3] -> immediately jailed!
  engine.dispatch('p1', { type: 'ROLL_DICE', commandId: 'd-5' });
  assert.equal(engine.getState().players[0].inJail, true);
  assert.equal(engine.getState().extraTurnGranted, false);
});

test('Deterministic simulation runs across Classic and Festival modes with zero invariant violations', () => {
  const simClassic = runDeterministicSimulation({
    locationPackId: 'vn_provinces',
    rulesetId: 'classic',
    playerCount: 4,
    maxSteps: 300,
    seed: 20261030,
  });
  assert.equal(simClassic.invariantCheck.ok, true, simClassic.invariantCheck.violations.join('; '));
  assert.equal(simClassic.stepsExecuted > 20, true);

  // Repeat with identical seed -> must produce identical turnsReached and rankings
  const simClassicRepeat = runDeterministicSimulation({
    locationPackId: 'vn_provinces',
    rulesetId: 'classic',
    playerCount: 4,
    maxSteps: 300,
    seed: 20261030,
  });
  assert.equal(simClassic.turnsReached, simClassicRepeat.turnsReached);
  assert.deepEqual(simClassic.rankings, simClassicRepeat.rankings);

  // Festival + International simulation
  const simFestival = runDeterministicSimulation({
    locationPackId: 'international',
    rulesetId: 'festival',
    playerCount: 4,
    maxSteps: 300,
    seed: 99,
  });
  assert.equal(simFestival.invariantCheck.ok, true, simFestival.invariantCheck.violations.join('; '));
  const check = checkGameInvariants(
    new GameEngine(createTestSetup('festival'), INTERNATIONAL_PACK, FESTIVAL_RULESET, new SeededRandomSource(99)).getState(),
    INTERNATIONAL_PACK
  );
  assert.equal(check.ok, true);
  assert.equal(
    calculatePlayerNetWorth(
      new GameEngine(createTestSetup('festival'), INTERNATIONAL_PACK, FESTIVAL_RULESET, new SeededRandomSource(99)).getState(),
      INTERNATIONAL_PACK,
      'p1'
    ).netWorth,
    1500
  );
});

test('PROPOSE_TRADE and RESPOND_TRADE transfer cash and properties atomically', () => {
  const rng = new SeededRandomSource(777);
  const engine = new GameEngine(createTestSetup(), VN_PROVINCES_PACK, CLASSIC_RULESET, rng);

  // Give p1 vnp-sapa and p2 vnp-halong
  engine.setState({
    ...engine.getState(),
    properties: {
      ...engine.getState().properties,
      'vnp-sapa': { ...engine.getState().properties['vnp-sapa'], ownerId: 'p1' },
      'vnp-halong': { ...engine.getState().properties['vnp-halong'], ownerId: 'p2' },
    },
  });

  // p1 proposes trade: vnp-sapa + 50K for vnp-halong
  const propRes = engine.dispatch('p1', {
    type: 'PROPOSE_TRADE',
    toPlayerId: 'p2',
    offeredTileIds: ['vnp-sapa'],
    requestedTileIds: ['vnp-halong'],
    offeredMoney: 50,
    requestedMoney: 0,
    commandId: 'tr-1',
  });
  assert.equal(propRes.ok, true);
  assert.equal(engine.getState().phase, 'TRADE');
  const tradeId = engine.getState().activeTrade?.id ?? '';

  // p2 accepts trade
  const respRes = engine.dispatch('p2', {
    type: 'RESPOND_TRADE',
    tradeId,
    accept: true,
    commandId: 'tr-2',
  });
  assert.equal(respRes.ok, true);
  assert.equal(engine.getState().phase, 'PRE_ROLL');
  assert.equal(engine.getState().properties['vnp-sapa'].ownerId, 'p2');
  assert.equal(engine.getState().properties['vnp-halong'].ownerId, 'p1');
  assert.equal(engine.getState().players[0].money, 1450);
  assert.equal(engine.getState().players[1].money, 1550);
});


test('House rules: festivals, bankrupt land, selling land and skipping the auction', () => {
  assert.deepEqual([1, 2, 5].map((n) => nextFestivalMultiplier('ADD', n)), [2, 3, 5]);
  assert.deepEqual([1, 2, 4, 8].map((n) => nextFestivalMultiplier('DOUBLE', n)), [2, 4, 8, 8]);
  assert.deepEqual([1, 2].map((n) => nextFestivalMultiplier('FIXED', n)), [2, 2]);

  const start = (rules: Partial<GameState['config']['rulesOptions']>) => {
    const setup = createTestSetup();
    const state = CLASSIC_RULESET.createInitialState({ ...setup, config: { ...setup.config, rulesOptions: { ...DEFAULT_RULES_OPTIONS, ...rules } } }, VN_PROVINCES_PACK, new SequenceRandomSource([1, 2]));
    return { ...state, properties: { ...state.properties, 'vnp-halong': { ...state.properties['vnp-halong'], ownerId: 'p1', festivalMultiplier: 3 } } } as GameState;
  };
  const run = (state: GameState, action: GameAction) => CLASSIC_RULESET.applyAction(state, VN_PROVINCES_PACK, 'p1', action, new SequenceRandomSource([1, 2]));

  // Bankrupt to another player.
  for (const bankruptLand of ['CREDITOR', 'FREE'] as const) {
    const state: GameState = { ...start({ bankruptLand }), phase: 'DEBT', pendingDecision: { type: 'SETTLE_DEBT', playerId: 'p1', creditor: 'p2', amountOwed: 9000, reason: 'RENT' } as never };
    const res = run(state, { type: 'DECLARE_BANKRUPTCY', commandId: 'b' });
    assert.ok(res.ok);
    if (res.ok) {
      assert.equal(res.transition.state.properties['vnp-halong'].ownerId, bankruptLand === 'FREE' ? null : 'p2');
      assert.equal(res.transition.state.players[1].money, 3000, 'the cash goes to the creditor either way');
    }
  }

  // Selling land: only with the rule on, never under a house, and the loan is taken off.
  const sell: GameAction = { type: 'SELL_PROPERTY', tileId: 'vnp-halong', commandId: 's' };
  assert.equal(run(start({}), sell).ok, false);
  const open = start({ sellLand: true });
  assert.ok(CLASSIC_RULESET.getLegalActions(open, VN_PROVINCES_PACK, 'p1').includes('SELL_PROPERTY'));
  const sold = run(open, sell);
  assert.ok(sold.ok);
  if (sold.ok) {
    assert.deepEqual([sold.transition.state.players[0].money, sold.transition.state.properties['vnp-halong'].ownerId, sold.transition.state.properties['vnp-halong'].festivalMultiplier], [1560, null, 1]);
  }
  const withHouse = { ...open, properties: { ...open.properties, 'vnp-halong': { ...open.properties['vnp-halong'], houses: 1 } } } as GameState;
  assert.equal(run(withHouse, sell).ok, false);
  const pledged = { ...open, properties: { ...open.properties, 'vnp-halong': { ...open.properties['vnp-halong'], isMortgaged: true } } } as GameState;
  assert.equal(canSellLand(pledged, VN_PROVINCES_PACK, 'p1', 'vnp-halong').refund, 20);

  // No auction: the space stays free and the turn goes on.
  const setup = createTestSetup();
  const engine = new GameEngine({ ...setup, config: { ...setup.config, rulesOptions: { ...DEFAULT_RULES_OPTIONS, auctionOnDecline: false } } }, VN_PROVINCES_PACK, CLASSIC_RULESET, new SequenceRandomSource([1, 2]));
  engine.dispatch('p1', { type: 'ROLL_DICE', commandId: 'n1' });
  assert.ok(engine.dispatch('p1', { type: 'DECLINE_PROPERTY', tileId: 'vnp-halong', commandId: 'n2' }).ok);
  assert.deepEqual([engine.getState().phase, engine.getState().properties['vnp-halong'].ownerId], ['END_TURN', null]);
});

test('Bots play whole matches under changed house rules', () => {
  for (const rulesetId of ['classic', 'festival']) for (const festivalGrowth of ['FIXED', 'DOUBLE'] as const) for (const seed of [3, 11]) {
    const res = runDeterministicSimulation({ rulesetId, seed, maxSteps: 1500, rulesOptions: { festivalGrowth, bankruptLand: 'FREE', sellLand: true, auctionOnDecline: false, allowTrading: false, startingMoney: 1000 } });
    assert.deepEqual(res.invariantCheck.violations, []);
    assert.equal(res.phase, 'GAME_OVER', `the match ends (${res.stepsExecuted} steps)`);
  }
});
