import * as THREE from 'three';
import { imageUrl, loadImage } from '../game/assets';
import { LocationPack, PropertyState, TileDefinition } from '../packages/game-core/types';
import { TileSpot } from './layout';

const PX = 120;
export const FONT = '"Be Vietnam Pro", "Noto Sans SC", "Noto Sans JP", "Noto Sans KR", system-ui, sans-serif';

export interface TileFace {
  readonly name: string;
  /** Bottom line: price, rent or fee. */
  readonly tag: string;
  readonly ownerColor: string | null;
  readonly mortgaged: string | null;
  readonly festival: number;
}

const TINT: Partial<Record<TileDefinition['type'], string>> = {
  CARD: '#fff1c9', TAX: '#ffe3d6', TRANSPORT: '#e6f1fb', UTILITY: '#f0e9fb',
  START: '#ffe1d2', ISLAND: '#fff0c4', JAIL: '#fff0c4', FESTIVAL_EVENT: '#ffe0ea', FREE_PARKING: '#ffe0ea', AIRPORT: '#dcf0fb',
};

const LINE = 1.12;

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number, max: number, min: number, height = Infinity): { size: number; lines: string[]; fits: boolean } {
  // Chinese and Japanese have no spaces, so they may break between any two characters.
  const cjk = /[\u3040-\u30ff\u4e00-\u9fff]/.test(text);
  const units = cjk ? [...text] : text.split(' ');
  const glue = cjk ? '' : ' ';
  // One smaller line reads better than a word cut in two.
  if (cjk && maxLines > 1) {
    const one = wrap(ctx, text, width, 1, max, 28);
    if (one.fits) return one;
  }
  let lines: string[] = [];
  for (let size = max; size >= min; size -= 2) {
    ctx.font = `800 ${size}px ${FONT}`;
    lines = [];
    let line = '';
    let fits = true;
    for (const u of units) {
      const next = line ? line + glue + u : u;
      if (ctx.measureText(next).width <= width) line = next;
      else {
        if (!line) fits = false;
        if (line) lines.push(line);
        line = u;
        if (ctx.measureText(u).width > width) fits = false;
      }
    }
    lines.push(line);
    if (fits && lines.length <= maxLines && lines.length * size * LINE <= height) return { size, lines, fits };
  }
  return { size: min, lines: lines.slice(0, maxLines), fits: false };
}

