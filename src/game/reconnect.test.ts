/** Starts a real server and drops, reloads and restores players' connections. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { io, Socket } from 'socket.io-client';

const PORT = 3917;
const GRACE = 1500;
const server = spawn(process.execPath, process.env.SERVER_FILE ? [process.env.SERVER_FILE] : ['--import', 'tsx', 'server.ts'], {
  env: { ...process.env, NODE_ENV: 'production', PORT: String(PORT), RECONNECT_GRACE_MS: String(GRACE) },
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

async function room() {
  const host = await new Client().connect(), guest = await new Client().connect();
  const made = await host.ask('room:create', {
    playerName: 'A', tokenId: 'look-000000000000000000', locationPackId: 'vn_provinces', rulesetId: 'classic',
    boardSkinId: 'diamond_isometric', playerCount: 2, botCount: 1, language: 'vi',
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

try {
  await once(server.stdout!, 'data');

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
    r.guest.socket.disconnect();
    await sleep(100);
    await r.host.ask('room:start', { roomCode: r.code });
    await sleep(GRACE + 400);
    assert.equal(player(r.host, r.b.playerId).connectionStatus, 'BOT_TAKEOVER');
    console.log('  ok  someone who dropped in the lobby does not hold up the match');
  }
  console.log('reconnect: all passed');
} finally {
  open.forEach((s) => s.disconnect());
  server.kill();
}
process.exit(0);
