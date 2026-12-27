import {
  calculatePlayerNetWorth,
  calculateRent,
  canBuildOnProperty,
  canSellBuildingOnProperty,
  canSellLand,
  nextFestivalMultiplier,
  fullSets,
  getTileById,
  isOwnableTile,
  ownsFullGroup,
  setsToWin,
  transferMoney,
} from './economy';
import { shuffleDeterministic } from './rng';
import {
  ActionResult,
  CardDeckRuntime,
  CardDefinition,
  ConnectionStatus,
  DeckId,
  DomainErrorCode,
  GameAction,
  GameActionType,
  GameDomainEvent,
  GamePhase,
  GameSetup,
  GameState,
  LocationPack,
  MoneyAmount,
  PlayerId,
  PlayerRankingSummary,
  PlayerState,
  PropertyState,
  RandomSource,
  Ruleset,
  RulesOptions,
  TileDefinition,
  TileId,
} from './types';

export const DEFAULT_RULES_OPTIONS: RulesOptions = {
  startingMoney: 1500,
  passGoSalary: 200,
  jailBail: 50,
  maxJailTurns: 3,
  consecutiveDoublesToJail: 3,
  auctionOnDecline: true,
  auctionMinBid: 20,
  auctionMinIncrement: 10,
  freeParkingJackpot: false,
  allowTrading: true,
  allowMortgage: true,
  mortgageInterestRate: 0.1,
  maxHousesInventory: 32,
  maxHotelsInventory: 12,
  turnLimit: 80,
  festivalGrowth: 'ADD',
  bankruptLand: 'CREDITOR',
  sellLand: false,
};

function makeError(code: DomainErrorCode, vi: string, en: string): ActionResult {
  return {
    ok: false,
    error: {
      code,
      message: { vi, en },
    },
  };
}

/** Transfers money AND emits MONEY_MOVED, so a client can replay every balance change in order. */
function moveMoney(
  events: GameDomainEvent[],
  state: GameState,
  from: PlayerId | 'BANK',
  to: PlayerId | 'BANK' | 'FREE_PARKING',
  amount: MoneyAmount,
  reason: string
): GameState {
  const clean = Math.max(0, Math.round(amount));
  if (clean > 0) events.push({ type: 'MONEY_MOVED', from, to, amount: clean, reason });
  return transferMoney(state, from, to, clean, reason);
}

function getPlayer(state: GameState, playerId: PlayerId): PlayerState | undefined {
  return state.players.find((p) => p.id === playerId);
}

function updatePlayer(
  state: GameState,
  playerId: PlayerId,
  updater: (p: PlayerState) => PlayerState
): GameState {
  return {
    ...state,
    players: state.players.map((p) => (p.id === playerId ? updater(p) : p)),
  };
}

function updateProperty(
  state: GameState,
  tileId: TileId,
  updater: (prop: PropertyState) => PropertyState
): GameState {
  const existing = state.properties[tileId];
  if (!existing) return state;
  return {
    ...state,
    properties: {
      ...state.properties,
      [tileId]: updater(existing),
    },
  };
}

function findJailTileIndex(location: LocationPack): number {
  const jail = location.tiles.find((t) => t.type === 'JAIL' || t.type === 'ISLAND');
  return jail ? jail.index : 0;
}

function getSolventPlayers(state: GameState): PlayerState[] {
  return state.players.filter((p) => !p.isBankrupt);
}

function checkFestivalMonopolyLineWin(
  state: GameState,
  location: LocationPack,
  playerId: PlayerId
): boolean {
  // In Festival / Business Tour mode, owning 3 complete color groups wins immediately
  const need = setsToWin(state);
  return need > 0 && fullSets(state, location, playerId).length >= need;
}

/**
 * Resolves a payment obligation from `payerId` to `creditor` ('BANK' | PlayerId | 'FREE_PARKING').
 * If the payer has enough cash, transfers immediately.
 * Otherwise transitions into `DEBT` phase with `SETTLE_DEBT` pendingDecision.
 */
function requirePaymentOrDebt(
  state: GameState,
  payerId: PlayerId,
  creditor: PlayerId | 'BANK' | 'FREE_PARKING',
  amount: MoneyAmount,
  reason: string,
  nextPhaseIfPaid: GamePhase,
  events: GameDomainEvent[]
): GameState {
  const payer = getPlayer(state, payerId);
  if (!payer) return state;

  const cleanAmount = Math.max(0, Math.round(amount));
  if (cleanAmount === 0) {
    return { ...state, phase: nextPhaseIfPaid, pendingDecision: null };
  }

  if (payer.money >= cleanAmount) {
    const nextState = moveMoney(events, state, payerId, creditor, cleanAmount, reason);
    return {
      ...nextState,
      phase: nextPhaseIfPaid,
      pendingDecision: null,
    };
  }

  // Enter DEBT phase
  events.push({
    type: 'DEBT_INCURRED',
    playerId: payerId,
    creditor: creditor === 'FREE_PARKING' ? 'BANK' : creditor,
    amount: cleanAmount,
    reason,
  });
  return {
    ...state,
    phase: 'DEBT',
    pendingDecision: {
      type: 'SETTLE_DEBT',
      playerId: payerId,
      creditor: creditor === 'FREE_PARKING' ? 'BANK' : creditor,
      amountOwed: cleanAmount,
      reason,
    },
  };
}

/**
 * Draws the top card from the specified deck (`chance` or `community`), recycling discardPile if needed.
 */
function drawCardFromDeck(
  state: GameState,
  location: LocationPack,
  deckId: DeckId
): { nextState: GameState; card: CardDefinition | null } {
  const deckDef = location.decks.find((d) => d.id === deckId) ?? location.decks[0];
  if (!deckDef || deckDef.cards.length === 0) {
    return { nextState: state, card: null };
  }

  const runtime = state.decks[deckId] ?? {
    deckId,
    drawPile: deckDef.cards.map((c) => c.id),
    discardPile: [],
  };

  let drawPile = [...runtime.drawPile];
  let discardPile = [...runtime.discardPile];

  if (drawPile.length === 0) {
    drawPile = discardPile.length > 0 ? [...discardPile] : deckDef.cards.map((c) => c.id);
    discardPile = [];
  }

  const topCardId = drawPile.shift()!;
  const card = deckDef.cards.find((c) => c.id === topCardId) ?? deckDef.cards[0];

  if (card.effect.type !== 'HOLD_JAIL_FREE_CARD') {
    discardPile.push(card.id);
  }

  const nextState: GameState = {
    ...state,
    decks: {
      ...state.decks,
      [deckId]: {
        deckId,
        drawPile,
        discardPile,
      },
    },
  };

  return { nextState, card };
}

/** In tour rulesets, upgrading the city you are standing on is limited to one level per stop. */
function markStopUpgrade(
  state: GameState,
  location: LocationPack,
  playerId: PlayerId,
  tileId: TileId
): GameState {
  const tile = getTileById(location, tileId);
  if (!tile || tile.type !== 'PROPERTY' || state.config.rulesetId === 'classic') return state;
  if (ownsFullGroup(state, location, playerId, tile.groupId, true)) return state;
  return { ...state, stopUpgradeUsed: true };
}

/**
 * Resolves landing on a tile at `player.positionIndex`.
 */
