import * as THREE from 'three';
import { EYE, J } from './body';
import { dress } from './garments';
import { decodeLook } from './look';
import { ANIMS, AnimName, KEYS, Pose, PoseKey } from './poses';
import { B, Bone, BONES, V3 } from './sew';
import { joint } from './shape';
import { sew } from './tailor';

const X = J.armX, L = J.legX;
/** Joint positions in the rest pose, with their parents. */
const JOINTS: Record<Bone, [Bone | null, number, number, number]> = {
  hips: [null, 0, 0.7, 0], chest: ['hips', 0, 0.84, 0], head: ['chest', 0, 1.2, 0],
  armL: ['chest', X - 0.012, J.shoulder - 0.012, 0], foreL: ['armL', X, J.elbow, 0], handL: ['foreL', X, J.wrist, 0],
  armR: ['chest', -X + 0.012, J.shoulder - 0.012, 0], foreR: ['armR', -X, J.elbow, 0], handR: ['foreR', -X, J.wrist, 0],
  legL: ['hips', L, J.hip, 0], shinL: ['legL', L, J.knee, 0], footL: ['shinL', L, J.ankle, 0],
  legR: ['hips', -L, J.hip, 0], shinR: ['legR', -L, J.knee, 0], footR: ['shinR', -L, J.ankle, 0],
  eyes: ['head', 0, EYE.y - 0.012, 0.2], browL: ['head', 0.112, 1.5, 0.2], browR: ['head', -0.112, 1.5, 0.2],
  smile: ['head', 0, 1.285, 0.23], frown: ['head', 0, 1.28, 0.23], open: ['head', 0, 1.296, 0.23], back: ['chest', 0, 1.13, -0.13], tail: ['head', 0, 1.575, -0.28],
};
/** Joints in the final proportions. */
const RIG = Object.fromEntries(BONES.map((b) => { const [parent, x, y, z] = JOINTS[b]; return [b, { parent, at: joint(B[b], x, y, z) }]; })) as Record<Bone, { parent: Bone | null; at: V3 }>;
const HIPS = RIG.hips.at[1], BROW = RIG.browL.at[1] - RIG.head.at[1];
/** Arms are short and the head is big: raised hands stay beside it instead of going through. */
const raise = (v: number): number => (v > 1.75 ? 1.75 + (v - 1.75) * 0.45 : v);

const geometries = new Map<string, { geometry: THREE.BufferGeometry; users: number }>();
const keyOf = (code: string, coarse: boolean) => (coarse ? `${code}~` : code);
function stow(key: string, geometry: THREE.BufferGeometry): { geometry: THREE.BufferGeometry; users: number } {
  // Keep a few unused outfits around: the same faces come back all the time.
  if (geometries.size > 40) for (const [k, old] of geometries) if (!old.users) { old.geometry.dispose(); geometries.delete(k); if (geometries.size <= 30) break; }
  const g = { geometry, users: 0 };
  geometries.set(key, g);
  return g;
}
function borrow(code: string, coarse: boolean): THREE.BufferGeometry {
  const key = keyOf(code, coarse);
  const g = geometries.get(key) ?? stow(key, dress(decodeLook(code), coarse));
  g.users++;
  return g.geometry;
}

/** Gets outfits ready in the background, so that nobody waits when they are first shown. */
export async function prepare(codes: readonly string[], coarse = false): Promise<void> {
  await Promise.all([...new Set(codes)].map(async (code) => {
    const key = keyOf(code, coarse);
    if (geometries.has(key)) return;
    const geometry = await sew(code, coarse);
    if (geometries.has(key)) geometry.dispose();
    else stow(key, geometry);
  }));
}

