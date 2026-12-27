import * as THREE from 'three';
import { Kit, mesh } from './kit';

function reindeer(red: boolean): THREE.Mesh {
  const k = new Kit(), fur = '#a5683a', dark = '#7a4a28';
  k.ball(0.34, fur, { at: [0, 0.75, 0], scale: [0.8, 0.85, 1.45] }, 2);
  k.cyl(0.13, 0.18, 0.5, fur, { at: [0, 1.08, 0.42], rot: [0.55, 0, 0] }, 8);
  k.ball(0.2, fur, { at: [0, 1.36, 0.62], scale: [0.85, 0.9, 1.35] }, 2);
  k.ball(red ? 0.09 : 0.06, red ? '#ff3b30' : '#3a2418', { at: [0, 1.33, 0.9] });
  k.ball(0.11, '#fff6e6', { at: [0, 0.86, -0.5] });
  for (const x of [-1, 1]) {
    k.cyl(0.025, 0.035, 0.5, dark, { at: [x * 0.16, 1.72, 0.5], rot: [-0.25, 0, -x * 0.35] }, 5);
    k.cyl(0.02, 0.025, 0.26, dark, { at: [x * 0.27, 1.82, 0.58], rot: [0.6, 0, -x * 0.5] }, 5);
    k.ball(0.035, '#2b2f38', { at: [x * 0.15, 1.42, 0.74] }, 0);
    // Mid-gallop: front legs reach forward, back legs push off.
    k.cyl(0.05, 0.04, 0.6, dark, { at: [x * 0.17, 0.42, 0.5], rot: [-0.85, 0, 0] }, 6);
    k.cyl(0.05, 0.04, 0.6, dark, { at: [x * 0.17, 0.42, -0.5], rot: [0.85, 0, 0] }, 6);
  }
  k.add(new THREE.TorusGeometry(0.2, 0.04, 5, 12), '#d5322a', { at: [0, 1, 0.34], rot: [0.9, 0, 0] });
  k.ball(0.06, '#ffd34d', { at: [0, 0.84, 0.52] });
  return mesh(k, false);
}

function sleigh(): THREE.Mesh {
  const k = new Kit(), red = '#d5322a', gold = '#ffcf4a';
  k.box(1.1, 0.5, 1.7, red, { at: [0, 0.6, 0] });
  k.box(1.1, 0.75, 0.16, red, { at: [0, 1.05, -0.85], rot: [-0.25, 0, 0] });
  k.box(1.1, 0.4, 0.16, red, { at: [0, 0.85, 0.9], rot: [0.5, 0, 0] });
  k.box(1.16, 0.08, 1.74, gold, { at: [0, 0.86, 0] });
  for (const x of [-0.45, 0.45]) {
    k.box(0.08, 0.08, 2.3, gold, { at: [x, 0.12, 0.1] });
    k.box(0.08, 0.36, 0.08, gold, { at: [x, 0.28, 1.28], rot: [0.5, 0, 0] });
    for (const z of [-0.5, 0.5]) k.box(0.06, 0.3, 0.06, gold, { at: [x, 0.26, z] });
    k.cyl(0.012, 0.012, 5.6, '#7a4a28', { at: [x * 0.8, 1, 3.7], rot: [Math.PI / 2, 0, 0] }, 4);
  }
  // Santa
  k.ball(0.42, '#e0392f', { at: [0, 1.15, 0.2], scale: [1, 1.05, 0.9] }, 2);
  k.box(0.82, 0.1, 0.72, '#2f3a4a', { at: [0, 1.05, 0.2] });
  k.ball(0.27, '#ffd9b8', { at: [0, 1.72, 0.24] }, 2);
  k.ball(0.27, '#ffffff', { at: [0, 1.58, 0.34], scale: [1, 0.85, 0.8] }, 2);
  for (const x of [-0.09, 0.09]) k.ball(0.03, '#2b2f38', { at: [x, 1.78, 0.48] }, 0);
  k.cyl(0.29, 0.29, 0.1, '#ffffff', { at: [0, 1.9, 0.22] }, 12);
  k.cone(0.26, 0.55, '#e0392f', { at: [0, 2.16, 0.14], rot: [-0.35, 0, 0] }, 10);
  k.ball(0.09, '#ffffff', { at: [0, 2.4, 0.03] });
  for (const x of [-1, 1]) k.cyl(0.11, 0.13, 0.55, '#e0392f', { at: [x * 0.42, 1.28, 0.46], rot: [-1.1, 0, x * 0.25] }, 8);
  // Sack of presents
  k.ball(0.5, '#a8702f', { at: [0, 1.15, -0.45], scale: [1, 1.05, 0.8] }, 2);
  k.box(0.3, 0.3, 0.3, '#3e8ed0', { at: [0.2, 1.68, -0.45], rot: [0.2, 0.5, 0.2] });
  k.box(0.26, 0.26, 0.26, '#4bb36b', { at: [-0.22, 1.66, -0.42], rot: [0, 0.9, 0.3] });
  return mesh(k, false);
}

