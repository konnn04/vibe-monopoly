import { createHolidayPacks } from './holidays';
import {
  BoardLayoutDefinition,
  BoardNode,
  BoardSkin,
  CardDeckDefinition,
  LocationPack,
  PropertyGroupDefinition,
  TileDefinition,
  TokenCatalogueItem,
} from '../game-core/types';

/**
 * Generates a decoupled 3D perimeter layout for a 4-sided board (24 tiles = 6 per side).
 * Logical index 0..23 proceeds clockwise around the 4 sides:
 * - Index 0: Bottom corner (START)
 * - Index 1..5: Bottom-left edge
 * - Index 6: Left corner (JAIL / LOST ISLAND)
 * - Index 7..11: Top-left edge
 * - Index 12: Top corner (FESTIVAL / FREE PARKING)
 * - Index 13..17: Top-right edge
 * - Index 18: Right corner (AIRPORT / GO TO JAIL)
 * - Index 19..23: Bottom-right edge
 */
export function createPerimeterBoardLayout(
  id: string,
  tileCount: number = 24,
  boardHalfSpan: number = 9.0
): BoardLayoutDefinition {
  const tilesPerSide = Math.floor(tileCount / 4); // 6 for 24 tiles
  const step = (boardHalfSpan * 2) / tilesPerSide;
  const nodes: BoardNode[] = [];

  for (let index = 0; index < tileCount; index++) {
    const sideIndex = Math.floor(index / tilesPerSide) as 0 | 1 | 2 | 3;
    const offsetInSide = index % tilesPerSide;
    const isCorner = offsetInSide === 0;

    let x = 0;
    let z = 0;
    let rotationY = 0;

    // Clockwise perimeter in Three.js XZ plane (+Z is towards bottom-right, +X is top-right)
    // All tiles have their top face oriented towards the board center (0, 0)
    if (sideIndex === 0) {
      // Bottom corner ( +X, +Z ) -> Left corner ( -X, +Z )
      x = boardHalfSpan - offsetInSide * step;
      z = boardHalfSpan;
      rotationY = 0;
    } else if (sideIndex === 1) {
      // Left corner ( -X, +Z ) -> Top corner ( -X, -Z )
      x = -boardHalfSpan;
      z = boardHalfSpan - offsetInSide * step;
      rotationY = -Math.PI / 2;
    } else if (sideIndex === 2) {
      // Top corner ( -X, -Z ) -> Right corner ( +X, -Z )
      x = -boardHalfSpan + offsetInSide * step;
      z = -boardHalfSpan;
      rotationY = Math.PI;
    } else {
      // Right corner ( +X, -Z ) -> Bottom corner ( +X, +Z )
      x = boardHalfSpan;
      z = -boardHalfSpan + offsetInSide * step;
      rotationY = Math.PI / 2;
    }

    // 8 distinct non-overlapping token lane anchors per tile
    const tokenAnchors: [number, number, number][] = [];
    for (let seat = 0; seat < 8; seat++) {
      const row = Math.floor(seat / 4);
      const col = seat % 4;
      const lx = (col - 1.5) * 0.42;
      const lz = (row - 0.5) * 0.48;
      tokenAnchors.push([
        Number((x + lx).toFixed(3)),
        0.38,
        Number((z + lz).toFixed(3)),
      ]);
    }

    // Building anchor slightly toward the inner border of the tile
    const inwardFactor = 0.78;
    const buildingAnchor: [number, number, number] = [
      Number((x * inwardFactor).toFixed(3)),
      0.32,
      Number((z * inwardFactor).toFixed(3)),
    ];

    const labelAnchor: [number, number, number] = [
      Number((x * 1.05).toFixed(3)),
      0.45,
      Number((z * 1.05).toFixed(3)),
    ];

    nodes.push({
      id: `node-${index}`,
      tileIndex: index,
      position: [Number(x.toFixed(3)), 0, Number(z.toFixed(3))],
      rotationY,
      isCorner,
      sideIndex,
      tokenAnchors,
      labelAnchor,
      buildingAnchor,
    });
  }

  return {
    id,
    projection: 'ISOMETRIC',
    tileCount,
    boardRadius: boardHalfSpan,
    nodes,
  };
}

export const DEFAULT_BOARD_LAYOUT = createPerimeterBoardLayout('perimeter-24', 24, 9.0);
export const BOARD_LAYOUT_32 = createPerimeterBoardLayout('perimeter-32', 32, 11.5);
export const BOARD_LAYOUT_40 = createPerimeterBoardLayout('perimeter-40', 40, 14.0);

export function getLayoutForTileCount(tileCount: number): BoardLayoutDefinition {
  if (tileCount === 40) return BOARD_LAYOUT_40;
  if (tileCount === 32) return BOARD_LAYOUT_32;
  if (tileCount === 24) return DEFAULT_BOARD_LAYOUT;
  const boardSpan = Math.max(9.0, (tileCount / 24) * 9.0);
  return createPerimeterBoardLayout(`perimeter-${tileCount}`, tileCount, boardSpan);
}

// ============================================================================
// BOARD SKINS
// ============================================================================
export const BOARD_SKIN_REGISTRY: Readonly<Record<string, BoardSkin>> = {
  diamond_isometric: {
    id: 'diamond_isometric',
    version: '1.0.0',
    name: {
      vi: 'Kim Cương 2.5D (Diamond Isometric)',
      en: 'Diamond Isometric 2.5D',
    },
    description: {
      vi: 'Góc nhìn 2.5D hình thoi nổi trên mặt nước sáng, sân cỏ trung tâm và kiến trúc low-poly sắc nét.',
      en: 'Elevated 2.5D diamond isometric perspective with central stadium turf and low-poly landmarks.',
    },
    projection: 'ISOMETRIC',
    boardRotationY: Math.PI / 4,
    cameraElevationDeg: 38,
    themePalette: {
      grassHex: '#7ebc63',
      boardTrimHex: '#cbd5e1',
      tileSurfaceHex: '#ffffff',
      cornerSurfaceHex: '#f1f5f9',
      waterHex: '#d8ecf8',
    },
  },
  classic_square: {
    id: 'classic_square',
    version: '1.0.0',
    name: {
      vi: 'Bàn Vuông Cổ Điển (Classic Square)',
      en: 'Classic Square Board',
    },
    description: {
      vi: 'Bố cục bàn cờ vuông truyền thống gợi nhớ bàn Cờ Tỷ Phú giấy Việt Nam.',
      en: 'Traditional square tabletop layout inspired by classic Vietnamese paper board games.',
    },
    projection: 'ORTHOGRAPHIC',
    boardRotationY: 0,
    cameraElevationDeg: 48,
    themePalette: {
      grassHex: '#e8f0d8',
      boardTrimHex: '#1e293b',
      tileSurfaceHex: '#fffdf7',
      cornerSurfaceHex: '#fef3c7',
      waterHex: '#dbeafe',
    },
  },
  festival_night: {
    id: 'festival_night',
    version: '1.0.0',
    name: { vi: 'Đêm Hội', en: 'Festival Night' },
    description: { vi: 'Bàn cờ dưới ánh đèn lồng.', en: 'The board under lantern light.' },
    projection: 'ISOMETRIC',
    boardRotationY: Math.PI / 4,
    cameraElevationDeg: 38,
    themePalette: {
      grassHex: '#2f7a64',
      boardTrimHex: '#6b4364',
      tileSurfaceHex: '#fff6e3',
      cornerSurfaceHex: '#ffeccb',
      waterHex: '#173a5e',
    },
  },
};

