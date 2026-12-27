import { currentEvent, Holiday, HolidayId, holidayOfPack } from '../packages/game-content/holidays';
import { LOCATION_PACK_REGISTRY } from '../packages/game-content';
import type { LocationPack } from '../packages/game-core/types';
import type { SoundName } from './assetSlots';
import { settings } from './settings';
import { createStore, useStore } from './store';

/** Today's date. In development, `?date=2027-02-06` in the address pretends it is another day. */
function today(): Date {
  const fake = import.meta.env?.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('date') : null;
  const date = fake ? new Date(`${fake}T12:00:00+07:00`) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

const read = (): { holiday: Holiday | null; last: Date | null } => {
  const open = currentEvent(today());
  return { holiday: open?.holiday ?? null, last: open?.last ?? null };
};

/** The holiday event that is on right now. Checked every minute, so it opens and closes by itself at midnight. */
export const event = createStore(read());
if (typeof window !== 'undefined') {
  setInterval(() => {
    const next = read();
    if (next.holiday?.id !== event.get().holiday?.id) event.set(next);
  }, 60_000);
}

/** Event maps can be chosen only while their event is on. */
export const packOpen = (id: string): boolean => holidayOfPack(id) === null || event.get().holiday?.id === holidayOfPack(id);

/** Maps to choose from, the event's own first. */
export const openPacks = (): LocationPack[] => {
  const packs = Object.values(LOCATION_PACK_REGISTRY).filter((p) => packOpen(p.id));
  return packs.sort((a, b) => Number(holidayOfPack(b.id) !== null) - Number(holidayOfPack(a.id) !== null));
};

/** The holiday to show on a map: an event map keeps its own, other maps get today's. None if the player turned them off. */
export function useHoliday(packId: string): HolidayId | null {
  const { holiday } = useStore(event);
  const { holidays } = useStore(settings);
  return holidays ? holidayOfPack(packId) ?? holiday?.id ?? null : null;
}

const MUSIC: Partial<Record<HolidayId, SoundName>> = { christmas: 'bgm-christmas', new_year: 'bgm-lunar', tet: 'bgm-lunar', mid_autumn: 'bgm-lantern', halloween: 'bgm-halloween' };
export const holidayMusic = (id: HolidayId | null): SoundName | undefined => (id ? MUSIC[id] : undefined);
