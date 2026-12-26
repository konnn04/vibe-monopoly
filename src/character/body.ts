import * as THREE from 'three';
import { B, dark, light, mix, Ring, Sew, Stitch, V3, Weights } from './sew';

/**
 * Rest pose measurements the clothes are cut to. Feet at 0, about 1.72 tall, facing +z.
 * shape.ts then turns this into the short, big-headed figure seen in the game.
 */
export const J = {
  hip: 0.66, knee: 0.37, ankle: 0.09, legX: 0.088,
  waist: 0.8, chest: 0.92, shoulder: 1.075, armX: 0.206, elbow: 0.87, wrist: 0.69,
  neck: 1.17, headY: 1.44,
};
export const HEAD: [number, number, number] = [0.27, 0.262, 0.25];

const ramp = (x: number, a: number, b: number): number => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const two = (low: number, high: number, k: number): Weights => (k <= 0 ? [[low, 1]] : k >= 1 ? [[high, 1]] : [[low, 1 - k], [high, k]]);

export const torsoW = (_x: number, y: number): Weights => two(B.hips, B.chest, ramp(y, 0.77, 0.93));
export const armW = (side: 1 | -1) => (_x: number, y: number): Weights => {
  const [arm, fore] = side > 0 ? [B.armL, B.foreL] : [B.armR, B.foreR];
  return two(fore, arm, ramp(y, J.elbow - 0.045, J.elbow + 0.045));
};
export const legW = (side: 1 | -1) => (_x: number, y: number): Weights => {
  const [leg, shin] = side > 0 ? [B.legL, B.shinL] : [B.legR, B.shinR];
  if (y > 0.6) return two(leg, B.hips, ramp(y, 0.6, 0.72));
  return two(shin, leg, ramp(y, J.knee - 0.055, J.knee + 0.055));
};
/** Skirts and coat tails follow both legs a little. */
export const skirtW = (x: number, y: number, z: number): Weights => {
  if (y > 0.68) return torsoW(x, y);
  const k = ramp(y, 0.7, 0.35) || (1 - ramp(y, 0.35, 0.7));
  const swing = k * 0.72;
  const left = ramp(x + z * 0, -0.12, 0.12);
  return [[B.hips, 1 - swing], [B.legL, swing * left], [B.legR, swing * (1 - left)]];
};

const TORSO: [number, number, number][] = [
  [0.6, 0.12, 0.085], [0.66, 0.166, 0.126], [0.72, 0.18, 0.143], [0.8, 0.168, 0.136], [0.88, 0.162, 0.132], [0.98, 0.162, 0.128],
  [1.05, 0.158, 0.12], [1.1, 0.138, 0.106], [1.135, 0.106, 0.09], [1.165, 0.08, 0.078], [1.24, 0.07, 0.07],
];
export function torsoAt(y: number): [number, number] {
  if (y <= TORSO[0][0]) return [TORSO[0][1], TORSO[0][2]];
  for (let i = 1; i < TORSO.length; i++) {
    const [b, bx, bz] = TORSO[i], [a, ax, az] = TORSO[i - 1];
    if (y <= b) { const k = (y - a) / (b - a); return [ax + (bx - ax) * k, az + (bz - az) * k]; }
  }
  const last = TORSO[TORSO.length - 1];
  return [last[1], last[2]];
}
/** Evenly spaced torso rings from hem to neck, let out by `ease`. */
export function torsoRings(from: number, to: number, ease: number, steps = 16, hem = 0): Ring[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const y = from + ((to - from) * i) / steps;
    let [rx, rz] = torsoAt(Math.max(y, 0.7));
    if (y < 0.7) { rx = 0.182; rz = 0.146; }
    const flare = hem * Math.max(0, (0.8 - y) / Math.max(0.1, 0.8 - from));
    return { y, rx: rx + ease + flare, rz: rz + ease + flare };
  });
}
export const armRings = (side: 1 | -1, from: number, to: number, top: number, bottom: number, steps = 9): Ring[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const y = from + ((to - from) * i) / steps;
    const r = bottom + ((top - bottom) * i) / steps;
    return { y, rx: r, rz: r, x: side * J.armX };
  });