function resolveLandingTile(
  state: GameState,
  location: LocationPack,
  playerId: PlayerId,
  diceSum: number,
  events: GameDomainEvent[]
): GameState {
  const player = getPlayer(state, playerId);
  if (!player) return state;

  const tile: TileDefinition = location.tiles[player.positionIndex];
  if (!tile) {
    return { ...state, phase: 'END_TURN', pendingDecision: null };
  }

  switch (tile.type) {
    case 'START':
    case 'JAIL': {
      return { ...state, phase: 'END_TURN', pendingDecision: null };
    }

    case 'FREE_PARKING': {
      if (state.config.rulesOptions.freeParkingJackpot && state.bank.freeParkingJackpot > 0) {
        const jackpot = state.bank.freeParkingJackpot;
        const withMoney = moveMoney(events, state, 'BANK', playerId, jackpot, 'FREE_PARKING_JACKPOT');
        return {
          ...withMoney,
          bank: { ...withMoney.bank, freeParkingJackpot: 0 },
          phase: 'END_TURN',
          pendingDecision: null,
        };
      }
      return { ...state, phase: 'END_TURN', pendingDecision: null };
    }

    case 'GO_TO_JAIL':
    case 'ISLAND': {
      const jailIndex = tile.type === 'ISLAND' ? tile.index : findJailTileIndex(location);
      const stayTurns =
        tile.type === 'ISLAND' ? tile.stayTurns : state.config.rulesOptions.maxJailTurns;
      events.push({
        type: 'PLAYER_JAILED',
        playerId,
        reason: tile.type === 'ISLAND' ? 'ISLAND' : 'GO_TO_JAIL_TILE',
      });
      const jailedState = updatePlayer(state, playerId, (p) => ({
        ...p,
        positionIndex: jailIndex,
        inJail: true,
        jailTurnsRemaining: stayTurns,
        consecutiveDoubles: 0,
      }));
      return {
        ...jailedState,
        extraTurnGranted: false,
        phase: 'END_TURN',
        pendingDecision: null,
      };
    }

    case 'TAX': {
      const taxAmount = tile.fixedAmount;
      events.push({
        type: 'TAX_PAID',
        playerId,
        tileId: tile.id,
        amount: taxAmount,
      });
      const recipient = state.config.rulesOptions.freeParkingJackpot ? 'FREE_PARKING' : 'BANK';
      return requirePaymentOrDebt(state, playerId, recipient, taxAmount, 'TAX', 'END_TURN', events);
    }

    case 'PROPERTY':
    case 'TRANSPORT':
    case 'UTILITY': {
      const prop = state.properties[tile.id];
      if (!prop || !prop.ownerId) {
        // Unowned -> Ask player to BUY or DECLINE
        return {
          ...state,
          phase: 'DECISION',
          pendingDecision: {
            type: 'BUY_OR_DECLINE',
            playerId,
            tileId: tile.id,
            price: tile.price,
          },
        };
      }

      if (prop.ownerId === playerId || prop.isMortgaged) {
        // Owned by self or mortgaged -> no rent
        return { ...state, phase: 'END_TURN', pendingDecision: null };
      }

      const owner = getPlayer(state, prop.ownerId);
      if (!owner || owner.isBankrupt) {
        return { ...state, phase: 'END_TURN', pendingDecision: null };
      }

      const rentAmount = calculateRent(state, location, tile, diceSum);
      if (rentAmount <= 0) {
        return { ...state, phase: 'END_TURN', pendingDecision: null };
      }

      events.push({
        type: 'RENT_PAID',
        payerId: playerId,
        ownerId: owner.id,
        tileId: tile.id,
        amount: rentAmount,
      });

      return requirePaymentOrDebt(state, playerId, owner.id, rentAmount, `RENT:${tile.id}`, 'END_TURN', events);
    }

    case 'CARD': {
      const { nextState, card } = drawCardFromDeck(state, location, tile.deckId);
      if (!card) {
        return { ...nextState, phase: 'END_TURN', pendingDecision: null };
      }
      events.push({
        type: 'CARD_DRAWN',
        playerId,
        deckId: tile.deckId,
        cardId: card.id,
        title: card.title,
        body: card.body,
      });
      return {
        ...nextState,
        phase: 'DECISION',
        pendingDecision: {
          type: 'CARD_ACKNOWLEDGE',
          playerId,
          card,
        },
      };
    }

    case 'FESTIVAL_EVENT': {
      const ownedTileIds = Object.values(state.properties)
        .filter((p) => p.ownerId === playerId && !p.isMortgaged)
        // Where festivals do not add up, a second one on the same space would do nothing.
        .filter((p) => state.config.rulesOptions.festivalGrowth !== 'FIXED' || (p.festivalMultiplier || 1) < 2)
        .map((p) => p.tileId);

      if (ownedTileIds.length === 0) {
        return { ...state, phase: 'END_TURN', pendingDecision: null };
      }

      return {
        ...state,
        phase: 'DECISION',
        pendingDecision: {
          type: 'FESTIVAL_SELECT_CITY',
          playerId,
          eligibleTileIds: ownedTileIds,
          multiplierBoost: tile.multiplierBoost || 2,
        },
      };
    }

    case 'AIRPORT': {
      if (player.money < tile.travelFee) {
        return { ...state, phase: 'END_TURN', pendingDecision: null };
      }
      const destinationTileIds = location.tiles
        .filter((t) => t.index !== tile.index && t.type !== 'GO_TO_JAIL')
        .map((t) => t.id);

      return {
        ...state,
        phase: 'DECISION',
        pendingDecision: {
          type: 'AIRPORT_DESTINATION',
          playerId,
          fee: tile.travelFee,
          destinationTileIds,
        },
      };
    }
  }
}

/**
 * Applies a CardEffect after the player acknowledges the drawn card.
 */
function applyCardEffect(
  state: GameState,
  location: LocationPack,
  playerId: PlayerId,
  card: CardDefinition,
  events: GameDomainEvent[]
): GameState {
  const player = getPlayer(state, playerId);
  if (!player) return { ...state, phase: 'END_TURN', pendingDecision: null };

  const effect = card.effect;
  switch (effect.type) {
    case 'GAIN_MONEY': {
      const next = moveMoney(events, state, 'BANK', playerId, effect.amount, `CARD:${card.id}`);
      return { ...next, phase: 'END_TURN', pendingDecision: null };
    }

    case 'PAY_BANK': {
      const recipient = state.config.rulesOptions.freeParkingJackpot ? 'FREE_PARKING' : 'BANK';
      return requirePaymentOrDebt(
        state,
        playerId,
        recipient,
        effect.amount,
        `CARD:${card.id}`,
        'END_TURN', events
      );
    }

    case 'COLLECT_FROM_EACH_PLAYER': {
      let current = state;
      for (const other of state.players) {
        if (other.id === playerId || other.isBankrupt) continue;
        const pay = Math.min(other.money, effect.amountPerPlayer);
        if (pay > 0) {
          current = moveMoney(events, current, other.id, playerId, pay, `CARD_GIFT:${card.id}`);
        }
      }
      return { ...current, phase: 'END_TURN', pendingDecision: null };
    }

    case 'PAY_EACH_PLAYER': {
      const others = state.players.filter((p) => p.id !== playerId && !p.isBankrupt);
      const total = others.length * effect.amountPerPlayer;
      if (player.money < total) {
        return requirePaymentOrDebt(state, playerId, 'BANK', total, `CARD:${card.id}`, 'END_TURN', events);
      }
      let current = state;
      for (const other of others) {
        current = moveMoney(events, 
          current,
          playerId,
          other.id,
          effect.amountPerPlayer,
          `CARD_PAY_ALL:${card.id}`
        );
      }
      return { ...current, phase: 'END_TURN', pendingDecision: null };
    }

    case 'HOLD_JAIL_FREE_CARD': {
      const next = updatePlayer(state, playerId, (p) => ({
        ...p,
        jailFreeCards: p.jailFreeCards + 1,
      }));
      return { ...next, phase: 'END_TURN', pendingDecision: null };
    }

    case 'GO_TO_JAIL': {
      const jailIndex = findJailTileIndex(location);
      events.push({
        type: 'PLAYER_JAILED',
        playerId,
        reason: 'CARD',
      });
      const jailed = updatePlayer(state, playerId, (p) => ({
        ...p,
        positionIndex: jailIndex,
        inJail: true,
        jailTurnsRemaining: state.config.rulesOptions.maxJailTurns,
        consecutiveDoubles: 0,
      }));
      return {
        ...jailed,
        extraTurnGranted: false,
        phase: 'END_TURN',
        pendingDecision: null,
      };
    }

    case 'REPAIR_BUILDINGS': {
      let totalFee = 0;
      for (const prop of Object.values(state.properties)) {
        if (prop.ownerId !== playerId) continue;
        if (prop.hasHotel) totalFee += effect.perHotel;
        else if (prop.houses > 0) totalFee += prop.houses * effect.perHouse;
      }
      if (totalFee <= 0) {
        return { ...state, phase: 'END_TURN', pendingDecision: null };
      }
      return requirePaymentOrDebt(
        state,
        playerId,
        'BANK',
        totalFee,
        `CARD_REPAIR:${card.id}`,
        'END_TURN', events
      );
    }

    case 'FESTIVAL_CITY_BOOST': {
      const owned = Object.values(state.properties).filter(
        (p) => p.ownerId === playerId && !p.isMortgaged
      );
      if (owned.length === 0) {
        return { ...state, phase: 'END_TURN', pendingDecision: null };
      }
      const targetTileId = owned[0].tileId;
      events.push({
        type: 'FESTIVAL_MULTIPLIER_APPLIED',
        playerId,
        tileId: targetTileId,
        multiplier: effect.multiplier,
      });
      const boosted = updateProperty(state, targetTileId, (prop) => ({
        ...prop,
        festivalMultiplier: nextFestivalMultiplier(state.config.rulesOptions.festivalGrowth, prop.festivalMultiplier, effect.multiplier),
      }));
      return { ...boosted, phase: 'END_TURN', pendingDecision: null };
    }

    case 'MOVE_TO_TILE': {
      const totalTiles = location.tiles.length;
      const targetIndex = ((effect.targetTileIndex % totalTiles) + totalTiles) % totalTiles;
      const fromIndex = player.positionIndex;
      const passedGo = effect.collectGoSalary && targetIndex < fromIndex;

      const pathIndices: number[] = [];
      let curr = fromIndex;
      while (curr !== targetIndex) {
        curr = (curr + 1) % totalTiles;
        pathIndices.push(curr);
      }

      let movedState = updatePlayer(state, playerId, (p) => ({
        ...p,
        positionIndex: targetIndex,
      }));

      events.push({
        type: 'PLAYER_MOVED',
        playerId,
        fromIndex,
        toIndex: targetIndex,
        pathIndices,
        passedGo,
      });

      if (passedGo || targetIndex === 0) {
        const salary = state.config.rulesOptions.passGoSalary;
        movedState = moveMoney(events, movedState, 'BANK', playerId, salary, 'PASS_GO');
        events.push({
          type: 'PASSED_GO_SALARY',
          playerId,
          amount: salary,
        });
      }

      const diceSum = state.lastDice ? state.lastDice[0] + state.lastDice[1] : 7;
      return resolveLandingTile(
        { ...movedState, pendingDecision: null },
        location,
        playerId,
        diceSum,
        events
      );
    }

    case 'MOVE_STEPS': {
      const totalTiles = location.tiles.length;
      const fromIndex = player.positionIndex;
      const toIndex = (((fromIndex + effect.steps) % totalTiles) + totalTiles) % totalTiles;
      const pathIndices = [toIndex];
      const movedState = updatePlayer(state, playerId, (p) => ({
        ...p,
        positionIndex: toIndex,
      }));
      events.push({
        type: 'PLAYER_MOVED',
        playerId,
        fromIndex,
        toIndex,
        pathIndices,
        passedGo: false,
      });
      const diceSum = state.lastDice ? state.lastDice[0] + state.lastDice[1] : 7;
      return resolveLandingTile(
        { ...movedState, pendingDecision: null },
        location,
        playerId,
        diceSum,
        events
      );
    }
  }
}

