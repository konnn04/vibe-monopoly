import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Vec = [number, number, number];
interface Place {
  at?: Vec;
  rot?: Vec;
  scale?: number | Vec;
}

/** Collects simple shapes into one vertex-coloured mesh, so a whole village costs one draw call. */
export class Kit {
  private parts: THREE.BufferGeometry[] = [];
  private readonly stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  /** Extra turn for every outermost group. */
  facing = 0;

  add(geometry: THREE.BufferGeometry, color: string, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1 }: Place = {}): this {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geometry.dispose();
    g.deleteAttribute('uv');
    const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale);
    g.applyMatrix4(
      new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), s)
    );
    g.applyMatrix4(this.stack[this.stack.length - 1]);
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }

  box(w: number, h: number, d: number, color: string, place?: Place): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, place);
  }
  cyl(top: number, bottom: number, h: number, color: string, place?: Place, sides = 10): this {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, sides), color, place);
  }
  cone(r: number, h: number, color: string, place?: Place, sides = 8): this {
    return this.add(new THREE.ConeGeometry(r, h, sides), color, place);
  }
  ball(r: number, color: string, place?: Place, detail = 1): this {
    return this.add(new THREE.IcosahedronGeometry(r, detail), color, place);
  }

  /** Everything drawn inside `fn` is placed relative to this spot. */
  group(at: Vec, turn: number, scale: number, fn: (k: this) => void): this {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.stack.length === 1 ? turn + this.facing : turn, 0)),
      new THREE.Vector3(scale, scale, scale)
    );
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
    fn(this);
    this.stack.pop();
    return this;
  }

  geometry(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts)!;
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    merged.computeVertexNormals();
    return merged;
  }
}

export const paint = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

export function mesh(kit: Kit, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(kit.geometry(), paint);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  return m;
}

/** Rounded slab lying flat, top at y = 0. */
export function slab(w: number, d: number, r: number, h: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const x = w / 2, y = d / 2;
  s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y)
    .lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 6 });
  g.rotateX(Math.PI / 2);
  return g;
}

// ---- small models ---------------------------------------------------------------------------

export function pine(k: Kit, at: Vec, s: number, green: string): void {
  k.group(at, at[0] * 3, s, () => {
    k.cyl(0.09, 0.12, 0.4, '#8a5a34', { at: [0, 0.2, 0] }, 6);
    k.cone(0.55, 0.8, green, { at: [0, 0.75, 0] }, 7);
    k.cone(0.4, 0.7, green, { at: [0, 1.2, 0] }, 7);
  });
}

export function tree(k: Kit, at: Vec, s: number, green: string): void {
  k.group(at, at[2] * 5, s, () => {
    k.cyl(0.08, 0.11, 0.55, '#8a5a34', { at: [0, 0.27, 0] }, 6);
    k.ball(0.5, green, { at: [0, 0.95, 0], scale: [1, 0.9, 1] });
    k.ball(0.32, green, { at: [0.32, 0.72, 0.1] });
  });
}

/** House with a curved-looking tiled roof. */
export function cottage(k: Kit, at: Vec, turn: number, s: number, roof: string, wall = '#fff3dc'): void {
  k.group(at, turn, s, () => {
    k.box(1.1, 0.62, 0.8, wall, { at: [0, 0.31, 0] });
    k.add(new THREE.CylinderGeometry(0.62, 0.62, 1.35, 3, 1), roof, { at: [0, 0.86, 0], rot: [Math.PI / 2, 0, Math.PI / 2], scale: [0.62, 1, 1] });
    k.box(0.22, 0.36, 0.04, '#7b4a2b', { at: [0, 0.18, 0.41] });
    k.box(0.18, 0.18, 0.04, '#8fd0e6', { at: [0.34, 0.36, 0.41] });
    k.box(0.18, 0.18, 0.04, '#8fd0e6', { at: [-0.34, 0.36, 0.41] });
  });
}

