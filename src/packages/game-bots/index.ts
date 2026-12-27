import {
  calculateRent,
  canBuildOnProperty,
  canSellBuildingOnProperty,
  canSellLand,
  checkGameInvariants,
  getTileById,
  isOwnableTile,
} from '../game-core/economy';
import { DEFAULT_RULES_OPTIONS, GameEngine, RULESET_REGISTRY } from '../game-core/engine';
import { SeededRandomSource } from '../game-core/rng';
import {
  BotDifficulty,
  BotPolicy,
  GameAction,
  GameActionType,
  GameConfig,
  GameState,
  LocationPack,
  PlayerId,
  PlayerPublicView,
  PlayerSetupInput,
  SeatIndex,
} from '../game-core/types';
import { LOCATION_PACK_REGISTRY, TOKEN_CATALOGUE } from '../game-content';

let botCommandSeq = 1;
function nextBotCommandId(prefix: string): string {
  botCommandSeq += 1;
  return `bot-${prefix}-${botCommandSeq}`;
}

export function createPublicView(state: GameState, selfId: PlayerId): PlayerPublicView {
  return {
    config: state.config,
    stopUpgradeUsed: state.stopUpgradeUsed,
    stateVersion: state.stateVersion,
    phase: state.phase,
    turnNumber: state.turnNumber,
    activePlayerId: state.activePlayerId,
    selfId,
    players: state.players,
    properties: state.properties,
    bank: state.bank,
    pendingDecision: state.pendingDecision,
    activeAuction: state.activeAuction,
    activeTrade: state.activeTrade,
  };
}

/**
 * Heuristic Bot Policy (Section 03.10):
 * Receives only public state (never inspects RNG seed or hidden deck order).
 */
export class HeuristicBotPolicy implements BotPolicy {
  readonly id = 'heuristic-v1';

