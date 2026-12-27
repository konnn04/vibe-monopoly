import { detectLocale } from '../i18n';
import { LocaleCode } from '../packages/game-core/types';
import { isPlace, PlaceId } from './places';
import { createStore } from './store';

export type Speed = 'slow' | 'normal' | 'fast';
export const SPEED_RATE: Record<Speed, number> = { slow: 0.7, normal: 1, fast: 1.8 };

export interface Settings {
  language: LocaleCode;
  /** 0 to 1 */
  music: number;
  sfx: number;
  speed: Speed;
  followCam: boolean;
  autoEnd: boolean;
  lowGraphics: boolean;
  reduceMotion: boolean;
  /** Decoration and effects while a holiday event is on, or on an event map. */
  holidays: boolean;
  /** What lies around the board. */
  place: PlaceId;
  /** Wind, rain and storms around the board. */
  weather: boolean;
  /** Short advice during a match. */
  hints: boolean;
  /** Fill the screen when a phone is turned sideways. */
  fullscreen: boolean;
}

const KEY = 'typhu:settings:v2';

/** Whether this player has chosen any settings here before. */
export function settingsSaved(): boolean {
  try { return localStorage.getItem(KEY) !== null; } catch { return false; }
}

function load(): Settings {
  const defaults: Settings = {
    language: 'vi',
    music: 0.35,
    sfx: 0.8,
    speed: 'normal',
    followCam: true,
    autoEnd: true,
    lowGraphics: false,
    reduceMotion: false,
    holidays: true,
    place: 'halong',
    weather: true,
    hints: true,
    fullscreen: true,
  };
  if (typeof window === 'undefined') return defaults;
  defaults.language = detectLocale();
  defaults.reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  try {
    const saved = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    if (!isPlace(saved.place)) saved.place = defaults.place;
    return saved;
  } catch {
    return defaults;
  }
}

let before: Pick<Settings, 'music' | 'sfx'> | null = null;
/** Silences everything, and brings back the volumes from before. */
export function toggleSound(): void {
  const { music, sfx } = settings.get();
  if (music || sfx) {
    before = { music, sfx };
    settings.set({ music: 0, sfx: 0 });
  } else settings.set(before ?? { music: 0.35, sfx: 0.8 });
}

export const settings = createStore<Settings>(load(), (value) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // Private mode: settings last for this visit only.
  }
});
