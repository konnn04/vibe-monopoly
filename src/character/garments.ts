import * as THREE from 'three';
import { armW, buildBody, EYE, foot as footShape, HEAD, headShape, J, legRadius, legW, onFace, skirtW, sleeve, sole as soleShape, torsoAt, torsoRings, torsoW } from './body';
import { buildHair, shell } from './hair';
import { DYES, Look, SKINS } from './look';
import { chibi } from './shape';
import { B, dark, light, mix, Ring, Sew, Stitch, V3 } from './sew';

type Paint = NonNullable<Stitch['paint']>;
const WHITE = '#fdfbf5', GOLD = '#f2bf3b', STEEL = '#cfd4dc';
const SIDES = [1, -1] as const;
const angle = (x: number, z: number): number => Math.atan2(x, z);
const wave = (v: number, size: number): boolean => ((v / size) % 1 + 1) % 1 < 0.5;
const frontZ = (y: number, ease: number, x = 0): number => { const [rx, rz] = torsoAt(Math.max(0.7, y)); return (rz + ease) * Math.sqrt(Math.max(0, 1 - (x / (rx + ease)) ** 2)); };

// ---- tops ------------------------------------------------------------------------------------

interface Top {
  /** Sleeve end; 0 for none. */
  sleeve: number;
  cuff?: 'accent' | 'dark';
  wide?: number;
  hem: number;
  ease?: number;
  flare?: number;
  gloss?: number;
  /** Open front showing a shirt of the accent colour. */
  open?: boolean;
  /** v: V neck; low: vest neckline. */
  neck?: 'v' | 'low';
  paint?: (c: string, a: string) => Paint;
  more?: (k: Sew, c: string, a: string) => void;
}

const collar = (k: Sew, c: string, ease = 0.02) => {
  for (const s of SIDES) k.box(0.075, 0.014, 0.05, c, { at: [s * 0.045, 1.138, 0.082 + ease], rot: [0.95, s * 0.35, s * -0.5], bone: B.chest });
  k.tube([{ y: 1.12, rx: 0.1, rz: 0.092 }, { y: 1.165, rx: 0.088, rz: 0.086 }], c, { bone: B.chest, caps: false, sides: 18, paint: (x, _y, z) => (Math.abs(angle(x, z)) < 0.35 ? null : c) });
};
const buttons = (k: Sew, c: string, ease: number, from = 0.75, to = 1.08, n = 4, x = 0) => {
  for (let i = 0; i < n; i++) { const y = from + ((to - from) * i) / (n - 1); k.ball(0.0115, c, { at: [x, y, frontZ(y, ease, x) + 0.003], scale: [1, 1, 0.5], bone: torsoW, gloss: 0.6 }, 8); }
};
const strip = (k: Sew, c: string, ease: number, from: number, to: number, w = 0.02, gloss = 0.1, metal = 0) => {
  const n = 7;
  for (let i = 0; i < n; i++) { const y = from + ((to - from) * (i + 0.5)) / n; k.box(w, (to - from) / n + 0.004, 0.01, c, { at: [0, y, frontZ(y, ease) + 0.002], bone: torsoW, gloss, metal }); }
};
let tucked = true;
const belt = (k: Sew, c: string, y: number, ease: number, buckle = GOLD) => {
  if (!tucked) return;
  const [rx, rz] = torsoAt(y);
  k.tube([{ y: y - 0.02, rx: rx + ease, rz: rz + ease }, { y: y + 0.02, rx: rx + ease, rz: rz + ease }], c, { bone: torsoW, caps: false, gloss: 0.4 });
  k.box(0.05, 0.042, 0.014, buckle, { at: [0, y, rz + ease + 0.004], bone: torsoW, gloss: 0.8, metal: 0.8 });
};
const hood = (k: Sew, c: string) => {
  k.hoop(0.105, 0.036, c, { at: [0, 1.135, -0.022], rot: [Math.PI / 2 - 0.42, 0, 0], scale: [1.08, 1.05, 1], bone: B.chest });
  k.ball(0.1, dark(c, 0.12), { at: [0, 1.1, -0.125], scale: [1.05, 0.85, 0.5], bone: B.chest });
};
const pocket = (k: Sew, c: string, x: number, y: number, ease: number, w = 0.06, h = 0.06) =>
  k.box(w, h, 0.012, c, { at: [x, y, frontZ(y, ease, x) + 0.002], rot: [0, Math.asin(Math.max(-1, Math.min(1, x / 0.2))) * 0.8, 0], bone: torsoW });
const tieOn = (k: Sew, c: string, ease: number) => {
  k.box(0.032, 0.03, 0.022, c, { at: [0, 1.108, frontZ(1.108, ease) + 0.008], bone: B.chest, gloss: 0.4 });
  for (let i = 0; i < 5; i++) { const y = 1.075 - i * 0.045; k.box(0.026 + i * 0.006, 0.047, 0.012, i % 2 ? light(c, 0.22) : c, { at: [0, y, frontZ(y, ease) + 0.005], bone: torsoW, gloss: 0.4 }); }
};