  chooseAction(
    view: PlayerPublicView,
    location: LocationPack,
    legalActionTypes: readonly GameActionType[],
    difficulty: BotDifficulty
  ): GameAction {
    const self = view.players.find((p) => p.id === view.selfId);
    if (!self) {
      return { type: 'END_TURN', commandId: nextBotCommandId('end') };
    }

    const cashBuffer = difficulty === 'HARD' ? 180 : difficulty === 'NORMAL' ? 120 : 60;

    // 1. Auction phase
    if (view.phase === 'AUCTION' && view.activeAuction) {
      const auction = view.activeAuction;
      const tile = getTileById(location, auction.tileId);
      const minNextBid =
        auction.highestBidderId === null
          ? auction.currentBid
          : auction.currentBid + auction.minIncrement;

      // A tile that extends a group the bot already owns part of is worth paying extra for.
      const wantsGroup =
        tile?.type === 'PROPERTY' &&
        location.tiles.some(
          (t) => t.type === 'PROPERTY' && t.groupId === tile.groupId && view.properties[t.id]?.ownerId === self.id
        );
      const appetite = (difficulty === 'HARD' ? 0.95 : 0.75) + (wantsGroup && difficulty !== 'EASY' ? 0.3 : 0);
      const maxValuation = tile && isOwnableTile(tile) ? Math.floor(tile.price * appetite) : 100;
      const ceiling = Math.min(maxValuation, self.money - cashBuffer);
      // Bid in bold steps while far from the limit, so an auction takes a few bids instead of dozens.
      const jump = Math.floor(Math.max(0, ceiling - minNextBid) / 3 / 10) * 10;

      if (
        legalActionTypes.includes('PLACE_BID') &&
        minNextBid <= maxValuation &&
        self.money - minNextBid >= cashBuffer
      ) {
        return {
          type: 'PLACE_BID',
          amount: minNextBid + jump,
          commandId: nextBotCommandId('bid'),
        };
      }
      return { type: 'PASS_AUCTION', commandId: nextBotCommandId('pass-auction') };
    }

    // 1b. Trade response phase
    if (view.phase === 'TRADE' && view.activeTrade && legalActionTypes.includes('RESPOND_TRADE')) {
      const trade = view.activeTrade;
      const offeredMoney = trade.offeredMoney ?? trade.offerCash ?? 0;
      const requestedMoney = trade.requestedMoney ?? trade.requestCash ?? 0;
      const offeredTiles = trade.offeredTileIds ?? trade.offerTileIds ?? [];
      const requestedTiles = trade.requestedTileIds ?? trade.requestTileIds ?? [];

      let offeredVal = offeredMoney;
      for (const tid of offeredTiles) {
        const t = getTileById(location, tid);
        if (t && isOwnableTile(t)) offeredVal += t.price;
      }
      let requestedVal = requestedMoney;
      for (const tid of requestedTiles) {
        const t = getTileById(location, tid);
        if (t && isOwnableTile(t)) requestedVal += t.price;
      }
      const threshold = difficulty === 'HARD' ? 1.15 : difficulty === 'NORMAL' ? 1.0 : 0.85;
      const accept =
        self.money >= requestedMoney && offeredVal >= Math.floor(requestedVal * threshold);
      return {
        type: 'RESPOND_TRADE',
        tradeId: trade.id,
        accept,
        commandId: nextBotCommandId('respond-trade'),
      };
    }

    // 2. Blocking Decision phase
    if (view.phase === 'DECISION' && view.pendingDecision) {
      const decision = view.pendingDecision;

      if (decision.type === 'BUY_OR_DECLINE') {
        const shouldBuy =
          legalActionTypes.includes('BUY_PROPERTY') &&
          (self.money - decision.price >= cashBuffer || self.money >= decision.price * 1.15);
        if (shouldBuy) {
          return {
            type: 'BUY_PROPERTY',
            tileId: decision.tileId,
            commandId: nextBotCommandId('buy'),
          };
        }
        return {
          type: 'DECLINE_PROPERTY',
          tileId: decision.tileId,
          commandId: nextBotCommandId('decline'),
        };
      }

      if (decision.type === 'CARD_ACKNOWLEDGE') {
        return {
          type: 'ACKNOWLEDGE_CARD',
          commandId: nextBotCommandId('ack-card'),
        };
      }

      if (decision.type === 'FESTIVAL_SELECT_CITY') {
        // Boost the city that earns the most rent (EASY just takes the first one).
        const stub = view as unknown as GameState;
        const rentOf = (tid: string) => {
          const t = getTileById(location, tid);
          return t && isOwnableTile(t) ? calculateRent(stub, location, t, 7) : 0;
        };
        const chosenTileId =
          difficulty === 'EASY'
            ? decision.eligibleTileIds[0]
            : [...decision.eligibleTileIds].sort((x, y) => rentOf(y) - rentOf(x))[0];
        return {
          type: 'SELECT_FESTIVAL_CITY',
          tileId: chosenTileId,
          commandId: nextBotCommandId('festival'),
        };
      }

      if (decision.type === 'AIRPORT_DESTINATION') {
        // Fly to an affordable unowned property: one that completes a group first, then the priciest.
        const groupOwned = (tid: string) => {
          const t = getTileById(location, tid);
          if (!t || !isOwnableTile(t)) return 0;
          const group = location.groups.find((g) => g.id === t.groupId);
          return group?.tileIds.filter((id) => view.properties[id]?.ownerId === self.id).length ?? 0;
        };
        const priceOf = (tid: string) => {
          const t = getTileById(location, tid);
          return t && isOwnableTile(t) ? t.price : 0;
        };
        const candidates =
          difficulty === 'EASY'
            ? decision.destinationTileIds
            : [...decision.destinationTileIds].sort(
                (x, y) => groupOwned(y) - groupOwned(x) || priceOf(y) - priceOf(x)
              );
        const unownedTarget = candidates.find((tid) => {
          const t = getTileById(location, tid);
          const prop = view.properties[tid];
          return t && isOwnableTile(t) && (!prop || !prop.ownerId) && self.money >= t.price + decision.fee + cashBuffer;
        });
        if (unownedTarget && legalActionTypes.includes('SELECT_AIRPORT_DESTINATION')) {
          return {
            type: 'SELECT_AIRPORT_DESTINATION',
            tileId: unownedTarget,
            commandId: nextBotCommandId('airport'),
          };
        }
        return { type: 'END_TURN', commandId: nextBotCommandId('skip-airport') };
      }
    }

    // 3. Debt resolution phase
    if (view.phase === 'DEBT' && view.pendingDecision?.type === 'SETTLE_DEBT') {
      if (legalActionTypes.includes('PAY_DEBT') && self.money >= view.pendingDecision.amountOwed) {
        return { type: 'PAY_DEBT', commandId: nextBotCommandId('pay-debt') };
      }

      const fullStateStub = view as unknown as GameState;
      if (legalActionTypes.includes('SELL_BUILDING')) {
        for (const tile of location.tiles) {
          if (
            tile.type === 'PROPERTY' &&
            canSellBuildingOnProperty(fullStateStub, location, self.id, tile.id).allowed
          ) {
            return {
              type: 'SELL_BUILDING',
              tileId: tile.id,
              commandId: nextBotCommandId('sell-bldg'),
            };
          }
        }
      }

      if (legalActionTypes.includes('MORTGAGE_PROPERTY')) {
        for (const tile of location.tiles) {
          const prop = view.properties[tile.id];
          if (
            isOwnableTile(tile) &&
            prop &&
            prop.ownerId === self.id &&
            !prop.isMortgaged &&
            prop.houses === 0 &&
            !prop.hasHotel
          ) {
            return {
              type: 'MORTGAGE_PROPERTY',
              tileId: tile.id,
              commandId: nextBotCommandId('mortgage'),
            };
          }
        }
      }

      // Last resort where the rules allow it: give land up, the cheapest first.
      if (legalActionTypes.includes('SELL_PROPERTY')) {
        const land = location.tiles.filter(isOwnableTile)
          .filter((tile) => canSellLand(fullStateStub, location, self.id, tile.id).refund > 0)
          .sort((a, b) => a.price - b.price)[0];
        if (land) return { type: 'SELL_PROPERTY', tileId: land.id, commandId: nextBotCommandId('sell-land') };
      }

      return { type: 'DECLARE_BANKRUPTCY', commandId: nextBotCommandId('bankrupt') };
    }

    // 4. Pre-Roll phase
    if (view.phase === 'PRE_ROLL') {
      if (self.inJail) {
        if (legalActionTypes.includes('USE_JAIL_CARD')) {
          return { type: 'USE_JAIL_CARD', commandId: nextBotCommandId('jail-card') };
        }
        if (legalActionTypes.includes('PAY_JAIL_BAIL') && self.money >= 250) {
          return { type: 'PAY_JAIL_BAIL', commandId: nextBotCommandId('jail-bail') };
        }
        return { type: 'ATTEMPT_JAIL_DOUBLES', commandId: nextBotCommandId('jail-roll') };
      }
      if (legalActionTypes.includes('ROLL_DICE')) {
        return { type: 'ROLL_DICE', commandId: nextBotCommandId('roll') };
      }
    }

    // 5. End Turn phase: build houses/hotels if plenty of cash, then end turn
    if (view.phase === 'END_TURN') {
      const fullStateStub = view as unknown as GameState;

      if (legalActionTypes.includes('BUILD_HOTEL')) {
        for (const tile of location.tiles) {
          if (tile.type === 'PROPERTY') {
            const check = canBuildOnProperty(fullStateStub, location, self.id, tile.id, 'HOTEL');
            if (check.allowed && self.money - check.cost >= cashBuffer) {
              return {
                type: 'BUILD_HOTEL',
                tileId: tile.id,
                commandId: nextBotCommandId('hotel'),
              };
            }
          }
        }
      }

      if (legalActionTypes.includes('BUILD_HOUSE')) {
        for (const tile of location.tiles) {
          if (tile.type === 'PROPERTY') {
            const check = canBuildOnProperty(fullStateStub, location, self.id, tile.id, 'HOUSE');
            if (check.allowed && self.money - check.cost >= cashBuffer) {
              return {
                type: 'BUILD_HOUSE',
                tileId: tile.id,
                commandId: nextBotCommandId('house'),
              };
            }
          }
        }
      }

      return { type: 'END_TURN', commandId: nextBotCommandId('end-turn') };
    }

    return { type: 'END_TURN', commandId: nextBotCommandId('fallback-end') };
  }
}