// ============================================================================
// SHARED CARD DECKS (CHANCE - CƠ HỘI & COMMUNITY - KHÍ VẬN)
// ============================================================================
export const STANDARD_CARD_DECKS: readonly CardDeckDefinition[] = [
  {
    id: 'chance',
    name: { vi: 'Cơ Hội', en: 'Chance' },
    cards: [
      {
        id: 'chance-go',
        deckId: 'chance',
        title: { vi: 'Tiến Về Trạm Khởi Hành', en: 'Advance to Start' },
        body: {
          vi: 'Di chuyển thẳng về ô Khởi Hành và nhận ngay lương vòng 200K.',
          en: 'Advance directly to Start and collect your 200K salary.',
        },
        artKey: 'rocket',
        effect: { type: 'MOVE_TO_TILE', targetTileIndex: 0, collectGoSalary: true },
      },
      {
        id: 'chance-dividend',
        deckId: 'chance',
        title: { vi: 'Cổ Tức Đầu Tư Bất Động Sản', en: 'Real Estate Dividend' },
        body: {
          vi: 'Ngân hàng chi trả lợi nhuận đầu tư quý này cho bạn +150K.',
          en: 'The Bank pays you a real estate dividend of +150K.',
        },
        artKey: 'dividend',
        effect: { type: 'GAIN_MONEY', amount: 150 },
      },
      {
        id: 'chance-festival',
        deckId: 'chance',
        title: { vi: 'Đăng Cai Tuần Lễ Du Lịch', en: 'Host Tourism Festival' },
        body: {
          vi: 'Thành phố đầu tiên của bạn được nâng cấp hệ số thu hút du khách thêm +1x!',
          en: 'Your first unmortgaged property gains a +1x tourism rent multiplier!',
        },
        artKey: 'festival',
        effect: { type: 'FESTIVAL_CITY_BOOST', multiplier: 2 },
      },
      {
        id: 'chance-speeding',
        deckId: 'chance',
        title: { vi: 'Phí Bảo Trì Hạ Tầng Đô Thị', en: 'Urban Infrastructure Fee' },
        body: {
          vi: 'Đóng góp quỹ nâng cấp giao thông đô thị 60K.',
          en: 'Pay 60K toward urban transport upgrades.',
        },
        artKey: 'tax',
        effect: { type: 'PAY_BANK', amount: 60 },
      },
      {
        id: 'chance-jail-free',
        deckId: 'chance',
        title: { vi: 'Thẻ Miễn Trừ Cách Ly / Ra Tù', en: 'Get Out of Island / Jail Free' },
        body: {
          vi: 'Giữ thẻ này để rời Đảo Hoang / Nhà Tù miễn phí bất cứ lúc nào.',
          en: 'Keep this card to leave Lost Island / Jail for free on your turn.',
        },
        artKey: 'shield',
        effect: { type: 'HOLD_JAIL_FREE_CARD' },
      },
      {
        id: 'chance-repair',
        deckId: 'chance',
        title: { vi: 'Kiểm Định & Tu Sửa Công Trình', en: 'Property Inspection & Repairs' },
        body: {
          vi: 'Nộp 25K cho mỗi căn nhà và 100K cho mỗi khách sạn bạn đang sở hữu.',
          en: 'Pay 25K per house and 100K per hotel you own.',
        },
        artKey: 'repair',
        effect: { type: 'REPAIR_BUILDINGS', perHouse: 25, perHotel: 100 },
      },
    ],
  },
  {
    id: 'community',
    name: { vi: 'Khí Vận', en: 'Community Chest' },
    cards: [
      {
        id: 'comm-export-bonus',
        deckId: 'community',
        title: { vi: 'Thưởng Xuất Khẩu Đặc Sản Vùng', en: 'Regional Export Bonus' },
        body: {
          vi: 'Thương vụ nông sản & du lịch thắng lớn! Nhận ngay +200K từ Ngân Hàng.',
          en: 'Major regional trade success! Collect +200K from the Bank.',
        },
        artKey: 'treasure',
        effect: { type: 'GAIN_MONEY', amount: 200 },
      },
      {
        id: 'comm-birthday',
        deckId: 'community',
        title: { vi: 'Kỷ Niệm Thành Lập Tập Đoàn', en: 'Corporation Anniversary' },
        body: {
          vi: 'Mỗi người chơi khác gửi tặng bạn 30K chúc mừng.',
          en: 'Collect 30K from each solvent player.',
        },
        artKey: 'gift',
        effect: { type: 'COLLECT_FROM_EACH_PLAYER', amountPerPlayer: 30 },
      },
      {
        id: 'comm-hospital',
        deckId: 'community',
        title: { vi: 'Tài Trợ Học Bổng Địa Phương', en: 'Community Scholarship Fund' },
        body: {
          vi: 'Đóng góp 80K vào quỹ phát triển giáo dục.',
          en: 'Contribute 80K to the community education fund.',
        },
        artKey: 'scholarship',
        effect: { type: 'PAY_BANK', amount: 80 },
      },
      {
        id: 'comm-island',
        deckId: 'community',
        title: { vi: 'Bão Lớn — Trú Ẩn Trên Đảo Hoang', en: 'Tropical Storm — Stranded on Island' },
        body: {
          vi: 'Di chuyển ngay tới ô Đảo Hoang / Nhà Tù và không nhận lương qua Khởi Hành.',
          en: 'Go directly to Lost Island / Jail without collecting Start salary.',
        },
        artKey: 'island',
        effect: { type: 'GO_TO_JAIL' },
      },
      {
        id: 'comm-tax-refund',
        deckId: 'community',
        title: { vi: 'Hoàn Thuế Doanh Nghiệp', en: 'Corporate Tax Refund' },
        body: {
          vi: 'Nhận khoản hoàn thuế ưu đãi đầu tư +100K.',
          en: 'Receive a corporate investment tax refund of +100K.',
        },
        artKey: 'refund',
        effect: { type: 'GAIN_MONEY', amount: 100 },
      },
    ],
  },
];

// ============================================================================
// LOCATION PACK 1: VN PROVINCES (FIRST PLAYABLE TARGET — D-008)
// ============================================================================
const VN_PROVINCES_GROUPS: readonly PropertyGroupDefinition[] = [
  {
    id: 'tay_bac',
    name: { vi: 'Tây Bắc & Đông Bắc', en: 'Northern Highlands' },
    colorHex: '#84cc16',
    accentHex: '#ecfccb',
    tileIds: ['vnp-sapa', 'vnp-halong'],
  },
  {
    id: 'dong_bang_bac',
    name: { vi: 'Duyên Hải Bắc Bộ', en: 'Northern Coast' },
    colorHex: '#06b6d4',
    accentHex: '#cffafe',
    tileIds: ['vnp-ninhbinh', 'vnp-haiphong'],
  },
  {
    id: 'mien_trung',
    name: { vi: 'Di Sản Miền Trung', en: 'Central Heritage' },
    colorHex: '#ec4899',
    accentHex: '#fce7f3',
    tileIds: ['vnp-hue', 'vnp-hoian', 'vnp-danang'],
  },
  {
    id: 'nam_trung_bo',
    name: { vi: 'Biển Đảo & Cao Nguyên', en: 'South Coast & Highlands' },
    colorHex: '#f97316',
    accentHex: '#ffedd5',
    tileIds: ['vnp-quynhon', 'vnp-nhatrang', 'vnp-dalat'],
  },
  {
    id: 'dong_nam_bo',
    name: { vi: 'Đông Nam Bộ & Miền Tây', en: 'Southern Hub & Delta' },
    colorHex: '#eab308',
    accentHex: '#fef9c3',
    tileIds: ['vnp-vungtau', 'vnp-cantho', 'vnp-phuquoc'],
  },
  {
    id: 'do_thi_dac_biet',
    name: { vi: 'Siêu Đô Thị Quốc Gia', en: 'National Metropolises' },
    colorHex: '#ef4444',
    accentHex: '#fee2e2',
    tileIds: ['vnp-hanoi', 'vnp-hcmc'],
  },
  {
    id: 'transport_vn',
    name: { vi: 'Hạ Tầng Giao Thông', en: 'National Transport' },
    colorHex: '#3b82f6',
    accentHex: '#dbeafe',
    tileIds: ['vnp-ga-hanoi', 'vnp-cang-danang', 'vnp-ben-mientay'],
  },
  {
    id: 'utility_vn',
    name: { vi: 'Năng Lượng Quốc Gia', en: 'National Utilities' },
    colorHex: '#a855f7',
    accentHex: '#f3e8ff',
    tileIds: ['vnp-dien-luc'],
  },
];

