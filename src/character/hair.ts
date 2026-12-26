import * as THREE from 'three';
import { HEAD, J } from './body';
import { DYES, Look } from './look';
import { B, dark, light, mix, Sew, V3 } from './sew';

const SIDES = [1, -1] as const;
const PI = Math.PI;

/** A point on (or `out` above) the head: `u` is the angle from the front. Below the ears hair hangs straight. */
function at(u: number, y: number, out: number): V3 {
  const v = Math.min(0.985, (y - J.headY) / HEAD[1]);
  const r = v < 0 ? Math.max(0.9, Math.sqrt(Math.max(0, 1 - v * v))) : Math.sqrt(1 - v * v);
  return [Math.sin(u) * (HEAD[0] * r + out), y + Math.max(0, v) * out * 0.8, Math.cos(u) * (HEAD[2] * r + out)];
}

/** Light falls on hair in a band around the crown, as in a drawing. */
const sheen = (_x: number, y: number): number => {
  const band = Math.exp(-(((y - 1.585) / 0.028) ** 2)) * 0.55;
  return band - Math.max(0, 1.44 - y) * 0.35;
};

interface Lock { from: [number, number, number]; to: [number, number, number]; w: number; flat?: number; puff?: number; wave?: number; waves?: number; blunt?: boolean }
/** One tapering lock from a root to a tip, each given as [angle, height, distance from the head]. */
function lock(k: Sew, c: string, l: Lock, bone = B.head): void {
  const n = k.coarse ? 6 : 11, [u0, y0, o0] = l.from, [u1, y1, o1] = l.to;
  const path: V3[] = [], w: [number, number][] = [], side: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = Math.sin(t * PI);
    const bend = l.wave ? Math.sin(t * PI * 2 * (l.waves ?? 1.5)) * l.wave * t : 0;
    const u = u0 + (u1 - u0) * (t * t * 0.45 + t * 0.55) + bend;
    // Fast around the crown, then falling.
    path.push(at(u, y0 + (y1 - y0) * (0.35 * t + 0.65 * t * t), o0 + (o1 - o0) * t + s * (l.puff ?? 0.012)));
    const taper = l.blunt ? Math.min(1, 0.62 + t) * (t > 0.92 ? 0.8 : 1) : t < 0.42 ? 0.6 + 0.4 * Math.sin((t / 0.42) * PI / 2) : Math.max(0, Math.cos(((t - 0.42) / 0.58) * PI / 2)) ** 0.75;
    w.push([Math.max(0.002, l.w * taper), Math.max(0.002, l.w * (l.flat ?? 0.42) * taper)]);
    side.push([Math.cos(u), 0, -Math.sin(u)]);
  }
  k.sweep(path, w, side, c, { bone, gloss: 0.5, tint: sheen }, k.coarse ? 6 : 10);
}

/** A free lock through points in space, for tails and braids. */
function strand(k: Sew, c: string, pts: V3[], width: (t: number) => number, side: V3, bone = B.head, flat = 0.7): void {
  const n = k.coarse ? 8 : 16;
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const path = Array.from({ length: n + 1 }, (_, i) => curve.getPoint(i / n).toArray() as V3);
  k.sweep(path, path.map((_, i) => { const w = Math.max(0.002, width(i / n)); return [w, w * flat]; }), path.map(() => side), c, { bone, gloss: 0.5, tint: (x, y, z) => sheen(x, y) + Math.sin(x * 60 + z * 40) * 0.03 }, k.coarse ? 7 : 12);
}
const plump = (w: number) => (t: number): number => w * (t < 0.3 ? 0.5 + 0.5 * Math.sin((t / 0.3) * PI / 2) : Math.max(0, Math.cos(((t - 0.3) / 0.7) * PI / 2)) ** 0.7);