export function legRadius(y: number): number {
  return y > J.knee ? 0.068 + ((y - J.knee) / (J.hip - J.knee)) * 0.022 : 0.056 + (Math.max(0, y - J.ankle) / (J.knee - J.ankle)) * 0.012;
}

/** Arm and shoulder in one piece: up from `end`, over the shoulder and into the chest. */
export function sleeve(k: Sew, side: 1 | -1, end: number, radius: (y: number) => number, color: string, o: Stitch & { around?: number } = {}): void {
  const n = 10, path: V3[] = [], w: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const y = end + ((1.02 - end) * i) / n; path.push([side * J.armX, y, 0]); const r = radius(y); w.push([r, r]); }
  const r = radius(1.02);
  // The slope from the arm to the neck.
  for (const [x, y, a, b] of [[-0.006, 1.052, 1, 1.0], [-0.03, 1.079, 0.99, 0.98], [-0.062, 1.093, 0.95, 0.86], [-0.1, 1.1, 0.86, 0.68], [-0.14, 1.1, 0.72, 0.5]]) { path.push([side * (J.armX + x), y, 0]); w.push([r * a, r * b]); }
  const down = armW(side), arm = side > 0 ? B.armL : B.armR;
  k.sweep(path, w, path.map(() => [0, 0, 1]), color, {
    ...o,
    bone: (x, y, z) => { const c = 1 - ramp(Math.abs(x) + Math.max(0, 1.05 - y) * 2, 0.085, 0.185); return y > 0.95 && c > 0 ? [[B.chest, c], [arm, 1 - c]] : down(x, y); },
  }, o.around ?? (k.coarse ? 10 : 18));
}

/** Outline of the head at height v (-1 chin, 1 crown): full cheeks, small chin. */
const jaw = (v: number): number => 1 + 0.035 * Math.exp(-(((v + 0.32) / 0.3) ** 2)) - 0.36 * Math.max(0, -v - 0.38) ** 1.45;
const front = (v: number): number => 1 + 0.02 * Math.exp(-(((v + 0.35) / 0.3) ** 2)) - 0.14 * Math.max(0, -v - 0.4);

/** The head's surface, let out by `grow`; also used for things that wrap the face. */
export function headShape(cols: number, rows: number, grow = 1): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, cols, rows), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = p.getY(i); p.setXYZ(i, p.getX(i) * HEAD[0] * jaw(v) * grow, v * HEAD[1] * grow, p.getZ(i) * HEAD[2] * front(v) * grow); }
  g.computeVertexNormals();
  return g;
}

/** z of the face surface, so features sit on the skin. */
export function onFace(x: number, y: number): number {
  const v = (y - J.headY) / HEAD[1];
  return HEAD[2] * front(v) * Math.sqrt(Math.max(0, 1 - v * v - (x / (HEAD[0] * jaw(v))) ** 2));
}

/** Centre of the eye on the left side of the figure. */
export const EYE = { x: 0.112, y: 1.392, w: 0.05, h: 0.066 };

type Tone = string | ((x: number, y: number) => string);
const toned = (t: Tone, x: number, y: number) => new THREE.Color(typeof t === 'string' ? t : t(x, y));

