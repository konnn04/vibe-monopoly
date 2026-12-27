import dotenv from 'dotenv';
import express from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { z } from 'zod';
import {
  ChangeBotDifficultySchema,
  CreateRoomSchema,
  DiscordEnterSchema,
  DiscordWatchSchema,
  GameCommandEnvelopeSchema,
  JoinRoomSchema,
  KickPlayerSchema,
  LeaveRoomSchema,
  PlayerActiveSchema,
  ChatSchema,
  ChatLine,
  NetProbeSchema,
  ReconnectRoomSchema,
  ToggleReadySchema,
} from './src/packages/contracts';
import {
  BOARD_SKIN_REGISTRY,
  BOT_NAMES,
  LOCATION_PACK_REGISTRY,
  TOKEN_CATALOGUE,
} from './src/packages/game-content';
import {
  DEFAULT_RULES_OPTIONS,
  GameEngine,
  RULESET_REGISTRY,
} from './src/packages/game-core/engine';
import { AFK_MS as AFK_DEFAULT, estimateDuration, introTime, PACE } from './src/packages/game-core/pacing';
import { fullSets } from './src/packages/game-core/economy';
import { SeededRandomSource } from './src/packages/game-core/rng';
import { validateGameConfig } from './src/packages/game-core/validator';
import {
  GameConfig,
  GameDomainEvent,
  GameState,
  PlayerId,
  PlayerSetupInput,
  RoomCode,
  RoomSeat,
  RoomSnapshot,
  SeatIndex,
} from './src/packages/game-core/types';
import { createPublicView, DEFAULT_BOT_POLICY } from './src/packages/game-bots';
import { addDiscordRoutes, readTicket } from './src/server/discord';

// Real environment variables win over the files.
dotenv.config({ path: ['.env.local', '.env'], quiet: true });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FOREVER = 'public, max-age=31536000, immutable';
const brotli = promisify(zlib.brotliCompress) as (data: Buffer, options: zlib.BrotliOptions) => Promise<Buffer>;

interface ServerRoomRuntime {
  code: RoomCode;
  hostPlayerId: PlayerId;
  status: 'LOBBY' | 'IN_GAME' | 'RESULT';
  config: GameConfig;
  seats: RoomSeat[];
  seatTokens: Map<PlayerId, string>;
  socketToPlayer: Map<string, PlayerId>;
  engine: GameEngine | null;
  botTimer: NodeJS.Timeout | null;
  graceTimers: Map<PlayerId, NodeJS.Timeout>;
  /** Set for a table opened inside Discord: its activity instance, and which Discord user has which seat. */
  discord: { instanceId: string; seats: Map<string, PlayerId> } | null;
  createdAt: number;
  lastActivityAt: number;
  /** Finished colour groups at the last move, to leave time for the announcement of a new one. */
  sets?: number;
  /** Whose move everyone is waiting for, and since when they have done nothing. */
  waiting?: { key: string; since: number };
  /** The latest messages, for people who come back. */
  chat: ChatLine[];
  /** When each player last wrote, to slow down anyone who floods the room. */
  wrote: Map<PlayerId, number[]>;
}

const rooms = new Map<RoomCode, ServerRoomRuntime>();
/** One table per Discord activity instance. */
const tables = new Map<string, RoomCode>();

const tableChannel = (instanceId: string): string => `discord:${instanceId}`;
function tableStatus(instanceId: string): 'open' | 'playing' | null {
  const room = rooms.get(tables.get(instanceId) ?? '');
  return room ? (room.status === 'IN_GAME' ? 'playing' : 'open') : null;
}
/** Tells everyone in the same Discord channel whether there is a table to sit down at. */
function announceTable(io: SocketIOServer, room: ServerRoomRuntime): void {
  if (room.discord) io.to(tableChannel(room.discord.instanceId)).emit('discord:table', { table: tableStatus(room.discord.instanceId) });
}
function dropDiscordSeat(room: ServerRoomRuntime, playerId: PlayerId): void {
  room.discord?.seats.forEach((id, user) => { if (id === playerId) room.discord!.seats.delete(user); });
}

function generateSixDigitRoomCode(): RoomCode {
  for (let attempt = 0; attempt < 100; attempt++) {
    const num = crypto.randomInt(100000, 999999);
    const code = String(num);
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-6);
}

function updateRoomSeat(room: ServerRoomRuntime, playerId: PlayerId, patch: Partial<RoomSeat>): void {
  room.seats = room.seats.map((s) => (s.playerId === playerId ? { ...s, ...patch } : s));
}

function toRoomSnapshot(room: ServerRoomRuntime): RoomSnapshot {
  return {
    code: room.code,
    hostPlayerId: room.hostPlayerId,
    status: room.status,
    config: room.config,
    seats: room.seats,
    createdAt: room.createdAt,
  };
}

function botSeatPatch(room: ServerRoomRuntime, seatIndex: number): Pick<RoomSeat, 'name' | 'tokenId'> {
  const takenNames = new Set(room.seats.map((s) => s.name));
  const takenTokens = new Set(room.seats.map((s) => s.tokenId));
  return {
    name: BOT_NAMES.find((n) => !takenNames.has(n)) ?? `Bot ${seatIndex + 1}`,
    tokenId: TOKEN_CATALOGUE.find((t) => !takenTokens.has(t.id))?.id ?? TOKEN_CATALOGUE[seatIndex].id,
  };
}