/** Skull cap that the locks grow from: `line(u)` is the lowest covered height at each angle from the front. */
export function shell(k: Sew, c: string, thick: number, line: (u: number) => number, shape: V3 = [1, 1, 1], hair = false): void {
  const cols = k.coarse ? 26 : 44, rows = k.coarse ? 6 : 12, cy = J.headY;
  const [rx, ry, rz] = [(HEAD[0] + thick) * shape[0], (HEAD[1] + thick) * shape[1], (HEAD[2] + thick) * shape[2]];
  const pos: number[] = [], index: number[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i < cols; i++) {
    const u = (i / cols) * PI * 2;
    const low = Math.asin(Math.max(-0.98, Math.min(0.98, (line(u > PI ? u - PI * 2 : u) - cy) / ry)));
    const e = low + (PI / 2 - low) * (j / rows);
    // The rim turns in towards the head, so it reads as a thickness and not as a cut-out.
    const rim = j === 0 && hair ? 0.955 : 1;
    pos.push(Math.sin(u) * Math.cos(e) * rx * rim, cy + Math.sin(e) * ry, Math.cos(u) * Math.cos(e) * rz * rim);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const p = j * cols + i, q = j * cols + ((i + 1) % cols); index.push(p, q, q + cols, p, q + cols, p + cols); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  k.add(g, c, { bone: B.head, gloss: hair ? 0.5 : 0.3, tint: hair ? sheen : undefined });
}
const hairline = (front: number, side: number, back: number) => (u: number): number => {
  const a = Math.abs(u);
  if (a < 0.9) return front;
  if (a < 1.4) return front + ((side - front) * (a - 0.9)) / 0.5;
  return side + ((back - side) * Math.min(1, (a - 1.4) / 0.7));
};

export function buildHair(k: Sew, look: Look, covered: boolean): void {
  if (!look.hair) return;
  const c = DYES[look.hairC], tie = DYES[look.hatC];
  const low = mix(c, dark(c, 0.3), 0.35);
  const tone = (i: number) => (i % 2 ? low : c);
  const lift = covered ? 0.006 : 0.034;
  const top = covered ? 1.55 : 1.688;
  const cap = (front = 1.56, side = 1.42, back = 1.27) => shell(k, c, covered ? 0.012 : 0.03, hairline(front, side, back), [1, 1, 1], true);

  /** Fringe: locks from a parting at angle `part`, ending between and beside the eyes. */
  const fringe = (part: number, n: number, end: number, w: number, o: { sweep?: number; side?: number; blunt?: boolean; from?: number; to?: number } = {}) => {
    const [a, b] = [o.from ?? -1.02, o.to ?? 1.02];
    for (let i = 0; i < n; i++) {
      const u = a + ((b - a) * i) / (n - 1), d = Math.abs(u) / 1.02;
      const y = end + 0.012 * (i % 2) - (o.side ?? 0.06) * d ** 2.4;
      lock(k, tone(i), { from: [part + (u - part) * 0.3, top - Math.abs(u - part) * 0.012, lift * 0.55], to: [u + (o.sweep ?? 0), y, 0.012], w: w * (1 + 0.14 * (i % 3 === 1 ? 1 : 0)), puff: covered ? 0.006 : 0.022, blunt: o.blunt });
    }
  };
  /** Locks in front of the ears. */
  const sides = (end: number, w = 0.045, out = 0.016) => { for (const s of SIDES) { lock(k, c, { from: [s * 1.0, covered ? 1.53 : 1.62, lift * 0.6], to: [s * 1.13, end, out], w }); lock(k, low, { from: [s * 1.25, covered ? 1.52 : 1.6, lift * 0.6], to: [s * 1.38, end + 0.03, out + 0.004], w: w * 1.1 }); } };
  /** Back of the head, from one ear round to the other. */
  const back = (n: number, end: number, w: number, o: { out?: number; wave?: number; waves?: number; vary?: number; from?: number } = {}) => {
    const f = o.from ?? 1.45;
    for (const row of [0, 1]) for (let i = 0; i < n - row; i++) {
      const u = f + ((PI * 2 - f * 2) * (i + row * 0.5)) / (n - 1);
      lock(k, tone(i + row), { from: [u, covered ? 1.53 : 1.63 - row * 0.05, lift * 0.75 + row * 0.006], to: [u, end + (o.vary ?? 0.03) * ((i * 7 + row * 3) % 3) - row * 0.012, (o.out ?? 0.012) + row * 0.012], w, wave: o.wave, waves: o.waves, puff: 0.014 });
    }
  };

  /** Hair combed from the hairline at the back up to where it is tied. */
  const comb = (n: number, u0: number, u1: number, to: [number, number], end = 1.33) => {
    for (let i = 0; i < n; i++) { const u = u0 + ((u1 - u0) * i) / (n - 1); lock(k, tone(i), { from: [u, end + (Math.abs(PI - Math.abs(u)) > 1.3 ? 0.07 : 0), lift * 0.7], to: [to[0], to[1], lift + 0.008], w: 0.06, puff: 0.01, flat: 0.34 }); }
  };

  switch (look.hair) {
    case 1: cap(); fringe(-0.55, 7, 1.478, 0.072, { sweep: 0.1 }); sides(1.37); back(8, 1.24, 0.07); // Side part
      return;
    case 2: shell(k, dark(c, 0.08), 0.009, hairline(1.565, 1.45, 1.31), [1, 1, 1], true); return; // Buzz cut
    case 3: // Spiky
      cap(1.56, 1.43, 1.3); fringe(0.1, 6, 1.492, 0.068, { sweep: -0.06, side: 0.05 }); sides(1.4, 0.04); back(8, 1.255, 0.066, { out: 0.035, vary: 0.035 });
      if (!covered) for (let ring = 0; ring < 3; ring++) for (let i = 0, n = [4, 7, 9][ring]; i < n; i++) {
        const u = (i / n) * PI * 2 + ring * 0.5, r = [0.045, 0.14, 0.225][ring], y = [1.705, 1.66, 1.57][ring], h = [0.19, 0.18, 0.15][ring], lean = [0.55, 1.0, 1.35][ring];
        const [x, z] = [Math.sin(u) * r, Math.cos(u) * r * 0.93];
        const tip: V3 = [x + Math.sin(u) * h * lean * 0.75, y + h / (0.7 + lean * 0.5), z + Math.cos(u) * h * lean * 0.7 - 0.02];
        strand(k, tone(i + ring), [[x * 0.8, y - 0.05, z * 0.8], [(x + tip[0]) / 2 + Math.sin(u) * 0.012, (y + tip[1]) / 2, (z + tip[2]) / 2], tip], (t) => [0.08, 0.085, 0.08][ring] * (1 - t) ** 0.75, [Math.cos(u), 0, -Math.sin(u)], B.head, 0.75);
      }
      return;
    case 4: cap(1.55, 1.36, 1.24); fringe(0, 9, 1.475, 0.06, { side: 0.02, blunt: true }); sides(1.29, 0.055); back(9, 1.215, 0.07, { vary: 0 }); return; // Bowl fringe
    case 5: cap(1.56, 1.34, 1.22); fringe(0.5, 7, 1.482, 0.07, { sweep: -0.08 }); sides(1.17, 0.062, 0.022); back(9, 1.13, 0.078, { out: 0.02, vary: 0.012, from: 1.3 }); return; // Bob
    case 6: cap(1.56, 1.36, 1.22); fringe(0.45, 7, 1.482, 0.07, { sweep: -0.08 }); sides(1.1, 0.055, 0.018); back(9, 0.88, 0.085, { out: 0.0, vary: 0.03, from: 1.45 }); return; // Long straight
    case 7: cap(1.56, 1.36, 1.22); fringe(-0.5, 7, 1.485, 0.07, { sweep: 0.08 }); sides(1.12, 0.058, 0.03); back(9, 0.9, 0.09, { out: 0.045, wave: 0.17, waves: 1.8, vary: 0.04, from: 1.35 }); return; // Long wavy
    case 8: // Ponytail
      cap(1.56, 1.42, 1.33); fringe(0.45, 7, 1.482, 0.068, { sweep: -0.06 }); sides(1.27, 0.036); comb(9, 1.4, PI * 2 - 1.4, [PI, covered ? 1.5 : 1.585]);
      k.hoop(0.043, 0.018, tie, { at: [0, 1.575, -0.285], rot: [0.75, 0, 0], bone: B.tail });
      strand(k, c, [[0, 1.585, -0.27], [0, 1.6, -0.36], [0.02, 1.45, -0.43], [0.0, 1.25, -0.39], [-0.03, 1.08, -0.42]], plump(0.105), [1, 0, 0], B.tail);
      for (const s of SIDES) strand(k, low, [[0, 1.58, -0.28], [s * 0.05, 1.57, -0.37], [s * 0.09, 1.42, -0.41], [s * 0.075, 1.27, -0.38], [s * 0.1, 1.16, -0.42]], plump(0.062), [1, 0, 0], B.tail);
      return;
    case 9: // Pigtails
      cap(1.56, 1.4, 1.3); fringe(0, 8, 1.48, 0.064); sides(1.31, 0.036);
      for (const s of SIDES) {
        comb(5, s * 3.05, s * 2.0, [s * 1.78, 1.5]);
        k.hoop(0.038, 0.017, tie, { at: [s * 0.283, 1.5, -0.06], rot: [0, PI / 2, s * 0.5], bone: B.head });
        strand(k, c, [[s * 0.265, 1.51, -0.06], [s * 0.36, 1.5, -0.06], [s * 0.405, 1.36, -0.05], [s * 0.36, 1.19, -0.03], [s * 0.405, 1.06, 0]], plump(0.08), [0, 0, 1], B.head, 0.85);
        strand(k, low, [[s * 0.27, 1.5, -0.09], [s * 0.35, 1.47, -0.11], [s * 0.37, 1.33, -0.11], [s * 0.33, 1.2, -0.08], [s * 0.36, 1.13, -0.08]], plump(0.055), [0, 0, 1], B.head, 0.85);
      }
      return;
    case 10: case 11: { // Top knot, space buns
      cap(1.56, 1.42, 1.32); fringe(look.hair === 10 ? 0.4 : 0, 7, 1.482, 0.066, { sweep: look.hair === 10 ? -0.06 : 0 }); sides(look.hair === 10 ? 1.36 : 1.24, 0.036);
      if (!covered) { if (look.hair === 10) comb(9, 1.4, PI * 2 - 1.4, [PI, 1.68]); else for (const s of SIDES) comb(5, s * 3.05, s * 1.7, [s * 1.6, 1.655]); }
      const buns: V3[] = look.hair === 10 ? [covered ? [0, 1.33, -0.29] : [0, 1.785, -0.05]] : covered ? [[0.16, 1.28, -0.24], [-0.16, 1.28, -0.24]] : [[0.19, 1.69, -0.03], [-0.19, 1.69, -0.03]];
      const r = look.hair === 10 ? 0.105 : 0.088;
      for (const [x, y, z] of buns) {
        k.ball(r * 0.9, low, { at: [x, y, z], bone: B.head, gloss: 0.5, tint: () => 0 }, 16);
        // Twisted round, like real buns.
        for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; strand(k, tone(i), Array.from({ length: 6 }, (_, j) => { const q = j / 5, e = -0.9 + q * 2.35, b = a + q * 1.9; return [x + Math.sin(b) * Math.cos(e) * r * 0.86, y + Math.sin(e) * r * 0.86, z + Math.cos(b) * Math.cos(e) * r * 0.86] as V3; }), (t) => r * 0.52 * Math.sin(Math.min(1, t * 0.85 + 0.15) * PI) ** 0.6, [Math.cos(a), 0, -Math.sin(a)], B.head, 0.6); }
        if (!covered) k.hoop(r * 0.66, 0.017, tie, { at: [x * 0.93, y - r * 0.8, z], rot: [PI / 2, x * -1.6, 0], bone: B.head });
      }
      return;
    }
    case 12: { // Curly: ringlets, longer towards the back
      cap(1.55, 1.38, 1.26);
      const ringlet = (i: number, u: number, y0: number, y1: number, out: number, w: number) => {
        const n = k.coarse ? 12 : 26, turns = 1.2 + (y0 - y1) * 5, dir = i % 2 ? 1 : -1, path: V3[] = [], wide: [number, number][] = [], side: V3[] = [];
        for (let j = 0; j <= n; j++) {
          const t = j / n, a = t * turns * PI * 2 + i, r = w * 0.5 * Math.min(1, t * 3);
          path.push(at(u + (Math.cos(a) * r * dir) / 0.28, y0 + (y1 - y0) * (0.25 * t + 0.75 * t * t), out * Math.min(1, 0.35 + t * 2) + (Math.sin(a) + 1) * r * 0.8));
          const q = w * (t < 0.15 ? 0.6 + t * 2.7 : t > 0.8 ? Math.max(0.05, 1 - ((t - 0.8) / 0.2) ** 2) : 1);
          wide.push([q, q * 0.8]); side.push([Math.cos(u), 0, -Math.sin(u)]);
        }
        k.sweep(path, wide, side, tone(i), { bone: B.head, gloss: 0.5, tint: sheen }, k.coarse ? 6 : 9);
      };
      const y = covered ? 1.54 : 1.68;
      for (let i = 0; i < 8; i++) { const u = -0.98 + i * 0.28; ringlet(i, u, y, 1.475 - Math.abs(u) * 0.05, lift * 0.6, 0.04); }
      for (let i = 0; i < 15; i++) { const u = 1.12 + (i * (PI * 2 - 2.24)) / 14; ringlet(i, u, y - 0.05, 1.27 + 0.025 * (i % 2), lift * 0.7, 0.046); if (i % 2) ringlet(i + 3, u + 0.15, y, 1.42, lift + 0.03, 0.046); }
      return;
    }
    case 13: { // Afro: one cloud with a scalloped edge
      if (covered) { cap(1.55, 1.38, 1.24); fringe(0, 7, 1.5, 0.05); back(9, 1.2, 0.08, { out: 0.05 }); return; }
      const g = new THREE.SphereGeometry(1, k.coarse ? 26 : 52, k.coarse ? 18 : 36), p = g.attributes.position, v = new THREE.Vector3();
      const knobs = Array.from({ length: 90 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 90, r = Math.sqrt(1 - y * y), a = i * 2.39996; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); });
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize();
        let near = -1;
        for (const q of knobs) near = Math.max(near, q.dot(v));
        const bump = 1 + Math.sqrt(Math.max(0, near - 0.972) / 0.028) * 0.075;
        // Pushed back from the face.
        const face = v.z > 0.25 ? Math.max(0, v.z - 0.25) * Math.max(0, 0.55 - v.y) * 0.95 : 0;
        p.setXYZ(i, v.x * 0.385 * bump, v.y * 0.365 * bump, v.z * 0.35 * bump * (1 - Math.min(0.75, face * 1.3)));
      }
      g.computeVertexNormals();
      k.add(g, c, { at: [0, 1.53, -0.075], bone: B.head, gloss: 0.05, tint: (x, y, z) => {
        const q = new THREE.Vector3(x / 0.385, (y - 1.53) / 0.365, (z + 0.075) / 0.35).normalize();
        let near = -1;
        for (const o of knobs) near = Math.max(near, o.dot(q));
        return (y - 1.5) * 0.35 - Math.max(0, 0.984 - near) * 14;
      } });
      return;
    }
    case 14: // Mohawk
      shell(k, dark(c, 0.3), 0.005, hairline(1.6, 1.46, 1.34), [1, 1, 1], true);
      if (!covered) for (let i = 0; i < 12; i++) {
        const a = 0.62 - i * 0.23, h = 0.235 - Math.abs(i - 4) * 0.014, y = J.headY + Math.cos(a) * (HEAD[1] - 0.01), z = Math.sin(a) * (HEAD[2] - 0.01);
        strand(k, i % 2 ? light(c, 0.14) : c, [[0, y, z], [0, y + Math.cos(a) * h * 0.6, z + Math.sin(a) * h * 0.6 - 0.01], [0, y + Math.cos(a - 0.3) * h, z + Math.sin(a - 0.3) * h - 0.035]], (t) => 0.07 * (1 - t) ** 0.6, [0, 0.25, 1], B.head, 0.55);
      }
      return;
    default: { // Side braid
      cap(1.56, 1.4, 1.28); fringe(-0.5, 7, 1.485, 0.068, { sweep: 0.08 }); sides(1.27, 0.036); back(8, 1.2, 0.07);
      const p = (t: number): V3 => [0.19 + Math.sin(t * PI) * 0.055, 1.24 - t * 0.46, -0.1 + Math.min(1, t * 1.7) * 0.27];
      for (let i = 0; i < 8; i++) for (const s of SIDES) {
        const t = i / 8.6, [x, y, z] = p(t), w = 0.05 * (1 - t * 0.35);
        strand(k, tone(i + (s > 0 ? 1 : 0)), [[x + s * w * 0.95, y + 0.045, z], [x + s * w * 0.75, y + 0.005, z + 0.012], [x - s * w * 0.25, y - 0.045, z + 0.004]], (q) => w * 0.72 * Math.sin((0.2 + q * 0.75) * PI) ** 0.7, [0, 0, 1], B.head, 0.85);
      }
      const [x, y, z] = p(0.96);
      k.hoop(0.028, 0.013, tie, { at: [x, y, z], rot: [PI / 2, 0, 0], bone: B.head });
      strand(k, c, [[x, y, z], [x, y - 0.05, z + 0.008], [x - 0.012, y - 0.1, z]], plump(0.04), [1, 0, 0]);
    }
  }
}