/** A flat shape painted onto the face. Points go round `c`; colours may change from place to place. */
function patch(k: Sew, c: [number, number], points: [number, number][], out: number, tone: Tone, bone: number, fine = 3): void {
  const rings = k.coarse ? Math.min(2, fine) : fine;
  const pos: number[] = [], col: number[] = [], index: number[] = [], n = points.length;
  const put = (x: number, y: number) => { pos.push(x, y, onFace(x, y) + out); const q = toned(tone, x, y); col.push(q.r, q.g, q.b); };
  put(...c);
  for (let r = 1; r <= rings; r++) for (const [x, y] of points) put(c[0] + ((x - c[0]) * r) / rings, c[1] + ((y - c[1]) * r) / rings);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    index.push(0, 1 + i, 1 + j);
    for (let r = 0; r < rings - 1; r++) { const a = 1 + r * n; index.push(a + i, a + n + i, a + n + j, a + i, a + n + j, a + j); }
  }
  decal(k, pos, col, index, bone);
}
/** A brush stroke on the face, thick and thin. */
function stroke(k: Sew, points: [number, number][], width: (t: number) => number, out: number, tone: Tone, bone: number): void {
  const pos: number[] = [], col: number[] = [], index: number[] = [], n = points.length;
  points.forEach(([x, y], i) => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(n - 1, i + 1)]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const w = width(i / (n - 1)) / 2, [nx, ny] = [(-(b[1] - a[1]) / l) * w, ((b[0] - a[0]) / l) * w];
    for (const d of [1, -1]) { pos.push(x + nx * d, y + ny * d, onFace(x + nx * d, y + ny * d) + out); const q = toned(tone, x, y); col.push(q.r, q.g, q.b); }
    if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i);
  });
  decal(k, pos, col, index, bone);
}
function decal(k: Sew, pos: number[], col: number[], index: number[], bone: number): void {
  // Always face outwards, whichever way the points went round.
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    if ((pos[b] - pos[a]) * (pos[c + 1] - pos[a + 1]) - (pos[b + 1] - pos[a + 1]) * (pos[c] - pos[a]) < 0) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  k.add(g, '#ffffff', { bone, line: 0, flat: true });
}
const oval = (x: number, y: number, w: number, h: number, power = 2, n = 26): [number, number][] =>
  Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [x + Math.sign(c) * Math.abs(c) ** (2 / power) * w, y + Math.sign(s) * Math.abs(s) ** (2 / power) * h]; });
const arc = (n: number, f: (t: number) => [number, number]): [number, number][] => Array.from({ length: n + 1 }, (_, i) => f(i / n));