function hasConnectedHuman(room: ServerRoomRuntime): boolean {
  return room.seats.some((s) => !s.isBot);
}

function closeRoom(room: ServerRoomRuntime): void {
  if (room.botTimer) clearTimeout(room.botTimer);
  for (const timer of room.graceTimers.values()) clearTimeout(timer);
  rooms.delete(room.code);
  if (room.discord) tables.delete(room.discord.instanceId);
}

/** Passes the host role to a connected human when the host goes away. */
function reassignHost(room: ServerRoomRuntime, leavingId: PlayerId): void {
  if (room.hostPlayerId !== leavingId) return;
  const next = room.seats.find((s) => !s.isBot && s.playerId !== leavingId && s.connectionStatus === 'CONNECTED');
  if (!next) return;
  updateRoomSeat(room, leavingId, { isHost: false });
  updateRoomSeat(room, next.playerId, { isHost: true });
  room.hostPlayerId = next.playerId;
}

const isAway = (room: ServerRoomRuntime, playerId: PlayerId): boolean => room.engine?.getState().players.find((p) => p.id === playerId)?.connectionStatus === 'AWAY';

function actingPlayer(state: GameState): PlayerId {
  if (state.phase === 'AUCTION' && state.activeAuction) return state.activeAuction.activeBidderId;
  if (state.phase === 'TRADE' && state.activeTrade) return state.activeTrade.toPlayerId;
  return state.activePlayerId;
}

/** Hands the move to a bot when a connected player does nothing for too long. */
function watchForAway(io: SocketIOServer, room: ServerRoomRuntime, playerId: PlayerId, shown: readonly GameDomainEvent[]): void {
  const state = room.engine!.getState();
  const player = state.players.find((p) => p.id === playerId)!;
  // Someone who lost connection has a timer of their own.
  if (player.connectionStatus !== 'CONNECTED') return;
  const key = `${playerId}:${state.eventSeq}`;
  if (room.waiting?.key !== key) {
    const intro = state.turnNumber === 1 && !state.hasRolledThisTurn && !shown.length ? introTime(state.players.length) : 0;
    room.waiting = { key, since: Date.now() + intro + estimateDuration(shown) };
  }
  room.botTimer = setTimeout(() => {
    room.engine!.setPlayerConnectionStatus(playerId, 'AWAY');
    io.to(room.code).emit('game:snapshot', room.engine!.getState());
    scheduleServerBotStep(io, room);
  }, room.waiting.since + AFK_MS - Date.now());
}

/**
 * Bots wait until players have watched what just happened (`shown`) before they act.
 */
function scheduleServerBotStep(
  io: SocketIOServer,
  room: ServerRoomRuntime,
  shown: readonly GameDomainEvent[] = []
): void {
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }
  if (!room.engine || room.status !== 'IN_GAME') return;

  const state = room.engine.getState();
  if (state.phase === 'GAME_OVER') {
    room.status = 'RESULT';
    io.to(room.code).emit('room:snapshot', toRoomSnapshot(room));
    announceTable(io, room);
    return;
  }

  const actorId =
    state.phase === 'AUCTION' && state.activeAuction
      ? state.activeAuction.activeBidderId
      : state.phase === 'TRADE' && state.activeTrade
        ? state.activeTrade.toPlayerId
        : state.activePlayerId;

  const actor = state.players.find((p) => p.id === actorId);
  if (!actor) return;
  if (!actor.isBot && !/^(BOT_TAKEOVER|AWAY)$/.test(actor.connectionStatus)) {
    watchForAway(io, room, actor.id, shown);
    return;
  }

  const { location } = room.engine;
  const sets = state.players.reduce((n, p) => n + fullSets(state, location, p.id).length, 0);
  const news = Math.max(0, sets - (room.sets ?? 0)) * PACE.set;
  room.sets = sets;
  // Once someone has been waited for, the introduction is over.
  const intro = state.turnNumber === 1 && !state.hasRolledThisTurn && !shown.length && !room.waiting ? introTime(state.players.length) : 0;

  room.botTimer = setTimeout(() => {
    if (!room.engine) return;
    const currentState = room.engine.getState();
    const currentActorId =
      currentState.phase === 'AUCTION' && currentState.activeAuction
        ? currentState.activeAuction.activeBidderId
        : currentState.phase === 'TRADE' && currentState.activeTrade
          ? currentState.activeTrade.toPlayerId
          : currentState.activePlayerId;

    const legal = room.engine.getLegalActions(currentActorId);
    if (legal.length === 0) return;

    const view = createPublicView(currentState, currentActorId);
    const botAction = DEFAULT_BOT_POLICY.chooseAction(
      view,
      room.engine.location,
      legal,
      actor.botDifficulty
    );
    const result = room.engine.dispatch(currentActorId, botAction);
    if (result.ok) {
      io.to(room.code).emit('game:event', {
        roomCode: room.code,
        stateVersion: result.transition.state.stateVersion,
        eventSeq: result.transition.state.eventSeq,
        events: result.transition.events,
        state: result.transition.state,
        occurredAt: Date.now(),
      });
      scheduleServerBotStep(io, room, result.transition.events);
    }
  }, intro + news + estimateDuration(shown) + (state.phase === 'AUCTION' ? PACE.thinkAuction : PACE.think));
}