/** Drawn look: two flat tones with a soft edge, plus shine on polished things. One material per renderer. */
export function characterMaterial(glow = 0.2, ink = 0.0062): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 surf;\nvarying vec2 vSurf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSurf;')
      // Shadows lean towards violet instead of grey.
      .replace('#include <gradientmap_pars_fragment>', `vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
        float d = dot( normal, lightDirection );
        return mix( mix( vec3( .4, .3, .46 ), vec3( .74, .66, .78 ), smoothstep( -.75, -.35, d ) ), vec3( 1. ), smoothstep( -.02, .2, d ) );
      }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 N = normalize( vNormal ), V = normalize( vViewPosition );
        float rim = 1. - saturate( dot( N, V ) );
        totalEmissiveRadiance += diffuseColor.rgb * ( ${glow.toFixed(3)} + smoothstep( .62, .8, rim ) * .16 );
        float glint = smoothstep( .965, .98, dot( N, normalize( V + normalize( vec3( -.5, .85, .6 ) ) ) ) );
        totalEmissiveRadiance += glint * smoothstep( .42, .95, vSurf.x ) * .5;
        float metal = step( .2, vSurf.y );
        totalEmissiveRadiance += metal * diffuseColor.rgb * ( smoothstep( .35, .5, N.y + N.x * .4 ) * .45 - smoothstep( .1, -.1, N.y ) * .12 );`);
  };
  const line = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  line.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float ink;')
      // Normals are only worked out here when skinning needs them, which it always does.
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>\ntransformed += normalize( objectNormal ) * ink * ${ink.toFixed(5)};`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nif ( ink < .5 ) vColor.rgb = vec3( 1. );')
      .replace('#include <project_vertex>', '#include <project_vertex>\nif ( ink < .5 ) gl_Position = vec4( 0., 0., 2., 1. );');
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = diffuseColor.rgb * vec3( .3, .2, .26 ) + vec3( .014, .006, .012 );');
  };
  m.userData.line = line;
  return m;
}

const N = KEYS.length;
const at = Object.fromEntries(KEYS.map((k, i) => [k, i])) as Record<PoseKey, number>;

export class Character {
  readonly root = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  /** Extra tilt of the head, so the face shows when seen from above. */
  gaze = 0;
  /** Ink outline: the same figure, slightly larger and inside out. */
  private readonly line?: THREE.SkinnedMesh;
  readonly bones = {} as Record<Bone, THREE.Bone>;
  anim: AnimName = 'idle';
  private code: string;
  /** The outfit asked for last; it may still be on its way. */
  private wanted: string;
  private gone = false;
  private t = Math.random() * 5;
  private clock = Math.random() * 3;
  private fade = 1;
  private fadeTime = 0.18;
  private readonly from = new Float32Array(N);
  private readonly now = new Float32Array(N);
  private queue: { anim: AnimName; at: number } | null = null;

  constructor(code: string, material: THREE.Material, private readonly coarse = false) {
    this.code = this.wanted = code;
    const list: THREE.Bone[] = [];
    for (const name of BONES) {
      const { parent, at: [x, y, z] } = RIG[name];
      const b = new THREE.Bone();
      const p = parent ? RIG[parent].at : [0, 0, 0];
      b.position.set(x - p[0], y - p[1], z - p[2]);
      if (parent) this.bones[parent].add(b);
      this.bones[name] = b;
      list.push(b);
    }
    this.mesh = new THREE.SkinnedMesh(borrow(code, coarse), material);
    this.mesh.add(this.bones.hips);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(list));
    this.mesh.castShadow = true;
    // Poses reach outside the rest pose's bounds.
    this.mesh.frustumCulled = false;
    this.root.add(this.mesh);
    const line = material.userData.line as THREE.Material | undefined;
    if (line) {
      this.line = new THREE.SkinnedMesh(this.mesh.geometry, line);
      this.line.bind(this.mesh.skeleton, this.mesh.bindMatrix);
      this.line.frustumCulled = false;
      this.root.add(this.line);
    }
    this.update(0);
  }

  wear(code: string): void {
    if (code === this.wanted) return;
    this.wanted = code;
    if (geometries.has(keyOf(code, this.coarse))) this.change(code);
    else void prepare([code], this.coarse).then(() => { if (!this.gone && this.wanted === code) this.change(code); });
  }

  private change(code: string): void {
    const next = borrow(code, this.coarse);
    this.release();
    this.code = code;
    this.mesh.geometry = next;
    if (this.line) this.line.geometry = next;
  }

  play(anim: AnimName, fade = 0.18, restart = true): this {
    if (anim === this.anim && !restart) return this;
    this.queue = null;
    this.from.set(this.now);
    this.fade = 0;
    this.fadeTime = fade;
    this.anim = anim;
    this.t = 0;
    return this;
  }

  /** Plays `anim` for a while, then goes back to standing. */
  emote(anim: AnimName, seconds: number): void {
    this.play(anim);
    this.queue = { anim: 'idle', at: seconds };
  }

  update(dt: number): void {
    this.t += dt;
    this.clock += dt;
    if (this.queue && this.t >= this.queue.at) this.play(this.queue.anim, 0.25);
    this.fade = Math.min(1, this.fade + dt / this.fadeTime);
    const pose: Pose = ANIMS[this.anim](this.t);
    const k = this.fade * this.fade * (3 - 2 * this.fade);
    for (let i = 0; i < N; i++) {
      const v = pose[KEYS[i]] ?? 0;
      this.now[i] = k >= 1 ? v : this.from[i] + (v - this.from[i]) * k;
    }
    this.apply();
  }

  private apply(): void {
    const v = (key: PoseKey) => this.now[at[key]];
    const b = this.bones;
    const y = v('y');
    b.hips.position.set(v('x'), HIPS + (y < 0 ? y * 0.78 : y), v('z'));
    b.hips.rotation.set(v('pitch'), v('yaw'), v('roll'));
    const lean = v('chestX');
    b.chest.rotation.set(lean > 0 ? lean * 0.7 : lean, v('chestY'), v('chestZ'));
    const nod = v('headX');
    // Nods stay small: a big head hides its own face quickly.
    b.head.rotation.set((nod > 0 ? nod * 0.4 : nod) + this.gaze, v('headY'), v('headZ'));
    b.armL.rotation.set(-raise(v('laF')), 0, raise(v('laO')) + 0.1 + Math.max(0, v('laF') - 1.75) * 0.5); b.armR.rotation.set(-raise(v('raF')), 0, -raise(v('raO')) - 0.1 - Math.max(0, v('raF') - 1.75) * 0.5);
    b.foreL.rotation.set(-v('laE'), v('laT'), 0, 'YXZ'); b.foreR.rotation.set(-v('raE'), v('raT'), 0, 'YXZ');
    b.legL.rotation.set(-v('llF'), 0, v('llO')); b.legR.rotation.set(-v('rlF'), 0, -v('rlO'));
    b.shinL.rotation.x = v('llK'); b.shinR.rotation.x = v('rlK');
    b.footL.rotation.x = v('lfX'); b.footR.rotation.x = v('rfX');
    b.handL.rotation.y = v('hand');
    b.back.rotation.x = v('back') * 0.8;
    b.tail.rotation.x = v('back') * 0.55;
    const brow = v('brow');
    b.browL.rotation.z = -brow * -0.3; b.browR.rotation.z = brow * -0.3;
    b.browL.position.y = b.browR.position.y = BROW + (brow < 0 ? 0.014 : -0.01 * brow);
    const blink = this.clock % 3.7 > 3.57 ? 0.9 : 0;
    b.eyes.scale.y = Math.max(0.08, 1 - Math.max(blink, v('shut') * 0.9));
    const open = v('open');
    b.open.scale.setScalar(Math.max(0.001, open));
    b.smile.scale.setScalar(Math.max(0.001, open > 0.15 ? 0 : v('smile')));
    b.frown.scale.setScalar(Math.max(0.001, open > 0.15 ? 0 : v('frown')));
  }

  private release(): void {
    const g = geometries.get(this.coarse ? `${this.code}~` : this.code);
    if (g) g.users--;
  }

  dispose(): void {
    this.gone = true;
    this.release();
    this.mesh.skeleton.dispose();
    this.root.removeFromParent();
  }
}

/** Drops cached outfits; for tests. */
export const outfitCount = (): number => geometries.size;