const VN_PROVINCES_TILES: readonly TileDefinition[] = [
  {
    type: 'START',
    id: 'vnp-start',
    index: 0,
    name: { vi: 'KHỞI HÀNH', en: 'START' },
    description: { vi: 'Qua hoặc dừng nhận +200K lương vòng', en: 'Pass or land to collect +200K salary' },
    visualKey: 'corner_start',
    pathNodeId: 'node-0',
    salaryBonus: 200,
  },
  {
    type: 'PROPERTY',
    id: 'vnp-sapa',
    index: 1,
    name: { vi: 'Sa Pa', en: 'Sa Pa' },
    groupId: 'tay_bac',
    price: 60,
    rent: [12, 40, 90, 180, 260, 380],
    buildingCost: 50,
    mortgageValue: 30,
    visualKey: 'prop_highland',
    pathNodeId: 'node-1',
  },
  {
    type: 'CARD',
    id: 'vnp-community-1',
    index: 2,
    name: { vi: 'Khí Vận', en: 'Community' },
    deckId: 'community',
    visualKey: 'card_community',
    pathNodeId: 'node-2',
  },
  {
    type: 'PROPERTY',
    id: 'vnp-halong',
    index: 3,
    name: { vi: 'Hạ Long', en: 'Ha Long Bay' },
    groupId: 'tay_bac',
    price: 80,
    rent: [16, 50, 110, 220, 320, 450],
    buildingCost: 50,
    mortgageValue: 40,
    visualKey: 'prop_bay',
    pathNodeId: 'node-3',
  },
  {
    type: 'TAX',
    id: 'vnp-tax-1',
    index: 4,
    name: { vi: 'Thuế Tài Nguyên', en: 'Resource Tax' },
    fixedAmount: 100,
    visualKey: 'tile_tax',
    pathNodeId: 'node-4',
  },
  {
    type: 'TRANSPORT',
    id: 'vnp-ga-hanoi',
    index: 5,
    name: { vi: 'Ga Hà Nội', en: 'Hanoi Station' },
    groupId: 'transport_vn',
    price: 150,
    rentByCount: [35, 70, 140, 240],
    mortgageValue: 75,
    visualKey: 'tile_train',
    pathNodeId: 'node-5',
  },
  {
    type: 'ISLAND',
    id: 'vnp-island',
    index: 6,
    name: { vi: 'ĐẢO HOANG', en: 'LOST ISLAND' },
    description: { vi: 'Cách ly 3 lượt hoặc nộp bảo lãnh 50K', en: 'Stranded 3 turns or pay 50K bail' },
    stayTurns: 3,
    bailAmount: 50,
    visualKey: 'corner_island',
    pathNodeId: 'node-6',
  },
  {
    type: 'PROPERTY',
    id: 'vnp-ninhbinh',
    index: 7,
    name: { vi: 'Ninh Bình', en: 'Ninh Binh' },
    groupId: 'dong_bang_bac',
    price: 110,
    rent: [22, 65, 140, 270, 390, 540],
    buildingCost: 75,
    mortgageValue: 55,
    visualKey: 'prop_pagoda',
    pathNodeId: 'node-7',
  },
  {
    type: 'PROPERTY',
    id: 'vnp-haiphong',
    index: 8,
    name: { vi: 'Hải Phòng', en: 'Hai Phong' },
    groupId: 'dong_bang_bac',
    price: 130,
    rent: [26, 75, 160, 310, 440, 600],
    buildingCost: 75,
    mortgageValue: 65,
    visualKey: 'prop_port',
    pathNodeId: 'node-8',
  },
  {
    type: 'PROPERTY',
    id: 'vnp-hue',
    index: 9,
    name: { vi: 'Cố Đô Huế', en: 'Hue Citadel' },
    groupId: 'mien_trung',
    price: 150,
    rent: [30, 90, 190, 360, 500, 680],
    buildingCost: 100,
    mortgageValue: 75,
    visualKey: 'prop_citadel',
    pathNodeId: 'node-9',
  },
  {
    type: 'PROPERTY',
    id: 'vnp-hoian',
    index: 10,
    name: { vi: 'Hội An', en: 'Hoi An' },
    groupId: 'mien_trung',
    price: 170,
    rent: [34, 100, 210, 400, 550, 750],
    buildingCost: 100,
    mortgageValue: 85,
    visualKey: 'prop_lantern',
    pathNodeId: 'node-10',
  },
  {
    type: 'PROPERTY',
    id: 'vnp-danang',
    index: 11,
    name: { vi: 'Đà Nẵng', en: 'Da Nang' },
    groupId: 'mien_trung',
    price: 190,
    rent: [38, 110, 240, 450, 620, 840],
    buildingCost: 100,
    mortgageValue: 95,
    visualKey: 'prop_bridge',
    pathNodeId: 'node-11',
  },
  {
    type: 'FESTIVAL_EVENT',
    id: 'vnp-festival',
    index: 12,
    name: { vi: 'LỄ HỘI PHÁO HOA', en: 'FESTIVAL ARENA' },
    description: { vi: 'Nhân đôi tiền thuê cho một tỉnh thành của bạn!', en: 'Boost rent multiplier on one of your cities!' },
    multiplierBoost: 2,
    visualKey: 'corner_festival',
    pathNodeId: 'node-12',
  },
  {
    type: 'PROPERTY',
    id: 'vnp-quynhon',
    index: 13,
    name: { vi: 'Quy Nhơn', en: 'Quy Nhon' },
    groupId: 'nam_trung_bo',
    price: 210,
    rent: [42, 125, 270, 500, 680, 920],
    buildingCost: 125,
    mortgageValue: 105,
    visualKey: 'prop_coast',
    pathNodeId: 'node-13',
  },
  {
    type: 'CARD',
    id: 'vnp-chance-1',
    index: 14,
    name: { vi: 'Cơ Hội', en: 'Chance' },
    deckId: 'chance',
    visualKey: 'card_chance',
    pathNodeId: 'node-14',
  },
  {
    type: 'PROPERTY',
    id: 'vnp-nhatrang',
    index: 15,
    name: { vi: 'Nha Trang', en: 'Nha Trang' },
    groupId: 'nam_trung_bo',
    price: 230,
    rent: [46, 135, 290, 540, 740, 990],
    buildingCost: 125,
    mortgageValue: 115,
    visualKey: 'prop_resort',
    pathNodeId: 'node-15',
  },
  {
    type: 'PROPERTY',
    id: 'vnp-dalat',
    index: 16,
    name: { vi: 'Đà Lạt', en: 'Da Lat' },
    groupId: 'nam_trung_bo',
    price: 250,
    rent: [50, 150, 320, 590, 800, 1080],
    buildingCost: 125,
    mortgageValue: 125,
    visualKey: 'prop_pine',
    pathNodeId: 'node-16',
  },
  {
    type: 'TRANSPORT',
    id: 'vnp-cang-danang',
    index: 17,
    name: { vi: 'Cảng Tiên Sa', en: 'Tien Sa Port' },
    groupId: 'transport_vn',
    price: 150,
    rentByCount: [35, 70, 140, 240],
    mortgageValue: 75,
    visualKey: 'tile_ship',
    pathNodeId: 'node-17',
  },
  {
    type: 'AIRPORT',
    id: 'vnp-airport',
    index: 18,
    name: { vi: 'CHUYẾN BAY NỘI ĐỊA', en: 'DOMESTIC FLIGHT' },
    description: { vi: 'Trả 50K để bay thẳng tới bất kỳ tỉnh thành nào', en: 'Pay 50K to fly directly to any tile' },
    travelFee: 50,
    visualKey: 'corner_airport',
    pathNodeId: 'node-18',
  },
  {
    type: 'PROPERTY',
    id: 'vnp-vungtau',
    index: 19,
    name: { vi: 'Vũng Tàu', en: 'Vung Tau' },
    groupId: 'dong_nam_bo',
    price: 270,
    rent: [54, 160, 350, 640, 860, 1150],
    buildingCost: 150,
    mortgageValue: 135,
    visualKey: 'prop_tower',
    pathNodeId: 'node-19',
  },
  {
    type: 'PROPERTY',
    id: 'vnp-cantho',
    index: 20,
    name: { vi: 'Cần Thơ', en: 'Can Tho' },
    groupId: 'dong_nam_bo',
    price: 290,
    rent: [58, 175, 380, 690, 920, 1240],
    buildingCost: 150,
    mortgageValue: 145,
    visualKey: 'prop_market',
    pathNodeId: 'node-20',
  },
  {
    type: 'PROPERTY',
    id: 'vnp-phuquoc',
    index: 21,
    name: { vi: 'Phú Quốc', en: 'Phu Quoc' },
    groupId: 'dong_nam_bo',
    price: 310,
    rent: [62, 190, 410, 740, 990, 1340],
    buildingCost: 150,
    mortgageValue: 155,
    visualKey: 'prop_island_resort',
    pathNodeId: 'node-21',
  },
  {
    type: 'PROPERTY',
    id: 'vnp-hanoi',
    index: 22,
    name: { vi: 'Thủ Đô Hà Nội', en: 'Ha Noi Capital' },
    groupId: 'do_thi_dac_biet',
    price: 360,
    rent: [75, 220, 480, 860, 1150, 1550],
    buildingCost: 200,
    mortgageValue: 180,
    visualKey: 'prop_capital',
    pathNodeId: 'node-22',
  },
  {
    type: 'PROPERTY',
    id: 'vnp-hcmc',
    index: 23,
    name: { vi: 'TP. Hồ Chí Minh', en: 'Ho Chi Minh City' },
    groupId: 'do_thi_dac_biet',
    price: 400,
    rent: [90, 260, 560, 1000, 1320, 1800],
    buildingCost: 200,
    mortgageValue: 200,
    visualKey: 'prop_metropolis',
    pathNodeId: 'node-23',
  },
];

export const VN_PROVINCES_PACK: LocationPack = {
  id: 'vn_provinces',
  version: '1.0.0',
  effectiveDate: '2026-10-30',
  title: {
    vi: 'Tỉnh Thành Việt Nam (VN Provinces)',
    en: 'Vietnam Provinces & Heritage',
  },
  subtitle: {
    vi: 'Hành trình đầu tư từ Sa Pa, Vịnh Hạ Long, Cố Đô Huế đến Hà Nội & TP.HCM',
    en: 'Invest across iconic Vietnamese provinces from Sa Pa and Ha Long to Ha Noi & HCMC',
  },
  currency: {
    code: 'VND_K',
    symbol: 'K',
    label: { vi: 'Nghìn Đồng (K)', en: 'Thousand VND (K)' },
  },
  groups: VN_PROVINCES_GROUPS,
  tiles: VN_PROVINCES_TILES,
  decks: STANDARD_CARD_DECKS,
  compatibleRulesets: ['classic', 'festival', 'business_tour'],
  defaultBoardSkinId: 'diamond_isometric',
};

// ============================================================================
// LOCATION PACK 2: VN STREETS (CLASSIC SAIGON / VIETNAM HERITAGE STREETS)
// ============================================================================
function createRenamedPack(
  id: string,
  title: { vi: string; en: string },
  subtitle: { vi: string; en: string },
  defaultBoardSkinId: string,
  tileNames: Readonly<Record<number, { vi: string; en: string }>>
): LocationPack {
  const tiles = VN_PROVINCES_TILES.map((tile) => {
    const override = tileNames[tile.index];
    if (!override) return tile;
    return {
      ...tile,
      id: `${id}-tile-${tile.index}`,
      name: override,
    };
  });

  const idMap = new Map<string, string>();
  VN_PROVINCES_TILES.forEach((oldTile, idx) => {
    idMap.set(oldTile.id, tiles[idx].id);
  });

  const groups = VN_PROVINCES_GROUPS.map((g) => ({
    ...g,
    tileIds: g.tileIds.map((tid) => idMap.get(tid) ?? tid),
  }));

  return {
    id,
    version: '1.0.0',
    effectiveDate: '2026-10-30',
    title,
    subtitle,
    currency: {
      code: 'CREDITS',
      symbol: 'K',
      label: { vi: 'Nghìn Đô (K)', en: 'Thousand (K)' },
    },
    groups,
    tiles,
    decks: STANDARD_CARD_DECKS,
    compatibleRulesets: ['classic', 'festival', 'business_tour'],
    defaultBoardSkinId,
  };
}

