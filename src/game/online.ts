import { io, Socket } from 'socket.io-client';
import { LOCATION_PACK_REGISTRY } from '../packages/game-content';
import { GameDomainEvent, GameState, LocaleCode, PlayerId, RoomSnapshot, RulesOptions } from '../packages/game-core/types';
import { CHAT_MAX, ChatLine } from '../packages/contracts';
import { discord } from './discord';
import { GameSession, newCommandId } from './session';
import { createStore } from './store';

const SEAT_KEY = 'typhu25d:active_seat';
interface Seat { roomCode: string; seatToken: string; playerId: PlayerId; playerName: string }

interface OnlineState {
  room: RoomSnapshot | null;
  playerId: PlayerId | null;
  connected: boolean;
  busy: boolean;
  /** Error code, translated by the interface as err_<code>. */
  error: string | null;
  session: GameSession | null;
  /** When a bot steps in for each player who lost connection. */
  dropped: Readonly<Record<PlayerId, number>>;
  /** `at` is when it arrived here, or 0 for messages from before. */
  chat: readonly (ChatLine & { at: number })[];
}
export { CHAT_MAX };

export const online = createStore<OnlineState>({ room: null, playerId: null, connected: true, busy: false, error: null, session: null, dropped: {}, chat: [] });

let socket: Socket | null = null;
let seat: Seat | null = null;

export function savedSeat(): Seat | null {
  try {
    return JSON.parse(localStorage.getItem(SEAT_KEY) ?? 'null');
  } catch {
    return null;
  }
}

function keepSeat(value: Seat | null): void {
  seat = value;
  try {
    if (value) localStorage.setItem(SEAT_KEY, JSON.stringify(value));
    else localStorage.removeItem(SEAT_KEY);
  } catch { /* Storage is blocked: the seat lasts as long as this page. */ }
}

export const forgetSeat = (): void => keepSeat(null);

function connect(): Socket {
  if (socket) return socket;
  socket = io({ transports: ['websocket', 'polling'], tryAllTransports: true });
  socket.on('connect', () => {
    online.set({ connected: true });
    // The connection dropped during a match: take the seat back.
    if (seat && online.get().room) void resume();
    // A new connection is not in the channel's group yet.
    if (discord.get().ticket) void watchTable();
  });
  socket.on('disconnect', () => online.set({ connected: false }));
  socket.on('room:snapshot', (room: RoomSnapshot) => {
    if (seat) online.set({ room });
  });
  socket.on('game:snapshot', (state: GameState) => receive(state, []));
  socket.on('game:event', (e: { state: GameState; events: GameDomainEvent[] }) => receive(e.state, e.events));
  socket.on('room:player-disconnected', (e: { playerId: PlayerId; graceSeconds: number }) =>
    online.set({ dropped: { ...online.get().dropped, [e.playerId]: Date.now() + e.graceSeconds * 1000 } }));
  socket.on('chat:message', (line: ChatLine) => online.set({ chat: [...online.get().chat.slice(-49), { ...line, at: Date.now() }] }));
  socket.on('chat:history', (lines: ChatLine[]) => online.set({ chat: lines.map((l) => ({ ...l, at: 0 })) }));
  socket.on('discord:table', ({ table }: { table: 'open' | 'playing' | null }) => discord.set({ table }));
  socket.on('room:kicked', () => {
    discord.set({ left: true });
    online.get().session?.dispose();
    keepSeat(null);
    online.set({ room: null, playerId: null, session: null, error: 'KICKED' });
  });
  return socket;
}

async function ask<T extends object>(event: string, payload: object): Promise<(T & { ok: true }) | { ok: false; code: string }> {
  try {
    return await connect().timeout(8000).emitWithAck(event, payload);
  } catch {
    return { ok: false, code: 'GENERIC' };
  }
}

function receive(state: GameState, events: readonly GameDomainEvent[]): void {
  const { session, playerId } = online.get();
  if (!playerId) return;
  const location = LOCATION_PACK_REGISTRY[state.config.locationPackId];
  const sameMatch = session && state.stateVersion >= session.view.get().state.stateVersion;
  if (sameMatch) {
    session.push(state, events);
    return;
  }
  session?.dispose();
  online.set({
    session: new GameSession({
      mode: 'online',
      selfId: playerId,
      location,
      state,
      send: async (action, latest) => {
        // The server's schema wants these on the action as well as on the envelope.
        const base = { commandId: newCommandId(), actorId: playerId, expectedStateVersion: latest.stateVersion };
        const reply = await ask('game:command', { ...base, roomCode: state.roomCode, action: { ...action, ...base } });
        return reply.ok;
      },
    }),
  });
}