const TRAIL = 60, TIME = 9;

/** Santa's sleigh and four reindeer, crossing the sky every now and then. */
export class SantaFlight {
  readonly group = new THREE.Group();
  onPass?: () => void;
  private readonly team = new THREE.Group();
  private readonly deer: THREE.Mesh[] = [];
  private readonly trail: THREE.InstancedMesh;
  private readonly dust: { p: THREE.Vector3; life: number; v: number }[] = [];
  private wait = 7;
  private t = -1;
  private way = 1;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly look = new THREE.Vector3();

  constructor(private readonly half: number) {
    this.team.add(sleigh());
    [[-0.45, 3], [0.45, 3], [-0.45, 5.2], [0.45, 5.2]].forEach(([x, z], i) => {
      const d = reindeer(i === 3);
      d.position.set(x, 0, z);
      this.deer.push(d);
      this.team.add(d);
    });
    this.team.scale.setScalar(1.15);
    this.team.visible = false;
    this.trail = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.13, 0), new THREE.MeshBasicMaterial(), TRAIL);
    this.trail.frustumCulled = false;
    this.trail.count = 0;
    const c = new THREE.Color();
    for (let i = 0; i < TRAIL; i++) this.trail.setColorAt(i, c.set(i % 3 ? '#ffe08a' : '#ffffff'));
    this.group.add(this.team, this.trail);
  }

  /** Sends the sleigh off now. */
  launch(): void { this.wait = 0; }

  /** Position on the way across, `k` from 0 to 1: a shallow arc over the far half of the board, clear of the bar at the top of the screen. */
  private spot(k: number, out: THREE.Vector3): THREE.Vector3 {
    const x = (k * 2 - 1) * this.half * 3.4 * this.way;
    return out.set(x, 4 + Math.sin(k * Math.PI) * 1.6, -this.half * 0.42 + Math.cos(k * Math.PI * 2) * 1.6);
  }

  update(dt: number, time: number, calm: boolean): void {
    if (this.t < 0 && !calm && (this.wait -= dt) <= 0) {
      this.t = 0;
      this.way = -this.way;
      this.wait = 32 + Math.random() * 25;
      this.onPass?.();
    }
    if (this.t >= 0) {
      this.t += dt / TIME;
      const on = this.t < 1 && !calm;
      this.team.visible = on;
      if (on) {
        this.spot(this.t, this.team.position);
        this.team.lookAt(this.group.localToWorld(this.spot(this.t + 0.02, this.look)));
        this.deer.forEach((d, i) => {
          const beat = time * 9 + (i % 2) * 0.7 + i;
          d.position.y = Math.sin(beat) * 0.14;
          d.rotation.x = Math.cos(beat) * 0.13;
        });
        if (this.dust.length < TRAIL) this.dust.push({ p: this.team.position.clone().add(this.look.set((Math.random() - 0.5) * 1.2, 0.2, (Math.random() - 0.5) * 1.2)), life: 1, v: 0.6 + Math.random() * 1.1 });
      } else this.t = -1;
    }
    for (let i = this.dust.length - 1; i >= 0; i--) if ((this.dust[i].life -= dt * 0.75) <= 0) this.dust.splice(i, 1);
    this.dust.forEach((d, i) => {
      d.p.y -= d.v * dt;
      this.trail.setMatrixAt(i, this.m.compose(d.p, this.q, this.s.setScalar(d.life * (0.7 + Math.sin(time * 14 + i) * 0.3))));
    });
    this.trail.count = this.dust.length;
    this.trail.instanceMatrix.needsUpdate = true;
  }
}

const SCRAPS = 130, ENVELOPES = 26;

/** Tet: strings of firecrackers that go off now and then, and red envelopes falling from the sky. */
export class TetParty {
  readonly group = new THREE.Group();
  onCrack?: () => void;
  private readonly scraps: THREE.InstancedMesh;
  private readonly bits: { p: THREE.Vector3; v: THREE.Vector3; life: number; spin: number }[] = [];
  private readonly envelopes: THREE.InstancedMesh;
  private readonly gifts: { p: THREE.Vector3; seed: number; v: number; rest: number; on: boolean }[] = [];
  private crackIn = 4;
  private cracking = 0;
  private rainIn = 9;
  private raining = 0;
  private emit = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly s = new THREE.Vector3();

