import { itemPictureSheets } from '../character/wardrobeArt';
import { allAudioUrls, allImageUrls, loadImage } from './assets';

/** The loading screen never stays longer than this after the page was opened, in ms. */
export const BOOT_LIMIT = 9500;
/** Long enough to judge how fast the connection is. */
const JUDGE_AFTER = 1500;

export interface Progress { done: number; total: number }

/**
 * Whether the rest is worth waiting for. `since` and `now` are times in ms, `got` and `total` are bytes.
 * Nothing is decided before the speed can be judged.
 */
export function worthWaiting(since: number, now: number, got: number, total: number, limit = BOOT_LIMIT): boolean {
  if (now >= limit) return false;
  if (now - since < JUDGE_AFTER) return true;
  if (got <= 0) return false;
  return now + ((total - got) * (now - since)) / got <= limit;
}

const later = (ms: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, ms)));

/** Fills the browser's cache; the game reads the files from there. Reports sizes as they arrive. */
async function download(url: string, onBytes: (got: number, total: number) => void): Promise<void> {
  try {
    const res = await fetch(url);
    const total = Number(res.headers.get('content-length')) || 0;
    onBytes(0, total);
    const reader = res.body?.getReader();
    if (!reader) return;
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.length;
      onBytes(got, Math.max(total, got));
    }
    onBytes(got, got);
  } catch {
    // A missing file never keeps anybody out of the game.
  }
}

/** Runs the jobs a few at a time. */
async function pool(jobs: (() => Promise<unknown>)[], width: number): Promise<void> {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: width }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) await job();
  }));
}

/**
 * Downloads what the first screens need, then the music when the connection is fast enough.
 * Resolves when the game may be shown; anything left keeps loading in the background.
 */
export async function preload(onProgress: (share: number, slow: boolean) => void): Promise<void> {
  const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  const { effects, music } = allAudioUrls();
  const first = [
    ...allImageUrls().map((url) => () => loadImage(url)),
    ...itemPictureSheets().map((url) => () => loadImage(url)),
    ...effects.map((url) => () => download(url, () => undefined)),
    () => document.fonts?.ready ?? Promise.resolve(),
  ];
  let done = 0;
  const essentials = pool(first.map((job) => async () => { await job(); onProgress((++done / first.length) * 0.6, false); }), 8);
  await Promise.race([essentials, later(BOOT_LIMIT - performance.now())]);

  const sizes = music.map(() => ({ got: 0, total: 0 }));
  const fetchMusic = (width: number) => pool(music.map((url, i) => () => download(url, (got, total) => { sizes[i] = { got, total }; })), width);
  const slow = done < first.length || net?.saveData || /2g|3g/.test(net?.effectiveType ?? '');
  if (slow) {
    onProgress(1, true);
    // Someone who saves data only gets the music they actually hear.
    if (!net?.saveData) void essentials.then(() => fetchMusic(1));
    return;
  }
  const since = performance.now();
  let finished = false;
  void fetchMusic(music.length || 1).then(() => { finished = true; });
  for (;;) {
    await later(100);
    const got = sizes.reduce((n, s) => n + s.got, 0), total = sizes.reduce((n, s) => n + s.total, 0);
    if (finished) return onProgress(1, false);
    onProgress(0.6 + (total ? (got / total) * 0.4 : 0), false);
    if (!worthWaiting(since, performance.now(), got, total)) return onProgress(1, true);
  }
}