const TOPS: readonly Top[] = [
  { sleeve: 0.93, hem: 0.7, more: (k, _c, a) => k.hoop(0.082, 0.011, a, { at: [0, 1.145, 0.004], rot: [Math.PI / 2 + 0.12, 0, 0], bone: B.chest }) }, // T-shirt
  { sleeve: 0.86, hem: 0.7, paint: (c, a) => (_x, y) => (wave(y, 0.076) ? c : a) }, // Striped tee
  { sleeve: 0.92, hem: 0.69, cuff: 'accent', more: (k, _c, a) => { collar(k, a); strip(k, a, 0.018, 1, 1.12, 0.03); buttons(k, WHITE, 0.024, 1.03, 1.09, 2); } }, // Polo
  { sleeve: 0, hem: 0.7, neck: 'low', paint: (c, a) => (_x, y) => (y < 0.725 ? a : c) }, // Tank top
  { sleeve: 0.7, hem: 0.68, cuff: 'accent', more: (k, c, a) => { collar(k, a); strip(k, light(c, 0.12), 0.018, 0.69, 1.12, 0.03); buttons(k, dark(a, 0.2), 0.024); pocket(k, light(c, 0.12), 0.085, 1.0, 0.018); } }, // Shirt
  { sleeve: 0.72, hem: 0.67, ease: 0.024, paint: (c, a) => (x, y, z) => { const v = wave(angle(x, z), 0.42), h = wave(y, 0.075); return v && h ? a : v || h ? mix(c, a, 0.4) : c; }, more: (k, c, a) => { collar(k, mix(c, a, 0.4)); buttons(k, WHITE, 0.028); } }, // Flannel
  { sleeve: 0.7, hem: 0.67, ease: 0.034, cuff: 'dark', wide: 0.012, more: (k, c, a) => { // Hoodie
    hood(k, c);
    for (const s of SIDES) k.pill(0.0065, 0.1, a, { at: [s * 0.04, 1.045, frontZ(1.045, 0.036, 0.04) + 0.006], bone: B.chest });
    k.box(0.17, 0.09, 0.03, dark(c, 0.12), { at: [0, 0.775, frontZ(0.775, 0.03) - 0.002], bone: torsoW });
  } },
  { sleeve: 0.7, hem: 0.69, ease: 0.03, cuff: 'accent', paint: (c, a) => (x, y, z) => (y > 1.0 && y < 1.075 ? (wave(angle(x, z) + (y > 1.037 ? 0.13 : 0), 0.26) ? a : c) : y < 0.72 ? a : Math.abs(y - 0.97) < 0.012 ? a : c), more: (k, _c, a) => k.hoop(0.086, 0.02, a, { at: [0, 1.145, 0.002], rot: [Math.PI / 2 + 0.1, 0, 0], bone: B.chest }) }, // Knit
  { sleeve: 0.69, hem: 0.7, ease: 0.014, more: (k, c) => k.tube([{ y: 1.12, rx: 0.1, rz: 0.092 }, { y: 1.165, rx: 0.084, rz: 0.082 }, { y: 1.2, rx: 0.086, rz: 0.084 }, { y: 1.215, rx: 0.078, rz: 0.078 }], c, { bone: B.chest, sides: 18 }) }, // Turtleneck
  { sleeve: 0.7, hem: 0.66, ease: 0.03, open: true, gloss: 0.2, more: (k, c, a) => { // Suit
    tieOn(k, a, 0.018); collar(k, WHITE, 0.012);
    for (const s of SIDES) k.box(0.05, 0.19, 0.014, light(c, 0.14), { at: [s * 0.062, 1.02, frontZ(1.02, 0.03, 0.062) + 0.006], rot: [0.05, s * 0.3, s * -0.24], bone: B.chest, gloss: 0.4 });
    buttons(k, dark(c, 0.4), 0.032, 0.8, 0.86, 2, 0.03); pocket(k, a, 0.105, 1.01, 0.034, 0.04, 0.02);
  } },
  { sleeve: 0.7, hem: 0.72, ease: 0.042, wide: 0.016, open: true, cuff: 'dark', gloss: 0.35, paint: (c) => (_x, y) => (y < 0.755 ? dark(c, 0.35) : c), more: (k, c) => k.hoop(0.1, 0.02, dark(c, 0.35), { at: [0, 1.14, -0.004], rot: [Math.PI / 2 + 0.16, 0, Math.PI / 2 + 0.5], bone: B.chest }, Math.PI * 2 - 1) }, // Bomber
  { sleeve: 0.7, hem: 0.72, ease: 0.034, open: true, cuff: 'dark', more: (k, c) => { // Denim jacket
    collar(k, light(c, 0.12), 0.034);
    for (const s of SIDES) { pocket(k, light(c, 0.14), s * 0.11, 1.02, 0.034, 0.06, 0.05); k.ball(0.008, GOLD, { at: [s * 0.11, 1.03, frontZ(1.03, 0.044, 0.11) + 0.006], bone: B.chest, metal: 0.8, gloss: 0.7 }, 6); }
  } },
  { sleeve: 0, hem: 0.7, ease: 0.05, gloss: 0.5, open: true, paint: (c) => (_x, y) => (Math.abs((((y - 0.7) / 0.078) % 1) - 0.5) > 0.38 ? dark(c, 0.3) : c), more: (k, c, a) => { // Puffer vest over a long-sleeved shirt
    for (const s of SIDES) sleeve(k, s, 0.7, (y) => 0.054 + (y - 0.7) * 0.03, a);
    k.hoop(0.1, 0.03, c, { at: [0, 1.14, -0.006], rot: [Math.PI / 2 + 0.16, 0, Math.PI / 2 + 0.5], bone: B.chest, gloss: 0.5 }, Math.PI * 2 - 1);
  } },
  { sleeve: 0.69, hem: 0.4, ease: 0.034, flare: 0.05, cuff: 'dark', more: (k, c, a) => { // Trench coat
    collar(k, light(c, 0.12), 0.034); belt(k, dark(c, 0.35), 0.8, 0.044, a);
    for (const s of SIDES) buttons(k, a, 0.036, 0.9, 1.05, 3, s * 0.05);
    strip(k, dark(c, 0.18), 0.034, 0.72, 1.1, 0.008);
  } },
  { sleeve: 0.69, hem: 0.2, ease: 0.013, flare: 0.05, gloss: 0.35, paint: (c, a) => (x, y, z) => { // Áo dài: slit from the waist, brocade medallions
    const u = Math.abs(angle(x, z));
    if (y < 0.74 && Math.abs(u - Math.PI / 2) < 0.3) return null;
    return y < 0.225 ? a : c;
  }, more: (k, c, a) => { k.tube([{ y: 1.13, rx: 0.094, rz: 0.088 }, { y: 1.19, rx: 0.08, rz: 0.08 }], c, { bone: B.chest, caps: false, sides: 18 }); k.hoop(0.08, 0.008, a, { at: [0, 1.19, 0], rot: [Math.PI / 2, 0, 0], bone: B.chest });
    // A branch of apricot blossom from the shoulder to the hem.
    ([[0.1, 1.03], [0.045, 0.98], [0.08, 0.93], [0.02, 0.88], [-0.03, 0.62], [0.03, 0.52], [-0.05, 0.44], [0.0, 0.34], [0.06, 0.29]] as const).forEach(([x, y], i) => {
      const z = y < 0.7 ? (0.14 + 0.013 + 0.05 * ((0.8 - y) / 0.6)) * Math.sqrt(1 - (x / 0.23) ** 2) : frontZ(y, 0.013, x);
      for (let p = 0; p < 5; p++) { const q = (p / 5) * Math.PI * 2; k.ball(0.0125, a, { at: [x + Math.cos(q) * 0.015, y + Math.sin(q) * 0.015, z + 0.002], scale: [1, 1, 0.5], bone: y < 0.7 ? skirtW : torsoW }, 6); }
      k.ball(0.007, i % 2 ? GOLD : WHITE, { at: [x, y, z + 0.008], bone: y < 0.7 ? skirtW : torsoW }, 6);
    }); } },
  { sleeve: 0.72, hem: 0.66, ease: 0.022, wide: 0.016, flare: 0.04, gloss: 0.4, neck: 'v', more: (k, c, a) => { strip(k, dark(c, 0.15), 0.022, 0.68, 1.05, 0.022); buttons(k, a, 0.028, 0.72, 1.02, 5); } }, // Áo bà ba
  { sleeve: 0.88, hem: 0.68, ease: 0.026, gloss: 0.3, cuff: 'accent', paint: (c, a) => (x, y, z) => (Math.abs(angle(x, z)) > 1.25 && Math.abs(angle(x, z)) < 1.85 ? a : c), more: (k, _c, a) => { // Football shirt, number 9
    const y = 0.95, z = (yy: number) => frontZ(yy, 0.03) + 0.002;
    k.hoop(0.031, 0.0105, a, { at: [0, y + 0.03, z(y)], bone: B.chest });
    k.box(0.02, 0.085, 0.012, a, { at: [0.031, y - 0.008, z(y) - 0.002], bone: torsoW });
    k.hoop(0.085, 0.012, a, { at: [0, 1.143, 0.004], rot: [Math.PI / 2 + 0.12, 0, 0], bone: B.chest });
  } },
  { sleeve: 0.9, hem: 0.68, ease: 0.032, wide: 0.012, flare: 0.02, more: (k, c, a) => { // Hawaiian shirt
    collar(k, light(c, 0.15), 0.03); buttons(k, WHITE, 0.036);
    for (let i = 0; i < 18; i++) {
      const u = i * 2.4, y = 0.72 + ((i * 0.37) % 1) * 0.35, [rx, rz] = torsoAt(y);
      const x = Math.sin(u) * (rx + 0.034), z = Math.cos(u) * (rz + 0.034);
      for (let p = 0; p < 5; p++) { const q = (p / 5) * Math.PI * 2; k.ball(0.0135, i % 3 ? a : WHITE, { at: [x + Math.cos(q) * 0.017 * Math.cos(u), y + Math.sin(q) * 0.017, z - Math.cos(q) * 0.017 * Math.sin(u)], scale: 0.9, bone: torsoW }, 6); }
      k.ball(0.009, GOLD, { at: [x * 1.04, y, z * 1.04], bone: torsoW }, 6);
    }
  } },
  { sleeve: 0.7, hem: 0.45, ease: 0.042, flare: 0.07, wide: 0.014, gloss: 0.9, more: (k, c, a) => { hood(k, c); strip(k, a, 0.044, 0.72, 1.1, 0.022, 0.8); for (const s of SIDES) pocket(k, dark(c, 0.14), s * 0.11, 0.8, 0.044, 0.08, 0.05); } }, // Raincoat
  { sleeve: 0.96, hem: 0.72, ease: 0.02, flare: 0.05, more: (k, c, a) => { // Puff-sleeve blouse
    for (const s of SIDES) { k.hoop(0.066, 0.013, a, { at: [s * J.armX, 0.965, 0], rot: [Math.PI / 2, 0, 0], bone: s > 0 ? B.armL : B.armR }); }
    for (let i = 0; i < 16; i++) { const u = (i / 16) * Math.PI * 2; k.ball(0.026, a, { at: [Math.sin(u) * 0.096, 1.13, Math.cos(u) * 0.09], scale: [1, 0.55, 1], bone: B.chest }, 8); }
    k.box(0.05, 0.03, 0.02, a, { at: [0, 1.09, frontZ(1.09, 0.02) + 0.01], bone: B.chest });
  } },
];