  /** `strings` are the lower ends of the firecracker strings, in board space. */
  constructor(private readonly half: number, private readonly strings: THREE.Vector3[]) {
    this.scraps = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.17, 0.12), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), SCRAPS);
    const c = new THREE.Color();
    for (let i = 0; i < SCRAPS; i++) this.scraps.setColorAt(i, c.set(['#e0281f', '#ff5a45', '#ffd34d'][i % 5 ? i % 2 : 2]));
    const k = new Kit();
    k.box(0.42, 0.64, 0.035, '#d8261e');
    k.box(0.42, 0.17, 0.045, '#f0483a', { at: [0, 0.235, 0] });
    k.cyl(0.1, 0.1, 0.055, '#ffd34d', { at: [0, 0.06, 0], rot: [Math.PI / 2, 0, 0] }, 12);
    this.envelopes = new THREE.InstancedMesh(k.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#5a0c08' }), ENVELOPES);
    for (let i = 0; i < ENVELOPES; i++) this.gifts.push({ p: new THREE.Vector3(), seed: Math.random() * 20, v: 1.7 + Math.random() * 0.8, rest: 0, on: false });
    for (const x of [this.scraps, this.envelopes]) {
      x.frustumCulled = false;
      x.count = 0;
      this.group.add(x);
    }
  }

  update(dt: number, time: number, calm: boolean, low: boolean): void {
    if (calm) { this.scraps.count = this.envelopes.count = 0; return; }
    if (this.cracking > 0) {
      this.cracking -= dt;
      if ((this.emit -= dt) <= 0) {
        this.emit = low ? 0.12 : 0.05;
        const at = this.strings[Math.floor(Math.random() * this.strings.length)];
        for (let i = 0; i < 3 && this.bits.length < SCRAPS; i++) {
          const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 1.8;
          this.bits.push({ p: at.clone().add(this.s.set(0, Math.random() * 0.8, 0)), v: new THREE.Vector3(Math.cos(a) * r, 2 + Math.random() * 2.6, Math.sin(a) * r), life: 2.2 + Math.random(), spin: Math.random() * 9 });
        }
      }
    } else if ((this.crackIn -= dt) <= 0) {
      this.cracking = 3.2;
      this.crackIn = 14 + Math.random() * 10;
      this.onCrack?.();
    }
    for (let i = this.bits.length - 1; i >= 0; i--) if ((this.bits[i].life -= dt) <= 0) this.bits.splice(i, 1);
    this.bits.forEach((b, i) => {
      if (b.p.y > 0.3 || b.v.y > 0) {
        b.v.y -= 7 * dt;
        b.p.addScaledVector(b.v, dt);
        b.p.y = Math.max(0.29, b.p.y);
        this.e.set(time * b.spin, b.spin, time * b.spin * 0.6);
      } else this.e.set(-Math.PI / 2, 0, b.spin);
      this.scraps.setMatrixAt(i, this.m.compose(b.p, this.q.setFromEuler(this.e), this.s.setScalar(Math.min(1, b.life * 2))));
    });
    this.scraps.count = this.bits.length;
    this.scraps.instanceMatrix.needsUpdate = true;

    if (this.raining > 0) this.raining -= dt;
    else if ((this.rainIn -= dt) <= 0) {
      this.raining = 8;
      this.rainIn = 16 + Math.random() * 14;
    }
    const n = low ? 10 : ENVELOPES;
    for (let i = 0; i < n; i++) {
      const g = this.gifts[i];
      if (!g.on && this.raining > 0 && Math.random() < dt * 0.8) {
        g.on = true;
        g.rest = 0;
        g.p.set((Math.random() * 2 - 1) * this.half * 1.5, 12, (Math.random() * 2 - 1) * this.half * 1.5);
      }
      let size = 0;
      if (g.on) {
        // Those over the board land on it and lie there for a moment; the others sink into the sea.
        const board = Math.max(Math.abs(g.p.x), Math.abs(g.p.z)) < this.half;
        const floor = board ? 0.3 : -0.9;
        if (g.p.y > floor) {
          g.p.y = Math.max(floor, g.p.y - g.v * dt);
          g.p.x += Math.sin(time * 1.6 + g.seed) * dt * 0.8;
          this.e.set(Math.sin(time * 1.9 + g.seed) * 0.6 - 0.5, time * 0.8 + g.seed, Math.cos(time * 1.5 + g.seed) * 0.4);
        } else {
          g.rest += dt;
          this.e.set(-Math.PI / 2, 0, g.seed);
          if (g.rest > (board ? 2.5 : 0.1)) g.on = false;
        }
        size = 1.45 * Math.min(1, (12 - g.p.y) * 1.5) * Math.min(1, Math.max(0, (board ? 2.5 : 0.1) - g.rest) * 3);
      }
      this.envelopes.setMatrixAt(i, this.m.compose(g.p, this.q.setFromEuler(this.e), this.s.setScalar(Math.max(0.0001, size))));
    }
    this.envelopes.count = n;
    this.envelopes.instanceMatrix.needsUpdate = true;
  }
}