/**
 * Executes bankruptcy settlement for `playerId` in favor of `creditor` ('BANK' or PlayerId).
 */
function executeBankruptcy(
  state: GameState,
  location: LocationPack,
  playerId: PlayerId,
  creditor: PlayerId | 'BANK',
  events: GameDomainEvent[]
): GameState {
  const player = getPlayer(state, playerId);
  if (!player) return state;

  let current = state;

  // Transfer remaining cash if creditor is another player
  if (creditor !== 'BANK' && player.money > 0) {
    current = moveMoney(events, current, playerId, creditor, player.money, 'BANKRUPTCY_CASH');
  }

  let returnedHouses = 0;
  let returnedHotels = 0;
  const updatedProps: Record<TileId, PropertyState> = { ...current.properties };

  for (const [tileId, prop] of Object.entries(updatedProps)) {
    if (prop.ownerId !== playerId) continue;
    returnedHouses += prop.houses;
    if (prop.hasHotel) returnedHotels += 1;

    if (creditor === 'BANK' || current.config.rulesOptions.bankruptLand === 'FREE') {
      updatedProps[tileId] = {
        ...prop,
        ownerId: null,
        houses: 0,
        hasHotel: false,
        isMortgaged: false,
        festivalMultiplier: 1,
      };
    } else {
      updatedProps[tileId] = {
        ...prop,
        ownerId: creditor,
        houses: 0,
        hasHotel: false,
      };
    }
  }

  current = {
    ...current,
    properties: updatedProps,
    bank: {
      ...current.bank,
      housesRemaining: Math.min(
        current.config.rulesOptions.maxHousesInventory,
        current.bank.housesRemaining + returnedHouses
      ),
      hotelsRemaining: Math.min(
        current.config.rulesOptions.maxHotelsInventory,
        current.bank.hotelsRemaining + returnedHotels
      ),
    },
    players: current.players.map((p) =>
      p.id === playerId
        ? {
            ...p,
            money: 0,
            isBankrupt: true,
            inJail: false,
            jailTurnsRemaining: 0,
            consecutiveDoubles: 0,
          }
        : p
    ),
    pendingDecision: null,
    extraTurnGranted: false,
    phase: 'END_TURN',
  };

  events.push({
    type: 'PLAYER_BANKRUPT',
    playerId,
    creditor,
  });

  // Check if only 1 solvent player remains
  const solvent = getSolventPlayers(current);
  if (solvent.length <= 1) {
    const winnerId = solvent[0]?.id ?? null;
    events.push({
      type: 'GAME_OVER',
      winnerId,
      reason: 'LAST_SOLVENT_PLAYER',
    });
    return {
      ...current,
      phase: 'GAME_OVER',
      winnerId,
      endReason: 'LAST_SOLVENT_PLAYER',
    };
  }

  return current;
}

/**
 * Advances to the next solvent player (or grants extra turn on doubles).
 */
function advanceTurn(
  state: GameState,
  location: LocationPack,
  events: GameDomainEvent[]
): GameState {
  const solvent = getSolventPlayers(state);
  if (solvent.length <= 1) {
    const winnerId = solvent[0]?.id ?? null;
    events.push({
      type: 'GAME_OVER',
      winnerId,
      reason: 'LAST_SOLVENT_PLAYER',
    });
    return {
      ...state,
      phase: 'GAME_OVER',
      winnerId,
      endReason: 'LAST_SOLVENT_PLAYER',
      pendingDecision: null,
    };
  }

  const currentPlayer = getPlayer(state, state.activePlayerId);
  if (state.extraTurnGranted && currentPlayer && !currentPlayer.inJail && !currentPlayer.isBankrupt) {
    events.push({
      type: 'TURN_CHANGED',
      previousPlayerId: state.activePlayerId,
      activePlayerId: state.activePlayerId,
      turnNumber: state.turnNumber,
    });
    return {
      ...state,
      phase: 'PRE_ROLL',
      hasRolledThisTurn: false,
      stopUpgradeUsed: false,
      extraTurnGranted: false,
      pendingDecision: null,
    };
  }

  // Find next non-bankrupt player in seat order
  const currentIdx = state.players.findIndex((p) => p.id === state.activePlayerId);
  let nextPlayer = state.players[0];
  let wrappedRound = false;

  for (let offset = 1; offset <= state.players.length; offset++) {
    const idx = (currentIdx + offset) % state.players.length;
    if (idx <= currentIdx) {
      wrappedRound = true;
    }
    const candidate = state.players[idx];
    if (!candidate.isBankrupt) {
      nextPlayer = candidate;
      break;
    }
  }

  const nextTurnNumber = wrappedRound ? state.turnNumber + 1 : state.turnNumber;

  if (nextTurnNumber > state.config.rulesOptions.turnLimit) {
    // Evaluate highest net worth winner
    const sorted = [...solvent].sort((a, b) => {
      const nwA = calculatePlayerNetWorth(state, location, a.id).netWorth;
      const nwB = calculatePlayerNetWorth(state, location, b.id).netWorth;
      return nwB - nwA;
    });
    const winnerId = sorted[0]?.id ?? null;
    events.push({
      type: 'GAME_OVER',
      winnerId,
      reason: 'TURN_LIMIT',
    });
    return {
      ...state,
      phase: 'GAME_OVER',
      winnerId,
      endReason: 'TURN_LIMIT',
      pendingDecision: null,
    };
  }

  events.push({
    type: 'TURN_CHANGED',
    previousPlayerId: state.activePlayerId,
    activePlayerId: nextPlayer.id,
    turnNumber: nextTurnNumber,
  });

  return {
    ...state,
    phase: 'PRE_ROLL',
    turnNumber: nextTurnNumber,
    activePlayerId: nextPlayer.id,
    hasRolledThisTurn: false,
      stopUpgradeUsed: false,
    extraTurnGranted: false,
    pendingDecision: null,
  };
}

/**
 * Base composition ruleset shared by Classic and Festival modes.
 */
export class BaseComposableRuleset implements Ruleset {
  readonly id: string;
  readonly version: string;
  readonly name: { readonly vi: string; readonly en: string };
  readonly description: { readonly vi: string; readonly en: string };

  constructor(meta: {
    id: string;
    version: string;
    name: { vi: string; en: string };
    description: { vi: string; en: string };
  }) {
    this.id = meta.id;
    this.version = meta.version;
    this.name = meta.name;
    this.description = meta.description;
  }

  supportsLocation(location: LocationPack): boolean {
    return location.compatibleRulesets.includes(this.id);
  }

  createInitialState(setup: GameSetup, location: LocationPack, rng: RandomSource): GameState {
    const opts = { ...DEFAULT_RULES_OPTIONS, ...setup.config.rulesOptions };
    const players: PlayerState[] = setup.players.map((p) => ({
      id: p.id,
      seatIndex: p.seatIndex,
      name: p.name,
      tokenId: p.tokenId,
      avatarDataUrl: p.avatarDataUrl,
      isBot: p.isBot,
      botDifficulty: p.botDifficulty ?? 'NORMAL',
      connectionStatus: 'CONNECTED',
      money: opts.startingMoney,
      positionIndex: 0,
      inJail: false,
      jailTurnsRemaining: 0,
      consecutiveDoubles: 0,
      jailFreeCards: 0,
      isBankrupt: false,
      shieldActive: false,
    }));

    const properties: Record<TileId, PropertyState> = {};
    for (const tile of location.tiles) {
      if (isOwnableTile(tile)) {
        properties[tile.id] = {
          tileId: tile.id,
          ownerId: null,
          houses: 0,
          hasHotel: false,
          isMortgaged: false,
          festivalMultiplier: 1,
        };
      }
    }

    const decks: Record<DeckId, CardDeckRuntime> = {
      chance: { deckId: 'chance', drawPile: [], discardPile: [] },
      community: { deckId: 'community', drawPile: [], discardPile: [] },
    };

    for (const deck of location.decks) {
      decks[deck.id] = {
        deckId: deck.id,
        drawPile: shuffleDeterministic(
          deck.cards.map((c) => c.id),
          rng
        ),
        discardPile: [],
      };
    }

    const firstPlayerId = players[0]?.id ?? 'player-1';

    return {
      roomCode: setup.roomCode,
      stateVersion: 1,
      eventSeq: 1,
      config: {
        ...setup.config,
        rulesOptions: opts,
      },
      phase: 'PRE_ROLL',
      turnNumber: 1,
      activePlayerId: firstPlayerId,
      lastDice: null,
      hasRolledThisTurn: false,
      stopUpgradeUsed: false,
      extraTurnGranted: false,
      players,
      properties,
      bank: {
        housesRemaining: opts.maxHousesInventory,
        hotelsRemaining: opts.maxHotelsInventory,
        freeParkingJackpot: 0,
      },
      decks,
      pendingDecision: null,
      activeAuction: null,
      activeTrade: null,
      ledger: [],
      recentEvents: [
        {
          type: 'GAME_STARTED',
          locationPackId: location.id,
          rulesetId: this.id,
          firstPlayerId,
        },
      ],
      processedCommandIds: [],
      winnerId: null,
      endReason: null,
    };
  }

