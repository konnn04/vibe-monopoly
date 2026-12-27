import * as THREE from 'three';
import { imageUrl, loadImage } from '../game/assets';
import { PACE } from '../packages/game-core/pacing';
import { building, junk, Kit, mesh as model, pine, tree } from '../three/kit';
import { vehicle } from '../three/vehicles';
import { Character } from './Character';
import { AnimName } from './poses';
import { getStudio, Set3D } from './studio';

/** Someone in a scene: outfit code and seat colour. */
export interface Actor { look: string; color: string }

export type SceneSpec =
  | { kind: 'hello'; who: Actor }
  | { kind: 'bought' | 'declined'; who: Actor; picture: string }
  | { kind: 'rent'; from: Actor; to: Actor; picture: string }
  | { kind: 'tax'; from: Actor }
  | { kind: 'card'; who: Actor; art: string; mood: 'good' | 'bad' }
  | { kind: 'jail'; who: Actor; mode: 'in' | 'out' | 'fail' | 'stay' }
  | { kind: 'build'; who: Actor; level: number; sold: boolean }
  | { kind: 'festival'; who: Actor }
  | { kind: 'auction'; who: Actor | null; others: readonly Actor[]; picture: string }
  | { kind: 'trade'; a: Actor; b: Actor; accepted: boolean }
  | { kind: 'debt' | 'bankrupt'; who: Actor }
  | { kind: 'podium'; ranks: readonly Actor[] }
  | { kind: 'lineup'; who: readonly Actor[] };

/** The tax officer wears the same uniform every time. */
const OFFICER = 'look-3159w08w457w155800';

/** Props use a material lit like the characters, so whites stay white next to them. */
const mesh = (kit: Kit): THREE.Mesh => { const m = model(kit); m.material = getStudio().props; return m; };

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const pop = (v: number) => { const k = clamp(v); return k <= 0 ? 0 : 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2; };
const rand = (i: number, salt = 0) => { const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return s - Math.floor(s); };

/** A little stage: ground, actors, props and cues on one timeline. */
class Diorama implements Set3D {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(24, 1.6, 0.1, 40);
  private readonly actors: Character[] = [];
  private readonly cues: { at: number; run: () => void }[] = [];
  private readonly ticks: ((t: number, dt: number) => void)[] = [];
  private readonly trash: { dispose(): void }[] = [];
  private t = 0;
  private gone = false;

  /** `width` and `height` are the part of the world that must stay in frame around `y`. */
  constructor(private readonly width: number, private readonly height: number, private readonly y: number) {
    getStudio().lights(this.scene, Math.max(2.6, width / 2));
    this.resize(1.6);
  }

  resize(aspect: number): void {
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const d = Math.max(this.height / 2 / tan, this.width / 2 / (tan * aspect));
    this.camera.position.set(0, this.y + d * 0.16, d);
    this.camera.lookAt(0, this.y, 0);
  }

  ground(top: string, side: string, rx = 2.3, rz = 1.25): this {
    const k = new Kit();
    k.cyl(1, 1, 0.1, top, { at: [0, -0.05, 0], scale: [rx, 1, rz] }, 48);
    k.cyl(1, 0.86, 0.3, side, { at: [0, -0.25, 0], scale: [rx, 1, rz] }, 48);
    this.prop(k);
    return this;
  }

  prop(kit: Kit, at: [number, number, number] = [0, 0, 0], turn = 0): THREE.Mesh {
    const m = mesh(kit);
    m.position.set(...at);
    m.rotation.y = turn;
    this.scene.add(m);
    this.trash.push(m.geometry);
    return m;
  }

  cast(who: string, x: number, z: number, yaw: number, anim: AnimName = 'idle', scale = 1): Character {
    const c = new Character(who, getStudio().material);
    c.root.position.set(x, 0, z);
    c.root.rotation.y = yaw;
    c.root.scale.setScalar(scale);
    c.play(anim, 0.01);
    this.scene.add(c.root);
    this.actors.push(c);
    return c;
  }

  at(seconds: number, run: () => void): this { this.cues.push({ at: seconds, run }); return this; }
  act(c: Character, seconds: number, anim: AnimName, fade = 0.18): this { return this.at(seconds, () => c.play(anim, fade)); }
  tick(run: (t: number, dt: number) => void): this { this.ticks.push(run); return this; }

