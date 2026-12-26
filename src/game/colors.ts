import { GameState, PlayerId } from '../packages/game-core/types';

/** One colour per seat, used everywhere a player appears: plate, pawn, flag, buildings, messages. */
export const SEAT_COLORS = ['#e23e3e', '#2673dd', '#1f9d5b', '#8a4fd8', '#ef7a1a', '#0fa3b8', '#e0479e', '#7a5a34'] as const;

export function playerColor(state: GameState, id: PlayerId | null | undefined): string {
  const i = state.players.findIndex((p) => p.id === id);
  return i < 0 ? '#8b9aa8' : SEAT_COLORS[i % SEAT_COLORS.length];
}
