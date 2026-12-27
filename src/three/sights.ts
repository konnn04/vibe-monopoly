import * as THREE from 'three';
import { Kit } from './kit';

/** Models that stand around the board, one set for each place. All rest on y = 0. */
export type Vec = [number, number, number];

export function palm(k: Kit, at: Vec, s: number, lean = 0.2): void {
  k.group(at, at[0] * 3 + at[2], s, () => {
    for (let i = 0; i < 4; i++) k.cyl(0.09 - i * 0.012, 0.11 - i * 0.012, 0.62, i % 2 ? '#a77a4c' : '#96683d', { at: [lean * i * i * 0.13, 0.3 + i * 0.56, 0], rot: [0, 0, -lean * i * 0.26] }, 6);
    const x = lean * 1.6, y = 2.35;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2, c = Math.cos(a), z = Math.sin(a);
      k.box(0.72, 0.05, 0.24, '#3f9d55', { at: [x + c * 0.36, y + 0.06, z * 0.36], rot: [0, -a, -0.05] });
      k.box(0.6, 0.05, 0.19, '#56b45e', { at: [x + c * 0.9, y - 0.14, z * 0.9], rot: [0, -a, -0.7] });
    }
    for (let i = 0; i < 3; i++) k.ball(0.09, '#8a5a34', { at: [x + Math.cos(i * 2.1) * 0.12, y - 0.08, Math.sin(i * 2.1) * 0.12] }, 0);
  });
}

export function island(k: Kit, at: Vec, r: number, sand: string, green: string): void {
  k.group(at, at[0], 1, () => {
    k.cyl(r * 0.86, r * 1.08, 0.24, sand, { at: [0, 0.05, 0], scale: [1.25, 1, 1] }, 18);
    k.ball(r * 0.66, green, { at: [-r * 0.2, 0.12, -r * 0.12], scale: [1.2, 0.34, 0.9] }, 2);
  });
}

export function umbrella(k: Kit, at: Vec, color: string): void {
  k.group(at, at[0] * 2, 1, () => {
    k.cyl(0.025, 0.025, 0.8, '#f4ead4', { at: [0, 0.4, 0] }, 5);
    k.cone(0.5, 0.26, color, { at: [0, 0.86, 0] }, 8);
    k.box(0.24, 0.07, 0.7, '#fff6e2', { at: [0.42, 0.12, 0.1], rot: [-0.12, 0, 0] });
  });
}

/** Beach hut on short legs with a thatched roof. */
export function hut(k: Kit, at: Vec, turn: number, s: number, roof = '#c79a55', wall = '#a56f42'): void {
  k.group(at, turn, s, () => {
    for (const x of [-0.45, 0.45]) for (const z of [-0.32, 0.32]) k.cyl(0.04, 0.04, 0.3, '#7a4f2f', { at: [x, 0.15, z] }, 5);
    k.box(1.15, 0.08, 0.95, '#8a5d38', { at: [0, 0.3, 0] });
    k.box(0.95, 0.5, 0.7, wall, { at: [0, 0.58, 0] });
    k.box(0.22, 0.4, 0.03, '#5a3a24', { at: [0, 0.52, 0.36] });
    k.cone(0.98, 0.66, roof, { at: [0, 1.12, 0], rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.84] }, 4);
  });
}

/** Painted wooden fishing boat. Bow along +x. */
export function fishingBoat(k: Kit, hull: string, stripe: string): void {
  k.box(1.5, 0.3, 0.56, hull, { at: [0, 0.17, 0] });
  k.box(1.52, 0.07, 0.6, stripe, { at: [0, 0.32, 0] });
  k.cone(0.29, 0.6, hull, { at: [1.02, 0.24, 0], rot: [0, 0, -Math.PI / 2 + 0.2] }, 4);
  k.box(0.5, 0.36, 0.42, '#fff3dc', { at: [-0.38, 0.52, 0] });
  k.box(0.6, 0.06, 0.52, stripe, { at: [-0.38, 0.73, 0] });
  k.cyl(0.02, 0.025, 0.9, '#6a4a30', { at: [0.25, 0.78, 0] }, 5);
  k.box(0.26, 0.17, 0.02, '#da251d', { at: [0.39, 1.12, 0] });
}

