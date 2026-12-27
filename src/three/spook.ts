import * as THREE from 'three';
import { Kit } from './kit';

const BATS = 14, GHOSTS = 3;

function ghost(): THREE.BufferGeometry {
  // A sheet: round on top, wavy at the hem.
  const pts = [[0.02, 0.78], [0.2, 0.74], [0.35, 0.6], [0.41, 0.38], [0.42, 0.1], [0.47, -0.2], [0.56, -0.5]].map(([x, y]) => new THREE.Vector2(x, y)).reverse();
  const sheet = new THREE.LatheGeometry(pts, 20);
  const p = sheet.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < -0.1) p.setY(i, y - (0.5 + Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 5) * 0.5) * 0.24 * ((-0.1 - y) / 0.4));
  }
  const k = new Kit();
  k.add(sheet, '#f4f6ff');
  for (const x of [-1, 1]) {
    k.ball(0.075, '#23233a', { at: [x * 0.15, 0.42, 0.36], scale: [0.8, 1.3, 0.6] }, 1);
    k.ball(0.06, '#ffb7c8', { at: [x * 0.27, 0.26, 0.32], scale: [1, 0.6, 0.4] }, 0);
    k.ball(0.11, '#f4f6ff', { at: [x * 0.47, 0.12, 0.12], scale: [1.3, 0.8, 0.8] }, 1);
  }
  k.ball(0.07, '#23233a', { at: [0, 0.2, 0.41], scale: [0.9, 1.2, 0.5] }, 1);
  return k.geometry();
}

/** The cut-out face of a pumpkin, drawn as light. Sits just in front of a pumpkin of radius 0.5. */
export function pumpkinFace(): THREE.BufferGeometry {
  const s: THREE.Shape[] = [];
  const tri = (...p: number[]) => { const t = new THREE.Shape(); t.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) t.lineTo(p[i], p[i + 1]); s.push(t); };
  tri(-0.3, 0.04, -0.08, 0.04, -0.19, 0.24);
  tri(0.08, 0.04, 0.3, 0.04, 0.19, 0.24);
  tri(-0.05, -0.05, 0.05, -0.05, 0, 0.05);
  tri(-0.34, -0.08, -0.22, -0.13, -0.15, -0.08, -0.07, -0.15, 0, -0.09, 0.07, -0.15, 0.15, -0.08, 0.22, -0.13, 0.34, -0.08, 0.2, -0.27, 0, -0.32, -0.2, -0.27);
  const g = new THREE.ShapeGeometry(s);
  const p = g.attributes.position;
  // Wrap it around the round front.
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sqrt(Math.max(0.01, 0.36 - p.getX(i) ** 2 * 1.1 - p.getY(i) ** 2 * 0.9)));
  return g;
}

/** Halloween: bats over the far side of the board, ghosts drifting around it and candle light in the pumpkins. */
export class SpookParty {
  readonly group = new THREE.Group();
  private readonly bats: THREE.InstancedMesh;
  private readonly ghosts: THREE.Mesh[] = [];
  private readonly sheet = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.86, emissive: '#7f8fd0', emissiveIntensity: 0.35 });
  private readonly candle = new THREE.MeshBasicMaterial({ color: '#ffd23f', side: THREE.DoubleSide });
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly s = new THREE.Vector3();
  private readonly p = new THREE.Vector3();

  /** `turn` is the board's rotation: everything here is placed as the viewer sees it. `pumpkins` are x, y, z, size in that frame. */
  constructor(private readonly half: number, turn: number, pumpkins: readonly (readonly [number, number, number, number])[]) {
    this.group.rotation.y = -turn;
    const wing = new THREE.BufferGeometry();
    // One wing with a scalloped edge, and half of the body.
    wing.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, -0.16, 0, 0, 0.2, 0.42, 0, -0.2, 0, 0, 0.2, 0.36, 0, 0.1, 0.42, 0, -0.2,
      0.36, 0, 0.1, 0.72, 0, 0.12, 0.42, 0, -0.2, 0.42, 0, -0.2, 0.72, 0, 0.12, 1, 0, 0.02,
    ], 3));
    this.bats = new THREE.InstancedMesh(wing, new THREE.MeshBasicMaterial({ color: '#1d1433', side: THREE.DoubleSide }), BATS * 2);
    this.bats.frustumCulled = false;
    this.bats.count = 0;
    this.group.add(this.bats);
    const shape = ghost();
    for (let i = 0; i < GHOSTS; i++) {
      const g = new THREE.Mesh(shape, this.sheet);
      this.ghosts.push(g);
      this.group.add(g);
    }
    const face = pumpkinFace();
    for (const [x, y, z, size] of pumpkins) {
      const f = new THREE.Mesh(face, this.candle);
      f.position.set(x, y, z);
      f.scale.setScalar(size);
      this.group.add(f);
    }
  }

  update(time: number, calm: boolean, low: boolean): void {
    const t = calm ? 0 : time;
    this.candle.color.set('#ffb52e').lerp(new THREE.Color('#fff0a0'), 0.5 + Math.sin(t * 7) * 0.2 + Math.sin(t * 17) * 0.15);
    const n = calm ? 0 : low ? 5 : BATS;
    for (let i = 0; i < n; i++) {
      // A loose flock on a wide flat loop behind the board.
      const a = t * 0.42 + i * 0.31 + Math.sin(t * 0.7 + i) * 0.14;
      const rx = this.half * (1.35 + (i % 4) * 0.12);
      this.p.set(Math.cos(a) * rx, 5.2 + (i % 5) * 0.55 + Math.sin(t * 2 + i * 1.7) * 0.4, -this.half * 1.15 + Math.sin(a) * this.half * 0.42);
      const way = Math.atan2(-Math.sin(a) * rx, Math.cos(a) * this.half * 0.42);
      const beat = Math.sin(t * 13 + i * 2.1) * 0.75 + 0.15;
      const size = 0.62 + (i % 3) * 0.12;
      for (const side of [1, -1]) {
        this.e.set(0.35, way, side * beat, 'YXZ');
        this.m.compose(this.p, this.q.setFromEuler(this.e), this.s.set(size * side, size, size));
        this.bats.setMatrixAt(i * 2 + (side > 0 ? 0 : 1), this.m);
      }
    }
    this.bats.count = n * 2;
    this.bats.instanceMatrix.needsUpdate = true;
    // Ghosts keep to the water outside the corners, so they never cover a space.
    const r = this.half * Math.SQRT2 * 1.12;
    this.ghosts.forEach((g, i) => {
      const a = t * 0.09 + (i * Math.PI * 2) / GHOSTS + 0.5;
      g.position.set(Math.cos(a) * r, 1.1 + Math.sin(t * 1.3 + i * 2) * 0.35, Math.sin(a) * r);
      g.rotation.set(Math.sin(t * 1.1 + i) * 0.12, Math.sin(t * 0.6 + i) * 0.5, Math.sin(t * 0.9 + i) * 0.12);
      g.scale.setScalar(1.45);
    });
  }
}
