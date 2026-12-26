/** Starts a real server next to a stand-in for Discord and plays through sign-in, the shared table and coming back. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import { io, Socket } from 'socket.io-client';

const PORT = 3921, FAKE = 3922, GRACE = 1200, HERE = 'i-1-gc-2-3', BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Codes look like "code-<user>"; everyone except user 9 is in the activity. */
const fake = http.createServer(async (req, res) => {
  let body = '';
  for await (const part of req) body += part;
  const send = (status: number, value: unknown) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)); };
  const auth = req.headers.authorization ?? '';
  if (req.url === '/oauth2/token') {
    const f = new URLSearchParams(body), user = /^code-(\d+)$/.exec(f.get('code') ?? '')?.[1];
    return f.get('client_secret') === 'test-secret' && user ? send(200, { access_token: `token-${user}` }) : send(400, { error: 'invalid_grant' });
  }
  if (req.url === '/users/@me') { const id = auth.replace('Bearer token-', ''); return send(200, { id, username: `user${id}`, global_name: id === '1' ? 'Tên rất là dài của một người chơi' : null, avatar: id === '1' ? 'abc123' : null }); }
  if (req.url === `/applications/100/activity-instances/${HERE}` && auth === 'Bot test-bot') return send(200, { users: ['1', '2', '3', '4'] });
  if (req.url?.startsWith('/avatars/1/abc123.png')) { res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(Buffer.from([137, 80, 78, 71])); }
  send(404, { message: '404: Not Found' });
}).listen(FAKE);

const server = spawn(process.execPath, process.env.SERVER_FILE ? [process.env.SERVER_FILE] : ['--import', 'tsx', 'server.ts'], {
  env: {
    ...process.env, NODE_ENV: 'production', PORT: String(PORT), RECONNECT_GRACE_MS: String(GRACE), DISCORD_CLIENT_ID: '100', DISCORD_CLIENT_SECRET: 'test-secret', DISCORD_BOT_TOKEN: 'test-bot',
    DISCORD_API_BASE: `http://127.0.0.1:${FAKE}`, DISCORD_CDN_BASE: `http://127.0.0.1:${FAKE}`,
  },
  stdio: ['ignore', 'pipe', 'ignore'],
});
const open: Socket[] = [];

