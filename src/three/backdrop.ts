import * as THREE from 'three';
import type { PlaceId } from '../game/places';
import { Ground, GroundColors, GroundKind } from './ground';
import { junk, karst, Kit, mesh, paint, pine, tree } from './kit';
import {
  bamboo, blades, buffalo, bush, car, elephant, farmer, farmhouse, fishingBoat, haystack, hut, island, jungleRock, mound, palm, peak, raft,
  riverBoat, rongHouse, skyscraper, stiltHouse, sunflowers, terraces, townHouse, turbine, umbrella, Vec,
} from './sights';

export interface BackdropTheme { sea: string; shallow: string; rock: string; leaf: string; table: boolean; night: boolean }

/** Everything is laid out around the small board, whose corners are this far from the middle, and grows with bigger boards. */
const R = 14.85;

interface Look { kind: GroundKind; day: GroundColors; night: GroundColors; bank?: number }
const LOOKS: Record<Exclude<PlaceId, 'halong'>, Look> = {
  phuquoc: { kind: 'water', day: { far: '#1fa6c9', near: '#a4f0e2' }, night: { far: '#0f3557', near: '#3a86a0' } },
  kebang: {
    kind: 'water', bank: 7.6,
    day: { far: '#1f8f7d', near: '#7fd9b8', a: '#4c8f4a', b: '#6bab54', c: '#d8cda0' },
    night: { far: '#123f48', near: '#2f7a78', a: '#24503f', b: '#2f6148', c: '#6f7468' },
  },
  bangioc: {
    kind: 'water', bank: 7.6,
    day: { far: '#2fa89c', near: '#a5ecdc', a: '#6fb14f', b: '#8cc65c', c: '#b9b290' },
    night: { far: '#174a58', near: '#3c8890', a: '#2d5c44', b: '#3a6d4c', c: '#66706a' },
  },
  city: {
    kind: 'city',
    day: { far: '#c2c9cb', near: '#d9d6cc', a: '#6d7780', b: '#97c777', c: '#fff6dc' },
    night: { far: '#1e2740', near: '#4a5272', a: '#2a3148', b: '#335b52', c: '#ffdf94' },
  },
  countryside: {
    kind: 'fields',
    day: { far: '#a9cf6a', near: '#c9b27c', a: '#8fcb55', b: '#a9d95f', c: '#efcf5a' },
    night: { far: '#22403f', near: '#5a5a58', a: '#2f5f4a', b: '#3b6d4d', c: '#7b7648' },
  },
  hills: {
    kind: 'meadow',
    day: { far: '#9cc9a0', near: '#a7d07a', a: '#7fbb5a', b: '#97cd68', c: '#b9df83' },
    night: { far: '#1f3a48', near: '#3f6655', a: '#2a5546', b: '#35654d', c: '#4b7d5a' },
  },
  highland: {
    kind: 'plateau',
    day: { far: '#c9a27c', near: '#b98a5c', a: '#b5633e', b: '#8fbc58', c: '#3f8a4a' },
    night: { far: '#33303f', near: '#5b4a4a', a: '#5a3a3c', b: '#38604a', c: '#23503f' },
  },
};

type Boat = { mesh: THREE.Mesh; a: number; r: number; v: number };
type Mover = (dt: number, time: number) => void;