function buildFaceFeatures(k: Sew, skin: string, brow: string, iris: string): void {
  const tone = new THREE.Color(skin), deep = tone.r + tone.g + tone.b < 0.75;
  const lash = '#2b1a22', lip = deep ? '#54201f' : '#a2433f';
  const { x: EX, y: EY, w, h } = EYE;
  for (const s of [1, -1] as const) {
    const cx = s * EX;
    // Blush, fading into the skin.
    const [bx, by] = [s * 0.172, 1.322], pink = mix(skin, deep ? '#e0563f' : '#ff7d74', deep ? 0.34 : 0.5);
    patch(k, [bx, by], oval(bx, by, 0.043, 0.026), 0.0022, (x, y) => mix(pink, skin, Math.min(1, Math.hypot((x - bx) / 0.043, (y - by) / 0.026))), B.head, 4);
    patch(k, [cx, EY], oval(cx, EY, w, h, 2.5), 0.003, (_x, y) => mix('#ffffff', '#c9cfe4', Math.max(0, (y - EY) / h)), B.eyes);
    const ix = cx - s * 0.004;
    patch(k, [ix, EY], oval(ix, EY - 0.002, w * 0.79, h * 0.9, 2.2), 0.0045, dark(iris, 0.72), B.eyes);
    patch(k, [ix, EY], oval(ix, EY - 0.004, w * 0.69, h * 0.8, 2.2), 0.006, (_x, y) => { const q = (y - EY) / h; return q > 0 ? mix(iris, dark(iris, 0.75), Math.min(1, q * 1.5)) : mix(iris, light(iris, 0.42), Math.min(1, -q * 1.35)); }, B.eyes, 5);
    patch(k, [ix, EY], oval(ix, EY + 0.002, w * 0.34, h * 0.42), 0.0075, '#1c1118', B.eyes);
    patch(k, [cx + 0.014, EY + 0.027], oval(cx + 0.014, EY + 0.027, 0.0145, 0.0185), 0.0095, '#ffffff', B.eyes, 1);
    patch(k, [cx - 0.016, EY - 0.029], oval(cx - 0.016, EY - 0.029, 0.0075, 0.0085), 0.0095, '#ffffff', B.eyes, 1);
    // Upper lashes: thin at the nose, thick and flicked up at the outer end.
    stroke(k, arc(14, (t) => { const a = Math.PI * (0.93 - t * 0.86), fl = Math.max(0, t - 0.82) / 0.18; return [cx + s * (-Math.cos(Math.PI - a) * w * 1.04 + fl * 0.014), EY + Math.sin(a) ** 0.72 * h * 1.0 + 0.002 - (1 - fl) * 0 - Math.max(0, t - 0.9) * 0.02]; }), (t) => 0.007 + 0.0135 * Math.sin(Math.min(1, t * 1.12) * Math.PI * 0.62) - Math.max(0, t - 0.86) * 0.11, 0.0088, lash, B.eyes);
    stroke(k, arc(5, (t) => [cx + s * w * (0.99 + t * 0.34), EY + h * (0.4 + t * 0.32)]), (t) => 0.0115 * (1 - t) + 0.001, 0.0088, lash, B.eyes);
    stroke(k, arc(7, (t) => { const a = Math.PI * (1.86 - t * 0.42); return [cx + s * Math.cos(a) * w, EY + Math.sin(a) * h * 1.01]; }), (t) => 0.0045 * Math.sin((0.15 + t * 0.8) * Math.PI), 0.0085, mix(lash, skin, 0.25), B.eyes);
    stroke(k, arc(10, (t) => [s * (0.062 + t * 0.098), 1.494 + Math.sin(t * Math.PI * 0.85) * 0.014 - t * 0.002]), (t) => 0.0145 * Math.sin((0.22 + t * 0.72) * Math.PI) ** 0.8, 0.006, brow, s > 0 ? B.browL : B.browR);
  }
  stroke(k, arc(4, (t) => [-0.007 + t * 0.014, 1.334 - Math.sin(t * Math.PI) * 0.004]), (t) => 0.007 * Math.sin((0.15 + t * 0.7) * Math.PI), 0.0035, mix(skin, deep ? '#1b0c0a' : '#c4573f', 0.45), B.head);
  stroke(k, arc(12, (t) => [-0.036 + t * 0.072, 1.293 - Math.sin(t * Math.PI) * 0.017]), (t) => 0.0035 + 0.0045 * Math.sin(t * Math.PI), 0.004, lip, B.smile);
  stroke(k, arc(12, (t) => [-0.029 + t * 0.058, 1.272 + Math.sin(t * Math.PI) * 0.014]), (t) => 0.0035 + 0.0045 * Math.sin(t * Math.PI), 0.004, lip, B.frown);
  // Open mouth: a rounded D with teeth and tongue.
  const mouth = (grow: number): [number, number][] => [...arc(8, (t): [number, number] => [(0.041 + grow) * (1 - 2 * t), 1.302 + grow - Math.sin(t * Math.PI) * 0.004]), ...arc(14, (t): [number, number] => { const a = Math.PI * (1 + t); return [Math.cos(a) * (0.041 + grow), 1.3 + Math.sin(a) * (0.05 + grow)]; }).slice(1, -1)];
  patch(k, [0, 1.282], mouth(0.0045), 0.0032, lip, B.open, 2);
  patch(k, [0, 1.282], mouth(0), 0.0046, '#8a2030', B.open, 2);
  patch(k, [0, 1.264], oval(0, 1.265, 0.025, 0.012), 0.006, '#f58087', B.open, 1);
  patch(k, [0, 1.296], [[-0.033, 1.2995], [0.033, 1.2995], [0.027, 1.2915], [-0.027, 1.2915]], 0.006, '#ffffff', B.open, 1);
}

const IRISES = ['#7a4526', '#8f5a2c', '#5b3a78', '#2f6fc0', '#2f8f63', '#b0602a', '#3b4f9a', '#8a3440'];

