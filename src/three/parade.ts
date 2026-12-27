import * as THREE from 'three';
import { Kit, mesh } from './kit';

const RED = '#d8261e', GOLD = '#ffcf4a', FUR = '#fff6e6', INK = '#2b2f38';

// ---- lion dance -----------------------------------------------------------------------------------

/** The lion's head without its jaw, looking along +z. */
function lionHead(coat: string, trim: string): THREE.Mesh {
  const k = new Kit();
  k.ball(0.5, coat, { at: [0, 0, 0], scale: [1.1, 0.88, 0.95] }, 2);
  k.box(0.74, 0.16, 0.42, trim, { at: [0, -0.1, 0.42] });
  k.box(0.78, 0.07, 0.46, FUR, { at: [0, -0.2, 0.43] });
  k.ball(0.12, '#ff6f8f', { at: [0, 0.03, 0.62] }, 1);
  for (const x of [-1, 1]) {
    k.ball(0.17, FUR, { at: [x * 0.25, 0.2, 0.38] }, 2);
    k.ball(0.085, INK, { at: [x * 0.26, 0.21, 0.52] }, 1);
    k.box(0.32, 0.09, 0.1, FUR, { at: [x * 0.26, 0.4, 0.4], rot: [0, 0, x * 0.3] });
    k.cone(0.15, 0.32, coat, { at: [x * 0.52, 0.32, -0.05], rot: [0, 0, -x * 0.9] }, 7);
    k.ball(0.1, GOLD, { at: [x * 0.46, -0.12, 0.3] }, 0);
  }
  // Horn, mirror on the forehead and a mane of pompoms.
  k.cone(0.09, 0.36, GOLD, { at: [0, 0.6, 0.1], rot: [0.25, 0, 0] }, 8);
  k.cyl(0.11, 0.11, 0.04, '#d8f3ff', { at: [0, 0.38, 0.42], rot: [1.1, 0, 0] }, 12);
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI;
    k.ball(0.14, i % 2 ? GOLD : FUR, { at: [Math.cos(a) * 0.54, Math.sin(a) * 0.46 - 0.06, -0.22] });
  }
  return mesh(k);
}

function lionJaw(trim: string): THREE.Mesh {
  const k = new Kit();
  k.box(0.6, 0.08, 0.4, trim, { at: [0, 0, 0.2] });
  k.box(0.46, 0.05, 0.3, '#ff6f8f', { at: [0, 0.05, 0.2] });
  for (const x of [-0.16, 0, 0.16]) k.ball(0.09, FUR, { at: [x, -0.1, 0.36], scale: [0.8, 1.5, 0.8] }, 0);
  return mesh(k);
}

/** One stretch of the cloth body, with the legs of a dancer under it when `legs`. */
function lionBody(coat: string, trim: string, i: number): THREE.Mesh {
  const k = new Kit();
  const s = 1 - i * 0.05;
  k.ball(0.42, i % 2 ? trim : coat, { at: [0, 0, 0], scale: [s, 0.82 * s, 0.98] }, 2);
  k.box(0.8 * s, 0.09, 0.5, FUR, { at: [0, -0.24, 0] });
  k.ball(0.1, i % 2 ? coat : trim, { at: [0, 0.36 * s, 0] }, 0);
  if (i === 3) k.cone(0.13, 0.5, FUR, { at: [0, 0.22, -0.45], rot: [-0.9, 0, 0] }, 7);
  return mesh(k);
}

function leg(coat: string): THREE.Mesh {
  const k = new Kit();
  k.cyl(0.085, 0.1, 0.42, coat, { at: [0, -0.21, 0] }, 8);
  k.cyl(0.12, 0.12, 0.07, FUR, { at: [0, -0.3, 0] }, 8);
  k.box(0.16, 0.1, 0.27, INK, { at: [0, -0.43, 0.05] });
  return mesh(k);
}

interface Lion { group: THREE.Group; head: THREE.Group; jaw: THREE.Mesh; body: THREE.Mesh[]; legs: THREE.Mesh[]; phase: number }
const GAP = 0.56, BACK = 0.66;

/** Two lions chase each other around the middle of the board, stopping now and then to rear up and shake. */
class LionDance {
  readonly group = new THREE.Group();
  private readonly lions: Lion[] = [];
  private walked = 0;

  constructor(private readonly radius: number) {
    [['#d8261e', '#ffb52e'], ['#ffb52e', '#d8261e']].forEach(([coat, trim], n) => {
      const group = new THREE.Group(), head = new THREE.Group(), jaw = lionJaw(trim);
      jaw.position.set(0, -0.26, 0.16);
      head.add(lionHead(coat, trim), jaw);
      const body = [0, 1, 2, 3].map((i) => lionBody(coat, trim, i));
      const legs = [0, 1, 2, 3].map(() => leg(coat));
      group.add(head, ...body, ...legs);
      this.group.add(group);
      this.lions.push({ group, head, jaw, body, legs, phase: n * Math.PI });
    });
  }

