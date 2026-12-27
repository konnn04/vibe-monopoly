import {
  GameState,
  LocationPack,
  MoneyAmount,
  OwnableTileDefinition,
  PlayerId,
  PlayerState,
  PropertyState,
  PropertyTile,
  TileDefinition,
  TileId,
  RulesOptions,
} from './types';

/**
 * Pure helper to look up a tile by ID or index.
 */
export function getTileById(location: LocationPack, tileId: TileId): TileDefinition | undefined {
  return location.tiles.find((t) => t.id === tileId);
}

export function isOwnableTile(tile: TileDefinition): tile is OwnableTileDefinition {
  return tile.type === 'PROPERTY' || tile.type === 'TRANSPORT' || tile.type === 'UTILITY';
}

/**
 * Checks if a player owns all properties in a given group (and none are mortgaged when checking monopoly bonus).
 */
export function ownsFullGroup(
  state: GameState,
  location: LocationPack,
  ownerId: PlayerId,
  groupId: string,
  requireUnmortgaged = false
): boolean {
  const group = location.groups.find((g) => g.id === groupId);
  if (!group || group.tileIds.length === 0) return false;
  return group.tileIds.every((tileId) => {
    const prop = state.properties[tileId];
    if (!prop || prop.ownerId !== ownerId) return false;
    if (requireUnmortgaged && prop.isMortgaged) return false;
    return true;
  });
}

/** Colour groups a player owns completely, with nothing mortgaged. */
export function fullSets(state: GameState, location: LocationPack, playerId: PlayerId): string[] {
  return location.groups
    .filter((g) => getTileById(location, g.tileIds[0])?.type === 'PROPERTY' && ownsFullGroup(state, location, playerId, g.id, true))
    .map((g) => g.id);
}

/** How many full colour groups win the match at once; 0 where the rules have no such win. */
export const setsToWin = (state: GameState): number => (state.config.rulesetId === 'festival' || state.config.rulesetId === 'business_tour' ? 3 : 0);

/**
 * Calculates authoritative rent for an owned tile.
 * Respects mortgage state, color group monopoly, house/hotel tiers, transport counts, utilities, and festival multiplier.
 */
export function calculateRent(
  state: GameState,
  location: LocationPack,
  tile: OwnableTileDefinition,
  diceSum: number
): MoneyAmount {
  const prop = state.properties[tile.id];
  if (!prop || !prop.ownerId || prop.isMortgaged) {
    return 0;
  }

  const ownerId = prop.ownerId;
  let baseRent = 0;

  if (tile.type === 'PROPERTY') {
    if (prop.hasHotel) {
      baseRent = tile.rent[5];
    } else if (prop.houses > 0) {
      baseRent = tile.rent[Math.min(4, prop.houses)];
    } else {
      const hasMonopoly = ownsFullGroup(state, location, ownerId, tile.groupId, true);
      baseRent = hasMonopoly ? tile.rent[0] * 2 : tile.rent[0];
    }
  } else if (tile.type === 'TRANSPORT') {
    const ownedTransports = location.tiles.filter(
      (t) =>
        t.type === 'TRANSPORT' &&
        state.properties[t.id]?.ownerId === ownerId &&
        !state.properties[t.id]?.isMortgaged
    ).length;
    const idx = Math.max(0, Math.min(3, ownedTransports - 1));
    baseRent = ownedTransports > 0 ? tile.rentByCount[idx] : 0;
  } else if (tile.type === 'UTILITY') {
    const ownedUtilities = location.tiles.filter(
      (t) =>
        t.type === 'UTILITY' &&
        state.properties[t.id]?.ownerId === ownerId &&
        !state.properties[t.id]?.isMortgaged
    ).length;
    const multiplier = ownedUtilities >= 2 ? tile.diceMultipliers[1] : tile.diceMultipliers[0];
    baseRent = Math.max(2, diceSum) * multiplier;
  }

  const festivalMult = Math.max(1, prop.festivalMultiplier || 1);
  return Math.round(baseRent * festivalMult);
}

/**
 * Even-build validation:
 * To build a house or hotel on `tile`, the player must:
 * 1. Own all properties in `tile.groupId`, with none mortgaged.
 * 2. Not build a house on `tile` if another property in the group has fewer houses than `tile`.
 */