/** Torso shell left open at the front by `gap(y)`, an angle either side of the middle, with a neat edge. */
function front(k: Sew, rings: Ring[], gap: (y: number) => number, c: string, trim: string, o: Stitch): void {
  const cols = 40, pos: number[] = [], index: number[] = [];
  const edge = (r: Ring, u: number, out = 0): V3 => [Math.sin(u) * (r.rx + out), r.y, Math.cos(u) * (r.rz + out)];
  for (const r of rings) for (let i = 0; i <= cols; i++) pos.push(...edge(r, gap(r.y) + ((Math.PI * 2 - 2 * gap(r.y)) * i) / cols));
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < cols; i++) { const p = j * (cols + 1) + i, q = p + cols + 1; index.push(p, p + 1, q + 1, p, q + 1, q); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  k.add(g, c, o);
  const open = rings.filter((r) => gap(r.y) > 0.02);
  if (open.length > 1) for (const s of SIDES) k.sweep(open.map((r) => edge(r, s * gap(r.y), 0.002)), open.map(() => [0.011, 0.007]), open.map(() => [1, 0, 0]), trim, { bone: o.bone, gloss: o.gloss, line: 0 }, 8);
}

function buildTop(k: Sew, look: Look): void {
  const t = TOPS[look.top];
  const c = DYES[look.topC], a = DYES[look.topC2];
  const ease = t.ease ?? 0.018;
  const base = t.paint?.(c, a);
  const [long, gloss] = [t.hem < 0.64, t.gloss ?? 0.1];
  if (t.open) k.tube(torsoRings(0.7, 1.13, 0.012, 14), look.top === 9 ? WHITE : a, { bone: torsoW, caps: false });
  const cut: Paint = (x, y, z) => {
    const u = Math.abs(angle(x, z));
    if (t.neck === 'low' && y > 1.045 && (u < 0.75 || u > 2.4 || (y > 1.02 && Math.abs(u - Math.PI / 2) < 0.42))) return null;
    return base ? base(x, y, z) : c;
  };
  const rings = torsoRings(t.hem, 1.142, ease, long ? 26 : 20, t.flare ?? 0);
  const [nx, nz] = torsoAt(1.142);
  rings[rings.length - 1].rx = nx + 0.012;
  rings[rings.length - 1].rz = nz + 0.01;
  const gap = (y: number): number => (t.open ? 0.17 + Math.max(0, y - 0.84) ** 1.25 * (look.top === 9 ? 2.6 : 1.3) : t.neck === 'v' ? Math.max(0, (y - 1.03) * 4.5) : 0);
  if (t.open || t.neck === 'v') front(k, rings, gap, c, dark(c, 0.14), { bone: torsoW, gloss, paint: base && cut });
  else k.tube(rings, c, { bone: long ? skirtW : torsoW, caps: false, sides: 40, gloss, paint: cut });
  // Inside of a long hem, so the coat is never seen through.
  if (long) k.tube(rings.slice(0, 14).map((r) => ({ ...r, rx: r.rx - 0.006, rz: r.rz - 0.006 })).reverse(), dark(c, 0.3), { bone: skirtW, caps: false, sides: 40, paint: (x, y, z) => (cut(x, y, z) ? dark(c, 0.3) : null) });
  if (!t.sleeve) return void t.more?.(k, c, a);
  const w = t.wide ?? 0;
  for (const s of SIDES) {
    const end = t.sleeve + 0.022;
    const r = (y: number) => 0.045 + ((y - 0.67) / 0.35) * 0.013;
    const plainSleeve = ![1, 5].includes(look.top);
    const sleeveC: Paint = (x, y, z) => (base && !plainSleeve ? base(x - s * J.armX, y, z) ?? c : c);
    // Puffed for the blouse, a little fuller towards the wrist for loose cuts.
    const puff = look.top === 19 ? 0.034 : 0;
    sleeve(k, s, end, (y) => r(y) + ease * 0.62 + w * 0.9 * Math.max(0, 1 - (y - end) / 0.2) + puff * Math.sin(Math.min(1, Math.max(0, (y - 0.965) / 0.09)) * Math.PI * 0.6), c, { gloss, paint: plainSleeve ? undefined : sleeveC, around: 20 });
    const cuffC = t.cuff === 'accent' ? a : t.cuff === 'dark' ? dark(c, 0.35) : dark(c, 0.1);
    const cr = r(end) + ease * 0.6 + w * (t.cuff ? 0.45 : 0.9) + 0.002;
    k.tube([{ y: t.sleeve, rx: cr, rz: cr, x: s * J.armX }, { y: end + 0.008, rx: cr + 0.003, rz: cr + 0.003, x: s * J.armX }], cuffC, { bone: armW(s), sides: 16, gloss });
  }
  t.more?.(k, c, a);
}

// ---- bottoms ---------------------------------------------------------------------------------

interface Bottom {
  end: number;
  /** Extra radius at the thigh, knee and hem. */
  cut: [number, number, number];
  gloss?: number;
  paint?: (c: string) => (x: number, y: number, z: number, side: 1 | -1) => string | null;
  more?: (k: Sew, c: string) => void;
  skirt?: { hem: number; flare: number; pleats?: number; legs?: string };
}
const cuffs = (k: Sew, c: string, y: number, ease: number, h = 0.03) => {
  for (const s of SIDES) { const r = legRadius(y) + ease; k.tube([{ y: y - 0.005, rx: r, rz: r, x: s * J.legX }, { y: y + h, rx: r + 0.002, rz: r + 0.002, x: s * J.legX }], c, { bone: legW(s), sides: 16 }); }
};
const seam = (c: string, w = 0.3) => (x: number, _y: number, z: number, s: 1 | -1) => (Math.abs(angle((x - s * J.legX) * s, z) - Math.PI / 2) < w ? c : null);
const BELT = '#5a3a26';