export function pagoda(k: Kit, at: Vec, turn: number, s: number, roof: string): void {
  k.group(at, turn, s, () => {
    k.box(1.9, 0.18, 1.9, '#d9cdb4', { at: [0, 0.09, 0] });
    [0, 1, 2].forEach((i) => {
      const w = 1.25 - i * 0.28;
      const y = 0.18 + i * 0.72;
      k.box(w, 0.5, w, '#fbe7c6', { at: [0, y + 0.25, 0] });
      k.cyl(w * 0.42, w * 0.98, 0.26, roof, { at: [0, y + 0.6, 0], rot: [0, Math.PI / 4, 0] }, 4);
    });
    k.cone(0.12, 0.5, '#f2b632', { at: [0, 2.6, 0] }, 6);
  });
}

/** Limestone karst, as in Ha Long Bay. */
export function karst(k: Kit, at: Vec, s: number, seed: number, rock: string, green: string): void {
  k.group(at, seed, s, () => {
    [[0, 0, 1, 2.9], [0.95, 0.25, 0.72, 2], [-0.8, 0.45, 0.6, 1.5]].forEach(([x, z, r, h], i) => {
      k.cyl(r * 0.55, r, h, rock, { at: [x, h / 2 - 0.2, z], rot: [0, seed + i, 0.05 * (i - 1)] }, 7);
      k.ball(r * 0.66, green, { at: [x, h - 0.15, z], scale: [1, 0.55, 1] });
    });
  });
}

/** Junk boat with ribbed sails. */
export function junk(k: Kit, sail: string): void {
  k.box(1.7, 0.28, 0.55, '#8a5230', { at: [0, 0.16, 0] });
  k.box(0.5, 0.26, 0.5, '#a5663c', { at: [-0.65, 0.4, 0] });
  k.cone(0.28, 0.5, '#8a5230', { at: [1.02, 0.18, 0], rot: [0, 0, -Math.PI / 2] }, 4);
  [[0.25, 1.35, 0.75], [-0.4, 1, 0.55]].forEach(([x, h, w]) => {
    k.cyl(0.03, 0.03, h + 0.3, '#5d3a22', { at: [x, 0.3 + h / 2, 0] }, 5);
    k.add(new THREE.CylinderGeometry(w * 0.55, w * 0.75, h, 3, 3), sail, { at: [x + 0.08, 0.45 + h / 2, 0], scale: [1, 1, 0.12] });
  });
}

/** Buildings a player puts on a tile. Level 1-4 are houses, 5 is a hotel. */
export function building(color: string, hotel: boolean): THREE.BufferGeometry {
  const k = new Kit();
  if (!hotel) {
    k.box(0.44, 0.36, 0.44, '#fff6e2', { at: [0, 0.18, 0] });
    k.cyl(0.02, 0.42, 0.32, color, { at: [0, 0.52, 0], rot: [0, Math.PI / 4, 0] }, 4);
    k.box(0.12, 0.2, 0.03, '#7b4a2b', { at: [0, 0.1, 0.225] });
    k.box(0.07, 0.18, 0.07, '#d9cdb4', { at: [0.13, 0.58, -0.08] });
  } else {
    k.box(1.5, 0.16, 0.7, '#e9dcc2', { at: [0, 0.08, 0] });
    k.box(0.7, 1.5, 0.58, '#fff6e2', { at: [0, 0.9, 0] });
    k.box(0.42, 0.95, 0.5, '#fff0d2', { at: [-0.5, 0.6, 0] });
    k.box(0.42, 0.95, 0.5, '#fff0d2', { at: [0.5, 0.6, 0] });
    [0.55, 0.9, 1.25].forEach((y) => k.box(0.56, 0.16, 0.02, '#6fc1de', { at: [0, y, 0.3] }));
    [0.5, 0.8].forEach((y) => [-0.5, 0.5].forEach((x) => k.box(0.28, 0.14, 0.02, '#6fc1de', { at: [x, y, 0.26] })));
    k.cyl(0.34, 0.58, 0.22, color, { at: [0, 1.76, 0], rot: [0, Math.PI / 4, 0] }, 4);
    k.cyl(0.2, 0.36, 0.14, color, { at: [-0.5, 1.14, 0], rot: [0, Math.PI / 4, 0] }, 4);
    k.cyl(0.2, 0.36, 0.14, color, { at: [0.5, 1.14, 0], rot: [0, Math.PI / 4, 0] }, 4);
    k.box(0.3, 0.1, 0.12, '#f2b632', { at: [0, 0.4, 0.34] });
    k.cone(0.07, 0.34, '#f2b632', { at: [0, 2.02, 0] }, 6);
  }
  return k.geometry();
}