export const VN_STREETS_PACK: LocationPack = createRenamedPack(
  'vn_streets',
  {
    vi: 'Đường Phố Sài Gòn Cổ Điển (VN Streets)',
    en: 'Classic Vietnam Streets',
  },
  {
    vi: 'Bàn cờ hoài niệm Phú Lâm, Thị Nghè, Tân Định, Bến Bạch Đằng, Đại Lộ Thống Nhất',
    en: 'Nostalgic streets: Phu Lam, Tan Dinh, Bach Dang Wharf, Thong Nhat Boulevard',
  },
  'classic_square',
  {
    0: { vi: 'TRẠM KHỞI HÀNH', en: 'START STATION' },
    1: { vi: 'Phú Lâm', en: 'Phu Lam' },
    3: { vi: 'Thị Nghè', en: 'Thi Nghe' },
    5: { vi: 'Bến Xe Lục Tỉnh', en: 'Luc Tinh Bus Terminal' },
    6: { vi: 'THĂM TÙ / CÁCH LY', en: 'JAIL VISIT' },
    7: { vi: 'Tân Định', en: 'Tan Dinh' },
    8: { vi: 'Bến Chương Dương', en: 'Chuong Duong Wharf' },
    9: { vi: 'Phan Đình Phùng', en: 'Phan Dinh Phung' },
    10: { vi: 'Lý Thái Tổ', en: 'Ly Thai To' },
    11: { vi: 'Đại Lộ Hùng Vương', en: 'Hung Vuong Blvd' },
    12: { vi: 'SÂN BAY / LỄ HỘI', en: 'FREE PARKING / EXPO' },
    13: { vi: 'Gia Long', en: 'Gia Long' },
    15: { vi: 'Bến Bạch Đằng', en: 'Bach Dang Wharf' },
    16: { vi: 'Đường Công Lý', en: 'Cong Ly Street' },
    17: { vi: 'Bến Xe Chợ Lớn', en: 'Cho Lon Terminal' },
    18: { vi: 'CHUYỂN TUYẾN BAY', en: 'AIRPORT EXPRESS' },
    19: { vi: 'Đại Lộ Thống Nhất', en: 'Thong Nhat Blvd' },
    20: { vi: 'Hai Bà Trưng', en: 'Hai Ba Trung' },
    21: { vi: 'Xa Lộ Biên Hòa', en: 'Bien Hoa Highway' },
    22: { vi: 'Nguyễn Thái Học', en: 'Nguyen Thai Hoc' },
    23: { vi: 'Lê Văn Duyệt', en: 'Le Van Duyet' },
  }
);

// ============================================================================
// LOCATION PACK 3: INTERNATIONAL (WORLD CITIES & RESORTS)
// ============================================================================
export const INTERNATIONAL_PACK: LocationPack = createRenamedPack(
  'international',
  {
    vi: 'Thế Giới & Đảo Ngọc (International)',
    en: 'World Cities & Resorts',
  },
  {
    vi: 'Chu du từ Tokyo, Venice, Rome, Berlin đến London, Dubai & New York',
    en: 'Global tour across Tokyo, Venice, Rome, Berlin, London, Dubai & New York',
  },
  'diamond_isometric',
  {
    0: { vi: 'START', en: 'START' },
    1: { vi: 'Granada', en: 'Granada' },
    3: { vi: 'Madrid', en: 'Madrid' },
    5: { vi: 'Eurostar Express', en: 'Eurostar Express' },
    6: { vi: 'LOST ISLAND', en: 'LOST ISLAND' },
    7: { vi: 'Hong Kong', en: 'Hong Kong' },
    8: { vi: 'Shanghai', en: 'Shanghai' },
    9: { vi: 'Venice', en: 'Venice' },
    10: { vi: 'Milan', en: 'Milan' },
    11: { vi: 'Rome', en: 'Rome' },
    12: { vi: 'WORLD CHAMPIONSHIP', en: 'WORLD CHAMPIONSHIP' },
    13: { vi: 'Hamburg', en: 'Hamburg' },
    15: { vi: 'Cyprus', en: 'Cyprus' },
    16: { vi: 'Berlin', en: 'Berlin' },
    17: { vi: 'Pacific Cruise', en: 'Pacific Cruise' },
    18: { vi: 'WORLD TOUR', en: 'WORLD TOUR' },
    19: { vi: 'London', en: 'London' },
    20: { vi: 'Sydney', en: 'Sydney' },
    21: { vi: 'Dubai', en: 'Dubai' },
    22: { vi: 'Paris', en: 'Paris' },
    23: { vi: 'New York', en: 'New York' },
  }
);

// ============================================================================
// LOCATION PACK 4: FAMOUS SEAS (MARITIME BAYS & STRAITS)
// ============================================================================
export const FAMOUS_SEAS_PACK: LocationPack = createRenamedPack(
  'famous_seas',
  {
    vi: 'Vùng Biển & Vịnh Danh Tiếng (Famous Seas)',
    en: 'Famous Seas & Bays',
  },
  {
    vi: 'Thương cảng hàng hải từ Vịnh Lan Hạ, Biển Aegean, Địa Trung Hải đếnEo Biển Malacca',
    en: 'Maritime trade routes across Lan Ha Bay, Aegean Sea, Mediterranean & Malacca Strait',
  },
  'diamond_isometric',
  {
    0: { vi: 'CẢNG XUẤT PHÁT', en: 'HOME PORT' },
    1: { vi: 'Vịnh Lan Hạ', en: 'Lan Ha Bay' },
    3: { vi: 'Vịnh Cam Ranh', en: 'Cam Ranh Bay' },
    5: { vi: 'Tàu Viễn Dương Á-Âu', en: 'Eurasia Liner' },
    6: { vi: 'ĐẢO HOANG CÁCH LY', en: 'QUARANTINE ATOLL' },
    7: { vi: 'Biển Đông', en: 'East Sea' },
    8: { vi: 'Biển Nhật Bản', en: 'Sea of Japan' },
    9: { vi: 'Biển Đỏ', en: 'Red Sea' },
    10: { vi: 'Biển Đen', en: 'Black Sea' },
    11: { vi: 'Vịnh Ba Tư', en: 'Persian Gulf' },
    12: { vi: 'LỄ HỘI HÀNG HẢI', en: 'MARITIME REGATTA' },
    13: { vi: 'Biển Aegean', en: 'Aegean Sea' },
    15: { vi: 'Biển Adriatic', en: 'Adriatic Sea' },
    16: { vi: 'Biển Bắc', en: 'North Sea' },
    17: { vi: 'Đội Tàu Đại Tây Dương', en: 'Atlantic Fleet' },
    18: { vi: 'THỦY PHI CƠ XUYÊN BIỂN', en: 'SEAPLANE EXPRESS' },
    19: { vi: 'Biển Caribbean', en: 'Caribbean Sea' },
    20: { vi: 'Biển San Hô', en: 'Coral Sea' },
    21: { vi: 'Vịnh Mexico', en: 'Gulf of Mexico' },
    22: { vi: 'Eo Biển Malacca', en: 'Strait of Malacca' },
    23: { vi: 'Địa Trung Hải', en: 'Mediterranean Sea' },
  }
);

// ============================================================================
// LOCATION PACK 5: WORLD ISLANDS (PARADISE ARCHIPELAGOS)
// ============================================================================
export const WORLD_ISLANDS_PACK: LocationPack = createRenamedPack(
  'world_islands',
  {
    vi: 'Quần Đảo Thiên Đường (World Islands)',
    en: 'World Paradise Islands',
  },
  {
    vi: 'Đầu tư resort nghỉ dưỡng tại Bali, Jeju, Phuket, Santorini, Maldives & Bora Bora',
    en: 'Build luxury island resorts in Bali, Jeju, Phuket, Santorini, Maldives & Bora Bora',
  },
  'diamond_isometric',
  {
    0: { vi: 'BẾN DU THUYỀN', en: 'YACHT HARBOR' },
    1: { vi: 'Đảo Côn Đảo', en: 'Con Dao Island' },
    3: { vi: 'Đảo Phú Quý', en: 'Phu Quy Island' },
    5: { vi: 'Phà Cao Tốc Đảo Ngọc', en: 'Island Hydrofoil' },
    6: { vi: 'ĐẢO RÙA ĐÁ', en: 'TURTLE ROCK ISLAND' },
    7: { vi: 'Đảo Phuket', en: 'Phuket Island' },
    8: { vi: 'Đảo Bali', en: 'Bali Island' },
    9: { vi: 'Đảo Jeju', en: 'Jeju Island' },
    10: { vi: 'Đảo Okinawa', en: 'Okinawa Island' },
    11: { vi: 'Đảo Boracay', en: 'Boracay Island' },
    12: { vi: 'FESTIVAL NHIỆT ĐỚI', en: 'TROPICAL FESTIVAL' },
    13: { vi: 'Đảo Crete', en: 'Crete Island' },
    15: { vi: 'Đảo Capri', en: 'Capri Island' },
    16: { vi: 'Đảo Santorini', en: 'Santorini Island' },
    17: { vi: 'Du Thuyền Hoàng Gia', en: 'Royal Catamaran' },
    18: { vi: 'TRỰC THĂNG ĐẢO XA', en: 'ISLAND HELIPAD' },
    19: { vi: 'Quần Đảo Hawaii', en: 'Hawaii Islands' },
    20: { vi: 'Đảo Tahiti', en: 'Tahiti Island' },
    21: { vi: 'Quần Đảo Fiji', en: 'Fiji Archipelago' },
    22: { vi: 'Đảo Bora Bora', en: 'Bora Bora' },
    23: { vi: 'Quần Đảo Maldives', en: 'Maldives Atolls' },
  }
);

