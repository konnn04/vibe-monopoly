import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Character, characterMaterial } from '../character/Character';
import { AnimName } from '../character/poses';
import { imageUrl } from '../game/assets';
import { SEAT_COLORS } from '../game/colors';
import { BoardApi } from '../game/view';
import { calculateRent, isOwnableTile } from '../packages/game-core/economy';
import { MOUNT_TIME, PACE, STEP_TIME, travelBy } from '../packages/game-core/pacing';
import { GameState, LocationPack, PlayerId, TileDefinition } from '../packages/game-core/types';
import { HolidayId, holidayOfPack } from '../packages/game-content/holidays';
import { play } from '../game/audio';
import { HolidayDecor } from './holiday';
import { forgetSigns, Stall } from './festival';
import { building, cottage, junk, karst, Kit, mesh, pagoda, paint, slab, tree } from './kit';
import { BoardLayout, CORNER, createLayout, pawnSlots } from './layout';
import { Vehicle, vehicle, VehicleName } from './vehicles';
import { Weather, WeatherKind } from './weather';
import { BAND, centerTexture, FONT, levelOf, TileTexture } from './tileTexture';

export interface BoardLabels {
  name(tile: TileDefinition): string;
  price(amount: number): string;
  rent(amount: number): string;
  dice(multiplier: number): string;
  fee(amount: number): string;
  mortgaged: string;
}

export interface Insets { top: number; right: number; bottom: number; left: number }

interface Theme {
  sea: string; shallow: string; grass: string; leaf: string; leaf2: string; trim: string; roof: string; gold: string; plaza: string;
  rock: string; hemi: number; sun: number; sky: string; paper: string; table: boolean; night: boolean;
}

const THEMES: Record<string, Theme> = {
  diamond_isometric: {
    sea: '#2a9fb3', shallow: '#7fdcd6', grass: '#93cc6b', leaf: '#4fa65a', leaf2: '#76b84e', trim: '#b9773f', roof: '#d2553d', gold: '#f4dc8c', plaza: '#6fae54',
    rock: '#8fa39b', hemi: 1.75, sun: 2.1, sky: '#fff7e6', paper: '#fffaf0', table: false, night: false,
  },
  classic_square: {
    sea: '#8a4f2c', shallow: '#a8683d', grass: '#7dbb6e', leaf: '#4a9a58', leaf2: '#69ad52', trim: '#5a3320', roof: '#c94f3a', gold: '#f0d683', plaza: '#5f9f59',
    rock: '#8fa39b', hemi: 1.75, sun: 2, sky: '#fff3dc', paper: '#fffaf0', table: true, night: false,
  },
  festival_night: {
    sea: '#12304f', shallow: '#2c6f8f', grass: '#3f8f70', leaf: '#2f7a5c', leaf2: '#3f8a5b', trim: '#6b4364', roof: '#d0523f', gold: '#ffd074', plaza: '#2f755f',
    rock: '#56708a', hemi: 1.5, sun: 1.35, sky: '#cfdcff', paper: '#fff4df', table: false, night: true,
  },
};

/** Event maps have ground of their own, whichever scene the player picked. */
const SCENERY: Partial<Record<HolidayId, { day: Partial<Theme>; night: Partial<Theme> }>> = {
  christmas: {
    day: { grass: '#edf5f8', leaf: '#4b8f74', leaf2: '#6fae92', plaza: '#b9d6e0', rock: '#d5e2e8', gold: '#ffffff', sea: '#4c9fbd', shallow: '#c4ecf4' },
    night: { grass: '#b9cfe2', leaf: '#3d7a72', leaf2: '#5a9a8e', plaza: '#7fa3c0', rock: '#9fb5c8' },
  },
  new_year: { day: { plaza: '#2f5f9e', gold: '#ffd76a', trim: '#3d5a8c' }, night: { plaza: '#2f5f9e', gold: '#ffd76a', trim: '#3d5a8c' } },
  tet: { day: { plaza: '#c93a30', gold: '#ffd76a', trim: '#a8352b', roof: '#c8322a' }, night: { plaza: '#c93a30', gold: '#ffd76a', trim: '#a8352b', roof: '#c8322a' } },
  // The middle of the board looks like the bronze drum.
  hung_kings: { day: { plaza: '#8a5a2b', gold: '#e6bf72', trim: '#7a4a24', roof: '#a5512f' }, night: { plaza: '#8a5a2b', gold: '#e6bf72', trim: '#7a4a24', roof: '#a5512f' } },
  reunification: { day: { plaza: '#d0312a', gold: '#ffe135', trim: '#b98a3a' }, night: { plaza: '#d0312a', gold: '#ffe135', trim: '#b98a3a' } },
  national_day: { day: { plaza: '#c8281f', gold: '#ffe135', trim: '#a82a22' }, night: { plaza: '#c8281f', gold: '#ffe135', trim: '#a82a22' } },
  mid_autumn: { day: { plaza: '#6a4a9c', gold: '#ffe28a', trim: '#7a4a86' }, night: { plaza: '#6a4a9c', gold: '#ffe28a', trim: '#7a4a86' } },
};

type Ease = (t: number) => number;
const linear: Ease = (t) => t;
const smooth: Ease = (t) => t * t * (3 - 2 * t);
const outBack: Ease = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

interface Tween { t: number; dur: number; fn: (k: number) => void; ease: Ease; resolve: () => void; owner?: object }

interface Pawn {
  id: PlayerId;
  group: THREE.Group;
  /** Turns with the walker; the seat-coloured disc underneath stays put. */
  body: THREE.Group;
  who: Character;
  color: string;
  ride: Vehicle | null;
  /** Direction to face, or null for the viewer. */
  heading: number | null;
  index: number;
  dest: number;
  busy: boolean;
  gone: boolean;
}

/** Figures are modelled 1.72 tall. */
const FIGURE = 1.16;
/** How much larger a figure stands when it has a tile to itself, or is on the move. */
const SOLO = 1.28;
const UP = new THREE.Vector3(0, 1, 0);
const FACE_UP: Record<number, [number, number, number]> = {
  1: [0, 0, 0], 2: [0, 0, Math.PI / 2], 3: [-Math.PI / 2, 0, 0], 4: [Math.PI / 2, 0, 0], 5: [0, 0, -Math.PI / 2], 6: [Math.PI, 0, 0],
};

export class BoardScene implements BoardApi {
  onTile?: (index: number) => void;
  /** Called when the player moves the camera, so the recentre button can appear. */
  onUserCamera?: (moved: boolean) => void;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(26, 1, 1, 600);
  private readonly board = new THREE.Group();
  private readonly layout: BoardLayout;
  private readonly theme: Theme;
  private readonly sun = new THREE.DirectionalLight('#fff', 2);
  private readonly tweens = new Set<Tween>();
  private readonly tiles: { mesh: THREE.Mesh; face: TileTexture; glow: THREE.Mesh; level: number; owner: number }[] = [];
  private readonly pawns = new Map<PlayerId, Pawn>();
  private readonly buildings: THREE.Group[] = [];
  private readonly stalls = new Map<number, Stall>();
  private readonly buildingGeo = new Map<string, THREE.BufferGeometry>();
  private readonly dice: THREE.Mesh[] = [];
  private readonly boats: { mesh: THREE.Mesh; a: number; r: number; v: number }[] = [];
  private readonly beam: THREE.Mesh;
  private readonly arrow: THREE.Mesh;
  private readonly ring: THREE.Mesh;
  private readonly counter: THREE.Sprite;
  private readonly counterCtx: CanvasRenderingContext2D;
  private readonly confetti: THREE.InstancedMesh;
  private readonly bits: { p: THREE.Vector3; v: THREE.Vector3; life: number; spin: number }[] = [];
  private readonly puffs: THREE.InstancedMesh;
  private readonly smoke: { p: THREE.Vector3; life: number; size: number }[] = [];
  private readonly skin: THREE.Material;
  private water?: THREE.ShaderMaterial;
  private decor: HolidayDecor | null = null;
  private weather: Weather | null = null;
  private readonly hemi: THREE.HemisphereLight;
  private holiday: HolidayId | null = null;

