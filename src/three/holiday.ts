import * as THREE from 'three';
import type { HolidayId } from '../packages/game-content/holidays';
import { SantaFlight, TetParty } from './flyby';
import { Kit, mesh, paint } from './kit';
import { TetParade } from './parade';
import { SnowCover } from './snow';
import { SpookParty } from './spook';

type Vec = [number, number, number];

// ---- models ---------------------------------------------------------------------------------------

function starShape(r: number, inner = 0.42): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 + Math.PI / 2, d = i % 2 ? r * inner : r;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d);
  }
  return s;
}
const star = (r: number, depth: number) => new THREE.ExtrudeGeometry(starShape(r), { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);

function gift(k: Kit, at: Vec, s: number, color: string, ribbon: string): void {
  k.group(at, at[0] + at[2], s, () => {
    k.box(0.5, 0.4, 0.5, color, { at: [0, 0.2, 0] });
    k.box(0.12, 0.42, 0.52, ribbon, { at: [0, 0.2, 0] });
    k.box(0.52, 0.42, 0.12, ribbon, { at: [0, 0.2, 0] });
    k.ball(0.1, ribbon, { at: [0.09, 0.47, 0] }, 0);
    k.ball(0.1, ribbon, { at: [-0.09, 0.47, 0] }, 0);
  });
}

function snowman(k: Kit, at: Vec, s: number): void {
  k.group(at, 0.25, s, () => {
    k.ball(0.42, '#ffffff', { at: [0, 0.36, 0] }, 2);
    k.ball(0.3, '#ffffff', { at: [0, 0.9, 0] }, 2);
    k.cyl(0.27, 0.27, 0.1, '#d5443a', { at: [0, 0.68, 0] }, 12);
    k.box(0.1, 0.26, 0.06, '#d5443a', { at: [0.14, 0.54, 0.34] });
    k.cone(0.05, 0.24, '#f08a2c', { at: [0, 0.9, 0.38], rot: [Math.PI / 2, 0, 0] }, 6);
    for (const x of [-0.1, 0.1]) k.ball(0.04, '#2b2f38', { at: [x, 1, 0.26] }, 0);
    k.cyl(0.3, 0.3, 0.04, '#2f3a4a', { at: [0, 1.14, 0] }, 12);
    k.cyl(0.19, 0.2, 0.26, '#2f3a4a', { at: [0, 1.28, 0] }, 12);
  });
}

function christmasTree(k: Kit, at: Vec, s: number): void {
  k.group(at, 0, s, () => {
    k.cyl(0.14, 0.18, 0.4, '#8a5a34', { at: [0, 0.2, 0] }, 7);
    [[0.95, 0.95, 0.75], [0.74, 0.85, 1.3], [0.5, 0.8, 1.8]].forEach(([r, h, y]) => k.cone(r, h, '#2f8a56', { at: [0, y, 0] }, 10));
    const balls = ['#e8483c', '#ffcf4a', '#58b7e8', '#ff8fb1'];
    [[0.8, 0.6, 9], [0.6, 1.17, 7], [0.38, 1.7, 5]].forEach(([r, y, n], row) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + row;
        k.ball(0.09, balls[(i + row) % 4], { at: [Math.cos(a) * r, y, Math.sin(a) * r] });
      }
    });
    k.add(star(0.28, 0.1), '#ffd34d', { at: [0, 2.38, 0] });
  });
}

function blossom(k: Kit, at: Vec, s: number, color: string, light: string): void {
  k.group(at, at[0] - at[2], s, () => {
    k.cyl(0.36, 0.28, 0.32, '#3f73b5', { at: [0, 0.16, 0] }, 12);
    k.cyl(0.07, 0.1, 0.9, '#7a5136', { at: [0, 0.7, 0] }, 6);
    [[0.35, 1.2, 0.1, 0.42], [-0.35, 1.25, 0, 0.4], [0, 1.55, -0.1, 0.45], [0.05, 1.15, 0.35, 0.34]].forEach(([x, y, z, r], i) => {
      k.ball(r, i % 2 ? light : color, { at: [x, y, z] });
      for (let j = 0; j < 5; j++) k.ball(0.09, j % 2 ? '#fff6d8' : light, { at: [x + Math.cos(j * 2.3 + i) * r, y + Math.sin(j * 1.9) * r * 0.7, z + Math.sin(j * 2.3 + i) * r] }, 0);
    });
  });
}