export function canBuildOnProperty(
  state: GameState,
  location: LocationPack,
  playerId: PlayerId,
  tileId: TileId,
  targetType: 'HOUSE' | 'HOTEL'
): { allowed: boolean; reason?: string; cost: MoneyAmount } {
  const tile = getTileById(location, tileId);
  if (!tile || tile.type !== 'PROPERTY') {
    return { allowed: false, reason: 'NOT_A_PROPERTY', cost: 0 };
  }

  const prop = state.properties[tileId];
  if (!prop || prop.ownerId !== playerId || prop.isMortgaged) {
    return { allowed: false, reason: 'NOT_OWNER_OR_MORTGAGED', cost: tile.buildingCost };
  }

  // Tour rulesets: you may upgrade the city you are standing on without owning the
  // whole colour group (one level per stop). Owning the group unlocks building anywhere.
  const ownsGroup = ownsFullGroup(state, location, playerId, tile.groupId, true);
  const isTour = state.config?.rulesetId !== undefined && state.config.rulesetId !== 'classic';
  if (!ownsGroup) {
    if (!isTour) {
      return { allowed: false, reason: 'MISSING_COLOR_GROUP', cost: tile.buildingCost };
    }
    const standingHere =
      state.players.find((p) => p.id === playerId)?.positionIndex === tile.index;
    if (!standingHere) {
      return { allowed: false, reason: 'NOT_STANDING_HERE', cost: tile.buildingCost };
    }
    if (state.stopUpgradeUsed) {
      return { allowed: false, reason: 'STOP_UPGRADE_USED', cost: tile.buildingCost };
    }
  }

  const group = location.groups.find((g) => g.id === tile.groupId);
  if (!group) {
    return { allowed: false, reason: 'INVALID_GROUP', cost: tile.buildingCost };
  }

  const levelOf = (p: PropertyState): number => (p.hasHotel ? 5 : p.houses);
  const currentLevel = levelOf(prop);
  const groupLevels = group.tileIds.map((id) => levelOf(state.properties[id]));
  const minLevelInGroup = Math.min(...groupLevels);

  if (targetType === 'HOUSE') {
    if (prop.hasHotel || prop.houses >= 4) {
      return { allowed: false, reason: 'MAX_HOUSES_REACHED', cost: tile.buildingCost };
    }
    if (state.bank.housesRemaining <= 0) {
      return { allowed: false, reason: 'NO_HOUSES_IN_BANK', cost: tile.buildingCost };
    }
    if (!isTour && currentLevel > minLevelInGroup) {
      return { allowed: false, reason: 'EVEN_BUILD_REQUIRED', cost: tile.buildingCost };
    }
    return { allowed: true, cost: tile.buildingCost };
  } else {
    // HOTEL
    if (prop.hasHotel || prop.houses !== 4) {
      return { allowed: false, reason: 'NEEDS_4_HOUSES_FIRST', cost: tile.buildingCost };
    }
    if (state.bank.hotelsRemaining <= 0) {
      return { allowed: false, reason: 'NO_HOTELS_IN_BANK', cost: tile.buildingCost };
    }
    if (!isTour && currentLevel > minLevelInGroup) {
      return { allowed: false, reason: 'EVEN_BUILD_REQUIRED', cost: tile.buildingCost };
    }
    return { allowed: true, cost: tile.buildingCost };
  }
}

/**
 * Checks if a building can be sold evenly from `tileId`.
 */
export function canSellBuildingOnProperty(
  state: GameState,
  location: LocationPack,
  playerId: PlayerId,
  tileId: TileId
): { allowed: boolean; refund: MoneyAmount } {
  const tile = getTileById(location, tileId);
  if (!tile || tile.type !== 'PROPERTY') {
    return { allowed: false, refund: 0 };
  }
  const prop = state.properties[tileId];
  if (!prop || prop.ownerId !== playerId) {
    return { allowed: false, refund: 0 };
  }
  const levelOf = (p: PropertyState): number => (p.hasHotel ? 5 : p.houses);
  const currentLevel = levelOf(prop);
  if (currentLevel <= 0) {
    return { allowed: false, refund: 0 };
  }

  const group = location.groups.find((g) => g.id === tile.groupId);
  if (group && state.config?.rulesetId === 'classic') {
    const maxLevelInGroup = Math.max(...group.tileIds.map((id) => levelOf(state.properties[id])));
    if (currentLevel < maxLevelInGroup) {
      return { allowed: false, refund: 0 };
    }
  }

  return { allowed: true, refund: Math.floor(tile.buildingCost / 2) };
}

/**
 * Shared integer ledger transfer helper.
 */
export function transferMoney(
  state: GameState,
  from: PlayerId | 'BANK',
  to: PlayerId | 'BANK' | 'FREE_PARKING',
  amount: MoneyAmount,
  reason: string
): GameState {
  const cleanAmount = Math.max(0, Math.round(amount));
  if (cleanAmount === 0) return state;

  const updatedPlayers: PlayerState[] = state.players.map((p) => {
    if (p.id === from) {
      return { ...p, money: p.money - cleanAmount };
    }
    if (p.id === to) {
      return { ...p, money: p.money + cleanAmount };
    }
    return p;
  });

  const nextBank =
    to === 'FREE_PARKING' && state.config.rulesOptions.freeParkingJackpot
      ? { ...state.bank, freeParkingJackpot: state.bank.freeParkingJackpot + cleanAmount }
      : state.bank;

  const nextEntry = {
    seq: (state.ledger[state.ledger.length - 1]?.seq ?? 0) + 1,
    turnNumber: state.turnNumber,
    from,
    to,
    amount: cleanAmount,
    reason,
  };

  return {
    ...state,
    players: updatedPlayers,
    bank: nextBank,
    ledger: [...state.ledger.slice(-39), nextEntry],
  };
}