  /** A picture from the asset folders as a cut-out board, so replaced pictures appear here too. */
  picture(slot: string, size: number, at: [number, number, number], frame?: string): THREE.Group {
    const g = new THREE.Group();
    g.position.set(...at);
    this.scene.add(g);
    if (frame) {
      const k = new Kit();
      k.box(size * 1.14, size * 1.14, 0.05, frame, { at: [0, 0, -0.045] });
      k.box(size * 1.04, size * 1.04, 0.02, '#fffaf0', { at: [0, 0, -0.012] });
      const m = mesh(k);
      this.trash.push(m.geometry);
      g.add(m);
    }
    void loadImage(imageUrl(slot)).then((img) => {
      if (!img || this.gone) return;
      const c = document.createElement('canvas');
      c.width = c.height = 320;
      const w = img.naturalWidth || 1, h = img.naturalHeight || 1, s = 320 / Math.max(w, h);
      c.getContext('2d')!.drawImage(img, (320 - w * s) / 2, (320 - h * s) / 2, w * s, h * s);
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      const material = new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide });
      const plane = new THREE.PlaneGeometry(size, size);
      this.trash.push(map, material, plane);
      g.add(new THREE.Mesh(plane, material));
    });
    return g;
  }

  /** Many small things whose place depends only on the time, so nothing has to be simulated. */
  swarm(n: number, shape: THREE.BufferGeometry, color: string | ((i: number) => string), place: (i: number, t: number, o: THREE.Object3D) => void, lit = true): this {
    const material = lit ? new THREE.MeshStandardMaterial({ roughness: 0.45, envMap: getStudio().env, envMapIntensity: 0.6 }) : new THREE.MeshBasicMaterial();
    const m = new THREE.InstancedMesh(shape, material, n);
    m.frustumCulled = false;
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) m.setColorAt(i, c.set(typeof color === 'string' ? color : color(i)));
    this.scene.add(m);
    this.trash.push(shape, material, m);
    const o = new THREE.Object3D();
    return this.tick((t) => {
      for (let i = 0; i < n; i++) {
        o.scale.setScalar(1);
        o.rotation.set(0, 0, 0);
        place(i, t, o);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    });
  }

  coins(from: [number, number, number], to: [number, number, number], start: number, n = 12, gap = 0.07): this {
    return this.swarm(n, new THREE.CylinderGeometry(0.085, 0.085, 0.03, 14).rotateX(Math.PI / 2), '#ffc83d', (i, t, o) => {
      const k = (t - start - i * gap) / 0.55;
      if (k <= 0 || k >= 1) return void o.scale.setScalar(0.0001);
      const j = (rand(i) - 0.5) * 0.22;
      o.position.set(from[0] + (to[0] - from[0]) * k + j * 0.5, from[1] + (to[1] - from[1]) * k + Math.sin(k * Math.PI) * (0.62 + j), from[2] + (to[2] - from[2]) * k + j);
      o.rotation.y = t * 11 + i;
    });
  }

  confetti(start: number, colors: readonly string[], n = 70): this {
    return this.swarm(n, new THREE.PlaneGeometry(0.075, 0.12), (i) => colors[i % colors.length], (i, t, o) => {
      const s = t - start - rand(i, 3) * 0.25;
      if (s <= 0) return void o.scale.setScalar(0.0001);
      const a = rand(i) * Math.PI * 2, r = (0.5 + rand(i, 1) * 1.7) * (1 - Math.exp(-s * 2.6));
      o.position.set(Math.cos(a) * r * 1.3, Math.max(0.02, 0.9 + (1 - Math.exp(-s * 4)) * (0.9 + rand(i, 2)) - s * s * 0.34 - s * 0.12), Math.sin(a) * r * 0.55 - 0.1);
      if (o.position.y > 0.03) o.rotation.set(t * (4 + rand(i, 4) * 5), t * 3 + i, i);
      else o.rotation.set(-Math.PI / 2, 0, i);
    }, false);
  }

  dust(at: [number, number, number], start: number, n = 9): this {
    return this.swarm(n, new THREE.IcosahedronGeometry(0.11, 1), '#fff4dc', (i, t, o) => {
      const k = (t - start) / 0.6;
      if (k <= 0 || k >= 1) return void o.scale.setScalar(0.0001);
      const a = (i / n) * Math.PI * 2;
      o.position.set(at[0] + Math.cos(a) * k * 0.6, at[1] + 0.06 + k * 0.16, at[2] + Math.sin(a) * k * 0.4);
      o.scale.setScalar(Math.sin(k * Math.PI) * (0.7 + rand(i) * 0.6));
    }, false);
  }

  update(dt: number): void {
    this.t += dt;
    for (let i = 0; i < this.cues.length; i++) if (this.t >= this.cues[i].at) { this.cues[i].run(); this.cues.splice(i--, 1); }
    this.actors.forEach((a) => a.update(dt));
    this.ticks.forEach((f) => f(this.t, dt));
  }

  dispose(): void {
    this.gone = true;
    this.actors.forEach((a) => a.dispose());
    this.trash.forEach((x) => x.dispose());
    this.scene.traverse((o) => { if (o instanceof THREE.DirectionalLight) o.dispose(); });
  }
}

