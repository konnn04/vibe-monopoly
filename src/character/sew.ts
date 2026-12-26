import * as THREE from 'three';

export const BONES = [
  'hips', 'chest', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR',
  'eyes', 'browL', 'browR', 'smile', 'frown', 'open', 'back', 'tail',
] as const;
export type Bone = (typeof BONES)[number];
export const B = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<Bone, number>;

export type V3 = [number, number, number];
/** Up to three bones and their share. */
export type Weights = [number, number][];
type WeightAt = (x: number, y: number, z: number) => Weights;

export interface Stitch {
  at?: V3;
  rot?: V3;
  scale?: number | V3;
  bone?: number | WeightAt;
  /** 0 cloth, 1 polished. */
  gloss?: number;
  metal?: number;
  /** Colour of a face from its centre; null leaves it out. */
  paint?: (x: number, y: number, z: number) => string | null;
  /** Smooth shading painted per corner: -1 dark to 1 light. */
  tint?: (x: number, y: number, z: number) => number;
  /** Ink line around the shape; small details go without. */
  line?: number;
  /** Use the shape's own corner colours. */
  flat?: boolean;
}

export type Shape = (x: number, y: number, z: number, w: Weights) => { at: V3; scale: V3 };

export interface Ring { y: number; rx: number; rz: number; x?: number; z?: number }

const colours = new Map<string, THREE.Color>();
const colour = (hex: string): THREE.Color => {
  let c = colours.get(hex);
  if (!c) colours.set(hex, (c = new THREE.Color(hex)));
  return c;
};
export const mix = (a: string, b: string, k: number): string => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;
export const dark = (c: string, k = 0.28): string => mix(c, '#14101c', k);
export const light = (c: string, k = 0.3): string => mix(c, '#ffffff', k);

/** Collects shapes into one skinned geometry, so a dressed character is a single draw call. */
export class Sew {
  /** `coarse` uses about a third of the triangles, for figures seen small on the board. */
  constructor(readonly coarse = false) {}

  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private surf: number[] = [];
  private ink: number[] = [];
  /** While set, everything is enlarged this much around a height: hats fitted over hair. */
  fit: { size: number; y: number } | null = null;
  private skinI: number[] = [];
  private skinW: number[] = [];

