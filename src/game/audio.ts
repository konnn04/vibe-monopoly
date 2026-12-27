import { audioUrl } from './assets';
import { SoundName } from './assetSlots';
import { settings } from './settings';

let ctx: AudioContext | null = null;
let sfxGain: GainNode | null = null;
const buffers = new Map<SoundName, Promise<AudioBuffer | null>>();
const lastPlayed = new Map<SoundName, number>();

const music = typeof Audio === 'undefined' ? null : new Audio();
if (music) music.loop = true;
let wantedTrack: SoundName | null = null;
let muted = false;

function loadBuffer(name: SoundName): Promise<AudioBuffer | null> {
  let hit = buffers.get(name);
  if (!hit) {
    hit = (async () => {
      const url = audioUrl(name);
      if (!url || !ctx) return null;
      try {
        return await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
      } catch {
        console.warn(`Cannot play sound "${name}" (${url})`);
        return null;
      }
    })();
    buffers.set(name, hit);
  }
  return hit;
}

/** Browsers only allow sound after the first tap or key press. */
export function unlockAudio(): void {
  if (!ctx) {
    ctx = new AudioContext();
    sfxGain = ctx.createGain();
    sfxGain.connect(ctx.destination);
    applyVolumes();
    (['ui-click', 'dice-roll', 'dice-land', 'token-step', 'token-land', 'buy', 'coin-in', 'coin-out', 'turn-start'] as const).forEach(loadBuffer);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  startMusic();
}

function applyVolumes(): void {
  const s = settings.get();
  if (sfxGain) sfxGain.gain.value = muted ? 0 : s.sfx;
  if (!music) return;
  // Squared, so the lower half of the slider is useful.
  music.volume = muted ? 0 : s.music ** 2;
  if (s.music === 0 || muted) music.pause();
  else startMusic();
}

function startMusic(): void {
  if (!music || !wantedTrack || !ctx || muted || settings.get().music === 0) return;
  // Any empty music slot falls back to the match music.
  const url = audioUrl(wantedTrack) ?? audioUrl('bgm-game');
  if (!url) return;
  if (!music.src.endsWith(url)) music.src = url;
  if (music.paused) void music.play().catch(() => undefined);
}

export function setMusic(track: SoundName | null): void {
  wantedTrack = track;
  if (!track) music?.pause();
  else startMusic();
}

/** `pitch` shifts playback speed: 1 is unchanged, 1.5 is a fifth higher. */
export async function play(name: SoundName, pitch = 1, volume = 1): Promise<void> {
  if (!ctx || !sfxGain || muted || settings.get().sfx === 0) return;
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? -1000) < 45) return;
  lastPlayed.set(name, now);
  const buffer = await loadBuffer(name);
  if (!buffer || performance.now() - now > 400) return;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = pitch;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(gain).connect(sfxGain);
  source.start();
}

if (typeof document !== 'undefined') {
  settings.subscribe(applyVolumes);
  document.addEventListener('visibilitychange', () => {
    muted = document.hidden;
    applyVolumes();
  });
}