  private labels: BoardLabels;
  private state: GameState | null = null;
  private seats: PlayerId[] = [];
  private rate = 1;
  private activeId: PlayerId | null = null;
  private choices: Set<number> | null = null;
  private selected: number | null = null;
  private hovered: number | null = null;
  private time = 0;
  private raf = 0;
  private last = 0;
  private disposed = false;
  private needsShadow = true;

  // camera
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private fitDistance = 80;
  private fitZ = 0;
  private readonly cam = { zoom: 1, x: 0, z: 0, az: 0 };
  private readonly goal = { zoom: 1, x: 0, z: 0, az: 0 };
  private userUntil = 0;
  private follow = true;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private drag: { moved: number; pinch: number; rotate: boolean } | null = null;

  // quality
  private readonly maxDpr = Math.min(2, window.devicePixelRatio || 1);
  private dpr = this.maxDpr;
  private low = false;
  private calm = false;
  private slowFrames = 0;
  private frames: number[] = [];

  static async create(
    canvas: HTMLCanvasElement,
    location: LocationPack,
    state: GameState,
    labels: BoardLabels
  ): Promise<BoardScene> {
    await Promise.race([
      Promise.all([document.fonts.load(`800 40px ${FONT}`, 'Đại lộ ở'), document.fonts.load(`800 40px ${FONT}`)]),
      new Promise((r) => setTimeout(r, 2500)),
    ]).catch(() => undefined);
    const scene = new BoardScene(canvas, location, state, labels);
    await scene.build(state);
    return scene;
  }

  private constructor(private readonly canvas: HTMLCanvasElement, private readonly location: LocationPack, state: GameState, labels: BoardLabels) {
    this.labels = labels;
    const theme = THEMES[state.config.boardSkinId] ?? THEMES.diamond_isometric;
    const event = holidayOfPack(location.id);
    this.theme = { ...theme, ...(event && SCENERY[event]?.[theme.night ? 'night' : 'day']), ...(theme.table && { sea: theme.sea, shallow: theme.shallow }) };
    this.layout = createLayout(location.tiles.length, state.config.boardSkinId === 'classic_square');
    this.seats = state.players.map((p) => p.id);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.scene.background = new THREE.Color(this.theme.sea);
    this.board.rotation.y = this.layout.rotation;
    this.scene.add(this.board);

    this.hemi = new THREE.HemisphereLight(this.theme.sky, '#b7c9a0', this.theme.hemi);
    this.scene.add(this.hemi);
    this.sun.intensity = this.theme.sun;
    this.sun.position.set(-18, 34, 16);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const reach = this.layout.half * 1.5;
    Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 110 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun);

