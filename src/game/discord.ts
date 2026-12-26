import type { DiscordSDK } from '@discord/embedded-app-sdk';
import { detectLocale, LOCALES } from '../i18n';
import { LocaleCode } from '../packages/game-core/types';
import { settings, settingsSaved } from './settings';
import { createStore } from './store';

/**
 * Running as a Discord Activity. Discord opens the game in a frame with `frame_id` in the address;
 * anywhere else this file does nothing and the SDK is never downloaded.
 */
interface DiscordState {
  status: 'off' | 'connecting' | 'ready' | 'failed';
  ticket: string | null;
  name: string;
  avatar: string | null;
  /** The channel's shared table: being set up, in a match, or none yet. */
  table: 'open' | 'playing' | null;
  /** This player walked away from the table, so do not sit them down again by themselves. */
  left: boolean;
}

export const inDiscord = typeof window !== 'undefined' && new URLSearchParams(location.search).has('frame_id');
export const discord = createStore<DiscordState>({ status: inDiscord ? 'connecting' : 'off', ticket: null, name: '', avatar: null, table: null, left: false });

let sdk: DiscordSDK | null = null;

/** Says no instead of waiting for ever when Discord does not answer. */
const within = <T>(ms: number, work: Promise<T>): Promise<T> =>
  Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Discord did not answer in time')), ms))]);

/** Signs in with Discord. Safe to call again after a failure. */
export async function startDiscord(): Promise<void> {
  if (!inDiscord) return;
  discord.set({ status: 'connecting' });
  try {
    const [{ DiscordSDK: Sdk }, { clientId }] = await Promise.all([
      import('@discord/embedded-app-sdk'),
      fetch('/api/discord/config').then((r) => r.json() as Promise<{ clientId: string | null }>),
    ]);
    if (!clientId) throw new Error('DISCORD_CLIENT_ID or DISCORD_CLIENT_SECRET is missing on the server');
    if (!sdk) {
      const fresh = new Sdk(clientId);
      await within(20_000, fresh.ready());
      sdk = fresh;
      follow(fresh);
    }
    // No time limit: the player may be reading Discord's permission window.
    const { code } = await sdk.commands.authorize({ client_id: clientId, response_type: 'code', state: '', prompt: 'none', scope: ['identify'] });
    const reply = await fetch('/api/discord/session', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, instanceId: sdk.instanceId }),
    });
    if (!reply.ok) throw new Error(`sign-in answered ${reply.status}`);
    const { accessToken, ticket, name, avatar } = (await reply.json()) as { accessToken: string; ticket: string; name: string; avatar?: string };
    await within(15_000, sdk.commands.authenticate({ access_token: accessToken }));
    if (!settingsSaved()) await useDiscordLanguage(sdk);
    discord.set({ status: 'ready', ticket, name, avatar: avatar ?? null });
  } catch (error) {
    console.warn('[discord]', error);
    discord.set({ status: 'failed' });
  }
}

async function useDiscordLanguage(from: DiscordSDK): Promise<void> {
  try {
    const { locale } = await within(3000, from.commands.userSettingsGetLocale());
    const code = locale.slice(0, 2).toLowerCase();
    settings.set({ language: code in LOCALES ? (code as LocaleCode) : detectLocale() });
  } catch { /* Older Discord apps cannot say: keep the browser's language. */ }
}

function follow(from: DiscordSDK): void {
  // Shrunk to a corner or a tile in the call: show the board, hide the panels.
  const FOCUSED = 0;
  from.subscribe('ACTIVITY_LAYOUT_MODE_UPDATE', ({ layout_mode }) => { document.documentElement.classList.toggle('small-view', layout_mode > FOCUSED); }).catch((error) => console.warn('[discord]', error));
}

/** Discord's own window for inviting people to this activity. */
export async function inviteFriends(): Promise<void> {
  try { await sdk?.commands.openInviteDialog(); } catch (error) { console.warn('[discord]', error); }
}