function flag(k: Kit, at: Vec, h: number): void {
  k.group(at, 0, 1, () => {
    k.cyl(0.2, 0.26, 0.14, '#e8dcc0', { at: [0, 0.07, 0] }, 10);
    k.cyl(0.035, 0.045, h, '#d9b45a', { at: [0, h / 2, 0] }, 6);
    k.box(1.2, 0.8, 0.04, '#da251d', { at: [0.62, h - 0.42, 0] });
    k.add(star(0.24, 0.08), '#ffe135', { at: [0.62, h - 0.42, 0] });
  });
}

/** The five-colour festival flag flown at village ceremonies. */
function festivalFlag(k: Kit, at: Vec, h: number): void {
  k.group(at, 0, 1, () => {
    k.cyl(0.04, 0.05, h, '#7a4a2b', { at: [0, h / 2, 0] }, 6);
    ['#2f9e5b', '#ffd23f', '#3a7fd0', '#ffffff', '#e0392f'].forEach((c, i) => k.box(1 - i * 0.2, 1 - i * 0.2, 0.04 + i * 0.015, c, { at: [0.55, h - 0.55, 0] }));
  });
}

function drum(k: Kit, at: Vec, s: number, body: string, skin: string, ring: string): void {
  k.group(at, 0, s, () => {
    k.cyl(0.62, 0.48, 0.45, body, { at: [0, 0.62, 0] }, 18);
    k.cyl(0.5, 0.62, 0.38, body, { at: [0, 0.2, 0] }, 18);
    k.cyl(0.66, 0.66, 0.08, ring, { at: [0, 0.86, 0] }, 18);
    k.cyl(0.56, 0.56, 0.04, skin, { at: [0, 0.91, 0] }, 18);
    k.add(star(0.34, 0.03), ring, { at: [0, 0.94, 0], rot: [-Math.PI / 2, 0, 0] });
  });
}

/** Square sticky-rice cakes in green leaves, tied with bamboo string. */
function banhChung(k: Kit, at: Vec, s: number): void {
  k.group(at, 0.2, s, () => {
    k.cyl(0.85, 0.75, 0.08, '#b5443a', { at: [0, 0.04, 0] }, 20);
    [[-0.32, 0.26, 0], [0.34, 0.26, 0.05], [0, 0.62, 0]].forEach(([x, y, z], i) => k.group([x, y, z], i * 0.3, 1, () => {
      k.box(0.58, 0.34, 0.58, '#4f8f45');
      for (const d of [-0.12, 0.12]) {
        k.box(0.04, 0.36, 0.6, '#f0dfae', { at: [d, 0, 0] });
        k.box(0.6, 0.36, 0.04, '#f0dfae', { at: [0, 0, d] });
      }
    }));
  });
}

function lanternPole(k: Kit, at: Vec, h: number, color: string): void {
  k.group(at, 0, 1, () => {
    k.cyl(0.04, 0.05, h, '#7a4a2b', { at: [0, h / 2, 0] }, 6);
    k.box(0.6, 0.05, 0.05, '#7a4a2b', { at: [0.26, h, 0] });
    k.ball(0.27, color, { at: [0.5, h - 0.4, 0], scale: [1, 0.85, 1] });
    k.cyl(0.12, 0.12, 0.08, '#ffcf4a', { at: [0.5, h - 0.17, 0] }, 8);
    k.cyl(0.1, 0.06, 0.2, '#ffcf4a', { at: [0.5, h - 0.7, 0] }, 8);
  });
}

/** Five-pointed star lantern carried by children at Mid-Autumn. */
function starLantern(k: Kit, at: Vec, h: number, color: string): void {
  k.group(at, 0, 1, () => {
    k.cyl(0.035, 0.045, h, '#7a4a2b', { at: [0, h / 2, 0] }, 6);
    k.add(new THREE.TorusGeometry(0.5, 0.035, 5, 24), '#ffcf4a', { at: [0, h, 0] });
    k.add(star(0.5, 0.12), color, { at: [0, h, 0] });
    k.add(star(0.24, 0.16), '#fff0a8', { at: [0, h, 0] });
  });
}

