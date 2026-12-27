import * as THREE from 'three';
import { Kit, paint } from './kit';

export type WeatherKind = 'rain' | 'storm';
type Mood = 'clear' | 'windy' | WeatherKind;

const DROPS = 420, GUSTS = 9, BIRDS = 3, TOP = 15;
const smoothTo = (from: number, to: number, dt: number, speed: number) => from + (to - from) * (1 - Math.exp(-dt * speed));

function cloud(scale: number): THREE.BufferGeometry {
  const k = new Kit();
  [[0, 0, 0, 1.3], [1.25, -0.15, 0.1, 1], [-1.3, -0.1, 0, 1.05], [0.5, 0.5, -0.2, 0.95], [-0.6, 0.42, 0.15, 0.85], [2.1, -0.35, 0, 0.6], [-2.2, -0.3, 0, 0.65]]
    .forEach(([x, y, z, r]) => k.ball(r * scale, '#ffffff', { at: [x * scale, y * scale, z * scale], scale: [1, 0.72, 0.85] }, 2));
  return k.geometry();
}

/**
 * Sea wind, gulls, clouds, rain and lightning around the board. It changes by itself now and then, and the
 * match can call for rain or a storm. Everything stands behind or around the board, so spaces stay readable.
 */
export class Weather {
  readonly group = new THREE.Group();
  /** 0 is a bright day, 1 the darkest moment of a storm. */
  dark = 0;
  /** Light added by a lightning bolt, fading out. */
  flash = 0;
  /** 0 to 1: how far boats lean and how fast flakes drift. */
  wind = 0;
  onThunder?: () => void;

  private mood: Mood = 'clear';
  private left = 14 + Math.random() * 14;
  private rain = 0;
  private bolt = 0;
  private nextBolt = 0;
  private readonly drops: THREE.InstancedMesh;
  private readonly fall: { x: number; y: number; z: number; v: number }[] = [];
  private readonly gusts: THREE.InstancedMesh;
  private readonly blow: { x: number; z: number; y: number; v: number; len: number }[] = [];
  private readonly birds: THREE.InstancedMesh;
  private readonly clouds: { mesh: THREE.Mesh; a: number; d: number; y: number }[] = [];
  private readonly cloudPaint = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#8a99a8', emissiveIntensity: 0.5, transparent: true, opacity: 0.95 });
  private readonly bolts: THREE.Mesh[] = [];
  private readonly reach: number;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly s = new THREE.Vector3();
  private readonly p = new THREE.Vector3();

  /** Whether there are waves for the wind to blow over. */
  water = true;