export const DEFAULT_BOT_POLICY = new HeuristicBotPolicy();

export interface SimulationSummary {
  readonly seed: number;
  readonly stepsExecuted: number;
  readonly turnsReached: number;
  readonly phase: string;
  readonly winnerId: string | null;
  readonly endReason: string | null;
  readonly invariantCheck: { ok: boolean; violations: string[] };
  readonly rankings: ReturnType<GameEngine['getRankings']>;
}

/**
 * Runs a deterministic head-to-head bot simulation for testing and balance verification.
 */
export function runDeterministicSimulation(options: {
  locationPackId?: string;
  rulesetId?: string;
  boardSkinId?: string;
  playerCount?: number;
  maxSteps?: number;
  seed?: number;
  rulesOptions?: Partial<GameConfig['rulesOptions']>;
}): SimulationSummary {
  const location = LOCATION_PACK_REGISTRY[options.locationPackId ?? 'vn_provinces'] ?? LOCATION_PACK_REGISTRY.vn_provinces;
  const ruleset = RULESET_REGISTRY[options.rulesetId ?? 'classic'] ?? RULESET_REGISTRY.classic;
  const playerCount = Math.max(2, Math.min(8, options.playerCount ?? 4));
  const seed = options.seed ?? 20261030;
  const maxSteps = options.maxSteps ?? 450;

  const config: GameConfig = {
    locationPackId: location.id,
    rulesetId: ruleset.id,
    boardSkinId: options.boardSkinId ?? location.defaultBoardSkinId,
    playerCount,
    language: 'vi',
    rulesOptions: {
      ...DEFAULT_RULES_OPTIONS,
      turnLimit: 50,
      ...options.rulesOptions,
    },
  };

  const players: PlayerSetupInput[] = Array.from({ length: playerCount }, (_, idx) => ({
    id: `bot-${idx + 1}`,
    seatIndex: idx as SeatIndex,
    name: `Bot ${TOKEN_CATALOGUE[idx].name.vi}`,
    tokenId: TOKEN_CATALOGUE[idx].id,
    isBot: true,
    botDifficulty: idx % 2 === 0 ? 'HARD' : 'NORMAL',
  }));

  const rng = new SeededRandomSource(seed);
  const engine = new GameEngine(
    {
      roomCode: '999999',
      config,
      players,
      initialSeed: seed,
    },
    location,
    ruleset,
    rng
  );

  let stepsExecuted = 0;
  const allViolations: string[] = [];

  while (!ruleset.isGameOver(engine.getState()) && stepsExecuted < maxSteps) {
    const state = engine.getState();
    const actorId =
      state.phase === 'AUCTION' && state.activeAuction
        ? state.activeAuction.activeBidderId
        : state.phase === 'TRADE' && state.activeTrade
          ? state.activeTrade.toPlayerId
          : state.activePlayerId;

    const legal = engine.getLegalActions(actorId);
    if (legal.length === 0) break;

    const view = createPublicView(state, actorId);
    const action = DEFAULT_BOT_POLICY.chooseAction(view, location, legal, 'HARD');
    const result = engine.dispatch(actorId, action);
    if (!result.ok) {
      allViolations.push(`Step ${stepsExecuted} action ${action.type} failed: ${result.error.code}`);
      break;
    }

    const inv = checkGameInvariants(engine.getState(), location);
    if (!inv.ok) {
      allViolations.push(...inv.violations);
      break;
    }

    stepsExecuted += 1;
  }

  const finalState = engine.getState();
  return {
    seed,
    stepsExecuted,
    turnsReached: finalState.turnNumber,
    phase: finalState.phase,
    winnerId: finalState.winnerId,
    endReason: finalState.endReason,
    invariantCheck: {
      ok: allViolations.length === 0,
      violations: allViolations,
    },
    rankings: engine.getRankings(),
  };
}