const BOTTOMS: readonly Bottom[] = [
  { end: 0.09, cut: [0.014, 0.017, 0.024], paint: (c) => (x, y, z, s) => (y < 0.13 ? light(c, 0.3) : seam(dark(c, 0.2), 0.12)(x, y, z, s) ?? c), more: (k, c) => { belt(k, BELT, 0.75, 0.016); for (const s of SIDES) k.box(0.055, 0.05, 0.01, dark(c, 0.16), { at: [s * 0.08, 0.69, -0.148], bone: B.hips }); } }, // Jeans
  { end: 0.1, cut: [0.009, 0.008, 0.007], paint: (c) => (_x, y, z) => (z > 0.02 && (Math.abs(y - 0.39) < 0.016 || Math.abs(y - 0.47) < 0.009) ? null : c), more: (k) => belt(k, '#2a2a30', 0.75, 0.014, STEEL) }, // Ripped skinny
  { end: 0.1, cut: [0.022, 0.026, 0.02], more: (k, c) => { cuffs(k, dark(c, 0.22), 0.1, 0.02); belt(k, dark(c, 0.4), 0.75, 0.022, STEEL); for (const s of SIDES) { k.box(0.028, 0.085, 0.075, dark(c, 0.12), { at: [s * 0.182, 0.45, 0], bone: s > 0 ? B.legL : B.legR }); k.box(0.032, 0.02, 0.08, dark(c, 0.25), { at: [s * 0.183, 0.488, 0], bone: s > 0 ? B.legL : B.legR }); } } }, // Cargo
  { end: 0.11, cut: [0.014, 0.014, 0.014], more: (k, c) => { cuffs(k, light(c, 0.22), 0.11, 0.018, 0.035); belt(k, BELT, 0.75, 0.016); } }, // Chinos
  { end: 0.1, cut: [0.018, 0.016, 0.008], gloss: 0.3, paint: (c) => (x, y, z, s) => seam(WHITE, 0.3)(x, y, z, s) ?? c, more: (k, c) => cuffs(k, dark(c, 0.2), 0.095, 0.01) }, // Track pants
  { end: 0.11, cut: [0.028, 0.028, 0.022], more: (k, c) => { cuffs(k, dark(c, 0.16), 0.095, 0.012, 0.04); for (const s of SIDES) k.pill(0.0065, 0.07, WHITE, { at: [s * 0.02, 0.7, 0.162], rot: [0, 0, s * 0.12], bone: B.hips }); } }, // Sweatpants
  { end: 0.06, cut: [0.03, 0.05, 0.062], more: (k) => belt(k, BELT, 0.76, 0.02) }, // Wide leg
  { end: 0.05, cut: [0.01, 0.01, 0.075], more: (k) => belt(k, WHITE, 0.75, 0.014) }, // Bell-bottoms
  { end: 0.08, cut: [0.014, 0.014, 0.017], gloss: 0.25, paint: (c) => (x, _y, z, s) => (Math.abs(angle(x - s * J.legX, z)) < 0.14 ? light(c, 0.16) : c), more: (k) => belt(k, '#1d1b22', 0.75, 0.016, STEEL) }, // Suit trousers
  { end: 0.42, cut: [0.018, 0.028, 0.028], more: (k, c) => { cuffs(k, dark(c, 0.14), 0.42, 0.024, 0.02); belt(k, BELT, 0.75, 0.02); } }, // Shorts
  { end: 0.5, cut: [0.014, 0.022, 0.022], paint: (c) => (x, y, z, s) => seam(dark(c, 0.2), 0.12)(x, y, z, s) ?? c, more: (k, c) => { cuffs(k, light(c, 0.45), 0.49, 0.024, 0.032); belt(k, BELT, 0.75, 0.016); } }, // Denim shorts
  { end: 0.36, cut: [0.024, 0.045, 0.045], gloss: 0.45, paint: (c) => (x, y, z, s) => (y < 0.385 ? WHITE : seam(WHITE, 0.34)(x, y, z, s) ?? c) }, // Basketball shorts
  { end: 0.45, cut: [0.02, 0.034, 0.034], gloss: 0.4, paint: (c) => (x, y, z) => (wave(y + Math.sin(angle(x, z) * 4) * 0.006, 0.05) ? light(c, 0.55) : c), more: (k) => { for (const s of SIDES) k.pill(0.0065, 0.05, WHITE, { at: [s * 0.018, 0.71, 0.155], rot: [0, 0, s * 0.3], bone: B.hips }); } }, // Swim shorts
  { end: 0, cut: [0, 0, 0], skirt: { hem: 0.46, flare: 0.09, pleats: 14 } }, // Pleated skirt
  { end: 0, cut: [0, 0, 0], skirt: { hem: 0.14, flare: 0.12 }, gloss: 0.15 }, // Long skirt
  { end: 0, cut: [0, 0, 0], skirt: { hem: 0.6, flare: 0.05, legs: WHITE }, more: (k, c) => { // Tutu
    for (let j = 0; j < 3; j++) k.add(new THREE.ConeGeometry(0.33 - j * 0.03, 0.07, 30, 1, true), j % 2 ? c : light(c, 0.35), { at: [0, 0.69 - j * 0.026, 0], bone: B.hips });
    for (let j = 0; j < 3; j++) k.add(new THREE.ConeGeometry(0.33 - j * 0.03, 0.07, 30, 1, true), light(c, 0.15), { at: [0, 0.685 - j * 0.026, 0], rot: [Math.PI, 0, 0], scale: [1, 0.3, 1], bone: B.hips });
  } },
  { end: 0, cut: [0, 0, 0], skirt: { hem: 0.5, flare: 0.07, legs: '#2b2a33', pleats: 20 }, paint: (c) => (_x, y) => (y < 0.525 ? WHITE : c) }, // Tennis skirt
  { end: 0, cut: [0, 0, 0], skirt: { hem: 0.42, flare: 0.07, pleats: 16 }, paint: (c) => (x, y, z) => { const v = wave(angle(x, z), 0.4), h = wave(y, 0.09); return v && h ? dark(c, 0.45) : v || h ? dark(c, 0.2) : light(c, 0.12); } }, // Tartan skirt
  { end: 0.1, cut: [0.02, 0.024, 0.024], more: (k, c) => { // Dungarees
    cuffs(k, light(c, 0.35), 0.1, 0.028);
    for (let i = 0; i < 6; i++) { const y = 0.76 + i * 0.045; const [rx, rz] = torsoAt(y); k.tube([{ y: y - 0.024, rx: rx + 0.046, rz: rz + 0.046 }, { y: y + 0.024, rx: rx + 0.046, rz: rz + 0.046 }], c, { bone: torsoW, caps: false, sides: 40, paint: (x, _y, z) => (Math.abs(angle(x, z)) < 0.62 || (y < 0.8) ? c : null) }); }
    for (const s of SIDES) { for (let i = 0; i < 14; i++) { const q = i / 13, a = -0.75 + q * 3.7, r = 0.118; k.box(0.034, 0.045, 0.012, c, { at: [s * (0.092 - Math.max(0, q - 0.6) * 0.06), 1.03 + Math.sin(a) * r, 0.02 + Math.cos(a) * (r + 0.062)], rot: [-a, 0, 0], bone: B.chest }); } k.ball(0.014, GOLD, { at: [s * 0.088, 0.985, frontZ(0.985, 0.05, 0.088) + 0.006], bone: B.chest, metal: 0.8, gloss: 0.7 }, 8); }
    pocket(k, light(c, 0.14), 0, 0.91, 0.05, 0.1, 0.07);
  } },
  { end: 0.05, cut: [0.022, 0.034, 0.05], gloss: 0.75 }, // Silk trousers
];

function buildBottom(k: Sew, look: Look): void {
  const b = BOTTOMS[look.bottom];
  const c = DYES[look.bottomC];
  const gloss = b.gloss ?? 0.1;
  const paint = b.paint?.(c);
  if (b.skirt) {
    const { hem, flare, pleats, legs } = b.skirt;
    if (legs) for (const s of SIDES) k.tube(Array.from({ length: 12 }, (_, i) => { const y = 0.08 + (i / 11) * 0.56, r = legRadius(y) + 0.005; return { y, rx: r, rz: r, x: s * J.legX }; }), legs, { bone: legW(s), sides: 12 });
    const steps = Math.max(4, Math.round((0.79 - hem) * 34));
    const rings: Ring[] = Array.from({ length: steps + 1 }, (_, i) => {
      const y = hem + ((0.79 - hem) * i) / steps;
      const [rx, rz] = torsoAt(Math.max(0.7, y));
      const f = 0.014 + flare * ((0.79 - y) / (0.79 - hem)) ** 0.8;
      return { y, rx: rx + f, rz: rz + f + (y < 0.7 ? 0.02 : 0) };
    });
    const pleat: Paint = (x, y, z) => { const p = paint?.(x, y, z, 1) ?? c; return pleats && y < 0.75 && wave(angle(x, z), (Math.PI * 2) / pleats) ? dark(p, 0.16) : p; };
    k.tube(rings, c, { bone: skirtW, caps: false, sides: pleats ? pleats * 4 : 32, gloss, paint: pleat });
    k.tube([...rings].reverse().map((r) => ({ ...r, rx: r.rx - 0.006, rz: r.rz - 0.006 })), dark(c, 0.35), { bone: skirtW, caps: false, sides: 32 });
    k.tube([{ y: 0.765, rx: torsoAt(0.77)[0] + 0.018, rz: torsoAt(0.77)[1] + 0.018 }, { y: 0.8, rx: torsoAt(0.8)[0] + 0.016, rz: torsoAt(0.8)[1] + 0.016 }], dark(c, 0.2), { bone: torsoW, caps: false });
  } else {
    const t = TOPS[look.top], out = (t.ease ?? 0.018) <= 0.02 && t.hem >= 0.68 ? 0.023 : Math.min(b.cut[0], 0.019);
    k.tube(torsoRings(0.6, 0.785, out, 9).map((r) => { const [rx, rz] = torsoAt(r.y); return { y: r.y, rx: rx + out, rz: rz + out }; }), c, { bone: (x, y) => (y < 0.66 ? [[B.hips, 0.7], [x > 0 ? B.legL : B.legR, 0.3]] : [[B.hips, 1]]), gloss });
    for (const s of SIDES) {
      const n = 20;
      const rings = Array.from({ length: n + 1 }, (_, i) => {
        const y = b.end + ((0.69 - b.end) * i) / n;
        const [top, knee, hem] = b.cut;
        const e = y > J.knee ? knee + ((top - knee) * (y - J.knee)) / (0.665 - J.knee) : hem + ((knee - hem) * (y - b.end)) / Math.max(0.01, J.knee - b.end);
        const r = legRadius(y) + (b.end > J.knee ? hem + ((top - hem) * (y - b.end)) / (0.665 - b.end) : e);
        // Deeper towards the seat, so legs and hips read as one garment.
        const q = Math.min(1, Math.max(0, (y - 0.4) / 0.2)), seat = q * q * (3 - 2 * q) * 0.04;
        return { y, rx: y > 0.66 ? r - (y - 0.66) * 0.5 : r, rz: r + seat, x: s * J.legX };
      });
      k.tube(rings, c, { bone: legW(s), sides: 24, caps: false, gloss, paint: paint && ((x, y, z) => paint(x, y, z, s)) });
      k.tube(rings.slice(0, 5).reverse().map((r) => ({ ...r, rx: r.rx - 0.004, rz: r.rz - 0.004 })), dark(c, 0.4), { bone: legW(s), sides: 16, caps: false });
    }
  }
  b.more?.(k, c);
}