// ============================================================================
// LOCATION PACK 6: VN PROVINCES 32 TILES (MEDIUM TOURNAMENT PERIMETER)
// ============================================================================
const VN_PROVINCES_32_GROUPS: readonly PropertyGroupDefinition[] = [
  {
    id: 'tay_bac_32',
    name: { vi: 'Tây Bắc & Đông Bắc', en: 'Northern Highlands' },
    colorHex: '#84cc16',
    accentHex: '#ecfccb',
    tileIds: ['vnp32-sapa', 'vnp32-halong', 'vnp32-fansipan'],
  },
  {
    id: 'dong_bang_bac_32',
    name: { vi: 'Duyên Hải Bắc Bộ', en: 'Northern Coast' },
    colorHex: '#06b6d4',
    accentHex: '#cffafe',
    tileIds: ['vnp32-catba', 'vnp32-ninhbinh', 'vnp32-haiphong'],
  },
  {
    id: 'mien_trung_32',
    name: { vi: 'Di Sản Miền Trung', en: 'Central Heritage' },
    colorHex: '#ec4899',
    accentHex: '#fce7f3',
    tileIds: ['vnp32-phongnha', 'vnp32-hue', 'vnp32-hoian', 'vnp32-danang'],
  },
  {
    id: 'nam_trung_bo_32',
    name: { vi: 'Biển Đảo & Cao Nguyên', en: 'South Coast & Highlands' },
    colorHex: '#f97316',
    accentHex: '#ffedd5',
    tileIds: ['vnp32-quynhon', 'vnp32-nhatrang', 'vnp32-dalat', 'vnp32-phanthiet'],
  },
  {
    id: 'dong_nam_bo_32',
    name: { vi: 'Đông Nam Bộ & Miền Tây', en: 'Southern Hub & Delta' },
    colorHex: '#eab308',
    accentHex: '#fef9c3',
    tileIds: ['vnp32-vungtau', 'vnp32-cantho', 'vnp32-condao', 'vnp32-phuquoc'],
  },
  {
    id: 'do_thi_dac_biet_32',
    name: { vi: 'Siêu Đô Thị Quốc Gia', en: 'National Metropolises' },
    colorHex: '#ef4444',
    accentHex: '#fee2e2',
    tileIds: ['vnp32-hanoi', 'vnp32-hcmc'],
  },
  {
    id: 'transport_vn_32',
    name: { vi: 'Hạ Tầng Giao Thông', en: 'National Transport' },
    colorHex: '#3b82f6',
    accentHex: '#dbeafe',
    tileIds: ['vnp32-ga-hanoi', 'vnp32-cang-danang', 'vnp32-ben-mientay'],
  },
  {
    id: 'utility_vn_32',
    name: { vi: 'Năng Lượng & Tiện Ích', en: 'National Utilities' },
    colorHex: '#a855f7',
    accentHex: '#f3e8ff',
    tileIds: ['vnp32-dien-luc'],
  },
];

const VN_PROVINCES_32_TILES: readonly TileDefinition[] = [
  {
    type: 'START',
    id: 'vnp32-start',
    index: 0,
    name: { vi: 'KHỞI HÀNH', en: 'START' },
    description: { vi: 'Qua hoặc dừng nhận +200K lương vòng', en: 'Pass or land to collect +200K salary' },
    visualKey: 'corner_start',
    pathNodeId: 'node-0',
    salaryBonus: 200,
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-sapa',
    index: 1,
    name: { vi: 'Sa Pa', en: 'Sa Pa' },
    groupId: 'tay_bac_32',
    price: 60,
    rent: [12, 40, 90, 180, 260, 380],
    buildingCost: 50,
    mortgageValue: 30,
    visualKey: 'prop_highland',
    pathNodeId: 'node-1',
  },
  {
    type: 'CARD',
    id: 'vnp32-comm-1',
    index: 2,
    name: { vi: 'Khí Vận', en: 'Community' },
    deckId: 'community',
    visualKey: 'card_community',
    pathNodeId: 'node-2',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-halong',
    index: 3,
    name: { vi: 'Hạ Long', en: 'Ha Long Bay' },
    groupId: 'tay_bac_32',
    price: 80,
    rent: [16, 50, 110, 220, 320, 450],
    buildingCost: 50,
    mortgageValue: 40,
    visualKey: 'prop_bay',
    pathNodeId: 'node-3',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-fansipan',
    index: 4,
    name: { vi: 'Fansipan', en: 'Fansipan Peak' },
    groupId: 'tay_bac_32',
    price: 100,
    rent: [20, 60, 130, 250, 360, 500],
    buildingCost: 50,
    mortgageValue: 50,
    visualKey: 'prop_highland',
    pathNodeId: 'node-4',
  },
  {
    type: 'TAX',
    id: 'vnp32-tax-1',
    index: 5,
    name: { vi: 'Thuế Tài Nguyên', en: 'Resource Tax' },
    fixedAmount: 100,
    visualKey: 'tile_tax',
    pathNodeId: 'node-5',
  },
  {
    type: 'TRANSPORT',
    id: 'vnp32-ga-hanoi',
    index: 6,
    name: { vi: 'Ga Hà Nội', en: 'Hanoi Station' },
    groupId: 'transport_vn_32',
    price: 150,
    rentByCount: [35, 70, 140, 240],
    mortgageValue: 75,
    visualKey: 'tile_train',
    pathNodeId: 'node-6',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-catba',
    index: 7,
    name: { vi: 'Cát Bà', en: 'Cat Ba Island' },
    groupId: 'dong_bang_bac_32',
    price: 120,
    rent: [24, 70, 150, 290, 410, 570],
    buildingCost: 75,
    mortgageValue: 60,
    visualKey: 'prop_bay',
    pathNodeId: 'node-7',
  },
  {
    type: 'ISLAND',
    id: 'vnp32-island',
    index: 8,
    name: { vi: 'ĐẢO HOANG', en: 'LOST ISLAND' },
    description: { vi: 'Cách ly 3 lượt hoặc nộp bảo lãnh 50K', en: 'Stranded 3 turns or pay 50K bail' },
    stayTurns: 3,
    bailAmount: 50,
    visualKey: 'corner_island',
    pathNodeId: 'node-8',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-ninhbinh',
    index: 9,
    name: { vi: 'Ninh Bình', en: 'Ninh Binh' },
    groupId: 'dong_bang_bac_32',
    price: 130,
    rent: [26, 75, 160, 310, 440, 600],
    buildingCost: 75,
    mortgageValue: 65,
    visualKey: 'prop_pagoda',
    pathNodeId: 'node-9',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-haiphong',
    index: 10,
    name: { vi: 'Hải Phòng', en: 'Hai Phong' },
    groupId: 'dong_bang_bac_32',
    price: 140,
    rent: [28, 80, 170, 330, 460, 630],
    buildingCost: 75,
    mortgageValue: 70,
    visualKey: 'prop_port',
    pathNodeId: 'node-10',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-phongnha',
    index: 11,
    name: { vi: 'Phong Nha', en: 'Phong Nha Caves' },
    groupId: 'mien_trung_32',
    price: 150,
    rent: [30, 90, 190, 360, 500, 680],
    buildingCost: 100,
    mortgageValue: 75,
    visualKey: 'prop_bay',
    pathNodeId: 'node-11',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-hue',
    index: 12,
    name: { vi: 'Cố Đô Huế', en: 'Hue Citadel' },
    groupId: 'mien_trung_32',
    price: 160,
    rent: [32, 95, 200, 380, 530, 720],
    buildingCost: 100,
    mortgageValue: 80,
    visualKey: 'prop_citadel',
    pathNodeId: 'node-12',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-hoian',
    index: 13,
    name: { vi: 'Hội An', en: 'Hoi An' },
    groupId: 'mien_trung_32',
    price: 180,
    rent: [36, 105, 220, 420, 580, 780],
    buildingCost: 100,
    mortgageValue: 90,
    visualKey: 'prop_lantern',
    pathNodeId: 'node-13',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-danang',
    index: 14,
    name: { vi: 'Đà Nẵng', en: 'Da Nang' },
    groupId: 'mien_trung_32',
    price: 200,
    rent: [40, 115, 250, 470, 640, 870],
    buildingCost: 100,
    mortgageValue: 100,
    visualKey: 'prop_bridge',
    pathNodeId: 'node-14',
  },
  {
    type: 'TRANSPORT',
    id: 'vnp32-cang-danang',
    index: 15,
    name: { vi: 'Cảng Tiên Sa', en: 'Tien Sa Port' },
    groupId: 'transport_vn_32',
    price: 150,
    rentByCount: [35, 70, 140, 240],
    mortgageValue: 75,
    visualKey: 'tile_ship',
    pathNodeId: 'node-15',
  },
  {
    type: 'FESTIVAL_EVENT',
    id: 'vnp32-festival',
    index: 16,
    name: { vi: 'LỄ HỘI PHÁO HOA', en: 'FESTIVAL ARENA' },
    description: { vi: 'Nhân đôi tiền thuê cho một tỉnh thành của bạn!', en: 'Boost rent multiplier on one of your cities!' },
    multiplierBoost: 2,
    visualKey: 'corner_festival',
    pathNodeId: 'node-16',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-quynhon',
    index: 17,
    name: { vi: 'Quy Nhơn', en: 'Quy Nhon' },
    groupId: 'nam_trung_bo_32',
    price: 220,
    rent: [44, 130, 280, 520, 710, 950],
    buildingCost: 125,
    mortgageValue: 110,
    visualKey: 'prop_beach',
    pathNodeId: 'node-17',
  },
  {
    type: 'CARD',
    id: 'vnp32-chance-1',
    index: 18,
    name: { vi: 'Cơ Hội', en: 'Chance' },
    deckId: 'chance',
    visualKey: 'card_chance',
    pathNodeId: 'node-18',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-nhatrang',
    index: 19,
    name: { vi: 'Nha Trang', en: 'Nha Trang' },
    groupId: 'nam_trung_bo_32',
    price: 240,
    rent: [48, 140, 300, 560, 770, 1030],
    buildingCost: 125,
    mortgageValue: 120,
    visualKey: 'prop_resort',
    pathNodeId: 'node-19',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-dalat',
    index: 20,
    name: { vi: 'Đà Lạt', en: 'Da Lat' },
    groupId: 'nam_trung_bo_32',
    price: 260,
    rent: [52, 155, 330, 610, 830, 1120],
    buildingCost: 125,
    mortgageValue: 130,
    visualKey: 'prop_pine',
    pathNodeId: 'node-20',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-phanthiet',
    index: 21,
    name: { vi: 'Phan Thiết', en: 'Phan Thiet' },
    groupId: 'nam_trung_bo_32',
    price: 280,
    rent: [56, 165, 360, 660, 890, 1190],
    buildingCost: 125,
    mortgageValue: 140,
    visualKey: 'prop_beach',
    pathNodeId: 'node-21',
  },
  {
    type: 'TRANSPORT',
    id: 'vnp32-ben-mientay',
    index: 22,
    name: { vi: 'Bến Miền Tây', en: 'Mien Tay Station' },
    groupId: 'transport_vn_32',
    price: 150,
    rentByCount: [35, 70, 140, 240],
    mortgageValue: 75,
    visualKey: 'tile_bus',
    pathNodeId: 'node-22',
  },
  {
    type: 'UTILITY',
    id: 'vnp32-dien-luc',
    index: 23,
    name: { vi: 'Điện Lực EVN', en: 'EVN Power Utility' },
    groupId: 'utility_vn_32',
    price: 150,
    diceMultipliers: [4, 10],
    mortgageValue: 75,
    visualKey: 'tile_power',
    pathNodeId: 'node-23',
  },
  {
    type: 'AIRPORT',
    id: 'vnp32-airport',
    index: 24,
    name: { vi: 'CHUYẾN BAY NỘI ĐỊA', en: 'DOMESTIC FLIGHT' },
    description: { vi: 'Trả 50K để bay thẳng tới bất kỳ tỉnh thành nào', en: 'Pay 50K to fly directly to any tile' },
    travelFee: 50,
    visualKey: 'corner_airport',
    pathNodeId: 'node-24',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-vungtau',
    index: 25,
    name: { vi: 'Vũng Tàu', en: 'Vung Tau' },
    groupId: 'dong_nam_bo_32',
    price: 300,
    rent: [60, 180, 390, 710, 950, 1280],
    buildingCost: 150,
    mortgageValue: 150,
    visualKey: 'prop_beach',
    pathNodeId: 'node-25',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-cantho',
    index: 26,
    name: { vi: 'Cần Thơ', en: 'Can Tho' },
    groupId: 'dong_nam_bo_32',
    price: 320,
    rent: [64, 195, 420, 760, 1010, 1370],
    buildingCost: 150,
    mortgageValue: 160,
    visualKey: 'prop_floating_market',
    pathNodeId: 'node-26',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-condao',
    index: 27,
    name: { vi: 'Côn Đảo', en: 'Con Dao' },
    groupId: 'dong_nam_bo_32',
    price: 340,
    rent: [68, 205, 440, 800, 1070, 1440],
    buildingCost: 150,
    mortgageValue: 170,
    visualKey: 'prop_resort',
    pathNodeId: 'node-27',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-phuquoc',
    index: 28,
    name: { vi: 'Phú Quốc', en: 'Phu Quoc' },
    groupId: 'dong_nam_bo_32',
    price: 350,
    rent: [70, 210, 460, 830, 1110, 1500],
    buildingCost: 150,
    mortgageValue: 175,
    visualKey: 'prop_resort',
    pathNodeId: 'node-28',
  },
  {
    type: 'TAX',
    id: 'vnp32-tax-2',
    index: 29,
    name: { vi: 'Thuế Tiêu Thụ', en: 'Excise Tax' },
    fixedAmount: 150,
    visualKey: 'tile_tax',
    pathNodeId: 'node-29',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-hanoi',
    index: 30,
    name: { vi: 'Thủ Đô Hà Nội', en: 'Ha Noi Capital' },
    groupId: 'do_thi_dac_biet_32',
    price: 380,
    rent: [80, 240, 510, 910, 1220, 1650],
    buildingCost: 200,
    mortgageValue: 190,
    visualKey: 'prop_metropolis',
    pathNodeId: 'node-30',
  },
  {
    type: 'PROPERTY',
    id: 'vnp32-hcmc',
    index: 31,
    name: { vi: 'TP. Hồ Chí Minh', en: 'Ho Chi Minh City' },
    groupId: 'do_thi_dac_biet_32',
    price: 420,
    rent: [95, 275, 590, 1050, 1380, 1900],
    buildingCost: 200,
    mortgageValue: 210,
    visualKey: 'prop_metropolis',
    pathNodeId: 'node-31',
  },
];