function mooncakes(k: Kit, at: Vec, s: number): void {
  k.group(at, 0, s, () => {
    k.cyl(0.85, 0.7, 0.08, '#d5443a', { at: [0, 0.04, 0] }, 20);
    [[-0.36, 0.2, 0.1], [0.36, 0.2, 0.12], [0, 0.2, -0.36], [0, 0.46, 0]].forEach(([x, y, z], i) => {
      k.cyl(0.34, 0.34, 0.24, i === 3 ? '#e8b45c' : '#c9803a', { at: [x, y, z] }, 12);
      k.cyl(0.2, 0.2, 0.03, '#8a4b22', { at: [x, y + 0.13, z] }, 6);
    });
  });
}

function balloons(k: Kit, at: Vec, h: number, colors: string[]): void {
  k.group(at, 0, 1, () => {
    k.box(0.3, 0.24, 0.3, colors[0], { at: [0, 0.12, 0] });
    colors.forEach((c, i) => {
      const a = (i / colors.length) * Math.PI * 2, x = Math.cos(a) * 0.36, z = Math.sin(a) * 0.36, y = h - (i % 2) * 0.35;
      k.cyl(0.012, 0.012, y - 0.2, '#f3ead6', { at: [x / 2, y / 2, z / 2], rot: [z / h, 0, -x / h] }, 4);
      k.ball(0.27, c, { at: [x, y, z], scale: [1, 1.18, 1] }, 2);
    });
  });
}

function rockets(k: Kit, at: Vec, s: number): void {
  k.group(at, 0, s, () => {
    k.box(1.1, 0.34, 0.6, '#9a6236', { at: [0, 0.17, 0] });
    ['#e0483a', '#ffcf4a', '#3e8ed0', '#d63f73'].forEach((c, i) => {
      k.cyl(0.1, 0.1, 0.6, c, { at: [-0.39 + i * 0.26, 0.6, 0] }, 8);
      k.cone(0.13, 0.24, '#fff3d6', { at: [-0.39 + i * 0.26, 1, 0] }, 8);
    });
  });
}

/** A pole with a string of red firecrackers. */
function firecrackers(k: Kit, at: Vec, h: number): void {
  k.group(at, 0, 1, () => {
    k.cyl(0.04, 0.05, h, '#7a4a2b', { at: [0, h / 2, 0] }, 6);
    k.box(0.5, 0.05, 0.05, '#7a4a2b', { at: [0.2, h, 0] });
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) k.cyl(0.05, 0.05, 0.2, i % 3 ? '#e0281f' : '#ffcf4a', { at: [0.4 + s * 0.08, h - 0.15 - i * 0.16, 0], rot: [0, 0, s * 0.7] }, 6);
  });
}

/** Carved pumpkin; its glowing face is added by SpookParty. */
function pumpkin(k: Kit, at: Vec, s: number): void {
  k.group(at, 0, s, () => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.ball(0.33, i % 2 ? '#e8701c' : '#f5862a', { at: [Math.cos(a) * 0.24, 0.42, Math.sin(a) * 0.24], scale: [0.95, 1.22, 0.95] }, 2);
    }
    k.cyl(0.06, 0.1, 0.3, '#4f8f45', { at: [0.03, 0.9, 0], rot: [0, 0, -0.25] }, 6);
  });
}

function gravestone(k: Kit, at: Vec, s: number, lean: number): void {
  k.group(at, lean, s, () => {
    k.box(0.86, 0.12, 0.42, '#6d7488', { at: [0, 0.06, 0] });
    k.box(0.64, 0.7, 0.18, '#9aa2b5', { at: [0, 0.45, 0], rot: [0, 0, lean * 0.3] });
    k.cyl(0.32, 0.32, 0.18, '#9aa2b5', { at: [-lean * 0.1, 0.8, 0], rot: [Math.PI / 2, 0, 0] }, 16);
    k.box(0.07, 0.36, 0.03, '#6d7488', { at: [0, 0.66, 0.1] });
    k.box(0.24, 0.07, 0.03, '#6d7488', { at: [0, 0.72, 0.1] });
  });
}