// ---- shoes -----------------------------------------------------------------------------------

function buildShoes(k: Sew, look: Look): void {
  const c = DYES[look.shoesC];
  const kind = look.shoes;
  const pale = look.shoesC < 2;
  const sole = pale ? '#c9ccd3' : WHITE;
  for (const s of SIDES) {
    const x = s * J.legX, foot = s > 0 ? B.footL : B.footR, shin = s > 0 ? B.shinL : B.shinR;
    const o = (at: [number, number, number], extra: Stitch = {}): Stitch => ({ at: [x + at[0] * s, at[1], at[2]], bone: foot, ...extra });
    const upper = (color: string, h = 0.066, gloss = 0.25) => footShape(k, s, color, h + 0.012, Math.max(0.1, h + 0.045), 1.08, { gloss });
    const base = (color: string, h = 0.024) => soleShape(k, s, color, h + 0.004);
    const shaft = (color: string, top: number, r = 0.074, gloss = 0.25) => k.tube([{ y: 0.05, rx: r - 0.006, rz: r - 0.004, x }, { y: top * 0.6, rx: r - 0.004, rz: r - 0.004, x }, { y: top, rx: r + 0.004, rz: r + 0.004, x }], color, { bone: top > 0.16 ? shin : foot, sides: 16, gloss });
    const laces = (color: string, n = 3) => { for (let i = 0; i < n; i++) k.pill(0.005, 0.038, color, o([0, 0.108 - i * 0.0095, 0.04 + i * 0.021], { rot: [0, 0, Math.PI / 2] })); };
    switch (kind) {
      case 0: upper(c); base(sole); laces(pale ? '#8b90a0' : WHITE); k.box(0.004, 0.016, 0.07, pale ? '#e23f3a' : WHITE, o([0.069, 0.05, 0.03], { rot: [0.4, 0, 0] })); break; // Sneakers
      case 1: upper(c); shaft(c, 0.145); base(sole, 0.028); laces(WHITE, 4); k.ball(0.017, WHITE, o([0.06, 0.105, 0], { scale: [0.35, 1, 1] })); k.ball(0.05, WHITE, o([-0.004, 0.034, 0.125], { scale: [1.12, 0.8, 0.72], line: 0 }), 16); break; // High-tops
      case 2: upper(c, 0.066, 0.5); base(mix(c, '#ffffff', 0.55), 0.034); laces('#23262f'); break; // Runners
      case 3: upper(c, 0.058, 0.75); base(dark(c, 0.6), 0.018); k.box(0.07, 0.012, 0.03, dark(c, 0.3), o([0, 0.092, 0.055], { rot: [0.3, 0, 0], gloss: 0.7 })); break; // Loafers
      case 4: upper(c, 0.062, 0.85); base('#17151c', 0.02); laces(dark(c, 0.4)); break; // Oxfords
      case 5: upper(c); shaft(c, 0.2, 0.084); base('#3a2a20', 0.034); laces('#d9b36a', 4); k.hoop(0.082, 0.014, light(c, 0.35), { at: [x, 0.2, 0], rot: [Math.PI / 2, 0, 0], bone: shin }); break; // Work boots
      case 6: upper(c, 0.07, 0.95); shaft(c, 0.27, 0.09, 0.95); base(light(c, 0.35), 0.03); break; // Rain boots
      case 7: upper(c, 0.06, 0.5); shaft(c, 0.25, 0.086, 0.5); base('#3a2417', 0.02); k.box(0.07, 0.03, 0.05, '#3a2417', o([0, 0.02, -0.03])); k.ball(0.02, GOLD, { at: [x + s * 0.088, 0.2, 0], scale: [0.4, 1, 1], bone: shin, metal: 0.8, gloss: 0.8 }); break; // Cowboy boots
      case 8: base(mix(c, '#5a3a26', 0.25), 0.026); for (const z of [0.09, 0.035]) k.hoop(0.05, 0.011, c, o([0, 0.03, z], { scale: [1.12, 1.02, 1.5] }), Math.PI); k.hoop(0.05, 0.008, c, { at: [x, 0.092, 0], rot: [Math.PI / 2, 0, 0], bone: foot }); break; // Sandals
      case 9: base(c, 0.022); for (const d of [1, -1]) k.pill(0.0085, 0.066, light(c, 0.45), o([d * 0.024, 0.062, 0.073], { rot: [-1.2, 0, d * 0.55] })); break; // Flip-flops
      case 10: upper(c, 0.045, 0.75); base(dark(c, 0.3), 0.012); k.box(0.03, 0.05, 0.03, dark(c, 0.2), o([0, 0.02, -0.035])); k.hoop(0.05, 0.007, c, { at: [x, 0.1, 0], rot: [Math.PI / 2, 0, 0], bone: foot }); k.ball(0.012, GOLD, o([0.05, 0.1, 0.012], { metal: 0.8, gloss: 0.8 }), 8); break; // Heels
      case 11: upper(c, 0.044, 0.4); base(dark(c, 0.25), 0.012); for (const d of [1, -1]) k.ball(0.016, light(c, 0.4), o([d * 0.015, 0.058, 0.135], { scale: [1.1, 0.7, 0.5] }), 8); break; // Ballet flats
      case 12: upper(c, 0.078, 0.05); base(light(c, 0.4), 0.02); for (const d of [1, -1]) { k.pill(0.013, 0.05, c, o([d * 0.028, 0.125, 0.09], { rot: [-0.45, 0, -d * 0.25] })); k.ball(0.009, '#23202a', o([d * 0.024, 0.074, 0.148]), 8); } k.ball(0.009, '#ff8fa8', o([0, 0.06, 0.161]), 8); break; // Bunny slippers
      default: upper(c, 0.068, 0.5); shaft(c, 0.16); laces(WHITE, 4); for (const z of [-0.02, 0.11]) for (const d of [1, -1]) k.cyl(0.028, 0.028, 0.022, light(c, 0.55), o([d * 0.04, -0.012, z], { rot: [0, 0, Math.PI / 2], gloss: 0.6 }), 12); k.box(0.1, 0.012, 0.2, STEEL, o([0, 0.008, 0.045], { metal: 0.7, gloss: 0.6 })); // Roller skates
    }
  }
}

/** Chin and cheeks, up to a line that rises towards the ears. */
function beard(k: Sew, c: string): void {
  k.add(headShape(k.coarse ? 36 : 64, k.coarse ? 28 : 48, 1.045), c, { at: [0, J.headY - 0.006, 0], bone: B.head, tint: (x, y) => Math.sin(x * 110) * 0.05 - (y - 1.26) * 0.6, paint: (x, y, z) => { const a = Math.abs(angle(x, z)); return z > -0.03 && y < 1.268 + Math.max(0, a - 0.42) * 0.16 && a < 1.5 ? c : null; } });
}

// ---- hats ------------------------------------------------------------------------------------

