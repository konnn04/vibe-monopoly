import { BotDifficulty, LanguageCode } from '../game-core/types';

export interface PersistedClientPreferences {
  playerName: string;
  preferredTokenId: string;
  language: LanguageCode;
  muted: boolean;
  reducedEffects: boolean;
  lastLocationPackId: string;
  lastRulesetId: string;
  lastBoardSkinId: string;
  lastPlayerCount: number;
  lastBotDifficulty: BotDifficulty;
}

const PREFS_STORAGE_KEY = 'typhu25d:preferences:v1';
const DB_NAME = 'TyPhu25DClientDB';
const DB_VERSION = 1;
const AVATAR_STORE = 'custom_avatars';

const DEFAULT_PREFERENCES: PersistedClientPreferences = {
  playerName: 'Đại Gia Sài Gòn',
  preferredTokenId: 'token-01',
  language: 'vi',
  muted: false,
  reducedEffects: false,
  lastLocationPackId: 'vn_provinces',
  lastRulesetId: 'festival',
  lastBoardSkinId: 'diamond_isometric',
  lastPlayerCount: 4,
  lastBotDifficulty: 'NORMAL',
};

export function loadClientPreferences(): PersistedClientPreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<PersistedClientPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function saveClientPreferences(partial: Partial<PersistedClientPreferences>): PersistedClientPreferences {
  const merged = {
    ...loadClientPreferences(),
    ...partial,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // Ignore quota errors
    }
  }
  return merged;
}

function openAvatarDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(AVATAR_STORE)) {
        db.createObjectStore(AVATAR_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function saveCustomAvatarDataUrl(
  id: string = 'user_custom_avatar',
  dataUrl: string
): Promise<void> {
  try {
    const db = await openAvatarDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AVATAR_STORE, 'readwrite');
      tx.objectStore(AVATAR_STORE).put({ id, dataUrl, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback silent if IndexedDB unavailable
  }
}

export async function loadCustomAvatarDataUrl(
  id: string = 'user_custom_avatar'
): Promise<string | null> {
  try {
    const db = await openAvatarDatabase();
    const record = await new Promise<{ id: string; dataUrl: string } | undefined>((resolve, reject) => {
      const tx = db.transaction(AVATAR_STORE, 'readonly');
      const req = tx.objectStore(AVATAR_STORE).get(id);
      req.onsuccess = () => resolve(req.result as { id: string; dataUrl: string } | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record?.dataUrl ?? null;
  } catch {
    return null;
  }
}
