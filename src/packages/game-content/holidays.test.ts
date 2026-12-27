import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { validateLocationPack } from '../game-core/validator';
import { LOCATION_PACK_REGISTRY } from './index';
import { currentHoliday, dayNumber, holidayOfPack, HOLIDAYS, lunarToDay, packsOfHoliday } from './holidays';

const iso = (jd: number) => new Date((jd - 2440588) * 86_400_000).toISOString().slice(0, 10);
const at = (date: string) => currentHoliday(new Date(`${date}T12:00:00+07:00`))?.id ?? null;

// Published dates in Vietnam. 2007 and 2030 differ from the Chinese calendar; 1985 by a whole month.
const TET: Record<number, string> = { 1985: '1985-01-21', 2007: '2007-02-17', 2023: '2023-01-22', 2024: '2024-02-10', 2025: '2025-01-29', 2026: '2026-02-17', 2027: '2027-02-06', 2028: '2028-01-26', 2030: '2030-02-02' };
for (const [year, date] of Object.entries(TET)) assert.equal(iso(lunarToDay(1, 1, Number(year))), date, `Tet ${year}`);
const MID_AUTUMN: Record<number, string> = { 2023: '2023-09-29', 2024: '2024-09-17', 2025: '2025-10-06', 2026: '2026-09-25', 2027: '2027-09-15' };
for (const [year, date] of Object.entries(MID_AUTUMN)) assert.equal(iso(lunarToDay(15, 8, Number(year))), date, `Mid-Autumn ${year}`);
const HUNG: Record<number, string> = { 2023: '2023-04-29', 2024: '2024-04-18', 2025: '2025-04-07', 2026: '2026-04-26', 2027: '2027-04-16' };
for (const [year, date] of Object.entries(HUNG)) assert.equal(iso(lunarToDay(10, 3, Number(year))), date, `Hung Kings ${year}`);
assert.equal(iso(dayNumber(29, 2, 2028)), '2028-02-29');
console.log('  ok  lunar holidays match the published Vietnamese dates');

const spans: [string, string, string][] = [['christmas', '2026-12-23', '2026-12-27'], ['new_year', '2026-12-31', '2027-01-04'], ['tet', '2027-02-05', '2027-02-09'], ['mid_autumn', '2027-09-13', '2027-09-17'], ['national_day', '2027-08-31', '2027-09-04'], ['reunification', '2027-04-29', '2027-05-03'], ['halloween', '2027-10-28', '2027-11-01']];
for (const [id, first, last] of spans) {
  const day = (d: string, n: number) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10);
  assert.equal(at(first), id); assert.equal(at(last), id);
  assert.notEqual(at(day(first, -1)), id); assert.notEqual(at(day(last, 1)), id);
}
assert.equal(at('2026-12-29'), null);
assert.equal(currentHoliday(new Date('2026-12-22T17:30:00Z'))?.id, 'christmas', 'goes by the date in Vietnam');
assert.equal(at('2023-04-28'), 'hung_kings'); assert.equal(at('2023-04-30'), 'reunification');
console.log('  ok  every event opens for five days, and the nearest one wins an overlap');

assert.deepEqual(HOLIDAYS.map((h) => packsOfHoliday(h).map((id) => LOCATION_PACK_REGISTRY[id].tiles.length)), HOLIDAYS.map(() => [24, 40]), 'each event has a 24-space and a 40-space map');
for (const [holiday, packId] of HOLIDAYS.flatMap((h) => packsOfHoliday(h).map((id) => [h.id, id] as const))) {
  const pack = LOCATION_PACK_REGISTRY[packId];
  assert.equal(holidayOfPack(packId), holiday);
  const spaces = pack.tiles.filter((x) => x.type === 'PROPERTY');
  assert.equal(new Set(spaces.map((x) => x.name.vi)).size, spaces.length, `${packId}: a place appears twice`);
  for (const x of spaces) assert.ok(existsSync(`public/assets/images/tiles/${x.visualKey}.svg`), `${packId}: no picture ${x.visualKey}`);
  const res = validateLocationPack(pack);
  assert.ok(res.valid, `${packId}: ${JSON.stringify(res.issues)}`);
  for (const text of [pack.title, ...pack.groups.filter((g) => pack.tiles.some((x) => x.type === 'PROPERTY' && x.groupId === g.id)).map((g) => g.name), ...pack.tiles.filter((x) => x.type === 'PROPERTY').map((x) => x.name)]) {
    for (const lang of ['vi', 'en', 'zh', 'ja', 'ko', 'es'] as const) assert.ok(text[lang]?.trim(), `${packId}: ${text.vi} has no ${lang}`);
  }
}
console.log('  ok  event maps are valid and translated');
console.log('holidays: all passed');