/** Long river boat with a blue roof, as at Phong Nha. Bow along +x. */
export function riverBoat(k: Kit, roof: string): void {
  k.box(2.1, 0.22, 0.5, '#8a5230', { at: [0, 0.13, 0] });
  k.cone(0.24, 0.6, '#c0392f', { at: [1.32, 0.22, 0], rot: [0, 0, -Math.PI / 2 + 0.35] }, 4);
  for (const x of [-0.7, 0, 0.7]) for (const z of [-0.2, 0.2]) k.cyl(0.02, 0.02, 0.5, '#f4ead4', { at: [x, 0.45, z] }, 4);
  k.add(new THREE.CylinderGeometry(0.34, 0.34, 1.7, 10, 1, false, 0, Math.PI), roof, { at: [0, 0.64, 0], rot: [0, 0, Math.PI / 2], scale: [0.55, 1, 1] });
  for (const x of [-0.45, 0, 0.45]) k.ball(0.1, x ? '#ffcf4a' : '#e8483c', { at: [x, 0.4, 0] }, 1);
}

/** Bamboo raft with a boatman in a conical hat. */
export function raft(k: Kit): void {
  for (let i = 0; i < 6; i++) k.cyl(0.07, 0.07, 1.9, i % 2 ? '#d8b56a' : '#c7a055', { at: [0, 0.1, -0.35 + i * 0.14], rot: [0, 0, Math.PI / 2] }, 6);
  k.add(new THREE.CylinderGeometry(0.36, 0.36, 0.9, 10, 1, false, 0, Math.PI), '#3f78b5', { at: [0.1, 0.62, 0], rot: [0, 0, Math.PI / 2], scale: [0.5, 1, 1] });
  for (const x of [-0.3, 0.5]) for (const z of [-0.3, 0.3]) k.cyl(0.02, 0.02, 0.5, '#8a5a34', { at: [x, 0.38, z] }, 4);
  farmer(k, [-0.72, 0.14, 0], 0.8, '#7a4a86');
  k.cyl(0.018, 0.018, 1.7, '#8a5a34', { at: [-0.86, 0.5, 0.2], rot: [0.35, 0, 0.3] }, 4);
}

export function farmer(k: Kit, at: Vec, s: number, shirt: string, stoop = false): void {
  k.group(at, at[0] * 5, s, () => {
    k.cyl(0.1, 0.11, 0.3, '#3a4250', { at: [0, 0.15, 0] }, 7);
    k.cyl(0.11, 0.15, 0.36, shirt, { at: [0, 0.44, stoop ? 0.08 : 0], rot: [stoop ? 0.8 : 0, 0, 0] }, 8);
    const [y, z] = stoop ? [0.62, 0.3] : [0.73, 0];
    k.ball(0.12, '#f0c39a', { at: [0, y, z] }, 1);
    k.cone(0.27, 0.17, '#f1dda6', { at: [0, y + 0.12, z], rot: [stoop ? 0.5 : 0, 0, 0] }, 12);
  });
}

/** Limestone wall of the jungle, with a cave the river flows out of when `cave`. */
export function jungleRock(k: Kit, at: Vec, s: number, seed: number, rock: string, greens: readonly string[], cave = false): void {
  k.group(at, cave ? 0 : seed, s, () => {
    const r = (n: number) => { const v = Math.sin((seed + n) * 91.7) * 4375.3; return v - Math.floor(v); };
    [[0, -0.2, 1.15, 2.7], [1.15, 0, 0.85, 1.9], [-1.1, 0.05, 0.9, 2.1], [0.5, -0.9, 0.9, 3.1], [-0.65, -0.8, 0.8, 2.5]].forEach(([x, z, w, h], i) => {
      k.cyl(w * 0.6, w, h, rock, { at: [x, h / 2, z], rot: [0, r(i) * 3, (r(i + 9) - 0.5) * 0.08] }, 7);
      k.ball(w * 0.72, greens[i % greens.length], { at: [x, h, z], scale: [1, 0.55, 1] });
      for (let j = 0; j < 3; j++) {
        const a = r(i * 7 + j) * 3.1, y = h * (0.25 + r(i * 5 + j) * 0.5);
        k.ball(0.26 + r(j + i) * 0.16, greens[(i + j) % greens.length], { at: [x + Math.cos(a) * w * 0.82, y, z + Math.sin(a) * w * 0.82], scale: [1, 0.7, 1] });
      }
    });
    if (!cave) return;
    k.ball(0.95, '#1c2a30', { at: [0, 0.15, 0.56], scale: [1, 1.05, 0.55] }, 2);
    for (let i = 0; i < 7; i++) k.cone(0.07 + r(i) * 0.05, 0.3 + r(i + 3) * 0.3, rock, { at: [-0.66 + i * 0.22, 1 - Math.abs(i - 3) * 0.1, 1.02], rot: [Math.PI, 0, 0] }, 5);
  });
}

