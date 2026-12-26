/**
 * A character's look, packed into a short code. The code travels as the player's `tokenId`,
 * so saved settings, the server and online rooms carry outfits without knowing about them.
 */
export const SLOTS = ['skin', 'hair', 'hairC', 'top', 'topC', 'topC2', 'bottom', 'bottomC', 'shoes', 'shoesC', 'hat', 'hatC', 'face', 'faceC', 'neck', 'neckC', 'ring', 'ringC'] as const;
export type Slot = (typeof SLOTS)[number];
export type Look = Record<Slot, number>;

/** 36 dyes, one per base-36 digit. */
export const DYES = [
  '#ffffff', '#e9e4da', '#b9bcc4', '#7b8290', '#454b59', '#23262f',
  '#f7c9c4', '#f2867f', '#e23f3a', '#a8242c', '#6b1f2a', '#ff7f50',
  '#ffb26b', '#f28a1e', '#b8571b', '#7a4526', '#c9a06b', '#efd9ae',
  '#fff07a', '#f7c32e', '#c79a1b', '#cfe57a', '#7fc241', '#2f9e4f',
  '#1d6b45', '#7a8a3f', '#9be3d0', '#25b3a5', '#127a86', '#a9d8f5',
  '#3f97ea', '#2456c4', '#1c2f6b', '#c7a8f0', '#8a4fd0', '#e85aa8',
] as const;

export const SKINS = ['#ffe3d0', '#fcd3b6', '#f5c19c', '#eab088', '#d99a6c', '#c58353', '#b27047', '#96603c', '#7d4c2f', '#643b26', '#4d2e20', '#f3c9b9'] as const;

/** How many items each wardrobe slot has. Names live in i18n/outfit.ts in the same order. */
export const COUNTS = { hair: 16, top: 20, bottom: 20, shoes: 14, hat: 20, face: 12, neck: 12, ring: 8 } as const;
export type ItemSlot = keyof typeof COUNTS;

const limit = (slot: Slot): number => (slot === 'skin' ? SKINS.length : slot in COUNTS ? COUNTS[slot as ItemSlot] : DYES.length);

export const encodeLook = (look: Look): string => `look-${SLOTS.map((s) => look[s].toString(36)).join('')}`;

const cache = new Map<string, Look>();
/** Accepts any string: unknown ids (such as the catalogue's token-07) get a fixed look of their own. */
export function decodeLook(id: string): Look {
  let look = cache.get(id);
  if (look) return look;
  if (/^look-[0-9a-z]+$/.test(id) && id.length === 5 + SLOTS.length) {
    look = Object.fromEntries(SLOTS.map((s, i) => [s, Math.min(parseInt(id[5 + i], 36), limit(s) - 1)])) as Look;
  } else {
    let h = 2166136261;
    for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    look = randomLook(() => {
      h = (h + 0x6d2b79f5) | 0;
      let x = Math.imul(h ^ (h >>> 15), 1 | h);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    });
  }
  if (cache.size > 300) cache.clear();
  cache.set(id, look);
  return look;
}

const NATURAL_HAIR = [5, 5, 15, 15, 14, 16, 10, 3];
/** Ready-made colour stories: top, accent, bottom, shoes, extras. Random mixes of 36 dyes rarely look good. */
const STORIES = [
  [8, 0, 32, 0, 19], [30, 0, 4, 0, 8], [19, 5, 31, 1, 8], [27, 17, 15, 1, 13], [35, 0, 5, 0, 19], [22, 17, 15, 5, 13], [34, 18, 5, 0, 26],
  [0, 8, 32, 8, 8], [13, 17, 24, 15, 19], [29, 0, 32, 1, 11], [5, 19, 4, 5, 19], [7, 1, 17, 14, 30], [23, 0, 16, 0, 18], [17, 9, 9, 15, 20],
] as const;

export function randomLook(random: () => number = Math.random): Look {
  const n = (max: number) => Math.min(max - 1, Math.floor(random() * max));
  const pick = <T,>(list: readonly T[]): T => list[n(list.length)];
  const [top, accent, bottom, shoes, extra] = pick(STORIES);
  return {
    skin: n(SKINS.length - 1), hair: n(COUNTS.hair), hairC: random() < 0.85 ? pick(NATURAL_HAIR) : n(DYES.length),
    top: n(COUNTS.top), topC: top, topC2: accent, bottom: n(COUNTS.bottom), bottomC: bottom, shoes: n(COUNTS.shoes), shoesC: shoes,
    hat: random() < 0.55 ? 0 : n(COUNTS.hat), hatC: extra,
    face: random() < 0.6 ? 0 : n(COUNTS.face), faceC: 5,
    neck: random() < 0.6 ? 0 : n(COUNTS.neck), neckC: extra,
    ring: n(COUNTS.ring), ringC: 19,
  };
}

export const FIRST_LOOK: Look = {
  skin: 2, hair: 1, hairC: 5, top: 10, topC: 8, topC2: 0, bottom: 0, bottomC: 31, shoes: 0, shoesC: 0, hat: 8, hatC: 19, face: 0, faceC: 5, neck: 1, neckC: 19, ring: 2, ringC: 30,
};