function deadTree(k: Kit, at: Vec, s: number): void {
  k.group(at, 0.3, s, () => {
    const bark = '#4a3a52';
    k.cyl(0.11, 0.2, 1.3, bark, { at: [0, 0.65, 0] }, 7);
    [[0.32, 1.45, 0.75, 0.9], [-0.34, 1.35, -0.8, 0.95], [0.05, 1.7, 0.1, 0.8], [0.62, 1.82, 0.2, 0.5], [-0.66, 1.66, -0.15, 0.5], [0.72, 1.55, 1.3, 0.4]].forEach(([x, y, r, h], i) => k.cyl(0.03, i < 3 ? 0.08 : 0.045, h, bark, { at: [x, y, (i % 2) * 0.08], rot: [0, 0, -r] }, 5));
  });
}

// ---- where they stand -----------------------------------------------------------------------------

/** Far spots may hold tall things; near ones stay low so they never hide the dice. */
type Placer = (k: Kit, far: [Vec, Vec], near: [Vec, Vec]) => void;
const shift = ([x, y, z]: Vec, dx: number, dz = 0): Vec => [x + dx, y, z + dz];

const DECOR: Record<HolidayId, Placer> = {
  christmas(k, [a, b], [c, d]) {
    christmasTree(k, a, 1.15);
    gift(k, shift(a, -1.1, 0.4), 1, '#e0483a', '#ffe08a');
    christmasTree(k, b, 0.95);
    snowman(k, c, 0.95);
    gift(k, d, 1.1, '#2f9e5b', '#ffe08a');
  },
  new_year(k, [a, b], [c, d]) {
    balloons(k, a, 2.3, ['#ffcf4a', '#e0483a', '#ffffff', '#3e8ed0', '#ff8fb1']);
    balloons(k, b, 2.1, ['#ff8fb1', '#ffcf4a', '#58b7e8', '#ffffff', '#a35fc0']);
    rockets(k, c, 0.9);
    rockets(k, d, 0.9);
  },
  tet(k, [a, b], [c, d]) {
    blossom(k, a, 1.25, '#ff8fb0', '#ffc2d3');
    firecrackers(k, shift(a, 1.2), 2);
    blossom(k, b, 1.25, '#ffc928', '#ffe27a');
    firecrackers(k, shift(b, 0, 1.4), 2);
    banhChung(k, c, 0.85);
    k.group(d, 0.2, 1, () => ['#d8322f', '#e8483c', '#d8322f'].forEach((col, i) => {
      k.box(0.42, 0.7, 0.05, col, { at: [-0.45 + i * 0.45, 0.42, i * 0.06], rot: [-0.3, 0, 0.12 - i * 0.12] });
      k.cyl(0.11, 0.11, 0.05, '#ffcf4a', { at: [-0.45 + i * 0.45, 0.46, 0.04 + i * 0.06], rot: [Math.PI / 2 - 0.3, 0, 0] }, 10);
    }));
  },
  hung_kings(k, [a, b], [c, d]) {
    drum(k, a, 1.3, '#a9793a', '#c99a50', '#7f5a28');
    festivalFlag(k, shift(a, -1.5), 2.5);
    festivalFlag(k, shift(a, 1.1), 2.5);
    festivalFlag(k, b, 2.7);
    banhChung(k, c, 0.85);
    drum(k, d, 0.8, '#a9793a', '#c99a50', '#7f5a28');
  },
  reunification(k, [a, b], [c, d]) {
    flag(k, shift(a, -0.9), 2.7);
    flag(k, b, 2.7);
    balloons(k, shift(b, 0, 1.4), 1.9, ['#e0392f', '#ffcf4a', '#e0392f', '#ffffff', '#ffcf4a']);
    drum(k, c, 0.8, '#d5443a', '#fff0d0', '#ffcf4a');
    rockets(k, d, 0.8);
  },
  national_day(k, [a, b], [c, d]) {
    flag(k, shift(a, -0.5), 3.1);
    flag(k, b, 3);
    drum(k, c, 0.9, '#d5443a', '#fff0d0', '#ffcf4a');
    rockets(k, d, 0.9);
  },
  mid_autumn(k, [a, b], [c, d]) {
    starLantern(k, shift(a, -0.8), 1.9, '#e0392f');
    starLantern(k, b, 2.2, '#d63f73');
    lanternPole(k, shift(b, 0, 1.4), 1.9, '#ffb52e');
    mooncakes(k, c, 0.85);
    drum(k, d, 0.8, '#d5443a', '#fff0d0', '#ffcf4a');
  },
  halloween(k, [a, b], [c, d]) {
    deadTree(k, a, 1.15);
    gravestone(k, shift(a, -1.2, 0.3), 0.95, 0.2);
    gravestone(k, b, 1.1, 0.15);
    gravestone(k, shift(b, 0.2, 1.3), 0.85, -0.25);
    pumpkin(k, c, 1.1);
    pumpkin(k, d, 1.1);
  },
};