export function bush(k: Kit, at: Vec, s: number, green: string): void {
  k.group(at, at[0] * 7, s, () => {
    k.ball(0.42, green, { at: [0, 0.26, 0], scale: [1, 0.8, 1] });
    k.ball(0.3, green, { at: [0.36, 0.18, 0.1], scale: [1, 0.8, 1] });
    k.ball(0.26, green, { at: [-0.32, 0.17, 0.14], scale: [1, 0.8, 1] });
  });
}

export function bamboo(k: Kit, at: Vec, s: number): void {
  k.group(at, at[2] * 3, s, () => {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, d = 0.08 + (i % 3) * 0.12, lean = 0.1 + (i % 4) * 0.06, h = 1.7 + (i % 3) * 0.4;
      const x = Math.cos(a), z = Math.sin(a);
      k.cyl(0.025, 0.04, h, i % 2 ? '#7fae4a' : '#96bd57', { at: [x * (d + lean * h * 0.45), h / 2, z * (d + lean * h * 0.45)], rot: [z * lean, 0, -x * lean] }, 5);
      for (const u of [0.72, 1]) k.ball(0.27, i % 2 ? '#6aa84a' : '#83bb52', { at: [x * (d + lean * h * u), h * u, z * (d + lean * h * u)], scale: [1.1, 0.55, 1.1] }, 0);
    }
  });
}

export function buffalo(k: Kit, at: Vec, turn: number, s: number, rider = false): void {
  k.group(at, turn, s, () => {
    const c = '#4f4a50';
    k.ball(0.36, c, { at: [0, 0.6, 0], scale: [1.5, 0.92, 0.9] }, 2);
    k.ball(0.2, c, { at: [0.64, 0.72, 0], scale: [1.35, 0.9, 0.85] }, 1);
    k.ball(0.1, '#8b7f80', { at: [0.86, 0.66, 0] }, 1);
    for (const z of [-1, 1]) {
      k.add(new THREE.TorusGeometry(0.2, 0.035, 5, 8, 2.1), '#d8cdb4', { at: [0.55, 0.9, z * 0.17], rot: [Math.PI / 2, z > 0 ? 0 : Math.PI, 1.2] });
      for (const x of [-0.32, 0.3]) k.cyl(0.075, 0.065, 0.42, c, { at: [x, 0.21, z * 0.17] }, 6);
    }
    k.cyl(0.02, 0.03, 0.4, c, { at: [-0.56, 0.52, 0], rot: [0, 0, -0.3] }, 4);
    if (rider) farmer(k, [-0.05, 0.78, 0], 0.66, '#e8a13a');
  });
}

export function haystack(k: Kit, at: Vec, s: number): void {
  k.group(at, 0, s, () => {
    k.cyl(0.5, 0.56, 0.5, '#dcb24f', { at: [0, 0.25, 0] }, 12);
    k.cone(0.58, 0.72, '#e8c465', { at: [0, 0.84, 0] }, 12);
    k.cyl(0.03, 0.03, 0.35, '#8a5a34', { at: [0, 1.3, 0] }, 5);
  });
}

/** Northern village house: long tiled roof and a yard wall. */
export function farmhouse(k: Kit, at: Vec, turn: number, s: number, roof: string, wall = '#f3d9a0'): void {
  k.group(at, turn, s, () => {
    k.box(2.5, 0.08, 1.7, '#d9b48a', { at: [0, 0.04, 0.35] });
    k.box(1.9, 0.62, 0.75, wall, { at: [0, 0.39, -0.1] });
    k.add(new THREE.CylinderGeometry(0.66, 0.66, 2.2, 3, 1), roof, { at: [0, 0.94, -0.1], rot: [-Math.PI / 2, 0, Math.PI / 2], scale: [1, 1, 0.85] });
    for (const x of [-0.6, 0, 0.6]) k.box(0.28, 0.42, 0.03, '#7a4a2b', { at: [x, 0.3, 0.29] });
    for (const x of [-0.92, -0.3, 0.3, 0.92]) k.cyl(0.035, 0.035, 0.62, '#8a5a34', { at: [x, 0.39, 0.5] }, 5);
    k.box(0.7, 0.42, 0.6, '#c9a36a', { at: [1.15, 0.25, 0.65] });
    k.box(0.84, 0.07, 0.76, '#b98d4e', { at: [1.15, 0.5, 0.65], rot: [0.14, 0, 0] });
  });
}

