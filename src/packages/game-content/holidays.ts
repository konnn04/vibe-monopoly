import type { LocationPack, PropertyGroupDefinition, TileDefinition } from '../game-core/types';

/**
 * Holiday events. Each one opens by itself for five days, going by the date in Vietnam, and brings its own two maps, of 24 and 40 spaces.
 * To add one: add an id, an entry in HOLIDAYS and its place names in NAMES and MORE.
 */
export type HolidayId = 'christmas' | 'new_year' | 'tet' | 'hung_kings' | 'reunification' | 'national_day' | 'mid_autumn' | 'halloween';

export interface Holiday {
  readonly id: HolidayId;
  /** Id of the 24-space map; the 40-space one adds `_40`. */
  readonly packId: string;
  /** Day of the holiday itself: solar [day, month], or lunar [day, month] in the Vietnamese calendar. */
  readonly solar?: readonly [number, number];
  readonly lunar?: readonly [number, number];
  /** How many days before the holiday the event opens. It always lasts five days. */
  readonly lead: number;
  /** Fireworks and lanterns look best in the dark; players can still pick another scene. */
  readonly night?: boolean;
}

export const EVENT_DAYS = 5;
export const HOLIDAYS: readonly Holiday[] = [
  { id: 'christmas', packId: 'event_christmas', solar: [25, 12], lead: 2 },
  { id: 'new_year', packId: 'event_new_year', solar: [1, 1], lead: 1, night: true },
  { id: 'tet', packId: 'event_tet', lunar: [1, 1], lead: 1 },
  { id: 'hung_kings', packId: 'event_hung_kings', lunar: [10, 3], lead: 2 },
  { id: 'reunification', packId: 'event_reunification', solar: [30, 4], lead: 1 },
  { id: 'national_day', packId: 'event_national_day', solar: [2, 9], lead: 2 },
  { id: 'mid_autumn', packId: 'event_mid_autumn', lunar: [15, 8], lead: 2, night: true },
  { id: 'halloween', packId: 'event_halloween', solar: [31, 10], lead: 3, night: true },
];

// ---- Vietnamese lunar calendar (Hồ Ngọc Đức's method, for UTC+7) -------------------------------
// The Chinese calendar built into browsers is computed for UTC+8 and is off by a day or a month in some years.

const TZ = 7;
const floor = Math.floor;
const rad = Math.PI / 180;

/** Day number of a solar date; consecutive days differ by one. */
export function dayNumber(day: number, month: number, year: number): number {
  return floor(Date.UTC(year, month - 1, day) / 86_400_000) + 2440588;
}

function newMoon(k: number): number {
  const T = k / 1236.85, T2 = T * T, T3 = T2 * T;
  let jd = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  jd += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * rad);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mp = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  const s = (deg: number) => Math.sin(deg * rad);
  const c = (0.1734 - 0.000393 * T) * s(M) + 0.0021 * s(2 * M) - 0.4068 * s(Mp) + 0.0161 * s(2 * Mp) - 0.0004 * s(3 * Mp)
    + 0.0104 * s(2 * F) - 0.0051 * s(M + Mp) - 0.0074 * s(M - Mp) + 0.0004 * s(2 * F + M) - 0.0004 * s(2 * F - M)
    - 0.0006 * s(2 * F + Mp) + 0.001 * s(2 * F - Mp) + 0.0005 * s(2 * Mp + M);
  const delta = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return floor(jd + c - delta + 0.5 + TZ / 24);
}