const signIn = (user: number | string, instanceId = HERE) => fetch(`${BASE}/api/discord/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: `code-${user}`, instanceId }) });
const ticketOf = async (user: number): Promise<string> => ((await (await signIn(user)).json()) as any).ticket;

class Client {
  room: any = null; state: any = null; table: any = undefined;
  constructor(readonly socket: Socket) {
    socket.on('room:snapshot', (r) => (this.room = r));
    socket.on('game:snapshot', (s) => (this.state = s));
    socket.on('discord:table', (t) => (this.table = t.table));
  }
  ask(event: string, payload: object): Promise<any> { return this.socket.timeout(5000).emitWithAck(event, payload); }
}
async function client(): Promise<Client> {
  const socket = io(BASE, { transports: ['websocket'], reconnection: false, forceNew: true });
  open.push(socket);
  const c = new Client(socket);
  await once(socket as any, 'connect');
  return c;
}
const LOOK = 'look-000000000000000000';
const ROOM = { locationPackId: 'vn_provinces', rulesetId: 'classic', boardSkinId: 'diamond_isometric', playerCount: 3, botCount: 2, language: 'vi' };

try {
  await once(server.stdout!, 'data');

  assert.deepEqual(await (await fetch(`${BASE}/api/discord/config`)).json(), { clientId: '100' });
  const first = (await (await signIn(1)).json()) as any;
  assert.equal(first.name, 'Tên rất là dài c');
  assert.match(first.avatar, /^data:image\/png;base64,/);
  assert.ok(!JSON.stringify(first).includes('test-secret') && !JSON.stringify(first).includes('test-bot'));
  console.log('  ok  signing in gives a name, a picture and a ticket, and no secrets');

  assert.equal((await signIn('wrong')).status, 401);
  assert.equal((await signIn(9)).status, 403);
  assert.equal((await signIn(1, 'i-somewhere-else')).status, 403);
  console.log('  ok  a bad code, a stranger and another channel are refused');

  const a = await client(), b = await client(), c = await client();
  const [ta, tb, tc] = [first.ticket, await ticketOf(2), await ticketOf(3)];
  const [body, mark] = ta.split('.');
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), userId: '2' })).toString('base64url');
  for (const ticket of [`${forged}.${mark}`, 'nonsense', body]) assert.equal((await a.ask('discord:enter', { ticket, tokenId: LOOK, room: ROOM })).code, 'DISCORD');
  console.log('  ok  a changed ticket is refused');

  assert.deepEqual(await b.ask('discord:watch', { ticket: tb }), { ok: true, table: null, seated: false });
  assert.equal((await b.ask('discord:enter', { ticket: tb, tokenId: LOOK })).code, 'ROOM_NOT_FOUND');
  const [ra, rb] = await Promise.all([a.ask('discord:enter', { ticket: ta, tokenId: LOOK, room: ROOM }), b.ask('discord:enter', { ticket: tb, tokenId: LOOK, room: ROOM })]);
  assert.ok(ra.ok && rb.ok);
  assert.equal(ra.room.code, rb.room.code);
  await sleep(100);
  assert.equal(b.table, 'open');
  assert.equal(a.room.seats.filter((s: any) => !s.isBot).length, 2);
  console.log('  ok  two people creating at once still share one table');

  assert.ok((await a.ask('room:start', { roomCode: ra.room.code })).ok);
  await sleep(100);
  assert.equal(b.table, 'playing');
  assert.equal((await c.ask('discord:watch', { ticket: tc })).table, 'playing');
  assert.equal((await c.ask('discord:enter', { ticket: tc, tokenId: LOOK })).code, 'ROOM_ALREADY_STARTED');
  console.log('  ok  a latecomer hears that the match is on');

  b.socket.disconnect();
  await sleep(GRACE + 400);
  assert.equal(a.state.players.find((p: any) => p.id === rb.playerId).connectionStatus, 'BOT_TAKEOVER');
  const again = await client(), fresh = await ticketOf(2);
  assert.equal((await again.ask('discord:watch', { ticket: fresh })).seated, true);
  const back = await again.ask('discord:enter', { ticket: fresh, tokenId: LOOK });
  assert.ok(back.ok);
  assert.equal(back.playerId, rb.playerId);
  assert.ok(back.state.players.length === 3);
  await sleep(100);
  assert.equal(a.state.players.find((p: any) => p.id === rb.playerId).isBot, false);
  console.log('  ok  closing and reopening the activity gives the same seat back, with nothing saved on the device');

  await a.ask('room:leave', { roomCode: ra.room.code });
  await again.ask('room:leave', { roomCode: ra.room.code });
  assert.equal((await c.ask('discord:watch', { ticket: tc })).table, null);
  const rc = await c.ask('discord:enter', { ticket: tc, tokenId: LOOK, room: ROOM });
  assert.ok(rc.ok && rc.room.code !== ra.room.code);
  console.log('  ok  an empty table closes and the channel can open a new one');

  c.socket.disconnect();
  await sleep(100);
  const d = await client(), rd = await d.ask('discord:enter', { ticket: await ticketOf(4), tokenId: LOOK });
  assert.ok(rd.ok);
  assert.equal(rd.room.hostPlayerId, rd.playerId);
  assert.ok((await d.ask('room:start', { roomCode: rd.room.code })).ok);
  console.log('  ok  when the host is gone, the next person can start the match');
  console.log('discord: all passed');
} finally {
  open.forEach((s) => s.disconnect());
  server.kill();
  fake.close();
}
process.exit(0);