/** A flag in the player's colour, waving by itself. */
function flag(d: Diorama, color: string): THREE.Group {
  const g = new THREE.Group();
  const k = new Kit();
  k.cyl(0.022, 0.026, 1.55, '#7a4a28', { at: [0, 0.775, 0] }, 8);
  k.ball(0.05, '#f7c33a', { at: [0, 1.58, 0] });
  g.add(d.prop(k));
  const cloth = new THREE.PlaneGeometry(0.72, 0.44, 10, 1).translate(0.36, 0, 0);
  const material = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
  const m = new THREE.Mesh(cloth, material);
  m.position.y = 1.3;
  m.castShadow = true;
  g.add(m);
  d.scene.add(g);
  const p = cloth.attributes.position;
  d.tick((t) => {
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 8 - t * 9) * 0.07 * (p.getX(i) / 0.72));
    p.needsUpdate = true;
    cloth.computeVertexNormals();
  });
  return g;
}

function palm(k: Kit, x: number, z: number, s = 1): void {
  k.group([x, 0, z], 0.6, s, () => {
    for (let i = 0; i < 6; i++) k.cyl(0.07 - i * 0.005, 0.08 - i * 0.005, 0.34, i % 2 ? '#a9764a' : '#936139', { at: [i * i * 0.013, 0.16 + i * 0.31, 0], rot: [0, 0, -i * 0.05] }, 8);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      k.ball(0.42, i % 2 ? '#3fae5c' : '#2f9850', { at: [0.4 + Math.cos(a) * 0.36, 1.98, Math.sin(a) * 0.36], rot: [0, -a, -0.42], scale: [1, 0.13, 0.3] }, 2);
    }
    for (const a of [0, 2, 4]) k.ball(0.08, '#7a4a28', { at: [0.36 + Math.cos(a) * 0.1, 1.82, Math.sin(a) * 0.1] });
  });
}

const PARTY = ['#ff5d8f', '#ffc83d', '#5ec8ff', '#7ddc6f', '#ffffff', '#b48bff'];