export const VN_PROVINCES_32_PACK: LocationPack = {
  id: 'vn_provinces_32',
  version: '1.0.0',
  effectiveDate: '2026-10-30',
  title: {
    vi: 'Tỉnh Thành 32 Ô (VN Provinces 32)',
    en: 'Vietnam 32-Tile Tournament',
  },
  subtitle: {
    vi: 'Bàn cờ mở rộng 32 ô (8 ô/cạnh) thêm Fansipan, Cát Bà, Phong Nha, Côn Đảo',
    en: 'Expanded 32-tile board with Fansipan, Cat Ba, Phong Nha & Con Dao',
  },
  currency: {
    code: 'VND_K',
    symbol: 'K',
    label: { vi: 'Nghìn Đồng (K)', en: 'Thousand VND (K)' },
  },
  groups: VN_PROVINCES_32_GROUPS,
  tiles: VN_PROVINCES_32_TILES,
  decks: STANDARD_CARD_DECKS,
  compatibleRulesets: ['classic', 'festival', 'business_tour'],
  defaultBoardSkinId: 'diamond_isometric',
};

// ============================================================================
// LOCATION PACK 7: VN PROVINCES 40 TILES (CLASSIC MONOPOLY GRAND PERIMETER)
// ============================================================================
const VN_PROVINCES_40_GROUPS: readonly PropertyGroupDefinition[] = [
  {
    id: 'tay_bac_40',
    name: { vi: 'Tây Bắc Địa Đầu', en: 'Northwest Frontier' },
    colorHex: '#92400e',
    accentHex: '#fef3c7',
    tileIds: ['vnp40-sapa', 'vnp40-hagiang'],
  },
  {
    id: 'vinh_dong_bac_40',
    name: { vi: 'Vịnh & Đông Bắc', en: 'Northeast Gulf' },
    colorHex: '#0284c7',
    accentHex: '#e0f2fe',
    tileIds: ['vnp40-halong', 'vnp40-langson', 'vnp40-thainguyen'],
  },
  {
    id: 'dong_bang_bac_40',
    name: { vi: 'Đồng Bằng Bắc Bộ', en: 'Red River Delta' },
    colorHex: '#d97706',
    accentHex: '#fef3c7',
    tileIds: ['vnp40-ninhbinh', 'vnp40-haiphong', 'vnp40-quangninh'],
  },
  {
    id: 'bac_trung_bo_40',
    name: { vi: 'Bắc Trung Bộ', en: 'North Central Coast' },
    colorHex: '#ea580c',
    accentHex: '#ffedd5',
    tileIds: ['vnp40-thanhhoa', 'vnp40-vinh', 'vnp40-phongnha'],
  },
  {
    id: 'di_san_mien_trung_40',
    name: { vi: 'Di Sản Miền Trung', en: 'Central Heritage' },
    colorHex: '#dc2626',
    accentHex: '#fee2e2',
    tileIds: ['vnp40-hue', 'vnp40-hoian', 'vnp40-danang'],
  },
  {
    id: 'nam_trung_bo_40',
    name: { vi: 'Nam Trung Bộ & Biển', en: 'South Central Coast' },
    colorHex: '#ca8a04',
    accentHex: '#fef9c3',
    tileIds: ['vnp40-quynhon', 'vnp40-nhatrang', 'vnp40-phanthiet'],
  },
  {
    id: 'cao_nguyen_mien_tay_40',
    name: { vi: 'Cao Nguyên & Miền Tây', en: 'Highlands & Delta' },
    colorHex: '#16a34a',
    accentHex: '#dcfce7',
    tileIds: ['vnp40-dalat', 'vnp40-buonmathuot', 'vnp40-cantho'],
  },
  {
    id: 'do_thi_vang_40',
    name: { vi: 'Đô Thị Vàng Đất Việt', en: 'Golden Metropolises' },
    colorHex: '#2563eb',
    accentHex: '#dbeafe',
    tileIds: ['vnp40-hanoi', 'vnp40-hcmc'],
  },
  {
    id: 'transport_40',
    name: { vi: 'Tứ Đại Giao Thông', en: '4 Grand Stations' },
    colorHex: '#334155',
    accentHex: '#f1f5f9',
    tileIds: ['vnp40-ga-hanoi', 'vnp40-cang-haiphong', 'vnp40-cang-danang', 'vnp40-ben-mientay'],
  },
  {
    id: 'utility_40',
    name: { vi: 'Năng Lượng & Cấp Nước', en: 'Power & Water Utilities' },
    colorHex: '#7c3aed',
    accentHex: '#ede9fe',
    tileIds: ['vnp40-evn', 'vnp40-sawaco'],
  },
];