/** Hill cut into rice terraces: every step is a thin disc, darker at the edge. */
export function terraces(k: Kit, at: Vec, s: number, steps: number, colors: readonly string[], edge: string): void {
  k.group(at, 0, s, () => {
    for (let i = 0; i < steps; i++) {
      const u = i / steps, r = 2.7 * (1 - u) ** 0.8 + 0.25, h = 0.27;
      const x = -u * 0.5, z = -u * 0.9;
      k.cyl(r, r * 1.02, h, edge, { at: [x, h * (i + 0.5), z], scale: [1.3, 1, 1] }, 22);
      k.cyl(r * 0.955, r * 0.955, 0.03, colors[i % colors.length], { at: [x, h * (i + 1) + 0.005, z], scale: [1.3, 1, 1] }, 22);
    }
  });
}

/** Rounded green hill. */
export function mound(k: Kit, at: Vec, r: number, h: number, color: string): void {
  k.ball(r, color, { at, scale: [1.25, h / r, 1] }, 3);
}

export function peak(k: Kit, at: Vec, r: number, h: number, color: string, top: string): void {
  k.group(at, at[0], 1, () => {
    k.cone(r, h, color, { at: [0, h / 2, 0] }, 7);
    k.cone(r * 0.62, h * 0.78, color, { at: [r * 0.75, h * 0.39, r * 0.1] }, 6);
    k.cone(r * 0.31, h * 0.3, top, { at: [0, h * 0.853, 0] }, 7);
  });
}

/** House on stilts of the northern hills. */
export function stiltHouse(k: Kit, at: Vec, turn: number, s: number): void {
  k.group(at, turn, s, () => {
    for (const x of [-0.6, 0, 0.6]) for (const z of [-0.32, 0.32]) k.cyl(0.045, 0.045, 0.55, '#6a4630', { at: [x, 0.27, z] }, 5);
    k.box(1.5, 0.08, 1, '#8a5d38', { at: [0, 0.56, 0.04] });
    k.box(1.3, 0.45, 0.7, '#b07a48', { at: [0, 0.82, 0] });
    for (const x of [-0.35, 0.35]) k.box(0.22, 0.22, 0.03, '#5a3a24', { at: [x, 0.84, 0.36] });
    k.add(new THREE.CylinderGeometry(0.74, 0.74, 1.75, 3, 1), '#7d6a4c', { at: [0, 1.32, 0], rot: [-Math.PI / 2, 0, Math.PI / 2], scale: [1, 1, 0.95] });
    k.box(0.26, 0.06, 0.8, '#8a5d38', { at: [0.5, 0.28, 0.72], rot: [0.75, 0, 0] });
  });
}

/** Communal house of the Central Highlands, with its towering roof. */
export function rongHouse(k: Kit, at: Vec, turn: number, s: number): void {
  k.group(at, turn, s, () => {
    for (const x of [-0.8, -0.27, 0.27, 0.8]) for (const z of [-0.4, 0.4]) k.cyl(0.055, 0.055, 0.6, '#6a4630', { at: [x, 0.3, z] }, 5);
    k.box(2.05, 0.09, 1.25, '#8a5d38', { at: [0, 0.62, 0.05] });
    k.box(1.7, 0.46, 0.85, '#b98048', { at: [0, 0.9, 0] });
    k.box(0.32, 0.4, 0.03, '#4f3220', { at: [0, 0.86, 0.44] });
    // The roof is a tall blade: wide at the eaves, narrow along the ridge.
    const roof = new THREE.BoxGeometry(2.1, 2.6, 1.25);
    const p = roof.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setZ(i, p.getZ(i) * 0.07); p.setX(i, p.getX(i) * 0.86); }
    k.add(roof, '#a97a3c', { at: [0, 2.4, 0] });
    k.box(1.86, 0.1, 0.12, '#6a4630', { at: [0, 3.72, 0] });
    for (const x of [-0.85, -0.42, 0, 0.42, 0.85]) k.cone(0.05, 0.26, '#d8322f', { at: [x, 3.88, 0] }, 4);
    k.box(0.3, 0.06, 1.05, '#8a5d38', { at: [0, 0.32, 0.92], rot: [0.62, 0, 0] });
  });
}