export function buildScene(spec: SceneSpec): Set3D {
  switch (spec.kind) {
    case 'hello': {
      const d = new Diorama(2.2, 2.55, 1.08);
      const hero = d.cast(spec.who.look, -3, 0, Math.PI / 2, 'run');
      d.tick((t) => { const k = ease(t / 0.42); hero.root.position.x = -3 + 3 * k; if (t > 0.34) hero.root.rotation.y = (Math.PI / 2) * (1 - ease((t - 0.34) / 0.16)); });
      return d.act(hero, 0.42, 'jump', 0.1);
    }

    case 'bought': {
      const d = new Diorama(3.5, 2.5, 0.98).ground('#8fd06a', '#b98552');
      d.picture(spec.picture, 1.25, [0.72, 0.72, -0.2], spec.who.color).rotation.y = -0.18;
      const hero = d.cast(spec.who.look, -0.62, 0.1, 0.5, 'plant');
      const f = flag(d, spec.who.color);
      d.tick((t) => {
        const down = ease((t - 0.35) / 0.18);
        f.position.set(-0.12, 0.85 * (1 - down), 0.5);
        f.rotation.z = Math.sin(Math.max(0, t - 0.53) * 26) * 0.1 * Math.exp(-Math.max(0, t - 0.53) * 5);
      });
      const k = new Kit();
      pine(k, [-1.7, 0, -0.35], 0.5, '#3a9a57');
      tree(k, [1.75, 0, -0.35], 0.5, '#5fb54c');
      d.prop(k);
      return d.dust([-0.12, 0, 0.5], 0.53).confetti(0.6, [spec.who.color, '#ffc83d', '#ffffff']).act(hero, 0.95, 'jump');
    }

    case 'declined': {
      const d = new Diorama(3.3, 2.2, 0.86).ground('#dcd2b8', '#b7a47f');
      const p = d.picture(spec.picture, 1.15, [0.72, 0.68, -0.25], '#c3b393');
      p.rotation.y = -0.2;
      const hero = d.cast(spec.who.look, -0.55, 0.1, 0.45, 'shrug');
      return d.tick((t) => { p.position.y = 0.68 - ease((t - 0.35) / 0.4) * 0.05; hero.root.rotation.y = 0.45 - ease((t - 0.45) / 0.3) * 0.7; });
    }

    case 'rent': {
      const d = new Diorama(3.7, 2.5, 0.98).ground('#8fd06a', '#b98552', 2.4);
      const pay = (PACE.rent * 0.4) / 1000;
      d.picture(spec.picture, 0.95, [0, 1.18, -0.6], spec.to.color);
      const post = new Kit();
      post.cyl(0.05, 0.06, 0.8, '#7a4a28', { at: [0, 0.36, -0.68] }, 8);
      d.prop(post);
      const home = new THREE.Mesh(building(spec.to.color, false), getStudio().props);
      home.position.set(1.72, 0, -0.35);
      home.scale.setScalar(1.35);
      home.castShadow = true;
      d.scene.add(home);
      const payer = d.cast(spec.from.look, -1.7, 0.16, Math.PI / 2, 'walk');
      const owner = d.cast(spec.to.look, 0.98, 0.16, -1.0, 'idle');
      d.tick((t) => { payer.root.position.x = -1.75 + 0.77 * clamp(t / 0.6); payer.root.rotation.y = Math.PI / 2 - ease((t - 0.55) / 0.2) * 0.55; });
      return d.act(payer, 0.6, 'give').act(owner, 0.45, 'take').coins([-0.55, 0.95, 0.35], [0.62, 0.95, 0.35], pay, 13)
        .act(payer, pay + 0.75, 'sad').act(owner, pay + 0.85, 'jump');
    }

    case 'tax': {
      const d = new Diorama(3.7, 2.5, 0.98).ground('#d9d2c2', '#a89d86', 2.4);
      const k = new Kit();
      k.box(2.2, 0.12, 0.6, '#efe6d2', { at: [0.55, 0.06, -0.75] });
      k.box(1.9, 1.3, 0.3, '#e4d8bd', { at: [0.55, 0.75, -0.95] });
      for (let i = 0; i < 5; i++) k.cyl(0.085, 0.1, 1.2, '#fffaf0', { at: [-0.25 + i * 0.4, 0.72, -0.62] }, 12);
      k.box(2.1, 0.14, 0.55, '#fffaf0', { at: [0.55, 1.4, -0.78] });
      k.add(new THREE.CylinderGeometry(0.62, 0.62, 0.42, 3, 1), '#efe6d2', { at: [0.55, 1.6, -0.78], rot: [Math.PI / 2, 0, 0], scale: [1.75, 1, 0.5] });
      k.cyl(0.12, 0.12, 0.05, '#ffc83d', { at: [0.55, 1.58, -0.54], rot: [Math.PI / 2, 0, 0] }, 16);
      k.box(0.6, 0.34, 0.4, '#9a5f33', { at: [0.42, 0.17, 0.5] });
      k.box(0.64, 0.06, 0.44, '#f2b632', { at: [0.42, 0.33, 0.5] });
      k.box(0.32, 0.03, 0.08, '#3a2415', { at: [0.42, 0.365, 0.5] });
      d.prop(k);
      const pay = (PACE.tax * 0.4) / 1000;
      const payer = d.cast(spec.from.look, -1.75, 0.2, Math.PI / 2, 'walk');
      const officer = d.cast(OFFICER, 1.2, 0.05, -0.75, 'idle');
      d.tick((t) => { payer.root.position.x = -1.75 + 0.95 * clamp(t / 0.55); payer.root.rotation.y = Math.PI / 2 - ease((t - 0.5) / 0.2) * 0.5; });
      return d.act(payer, 0.55, 'give').coins([-0.35, 0.95, 0.4], [0.42, 0.4, 0.5], pay, 12).act(officer, pay + 0.35, 'bow').act(payer, pay + 0.7, 'sad');
    }

    case 'card': {
      const d = new Diorama(2.9, 2.5, 1.05).ground(spec.mood === 'good' ? '#ffd976' : '#b9a7c9', spec.mood === 'good' ? '#d79a35' : '#7f6d92', 1.9, 1);
      const hero = d.cast(spec.who.look, -0.72, 0, 0.55, 'card');
      const card = d.picture(spec.art, 1.2, [0.62, 1.05, 0.05], spec.mood === 'good' ? '#f2a51f' : '#8a5fb8');
      d.tick((t) => {
        const k = pop(t / 0.5);
        card.scale.setScalar(Math.max(0.001, k));
        card.rotation.y = (1 - clamp(t / 0.5)) * 5 - 0.16 + Math.sin(t * 1.8) * 0.07;
        card.position.y = 1.05 + Math.sin(t * 2.2) * 0.035;
      });
      return spec.mood === 'good' ? d.act(hero, 0.75, 'jump').confetti(0.75, PARTY, 50) : d.act(hero, 0.7, 'shock').act(hero, 1.9, 'sad');
    }

    case 'jail': {
      const d = new Diorama(3.7, 2.5, 0.92);
      const sea = new Kit();
      sea.cyl(1, 1, 0.12, '#43bccb', { at: [0, -0.16, 0], scale: [2.6, 1, 1.45] }, 48);
      sea.cyl(1, 1, 0.04, '#9be4e4', { at: [-0.35, -0.095, 0], scale: [1.6, 1, 0.95] }, 40);
      sea.cyl(1, 0.9, 0.2, '#2795a8', { at: [0, -0.32, 0], scale: [2.6, 1, 1.45] }, 48);
      d.prop(sea);
      const land = new Kit();
      land.ball(1, '#f6dc9c', { at: [-0.35, -0.14, 0], scale: [1.35, 0.2, 0.78] }, 3);
      palm(land, -1.15, -0.25, 1.05);
      land.ball(0.16, '#a59b8c', { at: [0.55, 0.0, 0.3], scale: [1.2, 0.8, 1] });
      land.ball(0.1, '#bdb3a3', { at: [0.72, -0.02, 0.18] });
      d.prop(land);
      if (spec.mode === 'out') {
        const hero = d.cast(spec.who.look, -0.3, 0.1, 0.4, 'jump');
        const boat = new Kit();
        junk(boat, spec.who.color);
        const b = d.prop(boat, [3.4, -0.1, 0.3]);
        d.tick((t) => {
          b.position.x = 3.4 - 2.1 * ease(t / 0.7) + 1.5 * Math.max(0, t - 1.1) ** 1.6;
          b.position.y = -0.1 + Math.sin(t * 5) * 0.02;
          b.rotation.set(0, t < 1.0 ? Math.PI : 0, Math.sin(t * 4) * 0.04);
          const k = clamp((t - 0.72) / 0.34);
          if (t > 0.72) hero.root.position.set(-0.3 + (b.position.x + 0.05 + 0.3) * k, 0.2 * k + Math.sin(k * Math.PI) * 0.5, 0.1 + 0.42 * k);
          hero.root.rotation.y = 0.4 + ease((t - 0.7) / 0.3) * 0.5;
        });
        return d.act(hero, 1.1, 'wave');
      }
      const hero = d.cast(spec.who.look, 0.05, 0.12, 0.15, spec.mode === 'in' ? 'shock' : spec.mode === 'fail' ? 'shrug' : 'idle');
      if (spec.mode === 'in') {
        const copter = vehicle('chopper', spec.who.color);
        copter.group.scale.setScalar(0.62);
        copter.group.traverse((o) => { if (o instanceof THREE.Mesh) o.material = getStudio().props; });
        d.scene.add(copter.group);
        d.tick((t) => { copter.group.position.set(0.1 + 1.6 * Math.max(0, t - 0.1) ** 1.7, 1.95 + t * 0.35, -0.7); copter.group.rotation.set(0.12, 1.2, 0); copter.spin(t); hero.root.position.y = 0.9 * (1 - ease(t / 0.3)); });
        d.dust([0.05, 0, 0.12], 0.3).act(hero, 1.2, 'sad');
      }
      return d;
    }

    case 'build': {
      const d = new Diorama(3.5, 2.6, 1.05).ground('#8fd06a', '#b98552');
      const hotel = spec.level === 5 || (spec.sold && spec.level === 4);
      const shown = hotel ? 1 : spec.sold ? spec.level + 1 : spec.level;
      const hero = d.cast(spec.who.look, -1.0, 0.25, 0.95, spec.sold ? 'sad' : 'hammer');
      const paint = getStudio().props;
      for (let i = 0; i < shown; i++) {
        const m = new THREE.Mesh(building(spec.who.color, hotel), paint);
        const size = hotel ? 0.92 : 1.5;
        m.position.set(hotel ? 0.55 : -0.05 + (i % 2) * 0.95 + (i > 1 ? 0.25 : 0), 0, hotel ? -0.1 : i > 1 ? 0.35 : -0.45);
        m.castShadow = m.receiveShadow = true;
        m.scale.setScalar(size);
        d.scene.add(m);
        if (i !== shown - 1) continue;
        d.tick((t) => {
          if (spec.sold) return void m.scale.setScalar(Math.max(0.001, size * (1 - ease((t - 0.5) / 0.35))));
          // Rises a third with every blow of the hammer.
          const k = [0.27, 0.65, 1.04].reduce((n, at) => n + pop((t - at) / 0.22) / 3, 0);
          m.scale.set(size * (0.7 + 0.3 * Math.min(1, k * 1.4)), Math.max(0.001, size * k), size * (0.7 + 0.3 * Math.min(1, k * 1.4)));
        });
        const p: [number, number, number] = [m.position.x, 0, m.position.z + 0.2];
        if (spec.sold) d.dust(p, 0.55, 12).coins([p[0], 0.6, p[2]], [-0.75, 0.9, 0.4], 0.75, 9);
        else d.dust(p, 0.27).dust(p, 0.65).dust(p, 1.04, 12);
      }
      if (!spec.sold) {
        const tool = new Kit();
        tool.cyl(0.022, 0.022, 0.4, '#8a5a34', { at: [0, 0, 0.16], rot: [Math.PI / 2, 0, 0] }, 8);
        tool.box(0.1, 0.24, 0.11, '#6d7482', { at: [0, 0, 0.36] });
        const h = mesh(tool);
        h.position.set(0, -0.28, 0.02);
        hero.bones.foreR.add(h);
        d.at(1.35, () => { h.visible = false; hero.play('jump'); }).confetti(1.1, [spec.who.color, '#ffc83d', '#ffffff'], 45);
      }
      return d;
    }

    case 'festival': {
      const d = new Diorama(3.9, 2.7, 1.12).ground('#7a4fb0', '#4b2f7d', 2.5);
      d.cast(spec.who.look, 0, 0.35, 0, 'dance');
      d.cast('token-21', -1.15, -0.1, 0.35, 'disco', 0.94);
      d.cast('token-14', 1.15, -0.1, -0.35, 'disco', 0.94);
      const k = new Kit();
      for (const x of [-2.1, 2.1]) k.cyl(0.035, 0.045, 2.35, '#d9b36c', { at: [x, 1.17, -0.55] }, 8);
      d.prop(k);
      const colors = ['#ff5d5d', '#ffc83d', '#5ec8ff', '#7ddc6f', '#ff8ad0'];
      d.swarm(9, new THREE.SphereGeometry(0.13, 14, 10).scale(1, 1.2, 1), (i) => colors[i % 5], (i, t, o) => { const u = i / 8; o.position.set(-2.1 + 4.2 * u, 2.32 - Math.sin(u * Math.PI) * 0.42, -0.55); o.rotation.z = Math.sin(t * 2.4 + i) * 0.16; }, false);
      return d.swarm(96, new THREE.SphereGeometry(0.035, 6, 5), (i) => PARTY[Math.floor(i / 24) % 6], (i, t, o) => {
        const burst = Math.floor(i / 24), s = (t - 0.15 - burst * 0.5) % 2.0;
        if (s <= 0 || s > 0.95) return void o.scale.setScalar(0.0001);
        const a = rand(i) * Math.PI * 2, b = Math.acos(rand(i, 1) * 2 - 1), r = 0.75 * (1 - Math.exp(-s * 4.5));
        o.position.set([-1.3, 1.25, -0.2, 0.9][burst] + Math.sin(b) * Math.cos(a) * r, [2.15, 2.3, 2.4, 1.9][burst] + Math.cos(b) * r - s * s * 0.3, -1.1);
        o.scale.setScalar(1.25 * (1 - s / 0.95) + 0.1);
      }, false);
    }

    case 'auction': {
      const d = new Diorama(3.8, 2.95, 1.2).ground('#c9473f', '#8a2a26', 2.4);
      d.picture(spec.picture, 1.0, [spec.who ? 1.05 : 0, spec.who ? 0.7 : 0.75, 0.05], spec.who?.color ?? '#c3b393').rotation.y = spec.who ? -0.25 : 0;
      if (spec.who) {
        const k = new Kit();
        k.cyl(0.52, 0.58, 0.26, '#f7c33a', { at: [-0.05, 0.13, 0] }, 28);
        k.cyl(0.54, 0.54, 0.05, '#fff0bd', { at: [-0.05, 0.27, 0] }, 28);
        d.prop(k);
        const hero = d.cast(spec.who.look, -0.05, 0, 0.05, 'jump');
        hero.root.position.y = 0.295;
        d.act(hero, 1.25, 'flex').confetti(0.1, [spec.who.color, '#ffc83d', '#ffffff']);
      }
      const spots = spec.who ? [-1.25, -1.95, 1.95] : [-1.2, 1.2, -1.95];
      spec.others.slice(0, 3).forEach((o, i) => d.cast(o.look, spots[i], -0.3 - (i % 2) * 0.15, spots[i] < 0 ? 0.7 : -0.7, spec.who ? 'clap' : 'shrug', 0.9));
      return d;
    }

    case 'trade': {
      const d = new Diorama(3.2, 2.2, 0.88).ground(spec.accepted ? '#8fd06a' : '#dcd2b8', spec.accepted ? '#b98552' : '#b7a47f', 2);
      const a = d.cast(spec.a.look, -1.5, 0, Math.PI / 2, 'walk');
      const b = d.cast(spec.b.look, 1.5, 0, -Math.PI / 2, 'walk');
      const gap = spec.accepted ? 0.52 : 0.66;
      d.tick((t) => { const k = clamp(t / 0.45); a.root.position.x = -1.5 + (1.5 - gap) * k; b.root.position.x = 1.5 - (1.5 - gap) * k; const turn = spec.accepted ? 0.25 : 0.35; a.root.rotation.y = Math.PI / 2 - ease((t - 0.4) / 0.2) * turn; b.root.rotation.y = -Math.PI / 2 + ease((t - 0.4) / 0.2) * turn; });
      return spec.accepted
        ? d.act(a, 0.45, 'shake').act(b, 0.45, 'shake').confetti(0.85, [spec.a.color, spec.b.color, '#ffffff'], 40)
        : d.act(a, 0.45, 'give').act(b, 0.5, 'refuse').act(a, 1.15, 'sad');
    }

    case 'debt': {
      const d = new Diorama(3.2, 2.2, 0.9).ground('#e6c9a6', '#b08a5e', 1.9);
      const hero = d.cast(spec.who.look, 0, 0, 0, 'shock');
      return d.act(hero, 1.1, 'sad').swarm(16, new THREE.BoxGeometry(0.26, 0.34, 0.012), (i) => (i % 3 ? '#fffaf0' : '#f7a79f'), (i, t, o) => {
        const side = i % 2 ? 1 : -1, k = Math.max(0, t - i * 0.06), y = 2.4 - k * 1.5;
        const x = side * (0.55 + rand(i) * 0.95) + Math.sin(t * 3 + i) * 0.12;
        o.position.set(x, Math.max(0.012 + i * 0.004, y), (rand(i, 1) - 0.5) * 0.9);
        if (y > 0.02) o.rotation.set(Math.sin(t * 4 + i) * 0.7, i, Math.cos(t * 3 + i) * 0.6);
        else o.rotation.set(Math.PI / 2, 0, i);
      });
    }

    case 'bankrupt': {
      const d = new Diorama(3.4, 2.6, 1.08).ground('#8d97a3', '#626c79', 2);
      const hero = d.cast(spec.who.look, 0, 0.1, 0, 'shock');
      const cloud = new Kit();
      ([[0, 0, 0.42], [-0.45, -0.04, 0.31], [0.46, -0.03, 0.33], [0.18, 0.18, 0.32], [-0.2, 0.14, 0.3]] as const).forEach(([x, y, r]) => cloud.ball(r, '#5f6b7b', { at: [x, y, 0], scale: [1, 0.8, 0.8] }, 2));
      const c = d.prop(cloud);
      const chest = new Kit();
      chest.box(0.52, 0.36, 0.2, '#8a5230', { at: [0.95, 0.18, 0.15], rot: [0, -0.4, 0] });
      chest.box(0.54, 0.05, 0.22, '#5d3820', { at: [0.95, 0.2, 0.15], rot: [0, -0.4, 0] });
      chest.add(new THREE.TorusGeometry(0.08, 0.018, 6, 14, Math.PI), '#5d3820', { at: [0.95, 0.36, 0.15], rot: [0, -0.4, 0] });
      d.prop(chest);
      d.tick((t) => { const k = ease((t - 0.7) / 0.6); c.position.set(-2.6 + 2.6 * k, 2.12 + Math.sin(t * 2) * 0.03, 0.05); });
      // The last coins fly away on their own.
      d.swarm(10, new THREE.CylinderGeometry(0.085, 0.085, 0.03, 14).rotateX(Math.PI / 2), '#ffc83d', (i, t, o) => {
        const s = t - i * 0.07;
        if (s <= 0 || s > 1.4) return void o.scale.setScalar(0.0001);
        o.position.set((rand(i) - 0.5) * 0.8 + s * (i % 2 ? 1.1 : -1.1), 0.9 + s * 1.5, 0.4);
        o.rotation.y = t * 9 + i;
      });
      return d.act(hero, 1.0, 'cry', 0.3).swarm(60, new THREE.BoxGeometry(0.014, 0.17, 0.014), '#a9d4f0', (i, t, o) => {
        if (t < 1.25) return void o.scale.setScalar(0.0001);
        o.position.set((rand(i) - 0.5) * 1.5, 1.95 - ((t * 2.6 + rand(i, 1) * 2) % 1.95), (rand(i, 2) - 0.5) * 0.8);
      }, false);
    }

    case 'lineup': {
      const n = spec.who.length;
      const d = new Diorama(Math.max(2.6, n * 0.98), 2.8, 1.02);
      const k = new Kit();
      const place = (i: number) => (i - (n - 1) / 2) * 0.98;
      spec.who.forEach((r, i) => k.cyl(0.42, 0.45, 0.08, r.color, { at: [place(i), -0.04, 0] }, 32));
      d.prop(k);
      spec.who.forEach((r, i) => {
        const start = 0.3 + i * 0.4;
        const c = d.cast(r.look, place(i), 0, 0);
        d.tick((t) => { const s = pop((t - start) / 0.35); c.root.scale.setScalar(Math.max(0.001, s)); c.root.position.y = Math.sin(clamp((t - start) / 0.45) * Math.PI) * 0.35; });
        d.act(c, start, (['wave', 'jump', 'flex', 'dance'] as const)[i % 4]).act(c, start + 1.5, 'idle').act(c, 0.5 + n * 0.4 + 0.7, 'jump');
      });
      return d;
    }

    case 'podium': {
      const d = new Diorama(3.7, 3.2, 1.42).ground('#ffd976', '#d79a35', 2.3);
      const steps = [[0, 0.62, '#f7c33a'], [-1.08, 0.4, '#c7ced8'], [1.08, 0.24, '#d8935a']] as const;
      const k = new Kit();
      spec.ranks.slice(0, 3).forEach((_, i) => { const [x, h, c] = steps[i]; k.box(1.02, h, 0.85, c, { at: [x, h / 2, 0] }); k.box(1.06, 0.05, 0.89, '#fffaf0', { at: [x, h, 0] }); });
      d.prop(k);
      spec.ranks.slice(0, 3).forEach((r, i) => {
        const c = d.cast(r.look, steps[i][0], 0.02, 0, i === 0 ? 'jump' : 'clap', i === 0 ? 1 : 0.92);
        c.root.position.y = steps[i][1] + 0.025;
        if (i === 0) for (let n = 0; n < 40; n++) d.act(c, 2.6 + n * 5, 'dance').act(c, 5.6 + n * 5, 'flex').act(c, 6.6 + n * 5, 'jump');
      });
      return d.swarm(90, new THREE.PlaneGeometry(0.075, 0.12), (i) => PARTY[i % 6], (i, t, o) => {
        o.position.set((rand(i) - 0.5) * 5, 3.1 - ((t * (0.55 + rand(i, 1) * 0.5) + rand(i, 2) * 3.2) % 3.2), (rand(i, 3) - 0.6) * 1.8);
        o.rotation.set(t * 3 + i, t * 2 + i, 0);
      }, false);
    }
  }
}

