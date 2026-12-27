/** Starts a real server and drops, reloads and restores players' connections. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { io, Socket } from 'socket.io-client';

const PORT = 3917;
const GRACE = 1500;
/** Longer than the reconnect tests take, so nobody there counts as away. */
const AFK = 8000;
const server = spawn(process.execPath, process.env.SERVER_FILE ? [process.env.SERVER_FILE] : ['--import', 'tsx', 'server.ts'], {
  env: { ...process.env, NODE_ENV: 'production', PORT: String(PORT), RECONNECT_GRACE_MS: String(GRACE), AFK_MS: String(AFK) },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const open: Socket[] = [];

class Client {
  socket!: Socket;
  state: any = null;
  room: any = null;
  async connect(): Promise<this> {
    this.socket = io(`http://127.0.0.1:${PORT}`, { transports: ['websocket'], reconnection: false, forceNew: true });
    open.push(this.socket);
    this.socket.on('game:snapshot', (s) => (this.state = s));
    this.socket.on('game:event', (e) => (this.state = e.state));
    this.socket.on('room:snapshot', (r) => (this.room = r));
    await once(this.socket as any, 'connect');
    return this;
  }
  ask(event: string, payload: object): Promise<any> {
    return this.socket.timeout(5000).emitWithAck(event, payload);
  }
}
const player = (c: Client, id: string) => c.state.players.find((p: any) => p.id === id);
const seatOf = (c: Client, id: string) => c.room.seats.find((s: any) => s.playerId === id);

async function room(rulesOptions: object = {}) {
  const host = await new Client().connect(), guest = await new Client().connect();
  const made = await host.ask('room:create', {
    playerName: 'A', tokenId: 'look-000000000000000000', locationPackId: 'vn_provinces', rulesetId: 'classic',
    boardSkinId: 'diamond_isometric', playerCount: 2, botCount: 1, language: 'vi', rulesOptions,
  });
  assert.ok(made.ok, JSON.stringify(made));
  const joined = await guest.ask('room:join', { playerName: 'B', tokenId: 'look-111111111111111111', roomCode: made.room.code });
  assert.ok(joined.ok, JSON.stringify(joined));
  await sleep(100);
  return { host, guest, code: made.room.code as string, a: made, b: joined };
}
const back = async (code: string, seatToken: string) => {
  const c = await new Client().connect();
  return { c, reply: await c.ask('game:reconnect', { roomCode: code, seatToken }) };
};

/** Two rooms side by side: in one the first player does nothing, in the other they keep moving the mouse. */
async function away(): Promise<void> {
  const idle = await room(), busy = await room();
  for (const r of [idle, busy]) assert.ok((await r.host.ask('room:start', { roomCode: r.code })).ok);
  await sleep(200);
  const first = (r: Awaited<ReturnType<typeof room>>) => (r.host.state.activePlayerId === r.a.playerId ? r.host : r.guest);
  const who = first(idle), id = idle.host.state.activePlayerId, other = first(busy), otherId = busy.host.state.activePlayerId;
  const alive = setInterval(() => other.socket.emit('player:active', { roomCode: busy.code }), 1000);
  await sleep(AFK);
  assert.equal(player(who, id).connectionStatus, 'CONNECTED', 'the introduction does not count');
  for (let i = 0; i < 60 && player(who, id).connectionStatus !== 'AWAY'; i++) await sleep(100);
  assert.equal(player(who, id).connectionStatus, 'AWAY');
  assert.equal(player(who, id).isBot, false);
  for (let i = 0; i < 40 && who.state.eventSeq === 0; i++) await sleep(100);
  await sleep(1500);
  assert.ok(who.state.hasRolledThisTurn || who.state.activePlayerId !== id, 'a bot moved for them');
  assert.equal(player(other, otherId).connectionStatus, 'CONNECTED');
  assert.equal(busy.host.state.hasRolledThisTurn, false);
  clearInterval(alive);
  who.socket.emit('player:active', { roomCode: idle.code });
  await sleep(200);
  assert.equal(player(who, id).connectionStatus, 'CONNECTED');
  console.log('  ok  a bot moves for someone who does nothing, until they are back');

  // Away and then gone: the bot goes straight on.
  for (let i = 0; i < 200 && player(other, otherId).connectionStatus !== 'AWAY'; i++) await sleep(100);
  const watcher = other === busy.host ? busy.guest : busy.host;
  other.socket.disconnect();
  await sleep(300);
  assert.equal(player(watcher, otherId).connectionStatus, 'BOT_TAKEOVER');
  console.log('  ok  losing connection while away does not stop the match again');
}

try {
  await once(server.stdout!, 'data');
  // Mostly waiting, so it runs beside the rest.
  const awayDone = away().then(() => null, (e: unknown) => e);

  {
    const house = { festivalGrowth: 'DOUBLE', bankruptLand: 'FREE', sellLand: true, auctionOnDecline: false, allowTrading: false, startingMoney: 3000, passGoSalary: 100 };
    const r = await room(house);
    const has = (rules: any) => Object.fromEntries(Object.keys(house).map((k) => [k, rules[k]]));
    assert.deepEqual(has(r.guest.room.config.rulesOptions), house);
    await r.host.ask('room:start', { roomCode: r.code });
    await sleep(200);
    assert.deepEqual(has(r.guest.state.config.rulesOptions), house);
    assert.equal(player(r.guest, r.b.playerId).money, 3000);
    console.log('  ok  house rules reach everyone in the room');
  }

  {
    const r = await room();
    assert.equal(seatOf(r.host, r.b.playerId).tokenId, 'look-111111111111111111');
    assert.equal(seatOf(r.guest, r.a.playerId).tokenId, 'look-000000000000000000');
    await r.host.ask('room:start', { roomCode: r.code });
    await sleep(100);
    assert.equal(player(r.host, r.b.playerId).tokenId, 'look-111111111111111111');
    console.log('  ok  both players see each other\'s outfit');

    r.guest.socket.disconnect();
    await sleep(200);
    assert.equal(player(r.host, r.b.playerId).connectionStatus, 'DISCONNECTED_GRACE');
    const { c, reply } = await back(r.code, r.b.seatToken);
    assert.ok(reply.ok && reply.state && reply.playerId === r.b.playerId);
    await sleep(GRACE + 400);
    assert.equal(player(r.host, r.b.playerId).connectionStatus, 'CONNECTED');
    assert.equal(player(r.host, r.b.playerId).isBot, false);
    console.log('  ok  coming back in time keeps the seat');

    // A reload: the new connection arrives before the server notices the old one is gone.
    const second = await back(r.code, r.b.seatToken);
    c.socket.disconnect();
    await sleep(GRACE + 400);
    assert.equal(player(r.host, r.b.playerId).connectionStatus, 'CONNECTED');
    console.log('  ok  an old connection closing late does not drop the player');

    second.c.socket.disconnect();
    await sleep(GRACE + 400);
    assert.equal(player(r.host, r.b.playerId).connectionStatus, 'BOT_TAKEOVER');
    const late = await back(r.code, r.b.seatToken);
    await sleep(100);
    assert.ok(late.reply.ok);
    assert.equal(player(r.host, r.b.playerId).isBot, false);
    console.log('  ok  a bot plays on, and the player can still take the seat back');

    assert.equal((await back(r.code, 'wrong-token-123')).reply.code, 'SEAT_TOKEN_INVALID');
    console.log('  ok  a wrong seat token is refused');
  }
  {
    const r = await room();
    const seen: any[] = [];
    r.guest.socket.on('chat:message', (m) => seen.push(m));
    assert.ok((await r.host.ask('chat:send', { roomCode: r.code, text: ' Chào\nbạn \u202e' })).ok);
    await sleep(100);
    assert.deepEqual(seen, [{ id: 1, playerId: r.a.playerId, text: 'Chào bạn' }]);
    assert.equal((await r.host.ask('chat:send', { roomCode: r.code, text: '  ' })).ok, false);
    assert.equal((await r.host.ask('chat:send', { roomCode: r.code, text: 'x'.repeat(141) })).ok, false);
    const many = [];
    for (let i = 0; i < 6; i++) many.push((await r.host.ask('chat:send', { roomCode: r.code, text: `${i}` })).ok);
    assert.deepEqual(many, [true, true, true, true, false, false]);
    const stranger = await new Client().connect();
    assert.equal((await stranger.ask('chat:send', { roomCode: r.code, text: 'hi' })).ok, false);
    const c = await new Client().connect();
    let history: any[] = [];
    c.socket.on('chat:history', (h) => (history = h));
    await c.ask('game:reconnect', { roomCode: r.code, seatToken: r.b.seatToken });
    await sleep(100);
    assert.equal(history.length, 5);
    console.log('  ok  chat reaches the room only, and floods are stopped');
  }
  {
    const r = await room();
    r.guest.socket.disconnect();
    await sleep(100);
    await r.host.ask('room:start', { roomCode: r.code });
    await sleep(GRACE + 400);
    assert.equal(player(r.host, r.b.playerId).connectionStatus, 'BOT_TAKEOVER');
    console.log('  ok  someone who dropped in the lobby does not hold up the match');
  }
  const failed = await awayDone;
  if (failed) throw failed;
  console.log('reconnect: all passed');
} finally {
  open.forEach((s) => s.disconnect());
  server.kill();
}
process.exit(0);
