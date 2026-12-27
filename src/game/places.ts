import type { LocationPack } from '../packages/game-core/types';

/** What lies around the board. Each player picks their own; it never changes the match. */
export const PLACES = ['halong', 'phuquoc', 'kebang', 'bangioc', 'city', 'countryside', 'hills', 'highland'] as const;
export type PlaceId = (typeof PLACES)[number];

/** vi | en | zh | ja | ko | es */
const NAMES: Record<PlaceId, string> = {
  halong: 'Vịnh Hạ Long|Ha Long Bay|下龙湾|ハロン湾|하롱베이|Bahía de Ha Long',
  phuquoc: 'Biển Phú Quốc|Phu Quoc Beach|富国岛海滩|フーコックの海|푸꾸옥 바다|Playa de Phu Quoc',
  kebang: 'Phong Nha – Kẻ Bàng|Phong Nha – Ke Bang|峰牙-己榜|フォンニャ＝ケバン|퐁냐께방|Phong Nha-Ke Bang',
  bangioc: 'Thác Bản Giốc|Ban Gioc Falls|板约瀑布|バンゾック滝|반족 폭포|Cataratas Ban Gioc',
  city: 'Thành phố|City|城市|都会|도시|Ciudad',
  countryside: 'Đồng lúa quê|Rice Fields|稻田乡村|田んぼの村|논 마을|Arrozales',
  hills: 'Núi đồi|Hills and Terraces|山丘梯田|山と棚田|산과 계단식 논|Colinas y terrazas',
  highland: 'Cao nguyên|Central Highlands|高原|高原|고원|Altiplano',
};
export const placeName = (id: PlaceId): LocationPack['title'] => {
  const [vi, en, zh, ja, ko, es] = NAMES[id].split('|');
  return { vi, en, zh, ja, ko, es };
};
export const isPlace = (x: unknown): x is PlaceId => PLACES.includes(x as PlaceId);
