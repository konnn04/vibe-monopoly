import { GameDomainEvent } from './types';

/**
 * How long each moment is shown at normal speed, in milliseconds.
 * The client director plays these; the server uses the same numbers so bots never outrun the players' screens.
 */
export const PACE = {
  think: 750,
  thinkAuction: 420,
  turn: 750,
  diceTumble: 1400,
  diceHold: 550,
  doubles: 650,
  arrive: 380,
  fly: 2300,
  salary: 450,
  bought: 2300,
  declined: 500,
  rent: 2700,
  tax: 2300,
  card: 2600,
  money: 850,
  jailed: 2300,
  jailFail: 1900,
  released: 1900,
  build: 2300,
  mortgage: 800,
  festival: 2900,
  /** Somebody completed a colour group. */
  set: 3000,
  auctionStart: 1300,
  bid: 750,
  pass: 380,
  auctionWon: 2300,
  tradeOffer: 900,
  tradeResult: 2100,
  debt: 1900,
  bankrupt: 3300,
  gameOver: 1500,
} as const;

/** How long everyone waits for a connected player who does nothing on their turn, before a bot moves for them. */
export const AFK_MS = 45_000;

/** Everybody is introduced before the first roll. */
export const introTime = (players: number): number => 1900 + players * 400;

export type Travel = 'walk' | 'run' | 'scooter' | 'car';
/** Short trips are walked, longer ones run, and the longest are driven, so no roll takes too long to watch. */
export const travelBy = (steps: number): Travel => (steps <= 3 ? 'walk' : steps <= 5 ? 'run' : steps <= 8 ? 'scooter' : 'car');
export const STEP_TIME: Record<Travel, number> = { walk: 430, run: 290, scooter: 240, car: 205 };
/** Getting on, and again getting off. */
export const MOUNT_TIME = 260;
export function travelTime(steps: number): number {
  const by = travelBy(steps);
  return steps * STEP_TIME[by] + (by === 'scooter' || by === 'car' ? MOUNT_TIME * 2 : 0);
}

export function eventDuration(event: GameDomainEvent, all: readonly GameDomainEvent[] = []): number {
  switch (event.type) {
    case 'DICE_ROLLED':
      return PACE.diceTumble + PACE.diceHold + (event.isDoubles ? PACE.doubles : 0);
    case 'PLAYER_MOVED':
      return event.pathIndices.length > 1
        ? travelTime(event.pathIndices.length) + PACE.arrive + (event.passedGo ? PACE.salary : 0)
        : PACE.fly;
    case 'RENT_PAID':
      return PACE.rent;
    case 'TAX_PAID':
      return PACE.tax;
    case 'MONEY_MOVED':
      return shownByAnother(event.reason, all) ? 0 : PACE.money;
    case 'CARD_DRAWN':
      return PACE.card;
    case 'PROPERTY_BOUGHT':
      return PACE.bought;
    case 'PROPERTY_DECLINED':
      return PACE.declined;
    case 'PLAYER_JAILED':
      return PACE.jailed + (event.reason === 'THREE_DOUBLES' || event.reason === 'CARD' ? PACE.fly + 700 : 0);
    case 'JAIL_ROLL_FAILED':
      return PACE.jailFail;
    case 'PLAYER_RELEASED_FROM_JAIL':
      return PACE.released;
    case 'BUILDING_CHANGED':
      return PACE.build;
    case 'PROPERTY_MORTGAGE_CHANGED':
      return PACE.mortgage;
    case 'FESTIVAL_MULTIPLIER_APPLIED':
      return PACE.festival;
    case 'AUCTION_STARTED':
      return PACE.auctionStart;
    case 'AUCTION_BID_PLACED':
      return PACE.bid;
    case 'AUCTION_PASSED':
      return PACE.pass;
    case 'AUCTION_WON':
      return PACE.auctionWon;
    case 'TRADE_PROPOSED':
      return PACE.tradeOffer;
    case 'TRADE_COMPLETED':
    case 'TRADE_DECLINED':
      return PACE.tradeResult;
    case 'DEBT_INCURRED':
      return PACE.debt;
    case 'PLAYER_BANKRUPT':
      return PACE.bankrupt;
    case 'GAME_OVER':
      return PACE.gameOver;
    case 'TURN_CHANGED':
      return PACE.turn;
    default:
      return 0;
  }
}

/** Money that belongs to a bigger moment (a purchase, rent, a build) needs no beat of its own. */
export function shownByAnother(reason: string, all: readonly GameDomainEvent[]): boolean {
  if (/^(BUY|BUILD_HOUSE|BUILD_HOTEL|SELL_BUILDING|MORTGAGE|UNMORTGAGE|AUCTION_WIN|TRADE|PASS_GO|BANKRUPTCY_CASH|AIRPORT_FEE|JAIL_BAIL)/.test(reason)) return true;
  if (reason.startsWith('RENT')) return all.some((e) => e.type === 'RENT_PAID');
  if (reason === 'TAX') return all.some((e) => e.type === 'TAX_PAID');
  return false;
}

export function estimateDuration(events: readonly GameDomainEvent[]): number {
  return events.reduce((sum, e) => sum + eventDuration(e, events), 0);
}
