/** Board geometry, in board units. Index 0 is the front corner and play runs clockwise. */
export const CORNER = 4;
export const TILE_W = 2.6;

export interface TileSpot {
  readonly index: number;
  readonly x: number;
  readonly z: number;
  /** Size along the texture's own axes. */
  readonly w: number;
  readonly d: number;
  readonly rotation: number;
  readonly corner: boolean;
  /** Which edge of the picture touches the middle of the board. */
  readonly inner: 'top' | 'bottom' | 'left' | 'right';
}

export interface BoardLayout {
  readonly spots: readonly TileSpot[];
  /** Half of the full board width. */
  readonly half: number;
  readonly rotation: number;
}

export function createLayout(count: number, square: boolean): BoardLayout {
  const perSide = count / 4;
  const half = CORNER + ((perSide - 1) * TILE_W) / 2;
  const h = half - CORNER / 2;
  const spots: TileSpot[] = [];
  for (let index = 0; index < count; index++) {
    const side = Math.floor(index / perSide);
    const step = index % perSide;
    const along = step === 0 ? h : h - CORNER / 2 - TILE_W * (step - 0.5);
    const [x, z] = [[along, h], [-h, along], [-along, -h], [h, -along]][side];
    if (step === 0) {
      spots.push({ index, x, z, w: CORNER, d: CORNER, rotation: 0, corner: true, inner: 'top' });
    } else if (side % 2 === 0) {
      spots.push({ index, x, z, w: TILE_W, d: CORNER, rotation: 0, corner: false, inner: side === 0 ? 'top' : 'bottom' });
    } else if (square) {
      spots.push({ index, x, z, w: CORNER, d: TILE_W, rotation: 0, corner: false, inner: side === 1 ? 'right' : 'left' });
    } else {
      // Turned a quarter so "up" always points away from the viewer and names stay readable.
      spots.push({ index, x, z, w: TILE_W, d: CORNER, rotation: Math.PI / 2, corner: false, inner: side === 1 ? 'bottom' : 'top' });
    }
  }
  return { spots, half, rotation: square ? 0 : -Math.PI / 4 };
}

/** Where pawns stand on a tile, relative to its centre in the tile's own axes. */
export function pawnSlots(count: number, spot: TileSpot): [number, number][] {
  if (count === 1) return [[0, 0]];
  const cols = count === 2 && !spot.corner && spot.d > spot.w ? 1 : count <= 4 ? 2 : 3;
  const rows = Math.ceil(count / cols);
  const gx = (spot.w - 0.4) / cols;
  const gz = (spot.d - 0.5) / rows;
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, count - row * cols);
    return [((i % cols) - (inRow - 1) / 2) * gx, (row - (rows - 1) / 2) * gz];
  });
}