/** At most this many messages from one player in this many milliseconds. */
const CHAT_BURST = 5, CHAT_WINDOW = 8000;

/** Changed only by tests: players' screens count down with the default. */
const AFK_MS = Number(process.env.AFK_MS) || AFK_DEFAULT;

/** How long a dropped player's seat is held before a bot plays on for them. They can still come back later. */
const GRACE_MS = Number(process.env.RECONNECT_GRACE_MS) || 30_000;

function startGrace(io: SocketIOServer, room: ServerRoomRuntime, playerId: PlayerId, wait = GRACE_MS): void {
  const running = room.graceTimers.get(playerId);
  if (running) clearTimeout(running);
  const timer = setTimeout(() => {
    room.graceTimers.delete(playerId);
    const seat = room.seats.find((s) => s.playerId === playerId);
    if (seat?.connectionStatus !== 'DISCONNECTED_GRACE') return;
    updateRoomSeat(room, playerId, { connectionStatus: 'BOT_TAKEOVER', isBot: true });
    reassignHost(room, playerId);
    if (room.engine) {
      room.engine.setPlayerConnectionStatus(playerId, 'BOT_TAKEOVER');
      io.to(room.code).emit('game:snapshot', room.engine.getState());
    }
    io.to(room.code).emit('room:snapshot', toRoomSnapshot(room));
    scheduleServerBotStep(io, room);
  }, wait);
  room.graceTimers.set(playerId, timer);
}

/** Whoever is here takes over from a host who is gone, so someone can always start the match. */
function claimHost(room: ServerRoomRuntime, playerId: PlayerId): void {
  const host = room.seats.find((s) => s.playerId === room.hostPlayerId);
  if (host?.playerId === playerId || (host && !host.isBot && host.connectionStatus === 'CONNECTED')) return;
  if (host) updateRoomSeat(room, host.playerId, { isHost: false });
  updateRoomSeat(room, playerId, { isHost: true });
  room.hostPlayerId = playerId;
}

type Reply = { ok: true; room: RoomSnapshot; playerId: PlayerId; seatToken: string; state?: GameState | null } | { ok: false; code: string; issues?: unknown };

function createRoom(socket: Socket, data: z.infer<typeof CreateRoomSchema>): Reply {
  const location = LOCATION_PACK_REGISTRY[data.locationPackId];
  const ruleset = RULESET_REGISTRY[data.rulesetId];
  const skin = BOARD_SKIN_REGISTRY[data.boardSkinId];

  const config: GameConfig = {
    locationPackId: data.locationPackId,
    rulesetId: data.rulesetId,
    boardSkinId: data.boardSkinId,
    playerCount: data.playerCount,
    language: data.language,
    rulesOptions: {
      ...DEFAULT_RULES_OPTIONS,
      ...(data.rulesOptions ?? {}),
    },
  };

  const validation = validateGameConfig(config, location, ruleset, skin);
  if (!validation.valid || !location || !ruleset) {
    return { ok: false, code: 'INVALID_ROOM_SETTINGS', issues: validation.issues };
  }

  const roomCode = generateSixDigitRoomCode();
  const hostPlayerId = `player-1`;
  const seatToken = crypto.randomBytes(16).toString('hex');

  const seats: RoomSeat[] = [
    {
      seatIndex: 0,
      playerId: hostPlayerId,
      name: data.playerName,
      tokenId: data.tokenId,
      avatarDataUrl: data.avatarDataUrl,
      isBot: false,
      botDifficulty: 'NORMAL',
      isReady: true,
      isHost: true,
      connectionStatus: 'CONNECTED',
    },
  ];

  const botCount = Math.min(data.playerCount - 1, data.botCount);
  for (let i = 1; i <= botCount; i++) {
    const token = TOKEN_CATALOGUE.filter((t) => t.id !== data.tokenId)[i - 1];
    seats.push({
      seatIndex: i as SeatIndex,
      playerId: `bot-${i + 1}`,
      name: BOT_NAMES[i - 1],
      tokenId: token.id,
      isBot: true,
      botDifficulty: 'NORMAL',
      isReady: true,
      isHost: false,
      connectionStatus: 'CONNECTED',
    });
  }

  const room: ServerRoomRuntime = {
    code: roomCode,
    hostPlayerId,
    status: 'LOBBY',
    config,
    seats,
    seatTokens: new Map([[hostPlayerId, seatToken]]),
    socketToPlayer: new Map([[socket.id, hostPlayerId]]),
    engine: null,
    botTimer: null,
    graceTimers: new Map(),
    discord: null,
    chat: [],
    wrote: new Map(),
    createdAt: Date.now(),
    lastActivityAt: Date.now(),
  };

  rooms.set(roomCode, room);
  socket.join(roomCode);
  return { ok: true, room: toRoomSnapshot(room), playerId: hostPlayerId, seatToken };
}