  /** Puts something on the ring, `behind` units after the lion's nose, facing the way it walks. */
  private place(o: THREE.Object3D, a: number, behind: number, y: number, side = 0): void {
    const b = a - behind / this.radius, r = this.radius + side;
    o.position.set(Math.cos(b) * r, y, Math.sin(b) * r);
    o.rotation.set(0, -b, 0);
  }

  update(dt: number, time: number, calm: boolean): void {
    // Eight seconds of walking, then three of dancing on the spot.
    const beat = time % 11;
    const show = calm ? 0 : Math.max(0, Math.min(1, (beat - 8) * 3, (11 - beat) * 3));
    if (!calm) this.walked += dt * 1.15 * (1 - show);
    const step = this.walked * 5;
    this.lions.forEach((l, n) => {
      const a = l.phase + this.walked / this.radius;
      const t = calm ? 0 : time + n * 0.7;
      const bob = calm ? 0 : Math.abs(Math.sin(step)) * 0.08;
      this.place(l.head, a, 0, 0.98 + bob + show * (0.42 + Math.sin(t * 9) * 0.1));
      l.head.rotation.order = 'YXZ';
      l.head.rotation.x = -show * 0.35 + Math.sin(t * 2.1) * 0.08;
      l.head.rotation.z = Math.sin(t * (show > 0.5 ? 11 : 3)) * (0.1 + show * 0.16);
      l.jaw.rotation.x = calm ? 0.1 : 0.12 + Math.max(0, Math.sin(t * (show > 0.5 ? 14 : 4))) * 0.45;
      l.body.forEach((b, i) => {
        const wave = calm ? 0 : Math.sin(step - i * 0.9);
        this.place(b, a, BACK + i * GAP, 0.84 - i * 0.03 + Math.abs(wave) * 0.07 + show * Math.max(0, 0.28 - i * 0.12), wave * 0.07);
      });
      l.legs.forEach((g, i) => {
        const swing = calm ? 0 : Math.sin(step + (i % 2) * Math.PI + (i > 1 ? 1 : 0)) * (1 - show);
        this.place(g, a, i < 2 ? BACK - 0.08 : BACK + GAP * 2.6, 0.62, i % 2 ? 0.2 : -0.2);
        g.rotation.order = 'YXZ';
        g.rotation.x = swing * 0.55;
      });
    });
  }
}

// ---- dragon boat ----------------------------------------------------------------------------------

const ROWERS = 5;

/** A dragon boat with its rowers and drummer, sailing around the board. Its bow points along +z. */
class DragonBoat {
  readonly group = new THREE.Group();
  private readonly hull: THREE.Group = new THREE.Group();
  private readonly oars: THREE.Mesh[] = [];
  private angle = 0.9;

