import { COUNTS, ItemSlot } from './look';
import art from './wardrobe.json';

export const SHEET_COLUMNS = 5;
export const SLOTS = Object.keys(COUNTS) as ItemSlot[];
export const sheetUrl = (slot: ItemSlot): string => `/wardrobe/${slot}.webp?v=${art.version}`;

/** Where an item sits on its sheet of ready-made pictures. */
export function itemPicture(slot: ItemSlot, item: number): { backgroundImage: string; backgroundSize: string; backgroundPosition: string } {
  const rows = Math.ceil(COUNTS[slot] / SHEET_COLUMNS);
  const x = item % SHEET_COLUMNS, y = Math.floor(item / SHEET_COLUMNS);
  return {
    backgroundImage: `url("${sheetUrl(slot)}")`,
    backgroundSize: `${SHEET_COLUMNS * 100}% ${rows * 100}%`,
    backgroundPosition: `${(x / (SHEET_COLUMNS - 1)) * 100}% ${rows > 1 ? (y / (rows - 1)) * 100 : 0}%`,
  };
}

export const itemPictureSheets = (): string[] => SLOTS.map(sheetUrl);