  getLegalActions(state: GameState, location: LocationPack, actorId: PlayerId): readonly GameActionType[] {
    if (state.phase === 'GAME_OVER') return [];

    const player = getPlayer(state, actorId);
    if (!player || player.isBankrupt) return [];

    // Auction phase allows active bidder to bid or pass
    if (state.phase === 'AUCTION' && state.activeAuction) {
      if (state.activeAuction.activeBidderId !== actorId) return [];
      const actions: GameActionType[] = ['PASS_AUCTION'];
      const nextMinBid =
        state.activeAuction.highestBidderId === null
          ? state.activeAuction.currentBid
          : state.activeAuction.currentBid + state.activeAuction.minIncrement;
      if (player.money >= nextMinBid) {
        actions.unshift('PLACE_BID');
      }
      return actions;
    }

    // Trade response allows recipient to accept/decline
    if (state.phase === 'TRADE' && state.activeTrade) {
      if (state.activeTrade.toPlayerId === actorId) {
        return ['RESPOND_TRADE'];
      }
      return [];
    }

    // All other phases require actorId === activePlayerId
    if (state.activePlayerId !== actorId) return [];

    switch (state.phase) {
      case 'PRE_ROLL': {
        if (player.inJail) {
          const actions: GameActionType[] = ['ATTEMPT_JAIL_DOUBLES'];
          if (player.money >= state.config.rulesOptions.jailBail) {
            actions.unshift('PAY_JAIL_BAIL');
          }
          if (player.jailFreeCards > 0) {
            actions.unshift('USE_JAIL_CARD');
          }
          return actions;
        }
        const actions: GameActionType[] = ['ROLL_DICE'];
        this.appendManagementActions(state, location, player, actions);
        return actions;
      }

      case 'DECISION': {
        const decision = state.pendingDecision;
        if (!decision || decision.playerId !== actorId) return ['END_TURN'];

        if (decision.type === 'BUY_OR_DECLINE') {
          const actions: GameActionType[] = ['DECLINE_PROPERTY'];
          if (player.money >= decision.price) {
            actions.unshift('BUY_PROPERTY');
          }
          return actions;
        }
        if (decision.type === 'CARD_ACKNOWLEDGE') {
          return ['ACKNOWLEDGE_CARD'];
        }
        if (decision.type === 'FESTIVAL_SELECT_CITY') {
          return ['SELECT_FESTIVAL_CITY'];
        }
        if (decision.type === 'AIRPORT_DESTINATION') {
          return ['SELECT_AIRPORT_DESTINATION', 'END_TURN'];
        }
        return ['END_TURN'];
      }

      case 'DEBT': {
        const decision = state.pendingDecision;
        const actions: GameActionType[] = ['DECLARE_BANKRUPTCY'];
        if (decision && decision.type === 'SETTLE_DEBT' && player.money >= decision.amountOwed) {
          actions.unshift('PAY_DEBT');
        }
        // Check if player can sell buildings or mortgage properties to raise cash
        for (const tile of location.tiles) {
          if (tile.type === 'PROPERTY') {
            if (canSellBuildingOnProperty(state, location, actorId, tile.id).allowed) {
              if (!actions.includes('SELL_BUILDING')) actions.unshift('SELL_BUILDING');
            }
          }
          if (state.config.rulesOptions.sellLand && !actions.includes('SELL_PROPERTY') && canSellLand(state, location, actorId, tile.id).allowed) {
            actions.unshift('SELL_PROPERTY');
          }
          if (isOwnableTile(tile) && state.config.rulesOptions.allowMortgage) {
            const prop = state.properties[tile.id];
            if (prop && prop.ownerId === actorId && !prop.isMortgaged && prop.houses === 0 && !prop.hasHotel) {
              if (!actions.includes('MORTGAGE_PROPERTY')) actions.unshift('MORTGAGE_PROPERTY');
            }
          }
        }
        return actions;
      }

      case 'END_TURN': {
        const actions: GameActionType[] = ['END_TURN'];
        this.appendManagementActions(state, location, player, actions);
        return actions;
      }

      default:
        return [];
    }
  }

  private appendManagementActions(
    state: GameState,
    location: LocationPack,
    player: PlayerState,
    actions: GameActionType[]
  ): void {
    for (const tile of location.tiles) {
      if (!isOwnableTile(tile)) continue;
      const prop = state.properties[tile.id];
      if (!prop || prop.ownerId !== player.id) continue;

      if (tile.type === 'PROPERTY') {
        const buildHouse = canBuildOnProperty(state, location, player.id, tile.id, 'HOUSE');
        if (buildHouse.allowed && player.money >= buildHouse.cost && !actions.includes('BUILD_HOUSE')) {
          actions.push('BUILD_HOUSE');
        }
        const buildHotel = canBuildOnProperty(state, location, player.id, tile.id, 'HOTEL');
        if (buildHotel.allowed && player.money >= buildHotel.cost && !actions.includes('BUILD_HOTEL')) {
          actions.push('BUILD_HOTEL');
        }
        if (
          canSellBuildingOnProperty(state, location, player.id, tile.id).allowed &&
          !actions.includes('SELL_BUILDING')
        ) {
          actions.push('SELL_BUILDING');
        }
      }

      if (state.config.rulesOptions.sellLand && !actions.includes('SELL_PROPERTY') && canSellLand(state, location, player.id, tile.id).allowed) {
        actions.push('SELL_PROPERTY');
      }

      if (state.config.rulesOptions.allowMortgage) {
        if (!prop.isMortgaged && prop.houses === 0 && !prop.hasHotel && !actions.includes('MORTGAGE_PROPERTY')) {
          actions.push('MORTGAGE_PROPERTY');
        }
        const unmortgageCost = Math.ceil(
          tile.mortgageValue * (1 + state.config.rulesOptions.mortgageInterestRate)
        );
        if (prop.isMortgaged && player.money >= unmortgageCost && !actions.includes('UNMORTGAGE_PROPERTY')) {
          actions.push('UNMORTGAGE_PROPERTY');
        }
      }
    }

    if (
      state.config.rulesOptions.allowTrading &&
      getSolventPlayers(state).length > 1 &&
      !actions.includes('PROPOSE_TRADE')
    ) {
      actions.push('PROPOSE_TRADE');
    }
  }

