import { SoundName } from './assetSlots';

interface Manifest {
  audio: Partial<Record<SoundName, string>>;
  images: Record<string, string>;
}

let manifest: Manifest = { audio: {}, images: {} };

/** Reads public/assets/manifest.json, which `npm run dev` and `npm run assets` keep up to date. */
export async function loadManifest(): Promise<void> {
  try {
    manifest = await (await fetch('/assets/manifest.json', { cache: 'no-cache' })).json();
  } catch {
    console.warn('Asset manifest missing. Run: npm run assets');
  }
}

export const imageUrl = (slot: string): string | undefined => manifest.images[slot];
export const audioUrl = (slot: SoundName): string | undefined => manifest.audio[slot];

const images = new Map<string, Promise<HTMLImageElement | null>>();

/** Resolves to null when the slot is empty or the file is broken, so a bad file never stops the game. */
export function loadImage(url: string | undefined): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  let hit = images.get(url);
  if (!hit) {
    hit = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    images.set(url, hit);
  }
  return hit;
}

export const allImageUrls = (): string[] => [...new Set(Object.values(manifest.images))];
export function allAudioUrls(): { effects: string[]; music: string[] } {
  const all = Object.entries(manifest.audio) as [SoundName, string][];
  return { effects: all.filter(([n]) => !n.startsWith('bgm-')).map(([, u]) => u), music: all.filter(([n]) => n.startsWith('bgm-')).map(([, u]) => u) };
}
