import * as THREE from 'three';
import { Kit, mesh, paint } from './kit';
import { FONT } from './tileTexture';

const BRIGHT = ['#ff4f86', '#ffc83d', '#3fb6ff', '#6fd267', '#a97bff'];
const signs = new Map<string, THREE.CanvasTexture>();

/** Round badge with the rent multiplier, large enough to read from the whole-board view. */
function signTexture(n: number): THREE.CanvasTexture {
  const known = signs.get(`${n}`);
  if (known) return known;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.translate(128, 128);
  g.fillStyle = '#ffc83d';
  g.beginPath();
  for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, r = i % 2 ? 106 : 124; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.fill();
  g.fillStyle = '#d81f5f';
  g.beginPath(); g.arc(0, 0, 96, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff';
  g.font = `800 118px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(`×${n}`, 0, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  signs.set(`${n}`, t);
  return t;
}

/** A lantern gate that grows with the multiplier: 2 is a gate, 3 adds balloons, 4 drums, 5 a golden star. */
function gate(level: number): THREE.Mesh {
  const k = new Kit();
  const h = 1.75;
  for (const x of [-0.95, 0.95]) {
    k.cyl(0.075, 0.095, h, '#d8322f', { at: [x, h / 2, 0] }, 8);
    k.ball(0.13, '#ffcf4a', { at: [x, h + 0.08, 0] });
  }
  k.box(2.3, 0.15, 0.17, '#d8322f', { at: [0, h - 0.12, 0] });
  k.box(1.9, 0.07, 0.12, '#ffcf4a', { at: [0, h - 0.34, 0] });
  for (let i = 0; i < 5; i++) k.ball(0.15, BRIGHT[i], { at: [-0.7 + i * 0.35, h - 0.56 - (i % 2) * 0.1, 0.02], scale: [1, 1.2, 1] });
  if (level >= 3) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = s * (1.02 + (i - 1) * 0.27), y = h + 0.55 + (i === 1 ? 0.24 : 0);
    k.ball(0.23, BRIGHT[(i + (s > 0 ? 2 : 0)) % 5], { at: [x, y, 0], scale: [1, 1.15, 1] }, 2);
    k.cyl(0.012, 0.012, 0.5, '#fff6e2', { at: [(x + s * 0.95) / 2, h + 0.22, 0] }, 4);
  }
  if (level >= 4) for (const x of [-0.5, 0.5]) {
    k.cyl(0.27, 0.23, 0.36, '#d8322f', { at: [x, 0.2, 0.16] }, 14);
    k.cyl(0.25, 0.25, 0.04, '#fff0d0', { at: [x, 0.4, 0.16] }, 14);
  }
  if (level >= 5) for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
    k.cone(0.17, 0.46, '#ffcf4a', { at: [Math.cos(a) * 0.22, h + 0.36 + Math.sin(a) * 0.22, 0], rot: [0, 0, a - Math.PI / 2], scale: [1, 1, 0.5] }, 4);
  }
  return mesh(k);
}

/** What stands on a space whose rent was multiplied by a festival. */
export class Stall {
  readonly group = new THREE.Group();
  readonly level: number;
  private readonly sign: THREE.Sprite;
  private readonly size: number;
  private readonly height: number;

  constructor(level: number) {
    this.level = level;
    this.size = 1.45 + level * 0.14;
    this.height = level >= 5 ? 3.35 : level >= 3 ? 2.95 : 2.7;
    this.sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTexture(level), depthTest: false }));
    this.sign.renderOrder = 8;
    this.group.add(gate(level), this.sign);
    this.update(0);
  }

  update(time: number): void {
    this.sign.position.y = this.height + Math.sin(time * 2.2) * 0.07;
    this.sign.scale.setScalar(this.size * (1 + Math.sin(time * 2.2) * 0.03));
  }

  dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.material === paint) m.geometry.dispose(); });
    this.sign.material.dispose();
  }
}

export function forgetSigns(): void {
  signs.forEach((t) => t.dispose());
  signs.clear();
}