/** One character on a turntable, for the wardrobe and the title screen. */
export class Showroom implements Set3D {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
  readonly who: Character;
  /** Turn asked for by dragging. */
  yaw = 0.25;
  private readonly from = { y: 0.93, d: 5.6, x: 0 };
  private to = { y: 0.93, d: 5.6, x: 0 };
  private aspect = 1;
  private hand = false;

  constructor(look: string, disc = '#fffaf0') {
    getStudio().lights(this.scene, 1.6);
    this.who = new Character(look, getStudio().material);
    const k = new Kit();
    k.cyl(0.5, 0.52, 0.08, disc, { at: [0, -0.04, 0] }, 48);
    k.cyl(0.52, 0.48, 0.07, '#e4d2b2', { at: [0, -0.115, 0] }, 48);
    this.scene.add(this.who.root, mesh(k));
    this.who.emote('wave', 1.6);
  }

  /** Moves the camera to the part of the body being dressed. */
  look(part: 'all' | 'head' | 'top' | 'legs' | 'feet' | 'hand' | 'back'): void {
    this.to = { all: { y: 0.95, d: 5.7, x: 0 }, head: { y: 1.27, d: 4.4, x: 0 }, top: { y: 0.8, d: 3.4, x: 0 }, legs: { y: 0.4, d: 3, x: 0 }, feet: { y: 0.18, d: 2.7, x: 0 }, hand: { y: 1, d: 1.5, x: 0.2 }, back: { y: 0.92, d: 4, x: 0 } }[part];
    this.yaw = part === 'hand' ? 0.1 : part === 'back' ? 0.55 : part === 'feet' ? 0.6 : 0.25;
    this.hand = part === 'hand';
    this.who.play(this.hand ? 'showHand' : 'idle', 0.25, false);
  }

  resize(aspect: number): void { this.aspect = aspect; this.aim(); }

  private aim(): void {
    const { y, x } = this.from, d = this.from.d * Math.max(1, 0.5 / this.aspect);
    this.camera.position.set(x, y + d * 0.09, d);
    this.camera.lookAt(x, y, 0);
  }

  update(dt: number): void {
    const k = 1 - Math.exp(-dt * 7);
    for (const key of ['x', 'y', 'd'] as const) this.from[key] += (this.to[key] - this.from[key]) * k;
    this.who.root.rotation.y += (this.yaw - this.who.root.rotation.y) * k;
    this.who.update(dt);
    if (this.hand) { const p = this.who.bones.handL.getWorldPosition(new THREE.Vector3()); this.to.x = p.x; this.to.y = p.y + 0.02; }
    this.aim();
  }

  dispose(): void {
    this.who.dispose();
    this.scene.traverse((o) => { if (o instanceof THREE.DirectionalLight) o.dispose(); if (o instanceof THREE.Mesh && !(o instanceof THREE.SkinnedMesh)) o.geometry.dispose(); });
  }
}