  add(source: THREE.BufferGeometry, color: string, o: Stitch = {}): this {
    const g = source.index ? source.toNonIndexed() : source;
    const s = typeof o.scale === 'number' ? new THREE.Vector3(o.scale, o.scale, o.scale) : new THREE.Vector3(...(o.scale ?? [1, 1, 1]));
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...(o.at ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))), s));
    const p = g.attributes.position, n = g.attributes.normal;
    if (this.fit) g.translate(0, -this.fit.y, 0).scale(this.fit.size, this.fit.size, this.fit.size).translate(0, this.fit.y, 0);
    g.computeBoundingBox();
    const ink = o.line ?? (g.boundingBox!.getSize(new THREE.Vector3()).length() < 0.075 ? 0 : 1);
    const weigh: WeightAt = typeof o.bone === 'function' ? o.bone : () => [[(o.bone as number | undefined) ?? B.head, 1]];
    for (let i = 0; i < p.count; i += 3) {
      let hex: string | null = color;
      if (o.paint) {
        // The middle of the longest edge is the centre of the quad, so both halves agree and edges stay clean.
        let best = -1, u = i, v = i + 1;
        for (const [a, b] of [[i, i + 1], [i + 1, i + 2], [i + 2, i]]) {
          const d = (p.getX(a) - p.getX(b)) ** 2 + (p.getY(a) - p.getY(b)) ** 2 + (p.getZ(a) - p.getZ(b)) ** 2;
          if (d > best) { best = d; u = a; v = b; }
        }
        hex = o.paint((p.getX(u) + p.getX(v)) / 2, (p.getY(u) + p.getY(v)) / 2, (p.getZ(u) + p.getZ(v)) / 2);
      }
      if (hex === null) continue;
      const c = colour(hex), own = o.flat ? g.attributes.color : null;
      for (let j = i; j < i + 3; j++) {
        const x = p.getX(j), y = p.getY(j), z = p.getZ(j);
        this.pos.push(x, y, z);
        this.nor.push(n.getX(j), n.getY(j), n.getZ(j));
        const t = o.tint?.(x, y, z) ?? 0;
        if (own) this.col.push(own.getX(j), own.getY(j), own.getZ(j));
        else if (t > 0) { const up = (v: number) => v + (Math.min(1, v * 2.2 + 0.05) - v) * t; this.col.push(up(c.r), up(c.g), up(c.b)); }
        else this.col.push(c.r * (1 + t), c.g * (1 + t * 1.05), c.b * (1 + t * 0.9));
        this.ink.push(ink);
        this.surf.push(o.gloss ?? 0.12, (o.metal ?? 0) * 0.6);
        const w = weigh(x, y, z);
        for (let k = 0; k < 4; k++) { this.skinI.push(w[k]?.[0] ?? 0); this.skinW.push(w[k]?.[1] ?? 0); }
      }
    }
    source.dispose();
    if (g !== source) g.dispose();
    return this;
  }

  ball(r: number, color: string, o: Stitch = {}, detail = 12): this {
    if (this.coarse) return this.add(new THREE.SphereGeometry(r, Math.max(5, Math.round(detail * 0.5)), Math.max(4, Math.round(detail * 0.36))), color, o);
    return this.add(new THREE.SphereGeometry(r, detail, Math.max(6, Math.round(detail * 0.7))), color, o);
  }
  box(w: number, h: number, d: number, color: string, o: Stitch = {}): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, o);
  }
  cyl(top: number, bottom: number, h: number, color: string, o: Stitch = {}, sides = 16, open = false): this {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, sides, 1, open), color, o);
  }
  hoop(r: number, tube: number, color: string, o: Stitch = {}, arc = Math.PI * 2, sides = 18): this {
    return this.add(new THREE.TorusGeometry(r, tube, this.coarse ? 3 : 6, this.coarse ? Math.ceil(sides * 0.55) : sides, arc), color, o);
  }
  pill(r: number, h: number, color: string, o: Stitch = {}): this {
    return this.add(new THREE.CapsuleGeometry(r, h, this.coarse ? 1 : 3, this.coarse ? 5 : 8), color, o);
  }
  /** Smooth tube through elliptical rings, listed bottom to top. */
  tube(rings: readonly Ring[], color: string, o: Stitch & { sides?: number; caps?: boolean } = {}): this {
    // Painted cloth keeps its detail: the pattern follows the faces.
    const sides = this.coarse && !o.paint ? Math.max(8, Math.round((o.sides ?? 24) * 0.55)) : o.sides ?? 24;
    const pos: number[] = [], index: number[] = [];
    for (const r of rings) {
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        pos.push((r.x ?? 0) + Math.sin(a) * r.rx, r.y, (r.z ?? 0) + Math.cos(a) * r.rz);
      }
    }
    for (let j = 0; j < rings.length - 1; j++) {
      for (let i = 0; i < sides; i++) {
        const a = j * sides + i, b = j * sides + ((i + 1) % sides), c = a + sides, d = b + sides;
        index.push(a, b, d, a, d, c);
      }
    }
    if (o.caps !== false) {
      [[0, 1], [rings.length - 1, 0]].forEach(([j, low]) => {
        const r = rings[j], m = pos.length / 3;
        pos.push(r.x ?? 0, r.y, r.z ?? 0);
        for (let i = 0; i < sides; i++) {
          const a = j * sides + i, b = j * sides + ((i + 1) % sides);
          index.push(...(low ? [m, b, a] : [m, a, b]));
        }
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return this.add(g, color, o);
  }

  /** Tube along a path; every point has half-widths along `side` and across it. Ends are closed. */
  sweep(path: readonly V3[], widths: readonly (readonly [number, number])[], sides: readonly V3[], color: string, o: Stitch & { caps?: boolean } = {}, around = 12): this {
    const pos: number[] = [], index: number[] = [], n = path.length;
    const t = new THREE.Vector3(), s = new THREE.Vector3(), b = new THREE.Vector3();
    const P = path.map((p) => new THREE.Vector3(...p));
    for (let j = 0; j < n; j++) {
      t.subVectors(P[Math.min(n - 1, j + 1)], P[Math.max(0, j - 1)]).normalize();
      s.set(...sides[j]).addScaledVector(t, -t.dot(s)).normalize();
      b.crossVectors(s, t);
      for (let i = 0; i < around; i++) {
        const a = (i / around) * Math.PI * 2, x = Math.cos(a) * widths[j][0], y = Math.sin(a) * widths[j][1];
        pos.push(P[j].x + s.x * x + b.x * y, P[j].y + s.y * x + b.y * y, P[j].z + s.z * x + b.z * y);
      }
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < around; i++) { const p = j * around + i, q = j * around + ((i + 1) % around); index.push(p, q + around, q, p, p + around, q + around); }
    if (o.caps !== false) for (const j of [0, n - 1]) {
      const m = pos.length / 3;
      pos.push(P[j].x, P[j].y, P[j].z);
      for (let i = 0; i < around; i++) { const p = j * around + i, q = j * around + ((i + 1) % around); index.push(...(j ? [m, q, p] : [m, p, q])); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return this.add(g, color, o);
  }

  /** `shape` moves every corner into the final proportions; see shape.ts. */
  geometry(shape?: Shape): THREE.BufferGeometry {
    if (shape) for (let i = 0; i < this.pos.length; i += 3) {
      const w: Weights = [];
      for (let k = 0; k < 4; k++) { const j = (i / 3) * 4 + k; if (this.skinW[j]) w.push([this.skinI[j], this.skinW[j]]); }
      const { at, scale } = shape(this.pos[i], this.pos[i + 1], this.pos[i + 2], w);
      const [x, y, z] = [this.nor[i] / scale[0], this.nor[i + 1] / scale[1], this.nor[i + 2] / scale[2]], l = Math.hypot(x, y, z) || 1;
      [this.pos[i], this.pos[i + 1], this.pos[i + 2]] = at;
      [this.nor[i], this.nor[i + 1], this.nor[i + 2]] = [x / l, y / l, z / l];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('surf', new THREE.Float32BufferAttribute(this.surf, 2));
    g.setAttribute('ink', new THREE.Float32BufferAttribute(this.ink, 1));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.skinI, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.skinW, 4));
    return g;
  }
}