const VN_PROVINCES_40_TILES: readonly TileDefinition[] = [
  // Side 0 (0..9)
  { type: 'START', id: 'vnp40-start', index: 0, name: { vi: 'KHỞI HÀNH', en: 'START' }, description: { vi: '+200K', en: '+200K' }, visualKey: 'corner_start', pathNodeId: 'node-0', salaryBonus: 200 },
  { type: 'PROPERTY', id: 'vnp40-sapa', index: 1, name: { vi: 'Sa Pa', en: 'Sa Pa' }, groupId: 'tay_bac_40', price: 60, rent: [10, 30, 90, 160, 250, 350], buildingCost: 50, mortgageValue: 30, visualKey: 'prop_highland', pathNodeId: 'node-1' },
  { type: 'CARD', id: 'vnp40-comm-1', index: 2, name: { vi: 'Khí Vận', en: 'Community' }, deckId: 'community', visualKey: 'card_community', pathNodeId: 'node-2' },
  { type: 'PROPERTY', id: 'vnp40-hagiang', index: 3, name: { vi: 'Hà Giang', en: 'Ha Giang' }, groupId: 'tay_bac_40', price: 60, rent: [10, 30, 90, 160, 250, 350], buildingCost: 50, mortgageValue: 30, visualKey: 'prop_highland', pathNodeId: 'node-3' },
  { type: 'TAX', id: 'vnp40-tax-income', index: 4, name: { vi: 'Thuế Thu Nhập', en: 'Income Tax' }, fixedAmount: 200, visualKey: 'tile_tax', pathNodeId: 'node-4' },
  { type: 'TRANSPORT', id: 'vnp40-ga-hanoi', index: 5, name: { vi: 'Ga Hà Nội', en: 'Hanoi Central' }, groupId: 'transport_40', price: 200, rentByCount: [25, 50, 100, 200], mortgageValue: 100, visualKey: 'tile_train', pathNodeId: 'node-5' },
  { type: 'PROPERTY', id: 'vnp40-halong', index: 6, name: { vi: 'Hạ Long', en: 'Ha Long' }, groupId: 'vinh_dong_bac_40', price: 100, rent: [14, 40, 110, 210, 320, 450], buildingCost: 50, mortgageValue: 50, visualKey: 'prop_bay', pathNodeId: 'node-6' },
  { type: 'CARD', id: 'vnp40-chance-1', index: 7, name: { vi: 'Cơ Hội', en: 'Chance' }, deckId: 'chance', visualKey: 'card_chance', pathNodeId: 'node-7' },
  { type: 'PROPERTY', id: 'vnp40-langson', index: 8, name: { vi: 'Lạng Sơn', en: 'Lang Son' }, groupId: 'vinh_dong_bac_40', price: 100, rent: [14, 40, 110, 210, 320, 450], buildingCost: 50, mortgageValue: 50, visualKey: 'prop_citadel', pathNodeId: 'node-8' },
  { type: 'PROPERTY', id: 'vnp40-thainguyen', index: 9, name: { vi: 'Thái Nguyên', en: 'Thai Nguyen' }, groupId: 'vinh_dong_bac_40', price: 120, rent: [16, 50, 130, 240, 360, 500], buildingCost: 50, mortgageValue: 60, visualKey: 'prop_pine', pathNodeId: 'node-9' },

  // Side 1 (10..19)
  { type: 'ISLAND', id: 'vnp40-island', index: 10, name: { vi: 'ĐẢO HOANG', en: 'LOST ISLAND' }, description: { vi: 'Cách ly 3 lượt', en: 'Bail 50K' }, stayTurns: 3, bailAmount: 50, visualKey: 'corner_island', pathNodeId: 'node-10' },
  { type: 'PROPERTY', id: 'vnp40-ninhbinh', index: 11, name: { vi: 'Ninh Bình', en: 'Ninh Binh' }, groupId: 'dong_bang_bac_40', price: 140, rent: [20, 60, 150, 280, 420, 580], buildingCost: 100, mortgageValue: 70, visualKey: 'prop_pagoda', pathNodeId: 'node-11' },
  { type: 'UTILITY', id: 'vnp40-evn', index: 12, name: { vi: 'Điện Lực EVN', en: 'EVN Electric' }, groupId: 'utility_40', price: 150, diceMultipliers: [4, 10], mortgageValue: 75, visualKey: 'tile_power', pathNodeId: 'node-12' },
  { type: 'PROPERTY', id: 'vnp40-haiphong', index: 13, name: { vi: 'Hải Phòng', en: 'Hai Phong' }, groupId: 'dong_bang_bac_40', price: 140, rent: [20, 60, 150, 280, 420, 580], buildingCost: 100, mortgageValue: 70, visualKey: 'prop_port', pathNodeId: 'node-13' },
  { type: 'PROPERTY', id: 'vnp40-quangninh', index: 14, name: { vi: 'Quảng Ninh', en: 'Quang Ninh' }, groupId: 'dong_bang_bac_40', price: 160, rent: [24, 70, 180, 320, 470, 640], buildingCost: 100, mortgageValue: 80, visualKey: 'prop_bay', pathNodeId: 'node-14' },
  { type: 'TRANSPORT', id: 'vnp40-cang-haiphong', index: 15, name: { vi: 'Cảng Hải Phòng', en: 'Hai Phong Port' }, groupId: 'transport_40', price: 200, rentByCount: [25, 50, 100, 200], mortgageValue: 100, visualKey: 'tile_ship', pathNodeId: 'node-15' },
  { type: 'PROPERTY', id: 'vnp40-thanhhoa', index: 16, name: { vi: 'Thanh Hóa', en: 'Thanh Hoa' }, groupId: 'bac_trung_bo_40', price: 180, rent: [28, 80, 200, 360, 520, 700], buildingCost: 100, mortgageValue: 90, visualKey: 'prop_citadel', pathNodeId: 'node-16' },
  { type: 'CARD', id: 'vnp40-comm-2', index: 17, name: { vi: 'Khí Vận', en: 'Community' }, deckId: 'community', visualKey: 'card_community', pathNodeId: 'node-17' },
  { type: 'PROPERTY', id: 'vnp40-vinh', index: 18, name: { vi: 'TP. Vinh', en: 'Vinh City' }, groupId: 'bac_trung_bo_40', price: 180, rent: [28, 80, 200, 360, 520, 700], buildingCost: 100, mortgageValue: 90, visualKey: 'prop_citadel', pathNodeId: 'node-18' },
  { type: 'PROPERTY', id: 'vnp40-phongnha', index: 19, name: { vi: 'Phong Nha', en: 'Phong Nha Caves' }, groupId: 'bac_trung_bo_40', price: 200, rent: [32, 90, 230, 410, 580, 780], buildingCost: 100, mortgageValue: 100, visualKey: 'prop_bay', pathNodeId: 'node-19' },

  // Side 2 (20..29)
  { type: 'FESTIVAL_EVENT', id: 'vnp40-festival', index: 20, name: { vi: 'LỄ HỘI QUỐC GIA', en: 'FESTIVAL ARENA' }, description: { vi: 'Nhân đôi tiền thuê', en: 'Boost rent x2' }, multiplierBoost: 2, visualKey: 'corner_festival', pathNodeId: 'node-20' },
  { type: 'PROPERTY', id: 'vnp40-hue', index: 21, name: { vi: 'Cố Đô Huế', en: 'Hue Citadel' }, groupId: 'di_san_mien_trung_40', price: 220, rent: [36, 100, 260, 460, 650, 860], buildingCost: 150, mortgageValue: 110, visualKey: 'prop_citadel', pathNodeId: 'node-21' },
  { type: 'CARD', id: 'vnp40-chance-2', index: 22, name: { vi: 'Cơ Hội', en: 'Chance' }, deckId: 'chance', visualKey: 'card_chance', pathNodeId: 'node-22' },
  { type: 'PROPERTY', id: 'vnp40-hoian', index: 23, name: { vi: 'Hội An', en: 'Hoi An' }, groupId: 'di_san_mien_trung_40', price: 220, rent: [36, 100, 260, 460, 650, 860], buildingCost: 150, mortgageValue: 110, visualKey: 'prop_lantern', pathNodeId: 'node-23' },
  { type: 'PROPERTY', id: 'vnp40-danang', index: 24, name: { vi: 'Đà Nẵng', en: 'Da Nang' }, groupId: 'di_san_mien_trung_40', price: 240, rent: [40, 110, 290, 510, 720, 950], buildingCost: 150, mortgageValue: 120, visualKey: 'prop_bridge', pathNodeId: 'node-24' },
  { type: 'TRANSPORT', id: 'vnp40-cang-danang', index: 25, name: { vi: 'Cảng Đà Nẵng', en: 'Da Nang Port' }, groupId: 'transport_40', price: 200, rentByCount: [25, 50, 100, 200], mortgageValue: 100, visualKey: 'tile_ship', pathNodeId: 'node-25' },
  { type: 'PROPERTY', id: 'vnp40-quynhon', index: 26, name: { vi: 'Quy Nhơn', en: 'Quy Nhon' }, groupId: 'nam_trung_bo_40', price: 260, rent: [44, 120, 320, 560, 790, 1040], buildingCost: 150, mortgageValue: 130, visualKey: 'prop_beach', pathNodeId: 'node-26' },
  { type: 'PROPERTY', id: 'vnp40-nhatrang', index: 27, name: { vi: 'Nha Trang', en: 'Nha Trang' }, groupId: 'nam_trung_bo_40', price: 260, rent: [44, 120, 320, 560, 790, 1040], buildingCost: 150, mortgageValue: 130, visualKey: 'prop_resort', pathNodeId: 'node-27' },
  { type: 'UTILITY', id: 'vnp40-sawaco', index: 28, name: { vi: 'Cấp Nước Sawaco', en: 'Water Supply' }, groupId: 'utility_40', price: 150, diceMultipliers: [4, 10], mortgageValue: 75, visualKey: 'tile_power', pathNodeId: 'node-28' },
  { type: 'PROPERTY', id: 'vnp40-phanthiet', index: 29, name: { vi: 'Phan Thiết', en: 'Phan Thiet' }, groupId: 'nam_trung_bo_40', price: 280, rent: [48, 130, 350, 610, 860, 1130], buildingCost: 150, mortgageValue: 140, visualKey: 'prop_beach', pathNodeId: 'node-29' },

  // Side 3 (30..39)
  { type: 'AIRPORT', id: 'vnp40-airport', index: 30, name: { vi: 'CHUYẾN BAY NỘI ĐỊA', en: 'DOMESTIC FLIGHT' }, description: { vi: 'Bay tự do 50K', en: 'Fly anywhere 50K' }, travelFee: 50, visualKey: 'corner_airport', pathNodeId: 'node-30' },
  { type: 'PROPERTY', id: 'vnp40-dalat', index: 31, name: { vi: 'Đà Lạt', en: 'Da Lat' }, groupId: 'cao_nguyen_mien_tay_40', price: 300, rent: [52, 140, 380, 660, 930, 1220], buildingCost: 200, mortgageValue: 150, visualKey: 'prop_pine', pathNodeId: 'node-31' },
  { type: 'PROPERTY', id: 'vnp40-buonmathuot', index: 32, name: { vi: 'Buôn Ma Thuột', en: 'Buon Ma Thuot' }, groupId: 'cao_nguyen_mien_tay_40', price: 300, rent: [52, 140, 380, 660, 930, 1220], buildingCost: 200, mortgageValue: 150, visualKey: 'prop_highland', pathNodeId: 'node-32' },
  { type: 'CARD', id: 'vnp40-comm-3', index: 33, name: { vi: 'Khí Vận', en: 'Community' }, deckId: 'community', visualKey: 'card_community', pathNodeId: 'node-33' },
  { type: 'PROPERTY', id: 'vnp40-cantho', index: 34, name: { vi: 'Cần Thơ', en: 'Can Tho' }, groupId: 'cao_nguyen_mien_tay_40', price: 320, rent: [56, 155, 410, 710, 1000, 1320], buildingCost: 200, mortgageValue: 160, visualKey: 'prop_floating_market', pathNodeId: 'node-34' },
  { type: 'TRANSPORT', id: 'vnp40-ben-mientay', index: 35, name: { vi: 'Bến Miền Tây', en: 'Mien Tay Station' }, groupId: 'transport_40', price: 200, rentByCount: [25, 50, 100, 200], mortgageValue: 100, visualKey: 'tile_bus', pathNodeId: 'node-35' },
  { type: 'CARD', id: 'vnp40-chance-3', index: 36, name: { vi: 'Cơ Hội', en: 'Chance' }, deckId: 'chance', visualKey: 'card_chance', pathNodeId: 'node-36' },
  { type: 'PROPERTY', id: 'vnp40-hanoi', index: 37, name: { vi: 'Thủ Đô Hà Nội', en: 'Ha Noi Capital' }, groupId: 'do_thi_vang_40', price: 350, rent: [70, 200, 500, 850, 1150, 1500], buildingCost: 200, mortgageValue: 175, visualKey: 'prop_metropolis', pathNodeId: 'node-37' },
  { type: 'TAX', id: 'vnp40-tax-luxury', index: 38, name: { vi: 'Thuế Siêu Lợi Nhuận', en: 'Super Tax' }, fixedAmount: 100, visualKey: 'tile_tax', pathNodeId: 'node-38' },
  { type: 'PROPERTY', id: 'vnp40-hcmc', index: 39, name: { vi: 'TP. Hồ Chí Minh', en: 'Ho Chi Minh City' }, groupId: 'do_thi_vang_40', price: 400, rent: [90, 260, 560, 1000, 1350, 1800], buildingCost: 200, mortgageValue: 200, visualKey: 'prop_metropolis', pathNodeId: 'node-39' },
];