const cap = (k: Sew, c: string, a: string, back: boolean) => {
  shell(k, c, 0.038, () => 1.53, [1, 1, 1.02]);
  k.ball(0.018, a, { at: [0, 1.742, 0], bone: B.head });
  const d = back ? -1 : 1;
  k.add(new THREE.CylinderGeometry(0.2, 0.2, 0.014, 24, 1, false, -Math.PI / 2, Math.PI), a, { at: [0, 1.545, d * 0.2], rot: [d * 0.2, back ? Math.PI : 0, 0], scale: [1.05, 1, 0.9], bone: B.head });
  k.hoop(0.297, 0.009, dark(c, 0.2), { at: [0, 1.535, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.95, 1], bone: B.head });
};
const brim = (k: Sew, c: string, r: number, crown: Ring[], band: string, y = 1.56, curl = 0) => {
  k.add(new THREE.CylinderGeometry(r, r, 0.016, 36), c, { at: [0, y, 0], bone: B.head });
  if (curl) for (const s of SIDES) k.pill(0.02, r * 1.05, c, { at: [s * r * 0.92, y + 0.025, 0], rot: [Math.PI / 2, 0, 0], bone: B.head });
  k.tube(crown, c, { bone: B.head, sides: 28 });
  k.tube([{ y: y + 0.006, rx: crown[0].rx + 0.005, rz: crown[0].rz + 0.005 }, { y: y + 0.045, rx: crown[0].rx + 0.003, rz: crown[0].rz + 0.003 }], band, { bone: B.head, caps: false, sides: 28 });
};
const flat = (y: number, r: number): Ring => ({ y, rx: r, rz: r * 0.95 });

const HATS: readonly ({ covers?: boolean; make(k: Sew, c: string): void } | null)[] = [
  null,
  { covers: true, make: (k, c) => { cap(k, c, dark(c, 0.25), false); k.ball(0.042, WHITE, { at: [0, 1.62, 0.255], scale: [1, 1, 0.35], bone: B.head }); } }, // Cap
  { covers: true, make: (k, c) => cap(k, c, light(c, 0.3), true) }, // Backwards cap
  { covers: true, make: (k, c) => { shell(k, c, 0.034, () => 1.55); k.tube([flat(1.5, 0.395), flat(1.58, 0.3)], c, { bone: B.head, caps: false, sides: 28 }); k.tube([flat(1.578, 0.297), flat(1.498, 0.39)], dark(c, 0.3), { bone: B.head, caps: false, sides: 28 }); } }, // Bucket hat
  { covers: true, make: (k, c) => { // Nón lá
    k.tube([flat(1.53, 0.5), flat(1.64, 0.33), flat(1.75, 0.165), flat(1.86, 0.004)], c, { bone: B.head, caps: false, sides: 40, gloss: 0.3, paint: (_x, y) => (((y - 1.53) / 0.042) % 1 < 0.22 ? dark(c, 0.2) : c) });
    k.add(new THREE.ConeGeometry(0.49, 0.31, 40, 1, true), dark(c, 0.25), { at: [0, 1.683, 0], bone: B.head });
    k.tube([flat(1.86, 0.001), flat(1.645, 0.325), flat(1.535, 0.49)], dark(c, 0.25), { bone: B.head, caps: false, sides: 32 });
    for (const s of SIDES) k.pill(0.006, 0.32, '#e85aa8', { at: [s * 0.215, 1.35, 0.1], rot: [0.12, 0, s * 0.42 * -1], bone: B.head });
  } },
  { covers: true, make: (k, c) => brim(k, c, 0.47, [flat(1.56, 0.295), flat(1.68, 0.27), flat(1.74, 0.2)], '#c8442f') }, // Straw hat
  { covers: true, make: (k, c) => { shell(k, c, 0.04, () => 1.54); k.tube([flat(1.515, 0.308), flat(1.585, 0.31)], dark(c, 0.16), { bone: B.head, caps: false, sides: 40, paint: (x, _y, z) => (wave(angle(x, z), 0.157) ? dark(c, 0.16) : dark(c, 0.28)) }); k.ball(0.065, WHITE, { at: [0, 1.775, 0], bone: B.head }); } }, // Beanie
  { covers: true, make: (k, c) => brim(k, c, 0.36, [flat(1.56, 0.25), flat(1.76, 0.245), flat(1.92, 0.265)], '#c8442f') }, // Top hat
  { covers: false, make: (k, c) => { // Crown
    k.tube([flat(1.665, 0.2), flat(1.73, 0.21)], c, { bone: B.head, caps: false, sides: 30, gloss: 0.9, metal: 0.75 });
    k.tube([flat(1.72, 0.196), flat(1.655, 0.186)], dark(c, 0.3), { bone: B.head, caps: false, sides: 30, metal: 0.6 });
    for (let i = 0; i < 6; i++) { const u = (i / 6) * Math.PI * 2; k.cyl(0, 0.052, 0.1, c, { at: [Math.sin(u) * 0.2, 1.765, Math.cos(u) * 0.19], rot: [0, u, 0], scale: [1, 1, 0.3], bone: B.head, gloss: 0.9, metal: 0.75 }, 4); k.ball(0.016, WHITE, { at: [Math.sin(u) * 0.2, 1.822, Math.cos(u) * 0.19], bone: B.head, gloss: 0.9 }, 8); k.ball(0.017, i % 2 ? '#e23f3a' : '#3f97ea', { at: [Math.sin(u) * 0.2, 1.69, Math.cos(u) * 0.191], bone: B.head, gloss: 1 }, 8); }
  } },
  { covers: false, make: (k, c) => { k.hoop(0.283, 0.012, c, { at: [0, 1.56, 0], rot: [-0.95, 0, 0], bone: B.head, metal: 0.75, gloss: 0.9 }, Math.PI); for (let i = -2; i <= 2; i++) k.ball(0.026 - Math.abs(i) * 0.004, i % 2 ? WHITE : '#ff7fb0', { at: [i * 0.055, 1.735 - i * i * 0.008 + (i === 0 ? 0.025 : 0), 0.168 - i * i * 0.006], scale: [1, 1.4, 0.7], bone: B.head, gloss: 1 }); } }, // Tiara
  { covers: true, make: (k, c) => brim(k, c, 0.4, [flat(1.56, 0.27), flat(1.68, 0.25), flat(1.78, 0.19)], dark(c, 0.5), 1.56, 1) }, // Cowboy hat
  { covers: true, make: (k, c) => { shell(k, c, 0.02, () => 1.56); k.ball(0.33, c, { at: [0.05, 1.67, -0.01], scale: [1, 0.3, 0.95], rot: [0, 0, -0.16], bone: B.head }, 20); k.pill(0.012, 0.03, c, { at: [0.07, 1.785, 0], bone: B.head }); } }, // Beret
  { covers: true, make: (k, c) => { k.tube([flat(1.54, 0.288), flat(1.68, 0.285)], c, { bone: B.head, sides: 28 }); for (let i = 0; i < 7; i++) { const u = (i / 7) * Math.PI * 2; k.ball(0.14, c, { at: [Math.sin(u) * 0.17, 1.76, Math.cos(u) * 0.17], bone: B.head }); } k.ball(0.17, c, { at: [0, 1.81, 0], bone: B.head }); } }, // Chef hat
  { covers: true, make: (k, c) => { shell(k, c, 0.048, () => 1.55); k.tube([flat(1.542, 0.352), flat(1.565, 0.31)], c, { bone: B.head, gloss: 0.7 }); for (const x of [-0.07, 0, 0.07]) k.hoop(0.3, 0.013, light(c, 0.25), { at: [x, 1.45, 0], rot: [0, Math.PI / 2, 0.55], bone: B.head, gloss: 0.7 }, Math.PI - 1.1); k.ball(0.036, GOLD, { at: [0, 1.62, 0.28], scale: [1, 1, 0.4], bone: B.head, gloss: 1 }); } }, // Hard hat
  { covers: false, make: (k, c) => k.tube([flat(1.525, 0.292), flat(1.575, 0.288)], c, { bone: B.head, caps: false, sides: 30, paint: (_x, y) => (Math.abs(y - 1.55) < 0.009 ? WHITE : c) }) }, // Sweatband
  { covers: false, make: (k, c) => { k.hoop(0.292, 0.014, c, { at: [0, J.headY, -0.02], bone: B.head }, Math.PI); for (const s of SIDES) { k.cyl(0, 0.085, 0.13, c, { at: [s * 0.16, 1.735, -0.015], rot: [0, 0, s * -0.42], scale: [1, 1, 0.5], bone: B.head }, 14); k.cyl(0, 0.052, 0.085, '#ffb3c4', { at: [s * 0.158, 1.73, 0.018], rot: [0, 0, s * -0.42], scale: [1, 1, 0.4], bone: B.head }, 12); } } }, // Cat ears
  { covers: false, make: (k, c) => { k.hoop(0.305, 0.017, c, { at: [0, J.headY, 0], bone: B.head, gloss: 0.6 }, Math.PI); for (const s of SIDES) { k.cyl(0.078, 0.078, 0.05, c, { at: [s * 0.302, 1.4, 0], rot: [0, 0, Math.PI / 2], bone: B.head, gloss: 0.6 }, 20); k.cyl(0.055, 0.055, 0.056, light(c, 0.5), { at: [s * 0.306, 1.4, 0], rot: [0, 0, Math.PI / 2], bone: B.head }, 20); } } }, // Headphones
  { covers: false, make: (k, c) => { for (let i = 0; i < 12; i++) { const u = (i / 12) * Math.PI * 2, x = Math.sin(u) * 0.262, z = Math.cos(u) * 0.245; for (let p = 0; p < 5; p++) { const q = (p / 5) * Math.PI * 2; k.ball(0.023, i % 3 === 0 ? WHITE : i % 3 === 1 ? c : light(c, 0.35), { at: [x + Math.cos(q) * 0.026 * Math.cos(u), 1.61 + Math.sin(q) * 0.026, z - Math.cos(q) * 0.026 * Math.sin(u)], bone: B.head }, 8); } k.ball(0.014, GOLD, { at: [x * 1.07, 1.61, z * 1.07], bone: B.head }, 8); k.ball(0.03, '#3f9b52', { at: [x * 0.99, 1.585, z * 0.99], scale: [1, 0.5, 0.5], rot: [0, u, 0.5], bone: B.head }, 8); } } }, // Flower crown
  { covers: true, make: (k, c) => { shell(k, c, 0.03, () => 1.56); k.box(0.5, 0.02, 0.5, c, { at: [0, 1.745, 0], rot: [0, Math.PI / 4, 0], bone: B.head }); k.pill(0.007, 0.17, GOLD, { at: [0.26, 1.66, 0.13], bone: B.head }); k.cyl(0.012, 0.024, 0.07, GOLD, { at: [0.26, 1.55, 0.13], bone: B.head }, 8); } }, // Graduation cap
  { covers: false, make: (k, c) => { k.tube([flat(1.66, 0.145), flat(1.78, 0.085), flat(1.92, 0.004)], c, { bone: B.head, sides: 24, paint: (x, y, z) => (wave(angle(x, z) / 6.28 + y * 5, 0.5) ? c : WHITE) }); k.ball(0.036, GOLD, { at: [0, 1.93, 0], bone: B.head }); } }, // Party hat
];