/**
 * Calculates total net worth of a player (cash + unmortgaged property value + mortgaged value + building value).
 */
export function calculatePlayerNetWorth(
  state: GameState,
  location: LocationPack,
  playerId: PlayerId
): {
  cash: MoneyAmount;
  propertyCount: number;
  houseCount: number;
  hotelCount: number;
  netWorth: MoneyAmount;
} {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    return { cash: 0, propertyCount: 0, houseCount: 0, hotelCount: 0, netWorth: 0 };
  }

  let propertyCount = 0;
  let houseCount = 0;
  let hotelCount = 0;
  let assetValue = 0;

  for (const tile of location.tiles) {
    if (!isOwnableTile(tile)) continue;
    const prop = state.properties[tile.id];
    if (!prop || prop.ownerId !== playerId) continue;

    propertyCount += 1;
    if (prop.isMortgaged) {
      assetValue += tile.mortgageValue;
    } else {
      assetValue += tile.price;
    }

    if (tile.type === 'PROPERTY') {
      if (prop.hasHotel) {
        hotelCount += 1;
        assetValue += tile.buildingCost * 5;
      } else if (prop.houses > 0) {
        houseCount += prop.houses;
        assetValue += tile.buildingCost * prop.houses;
      }
    }
  }

  return {
    cash: player.money,
    propertyCount,
    houseCount,
    hotelCount,
    netWorth: player.money + assetValue,
  };
}

/**
 * Checks domain invariants (Section 15 of Spec):
 * - No NaN or float money balances
 * - No negative money outside of DEBT phase
 * - Valid building levels (0..4 houses, or hotel with 0 houses)
 * - Bankrupt player owns no properties
 */
export function checkGameInvariants(
  state: GameState,
  location: LocationPack
): { ok: boolean; violations: string[] } {
  const violations: string[] = [];

  for (const player of state.players) {
    if (!Number.isInteger(player.money) || Number.isNaN(player.money)) {
      violations.push(`Player ${player.id} has non-integer money: ${player.money}`);
    }
    if (player.money < 0 && state.phase !== 'DEBT' && !player.isBankrupt) {
      violations.push(`Player ${player.id} has negative money (${player.money}) outside DEBT phase`);
    }
    if (player.positionIndex < 0 || player.positionIndex >= location.tiles.length) {
      violations.push(`Player ${player.id} has out-of-bounds positionIndex ${player.positionIndex}`);
    }
  }

  for (const [tileId, prop] of Object.entries(state.properties)) {
    if (prop.houses < 0 || prop.houses > 4) {
      violations.push(`Property ${tileId} has invalid house count ${prop.houses}`);
    }
    if (prop.hasHotel && prop.houses > 0) {
      violations.push(`Property ${tileId} cannot have both hotel and ${prop.houses} houses`);
    }
    if (prop.ownerId) {
      const owner = state.players.find((p) => p.id === prop.ownerId);
      if (!owner) {
        violations.push(`Property ${tileId} owned by non-existent player ${prop.ownerId}`);
      } else if (owner.isBankrupt) {
        violations.push(`Property ${tileId} still owned by bankrupt player ${prop.ownerId}`);
      }
    }
  }

  return {
    ok: violations.length === 0,
    violations,
  };
}

/** The rent multiplier after one more festival. `step` is what a single festival gives, normally 2. */
export function nextFestivalMultiplier(growth: RulesOptions['festivalGrowth'] | undefined, current: number, step = 2): number {
  const now = Math.max(1, current || 1);
  if (growth === 'FIXED') return Math.max(now, step);
  if (growth === 'DOUBLE') return Math.min(8, now * step);
  return Math.min(5, now + step - 1);
}

/**
 * Whether bare land can go back to the bank, and for how much: three quarters of its price, less the loan
 * if it is mortgaged. More than a mortgage pays, because the land is gone. The rule itself is checked by the engine.
 */
export function canSellLand(state: GameState, location: LocationPack, playerId: PlayerId, tileId: TileId): { allowed: boolean; refund: MoneyAmount } {
  const tile = getTileById(location, tileId);
  const prop = state.properties[tileId];
  if (!tile || !isOwnableTile(tile) || !prop || prop.ownerId !== playerId) return { allowed: false, refund: 0 };
  const built = (id: TileId) => state.properties[id].houses > 0 || state.properties[id].hasHotel;
  const group = tile.type === 'PROPERTY' && state.config?.rulesetId === 'classic' ? location.groups.find((g) => g.id === tile.groupId)?.tileIds ?? [] : [];
  if (built(tileId) || group.some(built)) return { allowed: false, refund: 0 };
  return { allowed: true, refund: Math.max(0, Math.floor(tile.price * 0.75) - (prop.isMortgaged ? tile.mortgageValue : 0)) };
}
