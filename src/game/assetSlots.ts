/**
 * Every replaceable sound and picture in the game.
 * `npm run assets` reads this list to build public/assets/manifest.json and the README tables.
 */
export interface AssetSlot {
  /** Path without extension, relative to public/assets/<audio|images>/ */
  readonly name: string;
  /** Shown in the README. */
  readonly use: string;
}

export const AUDIO_EXTENSIONS = ['mp3', 'ogg', 'm4a', 'wav'] as const;
export const IMAGE_EXTENSIONS = ['png', 'webp', 'jpg', 'jpeg', 'svg'] as const;

export const AUDIO_SLOTS = [
  { name: 'bgm-title', use: 'Title screen music (loops)' },
  { name: 'bgm-game', use: 'Match music (loops)' },
  { name: 'ui-click', use: 'Pressing a button, picking a space' },
  { name: 'ui-open', use: 'Opening a panel or card' },
  { name: 'ui-error', use: 'An action that is not allowed' },
  { name: 'turn-start', use: 'Your turn starts' },
  { name: 'dice-roll', use: 'Dice rolling' },
  { name: 'dice-land', use: 'Dice stopping' },
  { name: 'dice-double', use: 'Rolling doubles' },
  { name: 'token-step', use: 'Each space passed on foot, by scooter or by car (pitch rises step by step)' },
  { name: 'token-land', use: 'Arriving on a space' },
  { name: 'token-fly', use: 'Plane taking off from the airport' },
  { name: 'salary', use: 'Passing the start and getting paid' },
  { name: 'buy', use: 'Buying land' },
  { name: 'build', use: 'Building a house or hotel' },
  { name: 'coin-in', use: 'Receiving money' },
  { name: 'coin-out', use: 'Paying rent or tax' },
  { name: 'card-flip', use: 'Turning over a Chance or Community card' },
  { name: 'jail', use: 'Being sent to the island' },
  { name: 'release', use: 'Leaving the island' },
  { name: 'festival', use: 'Holding a festival, raising rent' },
  { name: 'auction-start', use: 'Auction starts' },
  { name: 'auction-bid', use: 'Someone bids' },
  { name: 'auction-won', use: 'Auction won' },
  { name: 'trade', use: 'Trade completed' },
  { name: 'bankrupt', use: 'Someone goes bankrupt' },
  { name: 'win', use: 'Match over, winner announced' },
] as const satisfies readonly AssetSlot[];

export type SoundName = (typeof AUDIO_SLOTS)[number]['name'];

export const IMAGE_SLOTS: readonly AssetSlot[] = [
  { name: 'ui/logo', use: "Title screen logo (replaces the game's name)" },
  { name: 'ui/title-background', use: 'Title screen background, ideally 1920×1080 or larger' },
  { name: 'ui/board-center', use: 'Picture in the middle of the board, square, ideally 1024×1024 or larger' },
  { name: 'tiles/prop_highland', use: 'Mountains: Sa Pa, Ha Giang, Fansipan' },
  { name: 'tiles/prop_bay', use: 'Bays: Ha Long, Cat Ba, Phong Nha' },
  { name: 'tiles/prop_pagoda', use: 'Pagoda: Ninh Binh' },
  { name: 'tiles/prop_port', use: 'Port: Hai Phong' },
  { name: 'tiles/prop_citadel', use: 'Citadel: Hue, Lang Son' },
  { name: 'tiles/prop_lantern', use: 'Lanterns: Hoi An' },
  { name: 'tiles/prop_bridge', use: 'Bridge: Da Nang' },
  { name: 'tiles/prop_coast', use: 'Coast: Quy Nhon' },
  { name: 'tiles/prop_beach', use: 'Beach: Phan Thiet, Vung Tau (32-space board)' },
  { name: 'tiles/prop_resort', use: 'Resort: Nha Trang' },
  { name: 'tiles/prop_island_resort', use: 'Island: Phu Quoc' },
  { name: 'tiles/prop_pine', use: 'Pine forest: Da Lat' },
  { name: 'tiles/prop_tower', use: 'Lighthouse: Vung Tau' },
  { name: 'tiles/prop_market', use: 'Floating market: Can Tho' },
  { name: 'tiles/prop_floating_market', use: 'Floating market: Can Tho (32- and 40-space boards)' },
  { name: 'tiles/prop_capital', use: 'Capital: Ha Noi' },
  { name: 'tiles/prop_metropolis', use: 'Metropolis: Ho Chi Minh City' },
  { name: 'tiles/tile_train', use: 'Train station' },
  { name: 'tiles/tile_ship', use: 'Harbour' },
  { name: 'tiles/tile_bus', use: 'Bus station' },
  { name: 'tiles/tile_power', use: 'Power and water' },
  { name: 'tiles/tile_tax', use: 'Tax' },
  { name: 'tiles/card_community', use: 'Community card space' },
  { name: 'tiles/card_chance', use: 'Chance card space' },
  { name: 'tiles/corner_start', use: 'Corner: start' },
  { name: 'tiles/corner_island', use: 'Corner: island' },
  { name: 'tiles/corner_festival', use: 'Corner: festival' },
  { name: 'tiles/corner_airport', use: 'Corner: airport' },
  { name: 'cards/rocket', use: 'Card: advance to the start' },
  { name: 'cards/dividend', use: 'Card: investment dividend' },
  { name: 'cards/festival', use: 'Card: host a festival' },
  { name: 'cards/tax', use: 'Card: infrastructure fee' },
  { name: 'cards/shield', use: 'Card: leave the island for free' },
  { name: 'cards/repair', use: 'Card: building repairs' },
  { name: 'cards/treasure', use: 'Card: export bonus' },
  { name: 'cards/gift', use: 'Card: anniversary gift' },
  { name: 'cards/scholarship', use: 'Card: scholarship fund' },
  { name: 'cards/island', use: 'Card: storm, go to the island' },
  { name: 'cards/refund', use: 'Card: tax refund' },
];