function joinRoom(socket: Socket, room: ServerRoomRuntime, who: { playerName: string; tokenId: string; avatarDataUrl?: string }): Reply {
  // Replace a bot seat if room is full of bots, or add a new seat up to playerCount
  let seatIdx = room.seats.length;
  // A real bot goes first, before a bot that is covering for someone who may come back.
  const spare = room.seats.findIndex((s) => s.isBot && !room.seatTokens.has(s.playerId));
  const botSeatIndex = spare !== -1 ? spare : room.seats.findIndex((s) => s.isBot);
  if (seatIdx >= room.config.playerCount && botSeatIndex !== -1) {
    seatIdx = botSeatIndex;
  } else if (seatIdx >= room.config.playerCount) {
    return { ok: false, code: 'ROOM_FULL' };
  }

  const playerId = `player-${seatIdx + 1}-${Date.now().toString().slice(-3)}`;
  const seatToken = crypto.randomBytes(16).toString('hex');

  const newSeat: RoomSeat = {
    seatIndex: seatIdx as SeatIndex,
    playerId,
    name: who.playerName,
    tokenId: who.tokenId,
    avatarDataUrl: who.avatarDataUrl,
    isBot: false,
    botDifficulty: 'NORMAL',
    isReady: true,
    isHost: false,
    connectionStatus: 'CONNECTED',
  };

  if (seatIdx < room.seats.length) {
    const gone = room.seats[seatIdx].playerId;
    room.seatTokens.delete(gone);
    dropDiscordSeat(room, gone);
    room.seats[seatIdx] = newSeat;
  } else {
    room.seats.push(newSeat);
  }

  room.seatTokens.set(playerId, seatToken);
  room.socketToPlayer.set(socket.id, playerId);
  room.lastActivityAt = Date.now();

  socket.join(room.code);
  claimHost(room, playerId);
  return { ok: true, room: toRoomSnapshot(room), playerId, seatToken };
}

/** Puts a returning player on a new connection back in their seat, stopping the bot that covered for them. */
function takeSeatBack(io: SocketIOServer, socket: Socket, room: ServerRoomRuntime, playerId: PlayerId): Reply {
  clearTimeout(room.graceTimers.get(playerId));
  room.graceTimers.delete(playerId);
  updateRoomSeat(room, playerId, { connectionStatus: 'CONNECTED', isBot: false });
  room.engine?.setPlayerConnectionStatus(playerId, 'CONNECTED');
  room.socketToPlayer.set(socket.id, playerId);
  void socket.join(room.code);
  claimHost(room, playerId);

  const snapshot = toRoomSnapshot(room);
  const state = room.engine ? room.engine.getState() : null;
  io.to(room.code).emit('room:snapshot', snapshot);
  if (state) socket.to(room.code).emit('game:snapshot', state);
  socket.emit('chat:history', room.chat);
  io.to(room.code).emit('room:player-reconnected', { playerId });
  // A bot may have been about to move for them.
  if (state && actingPlayer(state) === playerId) scheduleServerBotStep(io, room);
  return { ok: true, room: snapshot, playerId, seatToken: room.seatTokens.get(playerId)!, state };
}