export function elephant(k: Kit, at: Vec, turn: number, s: number, cloth?: string): void {
  k.group(at, turn, s, () => {
    const c = '#8d8a92', d = '#7b7881';
    k.ball(0.62, c, { at: [0, 1, 0], scale: [1.28, 0.98, 0.92] }, 2);
    k.ball(0.4, c, { at: [0.85, 1.25, 0], scale: [0.95, 1, 0.95] }, 2);
    for (const z of [-1, 1]) {
      k.cyl(0.36, 0.36, 0.05, d, { at: [0.72, 1.24, z * 0.42], rot: [Math.PI / 2 - z * 0.25, 0, z * 0.35], scale: [0.85, 1, 1.05] }, 12);
      k.cone(0.045, 0.42, '#fff6e2', { at: [1.22, 0.92, z * 0.16], rot: [0, 0, -2.1] }, 6);
      k.ball(0.04, '#2b2f38', { at: [1.16, 1.36, z * 0.24] }, 0);
      for (const x of [-0.42, 0.42]) k.cyl(0.17, 0.18, 0.72, d, { at: [x, 0.36, z * 0.3] }, 9);
    }
    [[1.24, 1.02, 0.15], [1.32, 0.76, 0.125], [1.35, 0.5, 0.105], [1.44, 0.3, 0.09]].forEach(([x, y, r]) => k.ball(r, c, { at: [x, y, 0], scale: [1, 1.35, 1] }, 1));
    k.cyl(0.025, 0.035, 0.55, d, { at: [-0.82, 0.92, 0], rot: [0, 0, -0.25] }, 5);
    if (!cloth) return;
    k.cyl(0.58, 0.63, 0.5, cloth, { at: [-0.05, 1.3, 0], scale: [0.85, 1, 0.92] }, 14);
    k.box(0.62, 0.28, 0.55, '#8a5a34', { at: [-0.05, 1.68, 0] });
  });
}

/** Clump of yellow wild sunflowers. */
export function sunflowers(k: Kit, at: Vec, s: number): void {
  k.group(at, at[0] * 4, s, () => {
    k.ball(0.45, '#5f9a48', { at: [0, 0.24, 0], scale: [1.2, 0.75, 1] });
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r = 0.12 + (i % 3) * 0.16;
      k.cyl(0.11, 0.11, 0.03, '#ffc928', { at: [Math.cos(a) * r * 1.2, 0.56 - r * 0.35, Math.sin(a) * r], rot: [0.5, 0, 0] }, 7);
      k.ball(0.045, '#b8701f', { at: [Math.cos(a) * r * 1.2, 0.585 - r * 0.35, Math.sin(a) * r + 0.015] }, 0);
    }
  });
}

export function turbine(k: Kit, at: Vec, h: number): void {
  k.group(at, 0, 1, () => {
    k.cyl(0.07, 0.15, h, '#f4f6f8', { at: [0, h / 2, 0] }, 8);
    k.box(0.22, 0.22, 0.5, '#e4e8ec', { at: [0, h, 0.02] });
  });
}

/** Its three blades, turning about z. */
export function blades(k: Kit, r: number): void {
  k.ball(0.13, '#e4e8ec', {}, 1);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    k.box(0.13, r, 0.04, '#ffffff', { at: [-Math.sin(a) * r * 0.5, Math.cos(a) * r * 0.5, 0], rot: [0, 0, a] });
  }
}