  constructor(private readonly radius: number) {
    const k = new Kit();
    // Long hull, narrower at both ends.
    k.box(0.92, 0.34, 3.6, RED, { at: [0, 0.2, 0] });
    k.cyl(0.02, 0.65, 1.1, RED, { at: [0, 0.2, 2.35], rot: [Math.PI / 2, Math.PI / 4, 0], scale: [1, 1, 0.37] }, 4);
    k.cyl(0.65, 0.02, 1.1, RED, { at: [0, 0.2, -2.35], rot: [Math.PI / 2, Math.PI / 4, 0], scale: [1, 1, 0.37] }, 4);
    k.box(1, 0.08, 3.7, GOLD, { at: [0, 0.4, 0] });
    for (let i = 0; i < 8; i++) for (const x of [-1, 1]) k.cyl(0.14, 0.14, 0.03, i % 2 ? GOLD : '#2f9e5b', { at: [x * 0.47, 0.2, -1.55 + i * 0.44], rot: [0, 0, Math.PI / 2] }, 8);
    // Neck and head at the bow.
    [[0.55, 2.5, 0.27], [0.86, 2.68, 0.25], [1.18, 2.72, 0.24]].forEach(([y, z, r], i) => k.ball(r, i % 2 ? '#2f9e5b' : '#38b56a', { at: [0, y, z] }, 1));
    k.ball(0.34, '#38b56a', { at: [0, 1.52, 2.85], scale: [0.95, 0.85, 1.15] }, 2);
    k.box(0.42, 0.17, 0.5, '#38b56a', { at: [0, 1.5, 3.2] });
    k.box(0.38, 0.08, 0.42, RED, { at: [0, 1.34, 3.12], rot: [0.25, 0, 0] });
    for (const x of [-1, 1]) {
      k.ball(0.1, FUR, { at: [x * 0.19, 1.72, 3.04] }, 1);
      k.ball(0.05, INK, { at: [x * 0.2, 1.73, 3.12] }, 0);
      k.cone(0.06, 0.55, GOLD, { at: [x * 0.17, 1.98, 2.66], rot: [-0.75, 0, -x * 0.25] }, 6);
      k.ball(0.05, FUR, { at: [x * 0.13, 1.61, 3.46] }, 0);
      k.cyl(0.015, 0.02, 0.6, GOLD, { at: [x * 0.3, 1.42, 3.4], rot: [0.5, 0, x * 0.9] }, 4);
    }
    [[1.72, 2.58], [1.42, 2.44], [1.08, 2.42], [0.75, 2.26]].forEach(([y, z]) => k.cone(0.13, 0.34, GOLD, { at: [0, y, z], rot: [-0.9, 0, 0] }, 5));
    // Tail
    k.cyl(0.08, 0.2, 0.95, '#38b56a', { at: [0, 0.78, -2.62], rot: [-0.55, 0, 0] }, 7);
    [-0.4, 0, 0.4].forEach((r) => k.cone(0.1, 0.5, GOLD, { at: [r * 0.5, 1.36, -2.95], rot: [-0.5, 0, -r] }, 5));
    // Rowers, a drummer at the bow and a flag at the stern.
    const person = (z: number, x: number, shirt: string) => {
      k.cyl(0.13, 0.17, 0.4, shirt, { at: [x, 0.62, z] }, 8);
      k.ball(0.14, '#f3c79c', { at: [x, 0.95, z] }, 1);
      k.cyl(0.15, 0.15, 0.06, RED, { at: [x, 1, z] }, 8);
    };
    for (let i = 0; i < ROWERS; i++) for (const x of [-0.24, 0.24]) person(-1.35 + i * 0.52, x, GOLD);
    person(1.3, 0, FUR);
    k.cyl(0.2, 0.17, 0.3, '#c0392f', { at: [0, 0.58, 1.72] }, 12);
    k.cyl(0.21, 0.21, 0.04, '#fff3d6', { at: [0, 0.74, 1.72] }, 12);
    k.cyl(0.025, 0.03, 1.5, '#7a4a2b', { at: [0, 1.1, -1.85] }, 5);
    k.box(0.04, 0.5, 0.66, RED, { at: [0, 1.58, -2.18] });
    k.box(0.05, 0.22, 0.3, GOLD, { at: [0, 1.58, -2.18] });
    this.hull.add(mesh(k, false));
    for (let i = 0; i < ROWERS; i++) for (const x of [-1, 1]) {
      const o = new Kit();
      o.cyl(0.025, 0.025, 1, '#a5663c', { at: [0, -0.35, 0] }, 5);
      o.box(0.05, 0.3, 0.16, GOLD, { at: [0, -0.85, 0] });
      const oar = mesh(o, false);
      oar.position.set(x * 0.5, 0.78, -1.2 + i * 0.52);
      oar.rotation.z = x * 0.6;
      this.oars.push(oar);
      this.hull.add(oar);
    }
    this.hull.scale.setScalar(1.05);
    this.group.add(this.hull);
  }

  update(dt: number, time: number, calm: boolean): void {
    if (!calm) this.angle -= (dt * 1.5) / this.radius;
    const a = this.angle;
    this.hull.position.set(Math.cos(a) * this.radius, -0.72 + (calm ? 0 : Math.sin(time * 2.2) * 0.05), Math.sin(a) * this.radius);
    this.hull.rotation.set(calm ? 0 : Math.sin(time * 4.4) * 0.02, Math.PI - a, 0);
    this.oars.forEach((o) => (o.rotation.x = calm ? 0 : Math.sin(time * 4.4) * 0.5));
  }
}

/** Tet around the board: two dancing lions on the lawn and, where there is sea, a dragon boat. */
export class TetParade {
  readonly group = new THREE.Group();
  private readonly lions: LionDance;
  private readonly boat?: DragonBoat;

  /** `inner` is the width of the lawn, `half` half the board. */
  constructor(inner: number, half: number, sea: boolean) {
    // Between the round plaza and the decorations at the edge of the lawn.
    this.lions = new LionDance(Math.min(inner / 2 - 1.9, Math.min(inner * 0.36, 5.4) + 0.1));
    this.lions.group.position.y = 0.12;
    this.group.add(this.lions.group);
    if (sea) {
      // Outside the corners of the board, inside the ring of islands.
      this.boat = new DragonBoat(half * Math.SQRT2 * 1.13);
      this.group.add(this.boat.group);
    }
  }

  update(dt: number, time: number, calm: boolean): void {
    this.lions.update(dt, time, calm);
    this.boat?.update(dt, time, calm);
  }
}
