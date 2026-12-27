import * as THREE from 'three';

const N = 96;

/**
 * Snow that settles on the board. It is thick on the lawn and only a dusting on the spaces, so names stay
 * readable. Pointers and figures plough through it and leave it heaped along the sides.
 */
export class SnowCover {
  readonly mesh: THREE.Mesh;
  private readonly depth = new Float32Array((N + 1) ** 2);
  private readonly limit = new Float32Array((N + 1) ** 2);
  private readonly grain = new Float32Array((N + 1) ** 2);
  private readonly base = new Float32Array((N + 1) ** 2);
  private readonly tile = new Uint8Array((N + 1) ** 2);
  private readonly pos: THREE.BufferAttribute;
  private readonly col: THREE.BufferAttribute;
  private readonly size: number;
  private wait = 0;
  private dirty = true;
  private readonly tint: THREE.Color;

  constructor(half: number, lawn: number, night: boolean) {
    this.size = half * 2 + 1;
    this.tint = new THREE.Color(night ? '#a9bee2' : '#ffffff');
    const geo = new THREE.PlaneGeometry(this.size, this.size, N, N).rotateX(-Math.PI / 2);
    this.pos = geo.getAttribute('position') as THREE.BufferAttribute;
    this.col = new THREE.BufferAttribute(new Float32Array(this.pos.count * 4), 4);
    geo.setAttribute('color', this.col);
    this.pos.setUsage(THREE.DynamicDrawUsage);
    this.col.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.pos.count; i++) {
      const x = this.pos.getX(i), z = this.pos.getZ(i), far = Math.max(Math.abs(x), Math.abs(z));
      const wave = Math.sin(x * 1.1 + Math.sin(z * 0.7) * 1.6) * 0.5 + Math.sin(z * 1.4 + x * 0.5) * 0.5;
      this.grain[i] = 0.75 + wave * 0.25 + Math.random() * 0.12;
      const onLawn = far < lawn - 0.05, onRim = far > half;
      this.tile[i] = onLawn || onRim ? 0 : 1;
      // Dice are thrown in the middle, so less gathers there.
      this.limit[i] = onLawn ? (Math.hypot(x, z) < lawn * 0.74 ? 0.13 : 0.3) : onRim ? 0.16 : 0.05;
      this.base[i] = onLawn ? 0.125 : onRim ? -0.11 : 0.232;
    }
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  /** Clears a path around a point on the board and heaps the snow along its edge. True if there was any. */
  plough(x: number, z: number, radius: number): boolean {
    const step = this.size / N, wide = radius * 1.7;
    const cx = (x + this.size / 2) / step, cz = (z + this.size / 2) / step, r = Math.ceil(wide / step);
    let moved = 0;
    for (let j = Math.max(0, Math.floor(cz) - r); j <= Math.min(N, Math.ceil(cz) + r); j++) {
      for (let i = Math.max(0, Math.floor(cx) - r); i <= Math.min(N, Math.ceil(cx) + r); i++) {
        const d = Math.hypot(i - cx, j - cz) * step, at = j * (N + 1) + i;
        if (d < radius) {
          const gone = this.depth[at] * (1 - (d / radius) ** 2) * 0.85;
          this.depth[at] -= gone;
          moved += gone;
        } else if (d < wide && !this.tile[at] && this.depth[at] > 0.03) {
          // Clumps rather than an even wall.
          const lump = Math.max(0, Math.sin(i * 1.9) * Math.sin(j * 2.3) + 0.35);
          this.depth[at] = Math.min(this.limit[at] * 2.1, this.depth[at] + lump * 0.05);
        }
      }
    }
    if (moved > 0.02) this.dirty = true;
    return moved > 0.25;
  }

  /** `fall` is how hard it is snowing, 0 to 1. */
  update(dt: number, fall: number): void {
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.2;
      if (fall > 0.05) {
        for (let i = 0; i < this.depth.length; i++) {
          const top = this.limit[i] * this.grain[i];
          // Fills up in about half a minute; heaps sink back slowly.
          if (this.depth[i] < top) this.depth[i] = Math.min(top, this.depth[i] + top * fall * 0.0085);
          else this.depth[i] += (top - this.depth[i]) * 0.012;
        }
        this.dirty = true;
      }
    }
    if (!this.dirty) return;
    this.dirty = false;
    const w = N + 1, { r, g, b } = this.tint;
    for (let i = 0; i < this.depth.length; i++) {
      const d = this.depth[i], x = i % w;
      this.pos.setY(i, this.base[i] + d);
      // Light from the upper left, taken from the slope.
      const slope = (x ? d - this.depth[i - 1] : 0) + (i >= w ? d - this.depth[i - w] : 0);
      const lit = Math.max(0.68, Math.min(1.05, 0.97 + slope * 2.6));
      const alpha = this.tile[i] ? Math.min(0.42, (d / 0.05) * 0.42 * this.grain[i]) : Math.min(0.97, d * 13);
      this.col.setXYZW(i, r * lit * 0.97, g * lit * 0.985, b * Math.min(1, lit + 0.05), alpha);
    }
    this.pos.needsUpdate = true;
    this.col.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