  applyAction(
    state: GameState,
    location: LocationPack,
    actorId: PlayerId,
    action: GameAction,
    rng: RandomSource
  ): ActionResult {
    if (state.phase === 'GAME_OVER') {
      return makeError(
        'INVALID_GAME_PHASE',
        'Trận đấu đã kết thúc.',
        'The match is already over.'
      );
    }

    if (state.processedCommandIds.includes(action.commandId)) {
      return makeError(
        'COMMAND_DUPLICATE',
        'Lệnh này đã được xử lý.',
        'This command has already been processed.'
      );
    }

    const legalTypes = this.getLegalActions(state, location, actorId);
    if (!legalTypes.includes(action.type)) {
      const isWrongActor =
        state.phase !== 'AUCTION' && state.phase !== 'TRADE' && state.activePlayerId !== actorId;
      return makeError(
        isWrongActor ? 'NOT_ACTIVE_PLAYER' : 'ILLEGAL_ACTION',
        isWrongActor ? 'Chưa đến lượt của bạn.' : `Hành động ${action.type} không hợp lệ ở trạng thái hiện tại.`,
        isWrongActor ? 'It is not your turn.' : `Action ${action.type} is not legal in the current state.`
      );
    }

    const events: GameDomainEvent[] = [];
    let nextState = state;

    switch (action.type) {
      case 'ROLL_DICE': {
        const player = getPlayer(nextState, actorId)!;
        const d1 = rng.nextInt(1, 6);
        const d2 = rng.nextInt(1, 6);
        const sum = d1 + d2;
        const isDoubles = d1 === d2;
        const consecutiveDoubles = isDoubles ? player.consecutiveDoubles + 1 : 0;

        events.push({
          type: 'DICE_ROLLED',
          playerId: actorId,
          dice: [d1, d2],
          sum,
          isDoubles,
        });

        nextState = {
          ...nextState,
          lastDice: [d1, d2],
          hasRolledThisTurn: true,
        };

        // Check 3 consecutive doubles -> immediate Jail
        if (consecutiveDoubles >= nextState.config.rulesOptions.consecutiveDoublesToJail) {
          const jailIndex = findJailTileIndex(location);
          events.push({
            type: 'PLAYER_JAILED',
            playerId: actorId,
            reason: 'THREE_DOUBLES',
          });
          nextState = updatePlayer(nextState, actorId, (p) => ({
            ...p,
            positionIndex: jailIndex,
            inJail: true,
            jailTurnsRemaining: nextState.config.rulesOptions.maxJailTurns,
            consecutiveDoubles: 0,
          }));
          nextState = {
            ...nextState,
            extraTurnGranted: false,
            phase: 'END_TURN',
            pendingDecision: null,
          };
          break;
        }

        // Normal clockwise movement along logical index 0..N-1
        const totalTiles = location.tiles.length;
        const fromIndex = player.positionIndex;
        const toIndex = (fromIndex + sum) % totalTiles;
        const passedGo = fromIndex + sum >= totalTiles;

        const pathIndices: number[] = [];
        for (let step = 1; step <= sum; step++) {
          pathIndices.push((fromIndex + step) % totalTiles);
        }

        nextState = updatePlayer(nextState, actorId, (p) => ({
          ...p,
          positionIndex: toIndex,
          consecutiveDoubles,
        }));

        nextState = {
          ...nextState,
          extraTurnGranted: isDoubles,
        };

        events.push({
          type: 'PLAYER_MOVED',
          playerId: actorId,
          fromIndex,
          toIndex,
          pathIndices,
          passedGo,
        });

        if (passedGo) {
          const salary = nextState.config.rulesOptions.passGoSalary;
          nextState = moveMoney(events, nextState, 'BANK', actorId, salary, 'PASS_GO');
          events.push({
            type: 'PASSED_GO_SALARY',
            playerId: actorId,
            amount: salary,
          });
        }

        nextState = resolveLandingTile(nextState, location, actorId, sum, events);
        break;
      }

      case 'PAY_JAIL_BAIL': {
        const player = getPlayer(nextState, actorId)!;
        const bail = nextState.config.rulesOptions.jailBail;
        if (player.money < bail) {
          return makeError(
            'INSUFFICIENT_FUNDS',
            'Không đủ tiền nộp bảo lãnh.',
            'Insufficient funds to pay jail bail.'
          );
        }
        nextState = moveMoney(events, nextState, actorId, 'BANK', bail, 'JAIL_BAIL');
        nextState = updatePlayer(nextState, actorId, (p) => ({
          ...p,
          inJail: false,
          jailTurnsRemaining: 0,
          consecutiveDoubles: 0,
        }));
        events.push({
          type: 'PLAYER_RELEASED_FROM_JAIL',
          playerId: actorId,
          method: 'BAIL',
        });
        break;
      }

      case 'USE_JAIL_CARD': {
        const player = getPlayer(nextState, actorId)!;
        if (player.jailFreeCards <= 0) {
          return makeError('ILLEGAL_ACTION', 'Bạn không có thẻ Ra Tù.', 'You have no Get Out of Jail Free card.');
        }
        nextState = updatePlayer(nextState, actorId, (p) => ({
          ...p,
          inJail: false,
          jailTurnsRemaining: 0,
          jailFreeCards: p.jailFreeCards - 1,
          consecutiveDoubles: 0,
        }));
        events.push({
          type: 'PLAYER_RELEASED_FROM_JAIL',
          playerId: actorId,
          method: 'CARD',
        });
        break;
      }

      case 'ATTEMPT_JAIL_DOUBLES': {
        const player = getPlayer(nextState, actorId)!;
        const d1 = rng.nextInt(1, 6);
        const d2 = rng.nextInt(1, 6);
        const sum = d1 + d2;
        const isDoubles = d1 === d2;

        events.push({
          type: 'DICE_ROLLED',
          playerId: actorId,
          dice: [d1, d2],
          sum,
          isDoubles,
        });

        nextState = {
          ...nextState,
          lastDice: [d1, d2],
          hasRolledThisTurn: true,
        };

        if (isDoubles) {
          // Released via doubles: move by dice sum, but do NOT grant extra turn
          const totalTiles = location.tiles.length;
          const fromIndex = player.positionIndex;
          const toIndex = (fromIndex + sum) % totalTiles;
          const pathIndices: number[] = [];
          for (let step = 1; step <= sum; step++) {
            pathIndices.push((fromIndex + step) % totalTiles);
          }

          nextState = updatePlayer(nextState, actorId, (p) => ({
            ...p,
            inJail: false,
            jailTurnsRemaining: 0,
            consecutiveDoubles: 0,
            positionIndex: toIndex,
          }));
          nextState = { ...nextState, extraTurnGranted: false };

          events.push({
            type: 'PLAYER_RELEASED_FROM_JAIL',
            playerId: actorId,
            method: 'DOUBLES',
          });
          events.push({
            type: 'PLAYER_MOVED',
            playerId: actorId,
            fromIndex,
            toIndex,
            pathIndices,
            passedGo: false,
          });

          nextState = resolveLandingTile(nextState, location, actorId, sum, events);
        } else {
          const remaining = player.jailTurnsRemaining - 1;
          if (remaining <= 0) {
            // Forced exit after max attempts: pay bail and move
            const bail = nextState.config.rulesOptions.jailBail;
            nextState = updatePlayer(nextState, actorId, (p) => ({
              ...p,
              inJail: false,
              jailTurnsRemaining: 0,
              consecutiveDoubles: 0,
            }));
            events.push({
              type: 'PLAYER_RELEASED_FROM_JAIL',
              playerId: actorId,
              method: 'EXPIRED',
            });
            nextState = requirePaymentOrDebt(
              nextState,
              actorId,
              'BANK',
              bail,
              'JAIL_EXPIRED_BAIL',
              'END_TURN', events
            );
          } else {
            events.push({ type: 'JAIL_ROLL_FAILED', playerId: actorId, turnsRemaining: remaining });
            nextState = updatePlayer(nextState, actorId, (p) => ({
              ...p,
              jailTurnsRemaining: remaining,
            }));
            nextState = {
              ...nextState,
              extraTurnGranted: false,
              phase: 'END_TURN',
              pendingDecision: null,
            };
          }
        }
        break;
      }

      case 'BUY_PROPERTY': {
        const decision = nextState.pendingDecision;
        if (!decision || decision.type !== 'BUY_OR_DECLINE' || decision.tileId !== action.tileId) {
          return makeError('ILLEGAL_ACTION', 'Không thể mua ô này.', 'Cannot buy this property now.');
        }
        const player = getPlayer(nextState, actorId)!;
        if (player.money < decision.price) {
          return makeError('INSUFFICIENT_FUNDS', 'Không đủ tiền mua tài sản.', 'Insufficient funds to buy property.');
        }

        nextState = moveMoney(events, nextState, actorId, 'BANK', decision.price, `BUY:${action.tileId}`);
        nextState = updateProperty(nextState, action.tileId, (prop) => ({
          ...prop,
          ownerId: actorId,
          isMortgaged: false,
        }));

        events.push({
          type: 'PROPERTY_BOUGHT',
          playerId: actorId,
          tileId: action.tileId,
          price: decision.price,
        });

        if (checkFestivalMonopolyLineWin(nextState, location, actorId)) {
          events.push({
            type: 'GAME_OVER',
            winnerId: actorId,
            reason: 'FESTIVAL_MONOPOLY_LINE',
          });
          nextState = {
            ...nextState,
            phase: 'GAME_OVER',
            winnerId: actorId,
            endReason: 'FESTIVAL_MONOPOLY_LINE',
            pendingDecision: null,
          };
          break;
        }

        nextState = {
          ...nextState,
          phase: 'END_TURN',
          pendingDecision: null,
        };
        break;
      }

      case 'DECLINE_PROPERTY': {
        const decision = nextState.pendingDecision;
        if (!decision || decision.type !== 'BUY_OR_DECLINE') {
          return makeError('ILLEGAL_ACTION', 'Không có quyền từ chối mua lúc này.', 'No pending property purchase.');
        }

        const tile = getTileById(location, decision.tileId);
        events.push({ type: 'PROPERTY_DECLINED', playerId: actorId, tileId: decision.tileId });
        if (nextState.config.rulesOptions.auctionOnDecline && tile && isOwnableTile(tile)) {
          const openingBid = Math.max(
            nextState.config.rulesOptions.auctionMinBid,
            Math.floor(tile.price * 0.25)
          );
          const eligible = getSolventPlayers(nextState).filter((p) => p.money >= openingBid);

          if (eligible.length >= 1) {
            events.push({
              type: 'AUCTION_STARTED',
              tileId: tile.id,
              openingBid,
            });
            nextState = {
              ...nextState,
              phase: 'AUCTION',
              pendingDecision: null,
              activeAuction: {
                tileId: tile.id,
                currentBid: openingBid,
                highestBidderId: null,
                eligiblePlayerIds: eligible.map((p) => p.id),
                passedPlayerIds: [],
                activeBidderId: eligible[0].id,
                minIncrement: nextState.config.rulesOptions.auctionMinIncrement,
              },
            };
            break;
          }
        }

        nextState = {
          ...nextState,
          phase: 'END_TURN',
          pendingDecision: null,
        };
        break;
      }

      case 'PLACE_BID': {
        const auction = nextState.activeAuction;
        if (!auction || auction.activeBidderId !== actorId) {
          return makeError('ILLEGAL_ACTION', 'Chưa đến lượt đấu giá của bạn.', 'Not your turn to bid.');
        }
        const player = getPlayer(nextState, actorId)!;
        const minRequired =
          auction.highestBidderId === null
            ? auction.currentBid
            : auction.currentBid + auction.minIncrement;

        if (action.amount < minRequired || player.money < action.amount) {
          return makeError(
            'INSUFFICIENT_FUNDS',
            'Mức giá đấu không hợp lệ hoặc vượt quá số tiền hiện có.',
            'Bid amount is below minimum or exceeds available cash.'
          );
        }

        events.push({
          type: 'AUCTION_BID_PLACED',
          playerId: actorId,
          tileId: auction.tileId,
          amount: action.amount,
        });

        const updatedAuction = {
          ...auction,
          currentBid: action.amount,
          highestBidderId: actorId,
        };

        nextState = this.advanceAuctionState(
          { ...nextState, activeAuction: updatedAuction },
          location,
          events
        );
        break;
      }

      case 'PASS_AUCTION': {
        const auction = nextState.activeAuction;
        if (!auction || auction.activeBidderId !== actorId) {
          return makeError('ILLEGAL_ACTION', 'Chưa đến lượt đấu giá của bạn.', 'Not your turn in auction.');
        }

        const updatedAuction = {
          ...auction,
          passedPlayerIds: [...auction.passedPlayerIds, actorId],
        };
        events.push({ type: 'AUCTION_PASSED', playerId: actorId, tileId: auction.tileId });

        nextState = this.advanceAuctionState(
          { ...nextState, activeAuction: updatedAuction },
          location,
          events
        );
        break;
      }

      case 'ACKNOWLEDGE_CARD': {
        const decision = nextState.pendingDecision;
        if (!decision || decision.type !== 'CARD_ACKNOWLEDGE') {
          return makeError('ILLEGAL_ACTION', 'Không có thẻ cần xác nhận.', 'No card to acknowledge.');
        }
        nextState = applyCardEffect(
          { ...nextState, pendingDecision: null },
          location,
          actorId,
          decision.card,
          events
        );
        break;
      }

      case 'SELECT_FESTIVAL_CITY': {
        const decision = nextState.pendingDecision;
        if (
          !decision ||
          decision.type !== 'FESTIVAL_SELECT_CITY' ||
          !decision.eligibleTileIds.includes(action.tileId)
        ) {
          return makeError('ILLEGAL_ACTION', 'Thành phố lễ hội không hợp lệ.', 'Invalid festival city selection.');
        }
        const currentMult = nextState.properties[action.tileId]?.festivalMultiplier ?? 1;
        const newMult = nextFestivalMultiplier(nextState.config.rulesOptions.festivalGrowth, currentMult);
        nextState = updateProperty(nextState, action.tileId, (prop) => ({
          ...prop,
          festivalMultiplier: newMult,
        }));
        events.push({
          type: 'FESTIVAL_MULTIPLIER_APPLIED',
          playerId: actorId,
          tileId: action.tileId,
          multiplier: newMult,
        });
        nextState = {
          ...nextState,
          phase: 'END_TURN',
          pendingDecision: null,
        };
        break;
      }

      case 'SELECT_AIRPORT_DESTINATION': {
        const decision = nextState.pendingDecision;
        if (
          !decision ||
          decision.type !== 'AIRPORT_DESTINATION' ||
          !decision.destinationTileIds.includes(action.tileId)
        ) {
          return makeError('ILLEGAL_ACTION', 'Điểm đến sân bay không hợp lệ.', 'Invalid airport destination.');
        }
        const targetTile = getTileById(location, action.tileId);
        const player = getPlayer(nextState, actorId)!;
        if (!targetTile || player.money < decision.fee) {
          return makeError('INSUFFICIENT_FUNDS', 'Không đủ phí bay.', 'Insufficient funds for flight.');
        }

        nextState = moveMoney(events, nextState, actorId, 'BANK', decision.fee, 'AIRPORT_FEE');
        const fromIndex = player.positionIndex;
        const toIndex = targetTile.index;
        nextState = updatePlayer(nextState, actorId, (p) => ({
          ...p,
          positionIndex: toIndex,
        }));

        events.push({
          type: 'PLAYER_MOVED',
          playerId: actorId,
          fromIndex,
          toIndex,
          pathIndices: [toIndex],
          passedGo: false,
        });

        const diceSum = nextState.lastDice ? nextState.lastDice[0] + nextState.lastDice[1] : 7;
        nextState = resolveLandingTile(
          { ...nextState, pendingDecision: null },
          location,
          actorId,
          diceSum,
          events
        );
        break;
      }

      case 'BUILD_HOUSE': {
        const check = canBuildOnProperty(nextState, location, actorId, action.tileId, 'HOUSE');
        const player = getPlayer(nextState, actorId)!;
        if (!check.allowed) {
          return makeError(
            'EVEN_BUILD_VIOLATION',
            'Không thỏa điều kiện xây nhà đều theo nhóm màu.',
            `Cannot build house: ${check.reason}`
          );
        }
        if (player.money < check.cost) {
          return makeError('INSUFFICIENT_FUNDS', 'Không đủ tiền xây nhà.', 'Insufficient funds to build house.');
        }

        nextState = moveMoney(events, nextState, actorId, 'BANK', check.cost, `BUILD_HOUSE:${action.tileId}`);
        const newHouses = nextState.properties[action.tileId].houses + 1;
        nextState = markStopUpgrade(nextState, location, actorId, action.tileId);
        nextState = updateProperty(nextState, action.tileId, (prop) => ({
          ...prop,
          houses: newHouses,
        }));
        nextState = {
          ...nextState,
          bank: {
            ...nextState.bank,
            housesRemaining: nextState.bank.housesRemaining - 1,
          },
        };
        events.push({
          type: 'BUILDING_CHANGED',
          playerId: actorId,
          tileId: action.tileId,
          houses: newHouses,
          hasHotel: false,
        });
        break;
      }

      case 'BUILD_HOTEL': {
        const check = canBuildOnProperty(nextState, location, actorId, action.tileId, 'HOTEL');
        const player = getPlayer(nextState, actorId)!;
        if (!check.allowed) {
          return makeError(
            'EVEN_BUILD_VIOLATION',
            'Cần đủ 4 nhà và xây đều trước khi nâng cấp khách sạn.',
            `Cannot build hotel: ${check.reason}`
          );
        }
        if (player.money < check.cost) {
          return makeError('INSUFFICIENT_FUNDS', 'Không đủ tiền nâng cấp khách sạn.', 'Insufficient funds for hotel.');
        }

        nextState = moveMoney(events, nextState, actorId, 'BANK', check.cost, `BUILD_HOTEL:${action.tileId}`);
        nextState = markStopUpgrade(nextState, location, actorId, action.tileId);
        nextState = updateProperty(nextState, action.tileId, (prop) => ({
          ...prop,
          houses: 0,
          hasHotel: true,
        }));
        nextState = {
          ...nextState,
          bank: {
            ...nextState.bank,
            housesRemaining: Math.min(
              nextState.config.rulesOptions.maxHousesInventory,
              nextState.bank.housesRemaining + 4
            ),
            hotelsRemaining: nextState.bank.hotelsRemaining - 1,
          },
        };
        events.push({
          type: 'BUILDING_CHANGED',
          playerId: actorId,
          tileId: action.tileId,
          houses: 0,
          hasHotel: true,
        });
        break;
      }

      case 'SELL_BUILDING': {
        const check = canSellBuildingOnProperty(nextState, location, actorId, action.tileId);
        if (!check.allowed) {
          return makeError('EVEN_BUILD_VIOLATION', 'Không thể bán công trình ở ô này.', 'Cannot sell building on this tile.');
        }
        const prop = nextState.properties[action.tileId];
        nextState = moveMoney(events, nextState, 'BANK', actorId, check.refund, `SELL_BUILDING:${action.tileId}`);

        if (prop.hasHotel) {
          nextState = updateProperty(nextState, action.tileId, (p) => ({
            ...p,
            hasHotel: false,
            houses: 4,
          }));
          nextState = {
            ...nextState,
            bank: {
              ...nextState.bank,
              hotelsRemaining: nextState.bank.hotelsRemaining + 1,
              housesRemaining: Math.max(0, nextState.bank.housesRemaining - 4),
            },
          };
          events.push({
            type: 'BUILDING_CHANGED',
            playerId: actorId,
            tileId: action.tileId,
            houses: 4,
            hasHotel: false,
          });
        } else {
          const remainingHouses = prop.houses - 1;
          nextState = updateProperty(nextState, action.tileId, (p) => ({
            ...p,
            houses: remainingHouses,
          }));
          nextState = {
            ...nextState,
            bank: {
              ...nextState.bank,
              housesRemaining: nextState.bank.housesRemaining + 1,
            },
          };
          events.push({
            type: 'BUILDING_CHANGED',
            playerId: actorId,
            tileId: action.tileId,
            houses: remainingHouses,
            hasHotel: false,
          });
        }
        break;
      }

      case 'SELL_PROPERTY': {
        const sale = canSellLand(nextState, location, actorId, action.tileId);
        if (!nextState.config.rulesOptions.sellLand || !sale.allowed) {
          return makeError('ILLEGAL_ACTION', 'Không thể bán ô đất này.', 'Cannot sell this land.');
        }
        if (sale.refund > 0) nextState = moveMoney(events, nextState, 'BANK', actorId, sale.refund, `SELL_PROPERTY:${action.tileId}`);
        nextState = updateProperty(nextState, action.tileId, (p) => ({
          ...p,
          ownerId: null,
          isMortgaged: false,
          festivalMultiplier: 1,
        }));
        events.push({ type: 'PROPERTY_SOLD', playerId: actorId, tileId: action.tileId, refund: sale.refund });
        break;
      }

      case 'MORTGAGE_PROPERTY': {
        const tile = getTileById(location, action.tileId);
        const prop = nextState.properties[action.tileId];
        if (!tile || !isOwnableTile(tile) || !prop || prop.ownerId !== actorId) {
          return makeError('PROPERTY_NOT_FOUND', 'Tài sản không hợp lệ.', 'Invalid property.');
        }
        if (prop.isMortgaged || prop.houses > 0 || prop.hasHotel) {
          return makeError(
            'ILLEGAL_ACTION',
            'Không thể thế chấp tài sản đang có nhà/khách sạn.',
            'Cannot mortgage property with buildings.'
          );
        }

        nextState = moveMoney(events, 
          nextState,
          'BANK',
          actorId,
          tile.mortgageValue,
          `MORTGAGE:${action.tileId}`
        );
        nextState = updateProperty(nextState, action.tileId, (p) => ({
          ...p,
          isMortgaged: true,
        }));
        events.push({
          type: 'PROPERTY_MORTGAGE_CHANGED',
          playerId: actorId,
          tileId: action.tileId,
          isMortgaged: true,
        });
        break;
      }

      case 'UNMORTGAGE_PROPERTY': {
        const tile = getTileById(location, action.tileId);
        const prop = nextState.properties[action.tileId];
        const player = getPlayer(nextState, actorId)!;
        if (!tile || !isOwnableTile(tile) || !prop || prop.ownerId !== actorId || !prop.isMortgaged) {
          return makeError('ILLEGAL_ACTION', 'Tài sản chưa thế chấp.', 'Property is not mortgaged.');
        }
        const cost = Math.ceil(
          tile.mortgageValue * (1 + nextState.config.rulesOptions.mortgageInterestRate)
        );
        if (player.money < cost) {
          return makeError('INSUFFICIENT_FUNDS', 'Không đủ tiền chuộc tài sản.', 'Insufficient funds to unmortgage.');
        }

        nextState = moveMoney(events, nextState, actorId, 'BANK', cost, `UNMORTGAGE:${action.tileId}`);
        nextState = updateProperty(nextState, action.tileId, (p) => ({
          ...p,
          isMortgaged: false,
        }));
        events.push({
          type: 'PROPERTY_MORTGAGE_CHANGED',
          playerId: actorId,
          tileId: action.tileId,
          isMortgaged: false,
        });
        break;
      }

      case 'PAY_DEBT': {
        const decision = nextState.pendingDecision;
        const player = getPlayer(nextState, actorId)!;
        if (!decision || decision.type !== 'SETTLE_DEBT') {
          return makeError('ILLEGAL_ACTION', 'Không có khoản nợ cần thanh toán.', 'No active debt to settle.');
        }
        if (player.money < decision.amountOwed) {
          return makeError(
            'INSUFFICIENT_FUNDS',
            'Bạn cần bán nhà hoặc thế chấp tài sản trước khi thanh toán nợ.',
            'Raise more cash by selling buildings or mortgaging before paying debt.'
          );
        }
        nextState = moveMoney(events, 
          nextState,
          actorId,
          decision.creditor,
          decision.amountOwed,
          decision.reason
        );
        nextState = {
          ...nextState,
          phase: 'END_TURN',
          pendingDecision: null,
        };
        break;
      }

      case 'DECLARE_BANKRUPTCY': {
        const decision = nextState.pendingDecision;
        const creditor = decision && decision.type === 'SETTLE_DEBT' ? decision.creditor : 'BANK';
        nextState = executeBankruptcy(nextState, location, actorId, creditor, events);
        if (nextState.phase !== 'GAME_OVER') {
          nextState = advanceTurn(nextState, location, events);
        }
        break;
      }

      case 'PROPOSE_TRADE': {
        if (!nextState.config.rulesOptions.allowTrading) {
          return makeError('ILLEGAL_ACTION', 'Chế độ này không bật giao dịch.', 'Trading is disabled.');
        }
        const fromPlayer = getPlayer(nextState, actorId);
        const toPlayer = getPlayer(nextState, action.toPlayerId);
        if (!fromPlayer || !toPlayer || toPlayer.isBankrupt || fromPlayer.id === toPlayer.id) {
          return makeError('TRADE_INVALID', 'Người nhận giao dịch không hợp lệ.', 'Invalid trade recipient.');
        }
        if (action.offeredMoney < 0 || action.requestedMoney < 0) {
          return makeError('TRADE_INVALID', 'Số tiền giao dịch không hợp lệ.', 'Invalid trade cash amount.');
        }
        if (fromPlayer.money < action.offeredMoney || toPlayer.money < action.requestedMoney) {
          return makeError('INSUFFICIENT_FUNDS', 'Một bên không đủ tiền mặt cho giao dịch.', 'Insufficient cash for trade.');
        }

        for (const tileId of action.offeredTileIds) {
          const prop = nextState.properties[tileId];
          if (!prop || prop.ownerId !== fromPlayer.id || prop.houses > 0 || prop.hasHotel) {
            return makeError(
              'TRADE_INVALID',
              'Tài sản đưa ra phải thuộc sở hữu và không có nhà/khách sạn.',
              'Offered property must be owned and unimproved.'
            );
          }
        }
        for (const tileId of action.requestedTileIds) {
          const prop = nextState.properties[tileId];
          if (!prop || prop.ownerId !== toPlayer.id || prop.houses > 0 || prop.hasHotel) {
            return makeError(
              'TRADE_INVALID',
              'Tài sản yêu cầu phải thuộc sở hữu đối phương và không có nhà/khách sạn.',
              'Requested property must be owned by recipient and unimproved.'
            );
          }
        }

        const tradeId = `trade-${nextState.stateVersion}-${action.commandId}`;
        events.push({ type: 'TRADE_PROPOSED', fromPlayerId: actorId, toPlayerId: action.toPlayerId });
        nextState = {
          ...nextState,
          phase: 'TRADE',
          activeTrade: {
            id: tradeId,
            fromPlayerId: actorId,
            toPlayerId: action.toPlayerId,
            offerCash: action.offeredMoney,
            requestCash: action.requestedMoney,
            offerTileIds: action.offeredTileIds,
            requestTileIds: action.requestedTileIds,
            offeredTileIds: action.offeredTileIds,
            requestedTileIds: action.requestedTileIds,
            offeredMoney: action.offeredMoney,
            requestedMoney: action.requestedMoney,
          },
        };
        break;
      }

      case 'RESPOND_TRADE': {
        const trade = nextState.activeTrade;
        if (!trade || (action.tradeId && trade.id !== action.tradeId) || trade.toPlayerId !== actorId) {
          return makeError('TRADE_INVALID', 'Đề nghị giao dịch không hợp lệ.', 'Invalid trade offer.');
        }

        const resumePhase: 'PRE_ROLL' | 'END_TURN' = nextState.hasRolledThisTurn ? 'END_TURN' : 'PRE_ROLL';

        if (!action.accept) {
          events.push({
            type: 'TRADE_DECLINED',
            fromPlayerId: trade.fromPlayerId,
            toPlayerId: trade.toPlayerId,
          });
          nextState = {
            ...nextState,
            phase: resumePhase,
            activeTrade: null,
          };
          break;
        }

        const fromPlayer = getPlayer(nextState, trade.fromPlayerId);
        const toPlayer = getPlayer(nextState, trade.toPlayerId);
        const offerCash = trade.offerCash ?? trade.offeredMoney ?? 0;
        const requestCash = trade.requestCash ?? trade.requestedMoney ?? 0;
        const offerTileIds = trade.offerTileIds ?? trade.offeredTileIds ?? [];
        const requestTileIds = trade.requestTileIds ?? trade.requestedTileIds ?? [];

        if (
          !fromPlayer ||
          !toPlayer ||
          fromPlayer.money < offerCash ||
          toPlayer.money < requestCash
        ) {
          return makeError('INSUFFICIENT_FUNDS', 'Không đủ tiền mặt để hoàn tất giao dịch.', 'Insufficient cash to complete trade.');
        }

        if (offerCash > 0) {
          nextState = moveMoney(events, nextState, trade.fromPlayerId, trade.toPlayerId, offerCash, `TRADE:${trade.id}`);
        }
        if (requestCash > 0) {
          nextState = moveMoney(events, nextState, trade.toPlayerId, trade.fromPlayerId, requestCash, `TRADE:${trade.id}`);
        }

        for (const tileId of offerTileIds) {
          nextState = updateProperty(nextState, tileId, (p) => ({
            ...p,
            ownerId: trade.toPlayerId,
          }));
        }
        for (const tileId of requestTileIds) {
          nextState = updateProperty(nextState, tileId, (p) => ({
            ...p,
            ownerId: trade.fromPlayerId,
          }));
        }

        nextState = {
          ...nextState,
          phase: resumePhase,
          activeTrade: null,
        };
        events.push({
          type: 'TRADE_COMPLETED',
          fromPlayerId: trade.fromPlayerId,
          toPlayerId: trade.toPlayerId,
        });
        for (const id of [trade.fromPlayerId, trade.toPlayerId]) {
          if (nextState.phase !== 'GAME_OVER' && checkFestivalMonopolyLineWin(nextState, location, id)) {
            events.push({ type: 'GAME_OVER', winnerId: id, reason: 'FESTIVAL_MONOPOLY_LINE' });
            nextState = {
              ...nextState,
              phase: 'GAME_OVER',
              winnerId: id,
              endReason: 'FESTIVAL_MONOPOLY_LINE',
            };
          }
        }
        break;
      }

      case 'END_TURN': {
        nextState = advanceTurn(nextState, location, events);
        break;
      }

      default:
        return makeError('ILLEGAL_ACTION', 'Hành động chưa được hỗ trợ.', 'Unsupported action.');
    }

    const finalState: GameState = {
      ...nextState,
      stateVersion: state.stateVersion + 1,
      eventSeq: state.eventSeq + Math.max(1, events.length),
      recentEvents: [...state.recentEvents.slice(-24), ...events],
      processedCommandIds: [...state.processedCommandIds.slice(-49), action.commandId],
    };

    return {
      ok: true,
      transition: {
        state: finalState,
        events,
      },
    };
  }