async function startServer() {
  const isDev = process.env.NODE_ENV !== 'production';
  // Only loaded in development: the production bundle has neither Vite nor the asset scripts.
  if (isDev) {
    const { syncAssets, watchAssets } = await import('./scripts/sync-assets');
    syncAssets();
    watchAssets();
  }

  // Forget rooms nobody has touched for two hours.
  setInterval(() => {
    for (const room of rooms.values()) {
      if (Date.now() - room.lastActivityAt <= 2 * 60 * 60 * 1000) continue;
      closeRoom(room);
      announceTable(io, room);
    }
  }, 10 * 60 * 1000).unref();

  const app = express();
  app.use(express.json({ limit: '10kb' }));
  addDiscordRoutes(app);

  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: '*' },
  });

  // Health & Domain Architecture API endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      activeRooms: rooms.size,
      locationPacks: Object.keys(LOCATION_PACK_REGISTRY),
      rulesets: Object.keys(RULESET_REGISTRY),
      boardSkins: Object.keys(BOARD_SKIN_REGISTRY),
    });
  });

  io.on('connection', (socket) => {
    // 1. RTT Network Probe
    socket.on('net:probe', (rawPayload, ack) => {
      const parsed = NetProbeSchema.safeParse(rawPayload);
      const response = {
        nonce: parsed.success ? parsed.data.nonce : '0',
        clientSentAt: parsed.success ? parsed.data.clientSentAt : Date.now(),
        serverTime: Date.now(),
      };
      if (typeof ack === 'function') ack(response);
      socket.emit('net:probe-ack', response);
    });

    // 2. Create Room (6-digit code)
    socket.on('room:create', (rawPayload, ack) => {
      const parsed = CreateRoomSchema.safeParse(rawPayload);
      const reply: Reply = parsed.success ? createRoom(socket, parsed.data) : { ok: false, code: 'INVALID_ROOM_SETTINGS', issues: parsed.error.issues };
      if (typeof ack === 'function') ack(reply);
      if (reply.ok) io.to(reply.room.code).emit('room:snapshot', reply.room);
    });

    // 3. Join Room by 6-digit code
    socket.on('room:join', (rawPayload, ack) => {
      const parsed = JoinRoomSchema.safeParse(rawPayload);
      const room = parsed.success ? rooms.get(parsed.data.roomCode) : undefined;
      const reply: Reply = !parsed.success ? { ok: false, code: 'INVALID_ROOM_SETTINGS' }
        : !room ? { ok: false, code: 'ROOM_NOT_FOUND' }
          : room.status !== 'LOBBY' ? { ok: false, code: 'ROOM_ALREADY_STARTED' }
            : joinRoom(socket, room, parsed.data);
      if (typeof ack === 'function') ack(reply);
      if (reply.ok) io.to(reply.room.code).emit('room:snapshot', reply.room);
    });

    // 3b. Discord: the channel's shared table. Watching says whether there is one and whether you have a seat.
    socket.on('discord:watch', (rawPayload, ack) => {
      const parsed = DiscordWatchSchema.safeParse(rawPayload);
      const who = parsed.success ? readTicket(parsed.data.ticket) : null;
      if (!who) {
        if (typeof ack === 'function') ack({ ok: false, code: 'DISCORD' });
        return;
      }
      void socket.join(tableChannel(who.instanceId));
      const room = rooms.get(tables.get(who.instanceId) ?? '');
      if (typeof ack === 'function') ack({ ok: true, table: tableStatus(who.instanceId), seated: room?.discord?.seats.has(who.userId) ?? false });
    });

    // 3c. Discord: go back to your own seat, else sit down at the table, else open one.
    socket.on('discord:enter', (rawPayload, ack) => {
      const parsed = DiscordEnterSchema.safeParse(rawPayload);
      const who = parsed.success ? readTicket(parsed.data.ticket) : null;
      if (!parsed.success || !who) {
        if (typeof ack === 'function') ack({ ok: false, code: 'DISCORD' });
        return;
      }
      const { tokenId, avatarDataUrl } = parsed.data;
      const found = rooms.get(tables.get(who.instanceId) ?? '');
      const own = found?.discord?.seats.get(who.userId);
      let reply: Reply;
      if (found && own) {
        reply = takeSeatBack(io, socket, found, own);
      } else if (found) {
        reply = found.status === 'IN_GAME' ? { ok: false, code: 'ROOM_ALREADY_STARTED' } : joinRoom(socket, found, { playerName: who.name, tokenId, avatarDataUrl });
      } else if (parsed.data.room) {
        reply = createRoom(socket, { ...parsed.data.room, playerName: who.name, tokenId, avatarDataUrl });
      } else {
        reply = { ok: false, code: 'ROOM_NOT_FOUND' };
      }
      if (reply.ok && !own) {
        const room = rooms.get(reply.room.code)!;
        room.discord ??= { instanceId: who.instanceId, seats: new Map() };
        room.discord.seats.set(who.userId, reply.playerId);
        tables.set(who.instanceId, room.code);
      }
      if (typeof ack === 'function') ack(reply);
      if (reply.ok && !own) {
        io.to(reply.room.code).emit('room:snapshot', reply.room);
        announceTable(io, rooms.get(reply.room.code)!);
      }
    });

    // 4. Start Game in Room (Server Authority initializes RNG & GameEngine)
    socket.on('room:start', (rawPayload: { roomCode?: string }, ack) => {
      const roomCode = rawPayload?.roomCode ?? '';
      const room = rooms.get(roomCode);
      if (!room) {
        if (typeof ack === 'function') ack({ ok: false, code: 'ROOM_NOT_FOUND' });
        return;
      }

      const callerId = room.socketToPlayer.get(socket.id);
      if (callerId !== room.hostPlayerId) {
        if (typeof ack === 'function') ack({ ok: false, code: 'NOT_ROOM_HOST' });
        return;
      }

      if (room.status === 'IN_GAME') {
        if (typeof ack === 'function') ack({ ok: false, code: 'ROOM_ALREADY_STARTED' });
        return;
      }

      const location = LOCATION_PACK_REGISTRY[room.config.locationPackId] ?? LOCATION_PACK_REGISTRY.vn_provinces;
      const ruleset = RULESET_REGISTRY[room.config.rulesetId] ?? RULESET_REGISTRY.classic;
      const seed = crypto.randomInt(10000, 999999999);
      const rng = new SeededRandomSource(seed);

      const players: PlayerSetupInput[] = room.seats.map((s, idx) => ({
        id: s.playerId,
        seatIndex: idx as SeatIndex,
        name: s.name,
        tokenId: s.tokenId,
        // Avatars travel once in room:snapshot. Keeping them out of the game state keeps every event small.
        isBot: s.isBot,
        botDifficulty: s.botDifficulty,
      }));

      room.engine = new GameEngine(
        {
          roomCode: room.code,
          config: { ...room.config, playerCount: players.length },
          players,
          initialSeed: seed,
        },
        location,
        ruleset,
        rng
      );
      room.status = 'IN_GAME';
      room.waiting = undefined;
      room.lastActivityAt = Date.now();
      // Someone who dropped in the lobby must not hold up the match for ever.
      for (const s of room.seats) {
        if (s.isBot || s.connectionStatus !== 'DISCONNECTED_GRACE') continue;
        room.engine.setPlayerConnectionStatus(s.playerId, 'DISCONNECTED_GRACE');
        startGrace(io, room, s.playerId);
      }

      const state = room.engine.getState();
      io.to(room.code).emit('room:snapshot', toRoomSnapshot(room));
      io.to(room.code).emit('game:snapshot', state);
      announceTable(io, room);

      if (typeof ack === 'function') {
        ack({ ok: true, state });
      }
      scheduleServerBotStep(io, room);
    });

    // 5. Authoritative Gameplay Command
    socket.on('game:command', (rawEnvelope, ack) => {
      const parsed = GameCommandEnvelopeSchema.safeParse(rawEnvelope);
      if (!parsed.success) {
        if (typeof ack === 'function') {
          ack({ ok: false, code: 'ILLEGAL_ACTION', issues: parsed.error.issues });
        }
        return;
      }

      const envelope = parsed.data;
      const room = rooms.get(envelope.roomCode);
      if (!room || !room.engine) {
        if (typeof ack === 'function') ack({ ok: false, code: 'ROOM_NOT_FOUND' });
        return;
      }

      if (room.socketToPlayer.get(socket.id) !== envelope.actorId) {
        if (typeof ack === 'function') ack({ ok: false, code: 'NOT_ACTIVE_PLAYER' });
        return;
      }

      const currentState = room.engine.getState();
      if (envelope.expectedStateVersion !== currentState.stateVersion) {
        socket.emit('game:snapshot', currentState);
        if (typeof ack === 'function') {
          ack({
            ok: false,
            code: 'STALE_STATE_VERSION',
            currentStateVersion: currentState.stateVersion,
          });
        }
        return;
      }

      const result = room.engine.dispatch(envelope.actorId, envelope.action);
      if (!result.ok) {
        socket.emit('game:command-rejected', result.error);
        if (typeof ack === 'function') {
          ack({ ok: false, code: result.error.code, error: result.error });
        }
        return;
      }

      room.lastActivityAt = Date.now();
      if (isAway(room, envelope.actorId)) room.engine.setPlayerConnectionStatus(envelope.actorId, 'CONNECTED');
      const updatedState = room.engine.getState();

      io.to(room.code).emit('game:event', {
        roomCode: room.code,
        stateVersion: updatedState.stateVersion,
        eventSeq: updatedState.eventSeq,
        events: result.transition.events,
        state: updatedState,
        occurredAt: Date.now(),
      });

      if (typeof ack === 'function') {
        ack({
          ok: true,
          stateVersion: updatedState.stateVersion,
        });
      }

      scheduleServerBotStep(io, room, result.transition.events);
    });

    // 5b. A sign of life: keeps the bot away, or takes the seat back from it
    socket.on('player:active', (rawPayload) => {
      const parsed = PlayerActiveSchema.safeParse(rawPayload);
      const room = parsed.success ? rooms.get(parsed.data.roomCode) : undefined;
      const playerId = room?.socketToPlayer.get(socket.id);
      if (!room?.engine || !playerId || room.status !== 'IN_GAME') return;
      const mine = actingPlayer(room.engine.getState()) === playerId;
      if (isAway(room, playerId)) {
        room.engine.setPlayerConnectionStatus(playerId, 'CONNECTED');
        io.to(room.code).emit('game:snapshot', room.engine.getState());
      } else if (!mine) return;
      if (!mine) return;
      // Never earlier than now, and never cutting short what is still being shown.
      if (room.waiting) room.waiting.since = Math.max(room.waiting.since, Date.now());
      scheduleServerBotStep(io, room);
    });

    // 5c. A message to everyone in the room
    socket.on('chat:send', (rawPayload, ack) => {
      const parsed = ChatSchema.safeParse(rawPayload);
      const room = parsed.success ? rooms.get(parsed.data.roomCode) : undefined;
      const playerId = room?.socketToPlayer.get(socket.id);
      const now = Date.now();
      const recent = (playerId && room?.wrote.get(playerId)?.filter((at) => now - at < CHAT_WINDOW)) || [];
      if (!parsed.success || !room || !playerId || recent.length >= CHAT_BURST) {
        if (typeof ack === 'function') ack({ ok: false, code: 'CHAT_REFUSED' });
        return;
      }
      room.wrote.set(playerId, [...recent, now]);
      room.lastActivityAt = now;
      const line: ChatLine = { id: (room.chat.at(-1)?.id ?? 0) + 1, playerId, text: parsed.data.text };
      room.chat = [...room.chat.slice(-49), line];
      io.to(room.code).emit('chat:message', line);
      if (typeof ack === 'function') ack({ ok: true });
    });

    // 6. Host Kick Player
    socket.on('room:kick-player', (rawPayload, ack) => {
      const parsed = KickPlayerSchema.safeParse(rawPayload);
      if (!parsed.success) {
        if (typeof ack === 'function') ack({ ok: false, code: 'ILLEGAL_ACTION' });
        return;
      }
      const { roomCode, targetPlayerId } = parsed.data;
      const room = rooms.get(roomCode);
      if (!room) {
        if (typeof ack === 'function') ack({ ok: false, code: 'ROOM_NOT_FOUND' });
        return;
      }
      const callerId = room.socketToPlayer.get(socket.id);
      if (callerId !== room.hostPlayerId) {
        if (typeof ack === 'function') ack({ ok: false, code: 'NOT_ROOM_HOST' });
        return;
      }
      if (targetPlayerId === room.hostPlayerId) {
        if (typeof ack === 'function') ack({ ok: false, code: 'CANNOT_KICK_HOST' });
        return;
      }

      const targetSeat = room.seats.find((s) => s.playerId === targetPlayerId);
      if (!targetSeat) {
        if (typeof ack === 'function') ack({ ok: false, code: 'PLAYER_NOT_IN_ROOM' });
        return;
      }

      // Find socket for target player
      let targetSocketId: string | null = null;
      for (const [sId, pId] of room.socketToPlayer.entries()) {
        if (pId === targetPlayerId) {
          targetSocketId = sId;
          break;
        }
      }

      if (room.status === 'LOBBY') {
        updateRoomSeat(room, targetPlayerId, {
          isBot: true,
          isReady: true,
          ...botSeatPatch(room, targetSeat.seatIndex),
          botDifficulty: 'NORMAL',
          connectionStatus: 'CONNECTED',
          avatarDataUrl: undefined,
        });
        room.seatTokens.delete(targetPlayerId);
        dropDiscordSeat(room, targetPlayerId);
        if (targetSocketId) {
          room.socketToPlayer.delete(targetSocketId);
          io.to(targetSocketId).emit('room:kicked', { reason: 'HOST_KICKED' });
        }
        io.to(room.code).emit('room:snapshot', toRoomSnapshot(room));
        if (typeof ack === 'function') ack({ ok: true });
      } else {
        updateRoomSeat(room, targetPlayerId, {
          connectionStatus: 'KICKED_TO_BOT',
          isBot: true,
        });
        room.seatTokens.delete(targetPlayerId);
        dropDiscordSeat(room, targetPlayerId);
        if (room.engine) {
          room.engine.setPlayerConnectionStatus(targetPlayerId, 'KICKED_TO_BOT');
        }
        if (targetSocketId) {
          room.socketToPlayer.delete(targetSocketId);
          io.to(targetSocketId).emit('room:kicked', { reason: 'HOST_KICKED' });
        }
        io.to(room.code).emit('room:snapshot', toRoomSnapshot(room));
        if (room.engine) {
          io.to(room.code).emit('game:snapshot', room.engine.getState());
        }
        scheduleServerBotStep(io, room);
        if (typeof ack === 'function') ack({ ok: true });
      }
    });

    // 7. Lobby Seat Ready Toggle
    socket.on('room:toggle-ready', (rawPayload, ack) => {
      const parsed = ToggleReadySchema.safeParse(rawPayload);
      if (!parsed.success) {
        if (typeof ack === 'function') ack({ ok: false, code: 'ILLEGAL_ACTION' });
        return;
      }
      const room = rooms.get(parsed.data.roomCode);
      if (!room || room.status !== 'LOBBY') {
        if (typeof ack === 'function') ack({ ok: false, code: 'ROOM_NOT_FOUND' });
        return;
      }
      const callerId = room.socketToPlayer.get(socket.id);
      const seat = room.seats.find((s) => s.playerId === callerId);
      if (seat) {
        const nextReady = !seat.isReady;
        updateRoomSeat(room, seat.playerId, { isReady: nextReady });
        io.to(room.code).emit('room:snapshot', toRoomSnapshot(room));
        if (typeof ack === 'function') ack({ ok: true, isReady: nextReady });
      }
    });

    // 8. Host Change Bot Difficulty
    socket.on('room:change-bot-difficulty', (rawPayload, ack) => {
      const parsed = ChangeBotDifficultySchema.safeParse(rawPayload);
      if (!parsed.success) {
        if (typeof ack === 'function') ack({ ok: false, code: 'ILLEGAL_ACTION' });
        return;
      }
      const room = rooms.get(parsed.data.roomCode);
      if (!room || room.status !== 'LOBBY') {
        if (typeof ack === 'function') ack({ ok: false, code: 'ROOM_NOT_FOUND' });
        return;
      }
      const callerId = room.socketToPlayer.get(socket.id);
      if (callerId !== room.hostPlayerId) {
        if (typeof ack === 'function') ack({ ok: false, code: 'NOT_ROOM_HOST' });
        return;
      }
      const seat = room.seats[parsed.data.botSeatIndex];
      if (seat && seat.isBot) {
        updateRoomSeat(room, seat.playerId, { botDifficulty: parsed.data.difficulty });
        io.to(room.code).emit('room:snapshot', toRoomSnapshot(room));
        if (typeof ack === 'function') ack({ ok: true });
      }
    });

    // 9. Reconnect & Resync with Grace Timer cancellation
    socket.on('game:reconnect', (rawPayload, ack) => {
      const parsed = ReconnectRoomSchema.safeParse(rawPayload);
      if (!parsed.success) {
        if (typeof ack === 'function') ack({ ok: false, code: 'SEAT_TOKEN_INVALID' });
        return;
      }

      const room = rooms.get(parsed.data.roomCode);
      if (!room) {
        if (typeof ack === 'function') ack({ ok: false, code: 'ROOM_NOT_FOUND' });
        return;
      }

      let matchedPlayerId: PlayerId | null = null;
      for (const [pid, token] of room.seatTokens.entries()) {
        if (token === parsed.data.seatToken) {
          matchedPlayerId = pid;
          break;
        }
      }

      if (!matchedPlayerId) {
        if (typeof ack === 'function') ack({ ok: false, code: 'SEAT_TOKEN_INVALID' });
        return;
      }

      const reply = takeSeatBack(io, socket, room, matchedPlayerId);
      if (typeof ack === 'function') ack(reply);
    });

    // 9b. Leave on purpose: the seat becomes a bot right away
    socket.on('room:leave', (rawPayload, ack) => {
      const parsed = LeaveRoomSchema.safeParse(rawPayload);
      const room = parsed.success ? rooms.get(parsed.data.roomCode) : undefined;
      const playerId = room?.socketToPlayer.get(socket.id);
      if (room && playerId) {
        room.socketToPlayer.delete(socket.id);
        room.seatTokens.delete(playerId);
        dropDiscordSeat(room, playerId);
        socket.leave(room.code);
        const seat = room.seats.find((s) => s.playerId === playerId);
        reassignHost(room, playerId);
        if (seat && room.status === 'LOBBY') {
          updateRoomSeat(room, playerId, {
            isBot: true,
            isReady: true,
            connectionStatus: 'CONNECTED',
            avatarDataUrl: undefined,
            ...botSeatPatch(room, seat.seatIndex),
          });
        } else if (seat) {
          updateRoomSeat(room, playerId, { isBot: true, connectionStatus: 'LEFT' });
          if (room.engine) {
            room.engine.setPlayerConnectionStatus(playerId, 'LEFT');
            io.to(room.code).emit('game:snapshot', room.engine.getState());
          }
        }
        if (!hasConnectedHuman(room)) {
          closeRoom(room);
          announceTable(io, room);
        } else {
          io.to(room.code).emit('room:snapshot', toRoomSnapshot(room));
          scheduleServerBotStep(io, room);
        }
      }
      if (typeof ack === 'function') ack({ ok: true });
    });

    // 10. Socket Disconnect Handler with Reconnect Grace Timer (Doc 05 §3)
    socket.on('disconnect', () => {
      for (const room of rooms.values()) {
        const playerId = room.socketToPlayer.get(socket.id);
        if (!playerId) continue;

        room.socketToPlayer.delete(socket.id);
        // They already came back on a new connection; this is only the old one closing late.
        if ([...room.socketToPlayer.values()].includes(playerId)) continue;
        const seat = room.seats.find((s) => s.playerId === playerId);
        if (!seat || seat.isBot) continue;

        // Before a match or on the results screen the seat just waits; a rematch gives it to a bot after a while.
        if (room.status !== 'IN_GAME') {
          updateRoomSeat(room, playerId, { connectionStatus: 'DISCONNECTED_GRACE' });
          // If host left, transfer host authority to next connected human
          reassignHost(room, playerId);
          io.to(room.code).emit('room:snapshot', toRoomSnapshot(room));
        } else {
          // A bot is already playing for someone who was away: no need to wait again.
          const wait = isAway(room, playerId) ? 0 : GRACE_MS;
          updateRoomSeat(room, playerId, { connectionStatus: 'DISCONNECTED_GRACE' });
          if (room.engine) {
            room.engine.setPlayerConnectionStatus(playerId, 'DISCONNECTED_GRACE');
          }
          io.to(room.code).emit('room:snapshot', toRoomSnapshot(room));
          io.to(room.code).emit('room:player-disconnected', { playerId, graceSeconds: wait / 1000 });
          if (room.engine) io.to(room.code).emit('game:snapshot', room.engine.getState());

          startGrace(io, room, playerId, wait);
        }
      }
    });
  });

  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      // Discord reaches a development machine through a tunnel address.
      server: { middlewareMode: true, allowedHosts: ['.trycloudflare.com', '.discordsays.com', ...(process.env.ALLOWED_HOSTS ?? '').split(',').map((h) => h.trim()).filter(Boolean)] },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    // The bundle is large: send it packed, compressing each file once.
    const packed = new Map<string, Promise<Buffer | null>>();
    app.get(/^\/assets\/[^/]+\.(js|css)$/, async (req, res, next) => {
      if (!req.acceptsEncodings('br')) return next();
      const name = path.basename(req.path);
      if (!packed.has(name)) {
        // Only files that exist are remembered, so made-up names cannot fill the memory.
        const file = path.join(distPath, 'assets', name);
        if (!fs.existsSync(file)) return next();
        packed.set(name, brotli(fs.readFileSync(file), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }).catch(() => null));
      }
      const body = await packed.get(name);
      if (!body) return next();
      res.setHeader('Content-Encoding', 'br');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Cache-Control', FOREVER);
      res.type(path.extname(name)).send(body);
    });
    app.use(express.static(distPath, {
      setHeaders: (res, file) => {
        // These addresses change whenever the content does.
        if (/[?&]v=\w+/.test(res.req.originalUrl) || /[\\/]assets[\\/][^\\/]+-[\w-]{8}\.\w+$/.test(file)) res.setHeader('Cache-Control', FOREVER);
      },
    }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Tỷ Phú 2.5D Authoritative Server listening on http://0.0.0.0:${PORT}`);
  });

  // Docker asks politely first: drop the connections and leave at once instead of being killed.
  const stop = () => {
    void io.close();
    setTimeout(() => process.exit(0), 300);
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}

startServer();