// ---- things in the air ----------------------------------------------------------------------------

interface Drift { colors: string[]; shape: 'flake' | 'petal' | 'lantern'; count: number; speed: number; size: number }
const DRIFT: Partial<Record<HolidayId, Drift>> = {
  christmas: { colors: ['#ffffff'], shape: 'flake', count: 260, speed: 1.5, size: 1 },
  tet: { colors: ['#ff9db8', '#ffc7d6', '#ffd23f', '#ffe27a'], shape: 'petal', count: 80, speed: 0.95, size: 1 },
  hung_kings: { colors: ['#8fd06a', '#ffd23f', '#f6f1d0'], shape: 'petal', count: 45, speed: 0.8, size: 1 },
  reunification: { colors: ['#e0392f', '#ffd23f'], shape: 'petal', count: 60, speed: 1.1, size: 0.9 },
  mid_autumn: { colors: ['#ffb14a', '#ff8f3a', '#ffd06a'], shape: 'lantern', count: 18, speed: -0.65, size: 1 },
  halloween: { colors: ['#e8701c', '#b5522a', '#f0b23a'], shape: 'petal', count: 40, speed: 0.8, size: 0.9 },
};
const FIREWORKS: Partial<Record<HolidayId, string[][]>> = {
  new_year: [['#ffcf4a', '#fff3c0'], ['#ff6f8f', '#ffd0dc'], ['#58c7ff', '#d8f3ff'], ['#7be08a', '#e4ffd8'], ['#c08bff', '#efe0ff']],
  tet: [['#ffcf4a', '#fff3c0'], ['#ff5a4a', '#ffd34d']],
  reunification: [['#ff5a4a', '#ffd34d'], ['#ffcf4a', '#fff3c0']],
  national_day: [['#ff4a3d', '#ffd34d'], ['#ffcf4a', '#fff3c0'], ['#ff7a5c', '#ffffff']],
};

const SPARKS = 48, SHELLS = 4, TOP = 13;
interface Shell { wait: number; t: number; at: THREE.Vector3; dirs: THREE.Vector3[] }

/** Decoration and effects of one holiday. The scene owns it, moves it every frame and disposes of it. */
export class HolidayDecor {
  readonly group = new THREE.Group();
  /** How hard it is snowing, 0 to 1. Snow comes and goes; petals and lanterns never stop. */
  private fall = 1;
  private snowing = true;
  private spell = 45;
  readonly snow?: SnowCover;
  private readonly santa?: SantaFlight;
  private readonly party?: TetParty;
  private readonly parade?: TetParade;
  private readonly spook?: SpookParty;
  private readonly drift?: THREE.InstancedMesh;
  private readonly flakes: { p: THREE.Vector3; seed: number; v: number }[] = [];
  private readonly sparks?: THREE.InstancedMesh;
  private readonly shells: Shell[] = [];
  private readonly look: Drift | undefined;
  private readonly palette: string[][] | undefined;
  private readonly reach: number;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly s = new THREE.Vector3();
  private readonly p = new THREE.Vector3();