function seeded(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

/** The world around the board: its ground, sights and whatever moves there. */
export class Backdrop {
  readonly group = new THREE.Group();
  /** Whether there is water around the board for a boat to sail on. */
  readonly sea: boolean;
  readonly color: string;
  private readonly ground: Ground;
  private readonly boats: Boat[] = [];
  /** On a river boats keep to the middle of the water, which follows the board's outline. */
  private readonly river: boolean;
  private readonly movers: Mover[] = [];
  private readonly falls: THREE.ShaderMaterial[] = [];
  /** Models, in units of the small board. */
  private readonly props = new THREE.Group();
  private readonly k = new Kit();
  private readonly shadows = new Kit();
  private shaded = false;
  private readonly night: boolean;
  private readonly haze: (color: string, amount?: number) => string;

  /** `half` is half the board, `turn` its rotation. `sailing` puts more junks on the bay. */
  constructor(place: PlaceId, theme: BackdropTheme, half: number, private readonly turn: number, sailing: boolean) {
    const f = (half * Math.SQRT2) / R;
    this.night = theme.night;
    const look = place === 'halong' ? null : LOOKS[place];
    const colors: GroundColors = look && !theme.table ? look[theme.night ? 'night' : 'day'] : { far: theme.sea, near: theme.shallow };
    const kind = theme.table ? 'table' : look?.kind ?? 'water';
    this.ground = new Ground(kind, colors, half, turn, f, look?.bank);
    this.group.add(this.ground.mesh, this.props);
    this.sea = kind === 'water';
    this.river = this.sea && Boolean(look?.bank);
    this.color = colors.far;
    this.props.scale.setScalar(f);
    this.props.position.y = -0.75;
    // Distant things fade towards the colour of the ground, so the board stands out.
    this.haze = (c, amount = 0.16) => {
      const x = new THREE.Color(c);
      if (theme.night && place !== 'halong') x.lerp(new THREE.Color('#1c2748'), 0.42);
      return `#${x.lerp(new THREE.Color(colors.far), amount).getHexString()}`;
    };
    if (theme.table) return;
    if (place === 'halong') this.halong(theme, sailing);
    else this[place]();
    const m = mesh(this.k, false);
    this.props.add(m);
    if (this.shaded) {
      const s = new THREE.Mesh(this.shadows.geometry(), new THREE.MeshBasicMaterial({ color: '#10202a', transparent: true, opacity: theme.night ? 0.26 : 0.17, depthWrite: false }));
      this.props.add(s);
    }
  }

  // ---- helpers ------------------------------------------------------------------------------------

  /** A place given in board radii: 1 is the distance of the board's corners, -z is away from the viewer. */
  private at(x: number, z: number, y = 0): Vec { return [x * R, y, z * R]; }

  private blob([x, , z]: Vec, r: number, stretch = 1): void {
    this.shaded = true;
    this.shadows.cyl(r, r, 0.02, '#000000', { at: [x + r * 0.22, 0.03, z + r * 0.05], scale: [stretch, 1, 0.8] }, 14);
  }

  /** Random places clear of the board and of what already stands there. Tall things go to the back. */
  private scatter(seed: number, count: number, gap: number, box: [number, number, number, number], taken: Vec[], each: (at: Vec, r: () => number) => void): void {
    const r = seeded(seed);
    for (let i = 0, tries = 0; i < count && tries < count * 30; tries++) {
      const at: Vec = [(box[0] + r() * (box[1] - box[0])) * R, 0, (box[2] + r() * (box[3] - box[2])) * R];
      if (Math.abs(at[0]) + Math.abs(at[2]) < R * 1.08 + gap * 1.42) continue;
      if (taken.some((t) => Math.hypot(t[0] - at[0], t[2] - at[2]) < gap + t[1])) continue;
      taken.push([at[0], gap, at[2]]);
      each(at, r);
      i++;
    }
  }

  private sail(draw: (k: Kit) => void, r: number, a: number, v: number, scale = 1.25): void {
    const k = new Kit();
    draw(k);
    const boat = mesh(k, false);
    boat.scale.setScalar(scale);
    this.props.add(boat);
    this.boats.push({ mesh: boat, a, r: r * R, v });
  }

  /** Low banks of mist that drift sideways. */
  private mist(spots: readonly [number, number, number, number][], opacity: number): void {
    const paintIt = new THREE.MeshBasicMaterial({ color: this.night ? '#8fa3c8' : '#ffffff', transparent: true, opacity, depthWrite: false });
    spots.forEach(([x, y, z, size], i) => {
      const k = new Kit();
      [[0, 0, 1.5], [1.7, -0.1, 1.1], [-1.8, -0.05, 1.2], [3, -0.15, 0.7], [-3.1, -0.15, 0.7]].forEach(([dx, dy, r]) => k.ball(r, '#ffffff', { at: [dx, dy, 0], scale: [1.5, 0.3, 0.7] }, 2));
      const m = new THREE.Mesh(k.geometry(), paintIt);
      m.scale.setScalar(size);
      const at = this.at(x, z, y);
      m.position.set(...at);
      this.props.add(m);
      this.movers.push((_dt, time) => { m.position.x = at[0] + Math.sin(time * 0.06 + i * 1.9) * 2.2; });
    });
  }

  // ---- places -------------------------------------------------------------------------------------

  private halong(theme: BackdropTheme, sailing: boolean): void {
    const spots: [number, number, number][] = [[-1.02, -0.8, 1.7], [-1.3, -0.52, 1.15], [1.08, -0.78, 1.6], [1.36, -0.46, 1.1]];
    spots.forEach(([x, z, s], i) => karst(this.k, this.at(x, z), s, i * 1.7, this.haze(theme.rock, 0.34), this.haze(theme.leaf, 0.34)));
    const fleet: [string, number, number, number][] = [['#c8442f', 1.24, 0.2, 0.01], ['#f6ead0', 1.34, 2.7, 0.009]];
    // Sailing waters: maps with a bay or an island get a whole fleet.
    if (sailing) fleet.push(['#d9653a', 1.46, 5.35, 0.008], ['#f2c14e', 1.4, 1.4, 0.009], ['#c8442f', 1.58, 4, 0.006]);
    fleet.forEach(([sail, r, a, v]) => this.sail((k) => junk(k, sail), r, a, v));
  }

  private phuquoc(): void {
    const { k, haze } = this;
    const sand = haze('#f6e3b0', 0.05), green = haze('#5fb35a');
    [[-1.34, -0.62, 3.1], [1.38, -0.68, 3.3], [-1.62, 0.5, 2.2], [1.68, 0.42, 2]].forEach(([x, z, r], i) => {
      const p = this.at(x, z);
      island(k, p, r, sand, green);
      const on = (dx: number, dz: number): Vec => [p[0] + dx * r, 0.16, p[2] + dz * r];
      palm(k, on(-0.45, 0.1), 1.05, 0.25);
      palm(k, on(0.05, -0.35), 1.2, -0.2);
      palm(k, on(0.62, -0.12), 0.95, 0.3);
      if (i < 2) {
        hut(k, on(-0.05, 0.12), 0.2, 1, haze('#d2a45c'), haze('#b37a4a'));
        palm(k, on(-0.95, -0.1), 0.9, -0.3);
      }
      umbrella(k, on(0.45, 0.5), i % 2 ? '#e8483c' : '#ffb52e');
      umbrella(k, on(-0.55, 0.55), i % 2 ? '#3e8ed0' : '#e8483c');
    });
    // Coral and rocks showing through the shallows.
    this.scatter(5, 16, 0.7, [-2, 2, -1.5, 1.3], [], (p, r) => k.ball(0.35 + r() * 0.4, haze(r() < 0.5 ? '#8f8a80' : '#b7a48c'), { at: [p[0], 0, p[2]], scale: [1.3, 0.55, 1] }));
    // The sea-crossing cable car.
    const y = 5.4, z = -1.42 * R, half = 2.3 * R;
    for (const x of [-1.05, 1.05]) {
      const p = this.at(x, -1.42);
      k.cyl(0.9, 1.1, 0.5, haze('#cfcabc'), { at: [p[0], 0.1, p[2]] }, 12);
      for (const d of [-0.28, 0.28]) k.cyl(0.07, 0.12, y, haze('#f0f3f5'), { at: [p[0] + d, y / 2, p[2]], rot: [0, 0, d * 0.09] }, 6);
      k.box(1.1, 0.14, 0.9, haze('#d94a3a'), { at: [p[0], y, p[2]] });
    }
    for (const dz of [-0.3, 0.3]) k.box(half * 2, 0.03, 0.03, haze('#55636b'), { at: [0, y + 0.12, z + dz] });
    ['#e8483c', '#ffcf4a', '#3e8ed0', '#4bb36b', '#ff8fb1', '#f6f8fa'].forEach((color, i) => {
      const c = new Kit();
      c.box(0.03, 0.5, 0.03, '#55636b', { at: [0, -0.2, 0] });
      c.box(0.62, 0.42, 0.46, color, { at: [0, -0.64, 0] });
      c.box(0.64, 0.18, 0.48, '#bfe6f2', { at: [0, -0.6, 0] });
      const cabin = mesh(c, false), way = i % 2 ? 1 : -1;
      this.props.add(cabin);
      this.movers.push((_dt, time) => cabin.position.set((((i / 6 + time * 0.012) % 1) * 2 - 1) * half * way, y + 0.1, z + way * 0.3));
    });
    ([['#2f7fc4', '#ffcf4a', 1.24, 0.4, 0.012], ['#d8463a', '#fff3dc', 1.42, 2.8, 0.009], ['#2f9e76', '#ffcf4a', 1.5, 4.9, 0.01], ['#2f7fc4', '#e8483c', 1.62, 1.6, 0.008]] as const)
      .forEach(([hull, stripe, r, a, v]) => this.sail((b) => fishingBoat(b, hull, stripe), r, a, v, 1.2));
  }

  private kebang(): void {
    const { k, haze } = this;
    const rock = haze('#8f9a90'), greens = ['#3c8a4a', '#57a350', '#2f7743'].map((c) => haze(c));
    const taken: Vec[] = [];
    ([[-1.2, -0.92, 1.55, true], [1.24, -0.9, 1.5, false], [-1.72, -0.5, 1.35, false], [1.74, -0.42, 1.3, false], [-0.55, -1.62, 1.6, false], [0.62, -1.6, 1.7, false], [-2.05, -1.1, 1.8, false], [2.05, -1.05, 1.8, false], [-1.3, -1.75, 1.9, false], [1.4, -1.75, 1.9, false]] as const).forEach(([x, z, s, cave], i) => {
      const p = this.at(x, z);
      jungleRock(k, p, s, i + 1, rock, greens, cave);
      taken.push([p[0], 2.1 * s, p[2]]);
    });
    // Jungle on both banks, lower towards the viewer.
    this.scatter(11, 46, 0.8, [-2.2, 2.2, -1.7, 1.5], taken, (p, r) => {
      if (Math.abs(p[0]) + Math.abs(p[2]) < R * 1.72) return;
      if (p[2] > 0.3 * R || r() < 0.4) bush(k, p, 0.9 + r() * 0.6, greens[Math.floor(r() * 3)]);
      else if (r() < 0.35) palm(k, p, 0.8, 0.15);
      else tree(k, p, 1.2 + r() * 0.8, greens[Math.floor(r() * 3)]);
    });
    this.mist([[-1.2, 2.6, -0.7, 1], [1.3, 3, -0.72, 1.1], [0, 4.2, -1.45, 1.4]], this.night ? 0.16 : 0.34);
    ([['#2f7fc4', 1.2, 0.5, 0.012], ['#e0683a', 1.24, 2.9, 0.01], ['#2f7fc4', 1.22, 4.6, 0.011]] as const).forEach(([roof, r, a, v]) => this.sail((b) => riverBoat(b, roof), r, a, v, 0.95));
  }

  private bangioc(): void {
    const { k, haze } = this;
    const rock = haze('#8c8470'), dark = haze('#6f6a5a'), greens = ['#5aa048', '#79b954', '#468a42'].map((c) => haze(c));
    const taken: Vec[] = [];
    // Two broad falls, each coming down in three steps.
    const curtain = (parent: THREE.Group, w: number, h: number, at: Vec) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.waterfall(w, h));
      m.position.set(...at);
      parent.add(m);
    };
    ([[-1.3, -0.86, 0.42, 1], [1.32, -0.86, -0.42, 1.05]] as const).forEach(([x, z, turn, s], n) => {
      const p = this.at(x, z), water = new THREE.Group();
      water.position.set(...p);
      water.rotation.y = turn;
      water.scale.setScalar(s);
      this.props.add(water);
      taken.push([p[0], 7, p[2]]);
      k.group(p, turn, s, () => {
        [[9.4, 1.5, 1.3], [8.2, 3.2, 0], [7, 5, -1.3]].forEach(([w, top, front], i) => {
          k.box(w, top, 2.6, i % 2 ? dark : rock, { at: [0, top / 2, front - 1.3] });
          for (let j = 0; j < 7; j++) {
            const u = (j / 6 - 0.5) * w;
            // Rocks between the streams, moss along the edge.
            k.ball(0.42 + ((j * 7 + i) % 3) * 0.12, j % 2 ? rock : dark, { at: [u, top * 0.55, front - 0.05], scale: [0.9, 1.6, 0.6] });
            if ((j + i + n) % 3 === 0) k.ball(0.55, greens[j % 3], { at: [u, top + 0.08, front - 0.3], scale: [1.2, 0.6, 0.8] });
          }
          for (const e of [-1, 1]) {
            k.cyl(0.9, 1.3, top + 0.5, rock, { at: [e * (w / 2 + 0.3), (top + 0.5) / 2, front - 1] }, 7);
            k.ball(1.05, greens[i], { at: [e * (w / 2 + 0.3), top + 0.6, front - 1], scale: [1.1, 0.7, 1] });
          }
          const drop = i ? 1.75 : 1.5;
          [[-0.3, 0.25], [0.02, 0.32], [0.33, 0.2]].forEach(([u, share]) => curtain(water, w * share, drop, [u * w, top - drop / 2 + 0.03, front + 0.34]));
        });
        for (let j = 0; j < 5; j++) tree(k, [-2.8 + j * 1.4, 5, -2 - (j % 2) * 0.4], 1.3, greens[j % 3]);
      });
    });
    this.foam([[-1.3, -0.86, 0.42], [1.32, -0.86, -0.42]]);
    ([[0, -1.95, 9, 6], [-1.2, -1.75, 8, 5.4], [1.25, -1.8, 8, 5.6], [-2.3, -0.9, 7, 4.6], [2.35, -0.85, 7, 4.6]] as const).forEach(([x, z, r, h], i) => mound(k, this.at(x, z), r, h, haze(i % 2 ? '#5f9f55' : '#6dab5a', 0.28)));
    this.scatter(23, 34, 0.8, [-2.2, 2.2, -1.2, 1.5], taken, (p, r) => {
      if (Math.abs(p[0]) + Math.abs(p[2]) < R * 1.72) return;
      if (p[2] > 0.3 * R || r() < 0.45) bush(k, p, 0.9 + r() * 0.5, greens[Math.floor(r() * 3)]);
      else bamboo(k, p, 1 + r() * 0.3);
    });
    ([[1.2, 0.7, 0.01], [1.2, 2.6, 0.009], [1.23, 4.3, 0.008]] as const).forEach(([r, a, v]) => this.sail((b) => raft(b), r, a, v, 1));
  }

  private waterfall(w: number, h: number): THREE.ShaderMaterial {
    const m = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { t: { value: 0 }, dim: { value: this.night ? 0.62 : 1 }, size: { value: new THREE.Vector2(w, h) } },
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `
        varying vec2 u; uniform float t,dim; uniform vec2 size;
        float hash(vec2 v){ return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453); }
        float noise(vec2 v){ vec2 i=floor(v),f=fract(v); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
        void main(){
          vec2 p=u*size;
          float n=noise(vec2(p.x*5.,p.y*.9+t*2.6))*.65+noise(vec2(p.x*11.,p.y*1.7+t*3.6))*.35;
          vec3 col=mix(vec3(.55,.8,.86),vec3(1.),smoothstep(.25,.62,n));
          float side=min(u.x,1.-u.x)*size.x;
          float a=smoothstep(.0,.28,side+(noise(vec2(u.x*3.,p.y*2.+t*2.))-.5)*.3);
          gl_FragColor=vec4(col*dim*mix(.92,1.,u.y),a*.96);
          #include <colorspace_fragment>
        }`,
    });
    this.falls.push(m);
    this.movers.push((_dt, time) => { m.uniforms.t.value = time; });
    return m;
  }

  /** Spray at the foot of the falls. */
  private foam(falls: readonly (readonly [number, number, number])[]): void {
    const n = 14, each = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshBasicMaterial({ color: this.night ? '#a9bfd6' : '#ffffff', transparent: true, opacity: 0.55, depthWrite: false }), n * falls.length);
    each.frustumCulled = false;
    this.props.add(each);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    this.movers.push((_dt, time) => {
      falls.forEach(([x, z, turn], i) => {
        for (let j = 0; j < n; j++) {
          const k = (time * 0.45 + j * 0.37) % 1;
          p.set((j / (n - 1) - 0.5) * 8, k * 0.9, 1.9 + k * 0.7).applyAxisAngle(up, turn);
          each.setMatrixAt(i * n + j, m.compose(p.set(p.x + x * R, p.y, p.z + z * R), q, s.setScalar(Math.sin(k * Math.PI) * (1.1 + (j % 3) * 0.3))));
        }
      });
      each.instanceMatrix.needsUpdate = true;
    });
  }

  private city(): void {
    const { haze } = this;
    // Streets follow the board's own axes; Ground draws them with the same measures.
    const town = new Kit(), glass = new Kit(), frame = new THREE.Group();
    frame.rotation.y = this.turn;
    this.props.add(frame);
    const co = Math.cos(this.turn), si = Math.sin(this.turn);
    const seen = (u: number, v: number) => ({ x: u * co + v * si, z: v * co - u * si });
    const own = (x: number, z: number): Vec => [x * R * co - z * R * si, 0, x * R * si + z * R * co];
    const walls = ['#f4e3c3', '#f2c98f', '#e9a98b', '#bfd8c8', '#cfd6e4', '#f7efe0', '#e8c7b4', '#a9c8dd', '#ffd98a'].map((c) => haze(c, 0.1));
    const roofs = ['#c9604a', '#8f98a3', '#b9774f', '#6f9a8b'].map((c) => haze(c, 0.1));
    const towers: [number, number][] = [[-1.42, -0.82], [1.4, -0.86]];
    const special = towers.map(([x, z]) => own(x, z));
    // Snap the towers to the middle of a block.
    special.forEach((p) => { for (const i of [0, 2] as const) p[i] = Math.sign(p[i]) * (Math.abs(p[i]) > 13.8 ? 19.4 : 6.8); });
    skyscraper(town, glass, special[0], 11, haze('#9fb9cc', 0.05), false);
    skyscraper(town, glass, special[1], 9.4, haze('#7fa6bd', 0.05), true);
    const r = seeded(77);
    const lots = [2.9, 5.5, 8.1, 10.7, 16.9, 19.4, 21.9, 26.9, 29.4, 31.9];
    const greens = [haze('#5fa556'), haze('#79b75a')];
    for (const lu of lots) for (const lv of lots) for (const su of [-1, 1]) for (const sv of [-1, 1]) {
      const u = lu * su, v = lv * sv;
      if (lu < 15 && lv < 15) continue;
      const { x, z } = seen(u, v);
      const roll = r(), tall = r(), pick = r();
      if (Math.abs(x) > 34 || z < -37 || z > 25) continue;
      if (special.some((p) => Math.hypot(p[0] - u, p[2] - v) < 3)) continue;
      const back = -z / R;
      if (roll < (back > 0.2 ? 0.14 : 0.3)) {
        for (const [dx, dz] of [[-0.6, -0.5], [0.5, 0.45], [0.55, -0.6]]) tree(town, [u + dx, 0, v + dz], 1 + tall * 0.4, greens[pick < 0.5 ? 0 : 1]);
        continue;
      }
      // Low in front, so nothing hides the board; a skyline behind.
      const h = back > 0.45 ? 2.6 + tall ** 2 * 5 : back > -0.1 ? 1.5 + tall * 2.2 : 0.9 + tall * 0.9;
      const w = 1.55 + pick * 0.55, d = 1.55 + roll * 0.5;
      townHouse(town, glass, [u, 0, v], w, d, h, walls[Math.floor(pick * walls.length)], roofs[Math.floor(roll * 37) % roofs.length]);
      this.shaded = true;
      const p = seen(u, v);
      this.shadows.box(w + 0.5, 0.02, d + 0.3, '#000000', { at: [p.x + 0.3, 0.03, p.z], rot: [0, this.turn, 0] });
    }
    // Trees along the ring road, behind and beside the board only.
    for (let i = -5; i <= 5; i++) for (const [u, v] of [[i * 2.5, -15.7], [-15.7, i * 2.5]]) tree(town, [u, 0, v], 0.75, greens[(i + 6) % 2]);
    frame.add(mesh(town, false));
    frame.add(new THREE.Mesh(glass.geometry(), new THREE.MeshBasicMaterial({ color: this.night ? '#ffd98a' : '#a4cfe0' })));
    // Traffic on the ring road, one lane each way.
    const colors = ['#e0483a', '#ffcf4a', '#f6f8fa', '#3e8ed0', '#4bb36b', '#2b3a4a', '#ff8fb1', '#e88a2c'];
    colors.forEach((c, i) => {
      const k = new Kit(), bus = i === 1 || i === 4;
      car(k, c, bus);
      const m = mesh(k, false), way = i % 2 ? 1 : -1, lane = 13.85 + way * 0.72, side = lane * 2;
      m.scale.setScalar(1.05);
      frame.add(m);
      let s = (i / colors.length) * side * 4;
      const speed = bus ? 1.7 : 2.2;
      this.movers.push((dt) => {
        s = (s + dt * speed) % (side * 4);
        const n = Math.floor(s / side), a = (s % side) - lane, turn = (n * Math.PI) / 2;
        // Along one side after another; the other lane drives the mirrored way round.
        const cu = Math.cos(turn), su = Math.sin(turn);
        const x = a * cu + lane * su, z = -a * su + lane * cu;
        m.position.set(x * way, 0, z);
        m.rotation.y = way > 0 ? Math.PI / 2 + turn : -(Math.PI / 2 + turn);
      });
    });
    // Kit needs at least one part for the shared mesh.
    this.k.box(0.01, 0.01, 0.01, '#000000', { at: [0, -1, 0] });
  }

  private countryside(): void {
    const { k, haze } = this;
    const roofs = ['#b8523a', '#a8472f', '#c2603f'].map((c) => haze(c, 0.08));
    const greens = [haze('#4f9a4c'), haze('#6db354')];
    const taken: Vec[] = [];
    const put = (x: number, z: number, room: number, draw: (p: Vec) => void) => { const p = this.at(x, z); taken.push([p[0], room, p[2]]); this.blob(p, room * 0.8, 1.2); draw(p); };
    put(-1.22, -0.72, 2, (p) => farmhouse(k, p, 0.35, 1.35, roofs[0], haze('#f3d9a0', 0.05)));
    put(-1.62, -0.42, 1.8, (p) => farmhouse(k, p, 0.5, 1.15, roofs[1], haze('#f7e8c4', 0.05)));
    put(1.3, -0.72, 2, (p) => farmhouse(k, p, -0.3, 1.35, roofs[2], haze('#f6dfae', 0.05)));
    put(1.02, -1.25, 1.9, (p) => farmhouse(k, p, -0.1, 1.2, roofs[0], haze('#f3d9a0', 0.05)));
    put(-0.85, -1.3, 1.9, (p) => farmhouse(k, p, 0.15, 1.2, roofs[2], haze('#f7e8c4', 0.05)));
    put(-1.5, -0.98, 0.7, (p) => haystack(k, p, 1.2));
    put(1.62, -0.6, 0.7, (p) => haystack(k, p, 1.3));
    put(1.2, 0.55, 0.6, (p) => haystack(k, p, 1));
    put(-1.35, 0.32, 0.9, (p) => buffalo(k, p, 0.3, 1.15, true));
    put(-1.12, 0.62, 0.8, (p) => buffalo(k, p, -0.5, 0.95));
    put(1.5, 0.12, 0.9, (p) => buffalo(k, p, 2.7, 1.1));
    ([[-1.72, 0.2, '#7a4a86'], [-1.62, 0.3, '#3e78b5'], [1.42, 0.42, '#b5443a'], [1.56, 0.4, '#3e78b5'], [1.72, -0.12, '#7a4a86'], [-0.95, 0.85, '#b5443a'], [0.85, 0.92, '#7a4a86']] as const)
      .forEach(([x, z, c]) => put(x, z, 0.4, (p) => farmer(k, p, 1.3, haze(c, 0.05), true)));
    // Bamboo hedge and areca palms around the village.
    this.scatter(31, 26, 0.9, [-2.1, 2.1, -1.8, -0.2], taken, (p, r) => {
      this.blob(p, 0.8);
      const v = r();
      if (v < 0.45) bamboo(k, p, 1.1 + r() * 0.4);
      else if (v < 0.75) palm(k, p, 1.1, 0.06);
      else tree(k, p, 1.6, greens[r() < 0.5 ? 0 : 1]);
    });
    this.scatter(37, 9, 0.6, [-2, 2, 0.1, 1.5], taken, (p, r) => bush(k, p, 0.7 + r() * 0.3, greens[r() < 0.5 ? 0 : 1]));
    ([[-1.5, -2.3, 10, 4.4], [0.2, -2.5, 12, 5.2], [1.7, -2.35, 10, 4.6]] as const).forEach(([x, z, r, h]) => mound(k, this.at(x, z), r, h, haze('#7fb08a', 0.4)));
  }

  private hills(): void {
    const { k, haze } = this;
    const step = ['#a5d65f', '#d9d765', '#86c556', '#bfe0a0'].map((c) => haze(c, 0.06)), edge = haze('#8a7a4a');
    const greens = [haze('#3f8a52'), haze('#54a058')];
    const taken: Vec[] = [];
    ([[-1.3, -0.82, 1.65, 9], [1.34, -0.84, 1.75, 10], [-1.95, -0.35, 1.4, 7], [2, -0.3, 1.35, 7], [0, -1.75, 1.9, 9]] as const).forEach(([x, z, s, n]) => {
      const p = this.at(x, z);
      taken.push([p[0], 4 * s, p[2]]);
      this.blob(p, 3 * s, 1.35);
      terraces(k, p, s, n, step, edge);
    });
    ([[-2.4, -1.7, 9, 9.5], [-1.1, -2.2, 10, 11], [1.1, -2.25, 10, 12], [2.5, -1.7, 9, 10]] as const).forEach(([x, z, r, h]) => peak(k, this.at(x, z), r, h, haze('#5c8f86', 0.42), haze('#86b3a6', 0.42)));
    ([[-1.55, 0.72, 4.2, 0.9], [1.6, 0.75, 4.4, 1], [0, 1.75, 6, 0.9]] as const).forEach(([x, z, r, h]) => mound(k, this.at(x, z), r, h, haze('#8bc862', 0.05)));
    const house = (x: number, z: number, turn: number, s: number) => { const p = this.at(x, z); taken.push([p[0], 1.6 * s, p[2]]); this.blob(p, 1.3 * s, 1.2); stiltHouse(k, p, turn, s); };
    house(-0.82, -0.98, 0.4, 1.25);
    house(0.84, -1, -0.4, 1.25);
    house(-1.38, -0.06, 0.6, 1.2);
    house(1.44, 0.02, -0.6, 1.2);
    this.scatter(41, 34, 0.75, [-2.1, 2.1, -1.5, 1.4], taken, (p, r) => {
      this.blob(p, 0.6);
      if (p[2] > 0.35 * R) bush(k, p, 0.7 + r() * 0.4, greens[r() < 0.5 ? 0 : 1]);
      else pine(k, p, 1.5 + r() * 0.9, greens[r() < 0.5 ? 0 : 1]);
    });
    this.mist([[-1.5, 2.6, -0.62, 1], [1.5, 2.9, -0.64, 1.05], [-0.6, 4.4, -1.55, 1.5], [1, 5, -1.7, 1.6]], this.night ? 0.16 : 0.42);
  }

  private highland(): void {
    const { k, haze } = this;
    const greens = [haze('#4b8f4c'), haze('#69a851')];
    const taken: Vec[] = [];
    const put = (x: number, z: number, room: number, draw: (p: Vec) => void) => { const p = this.at(x, z); taken.push([p[0], room, p[2]]); this.blob(p, room * 0.85, 1.15); draw(p); };
    put(-1.18, -0.82, 2.2, (p) => rongHouse(k, p, 0.4, 1.45));
    put(-1.68, -0.62, 1.6, (p) => stiltHouse(k, p, 0.5, 1.15));
    put(-0.82, -1.28, 1.6, (p) => stiltHouse(k, p, 0.25, 1.15));
    put(1.12, -0.94, 1.7, (p) => stiltHouse(k, p, -0.4, 1.2));
    put(-1.42, 0.1, 1.4, (p) => elephant(k, p, 0.25, 1.05, haze('#d8322f', 0.05)));
    put(-1.66, 0.36, 1, (p) => elephant(k, p, 0.4, 0.62));
    put(1.5, 0.16, 1.3, (p) => elephant(k, p, 2.8, 1));
    ([[1.42, 0.52, '#b5443a'], [1.6, 0.56, '#2f4a7a'], [-1.2, 0.6, '#2f4a7a']] as const).forEach(([x, z, c]) => put(x, z, 0.4, (p) => farmer(k, p, 1.25, haze(c, 0.05), true)));
    // Wind farm on the ridge.
    ([[1.5, -0.62, 6.2], [1.98, -0.95, 6.8], [1.42, -1.5, 7.2], [0.5, -1.7, 7], [-0.3, -1.85, 7], [-1.5, -1.45, 6.8]] as const).forEach(([x, z, h], i) => put(x, z, 0.8, (p) => {
      turbine(k, p, h);
      const b = new Kit();
      blades(b, 2.5);
      const m = mesh(b, false);
      m.position.set(p[0], h, p[2] + 0.34);
      m.rotation.z = i;
      this.props.add(m);
      this.movers.push((dt) => { m.rotation.z -= dt * (0.8 + (i % 3) * 0.12); });
    }));
    this.scatter(53, 26, 0.6, [-2, 2, -1.3, 1.45], taken, (p, r) => sunflowers(k, p, 0.9 + r() * 0.5));
    this.scatter(59, 16, 0.9, [-2.1, 2.1, -1.8, -0.3], taken, (p, r) => { this.blob(p, 0.7); pine(k, p, 1.7 + r() * 0.8, greens[r() < 0.5 ? 0 : 1]); });
    ([[-1.9, -2.2, 11, 4.4], [0, -2.5, 13, 5], [1.9, -2.2, 11, 4.6]] as const).forEach(([x, z, r, h]) => mound(k, this.at(x, z), r, h, haze('#7f9f72', 0.38)));
  }

  // ---- every frame --------------------------------------------------------------------------------

  /** `dim` darkens the ground in bad weather; models follow the lights by themselves. */
  set dim(v: number) {
    this.ground.dim = v;
    for (const m of this.falls) m.uniforms.dim.value = v * (this.night ? 0.62 : 1);
  }
  set snow(on: boolean) { this.ground.snow = on ? 1 : 0; }

  update(dt: number, time: number, calm: boolean, wind: number): void {
    if (!calm) this.ground.time = time;
    const sway = calm ? 0 : wind;
    for (const b of this.boats) {
      if (!calm) b.a += b.v * dt * (1 + sway);
      const [x, z] = this.course(b, b.a), [nx, nz] = this.course(b, b.a + Math.sign(b.v) * 0.04);
      b.mesh.position.set(x, 0.03 + Math.sin(time + b.r) * (0.06 + sway * 0.08), z);
      b.mesh.rotation.set(Math.sin(time * (0.9 + sway * 0.6) + b.r) * (0.05 + sway * 0.13), -Math.atan2(nz - z, nx - x), 0);
    }
    // With reduced motion everything is put in its place once and stays there.
    if (!calm || !this.placed) for (const move of this.movers) move(calm ? 0 : dt, calm ? 0 : time);
    this.placed = true;
  }
  private placed = false;

  private course(b: Boat, a: number): [number, number] {
    if (!this.river) return [Math.cos(a) * b.r * 1.15, Math.sin(a) * b.r];
    const own = a + this.turn - Math.PI / 4;
    const r = R / (Math.abs(Math.cos(own)) ** 1.3 + Math.abs(Math.sin(own)) ** 1.3) ** (1 / 1.3) + 3.2;
    return [Math.cos(a) * r, Math.sin(a) * r];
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