function drawText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, height: number, color: string, max: number, lines = 2): void {
  const t = wrap(ctx, text, width, lines, max, 18, height);
  ctx.font = `800 ${t.size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lh = t.size * LINE;
  t.lines.forEach((line, i) => ctx.fillText(line, x, y + height / 2 + (i - (t.lines.length - 1) / 2) * lh));
}

function drawImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, x: number, y: number, w: number, h: number): void {
  if (!img) return;
  const iw = img.naturalWidth || 100, ih = img.naturalHeight || 100;
  const s = Math.min(w / iw, h / ih);
  ctx.drawImage(img, x + (w - iw * s) / 2, y + (h - ih * s) / 2, iw * s, ih * s);
}

function pill(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, maxWidth: number, bg: string, fg: string, size = 32): void {
  let px = size;
  do ctx.font = `800 ${px}px ${FONT}`;
  while (ctx.measureText(text).width > maxWidth - 28 && --px > 16);
  const w = Math.min(maxWidth, ctx.measureText(text).width + 30);
  const h = size * 1.5;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 1);
}

export const BAND = 0.72;

/** One tile's printed face. Redrawn only when something on it changes. */
export class TileTexture {
  readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private signature = '';

  constructor(
    private readonly tile: TileDefinition,
    private readonly spot: TileSpot,
    private readonly groupColor: string | null,
    private readonly turn: number,
    private readonly image: HTMLImageElement | null,
    private readonly paper: string,
    /** Names are smaller on the 24-space board, where the camera is closer. */
    private readonly small: boolean
  ) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(spot.w * PX);
    canvas.height = Math.round(spot.d * PX);
    this.ctx = canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
  }

  static async create(location: LocationPack, tile: TileDefinition, spot: TileSpot, turn: number, paper: string): Promise<TileTexture> {
    const group = 'groupId' in tile ? location.groups.find((g) => g.id === tile.groupId) : undefined;
    const image = await loadImage(imageUrl(`tiles/${tile.visualKey}`));
    return new TileTexture(tile, spot, tile.type === 'PROPERTY' ? (group?.colorHex ?? null) : null, turn, image, paper, location.tiles.length <= 24);
  }

  draw(face: TileFace): void {
    const signature = JSON.stringify(face);
    if (signature === this.signature) return;
    this.signature = signature;
    const { ctx, spot, tile } = this;
    const W = ctx.canvas.width, H = ctx.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = TINT[tile.type] ?? this.paper;
    ctx.fillRect(0, 0, W, H);
    if (spot.corner) this.corner(face, W, H);
    else this.side(face, W, H);
    this.texture.needsUpdate = true;
  }

  private corner(face: TileFace, W: number, H: number): void {
    const { ctx } = this;
    ctx.translate(W / 2, H / 2);
    ctx.rotate(this.turn);
    const diamond = this.turn !== 0;
    const s = diamond ? 270 : 300;
    drawImage(ctx, this.image, -s / 2, diamond ? -205 : -215, s, s);
    drawText(ctx, face.name, 0, diamond ? 74 : 92, diamond ? 330 : 420, 84, '#3a2a1c', (diamond ? 42 : 50) - (this.small ? 8 : 0));
    if (face.tag) pill(ctx, face.tag, 0, diamond ? 190 : 200, diamond ? 190 : 300, '#ffffffd0', '#5a4632', 30);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.strokeStyle = '#0000001f';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, W - 6, H - 6);
  }

  private side(face: TileFace, W: number, H: number): void {
    const { ctx, spot } = this;
    const band = this.groupColor ? BAND * PX : 0;
    let x = 0, y = 0, w = W, h = H;
    if (band) {
      ctx.fillStyle = this.groupColor!;
      if (spot.inner === 'top') { ctx.fillRect(0, 0, W, band); y = band; h -= band; }
      if (spot.inner === 'bottom') { ctx.fillRect(0, H - band, W, band); h -= band; }
      if (spot.inner === 'left') { ctx.fillRect(0, 0, band, H); x = band; w -= band; }
      if (spot.inner === 'right') { ctx.fillRect(W - band, 0, band, H); w -= band; }
      ctx.fillStyle = '#00000026';
      if (spot.inner === 'top') ctx.fillRect(0, band - 4, W, 4);
      if (spot.inner === 'bottom') ctx.fillRect(0, H - band, W, 4);
      if (spot.inner === 'left') ctx.fillRect(band - 4, 0, 4, H);
      if (spot.inner === 'right') ctx.fillRect(W - band, 0, 4, H);
    }
    if (face.festival > 1) { ctx.fillStyle = '#ffd3e2'; ctx.fillRect(x, y, w, h); }
    if (face.ownerColor) {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = face.ownerColor;
      ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = 1;
    }
    // Clear of the owner's frame, except where the coloured band already keeps the distance.
    const pad = band && spot.inner === 'top' ? 14 : 32;
    const max = this.small ? 32 : 40;
    const tagBg = face.ownerColor ?? '#ffffff';
    const tagFg = face.ownerColor ? '#ffffff' : '#7a4a10';
    if (w > h) {
      const iw = Math.min(h - 40, w * 0.44);
      drawImage(ctx, this.image, x + 14, y + (h - iw) / 2, iw, iw);
      const tx = x + 14 + iw + (w - iw - 14) / 2;
      const tw = w - iw - 40;
      drawText(ctx, face.name, tx, y + 24, tw, h * 0.52, '#33261a', max, 3);
      if (face.tag) pill(ctx, face.tag, tx, y + h - 58, tw, tagBg, tagFg, 32);
    } else {
      drawText(ctx, face.name, W / 2, y + pad, W - 64, 76, '#33261a', max);
      const top = y + pad + 82;
      // Houses on this edge stand between the viewer and the space, so the price moves up, out of their way.
      const up = spot.inner === 'bottom' && face.tag !== '';
      drawImage(ctx, this.image, 34, top + (up ? 58 : 0), W - 68, y + h - top - (up ? 72 : 82));
      if (face.tag) pill(ctx, face.tag, W / 2, up ? top + 26 : y + h - 50, W - 60, tagBg, tagFg, 34);
    }
    if (face.mortgaged) {
      ctx.fillStyle = '#5b6470b8';
      ctx.fillRect(x, y, w, h);
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(-0.3);
      pill(ctx, face.mortgaged, 0, 0, w * 1.02, '#ffffff', '#4a525c', 38);
      ctx.restore();
    }
    ctx.lineWidth = face.ownerColor ? 26 : 5;
    ctx.strokeStyle = face.ownerColor ?? '#0000001f';
    const o = ctx.lineWidth / 2;
    ctx.strokeRect(o, o, W - o * 2, H - o * 2);
  }

  dispose(): void {
    this.texture.dispose();
  }
}

export const levelOf = (p: PropertyState | undefined): number => (!p ? 0 : p.hasHotel ? 5 : p.houses);

/** Middle of the board: a bronze-drum star, or the picture in images/ui/board-center. */
export async function centerTexture(gold: string, ground: string): Promise<THREE.CanvasTexture> {
  const S = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(S / 2, S / 2);
  ctx.beginPath();
  ctx.arc(0, 0, S / 2, 0, Math.PI * 2);
  ctx.clip();
  const custom = await loadImage(imageUrl('ui/board-center'));
  if (custom) {
    const s = Math.max(S / (custom.naturalWidth || S), S / (custom.naturalHeight || S));
    const w = (custom.naturalWidth || S) * s, h = (custom.naturalHeight || S) * s;
    ctx.drawImage(custom, -w / 2, -h / 2, w, h);
  } else {
    ctx.fillStyle = ground;
    ctx.fillRect(-S / 2, -S / 2, S, S);
    ctx.strokeStyle = ctx.fillStyle = gold;
    // Quiet enough for the dice to stand out.
    ctx.globalAlpha = 0.42;
    const ring = (r: number, width: number) => {
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    };
    const around = (n: number, fn: () => void) => {
      for (let i = 0; i < n; i++) {
        ctx.save();
        ctx.rotate((i / n) * Math.PI * 2);
        fn();
        ctx.restore();
      }
    };
    [500, 408, 310].forEach((r, i) => ring(r, i === 0 ? 12 : 5));
    around(28, () => { ctx.beginPath(); ctx.arc(0, -363, 26, 0, Math.PI * 2); ctx.lineWidth = 6; ctx.stroke(); ctx.beginPath(); ctx.arc(0, -363, 9, 0, Math.PI * 2); ctx.fill(); });
    around(14, () => { ctx.beginPath(); ctx.moveTo(-30, -96); ctx.lineTo(0, -276); ctx.lineTo(30, -96); ctx.fill(); });
    ctx.beginPath();
    ctx.arc(0, 0, 112, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = ground;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