  /** `inner` is the width of the lawn, `half` half the board and `turn` its rotation, undone so that every model faces the viewer. `sea` is false on a table. */
  constructor(id: HolidayId, inner: number, half: number, private readonly turn: number, night: boolean, sea: boolean, sound: (name: 'santa' | 'firecracker') => void) {
    this.reach = half * 2.1;
    const k = new Kit();
    k.facing = -turn;
    const o = inner / 2 - 0.75, y = 0.1;
    const spots: Vec[] = [[0, y, -o], [-o, y, 0], [o, y, 0], [0, y, o]];
    DECOR[id](k, [spots[0], spots[1]], [spots[2], spots[3]]);
    const props = mesh(k);
    this.group.add(props);

    if (id === 'christmas') {
      this.snow = new SnowCover(half, inner / 2, night);
      this.santa = new SantaFlight(half);
      // The sleigh crosses the screen, whichever way the board is turned.
      this.santa.group.rotation.y = -turn;
      this.santa.onPass = () => sound('santa');
      this.group.add(this.snow.mesh, this.santa.group);
    }
    if (id === 'tet') {
      this.party = new TetParty(half, [new THREE.Vector3(1.6, 0.8, -o), new THREE.Vector3(-o + 0.3, 0.8, 1.6)]);
      this.party.onCrack = () => sound('firecracker');
      this.parade = new TetParade(inner, half, sea);
      this.group.add(this.party.group, this.parade.group);
    }
    if (id === 'halloween') {
      // The pumpkins stand on the two near spots; seen by the viewer, those are turned back by the board's rotation.
      const face = (v: Vec) => { const p = new THREE.Vector3(...v).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn); return [p.x, v[1] + 0.42 * 1.1, p.z, 1.1] as const; };
      this.spook = new SpookParty(half, turn, [face(spots[2]), face(spots[3])]);
      this.group.add(this.spook.group);
    }
    this.look = DRIFT[id];
    if (this.look) {
      const { shape, count, colors, speed } = this.look;
      const geo = shape === 'flake' ? new THREE.IcosahedronGeometry(0.12, 0) : shape === 'petal' ? new THREE.CircleGeometry(0.22, 5).scale(1, 0.65, 1) : new THREE.CylinderGeometry(0.34, 0.24, 0.6, 8);
      this.drift = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: shape !== 'petal', opacity: shape === 'flake' ? 0.92 : 0.95 }), count);
      const c = new THREE.Color();
      for (let i = 0; i < count; i++) {
        this.drift.setColorAt(i, c.set(colors[i % colors.length]));
        this.flakes.push({ p: new THREE.Vector3((Math.random() * 2 - 1) * this.reach, Math.random() * TOP, (Math.random() * 2 - 1) * this.reach), seed: Math.random() * 20, v: speed * (0.7 + Math.random() * 0.6) });
      }
    }
    this.palette = FIREWORKS[id];
    if (this.palette) {
      this.sparks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.15, 0), new THREE.MeshBasicMaterial(), SPARKS * SHELLS);
      for (let i = 0; i < SHELLS; i++) this.shells.push({ wait: 0.4 + i * 0.7, t: 0, at: new THREE.Vector3(), dirs: Array.from({ length: SPARKS }, () => new THREE.Vector3()) });
      for (let i = 0; i < SHELLS; i++) this.launch(i);
    }
    for (const x of [this.drift, this.sparks]) {
      if (!x) continue;
      x.frustumCulled = false;
      x.count = 0;
      this.group.add(x);
    }
  }

  private launch(i: number): void {
    const shell = this.shells[i];
    // Always behind the board as the viewer sees it, never over the spaces.
    const a = -Math.PI / 2 + this.turn + (Math.random() - 0.5) * 2.3, d = this.reach * (0.62 + Math.random() * 0.2);
    shell.at.set(Math.cos(a) * d, 5 + Math.random() * 3, Math.sin(a) * d);
    const size = 3.2 + Math.random() * 2;
    shell.dirs.forEach((v, j) => {
      const y = 1 - (2 * (j + 0.5)) / SPARKS, r = Math.sqrt(1 - y * y), b = j * 2.39996;
      v.set(Math.cos(b) * r, y, Math.sin(b) * r).multiplyScalar(size * (0.85 + Math.random() * 0.2));
    });
    const [one, two] = this.palette![Math.floor(Math.random() * this.palette!.length)].map((x) => new THREE.Color(x));
    for (let j = 0; j < SPARKS; j++) this.sparks!.setColorAt(i * SPARKS + j, j % 3 ? one : two);
    this.sparks!.instanceColor!.needsUpdate = true;
  }

  /** Heavy snow for a while, as when somebody goes bankrupt at Christmas. */
  blizzard(seconds: number): void {
    this.snowing = true;
    this.spell = Math.max(this.spell, seconds);
  }

  /** With `calm` nothing moves through the air; `low` keeps a third of the particles. */
  update(dt: number, time: number, calm: boolean, low: boolean): void {
    if (this.snow) {
      if ((this.spell -= dt) <= 0) {
        this.snowing = !this.snowing;
        this.spell = this.snowing ? 35 + Math.random() * 20 : 22 + Math.random() * 18;
      }
      this.fall += ((this.snowing ? 1 : 0) - this.fall) * (1 - Math.exp(-dt * 0.8));
      this.snow.update(dt, this.fall);
      this.santa!.update(dt, time, calm);
    }
    this.party?.update(dt, time, calm, low);
    this.parade?.update(dt, time, calm);
    this.spook?.update(time, calm, low);
    if (this.drift && this.look) {
      const n = Math.round((calm ? 0 : low ? this.look.count / 3 : this.look.count) * this.fall);
      const { shape, size } = this.look;
      for (let i = 0; i < n; i++) {
        const f = this.flakes[i];
        f.p.y -= f.v * dt;
        if (f.p.y < 0) f.p.y += TOP;
        else if (f.p.y > TOP) f.p.y -= TOP;
        const sway = shape === 'lantern' ? 0.5 : 0.9;
        this.p.set(f.p.x + Math.sin(time * 0.7 + f.seed) * sway, f.p.y, f.p.z + Math.cos(time * 0.5 + f.seed) * sway);
        if (shape === 'petal') this.e.set(time * 1.3 + f.seed, f.seed, time * 0.9 + f.seed);
        else this.e.set(0, f.seed, 0);
        // Fades in at the top and out at the ground, so nothing pops.
        const edge = Math.min(1, f.p.y / 1.2, (TOP - f.p.y) / 1.2);
        this.m.compose(this.p, this.q.setFromEuler(this.e), this.s.setScalar(size * edge * (0.75 + (f.seed % 1) * 0.5)));
        this.drift.setMatrixAt(i, this.m);
      }
      this.drift.count = n;
      this.drift.instanceMatrix.needsUpdate = true;
    }
    if (!this.sparks) return;
    const shells = calm ? 0 : low ? 2 : SHELLS;
    this.q.identity();
    for (let i = 0; i < shells; i++) {
      const shell = this.shells[i];
      if ((shell.wait -= dt) > 0) shell.t = -0.8;
      else if ((shell.t += dt) > 2) {
        shell.wait = 0.3 + Math.random() * 1.4;
        shell.t = -0.8;
        this.launch(i);
      }
      const { t, at } = shell;
      for (let j = 0; j < SPARKS; j++) {
        let scale = 0;
        if (shell.wait <= 0 && t < 0) {
          // Rising: a short tail of five sparks.
          const up = 1 - Math.max(0, -t + j * 0.05) / 0.8;
          if (j < 5 && up > 0) { scale = 0.9 - j * 0.15; this.p.set(at.x, at.y * (1 - (1 - up) ** 2), at.z); }
        } else if (shell.wait <= 0) {
          this.p.copy(shell.dirs[j]).multiplyScalar(1 - Math.exp(-2.6 * t)).add(at);
          this.p.y -= t * t * 0.9;
          scale = Math.min(1, t * 9) * Math.max(0, 1 - t / 2) ** 0.7 * 1.25;
        }
        this.sparks.setMatrixAt(i * SPARKS + j, this.m.compose(this.p, this.q, this.s.setScalar(scale)));
      }
    }
    this.sparks.count = shells * SPARKS;
    this.sparks.instanceMatrix.needsUpdate = true;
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