// ---- face, neck and back, rings -----------------------------------------------------------------

function buildFace(k: Sew, look: Look): void {
  const c = DYES[look.faceC], hair = DYES[look.hairC];
  const eye = (s: number, dz = 0.03): [number, number, number] => [s * EYE.x, EYE.y, onFace(EYE.x, EYE.y) + dz];
  const arms = (color: string) => { for (const s of SIDES) k.pill(0.0065, 0.25, color, { at: [s * 0.238, 1.41, 0.115], rot: [Math.PI / 2 - 0.02, 0, s * 0.42], bone: B.head, gloss: 0.6 }); k.pill(0.0065, 0.035, color, { at: [0, 1.4, onFace(0, 1.4) + 0.02], rot: [0, 0, Math.PI / 2], bone: B.head, gloss: 0.6 }); };
  const on = (s: number, extra: Stitch = {}): Stitch => ({ at: eye(s), rot: [0, s * 0.34, 0], bone: B.head, gloss: 0.7, ...extra });
  const flatShape = (points: [number, number][], r: number, color: string, s: number, dz = 0.03) => { const sh = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x * r, y * r))); k.add(new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: false }), color, on(s, { at: eye(s, dz), gloss: 0.9 })); };
  /** Two curled halves meeting under the nose. */
  const moustache = (size: number) => {
    for (const s of SIDES) {
      const pts = ([[0.002, 1.316], [0.03, 1.321], [0.062, 1.311], [0.088, 1.31], [0.104, 1.326]] as const).map(([x, y]): V3 => [s * x * size, y, onFace(x * size, y) + 0.008]);
      k.sweep(pts, [[0.011, 0.012], [0.0175, 0.014], [0.0145, 0.012], [0.008, 0.008], [0.002, 0.002]], pts.map(() => [0, 1, 0]), hair, { bone: B.head, gloss: 0.4, line: 1 }, 10);
    }
  };
  switch (look.face) {
    case 1: for (const s of SIDES) k.hoop(0.082, 0.0085, c, on(s), Math.PI * 2, 30); arms(c); break; // Round glasses
    case 2: for (const s of SIDES) k.hoop(0.1, 0.01, c, on(s, { rot: [0, s * 0.34, Math.PI / 4], scale: [0.92, 0.92, 1] }), Math.PI * 2, 4); arms(c); break; // Square glasses
    case 3: for (const s of SIDES) k.ball(0.084, c, on(s, { at: eye(s, 0.02), scale: [1.05, 0.85, 0.22], gloss: 1 }), 22); arms(c); break; // Sunglasses
    case 4: for (const s of SIDES) flatShape(Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return [Math.sin(a) ** 3, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16] as [number, number]; }), 0.092, c, s, 0.052); arms(c); break; // Heart glasses
    case 5: for (const s of SIDES) flatShape(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.52 : 1; return [Math.sin(a) * r, Math.cos(a) * r] as [number, number]; }), 0.108, c, s, 0.052); arms(c); break; // Star glasses
    case 6: k.hoop(0.08, 0.009, GOLD, on(1, { metal: 0.8 }), Math.PI * 2, 30); k.pill(0.004, 0.17, GOLD, { at: [0.19, 1.25, 0.19], rot: [0.2, 0, 0.12], bone: B.head, metal: 0.8 }); break; // Monocle
    case 7: k.ball(0.076, c, on(1, { at: eye(1, 0.008), scale: [1, 1.05, 0.25] }), 20); k.hoop(0.268, 0.0075, c, { at: [0, 1.5, 0], rot: [Math.PI / 2 - 0.12, 0.3, 0], scale: [1.01, 0.97, 1], bone: B.head }); break; // Eye patch
    case 8: moustache(1); break; // Moustache
    case 9: beard(k, hair); moustache(0.85); break; // Beard
    case 10: k.add(headShape(48, 48, 1.03), c, { at: [0, J.headY, 0.004], bone: B.head, paint: (x, y, z) => (Math.abs(angle(x, z)) < 0.85 && y < 1.338 && y > 1.17 ? (wave(y, 0.045) ? c : dark(c, 0.06)) : null) }); for (const s of SIDES) k.hoop(0.052, 0.005, WHITE, { at: [s * 0.236, 1.33, 0.09], rot: [0, s * 1.1, 0], bone: B.head }); break; // Face mask
    case 11: k.ball(0.045, '#e23f3a', { at: [0, 1.338, onFace(0, 1.338) + 0.02], bone: B.head, gloss: 1 }, 16); for (const s of SIDES) k.ball(0.04, '#ff8fa8', { at: [s * 0.17, 1.315, onFace(0.17, 1.315)], scale: [1.1, 1, 0.25], rot: [0, s * 0.62, 0], bone: B.head }); break; // Clown nose
    default:
  }
}