export function buildBody(k: Sew, skin: string, hair: string, eyes: number): void {
  const flesh = { gloss: 0.2 };
  k.tube(torsoRings(0.6, 1.24, 0, 16).map((r) => { const [rx, rz] = torsoAt(r.y); return { y: r.y, rx, rz }; }), skin, { bone: torsoW, ...flesh, sides: 24 });
  for (const s of [1, -1] as const) {
    sleeve(k, s, J.wrist - 0.02, (y) => 0.043 + ((y - 0.67) / 0.35) * 0.012, skin, { ...flesh, around: k.coarse ? 8 : 14 });
    const hand = s > 0 ? B.handL : B.handR, x = s * J.armX;
    // Palm flows out of the wrist; the fingers lie together, with only the thumb apart.
    k.sweep([[x, 0.705, 0], [x, 0.67, 0.001], [x, 0.64, 0.003], [x, 0.612, 0.004], [x, 0.594, 0.004]], [[0.04, 0.036], [0.044, 0.034], [0.05, 0.032], [0.049, 0.029], [0.043, 0.024]], Array(5).fill([0, 0, 1]), skin, { bone: hand, ...flesh }, 14);
    for (let f = 0; f < 4; f++) k.pill(0.0175, 0.034 - (f === 3 ? 0.01 : f === 0 ? 0.004 : 0), skin, { at: [x, 0.592 + (f === 3 ? 0.007 : f === 0 ? 0.003 : 0), 0.0345 - f * 0.0202], bone: hand, ...flesh });
    k.sweep([[x, 0.668, 0.028], [x - s * 0.004, 0.645, 0.05], [x - s * 0.008, 0.618, 0.062], [x - s * 0.01, 0.6, 0.063]], [[0.017, 0.017], [0.021, 0.02], [0.018, 0.018], [0.009, 0.009]], Array(4).fill([s, 0, 0]), skin, { bone: hand, ...flesh }, 10);
    k.tube(Array.from({ length: 12 }, (_, i) => { const y = 0.06 + (i / 11) * 0.6, r = legRadius(y); return { y, rx: r, rz: r, x: s * J.legX }; }), skin, { bone: legW(s), sides: 14, ...flesh });
    foot(k, s, skin, 0.05, 0.075, 0.92, { ...flesh });
    // Ears, half under the hair.
    k.ball(0.052, skin, { at: [s * 0.272, 1.4, -0.005], scale: [0.42, 1, 0.72], rot: [0, s * -0.25, s * -0.12], bone: B.head, ...flesh }, 14);
    k.ball(0.032, mix(skin, '#c4503c', 0.28), { at: [s * 0.284, 1.4, 0.008], scale: [0.3, 1, 0.6], rot: [0, s * -0.25, s * -0.12], bone: B.head, line: 0 }, 10);
  }
  k.add(headShape(k.coarse ? 26 : 44, k.coarse ? 18 : 32), skin, { at: [0, J.headY, 0], bone: B.head, ...flesh });
  buildFaceFeatures(k, skin, hair, IRISES[eyes % IRISES.length]);
}

/** Sole under `foot`, following the same outline a little wider. */
export function sole(k: Sew, s: 1 | -1, color: string, h: number, size = 1.12, o: Stitch = {}): void {
  const n = k.coarse ? 18 : 32, pos: number[] = [], index: number[] = [];
  const levels = [[0, 0.95], [h * 0.25, 1], [h * 0.8, 1], [h, 0.97]];
  for (const [y, grow] of levels) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), q = ramp(z, 0.35, -0.55);
    pos.push(Math.sign(x) * Math.abs(x) ** 0.85 * (0.07 - 0.012 * q) * size * grow + (z > 0 ? -s * z * z * 0.006 : 0), y, 0.045 + Math.sign(z) * Math.abs(z) ** 0.86 * 0.112 * size * grow);
  }
  for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const p = j * n + i, q = j * n + ((i + 1) % n); index.push(p, q, q + n, p, q + n, p + n); }
  for (const j of [0, 3]) { const m = pos.length / 3; pos.push(0, levels[j][0], 0.045); for (let i = 0; i < n; i++) { const p = j * n + i, q = j * n + ((i + 1) % n); index.push(...(j ? [m, p, q] : [m, q, p])); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  k.add(g, color, { at: [s * J.legX, 0, 0], bone: s > 0 ? B.footL : B.footR, ...o });
}

/** A foot or shoe in one piece: flat sole, round toe, rising to the ankle. */
export function foot(k: Sew, s: 1 | -1, color: string, toe: number, heel: number, size = 1, o: Stitch = {}): void {
  const g = new THREE.SphereGeometry(1, k.coarse ? 12 : 24, k.coarse ? 8 : 16), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], q = ramp(z, 0.35, -0.55), full = Math.sign(z) * Math.abs(z) ** 0.86;
    p.setXYZ(i, Math.sign(x) * Math.abs(x) ** 0.85 * (0.07 - 0.012 * q) * size + (z > 0 ? -s * z * z * 0.006 : 0), y > 0 ? 0.02 + y ** 0.8 * (toe + (heel - toe) * q - 0.02) : 0.02 + y * 0.018, 0.045 + full * 0.112 * size);
  }
  g.computeVertexNormals();
  k.add(g, color, { at: [s * J.legX, 0, 0], bone: s > 0 ? B.footL : B.footR, ...o });
}