/** Narrow town house, or a block of flats when tall. Returns nothing; windows go to `glass`. */
export function townHouse(k: Kit, glass: Kit, at: Vec, w: number, d: number, h: number, wall: string, roof: string): void {
  const [x, , z] = at;
  k.box(w, h, d, wall, { at: [x, h / 2, z] });
  k.box(w + 0.12, 0.1, d + 0.12, roof, { at: [x, h + 0.02, z] });
  if (h > 3) k.box(w * 0.4, 0.3, d * 0.4, roof, { at: [x, h + 0.2, z] });
  const rows = Math.max(1, Math.floor((h - 0.25) / 0.58));
  const nx = Math.max(1, Math.round(w / 0.55)), nz = Math.max(1, Math.round(d / 0.55));
  // Only the two sides that face the viewer.
  for (let r = 0; r < rows; r++) {
    const y = 0.42 + r * 0.58;
    for (let i = 0; i < nx; i++) if ((i * 7 + r * 3 + Math.round(x * 5)) % 5) glass.box(0.26, 0.3, 0.02, '#ffffff', { at: [x - w / 2 + (w / nx) * (i + 0.5), y, z + d / 2 + 0.01] });
    for (let i = 0; i < nz; i++) if ((i * 5 + r * 3 + Math.round(z * 5)) % 4) glass.box(0.02, 0.3, 0.26, '#ffffff', { at: [x + w / 2 + 0.01, y, z - d / 2 + (d / nz) * (i + 0.5)] });
  }
}

/** Glass tower that narrows in steps, with a helipad on its side when `pad`. */
export function skyscraper(k: Kit, glass: Kit, at: Vec, h: number, color: string, pad: boolean): void {
  const [x, , z] = at;
  const steps = pad ? 3 : 5;
  let y = 0;
  for (let i = 0; i < steps; i++) {
    const w = (pad ? 2 : 2.3) * (1 - i * (pad ? 0.13 : 0.16)), part = (h / steps) * (1 + (steps / 2 - i) * 0.12);
    k.cyl(w * 0.62, w * 0.66, part, color, { at: [x, y + part / 2, z], rot: [0, pad ? 0 : Math.PI / 4, 0] }, pad ? 14 : 4);
    if (!pad) for (let r = 0; r < Math.floor(part / 0.42); r++) {
      glass.box(w * 0.74, 0.1, 0.02, '#ffffff', { at: [x, y + 0.24 + r * 0.42, z + w * 0.46] });
      glass.box(0.02, 0.1, w * 0.74, '#ffffff', { at: [x + w * 0.46, y + 0.24 + r * 0.42, z] });
    }
    else for (let r = 0; r < Math.floor(part / 0.5); r++) glass.cyl(w * 0.655, w * 0.655, 0.1, '#ffffff', { at: [x, y + 0.25 + r * 0.5, z] }, 14);
    y += part;
  }
  k.cone(0.12, h * 0.17, '#e4e8ec', { at: [x, y + h * 0.085, z] }, 6);
  if (pad) {
    k.cyl(0.85, 0.62, 0.14, '#e4e8ec', { at: [x + 1.15, h * 0.7, z + 0.5] }, 16);
    k.cyl(0.55, 0.55, 0.03, '#58a06a', { at: [x + 1.15, h * 0.7 + 0.09, z + 0.5] }, 16);
  }
}

/** Car, or a bus when `long`. Nose along +z. */
export function car(k: Kit, color: string, long: boolean): void {
  const l = long ? 1.9 : 1.05;
  k.box(0.56, 0.26, l, color, { at: [0, 0.26, 0] });
  k.box(0.5, long ? 0.42 : 0.24, l * (long ? 0.94 : 0.52), long ? color : '#d9f0f8', { at: [0, long ? 0.56 : 0.48, long ? 0 : -0.06] });
  if (long) k.box(0.52, 0.2, l * 0.96, '#d9f0f8', { at: [0, 0.6, 0] });
  else k.box(0.44, 0.04, l * 0.44, color, { at: [0, 0.61, -0.06] });
  for (const x of [-0.27, 0.27]) for (const z of [-l * 0.3, l * 0.3]) k.cyl(0.13, 0.13, 0.08, '#2b2f38', { at: [x, 0.13, z], rot: [0, 0, Math.PI / 2] }, 9);
  for (const x of [-0.17, 0.17]) {
    k.box(0.1, 0.07, 0.02, '#fff3b8', { at: [x, 0.28, l / 2 + 0.01] });
    k.box(0.1, 0.07, 0.02, '#e0392f', { at: [x, 0.28, -l / 2 - 0.01] });
  }
}
