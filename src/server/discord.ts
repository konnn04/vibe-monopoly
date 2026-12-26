import crypto from 'node:crypto';
import type { Express } from 'express';
import { z } from 'zod';

/**
 * Discord Activity sign-in. The browser only ever gets a one-time code from Discord; this file swaps it
 * for the player's identity, then hands out a signed ticket that ties a Discord user to one activity
 * instance (one voice channel or chat). Everything after that trusts the ticket, never the browser.
 */
export interface DiscordTicket { userId: string; instanceId: string; name: string }

const env = (key: string): string => (process.env[key] ?? '').trim();
/** Only changed by the tests, which run a stand-in for Discord. */
const API = env('DISCORD_API_BASE') || 'https://discord.com/api/v10';
const CDN = env('DISCORD_CDN_BASE') || 'https://cdn.discordapp.com';
const TICKET_LIFE = 24 * 60 * 60 * 1000;

export const discordReady = (): boolean => Boolean(env('DISCORD_CLIENT_ID') && env('DISCORD_CLIENT_SECRET'));

const sign = (body: string): Buffer => crypto.createHmac('sha256', `ticket:${env('DISCORD_CLIENT_SECRET')}`).update(body).digest();

export function makeTicket(t: DiscordTicket, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ ...t, until: now + TICKET_LIFE })).toString('base64url');
  return `${body}.${sign(body).toString('base64url')}`;
}

export function readTicket(ticket: string, now = Date.now()): DiscordTicket | null {
  if (!discordReady()) return null;
  const [body, mark] = ticket.split('.');
  if (!body || !mark) return null;
  const given = Buffer.from(mark, 'base64url'), right = sign(body);
  if (given.length !== right.length || !crypto.timingSafeEqual(given, right)) return null;
  const { until, ...rest } = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  return until > now ? rest : null;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One call to Discord, waiting its turn when told to slow down. */
async function call(url: string, init: RequestInit = {}): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
    if (res.status !== 429 || attempt === 2) return res;
    const wait = Number(res.headers.get('retry-after')) || 1;
    if (wait > 5) return res;
    await pause(wait * 1000);
  }
}

class SignInError extends Error {
  constructor(readonly status: number, readonly code: string, detail: string) { super(detail); }
}

/** With a bot token, asks Discord whether this person really is in this instance. */
async function checkInstance(instanceId: string, userId: string): Promise<void> {
  const bot = env('DISCORD_BOT_TOKEN');
  if (!bot) return;
  // Someone who has only just opened the activity can take a moment to be listed.
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await pause(700);
    const res = await call(`${API}/applications/${env('DISCORD_CLIENT_ID')}/activity-instances/${encodeURIComponent(instanceId)}`, { headers: { Authorization: `Bot ${bot}` } });
    if (res.ok && ((await res.json()) as { users?: string[] }).users?.includes(userId)) return;
    if (!res.ok && res.status !== 404) throw new SignInError(502, 'DISCORD', `activity instance lookup answered ${res.status}; check DISCORD_BOT_TOKEN`);
  }
  throw new SignInError(403, 'DISCORD', 'this person is not in that activity instance');
}

/** The profile picture as an inline image: players never load pictures from each other's addresses. */
async function picture(userId: string, hash: string | null | undefined): Promise<string | undefined> {
  if (!hash || !/^\w+$/.test(hash)) return undefined;
  try {
    const res = await call(`${CDN}/avatars/${userId}/${hash}.png?size=128`);
    if (!res.ok) return undefined;
    const url = `data:image/png;base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
    return url.length < 150_000 ? url : undefined;
  } catch {
    return undefined;
  }
}

const SessionSchema = z.object({ code: z.string().min(1).max(200), instanceId: z.string().min(1).max(200) }).strict();
const UserSchema = z.object({ id: z.string().regex(/^\d+$/), username: z.string(), global_name: z.string().nullish(), avatar: z.string().nullish() });

export function addDiscordRoutes(app: Express): void {
  app.get('/api/discord/config', (_req, res) => {
    res.json({ clientId: discordReady() ? env('DISCORD_CLIENT_ID') : null });
  });

  app.post('/api/discord/session', async (req, res) => {
    try {
      const body = SessionSchema.safeParse(req.body);
      if (!body.success) throw new SignInError(400, 'DISCORD', 'bad request');
      if (!discordReady()) throw new SignInError(503, 'DISCORD', 'DISCORD_CLIENT_ID or DISCORD_CLIENT_SECRET is not set');
      const { code, instanceId } = body.data;

      const token = await call(`${API}/oauth2/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: env('DISCORD_CLIENT_ID'), client_secret: env('DISCORD_CLIENT_SECRET'), grant_type: 'authorization_code', code }),
      });
      if (!token.ok) throw new SignInError(401, 'DISCORD', `token exchange answered ${token.status}; check the client secret and that a redirect address is set`);
      const { access_token: accessToken } = (await token.json()) as { access_token: string };

      const me = await call(`${API}/users/@me`, { headers: { Authorization: `Bearer ${accessToken}` } });
      const user = UserSchema.safeParse(me.ok ? await me.json() : null);
      if (!user.success) throw new SignInError(502, 'DISCORD', `profile lookup answered ${me.status}`);

      const { id, username, global_name, avatar } = user.data;
      const [, face] = await Promise.all([checkInstance(instanceId, id), picture(id, avatar)]);
      const name = [...(global_name || username).trim()].slice(0, 16).join('').trim() || 'Discord';
      res.set('Cache-Control', 'no-store').json({ accessToken, ticket: makeTicket({ userId: id, instanceId, name }), name, avatar: face });
    } catch (error) {
      const known = error instanceof SignInError ? error : new SignInError(502, 'DISCORD', String(error));
      console.warn(`[discord] sign-in failed: ${known.message}`);
      res.status(known.status).json({ code: known.code });
    }
  });
}