  private advanceAuctionState(
    state: GameState,
    location: LocationPack,
    events: GameDomainEvent[]
  ): GameState {
    const auction = state.activeAuction;
    if (!auction) return { ...state, phase: 'END_TURN' };

    const remainingBidders = auction.eligiblePlayerIds.filter((id) => {
      if (auction.passedPlayerIds.includes(id)) return false;
      const p = getPlayer(state, id);
      return Boolean(p && !p.isBankrupt);
    });

    // If everyone passed with no bid
    if (remainingBidders.length === 0 && !auction.highestBidderId) {
      events.push({
        type: 'AUCTION_WON',
        winnerId: null,
        tileId: auction.tileId,
        amount: 0,
      });
      return {
        ...state,
        activeAuction: null,
        phase: 'END_TURN',
      };
    }

    // If only 1 bidder remains and they already hold the highest bid (or everyone else passed)
    if (
      (remainingBidders.length === 1 && auction.highestBidderId === remainingBidders[0]) ||
      (remainingBidders.length === 0 && auction.highestBidderId !== null)
    ) {
      const winnerId = auction.highestBidderId!;
      let settled = moveMoney(events, 
        state,
        winnerId,
        'BANK',
        auction.currentBid,
        `AUCTION_WIN:${auction.tileId}`
      );
      settled = updateProperty(settled, auction.tileId, (prop) => ({
        ...prop,
        ownerId: winnerId,
        isMortgaged: false,
      }));

      events.push({
        type: 'AUCTION_WON',
        winnerId,
        tileId: auction.tileId,
        amount: auction.currentBid,
      });

      if (checkFestivalMonopolyLineWin(settled, location, winnerId)) {
        events.push({
          type: 'GAME_OVER',
          winnerId,
          reason: 'FESTIVAL_MONOPOLY_LINE',
        });
        return {
          ...settled,
          activeAuction: null,
          phase: 'GAME_OVER',
          winnerId,
          endReason: 'FESTIVAL_MONOPOLY_LINE',
        };
      }

      return {
        ...settled,
        activeAuction: null,
        phase: 'END_TURN',
      };
    }

    // Rotate to next eligible bidder
    const currentIdx = remainingBidders.indexOf(auction.activeBidderId);
    const nextBidderId = remainingBidders[(currentIdx + 1) % remainingBidders.length];

    return {
      ...state,
      activeAuction: {
        ...auction,
        activeBidderId: nextBidderId,
      },
    };
  }