  /** `snowy` keeps rain away while it snows, `sea` adds birds and wind over the water. */
  constructor(half: number, private readonly night: boolean, private readonly sea: boolean, public snowy: boolean) {
    this.reach = half * 2.3;
    const flat = (color: string, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    this.drops = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.95, 0.035), flat('#d8efff', 0.6), DROPS);
    for (let i = 0; i < DROPS; i++) this.fall.push({ x: this.spread(), y: Math.random() * TOP, z: this.spread(), v: 20 + Math.random() * 7 });
    this.gusts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.03, 0.07), flat('#ffffff', 0.4), GUSTS);
    for (let i = 0; i < GUSTS; i++) this.blow.push({ x: this.spread(), y: 0.4 + Math.random() * 3, z: this.spread(), v: 8 + Math.random() * 7, len: 2 + Math.random() * 3 });
    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.16, 0, 0, 0.2, 0.95, 0, -0.08], 3));
    this.birds = new THREE.InstancedMesh(wing, new THREE.MeshBasicMaterial({ color: night ? '#b9c6dc' : '#ffffff', side: THREE.DoubleSide }), BIRDS * 2);
    for (const x of [this.drops, this.gusts, this.birds]) {
      x.frustumCulled = false;
      x.count = 0;
      this.group.add(x);
    }
    [[-1.15, 1.04, 5.5, 1.5], [1.2, 1.06, 5.2, 1.35]].forEach(([a, d, y, size]) => {
      const mesh = new THREE.Mesh(cloud(size), this.cloudPaint);
      this.group.add(mesh);
      this.clouds.push({ mesh, a, d: d * half * 1.95, y });
    });
    for (let i = 0; i < 2; i++) {
      const b = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#fff7c9', side: THREE.DoubleSide, transparent: true }));
      b.visible = false;
      b.frustumCulled = false;
      this.bolts.push(b);
      this.group.add(b);
    }
  }

  private spread(): number { return (Math.random() * 2 - 1) * this.reach; }

  /** Called by the match: somebody is stranded, somebody is ruined. */
  call(kind: WeatherKind, seconds: number): void {
    this.mood = kind;
    this.left = seconds;
    this.nextBolt = 0.35;
  }

  private change(): void {
    if (this.mood !== 'clear') {
      this.mood = 'clear';
      this.left = 28 + Math.random() * 35;
      return;
    }
    const roll = Math.random();
    this.mood = this.snowy || roll < 0.55 ? 'windy' : roll < 0.9 ? 'rain' : 'storm';
    this.left = this.mood === 'windy' ? 12 + Math.random() * 8 : 10 + Math.random() * 6;
    this.nextBolt = 2;
  }

  /** A jagged ribbon from a cloud down to the sea. */
  private strike(): void {
    const from = this.clouds[Math.random() < 0.5 ? 0 : 1].mesh.position;
    this.bolts.forEach((b, n) => {
      const pts: number[] = [];
      let x = from.x + n * 0.4, y = from.y - 0.4, px = x, py = y;
      const steps = n ? 4 : 8;
      for (let i = 1; i <= steps; i++) {
        const nx = x + (Math.random() - 0.5) * 1.7 + n * 0.5, ny = y - (from.y + 0.7) / 8, w = 0.17 * (1 - i / (steps + 3)) * (n ? 0.6 : 1);
        pts.push(px - w, py, from.z, px + w, py, from.z, nx + w * 0.8, ny, from.z, px - w, py, from.z, nx + w * 0.8, ny, from.z, nx - w * 0.8, ny, from.z);
        px = x = nx;
        py = y = ny;
      }
      b.geometry.dispose();
      b.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    });
    this.bolt = 0.45;
    this.flash = 1;
    this.onThunder?.();
  }

  update(dt: number, time: number, calm: boolean, low: boolean): void {
    if ((this.left -= dt) <= 0) this.change();
    const wet = this.mood === 'rain' || this.mood === 'storm';
    this.dark = smoothTo(this.dark, this.mood === 'storm' ? 1 : this.mood === 'rain' ? 0.55 : 0, dt, 2);
    this.wind = smoothTo(this.wind, this.mood === 'clear' ? 0.12 : this.mood === 'windy' ? 0.7 : 1, dt, 1.2);
    this.rain = smoothTo(this.rain, wet && !this.snowy ? 1 : 0, dt, 2.5);
    this.flash = Math.max(0, this.flash - dt * 3);

    this.clouds.forEach((c, i) => {
      const a = -Math.PI / 2 + c.a + (calm ? 0 : Math.sin(time * 0.035 + i * 2) * 0.12);
      c.mesh.position.set(Math.cos(a) * c.d, c.y, Math.sin(a) * c.d);
      c.mesh.scale.setScalar(0.85 + this.dark * 0.35);
    });
    this.cloudPaint.color.set(this.night ? '#8fa0c4' : '#ffffff').lerp(new THREE.Color('#5d6877'), this.dark);
    this.cloudPaint.emissiveIntensity = (this.night ? 0.15 : 0.5) * (1 - this.dark * 0.8) + this.flash * 0.8;

    // Lightning is one soft flash with seconds in between, and none at all with reduced motion.
    if (this.mood === 'storm' && !calm && (this.nextBolt -= dt) <= 0) {
      // Far enough apart for one clap to fade before the next.
      this.nextBolt = 6 + Math.random() * 4;
      this.strike();
    }
    this.bolt = Math.max(0, this.bolt - dt);
    for (const b of this.bolts) {
      b.visible = this.bolt > 0;
      (b.material as THREE.MeshBasicMaterial).opacity = Math.min(1, this.bolt * 5);
    }

    const share = calm ? 0 : low ? 0.35 : 1;
    const drops = Math.round(DROPS * this.rain * share);
    const lean = 0.12 + this.wind * 0.16;
    this.q.setFromEuler(this.e.set(0, 0, lean));
    for (let i = 0; i < drops; i++) {
      const d = this.fall[i];
      d.y -= d.v * dt;
      d.x += d.v * dt * Math.tan(lean);
      if (d.y < -0.6) { d.y = TOP; d.x = this.spread() - 2; d.z = this.spread(); }
      this.drops.setMatrixAt(i, this.m.compose(this.p.set(d.x, d.y, d.z), this.q, this.s.setScalar(1)));
    }
    this.drops.count = drops;
    this.drops.instanceMatrix.needsUpdate = true;

    this.q.identity();
    const gusts = this.sea && this.water ? Math.round(GUSTS * Math.max(0, this.wind - 0.25) * 1.33 * share) : 0;
    for (let i = 0; i < gusts; i++) {
      const g = this.blow[i];
      g.x += g.v * dt * (0.6 + this.wind);
      if (g.x > this.reach) { g.x = -this.reach; g.z = this.spread(); }
      const edge = Math.min(1, (this.reach - Math.abs(g.x)) / 4);
      this.gusts.setMatrixAt(i, this.m.compose(this.p.set(g.x, g.y, g.z + Math.sin(g.x * 0.35 + i) * 0.5), this.q, this.s.set(g.len * edge, 1, 1)));
    }
    this.gusts.count = gusts;
    this.gusts.instanceMatrix.needsUpdate = true;

    // Gulls circle the board in fair weather and leave when it rains.
    const birds = this.sea && !low && this.rain < 0.3 ? BIRDS : 0;
    const t = calm ? 0 : time;
    for (let i = 0; i < birds; i++) {
      const a = t * 0.13 + i * 0.16 + (i % 2) * 0.05, r = this.reach * (0.58 + (i % 3) * 0.035);
      const beat = Math.sin(t * 6 + i) * 0.5 * (Math.sin(t * 0.8 + i) > -0.2 ? 1 : 0.1) + 0.2;
      this.p.set(Math.cos(a) * r * 1.15, 6.5 + (i % 3) * 0.5, Math.sin(a) * r);
      for (const side of [0, 1]) {
        this.e.set(0, -a + (side ? Math.PI : 0), side ? beat : beat, 'YXZ');
        this.m.compose(this.p, this.q.setFromEuler(this.e), this.s.set(0.62, 0.62, side ? -0.62 : 0.62));
        this.birds.setMatrixAt(i * 2 + side, this.m);
      }
    }
    this.birds.count = birds * 2;
    this.birds.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      if (m.material && m.material !== paint) (m.material as THREE.Material).dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
  }
}
