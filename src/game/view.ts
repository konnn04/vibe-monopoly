import type { AnimName } from '../character/poses';
import { MessageKey } from '../i18n';
import {
  CardDefinition,
  GameState,
  LocalizedText,
  LocationPack,
  PlayerId,
  TileId,
  TradeProposal,
} from '../packages/game-core/types';

/** Values inside a sentence. Kept as references so changing language re-renders old messages too. */
export type NarrationValue = string | number | { p: PlayerId } | { t: TileId } | { m: number } | { x: LocalizedText };

export interface Narration {
  readonly key: MessageKey;
  readonly values: Readonly<Record<string, NarrationValue>>;
  /** Whose colour and face the message carries. */
  readonly actorId?: PlayerId;
}

export type Stage =
  | { kind: 'intro' }
  | { kind: 'splash'; playerId: PlayerId; again: boolean }
  | { kind: 'deed'; tileId: TileId; playerId: PlayerId; result: 'bought' | 'declined' }
  | { kind: 'rent'; tileId: TileId; payerId: PlayerId; ownerId: PlayerId; amount: number; paid: boolean }
  | { kind: 'tax'; tileId: TileId; playerId: PlayerId; amount: number; paid: boolean }
  | { kind: 'card'; card: CardDefinition; playerId: PlayerId }
  | { kind: 'jail'; playerId: PlayerId; mode: 'in' | 'out' | 'fail'; message: Narration }
  | { kind: 'debt'; playerId: PlayerId; amount: number }
  | { kind: 'build'; tileId: TileId; playerId: PlayerId; level: number; sold: boolean; from: number; to: number }
  | { kind: 'festival'; tileId: TileId; playerId: PlayerId; multiplier: number; from: number; to: number }
  /** `need` is how many sets win the match, or 0. */
  | { kind: 'set'; groupId: string; playerId: PlayerId; count: number; need: number }
  | { kind: 'auctionResult'; tileId: TileId; winnerId: PlayerId | null; amount: number }
  | { kind: 'tradeResult'; trade: TradeProposal; accepted: boolean }
  | { kind: 'bankrupt'; playerId: PlayerId };

export interface LogEntry {
  readonly id: number;
  readonly turn: number;
  readonly text: Narration;
}

export interface ViewModel {
  readonly mode: 'offline' | 'online';
  readonly selfId: PlayerId;
  readonly location: LocationPack;
  /** What is on screen right now. It trails the real state while events are being shown. */
  readonly state: GameState;
  /** True when nothing is being shown, so decisions may appear. */
  readonly idle: boolean;
  /** A command was sent and has not come back yet. */
  readonly busy: boolean;
  readonly narration: Narration;
  /** 0 roll, 1 move, 2 act, 3 done */
  readonly step: 0 | 1 | 2 | 3;
  readonly stage: Stage | null;
  readonly log: readonly LogEntry[];
  readonly paused: boolean;
  readonly skipping: boolean;
  readonly finished: boolean;
}

export type Fx =
  | { type: 'money'; from: PlayerId | 'BANK'; to: PlayerId | 'BANK'; amount: number }
  | { type: 'confetti' };

/** What the director needs from the 3D board. Every promise is raced with a timeout. */
export interface BoardApi {
  sync(state: GameState): void;
  setRate(rate: number): void;
  setActive(playerId: PlayerId | null): void;
  focus(tileIndex: number | null): void;
  /** Centres a space below the band with the news. */
  spotlight(tileIndex: number): void;
  rollDice(dice: readonly [number, number]): Promise<void>;
  clearDice(): void;
  walk(playerId: PlayerId, path: readonly number[], onStep: (i: number, tileIndex: number) => Promise<void> | void): Promise<void>;
  fly(playerId: PlayerId, toIndex: number, by?: 'plane' | 'chopper'): Promise<void>;
  /** A short reaction by a figure on the board. */
  emote(playerId: PlayerId, anim: AnimName, seconds: number): void;
  /** Glow on the tile the pawn is heading to. */
  target(tileIndex: number | null): void;
  pulse(tileIndex: number, color: string): void;
  burst(tileIndex: number | null, colors: readonly string[]): void;
  /** Bad weather around the board for a few seconds. */
  storm(kind: 'rain' | 'storm', seconds: number): void;
}