function buildNeck(k: Sew, look: Look): void {
  const c = DYES[look.neckC];
  const drop = (n: number, r: number, low: number, make: (i: number, at: [number, number, number]) => void) => { for (let i = 0; i < n; i++) { const u = (i / n) * Math.PI * 2, f = (1 + Math.cos(u)) / 2; make(i, [Math.sin(u) * r, 1.15 - f * low, Math.cos(u) * r * 0.9 + f * 0.052 + 0.004]); } };
  switch (look.neck) {
    case 1: drop(26, 0.108, 0.075, (_i, at) => k.ball(0.0125, c, { at, bone: B.chest, metal: 0.8, gloss: 0.9 }, 8)); k.ball(0.03, c, { at: [0, 1.05, 0.172], scale: [1, 1, 0.4], bone: B.chest, metal: 0.8, gloss: 0.9 }); break; // Chain
    case 2: drop(20, 0.108, 0.05, (_i, at) => k.ball(0.0175, c, { at, bone: B.chest, gloss: 1 }, 10)); break; // Pearls
    case 3: k.hoop(0.112, 0.043, c, { at: [0, 1.155, 0.006], rot: [Math.PI / 2 + 0.1, 0, 0], bone: B.chest }); for (let i = 0; i < 5; i++) k.box(0.075, 0.052, 0.026, i % 2 ? light(c, 0.35) : c, { at: [0.075, 1.09 - i * 0.05, 0.19 - i * 0.002], rot: [0, 0.2, -0.05], bone: torsoW }); break; // Scarf
    case 4: for (const s of SIDES) k.cyl(0.012, 0.042, 0.07, c, { at: [s * 0.04, 1.128, 0.152], rot: [0, 0, s * Math.PI / 2], scale: [1, 1, 0.55], bone: B.chest, gloss: 0.5 }, 10); k.ball(0.017, dark(c, 0.2), { at: [0, 1.128, 0.158], bone: B.chest }, 8); break; // Bow tie
    case 5: tieOn(k, c, 0.04); break; // Tie
    case 6: drop(18, 0.135, 0.11, (i, at) => { for (let p = 0; p < 4; p++) { const q = (p / 4) * Math.PI * 2; k.ball(0.021, i % 2 ? c : light(c, 0.5), { at: [at[0] + Math.cos(q) * 0.018, at[1] + Math.sin(q) * 0.018, at[2] + 0.006], bone: B.chest }, 7); } }); break; // Flower garland
    case 7: drop(22, 0.106, 0.17, (_i, at) => k.box(0.026, 0.03, 0.008, c, { at: [at[0], at[1], at[2] + (at[1] < 1.08 ? 0.012 : 0)], bone: B.chest })); k.cyl(0.046, 0.046, 0.014, GOLD, { at: [0, 0.945, 0.18], rot: [Math.PI / 2, 0, 0], bone: torsoW, metal: 0.8, gloss: 0.9 }, 22); break; // Medal
    case 8: // Backpack
      k.add(new THREE.CapsuleGeometry(0.13, 0.1, 5, 14), c, { at: [0, 0.96, -0.22], scale: [1.05, 1, 0.62], bone: B.chest });
      k.ball(0.082, light(c, 0.25), { at: [0, 0.9, -0.29], scale: [1.1, 0.8, 0.5], bone: B.chest });
      for (const s of SIDES) for (let i = 0; i < 12; i++) { const a = -0.9 + (i / 11) * 3.4; k.box(0.032, 0.05, 0.014, dark(c, 0.2), { at: [s * 0.115, 1.0 + Math.sin(a) * 0.145, 0.0 + Math.cos(a) * 0.185], rot: [-a, 0, 0], bone: B.chest }); }
      break;
    case 9: { // Cape
      const g = new THREE.PlaneGeometry(1, 1, 14, 14), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = 0.5 - p.getY(i), w = 0.3 + v * 0.42; p.setXYZ(i, u * w, 1.13 - v * 0.83, -0.14 - v * 0.13 + Math.abs(u) ** 2 * (0.42 - v * 0.12) + Math.cos(u * 19) * 0.013 * v); }
      g.computeVertexNormals();
      const back = g.clone(); back.index!.array.reverse(); back.computeVertexNormals();
      k.add(g, dark(c, 0.25), { bone: B.back }); k.add(back, c, { bone: B.back, gloss: 0.3 });
      k.hoop(0.115, 0.016, c, { at: [0, 1.135, 0.0], rot: [Math.PI / 2 + 0.12, 0, 0], bone: B.chest }); k.ball(0.022, GOLD, { at: [0, 1.118, 0.125], bone: B.chest, metal: 0.8, gloss: 0.9 });
      break;
    }
    case 10: for (const s of SIDES) for (let j = 0; j < 3; j++) for (let i = 0; i < 5 - j; i++) k.ball(0.062, j ? c : dark(c, 0.06), { at: [s * (0.09 + i * 0.062), 1.1 + i * 0.045 - j * 0.066 - i * j * 0.012, -0.175 - i * 0.012 - j * 0.008], scale: [0.72, 1.35, 0.35], rot: [0, 0, s * -(0.55 - j * 0.16)], bone: B.back }, 9); break; // Wings
    case 11: // Guitar
      k.ball(0.14, c, { at: [0.07, 0.8, -0.225], scale: [1, 1, 0.36], bone: B.chest, gloss: 0.8 }); k.ball(0.105, c, { at: [0.0, 0.94, -0.225], scale: [1, 1, 0.42], bone: B.chest, gloss: 0.8 });
      k.ball(0.045, '#23202a', { at: [0.035, 0.87, -0.27], scale: [1, 1, 0.3], bone: B.chest }); k.box(0.036, 0.44, 0.03, '#5a3a26', { at: [-0.125, 1.2, -0.23], rot: [0, 0, 0.46], bone: B.chest }); k.box(0.06, 0.09, 0.026, dark(c, 0.3), { at: [-0.24, 1.43, -0.23], rot: [0, 0, 0.46], bone: B.chest });
      for (let i = 0; i < 9; i++) { const q = i / 8; k.box(0.03, 0.05, 0.012, '#5a3a26', { at: [-0.12 + q * 0.22, 1.12 - q * 0.33, frontZ(1.12 - q * 0.33, 0.052, -0.12 + q * 0.22) + 0.002], rot: [0, 0, 0.58], bone: torsoW }); }
      break;
    default:
  }
}

function buildRing(k: Sew, look: Look): void {
  if (!look.ring) return;
  const c = DYES[look.ringC];
  // Worn on the left hand's second finger, a size too big so it can be seen from the board.
  const [x, y, z] = [J.armX, 0.594, 0.0125];
  const band = (color: string, dy = 0, dz = 0, metal = 0.85) => k.hoop(0.0195, 0.0062, color, { at: [x, y + dy, z + dz], rot: [Math.PI / 2, 0, 0], bone: B.handL, metal, gloss: 1 }, Math.PI * 2, 16);
  const gem = (r: number, color: string, at: [number, number, number] = [x + 0.028, y, z]) => k.add(new THREE.OctahedronGeometry(r, 0), color, { at, bone: B.handL, gloss: 1 });
  switch (look.ring) {
    case 1: band(c); break;
    case 2: band(GOLD); gem(0.017, c); break;
    case 3: band(STEEL); gem(0.03, light(c, 0.35), [x + 0.036, y, z]); for (const d of [1, -1]) gem(0.011, WHITE, [x + 0.026, y + d * 0.014, z + d * 0.014]); break;
    case 4: band(c, 0.008); band(light(c, 0.4), -0.008); band(STEEL, 0.004, -0.0245); break;
    case 5: band(GOLD); k.cyl(0.021, 0.021, 0.012, c, { at: [x + 0.026, y, z], rot: [0, 0, Math.PI / 2], bone: B.handL, gloss: 1 }, 14); break;
    case 6: band(GOLD); for (let i = 0; i < 6; i++) { const q = (i / 6) * Math.PI * 2; k.ball(0.011, c, { at: [x + 0.027, y + Math.sin(q) * 0.015, z + Math.cos(q) * 0.015], bone: B.handL }, 8); } k.ball(0.01, GOLD, { at: [x + 0.034, y, z], bone: B.handL, metal: 0.6 }, 8); break;
    default: k.hoop(0.045, 0.012, c, { at: [J.armX, 0.705, 0], rot: [Math.PI / 2, 0, 0], bone: B.foreL, metal: 0.8, gloss: 1 }); band(c); gem(0.013, WHITE);
  }
}

export function dress(look: Look, coarse = false): THREE.BufferGeometry {
  const k = new Sew(coarse);
  buildBody(k, SKINS[look.skin], look.hair === 0 ? '#5a4030' : dark(DYES[look.hairC], 0.35), look.hairC + look.skin * 3);
  // A belt under a long shirt would only poke through it.
  tucked = TOPS[look.top].hem >= 0.715 || TOPS[look.top].open === true;
  buildBottom(k, look);
  tucked = true;
  buildTop(k, look);
  buildShoes(k, look);
  buildHair(k, look, HATS[look.hat]?.covers ?? false);
  const hat = HATS[look.hat];
  if (hat) {
    // Worn over the hair: big hair needs a bigger band.
    k.fit = { size: hat.covers ? 1.05 : ({ 0: 1, 2: 1.01, 12: 1.1, 13: 1.32, 14: 1.01 } as Record<number, number>)[look.hair] ?? 1.07, y: J.headY };
    hat.make(k, DYES[look.hatC]);
    k.fit = null;
  }
  buildFace(k, look);
  buildNeck(k, look);
  buildRing(k, look);
  return k.geometry(chibi);
}