export const VN_PROVINCES_40_PACK: LocationPack = {
  id: 'vn_provinces_40',
  version: '1.0.0',
  effectiveDate: '2026-10-30',
  title: {
    vi: 'Tỉnh Thành 40 Ô Cổ Điển (VN Grand 40)',
    en: 'Vietnam 40-Tile Grand Tour',
  },
  subtitle: {
    vi: 'Bàn cờ 40 ô tỷ phú chuẩn mực Việt Nam (10 ô/cạnh) đầy đủ 22 bất động sản, 4 nhà ga, 2 tiện ích',
    en: 'Standard 40-tile board across Vietnam with 22 properties, 4 stations, 2 utilities & 2 taxes',
  },
  currency: {
    code: 'VND_K',
    symbol: 'K',
    label: { vi: 'Nghìn Đồng (K)', en: 'Thousand VND (K)' },
  },
  groups: VN_PROVINCES_40_GROUPS,
  tiles: VN_PROVINCES_40_TILES,
  decks: STANDARD_CARD_DECKS,
  compatibleRulesets: ['classic', 'festival', 'business_tour'],
  defaultBoardSkinId: 'diamond_isometric',
};

export const LOCATION_PACK_REGISTRY: Readonly<Record<string, LocationPack>> = {
  vn_provinces: VN_PROVINCES_PACK,
  vn_provinces_32: VN_PROVINCES_32_PACK,
  vn_provinces_40: VN_PROVINCES_40_PACK,
  vn_streets: VN_STREETS_PACK,
  international: INTERNATIONAL_PACK,
  famous_seas: FAMOUS_SEAS_PACK,
  world_islands: WORLD_ISLANDS_PACK,
  // Shown to players only while the holiday is on; see holidays.ts.
  ...createHolidayPacks(VN_PROVINCES_PACK, VN_PROVINCES_40_PACK),
};

// ============================================================================
// 32 DISTINCT PLAYER TOKENS CATALOGUE (Section 09.1)
// ============================================================================
const BASE_COLORS = [
  ['#ef4444', '#fecaca'],
  ['#3b82f6', '#bfdbfe'],
  ['#eab308', '#fef08a'],
  ['#10b981', '#a7f3d0'],
  ['#ec4899', '#fbcfe8'],
  ['#8b5cf6', '#ddd6fe'],
  ['#f97316', '#fed7aa'],
  ['#06b6d4', '#a5f3fc'],
];

const ACCESSORIES: TokenCatalogueItem['accessory'][] = [
  'crown',
  'hat',
  'glasses',
  'cape',
  'headphones',
  'star',
  'briefcase',
  'helm',
];

const TOKEN_NAMES_VI = [
  'Long Vương', 'Phượng Hoàng', 'Chiến Binh Rồng', 'Thương Gia Sài Gòn',
  'Nữ Hoàng Đảo Ngọc', 'Phi Công Siêu Thanh', 'Kiến Trúc Sư Vàng', 'Thuyền Trưởng Biển Đông',
  'Tỷ Phú Phố Cổ', 'Nhà Đầu Tư Mạo Hiểm', 'Đại Sứ Du Lịch', 'Chủ tịch Tập Đoàn',
  'Nghệ Sĩ Đường Phố', 'Kỹ Sư Cầu Cảng', 'Chuyên Gia Địa Ốc', 'Vua Khách Sạn',
  'Kỵ Sĩ Gió', 'Nhà Thám Hiểm', 'Đầu Bếp Hoàng Gia', 'Đạo Diễn Lễ Hội',
  'Ngôi Sao Nhạc Pop', 'Vận Động Viên Vàng', 'Nhà Khoa Học Trẻ', 'Thợ Săn Kho Báu',
  'Công Chúa Tuyết', 'Hiệp Sĩ Mặt Trời', 'Phù Thủy Thời Gian', 'Thần Tài Gõ Cửa',
  'Lữ Khách Cao Nguyên', 'Sứ Giả Hòa Bình', 'Ông Trùm Bến Cảng', 'Huyền Thoại Tỷ Phú',
];

export const TOKEN_CATALOGUE: readonly TokenCatalogueItem[] = Array.from({ length: 32 }, (_, idx) => {
  const num = String(idx + 1).padStart(2, '0');
  const [primaryColor, secondaryColor] = BASE_COLORS[idx % BASE_COLORS.length];
  const accessory = ACCESSORIES[idx % ACCESSORIES.length];
  return {
    id: `token-${num}`,
    name: {
      vi: TOKEN_NAMES_VI[idx],
      en: `Tycoon #${num} (${TOKEN_NAMES_VI[idx]})`,
    },
    primaryColor,
    secondaryColor,
    accessory,
  };
});

/** Short names read well on small screens and need no translation. */
export const BOT_NAMES: readonly string[] = ['Mai', 'Bảo', 'Linh', 'Khoa', 'Vy', 'Nam', 'Hoa', 'Tuấn'];