/** Which twelfth of its yearly path the sun is in at local midnight: 0 from the March equinox, 9 from the winter solstice. */
function sunSector(jdn: number): number {
  const T = (jdn - 2451545.5 - TZ / 24) / 36525, T2 = T * T;
  const M = (357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2) * rad;
  const L = 280.46645 + 36000.76983 * T + 0.0003032 * T2
    + (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(M) + (0.019993 - 0.000101 * T) * Math.sin(2 * M) + 0.00029 * Math.sin(3 * M);
  return floor((((L % 360) + 360) % 360) / 30);
}

/** Start of the lunar month that holds the winter solstice. */
function month11(year: number): number {
  const k = floor((dayNumber(31, 12, year) - 2415021) / 29.530588853);
  const nm = newMoon(k);
  return sunSector(nm) >= 9 ? newMoon(k - 1) : nm;
}

/** Day number of a lunar date (never the leap month) in the lunar year that begins in the solar year `year`. */
export function lunarToDay(day: number, month: number, year: number): number {
  const from = month > 10 ? year : year - 1;
  const a = month11(from), b = month11(from + 1);
  const k = floor(0.5 + (a - 2415021.076998695) / 29.530588853);
  let offset = (month + 1) % 12;
  if (b - a > 365) {
    // A year of thirteen months: the first month in which the sun changes no sector is the leap month.
    let leap = 1;
    while (leap < 14 && sunSector(newMoon(k + leap)) !== sunSector(newMoon(k + leap + 1))) leap += 1;
    if (offset >= leap) offset += 1;
  }
  return newMoon(k + offset) + day - 1;
}

const holidayDay = (h: Holiday, year: number): number => (h.lunar ? lunarToDay(h.lunar[0], h.lunar[1], year) : dayNumber(h.solar![0], h.solar![1], year));

export interface OpenEvent {
  readonly holiday: Holiday;
  /** Last day of the event, as midnight UTC of that date. */
  readonly last: Date;
}

/** The event open at this moment, or null. When two overlap, the holiday nearest to today wins. */
export function currentEvent(now: Date = new Date()): OpenEvent | null {
  const local = new Date(now.getTime() + TZ * 3_600_000);
  const today = dayNumber(local.getUTCDate(), local.getUTCMonth() + 1, local.getUTCFullYear());
  let best: (OpenEvent & { gap: number }) | null = null;
  for (const holiday of HOLIDAYS) {
    for (const year of [local.getUTCFullYear(), local.getUTCFullYear() + 1]) {
      const day = holidayDay(holiday, year);
      const since = today - (day - holiday.lead);
      const gap = Math.abs(today - day);
      if (since >= 0 && since < EVENT_DAYS && (!best || gap < best.gap)) best = { holiday, gap, last: new Date((today - since + EVENT_DAYS - 1 - 2440588) * 86_400_000) };
    }
  }
  return best;
}

export const currentHoliday = (now?: Date): Holiday | null => currentEvent(now)?.holiday ?? null;

// ---- Maps ---------------------------------------------------------------------------------------

type Words = LocationPack['title'];
/** vi | en | zh | ja | ko | es */
const words = (row: string): Words => {
  const [vi, en, zh, ja, ko, es] = row.split('|');
  return { vi, en, zh, ja, ko, es };
};

const TITLES: Record<HolidayId, string> = {
  christmas: 'Giáng Sinh|Christmas|圣诞节|クリスマス|크리스마스|Navidad',
  new_year: 'Năm Mới|New Year|新年|新年|새해|Año Nuevo',
  tet: 'Tết Nguyên Đán|Lunar New Year (Tet)|越南春节|テト（旧正月）|뗏(베트남 설날)|Año Nuevo Lunar (Tet)',
  hung_kings: 'Giỗ Tổ Hùng Vương|Hung Kings’ Festival|雄王节|フン王の命日|훙왕 기념일|Festival de los Reyes Hung',
  reunification: 'Thống Nhất 30/4 và 1/5|Reunification and Labour Day|统一日与劳动节|統一記念日とメーデー|통일절과 노동절|Reunificación y Día del Trabajo',
  national_day: 'Quốc Khánh 2/9|National Day|越南国庆节|建国記念日|국경일|Día Nacional',
  halloween: 'Halloween|Halloween|万圣节|ハロウィン|핼러윈|Halloween',
  mid_autumn: 'Tết Trung Thu|Mid-Autumn Festival|中秋节|中秋節|추석(쭝투)|Fiesta del Medio Otoño',
};

/** Names of the colour groups: vi | en | zh | ja | ko | es */
const GROUP = {
  brown: 'Nhóm Nâu|Brown group|棕色组|茶グループ|갈색 그룹|Grupo marrón',
  green: 'Nhóm Lá|Green group|绿色组|緑グループ|초록 그룹|Grupo verde',
  sky: 'Nhóm Trời|Sky-blue group|天蓝组|水色グループ|하늘색 그룹|Grupo celeste',
  pink: 'Nhóm Hồng|Pink group|粉色组|ピンクグループ|분홍 그룹|Grupo rosa',
  orange: 'Nhóm Cam|Orange group|橙色组|オレンジグループ|주황 그룹|Grupo naranja',
  yellow: 'Nhóm Vàng|Yellow group|黄色组|黄グループ|노랑 그룹|Grupo amarillo',
  red: 'Nhóm Đỏ|Red group|红色组|赤グループ|빨강 그룹|Grupo rojo',
  blue: 'Nhóm Xanh Dương|Blue group|蓝色组|青グループ|파랑 그룹|Grupo azul',
} as const;

interface Board {
  /** Added to the map's id. */
  readonly suffix: string;
  /** Colour groups in board order. A colour replaces the one of the base map where neighbours would look alike. */
  readonly groups: readonly { readonly name: string; readonly color?: string }[];
  /** Which place goes on each space that can be bought, in board order: 0-14 from NAMES, 15-21 from MORE. */
  readonly places: readonly number[];
}
const SMALL: Board = {
  suffix: '',
  groups: [GROUP.green, GROUP.sky, GROUP.pink, GROUP.orange, GROUP.yellow, GROUP.red].map((name) => ({ name })),
  places: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
};
const BIG: Board = {
  suffix: '_40',
  groups: [
    { name: GROUP.brown }, { name: GROUP.sky, color: '#38bdf8' }, { name: GROUP.pink, color: '#ec4899' }, { name: GROUP.orange, color: '#f97316' },
    { name: GROUP.red }, { name: GROUP.yellow, color: '#eab308' }, { name: GROUP.green }, { name: GROUP.blue },
  ],
  places: [0, 1, 2, 15, 3, 4, 16, 5, 6, 17, 7, 8, 18, 9, 10, 19, 11, 20, 12, 21, 13, 14],
};

/** Fifteen places on both boards, cheapest first, one per line: picture | vi | en | zh | ja | ko | es */
const NAMES: Record<HolidayId, string> = {
  christmas: `
ev_gift|Chợ Giáng Sinh|Christmas Market|圣诞市集|クリスマス市|크리스마스 마켓|Mercado navideño
prop_pine|Đồi Thông Tuyết|Snowy Pines|雪松坡|雪の松林|눈 덮인 솔숲|Pinar nevado
ev_house|Nhà Bánh Gừng|Gingerbread House|姜饼屋|お菓子の家|생강빵 집|Casa de jengibre
ev_snowman|Sân Trượt Băng|Ice Rink|溜冰场|スケートリンク|아이스링크|Pista de hielo
ev_gift|Xưởng Đồ Chơi|Toy Workshop|玩具工坊|おもちゃ工房|장난감 공방|Taller de juguetes
ev_house|Trại Tuần Lộc|Reindeer Farm|驯鹿农场|トナカイ牧場|순록 농장|Granja de renos
ev_tree|Phố Đèn|Street of Lights|灯光街|光の通り|불빛 거리|Calle de luces
ev_snowman|Làng Người Tuyết|Snowman Village|雪人村|雪だるま村|눈사람 마을|Aldea de nieve
ev_house|Rovaniemi|Rovaniemi|罗瓦涅米|ロヴァニエミ|로바니에미|Rovaniemi
ev_church|Nhà Thờ Phát Diệm|Phat Diem Cathedral|发艳教堂|ファットジエム大聖堂|팟지엠 성당|Catedral de Phat Diem
ev_church|Nhà Thờ Đức Bà|Saigon Notre-Dame|西贡圣母大教堂|サイゴン大教会|사이공 노트르담|Notre Dame de Saigón
ev_church|Nhà Thờ Lớn|Hanoi Cathedral|河内大教堂|ハノイ大教会|하노이 대성당|Catedral de Hanói
prop_highland|Fansipan Tuyết|Snowy Fansipan|番西邦雪峰|雪のファンシーパン|눈 덮인 판시판|Fansipan nevado
ev_tree|Cây Thông Khổng Lồ|Giant Tree|巨型圣诞树|巨大ツリー|초대형 트리|Árbol gigante
ev_house|Nhà Ông Già Noel|Santa’s House|圣诞老人之家|サンタの家|산타의 집|Casa de Papá Noel`,
  new_year: `
prop_pagoda|Hồ Gươm|Hoan Kiem Lake|还剑湖|ホアンキエム湖|호안끼엠 호수|Lago Hoan Kiem
ev_firework|Phố Nguyễn Huệ|Nguyen Hue Street|阮惠街|グエンフエ通り|응우옌후에 거리|Calle Nguyen Hue
prop_bridge|Cầu Rồng|Dragon Bridge|龙桥|ドラゴン橋|용다리|Puente del Dragón
prop_port|Bến Bạch Đằng|Bach Dang Wharf|白藤码头|バクダン埠頭|박당 부두|Muelle Bach Dang
prop_pagoda|Bangkok|Bangkok|曼谷|バンコク|방콕|Bangkok
prop_metropolis|Singapore|Singapore|新加坡|シンガポール|싱가포르|Singapur
prop_port|Hồng Kông|Hong Kong|香港|香港|홍콩|Hong Kong
ev_firework|Seoul|Seoul|首尔|ソウル|서울|Seúl
prop_metropolis|Tokyo|Tokyo|东京|東京|도쿄|Tokio
prop_bridge|Sydney|Sydney|悉尼|シドニー|시드니|Sídney
prop_metropolis|Dubai|Dubai|迪拜|ドバイ|두바이|Dubái
ev_firework|Paris|Paris|巴黎|パリ|파리|París
ev_clock|London|London|伦敦|ロンドン|런던|Londres
prop_beach|Rio de Janeiro|Rio de Janeiro|里约热内卢|リオデジャネイロ|리우데자네이루|Río de Janeiro
ev_clock|New York|New York|纽约|ニューヨーク|뉴욕|Nueva York`,
  tet: `
ev_blossom|Chợ Hoa Hàng Lược|Hang Luoc Flower Market|杭略花市|ハンルオック花市|항르억 꽃시장|Flores de Hang Luoc
ev_blossom|Vườn Đào Nhật Tân|Nhat Tan Peach Garden|日新桃园|ニャッタン桃園|녓떤 복사꽃밭|Jardín de Nhat Tan
ev_banhchung|Làng Bánh Chưng|Banh Chung Village|方粽村|バインチュン村|바인쯩 마을|Aldea del banh chung
ev_envelope|Chợ Tết|Tet Market|年货市场|テト市|뗏 시장|Mercado del Tet
ev_envelope|Phố Ông Đồ|Calligraphy Street|书法街|書道通り|서예 거리|Calle de caligrafía
prop_lantern|Hội Lim|Lim Festival|林会|リム祭り|림 축제|Fiesta de Lim
prop_pagoda|Chùa Hương|Perfume Pagoda|香寺|香寺|흐엉 사원|Pagoda del Perfume
prop_highland|Yên Tử|Yen Tu|安子山|イエントゥ山|옌뜨산|Yen Tu
prop_pagoda|Bái Đính|Bai Dinh|拜顶寺|バイディン寺|바이딘 사원|Bai Dinh
prop_citadel|Văn Miếu|Temple of Literature|文庙|文廟|문묘|Templo de la Literatura
ev_blossom|Làng Hoa Sa Đéc|Sa Dec Flower Village|沙沥花村|サデック花村|사덱 꽃마을|Aldea floral Sa Dec
ev_blossom|Vườn Mai Vàng|Apricot Blossom Garden|黄梅园|黄梅の庭|황매화 정원|Jardín de mai
prop_floating_market|Chợ Nổi Ngày Tết|Tet Floating Market|春节水上市场|テトの水上市場|뗏 수상시장|Mercado flotante
ev_blossom|Đường Hoa Nguyễn Huệ|Nguyen Hue Flower Street|阮惠花街|グエンフエ花通り|응우옌후에 꽃길|Calle floral Nguyen Hue
ev_firework|Đêm Giao Thừa|New Year’s Eve|除夕夜|大晦日の夜|섣달그믐 밤|Nochevieja`,
  hung_kings: `
ev_banhchung|Làng Bánh Chưng|Banh Chung Village|方粽村|バインチュン村|바인쯩 마을|Aldea del banh chung
ev_mooncake|Làng Bánh Giầy|Banh Giay Village|糯米饼村|バインザイ村|바인저이 마을|Aldea del banh giay
prop_citadel|Làng Gióng|Giong Village|扶董村|ゾン村|종 마을|Aldea de Giong
prop_coast|Đầm Dạ Trạch|Da Trach Lagoon|夜泽潭|ザチャック沼|자짝 늪|Laguna Da Trach
prop_island_resort|Đảo Dưa Hấu|Watermelon Island|西瓜岛|スイカの島|수박섬|Isla de la Sandía
prop_highland|Núi Tản Viên|Tan Vien Mountain|伞圆山|タンビエン山|떤비엔산|Monte Tan Vien
prop_bay|Thủy Cung|Water Palace|水晶宫|水の宮殿|수궁|Palacio del Agua
prop_highland|Đồi Chè Long Cốc|Long Coc Tea Hills|龙谷茶山|ロンコック茶畑|롱꼭 차밭|Colinas de té Long Coc
prop_lantern|Hát Xoan|Xoan Singing|春曲|ソアン唱歌|쏘안 노래|Canto Xoan
ev_drum|Trống Đồng|Bronze Drum|铜鼓|銅鼓|청동북|Tambor de bronce
prop_citadel|Thành Cổ Loa|Co Loa Citadel|古螺城|コーロア城|꼬로아 성|Ciudadela Co Loa
prop_port|Ngã Ba Hạc|Bach Hac Junction|白鹤三江口|バックハック合流点|박학 합수머리|Confluencia Bach Hac
prop_pine|Tam Đảo|Tam Dao|三岛|タムダオ|땀다오|Tam Dao
prop_pagoda|Phong Châu|Phong Chau|峰州|フォンチャウ|퐁쩌우|Phong Chau
ev_drum|Văn Lang|Van Lang|文郎国|ヴァンラン国|반랑국|Van Lang`,
  reunification: `
prop_market|Nam Định|Nam Dinh|南定|ナムディン|남딘|Nam Dinh
prop_citadel|Thanh Hóa|Thanh Hoa|清化|タインホア|타인호아|Thanh Hoa
tile_train|Vinh|Vinh|荣市|ヴィン|빈|Vinh
prop_beach|Đồng Hới|Dong Hoi|洞海|ドンホイ|동허이|Dong Hoi
prop_bridge|Cầu Hiền Lương|Hien Luong Bridge|贤良桥|ヒエンルオン橋|히엔르엉 다리|Puente Hien Luong
prop_citadel|Huế|Hue|顺化|フエ|후에|Hue
prop_bridge|Đà Nẵng|Da Nang|岘港|ダナン|다낭|Da Nang
prop_coast|Quảng Ngãi|Quang Ngai|广义|クアンガイ|꽝응아이|Quang Ngai
prop_coast|Diêu Trì|Dieu Tri|妙池|ジエウチ|지에우찌|Dieu Tri
prop_resort|Nha Trang|Nha Trang|芽庄|ニャチャン|냐짱|Nha Trang
prop_tower|Tháp Chàm|Thap Cham|占塔|タップチャム|탑짬|Thap Cham
prop_beach|Phan Thiết|Phan Thiet|潘切|ファンティエット|판티엣|Phan Thiet
prop_port|Biên Hòa|Bien Hoa|边和|ビエンホア|비엔호아|Bien Hoa
ev_flag|Hà Nội|Hanoi|河内|ハノイ|하노이|Hanói
prop_metropolis|TP. Hồ Chí Minh|Ho Chi Minh City|胡志明市|ホーチミン市|호찌민시|Ciudad Ho Chi Minh`,
  national_day: `
prop_highland|Mù Cang Chải|Mu Cang Chai|木江界|ムーカンチャイ|무깡짜이|Mu Cang Chai
prop_pagoda|Hồ Gươm|Hoan Kiem Lake|还剑湖|ホアンキエム湖|호안끼엠 호수|Lago Hoan Kiem
ev_flag|Phố Cờ Hoa|Street of Flags|彩旗街|旗の通り|깃발 거리|Calle de banderas
ev_drum|Đoàn Diễu Hành|Parade|游行队伍|パレード|행진 대열|Desfile
prop_capital|Nhà Hát Lớn|Hanoi Opera House|河内大剧院|ハノイ・オペラハウス|하노이 오페라하우스|Ópera de Hanói
prop_market|Phố Tràng Tiền|Trang Tien Street|钱庄街|チャンティエン通り|짱띠엔 거리|Calle Trang Tien
prop_bridge|Cầu Long Biên|Long Bien Bridge|龙边桥|ロンビエン橋|롱비엔 다리|Puente Long Bien
prop_citadel|Kinh Thành Huế|Hue Citadel|顺化古城|フエ王宮|후에 성채|Ciudadela de Hue
prop_bridge|Cầu Rồng|Dragon Bridge|龙桥|ドラゴン橋|용다리|Puente del Dragón
prop_bay|Vịnh Hạ Long|Ha Long Bay|下龙湾|ハロン湾|하롱베이|Bahía de Ha Long
prop_port|Bến Bạch Đằng|Bach Dang Wharf|白藤码头|バクダン埠頭|박당 부두|Muelle Bach Dang
prop_capital|Nhà Hát Thành Phố|Saigon Opera House|西贡歌剧院|サイゴン・オペラハウス|사이공 오페라하우스|Ópera de Saigón
ev_flag|Cột Cờ Lũng Cú|Lung Cu Flag Tower|龙古旗台|ルンクー旗台|룽꾸 깃발탑|Torre de Lung Cu
ev_flag|Cột Cờ Hà Nội|Hanoi Flag Tower|河内旗台|ハノイ旗台|하노이 깃발탑|Torre de la Bandera
ev_firework|Pháo Hoa 2/9|National Day Fireworks|国庆烟花|建国記念日の花火|국경일 불꽃놀이|Fuegos del Día Nacional`,
  mid_autumn: `
ev_lantern|Phố Hàng Mã|Hang Ma Street|杭马街|ハンマー通り|항마 거리|Calle Hang Ma
ev_mooncake|Tiệm Bánh Nướng|Mooncake Shop|月饼铺|月餅の店|월병 가게|Pasteles de luna
prop_lantern|Làng Đèn Lồng|Lantern Village|灯笼村|ランタン村|등불 마을|Aldea de faroles
ev_drum|Múa Lân|Lion Dance|舞狮|獅子舞|사자춤|Danza del león
ev_lantern|Rước Đèn|Lantern Parade|提灯游行|提灯行列|등불 행렬|Desfile de faroles
ev_mooncake|Phá Cỗ|Moon Feast|赏月宴|月見の宴|달맞이 잔치|Banquete lunar
prop_pagoda|Sân Đình|Village Square|村亭广场|村の広場|마을 마당|Plaza de la aldea
prop_lantern|Phố Cổ Hội An|Hoi An Old Town|会安古镇|ホイアン旧市街|호이안 구시가|Casco antiguo de Hoi An
ev_lantern|Phố Lương Nhữ Học|Luong Nhu Hoc Street|梁如学街|ルオンニューホック通り|르엉느혹 거리|Calle Luong Nhu Hoc
ev_lantern|Lễ Hội Thành Tuyên|Tuyen Quang Festival|宣光灯会|トゥエンクアン灯籠祭り|뚜옌꽝 등축제|Faroles de Tuyen Quang
prop_tower|Phan Thiết|Phan Thiet|潘切|ファンティエット|판티엣|Phan Thiet
prop_pine|Cây Đa Chú Cuội|Cuoi’s Banyan Tree|阿贵的榕树|クオイのガジュマル|꾸오이의 반얀나무|Baniano de Cuoi
ev_mooncake|Vườn Thỏ Ngọc|Jade Rabbit Garden|玉兔园|玉兎の庭|옥토끼 정원|Jardín del Conejo
prop_citadel|Điện Hằng Nga|Hang Nga Hall|嫦娥殿|嫦娥の館|항아의 전각|Salón de Hang Nga
ev_lantern|Cung Trăng|Moon Palace|月宫|月の宮殿|월궁|Palacio lunar`,
  halloween: `
ev_pumpkin|Ruộng Bí Ngô|Pumpkin Patch|南瓜田|カボチャ畑|호박밭|Campo de calabazas
ev_gift|Tiệm Kẹo|Candy Shop|糖果店|キャンディ店|사탕 가게|Tienda de dulces
ev_pumpkin|Chợ Hóa Trang|Costume Market|变装市集|仮装マーケット|분장 시장|Mercado de disfraces
ev_haunted|Phố Gõ Cửa Xin Kẹo|Trick-or-Treat Street|讨糖街|お菓子ねだり通り|사탕 받기 거리|Calle Truco o Trato
ev_ghost|Nghĩa Địa Cổ|Old Graveyard|古墓园|古い墓地|옛 묘지|Cementerio viejo
ev_bat|Hang Dơi|Bat Cave|蝙蝠洞|コウモリの洞窟|박쥐 동굴|Cueva de murciélagos
ev_ghost|Rừng Ma|Haunted Forest|幽灵森林|お化けの森|유령의 숲|Bosque encantado
ev_haunted|Nhà Phù Thủy|Witch’s House|女巫小屋|魔女の家|마녀의 집|Casa de la bruja
ev_ghost|Tàu Ma|Ghost Ship|幽灵船|幽霊船|유령선|Barco fantasma
ev_haunted|Nhà Ma Đà Lạt|Da Lat Haunted Villa|大叻鬼屋|ダラットの幽霊屋敷|달랏 유령의 집|Villa embrujada de Da Lat
ev_pumpkin|Lễ Hội Bí Ngô|Pumpkin Festival|南瓜节|カボチャ祭り|호박 축제|Fiesta de la calabaza
ev_haunted|Salem|Salem|塞勒姆|セイラム|세일럼|Salem
ev_bat|Transylvania|Transylvania|特兰西瓦尼亚|トランシルヴァニア|트란실바니아|Transilvania
ev_bat|Lâu Đài Dracula|Dracula’s Castle|德古拉城堡|ドラキュラ城|드라큘라 성|Castillo de Drácula
ev_haunted|Lâu Đài Bóng Đêm|Castle of Night|暗夜城堡|闇夜の城|어둠의 성|Castillo de la noche`,
};

/** Seven more places that only the 40-space board has. BIG.places says where they go. */
const MORE: Record<HolidayId, string> = {
  christmas: `
ev_house|Quán Ca Cao Nóng|Hot Cocoa Stall|热可可小屋|ホットココアの店|핫초코 가게|Puesto de chocolate
ev_gift|Kho Quà|Gift Warehouse|礼物仓库|プレゼント倉庫|선물 창고|Almacén de regalos
ev_snowman|Đồi Trượt Tuyết|Sledding Hill|雪橇坡|そり遊びの丘|눈썰매 언덕|Colina de trineos
ev_church|Nhà Thờ Con Gà|Da Lat Cathedral|大叻教堂|ダラット大聖堂|달랏 대성당|Catedral de Da Lat
ev_church|Nhà Thờ Đá Sa Pa|Sa Pa Stone Church|沙坝石教堂|サパ石造教会|사파 돌성당|Iglesia de Sa Pa
prop_pine|Rừng Thông Đà Lạt|Da Lat Pine Forest|大叻松林|ダラットの松林|달랏 솔숲|Pinar de Da Lat
tile_train|Ga Tàu Tuyết|Snow Train Station|雪国列车站|雪の列車駅|눈꽃 열차역|Estación nevada`,
  new_year: `
prop_resort|Nha Trang|Nha Trang|芽庄|ニャチャン|냐짱|Nha Trang
prop_metropolis|Kuala Lumpur|Kuala Lumpur|吉隆坡|クアラルンプール|쿠알라룸푸르|Kuala Lumpur
ev_firework|Đài Bắc|Taipei|台北|台北|타이베이|Taipéi
prop_port|Auckland|Auckland|奥克兰|オークランド|오클랜드|Auckland
ev_firework|Berlin|Berlin|柏林|ベルリン|베를린|Berlín
ev_clock|Madrid|Madrid|马德里|マドリード|마드리드|Madrid
prop_citadel|Edinburgh|Edinburgh|爱丁堡|エディンバラ|에든버러|Edimburgo`,
  tet: `
prop_market|Làng Tranh Đông Hồ|Dong Ho Print Village|东湖年画村|ドンホー版画村|동호 판화마을|Grabados de Dong Ho
prop_citadel|Hội Gióng|Giong Festival|扶董庙会|ゾン祭り|종 축제|Fiesta de Giong
prop_pagoda|Đền Trần|Tran Temple|陈庙|チャン祠|쩐 사당|Templo Tran
prop_bay|Tràng An|Trang An|长安名胜|チャンアン|짱안|Trang An
ev_blossom|Làng Hoa Cái Mơn|Cai Mon Flower Village|盖蒙花村|カイモン花村|까이몬 꽃마을|Aldea floral Cai Mon
prop_highland|Núi Bà Đen|Ba Den Mountain|黑婆山|バーデン山|바덴산|Monte Ba Den
ev_blossom|Hội Hoa Xuân|Spring Flower Festival|迎春花会|春の花祭り|봄꽃 축제|Fiesta de las flores`,
  hung_kings: `
prop_market|Làng Trầu Cau|Betel Village|槟榔村|ビンロウの村|빈랑 마을|Aldea del betel
prop_pine|Rừng Xuân Sơn|Xuan Son Forest|春山森林|スアンソンの森|쑤언선 숲|Bosque de Xuan Son
prop_bay|Đầm Ao Châu|Ao Chau Lagoon|珠池潭|アオチャウ湖|아오쩌우 호수|Laguna Ao Chau
ev_drum|Hội Rước Kiệu|Palanquin Procession|抬轿游行|神輿行列|가마 행렬|Procesión de palanquines
prop_pagoda|Đền Mẫu Âu Cơ|Au Co Temple|瓯姬祠|アウコー祠|어우꺼 사당|Templo de Au Co
prop_pagoda|Đền Giếng|Well Temple|井祠|井戸の祠|우물 사당|Templo del Pozo
prop_pagoda|Đền Thượng|Upper Temple|上祠|上の祠|윗사당|Templo Superior`,
  reunification: `
prop_coast|Hà Tĩnh|Ha Tinh|河静|ハティン|하띤|Ha Tinh
prop_citadel|Đông Hà|Dong Ha|东河|ドンハ|동하|Dong Ha
prop_beach|Tam Kỳ|Tam Ky|三岐|タムキー|땀끼|Tam Ky
prop_bay|Tuy Hòa|Tuy Hoa|绥和|トゥイホア|뚜이호아|Tuy Hoa
tile_train|Mương Mán|Muong Man|芒曼|ムオンマン|므엉만|Muong Man
prop_pine|Long Khánh|Long Khanh|隆庆|ロンカイン|롱카인|Long Khanh
tile_train|Dĩ An|Di An|以安|ジーアン|지안|Di An`,
  national_day: `
ev_flag|Làng Cờ Từ Vân|Tu Van Flag Village|慈云旗村|トゥヴァン旗の村|뜨번 깃발마을|Aldea de banderas Tu Van
prop_bridge|Cầu Thê Húc|The Huc Bridge|栖旭桥|テーフック橋|테훅 다리|Puente The Huc
prop_port|Đua Thuyền Lệ Thủy|Le Thuy Boat Race|丽水赛船|レトゥイのボート競漕|레투이 보트 경주|Regata de Le Thuy
prop_beach|Biển Mỹ Khê|My Khe Beach|美溪海滩|ミーケービーチ|미케 해변|Playa My Khe
prop_market|Chợ Bến Thành|Ben Thanh Market|滨城市场|ベンタイン市場|벤타인 시장|Mercado Ben Thanh
prop_highland|Đỉnh Fansipan|Fansipan Peak|番西邦峰|ファンシーパン|판시판산|Fansipan
prop_capital|Quảng Trường Ba Đình|Ba Dinh Square|巴亭广场|バーディン広場|바딘 광장|Plaza Ba Dinh`,
  mid_autumn: `
ev_gift|Làng Tò He|Toy Figurine Village|面塑村|しんこ細工の村|떡인형 마을|Aldea de figuritas
ev_mooncake|Tiệm Bánh Dẻo|Snow Skin Mooncakes|冰皮月饼铺|白い月餅の店|찹쌀 월병 가게|Mooncakes blancos
prop_pagoda|Múa Rối Nước|Water Puppets|水上木偶戏|水上人形劇|수상 인형극|Títeres de agua
ev_lantern|Thả Hoa Đăng|Floating Lanterns|放河灯|灯籠流し|등불 띄우기|Faroles flotantes
ev_lantern|Đèn Kéo Quân|Revolving Lantern|走马灯|回り灯籠|주마등|Farol giratorio
prop_tower|Đài Ngắm Trăng|Moon-Viewing Tower|赏月台|月見台|달맞이 누각|Mirador de la luna
ev_firework|Dải Ngân Hà|Milky Way|银河|天の川|은하수|Vía Láctea`,
  halloween: `
ev_bat|Tháp Chuông Cổ|Old Bell Tower|古钟楼|古い鐘楼|옛 종탑|Campanario viejo
ev_pumpkin|Mê Cung Ngô|Corn Maze|玉米迷宫|トウモロコシ迷路|옥수수 미로|Laberinto de maíz
ev_ghost|Đầm Lầy Sương Mù|Misty Swamp|迷雾沼泽|霧の沼|안개 늪|Pantano brumoso
ev_ghost|Rạp Hát Bỏ Hoang|Abandoned Theatre|废弃剧院|廃劇場|버려진 극장|Teatro abandonado
ev_haunted|Tiệm Thuốc Phép|Potion Shop|魔药店|魔法薬の店|마법약 가게|Tienda de pociones
ev_ghost|Vũ Hội Ma|Ghost Ball|幽灵舞会|お化けの舞踏会|유령 무도회|Baile de fantasmas
ev_haunted|Học Viện Phù Thủy|Witch Academy|女巫学院|魔女学院|마녀 학교|Academia de brujas`,
};

function eventPack({ id, packId, night }: Holiday, base: LocationPack, board: Board): LocationPack {
  const rows = [...NAMES[id].trim().split('\n'), ...MORE[id].trim().split('\n')];
  const name = packId + board.suffix;
  const ids = new Map(base.tiles.map((tile) => [tile.id, `${name}-${tile.index}`]));
  let place = 0;
  const tiles = base.tiles.map((tile): TileDefinition => {
    const next = ids.get(tile.id)!;
    if (tile.type !== 'PROPERTY') return { ...tile, id: next };
    const row = rows[board.places[place++]];
    const cut = row.indexOf('|');
    return { ...tile, id: next, name: words(row.slice(cut + 1)), visualKey: row.slice(0, cut) };
  });
  const groups = base.groups.map((g, i): PropertyGroupDefinition => {
    const own = board.groups[i];
    return { ...g, name: own ? words(own.name) : g.name, colorHex: own?.color ?? g.colorHex, tileIds: g.tileIds.map((x) => ids.get(x) ?? x) };
  });
  const title = words(TITLES[id]);
  return { ...base, id: name, title, subtitle: title, tiles, groups, defaultBoardSkinId: night ? 'festival_night' : base.defaultBoardSkinId };
}

/** Every event has two maps, on the usual 24-space and 40-space boards, so prices and balance stay the same. */
export function createHolidayPacks(small: LocationPack, big: LocationPack): Record<string, LocationPack> {
  return Object.fromEntries(HOLIDAYS.flatMap((h) => [eventPack(h, small, SMALL), eventPack(h, big, BIG)]).map((pack) => [pack.id, pack]));
}

/** The two maps of an event, smaller first. */
export const packsOfHoliday = (h: Holiday): readonly string[] => [h.packId + SMALL.suffix, h.packId + BIG.suffix];
const BY_PACK = new Map(HOLIDAYS.flatMap((h) => packsOfHoliday(h).map((id) => [id, h.id] as const)));
/** Which holiday a map belongs to, if any. */
export const holidayOfPack = (packId: string): HolidayId | null => BY_PACK.get(packId) ?? null;