  isGameOver(state: GameState): boolean {
    return state.phase === 'GAME_OVER';
  }

  getRankings(state: GameState, location: LocationPack): readonly PlayerRankingSummary[] {
    const summaries = state.players.map((p) => {
      const nw = calculatePlayerNetWorth(state, location, p.id);
      return {
        playerId: p.id,
        name: p.name,
        rank: 1,
        cash: nw.cash,
        propertyCount: nw.propertyCount,
        houseCount: nw.houseCount,
        hotelCount: nw.hotelCount,
        netWorth: p.isBankrupt ? -1 : nw.netWorth,
        isBankrupt: p.isBankrupt,
      };
    });

    summaries.sort((a, b) => {
      if (a.playerId === state.winnerId) return -1;
      if (b.playerId === state.winnerId) return 1;
      if (a.isBankrupt !== b.isBankrupt) return a.isBankrupt ? 1 : -1;
      return b.netWorth - a.netWorth;
    });

    return summaries.map((s, idx) => ({
      ...s,
      rank: idx + 1,
      netWorth: Math.max(0, s.netWorth),
    }));
  }
}

export const CLASSIC_RULESET = new BaseComposableRuleset({
  id: 'classic',
  version: '1.0.0',
  name: {
    vi: 'Cổ Điển (Classic Standard)',
    en: 'Classic Standard',
  },
  description: {
    vi: 'Luật Cờ Tỷ Phú chuẩn: mua đất, đấu giá, xây 4 nhà lên khách sạn, thế chấp 10% và trụ lại cuối cùng.',
    en: 'Standard Monopoly rules: buy, auction, build 4 houses to hotel, 10% mortgage, last solvent player wins.',
  },
});