    const glow = (color: string, opacity: number) =>
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 5, 24, 1, true), glow('#ffd75e', 0.3));
    this.beam.visible = false;
    this.arrow = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 4), new THREE.MeshBasicMaterial({ color: '#fff' }));
    this.arrow.rotation.x = Math.PI;
    this.arrow.visible = false;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.72, 36), glow('#fff', 0.9));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    this.counterCtx = c.getContext('2d')!;
    const ct = new THREE.CanvasTexture(c);
    ct.colorSpace = THREE.SRGBColorSpace;
    this.counter = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct, depthTest: false }));
    this.counter.scale.setScalar(1.15);
    this.counter.visible = false;
    this.counter.renderOrder = 10;
    this.board.add(this.beam, this.arrow, this.ring, this.counter);

    this.confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.13), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 260);
    this.confetti.frustumCulled = false;
    this.confetti.count = 0;
    this.board.add(this.confetti);
    this.puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.17, 1), new THREE.MeshBasicMaterial({ color: '#fff8ea', transparent: true, opacity: 0.8 }), 40);
    this.puffs.frustumCulled = false;
    this.puffs.count = 0;
    this.board.add(this.puffs);
    this.skin = characterMaterial(0.12, 0.011);

    canvas.addEventListener('pointerdown', this.pointerDown);
    canvas.addEventListener('pointermove', this.pointerMove);
    canvas.addEventListener('pointerup', this.pointerUp);
    canvas.addEventListener('pointercancel', this.pointerUp);
    canvas.addEventListener('pointerleave', this.pointerLeave);
    canvas.addEventListener('wheel', this.wheel, { passive: false });
    canvas.addEventListener('contextmenu', this.noMenu);
  }

  // ---- building the scene ------------------------------------------------------------------

  private async build(state: GameState): Promise<void> {
    const { theme, layout, board } = this;
    const full = layout.half * 2;
    this.buildGround(full);

    const base = new THREE.Mesh(slab(full + 1.1, full + 1.1, 1.1, 0.9), new THREE.MeshLambertMaterial({ color: theme.trim }));
    base.position.y = -0.12;
    const lawn = new THREE.Mesh(slab(full - CORNER * 2, full - CORNER * 2, 0.3, 0.3), new THREE.MeshLambertMaterial({ color: theme.grass }));
    lawn.position.y = 0.1;
    base.receiveShadow = lawn.receiveShadow = true;
    base.castShadow = true;
    board.add(base, lawn);

    const bodies = new Kit();
    for (const s of layout.spots) bodies.group([s.x, 0, s.z], s.rotation, 1, (k) => k.box(s.w - 0.1, 0.34, s.d - 0.1, '#ead9bd', { at: [0, 0.05, 0] }));
    board.add(mesh(bodies));

    const faces = await Promise.all(layout.spots.map((s) => TileTexture.create(this.location, this.location.tiles[s.index], s, layout.rotation, theme.paper)));
    layout.spots.forEach((s, i) => {
      const top = new THREE.Mesh(new THREE.PlaneGeometry(s.w - 0.1, s.d - 0.1).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: faces[i].texture }));
      top.position.set(s.x, 0.225, s.z);
      top.rotation.y = s.rotation;
      top.receiveShadow = true;
      top.userData.index = i;
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(s.w + 0.12, s.d + 0.12).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0, depthWrite: false })
      );
      glow.position.set(s.x, 0.25, s.z);
      glow.rotation.y = s.rotation;
      glow.visible = false;
      board.add(top, glow);
      this.tiles.push({ mesh: top, face: faces[i], glow, level: 0, owner: -1 });
      const g = new THREE.Group();
      g.position.set(s.x, 0.225, s.z);
      g.rotation.y = s.rotation;
      board.add(g);
      this.buildings.push(g);
    });

    await this.buildCenter(full - CORNER * 2);
    this.buildDice();
    state.players.forEach((p, i) => this.buildPawn(p.id, SEAT_COLORS[i], p.tokenId));
  }

  private buildGround(full: number): void {
    const { theme } = this;
    this.water = new THREE.ShaderMaterial({
      uniforms: {
        t: { value: 0 }, dim: { value: 1 }, half: { value: full / 2 + 0.55 }, turn: { value: this.layout.rotation },
        deep: { value: new THREE.Color(theme.sea) }, shallow: { value: new THREE.Color(theme.shallow) }, table: { value: theme.table ? 1 : 0 },
      },
      vertexShader: 'varying vec2 p; void main(){ p=(modelMatrix*vec4(position,1.)).xz; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }',
      fragmentShader: `
        varying vec2 p; uniform float t,half_,turn,table,dim; uniform vec3 deep,shallow;
        void main(){
          float c=cos(turn),s=sin(turn);
          vec2 q=abs(vec2(p.x*c-p.y*s,p.x*s+p.y*c))-half_+1.1;
          float d=length(max(q,0.))+min(max(q.x,q.y),0.)-1.1;
          vec3 col;
          if(table>.5){
            float plank=smoothstep(.0,.035,abs(fract(p.y/3.2)-.5)*2.-.0)*.5+.5;
            float grain=sin(p.x*.7+sin(p.y*2.1)*1.6)*.5+.5;
            col=mix(deep,shallow,grain*.35+.15)*mix(.86,1.,plank);
            col*=mix(.72,1.,smoothstep(0.,2.2,d));
          } else {
            float wob=sin(p.x*.55+t*.6)*.35+sin(p.y*.7-t*.5)*.35;
            float e=d+wob;
            col=mix(shallow,deep,smoothstep(0.,9.,e));
            float wave=smoothstep(.09,.0,abs(fract(e*.36-t*.09)-.5));
            col=mix(col,vec3(1.),wave*.3*exp(-max(e,0.)*.6));
            float glint=smoothstep(.985,1.,sin(p.x*1.7+t*.3)*sin(p.y*4.3+p.x*.4));
            col+=glint*.05;
          }
          gl_FragColor=vec4(col*dim,1.);
          #include <colorspace_fragment>
        }`.replace(/half_/g, 'halfW'),
    });
    this.water.uniforms.halfW = this.water.uniforms.half;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), this.water);
    ground.position.y = -0.75;
    this.scene.add(ground);
    if (theme.table) return;

    // Limestone islands and boats, kept outside the board's outline.
    const rim = full * 0.7071;
    const k = new Kit();
    const spots: [number, number, number][] = [[-1.02, -0.8, 1.7], [-1.3, -0.52, 1.15], [1.08, -0.78, 1.6], [1.36, -0.46, 1.1]];
    // Distant things fade towards the colour of the sea, so the board stands out.
    const haze = (c: string) => `#${new THREE.Color(c).lerp(new THREE.Color(theme.sea), 0.34).getHexString()}`;
    spots.forEach(([x, z, s], i) => karst(k, [x * rim, -0.75, z * rim], s, i * 1.7, haze(theme.rock), haze(theme.leaf)));
    this.scene.add(mesh(k, false));
    const fleet: [string, number, number, number][] = [['#c8442f', 1.24, 0.2, 0.01], ['#f6ead0', 1.34, 2.7, 0.009]];
    // Sailing waters: maps with a bay or an island get a whole fleet, as in Ha Long.
    if (this.location.tiles.some((x) => /bay|coast|island|beach/.test(x.visualKey))) {
      fleet.push(['#d9653a', 1.46, 5.35, 0.008], ['#f2c14e', 1.4, 1.4, 0.009], ['#c8442f', 1.58, 4, 0.006]);
    }
    fleet.forEach(([sail, r, a, v]) => {
      const kit = new Kit();
      junk(kit, sail);
      const boat = mesh(kit, false);
      boat.scale.setScalar(1.25);
      this.scene.add(boat);
      this.boats.push({ mesh: boat, a, r: rim * r, v });
    });
  }

  private async buildCenter(inner: number): Promise<void> {
    const { theme } = this;
    const r = Math.min(inner * 0.36, 5.4);
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(r, 56).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: await centerTexture(theme.gold, theme.plaza) }));
    plaza.position.y = 0.12;
    plaza.rotation.y = -this.layout.rotation;
    plaza.receiveShadow = true;
    this.board.add(plaza);

    const k = new Kit();
    const e = inner / 2 - 1.5;
    const y = 0.1;
    const turn = -this.layout.rotation;
    k.cyl(r + 0.12, r + 0.12, 0.05, '#e8d9b4', { at: [0, 0.09, 0] }, 56);
    // Far corner, seen at the top: the pagoda. The near corner stays low so it never hides the dice.
    pagoda(k, [-e, y, -e], turn, inner > 18 ? 1.15 : 0.95, theme.roof);
    cottage(k, [e, y, -e], turn, 1.1, theme.roof);
    cottage(k, [-e, y, e], turn, 1.1, theme.roof);
    // Trees keep to the two side corners, one kind and one green.
    ([[e + 0.5, -e + 1.4], [e - 1.4, -e - 0.5], [-e + 1.4, e + 0.5], [-e - 0.5, e - 1.4]] as const).forEach(([x, z]) => tree(k, [x, y, z], 0.85, theme.leaf));
    // Lotus pond in the near corner.
    k.cyl(1.35, 1.35, 0.06, '#d9cba4', { at: [e - 0.2, y, e - 0.2] }, 22);
    k.cyl(1.18, 1.18, 0.08, theme.night ? '#2d6f9c' : '#74cde0', { at: [e - 0.2, y + 0.01, e - 0.2] }, 22);
    [[0.3, 0.4], [-0.5, 0.2], [0.1, -0.5], [0.62, -0.25]].forEach(([x, z], i) => {
      k.cyl(0.24, 0.24, 0.03, theme.leaf, { at: [e - 0.2 + x, y + 0.07, e - 0.2 + z] }, 9);
      if (i % 2) k.ball(0.11, '#ff8fb1', { at: [e - 0.2 + x, y + 0.15, e - 0.2 + z] }, 0);
    });
    this.board.add(mesh(k));

    if (theme.night) {
      const lamps = new Kit();
      const n = 8;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        lamps.ball(0.2, i % 3 === 0 ? '#ff8a5c' : i % 3 === 1 ? '#ffd35c' : '#ff6f8f', { at: [Math.cos(a) * (r + 0.55), 1.1, Math.sin(a) * (r + 0.55)], scale: [1, 1.2, 1] });
      }
      this.board.add(new THREE.Mesh(lamps.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true })));
      const poles = new Kit();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        poles.cyl(0.03, 0.04, 0.9, '#5a3b2a', { at: [Math.cos(a) * (r + 0.55), 0.5, Math.sin(a) * (r + 0.55)] }, 5);
      }
      this.board.add(mesh(poles));
    }
  }

  private buildDice(): void {
    const material = (n: number) => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d')!;
      g.fillStyle = '#fffdf6';
      g.fillRect(0, 0, 128, 128);
      const at = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] }[n]!;
      g.fillStyle = n === 1 || n === 4 ? '#d8322f' : '#2b2f38';
      at.forEach(([x, y]) => { g.beginPath(); g.arc(64 + x * 32, 64 + y * 32, n === 1 ? 20 : 13, 0, Math.PI * 2); g.fill(); });
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshLambertMaterial({ map: t });
    };
    // Box faces: +x -x +y -y +z -z
    const mats = [2, 5, 1, 6, 3, 4].map(material);
    for (let i = 0; i < 2; i++) {
      const d = new THREE.Mesh(new RoundedBoxGeometry(1.35, 1.35, 1.35, 3, 0.2), mats);
      d.castShadow = true;
      d.visible = false;
      this.board.add(d);
      this.dice.push(d);
    }
  }

  private buildPawn(id: PlayerId, color: string, look: string): void {
    const group = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.54, 0.07, 32), new THREE.MeshLambertMaterial({ color }));
    disc.position.y = 0.035;
    disc.receiveShadow = true;
    const edge = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.46, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff' }));
    edge.position.y = 0.074;
    const body = new THREE.Group();
    body.position.y = 0.07;
    body.scale.setScalar(FIGURE);
    body.rotation.y = -this.layout.rotation;
    const who = new Character(look, this.skin, true);
    who.gaze = -0.26;
    body.add(who.root);
    group.add(disc, edge, body);
    this.board.add(group);
    this.pawns.set(id, { id, group, body, who, color, ride: null, heading: null, index: 0, dest: 0, busy: false, gone: false });
  }

  // ---- state -------------------------------------------------------------------------------

  setLabels(labels: BoardLabels): void {
    this.labels = labels;
    const s = this.state;
    this.state = null;
    if (s) this.sync(s);
  }

  sync(state: GameState): void {
    const before = this.state;
    this.state = state;
    if (before?.properties !== state.properties) this.syncTiles(state);
    let moved = !before;
    for (const p of state.players) {
      const pawn = this.pawns.get(p.id);
      if (!pawn) continue;
      if (p.isBankrupt && !pawn.gone) {
        pawn.gone = true;
        moved = true;
        void this.tween(0.8, (k) => pawn.group.scale.setScalar(1 - k)).then(() => (pawn.group.visible = false));
      }
      // A pawn still on its way is left alone, unless the match has already moved past it.
      if (pawn.busy && p.positionIndex !== pawn.dest) continue;
      if (pawn.busy) { this.cancel(pawn); pawn.busy = false; this.getOff(pawn); pawn.group.position.y = 0.23; this.counter.visible = false; moved = true; }
      if (pawn.index !== p.positionIndex) { pawn.index = p.positionIndex; moved = true; }
    }
    if (moved) this.arrange();
  }

  private syncTiles(state: GameState): void {
    const { labels } = this;
    this.location.tiles.forEach((tile, i) => {
      const slot = this.tiles[i];
      if (!slot) return;
      const prop = state.properties[tile.id];
      const owner = prop?.ownerId ? this.seats.indexOf(prop.ownerId) : -1;
      let tag = '';
      if (isOwnableTile(tile)) {
        if (!prop?.ownerId) tag = labels.price(tile.price);
        else if (tile.type === 'UTILITY') tag = labels.dice(calculateRent(state, this.location, tile, 10) / 10);
        else tag = labels.rent(calculateRent(state, this.location, tile, 7));
      } else if (tile.type === 'TAX') tag = labels.fee(-tile.fixedAmount);
      else if (tile.type === 'START') tag = labels.fee(state.config.rulesOptions.passGoSalary);
      slot.face.draw({
        name: labels.name(tile), tag, ownerColor: owner >= 0 ? SEAT_COLORS[owner] : null,
        mortgaged: prop?.isMortgaged ? labels.mortgaged : null, festival: prop?.festivalMultiplier ?? 1,
      });
      this.placeStall(i, prop?.festivalMultiplier ?? 1);
      const level = levelOf(prop);
      if (level !== slot.level || owner !== slot.owner) {
        const grew = level > slot.level;
        slot.level = level;
        slot.owner = owner;
        this.placeBuildings(i, level, owner, grew);
      }
    });
  }

  /** A festival grows a gate behind the space, as the viewer sees it, so it hides neither name nor houses. */
  private placeStall(index: number, multiplier: number): void {
    const old = this.stalls.get(index);
    if ((old?.level ?? 1) === multiplier) return;
    old?.dispose();
    this.stalls.delete(index);
    this.needsShadow = true;
    if (multiplier <= 1) return;
    const s = this.layout.spots[index];
    const inward = new THREE.Vector3({ left: -1, right: 1, top: 0, bottom: 0 }[s.inner], 0, { left: 0, right: 0, top: -1, bottom: 1 }[s.inner]).applyAxisAngle(UP, s.rotation);
    const viewer = new THREE.Vector3(0, 0, 1).applyAxisAngle(UP, -this.layout.rotation);
    const reach = (s.inner === 'left' || s.inner === 'right' ? s.w : s.d) / 2;
    const far = inward.dot(viewer) < 0.1;
    const stall = new Stall(multiplier);
    stall.group.position.set(s.x, 0.2, s.z).addScaledVector(inward, far ? reach + 0.3 : -reach + 0.35);
    stall.group.rotation.y = -this.layout.rotation;
    this.board.add(stall.group);
    this.stalls.set(index, stall);
    void this.tween(0.7, (k) => stall.group.scale.setScalar(Math.max(0.01, k)), outBack, stall);
  }

  private placeBuildings(index: number, level: number, owner: number, grew: boolean): void {
    const g = this.buildings[index];
    g.clear();
    this.needsShadow = true;
    if (level === 0 || owner < 0) return;
    const spot = this.layout.spots[index];
    const hotel = level === 5;
    const key = `${owner}${hotel}`;
    let geo = this.buildingGeo.get(key);
    if (!geo) this.buildingGeo.set(key, (geo = building(SEAT_COLORS[owner], hotel)));
    const count = hotel ? 1 : level;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, paint);
      m.castShadow = true;
      const along = (i - (count - 1) / 2) * 0.56;
      const e = BAND / 2 + 0.05;
      const [x, z] = { top: [along, -spot.d / 2 + e], bottom: [along, spot.d / 2 - e], left: [-spot.w / 2 + e, along], right: [spot.w / 2 - e, along] }[spot.inner];
      m.position.set(x, 0, z);
      // Fronts face the viewer whichever way the tile is turned.
      m.rotation.y = -spot.rotation;
      if (hotel && (spot.inner === 'left' || spot.inner === 'right')) m.rotation.y = Math.PI / 2;
      else if (hotel) m.rotation.y = 0;
      g.add(m);
      if (grew && (hotel || i === count - 1)) {
        m.scale.setScalar(0.01);
        void this.tween(0.55, (k) => m.scale.set(1 + (1 - k) * 0.4 - (1 - k), Math.max(0.01, k), 1 + (1 - k) * 0.4 - (1 - k)), outBack);
      }
    }
  }

  private spotPoint(index: number, dx = 0, dz = 0): THREE.Vector3 {
    const s = this.layout.spots[index];
    const v = new THREE.Vector3(dx, 0, dz).applyAxisAngle(UP, s.rotation);
    return v.set(v.x + s.x, 0.23, v.z + s.z);
  }

  /** Spreads pawns that share a tile so every face stays visible. */
  private arrange(): void {
    const by = new Map<number, Pawn[]>();
    for (const id of this.seats) {
      const p = this.pawns.get(id)!;
      if (p.gone || p.busy) continue;
      by.set(p.index, [...(by.get(p.index) ?? []), p]);
    }
    by.forEach((group, index) => {
      const slots = pawnSlots(group.length, this.layout.spots[index]);
      let gap = 9;
      slots.forEach((a, i) => slots.slice(i + 1).forEach((b) => (gap = Math.min(gap, Math.hypot(a[0] - b[0], a[1] - b[1])))));
      group.forEach((pawn, i) => {
        const to = this.spotPoint(index, slots[i][0], slots[i][1]);
        const size = Math.min(SOLO, gap / 1.34);
        const from = pawn.group.position.clone();
        const s0 = pawn.group.scale.x;
        if (from.distanceTo(to) < 0.01 && s0 === size) return;
        this.cancel(pawn);
        void this.tween(0.28, (k) => { pawn.group.position.lerpVectors(from, to, k); pawn.group.scale.setScalar(s0 + (size - s0) * k); }, smooth, pawn);
      });
    });
  }

  // ---- animation ---------------------------------------------------------------------------

  private tween(seconds: number, fn: (k: number) => void, ease: Ease = smooth, owner?: object): Promise<void> {
    return new Promise((resolve) => this.tweens.add({ t: 0, dur: seconds, fn, ease, resolve, owner }));
  }

  private cancel(owner: object): void {
    for (const t of this.tweens) if (t.owner === owner) this.tweens.delete(t);
  }

  setRate(rate: number): void {
    this.rate = rate;
  }

  setActive(id: PlayerId | null): void {
    this.activeId = id;
    const i = id ? this.seats.indexOf(id) : -1;
    if (i < 0) return;
    (this.ring.material as THREE.MeshBasicMaterial).color.set(SEAT_COLORS[i]);
    (this.arrow.material as THREE.MeshBasicMaterial).color.set(SEAT_COLORS[i]);
  }

  async rollDice(values: readonly [number, number]): Promise<void> {
    const thrower = this.activeId ? this.pawns.get(this.activeId) : undefined;
    const pawn = thrower && !thrower.gone && !thrower.busy ? thrower : undefined;
    if (pawn) this.emote(pawn.id, 'throwDice', PACE.diceTumble / 1000);
    const back = new THREE.Vector3(0, 0, 1).applyAxisAngle(UP, -this.layout.rotation);
    const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(UP, -this.layout.rotation);
    // From the hands of whoever rolls, or from the near edge when nobody stands on the board.
    const hand = pawn ? pawn.group.position.clone() : back.clone().multiplyScalar(5);
    const way = hand.clone().setY(0).negate().normalize();
    const across = new THREE.Vector3(way.z, 0, -way.x);
    const high = pawn ? 0.3 + pawn.group.scale.x * 1.75 : 1.6;
    if (pawn) pawn.heading = Math.atan2(way.x, way.z);
    // They are shaken for a moment, then thrown.
    const HELD = 0.2;
    await Promise.all(
      this.dice.map((d, i) => {
        const side = i ? 1 : -1;
        const from = hand.clone().addScaledVector(way, 0.7).addScaledVector(across, side * 0.32);
        const to = right.clone().multiplyScalar(side * 1.15).addScaledVector(back, (Math.random() - 0.5) * 0.8);
        const end = new THREE.Quaternion().setFromAxisAngle(UP, -this.layout.rotation + (Math.random() - 0.5) * 0.7)
          .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...FACE_UP[values[i]])));
        const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.3, Math.random() - 0.5).normalize();
        const spins = (9 + Math.random() * 3) * side;
        const q = new THREE.Quaternion();
        d.visible = true;
        return this.tween(PACE.diceTumble / 1000 - (i ? 0 : 0.08), (all) => {
          const k = Math.max(0, (all - HELD) / (1 - HELD));
          d.scale.setScalar(all < HELD ? 0.42 * smooth(Math.min(1, all / 0.08)) : 0.42 + 0.58 * Math.min(1, k * 2.6));
          if (all < HELD) {
            d.position.set(from.x, high + Math.sin(all * 95 + i * 2) * 0.13, from.z);
            d.quaternion.setFromAxisAngle(axis, all * 30 * side);
            return;
          }
          const travel = 1 - (1 - k) ** 2.2;
          d.position.lerpVectors(from, to, travel);
          // Three bounces, each lower than the last.
          const b = k < 0.42 ? [k / 0.42, 3.2] : k < 0.74 ? [(k - 0.42) / 0.32, 1.3] : [(k - 0.74) / 0.26, 0.35];
          d.position.y = 0.8 + 4 * b[1] * b[0] * (1 - b[0]) + (k < 0.42 ? (1 - b[0]) * (high - 0.8) : 0);
          q.setFromAxisAngle(axis, spins * (1 - travel) ** 1.4);
          d.quaternion.copy(end).premultiply(q);
        }, linear);
      })
    );
    if (pawn && !pawn.busy) pawn.heading = null;
  }

  /** A short reaction on the board, such as a jump after buying. */
  emote(id: PlayerId, anim: AnimName, seconds: number): void {
    const pawn = this.pawns.get(id);
    if (!pawn || pawn.busy || pawn.gone) return;
    pawn.who.emote(anim, seconds);
    this.emoting = this.time + seconds;
  }
  private emoting = 0;

  /** Changes what a player wears without rebuilding the board. */
  wear(id: PlayerId, code: string): void {
    this.pawns.get(id)?.who.wear(code);
  }

  clearDice(): void {
    if (!this.dice[0]?.visible) return;
    this.dice.forEach((d) => void this.tween(0.25, (k) => d.scale.setScalar(1 - k)).then(() => { if (d.scale.x < 0.05) d.visible = false; }));
  }

  private async getOn(pawn: Pawn, name: VehicleName, seconds = MOUNT_TIME / 1000): Promise<void> {
    const ride = vehicle(name, pawn.color);
    pawn.ride = ride;
    pawn.body.add(ride.group);
    pawn.who.play(name === 'scooter' ? 'scooter' : name === 'car' ? 'drive' : name === 'plane' ? 'fly' : 'hang', 0.2);
    // Under the helicopter the rider hangs from the rope, so it is the machine that sits high.
    const lift = name === 'chopper' ? -ride.seat[1] : 0;
    ride.group.position.y = lift;
    const [x, y, z] = ride.seat;
    await this.tween(seconds, (k) => {
      ride.group.scale.setScalar(Math.max(0.01, k));
      pawn.who.root.position.set(x * k, (y + lift) * k + Math.sin(k * Math.PI) * 0.35, z * k);
    }, outBack, pawn);
  }

  private getOff(pawn: Pawn): void {
    const { ride } = pawn;
    if (!ride) return;
    pawn.ride = null;
    ride.group.removeFromParent();
    ride.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    pawn.who.root.position.set(0, 0, 0);
    pawn.body.rotation.set(0, pawn.body.rotation.y, 0);
    this.puff(pawn.group.position, 1.4);
    this.puff(pawn.group.position, 1.1);
  }

  async walk(id: PlayerId, path: readonly number[], onStep: (i: number, tileIndex: number) => Promise<void> | void): Promise<void> {
    const pawn = this.pawns.get(id);
    if (!pawn || path.length === 0) return;
    pawn.busy = true;
    pawn.dest = path[path.length - 1];
    this.cancel(pawn);
    pawn.group.scale.setScalar(SOLO);
    this.arrange();
    const by = travelBy(path.length);
    const wheels = by === 'scooter' || by === 'car';
    const toward = (to: THREE.Vector3) => { const p = pawn.group.position; pawn.heading = Math.atan2(to.x - p.x, to.z - p.z); };
    toward(this.spotPoint(path[0]));
    this.showCount(path.length, id);
    if (by === 'scooter' || by === 'car') await this.getOn(pawn, by);
    else pawn.who.play(by, 0.12);
    for (let i = 0; i < path.length; i++) {
      this.showCount(path.length - i, id);
      const from = pawn.group.position.clone();
      from.y = 0.23;
      const to = this.spotPoint(path[i]);
      toward(to);
      if (this.follow && path.length - i > 1) this.focus(path[i], true);
      const last = i === path.length - 1;
      if (by !== 'walk') this.puff(from, wheels ? 1.1 : 0.8);
      await this.tween(STEP_TIME[by] / 1000, (k) => {
        // Steady pace along the way, easing out only at the end.
        pawn.group.position.lerpVectors(from, to, last ? 1 - (1 - k) ** 1.7 : k);
        if (wheels) pawn.body.rotation.x = i === 0 ? -0.1 * (1 - k) : last ? 0.09 * Math.sin(k * Math.PI) : 0;
      }, linear, pawn);
      pawn.index = path[i];
      this.pulse(path[i], '#ffffff', 0.35);
      const pause = onStep(i, path[i]);
      if (path[i] === 0 && !wheels && !last) {
        pawn.who.play('jump', 0.1);
        await pause;
        pawn.who.play(by, 0.12);
      } else await pause;
      if (!pawn.busy) return;
    }
    this.counter.visible = false;
    if (wheels) {
      const { ride } = pawn;
      const seat = pawn.who.root.position.clone();
      pawn.who.play('idle', 0.2);
      await this.tween(MOUNT_TIME / 1000, (k) => {
        ride?.group.scale.setScalar(Math.max(0.01, 1 - k));
        pawn.who.root.position.copy(seat).multiplyScalar(1 - k).setY(seat.y * (1 - k) + Math.sin(k * Math.PI) * 0.4);
      }, linear, pawn);
      if (!pawn.busy) return;
      this.getOff(pawn);
    }
    this.land(pawn);
  }

  private land(pawn: Pawn): void {
    pawn.busy = false;
    pawn.heading = null;
    pawn.who.play('idle', 0.2);
    this.arrange();
  }

  async fly(id: PlayerId, toIndex: number, by: 'plane' | 'chopper' = 'plane'): Promise<void> {
    const pawn = this.pawns.get(id);
    if (!pawn) return;
    pawn.busy = true;
    pawn.dest = toIndex;
    this.cancel(pawn);
    const from = pawn.group.position.clone();
    const to = this.spotPoint(toIndex);
    pawn.heading = Math.atan2(to.x - from.x, to.z - from.z);
    // Pull back so the whole flight stays in view, then close in on the landing.
    this.focus(null);
    await this.getOn(pawn, by, 0.35);
    if (!pawn.busy) return;
    const plane = by === 'plane';
    for (let i = 0; i < 5; i++) this.puff(from, 1.6);
    await this.tween(PACE.fly / 1000 - 0.65, (k) => {
      const e = smooth(k);
      pawn.group.position.lerpVectors(from, to, e);
      pawn.group.position.y = 0.23 + Math.sin(e * Math.PI) ** 0.75 * (plane ? 5 : 3.4);
      pawn.body.rotation.x = plane ? -Math.cos(e * Math.PI) * 0.45 : 0.12 * Math.sin(k * Math.PI);
      pawn.body.rotation.z = Math.sin(k * Math.PI * 2) * (plane ? 0.3 : 0.1);
      pawn.group.scale.setScalar(SOLO * (1 + Math.sin(e * Math.PI) * 0.2));
    }, linear, pawn);
    if (!pawn.busy) return;
    pawn.group.scale.setScalar(SOLO);
    pawn.group.position.y = 0.23;
    pawn.body.rotation.x = pawn.body.rotation.z = 0;
    this.focus(toIndex, true);
    const { ride } = pawn;
    const seat = pawn.who.root.position.clone();
    await this.tween(0.3, (k) => { ride?.group.scale.setScalar(Math.max(0.01, 1 - k)); pawn.who.root.position.copy(seat).multiplyScalar(1 - k); }, linear, pawn);
    if (!pawn.busy) return;
    this.getOff(pawn);
    pawn.index = toIndex;
    this.land(pawn);
  }

  private showCount(n: number, id: PlayerId): void {
    const g = this.counterCtx;
    g.clearRect(0, 0, 96, 96);
    g.fillStyle = SEAT_COLORS[this.seats.indexOf(id)] ?? '#333';
    g.strokeStyle = '#fff';
    g.lineWidth = 7;
    g.beginPath(); g.arc(48, 48, 40, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#fff';
    g.font = `800 50px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(n), 48, 51);
    this.counter.material.map!.needsUpdate = true;
    this.counter.visible = true;
  }

  target(index: number | null): void {
    this.beam.visible = index !== null;
    if (index === null) return;
    const s = this.layout.spots[index];
    this.beam.position.set(s.x, 2.6, s.z);
  }

  pulse(index: number, color: string, strength = 0.75): void {
    const { glow } = this.tiles[index];
    const mat = glow.material as THREE.MeshBasicMaterial;
    this.cancel(glow);
    glow.visible = true;
    mat.color.set(color);
    void this.tween(strength > 0.5 ? 0.9 : 0.35, (k) => (mat.opacity = strength * (1 - k)), linear, glow).then(() => this.refreshChoices());
  }

  burst(index: number | null, colors: readonly string[]): void {
    if (this.calm) return;
    const at = index === null ? new THREE.Vector3(0, 1.4, 0) : this.spotPoint(index).setY(1);
    const start = this.bits.length;
    const n = Math.min(this.low ? 26 : 64, 260 - start);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.5 + Math.random() * 3.2;
      this.bits.push({ p: at.clone(), v: new THREE.Vector3(Math.cos(a) * r, 5 + Math.random() * 5, Math.sin(a) * r), life: 1.3 + Math.random() * 0.6, spin: Math.random() * 9 });
      this.confetti.setColorAt(start + i, c.set(colors[i % colors.length]));
    }
    if (this.confetti.instanceColor) this.confetti.instanceColor.needsUpdate = true;
  }

  // ---- choosing tiles ------------------------------------------------------------------------

  setChoices(indices: readonly number[] | null, selected: number | null = null): void {
    this.choices = indices ? new Set(indices) : null;
    this.selected = selected;
    this.refreshChoices();
  }

  private refreshChoices(): void {
    this.tiles.forEach(({ glow }, i) => {
      if ([...this.tweens].some((t) => t.owner === glow)) return;
      const mat = glow.material as THREE.MeshBasicMaterial;
      const on = this.selected === i || this.choices?.has(i) || this.hovered === i;
      glow.visible = Boolean(on);
      if (on) mat.color.set(this.selected === i ? '#ff7a1a' : this.choices?.has(i) ? '#ffd23f' : '#ffffff');
      mat.opacity = this.selected === i ? 0.62 : this.choices?.has(i) ? 0.3 : 0.28;
    });
  }

  // ---- camera --------------------------------------------------------------------------------

  setInsets(insets: Insets): void {
    this.insets = insets;
    this.resize();
  }

  setOptions(o: { follow: boolean; low: boolean; calm: boolean }): void {
    this.follow = o.follow;
    this.calm = o.calm;
    if (o.low !== this.low) {
      this.low = o.low;
      (this.skin.userData.line as THREE.Material).visible = !o.low;
      this.setShadows(!o.low);
      this.dpr = o.low ? Math.min(1, this.maxDpr) : this.maxDpr;
      this.resize();
    }
    if (!o.follow) this.focus(null);
  }

  /** Puts up or takes down holiday decoration and effects. */
  setHoliday(id: HolidayId | null): void {
    if (id === this.holiday) return;
    this.holiday = id;
    this.decor?.dispose();
    this.decor = id ? new HolidayDecor(id, (this.layout.half - CORNER) * 2, this.layout.half, this.layout.rotation, this.theme.night, (name) => void play(name, 1, 0.7)) : null;
    if (this.decor) this.board.add(this.decor.group);
    if (this.weather) this.weather.snowy = Boolean(this.decor?.snow);
    this.needsShadow = true;
  }

  setWeather(on: boolean): void {
    if (on === Boolean(this.weather)) return;
    this.weather?.dispose();
    this.weather = on ? new Weather(this.layout.half, this.theme.night, !this.theme.table, Boolean(this.decor?.snow)) : null;
    if (this.weather) {
      this.weather.onThunder = () => void play('thunder', 0.9 + Math.random() * 0.2, 0.8);
      this.scene.add(this.weather.group);
    }
    this.shade();
  }

  /** The match brings bad weather: rain when somebody is stranded, a storm when somebody is ruined. */
  storm(kind: WeatherKind, seconds: number): void {
    this.weather?.call(kind, seconds);
    if (this.weather) this.decor?.blizzard(seconds);
  }

  /** Light follows the weather, but never so dark that a space is hard to read. */
  private shade(): void {
    const dark = this.weather?.dark ?? 0, flash = this.weather?.flash ?? 0;
    this.sun.intensity = this.theme.sun * (1 - dark * 0.45) + flash * 0.9;
    this.hemi.intensity = this.theme.hemi * (1 - dark * 0.2) + flash * 0.5;
    if (this.water) this.water.uniforms.dim.value = 1 - dark * 0.38 + flash * 0.25;
  }

  private setShadows(on: boolean): void {
    this.sun.castShadow = on;
    this.needsShadow = true;
  }

  private place(zoom: number, x: number, z: number, az: number, distance = this.fitDistance, baseZ = this.fitZ): void {
    const el = this.layout.rotation === 0 ? 0.98 : 0.84;
    const d = distance / zoom;
    // Zoomed out, look at the fitted centre; zoomed in, at the point of interest.
    const tx = x, tz = z + baseZ / zoom;
    this.camera.position.set(tx + Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, tz + Math.cos(az) * Math.cos(el) * d);
    this.camera.lookAt(tx, 0, tz);
    this.camera.updateMatrixWorld();
  }

  resize(): void {
    const w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    const { top, right, bottom, left } = this.insets;
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, (right - left) / 2, (bottom - top) / 2, w, h);
    const limitX = Math.max(0.2, (w - left - right) / w);
    const limitY = Math.max(0.2, (h - top - bottom) / h);

    // Find the closest distance at which the whole board fits between the panels.
    const r = this.layout.half + 0.5;
    const pts = [[r, r], [r, -r], [-r, r], [-r, -r]].map(([x, z]) => new THREE.Vector3(x, 0, z).applyAxisAngle(UP, this.layout.rotation));
    const shift = new THREE.Vector2(((right - left) / w), ((bottom - top) / h));
    let lo = 15, hi = 500, z0 = 0;
    const p = new THREE.Vector3();
    for (let i = 0; i < 26; i++) {
      const d = (lo + hi) / 2;
      let ext = [0, 0, 0, 0];
      for (let j = 0; j < 4; j++) {
        this.place(1, 0, 0, 0, d, z0);
        ext = [1e9, -1e9, 1e9, -1e9];
        for (const v of pts) {
          p.copy(v).project(this.camera);
          // Undo the panel offset so the limits below are symmetric.
          const x = p.x + shift.x, y = p.y - shift.y;
          ext = [Math.min(ext[0], x), Math.max(ext[1], x), Math.min(ext[2], y), Math.max(ext[3], y)];
        }
        z0 -= ((ext[2] + ext[3]) / 2) * d * Math.tan((this.camera.fov * Math.PI) / 360) * 1.1;
        z0 = THREE.MathUtils.clamp(z0, -20, 20);
      }
      const fits = ext[1] - ext[0] < 2 * limitX * 0.98 && ext[3] - ext[2] < 2 * limitY * 0.94;
      if (fits) hi = d; else lo = d;
    }
    this.fitDistance = hi;
    this.fitZ = z0;
    this.needsShadow = true;
  }

  private get narrow(): boolean {
    return this.canvas.clientWidth < 720 && this.canvas.clientHeight > this.canvas.clientWidth;
  }

  focus(index: number | null, gentle = false): void {
    if (performance.now() < this.userUntil) return;
    const n = this.narrow;
    if (index === null || !this.follow) {
      Object.assign(this.goal, { zoom: n && this.follow ? 1.25 : 1, x: 0, z: 0, az: 0 });
      return;
    }
    const p = this.spotPoint(index).applyAxisAngle(UP, this.layout.rotation);
    // On phones the cards sit at the bottom, so the tile is kept above them.
    const pull = n ? 0.8 : gentle ? 0.62 : 0.2;
    Object.assign(this.goal, { zoom: n ? 1.75 : gentle ? 1.6 : 1.1, x: p.x * pull, z: p.z * pull + (n ? 2.4 : 0), az: 0 });
  }

  /** Moves a space to the middle of the screen, clear of the band with the news above it. */
  spotlight(index: number): void {
    this.focus(index);
    if (!this.follow || performance.now() < this.userUntil) return;
    const p = this.spotPoint(index).applyAxisAngle(UP, this.layout.rotation);
    Object.assign(this.goal, { zoom: this.narrow ? 1.7 : 1.45, x: p.x * 0.75, z: p.z * 0.85 - (this.narrow ? 0 : 1.2), az: 0 });
  }

  recenter(): void {
    this.userUntil = 0;
    Object.assign(this.goal, { zoom: 1, x: 0, z: 0, az: 0 });
    this.onUserCamera?.(false);
  }

  /** Turns by an angle and zooms by a factor, for the keyboard. */
  nudge(turn: number, zoom: number): void {
    this.took();
    this.goal.az += turn;
    this.goal.zoom = THREE.MathUtils.clamp(this.goal.zoom * zoom, 0.8, 3.4);
  }

  private took(): void {
    this.userUntil = performance.now() + 12000;
    this.onUserCamera?.(true);
  }

  private pointerDown = (e: PointerEvent): void => {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.drag = { moved: this.pointers.size > 1 ? 99 : 0, pinch: this.spread(), rotate: e.button === 2 || e.shiftKey };
  };

  private spread(): number {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  private pointerMove = (e: PointerEvent): void => {
    const prev = this.pointers.get(e.pointerId);
    if (!prev || !this.drag) {
      if (e.pointerType === 'mouse') {
        this.hover(this.pick(e));
        this.sweep(e);
      }
      return;
    }
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.drag.moved += Math.hypot(dx, dy);
    this.sweep(e);
    if (this.drag.moved < 7) return;
    this.took();
    const g = this.goal;
    if (this.pointers.size > 1) {
      const s = this.spread();
      if (this.drag.pinch > 0) g.zoom = THREE.MathUtils.clamp(g.zoom * (s / this.drag.pinch), 0.8, 3.4);
      this.drag.pinch = s;
    }
    if (this.drag.rotate) {
      g.az = THREE.MathUtils.clamp(g.az - dx * 0.005, -0.7, 0.7);
    } else {
      const unit = ((this.fitDistance / g.zoom) * 2 * Math.tan((this.camera.fov * Math.PI) / 360)) / this.canvas.clientHeight / this.pointers.size;
      const mx = -dx * unit, mz = (-dy * unit) / 0.75;
      const max = this.layout.half * 1.3;
      g.x = THREE.MathUtils.clamp(g.x + mx * Math.cos(g.az) + mz * Math.sin(g.az), -max, max);
      g.z = THREE.MathUtils.clamp(g.z - mx * Math.sin(g.az) + mz * Math.cos(g.az), -max, max);
    }
    Object.assign(this.cam, { x: g.x, z: g.z });
  };

  private pointerUp = (e: PointerEvent): void => {
    const click = this.drag && this.drag.moved < 7 && this.pointers.size === 1 && e.type === 'pointerup' && e.button === 0;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0) this.drag = null;
    else if (this.drag) this.drag.pinch = 0;
    if (!click) return;
    const index = this.pick(e);
    if (index !== null) this.onTile?.(index);
  };

  private pointerLeave = (): void => this.hover(null);
  private noMenu = (e: Event): void => e.preventDefault();

  private wheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.took();
    this.goal.zoom = THREE.MathUtils.clamp(this.goal.zoom * Math.exp(-e.deltaY * 0.0012), 0.8, 3.4);
  };

  private hover(index: number | null): void {
    if (index === this.hovered) return;
    this.hovered = index;
    this.canvas.style.cursor = index === null ? 'grab' : 'pointer';
    this.refreshChoices();
  }

  private readonly ray = new THREE.Raycaster();
  private aim(e: PointerEvent): void {
    const box = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1), this.camera);
  }

  private readonly ground = new THREE.Plane(UP, -0.2);
  private swept: THREE.Vector3 | null = null;
  /** The pointer ploughs through settled snow and kicks some of it up. */
  private sweep(e: PointerEvent): void {
    const snow = this.decor?.snow;
    if (!snow) return;
    this.aim(e);
    const hit = this.ray.ray.intersectPlane(this.ground, new THREE.Vector3());
    if (!hit) return;
    this.board.worldToLocal(hit);
    const from = this.swept && this.swept.distanceTo(hit) < 6 ? this.swept : hit;
    const steps = Math.max(1, Math.ceil(from.distanceTo(hit) / 0.35));
    for (let i = 1; i <= steps; i++) {
      const p = from.clone().lerp(hit, i / steps);
      if (snow.plough(p.x, p.z, 0.55)) this.puff(p, 0.9);
    }
    this.swept = hit;
  }

  private pick(e: PointerEvent): number | null {
    this.aim(e);
    const hit = this.ray.intersectObjects(this.tiles.map((t) => t.mesh), false)[0];
    return hit ? (hit.object.userData.index as number) : null;
  }

  // ---- frame loop ----------------------------------------------------------------------------

  start(): void {
    this.resize();
    Object.assign(this.cam, { zoom: this.calm ? 1 : 0.72, az: this.calm ? 0 : 0.35 });
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    if (this.still) { this.last = now; return; }
    const g = this.goal, c = this.cam;
    const cameraMoving = Math.abs(g.zoom - c.zoom) > 0.002 || Math.abs(g.x - c.x) > 0.01 || Math.abs(g.z - c.z) > 0.01 || Math.abs(g.az - c.az) > 0.002;
    const active = this.tweens.size > 0 || this.bits.length > 0 || this.emoting > this.time || cameraMoving || this.pointers.size > 0;
    // Nothing is happening: half the frames are enough for waves and boats.
    if (!active && now - this.last < 30) return;
    const raw = (now - this.last) / 1000;
    this.last = now;
    if (active) this.watchSpeed(raw);
    const dt = Math.min(raw, 0.1);
    this.step(dt, dt * this.rate);
    this.renderer.shadowMap.needsUpdate = this.needsShadow || this.tweens.size > 0;
    this.needsShadow = false;
    this.renderer.render(this.scene, this.camera);
  };

  private step(dt: number, gameDt: number): void {
    this.time += dt;
    for (const t of [...this.tweens]) {
      t.t += gameDt;
      const k = Math.min(1, t.dur <= 0 ? 1 : t.t / t.dur);
      t.fn(t.ease(k));
      if (k >= 1) {
        this.tweens.delete(t);
        t.resolve();
      }
    }

    const c = this.cam, g = this.goal;
    const k = 1 - Math.exp(-dt * 3.2);
    c.zoom += (g.zoom - c.zoom) * k;
    c.x += (g.x - c.x) * k;
    c.z += (g.z - c.z) * k;
    c.az += (g.az - c.az) * k;
    this.place(c.zoom, c.x, c.z, c.az);

    const viewer = this.cam.az - this.layout.rotation;
    const turn = 1 - Math.exp(-dt * this.rate * 13);
    this.pawns.forEach((p) => {
      if (p.gone && !p.group.visible) return;
      const goal = p.heading ?? viewer;
      const diff = Math.atan2(Math.sin(goal - p.body.rotation.y), Math.cos(goal - p.body.rotation.y));
      p.body.rotation.y += diff * turn;
      p.who.update(p.busy ? gameDt : this.calm ? 0 : dt * Math.min(1.6, this.rate));
      p.ride?.spin(this.time);
    });

    const active = this.activeId ? this.pawns.get(this.activeId) : undefined;
    const show = Boolean(active && !active.gone);
    this.ring.visible = show;
    this.arrow.visible = show && !this.counter.visible;
    if (active && show) {
      const p = active.group.position;
      const beat = this.calm ? 0.5 : Math.sin(this.time * 4) * 0.5 + 0.5;
      this.ring.position.set(p.x, 0.27, p.z);
      this.ring.scale.setScalar(active.group.scale.x * (1 + beat * 0.2));
      (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.95 - beat * 0.45;
      this.arrow.position.set(p.x, p.y + 2.1 * active.group.scale.x + 0.75 + beat * 0.22, p.z);
      this.arrow.rotation.y = this.time * 1.6;
      this.counter.position.set(p.x, p.y + 2.1 * active.group.scale.x + 1, p.z);
    }
    if (this.beam.visible) (this.beam.material as THREE.MeshBasicMaterial).opacity = 0.24 + Math.sin(this.time * 6) * 0.1;
    if (this.choices && !this.calm) {
      const o = 0.34 + Math.sin(this.time * 4) * 0.13;
      this.choices.forEach((i) => {
        if (i !== this.selected) (this.tiles[i].glow.material as THREE.MeshBasicMaterial).opacity = o;
      });
    }

    if (this.water && !this.calm) this.water.uniforms.t.value = this.time;
    const sway = this.calm ? 0 : this.weather?.wind ?? 0;
    for (const b of this.boats) {
      if (!this.calm) b.a += b.v * dt * (1 + sway);
      b.mesh.position.set(Math.cos(b.a) * b.r * 1.15, -0.72 + Math.sin(this.time + b.r) * (0.06 + sway * 0.08), Math.sin(b.a) * b.r);
      b.mesh.rotation.set(Math.sin(this.time * (0.9 + sway * 0.6) + b.r) * (0.05 + sway * 0.13), -b.a + (b.v > 0 ? -Math.PI / 2 : Math.PI / 2), 0);
    }

    if (this.weather) {
      this.weather.update(dt, this.time, this.calm, this.low);
      this.shade();
    }
    if (!this.calm) this.stalls.forEach((s) => s.update(this.time));
    this.decor?.update(dt, this.time, this.calm, this.low);
    if (this.decor?.snow) this.pawns.forEach((p) => { if (p.busy && p.group.position.y < 0.6) this.decor!.snow!.plough(p.group.position.x, p.group.position.z, 0.5); });
    if (this.bits.length || this.confetti.count) this.stepBits(dt);
    if (this.smoke.length || this.puffs.count) this.stepSmoke(dt);
  }

  private puff(at: THREE.Vector3, size = 1): void {
    if (this.calm || this.low || this.smoke.length >= 40) return;
    this.smoke.push({ p: new THREE.Vector3(at.x + (Math.random() - 0.5) * 0.3, 0.3, at.z + (Math.random() - 0.5) * 0.3), life: 1, size: size * (0.7 + Math.random() * 0.5) });
  }

  private stepSmoke(dt: number): void {
    const q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (let i = this.smoke.length - 1; i >= 0; i--) if ((this.smoke[i].life -= dt * 2.1) <= 0) this.smoke.splice(i, 1);
    this.smoke.forEach((b, i) => {
      b.p.y += dt * 0.7;
      this.puffs.setMatrixAt(i, this.m.compose(b.p, q, s.setScalar(b.size * Math.sin(Math.min(1, b.life) * Math.PI))));
    });
    this.puffs.count = this.smoke.length;
    this.puffs.instanceMatrix.needsUpdate = true;
  }

  private readonly m = new THREE.Matrix4();
  private stepBits(dt: number): void {
    const q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), e = new THREE.Euler();
    let alive = false;
    this.bits.forEach((b, i) => {
      b.life -= dt;
      b.v.y -= 13 * dt;
      b.v.multiplyScalar(1 - dt * 0.9);
      b.p.addScaledVector(b.v, dt);
      if (b.life > 0) alive = true;
      e.set(this.time * b.spin, b.spin, this.time * b.spin * 0.7);
      this.m.compose(b.p, q.setFromEuler(e), one.setScalar(b.life > 0 ? Math.min(1, b.life * 3) : 0));
      this.confetti.setMatrixAt(i, this.m);
    });
    if (!alive) this.bits.length = 0;
    this.confetti.count = this.bits.length;
    this.confetti.instanceMatrix.needsUpdate = true;
  }

  /** Lowers resolution, then shadows, when the device cannot keep up. */
  private watchSpeed(seconds: number): void {
    if (document.hidden || seconds > 0.25) return;
    this.frames.push(seconds);
    if (this.frames.length < 50) return;
    const avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length;
    this.frames = [];
    this.slowFrames = avg > 1 / 42 ? this.slowFrames + 1 : 0;
    if (this.slowFrames < 2) return;
    this.slowFrames = 0;
    if (this.dpr > 1) this.dpr = Math.max(1, this.dpr - 0.5);
    else if (this.sun.castShadow) this.setShadows(false);
    else if (this.dpr > 0.7) this.dpr = 0.7;
    else return;
    this.resize();
  }

  /** Stops drawing while something covers the board, so all the speed goes there. */
  still = false;

  /** For the performance check in development. */
  info(): { calls: number; triangles: number; dpr: number; shadows: boolean } {
    const r = this.renderer.info.render;
    return { calls: r.calls, triangles: r.triangles, dpr: this.dpr, shadows: this.sun.castShadow };
  }

  /** Screen position of a tile, used by tests and pointers. */
  screenOf(index: number): { x: number; y: number } {
    const p = this.spotPoint(index).applyAxisAngle(UP, this.layout.rotation).project(this.camera);
    const box = this.canvas.getBoundingClientRect();
    return { x: box.left + ((p.x + 1) / 2) * box.width, y: box.top + ((1 - p.y) / 2) * box.height };
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.tweens.clear();
    this.decor?.dispose();
    this.weather?.dispose();
    this.stalls.forEach((s) => s.dispose());
    forgetSigns();
    this.pawns.forEach((p) => p.who.dispose());
    (this.skin.userData.line as THREE.Material).dispose();
    this.skin.dispose();
    this.canvas.removeEventListener('pointerdown', this.pointerDown);
    this.canvas.removeEventListener('pointermove', this.pointerMove);
    this.canvas.removeEventListener('pointerup', this.pointerUp);
    this.canvas.removeEventListener('pointercancel', this.pointerUp);
    this.canvas.removeEventListener('pointerleave', this.pointerLeave);
    this.canvas.removeEventListener('wheel', this.wheel);
    this.canvas.removeEventListener('contextmenu', this.noMenu);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const mat of [m.material].flat()) {
        if (!mat || mat === paint) continue;
        (mat as THREE.MeshBasicMaterial).map?.dispose();
        mat.dispose();
      }
    });
    this.renderer.dispose();
  }
}