async function enter(event: 'room:create' | 'room:join' | 'discord:enter', payload: object, playerName: string): Promise<boolean> {
  online.set({ busy: true, error: null, chat: [], dropped: {} });
  // Set before the reply: the first room:snapshot can arrive ahead of it.
  const reply = await ask<{ room: RoomSnapshot; playerId: PlayerId; seatToken: string; state?: GameState | null }>(event, payload);
  if (!reply.ok) {
    online.set({ busy: false, error: reply.code });
    return false;
  }
  keepSeat({ roomCode: reply.room.code, seatToken: reply.seatToken, playerId: reply.playerId, playerName });
  online.set({ busy: false, room: reply.room, playerId: reply.playerId });
  if (reply.state && reply.room.status === 'IN_GAME') receive(reply.state, []);
  return true;
}

export interface Identity { playerName: string; tokenId: string; avatarDataUrl?: string }
type RoomOptions = { locationPackId: string; rulesetId: string; boardSkinId: string; playerCount: number; language: LocaleCode; rulesOptions: Partial<RulesOptions> };

/** Asks about the Discord channel's shared table and keeps listening. True when this player already has a seat there. */
export async function watchTable(): Promise<boolean> {
  const { ticket } = discord.get();
  if (!ticket) return false;
  const reply = await ask<{ table: 'open' | 'playing' | null; seated: boolean }>('discord:watch', { ticket });
  if (reply.ok) discord.set({ table: reply.table });
  return reply.ok && reply.seated;
}

/** Sits down at the channel's table: back in your own seat, in a free one, or at a new table when `options` are given. */
export async function enterTable(who: Identity, options?: RoomOptions): Promise<boolean> {
  const { ticket } = discord.get();
  if (!ticket) return false;
  const ok = await enter('discord:enter', { ticket, tokenId: who.tokenId, avatarDataUrl: who.avatarDataUrl, room: options && { ...options, botCount: options.playerCount - 1 } }, who.playerName);
  if (ok) discord.set({ left: false });
  return ok;
}

export const createRoom = (
  who: Identity,
  options: RoomOptions
): Promise<boolean> => enter('room:create', { ...who, ...options, botCount: options.playerCount - 1 }, who.playerName);

export function joinRoom(who: Identity, roomCode: string): Promise<boolean> {
  if (!/^\d{6}$/.test(roomCode)) {
    online.set({ error: 'CODE' });
    return Promise.resolve(false);
  }
  return enter('room:join', { ...who, roomCode }, who.playerName);
}

export async function resume(): Promise<boolean> {
  const saved = seat ?? savedSeat();
  if (!saved) return false;
  online.set({ busy: true, error: null });
  const reply = await ask<{ room: RoomSnapshot; playerId: PlayerId; state: GameState | null }>('game:reconnect', {
    roomCode: saved.roomCode, seatToken: saved.seatToken,
  });
  if (!reply.ok && reply.code !== 'ROOM_NOT_FOUND' && reply.code !== 'SEAT_TOKEN_INVALID') {
    // The network is slow, not the seat gone: keep it and try again while a match is open.
    online.set({ busy: false, error: reply.code });
    if (online.get().room) setTimeout(() => { if (seat && socket?.connected) void resume(); }, 2000);
    return false;
  }
  if (!reply.ok) {
    keepSeat(null);
    online.get().session?.dispose();
    online.set({ busy: false, room: null, session: null, error: reply.code === 'ROOM_NOT_FOUND' ? 'SEAT_TOKEN_INVALID' : reply.code });
    return false;
  }
  seat = saved;
  online.set({ busy: false, room: reply.room, playerId: reply.playerId });
  if (reply.state) receive(reply.state, []);
  return true;
}

export async function roomAction(event: 'room:start' | 'room:toggle-ready' | 'room:kick-player' | 'room:change-bot-difficulty', extra: object = {}): Promise<void> {
  const roomCode = online.get().room?.code;
  if (!roomCode) return;
  const reply = await ask(event, { roomCode, ...extra });
  if (!reply.ok) online.set({ error: reply.code });
}

export async function sendChat(text: string): Promise<boolean> {
  const roomCode = online.get().room?.code;
  return Boolean(roomCode) && (await ask('chat:send', { roomCode, text })).ok;
}

/** Tells the server somebody is at the controls, so no bot moves for them. */
export function sayActive(): void {
  const roomCode = online.get().room?.code;
  // Not kept for later: a sign of life is worthless after a lost connection.
  if (roomCode) socket?.volatile.emit('player:active', { roomCode });
}

export async function leaveRoom(): Promise<void> {
  const { room, session } = online.get();
  session?.dispose();
  keepSeat(null);
  discord.set({ left: true });
  online.set({ room: null, playerId: null, session: null, error: null, chat: [] });
  if (room) await ask('room:leave', { roomCode: room.code });
}

/** Back to the lobby after a finished match, keeping the room. */
export function closeSession(): void {
  online.get().session?.dispose();
  online.set({ session: null });
}