export const FESTIVAL_RULESET = new BaseComposableRuleset({
  id: 'festival',
  version: '1.0.0',
  name: {
    vi: 'Lễ Hội & Du Lịch (Festival Mode)',
    en: 'Festival Mode',
  },
  description: {
    vi: 'Chế độ nhịp độ nhanh 2.5D: Ô Lễ Hội nhân hệ số tiền thuê (x2-x5), Sân Bay bay thẳng và thắng nhanh khi độc quyền 3 nhóm màu.',
    en: 'Fast-paced 2.5D mode: Festival rent multipliers (x2-x5), Airport direct flights, and instant victory on 3 color monopolies.',
  },
});

export const BUSINESS_TOUR_RULESET = new BaseComposableRuleset({
  id: 'business_tour',
  version: '1.0.0',
  name: {
    vi: 'Business Tour (World Championship)',
    en: 'Business Tour (World Championship)',
  },
  description: {
    vi: 'Luật thi đấu Business Tour: kết hợp nhân hệ số World Championship, chuyến bay World Tour, đấu giá tốc độ và thắng bằng độc quyền nhóm màu.',
    en: 'Competitive Business Tour rules: World Championship multipliers, World Tour flights, rapid auctions, and color monopoly victories.',
  },
});

export const RULESET_REGISTRY: Readonly<Record<string, Ruleset>> = {
  classic: CLASSIC_RULESET,
  festival: FESTIVAL_RULESET,
  business_tour: BUSINESS_TOUR_RULESET,
};

/**
 * GameEngine: Composes LocationPack + Ruleset + BoardSkin without deep class hierarchies.
 */
export class GameEngine {
  readonly location: LocationPack;
  readonly ruleset: Ruleset;
  private rng: RandomSource;
  private state: GameState;

  constructor(setup: GameSetup, location: LocationPack, ruleset: Ruleset, rng: RandomSource) {
    this.location = location;
    this.ruleset = ruleset;
    this.rng = rng;
    this.state = this.ruleset.createInitialState(setup, location, rng);
  }

  getState(): GameState {
    return this.state;
  }

  setState(newState: GameState): void {
    this.state = newState;
  }

  getLegalActions(actorId: PlayerId): readonly GameActionType[] {
    return this.ruleset.getLegalActions(this.state, this.location, actorId);
  }

  dispatch(actorId: PlayerId, action: GameAction): ActionResult {
    const result = this.ruleset.applyAction(this.state, this.location, actorId, action, this.rng);
    if (result.ok) {
      this.state = result.transition.state;
    }
    return result;
  }

  getRankings(): readonly PlayerRankingSummary[] {
    return this.ruleset.getRankings(this.state, this.location);
  }

  setPlayerConnectionStatus(playerId: PlayerId, status: ConnectionStatus): void {
    const updatedPlayers = this.state.players.map((p) => {
      if (p.id === playerId) {
        return {
          ...p,
          connectionStatus: status,
          isBot:
            status === 'BOT_TAKEOVER' || status === 'KICKED_TO_BOT' || status === 'LEFT'
              ? true
              : status === 'CONNECTED'
                ? false
                : p.isBot,
        };
      }
      return p;
    });
    this.state = {
      ...this.state,
      stateVersion: this.state.stateVersion + 1,
      players: updatedPlayers,
    };
  }
}
