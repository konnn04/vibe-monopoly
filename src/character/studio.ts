import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Character, characterMaterial } from './Character';
import { COUNTS, encodeLook, ItemSlot, Look } from './look';
import { SHEET_COLUMNS, SLOTS } from './wardrobeArt';

/** These canvases are small, so ordinary screens get extra pixels for clean edges. */
const SHARP = Math.min(2, Math.max(1.5, globalThis.devicePixelRatio || 1));

/** Something the studio can film. */
export interface Set3D {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update(dt: number): void;
  resize?(aspect: number): void;
  dispose(): void;
}

/**
 * One small WebGL renderer for everything that is not the board: portraits, the wardrobe and the
 * short scenes on event cards. Browsers allow few WebGL contexts, so the canvas moves between places.
 */
class Studio {
  readonly renderer: THREE.WebGLRenderer;
  readonly material: THREE.MeshToonMaterial;
  readonly env: THREE.Texture;
  readonly props: THREE.MeshStandardMaterial;
  private readonly bookings: { host: HTMLElement; set: Set3D }[] = [];
  private readonly watch = new ResizeObserver(() => this.fit());
  private raf = 0;
  private last = 0;
  /** Scenes follow the match: faster when skipping, still when paused. */
  pace: () => number = () => 1;
  /** Set from the 'simpler graphics' option. */
  set low(on: boolean) {
    this.renderer.shadowMap.enabled = !on;
    this.renderer.setPixelRatio(on ? 1 : SHARP);
    this.fit();
  }

  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(SHARP);
    this.renderer.shadowMap.enabled = true;
    this.renderer.domElement.className = 'studio';
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.material = characterMaterial(0.2);
    this.props = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, envMap: this.env, envMapIntensity: 0.45 });
  }

  lights(scene: THREE.Scene, shadow = 2.4): void {
    scene.add(new THREE.HemisphereLight('#fff7ea', '#b9a98e', 1.15));
    const key = new THREE.DirectionalLight('#fff6ea', 1.65);
    key.position.set(-2.2, 4.5, 3.6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -shadow, right: shadow, top: shadow, bottom: -shadow, near: 0.5, far: 12 });
    key.shadow.radius = 4;
    key.shadow.normalBias = 0.02;
    const rim = new THREE.DirectionalLight('#bfe2ff', 0.8);
    rim.position.set(2.5, 2.5, -3);
    scene.add(key, rim);
  }

  /** Films `set` inside `host` until the returned function is called. The newest booking is shown. */
  show(host: HTMLElement, set: Set3D): () => void {
    const booking = { host, set };
    set.camera.aspect = 0;
    this.bookings.push(booking);
    this.watch.observe(host);
    this.place();
    if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); }
    return () => {
      this.bookings.splice(this.bookings.indexOf(booking), 1);
      this.watch.unobserve(host);
      set.dispose();
      this.place();
    };
  }

  private get top() { return this.bookings[this.bookings.length - 1]; }

  private place(): void {
    if (this.top) { this.top.host.append(this.renderer.domElement); this.fit(); }
    else { this.renderer.domElement.remove(); cancelAnimationFrame(this.raf); this.raf = 0; }
  }

  private fit(): void {
    if (!this.top) return;
    const { host, set } = this.top;
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    this.renderer.setSize(w, h, false);
    if (set.camera.aspect !== w / h) { set.camera.aspect = w / h; set.resize?.(w / h); set.camera.updateProjectionMatrix(); }
    this.renderer.render(set.scene, set.camera);
  }

  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    if (!this.top) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.top.set.update(dt * this.pace());
    this.renderer.render(this.top.set.scene, this.top.set.camera);
  };

  private readonly shots = new Map<string, string>();
  private booth?: { scene: THREE.Scene; camera: THREE.PerspectiveCamera };

  /** Photographs a look and keeps the picture under `key`. */
  shoot(key: string, code: string, { y, d, x = 0, yaw = -0.16 }: { y: number; d: number; x?: number; yaw?: number }, size: number, sky: readonly [string, string] | null): string {
    const known = this.shots.get(key);
    if (known) return known;
    if (!this.booth) {
      const scene = new THREE.Scene();
      this.lights(scene);
      this.booth = { scene, camera: new THREE.PerspectiveCamera(24, 1, 0.1, 20) };
    }
    const { scene, camera } = this.booth;
    const who = new Character(code, this.material);
    who.mesh.castShadow = false;
    who.root.rotation.y = yaw;
    scene.add(who.root);
    let z = 0;
    if (key.startsWith('ring-')) {
      who.play('showHand', 0.01).update(0.5);
      who.root.updateMatrixWorld(true);
      const p = who.bones.handL.getWorldPosition(new THREE.Vector3());
      [x, y, z] = [p.x, p.y + 0.03, p.z];
    }
    camera.position.set(x, y + d * 0.04, z + d);
    camera.lookAt(x, y, z);
    const ratio = this.renderer.getPixelRatio();
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(size, size, false);
    this.renderer.render(scene, camera);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    if (sky) {
      const fill = g.createLinearGradient(0, 0, 0, size);
      fill.addColorStop(0, sky[0]);
      fill.addColorStop(1, sky[1]);
      g.fillStyle = fill;
      g.fillRect(0, 0, size, size);
    }
    g.drawImage(this.renderer.domElement, 0, 0);
    const url = c.toDataURL('image/png');
    who.dispose();
    this.renderer.setPixelRatio(ratio);
    this.fit();
    if (this.shots.size > 400) this.shots.clear();
    this.shots.set(key, url);
    return url;
  }
}

let studio: Studio | null = null;
export const getStudio = (): Studio => (studio ??= new Studio());

/** Head-and-shoulders picture of a look, as an image URL. Undefined when the browser has no WebGL. */
export function portrait(code: string): string | undefined {
  try {
    return getStudio().shoot(code, code, { y: 1.27, d: 2.75 }, 192, ['#d8f3f1', '#8fd3cf']);
  } catch (error) {
    console.warn(error);
    return undefined;
  }
}

const FRAMES: Record<ItemSlot, { y: number; d: number; x?: number; yaw?: number }> = {
  hair: { y: 1.24, d: 3.1, yaw: 0.5 }, top: { y: 0.7, d: 1.75, yaw: 0.25 }, bottom: { y: 0.3, d: 1.75, yaw: 0.25 }, shoes: { y: 0.09, d: 0.98, yaw: 0.65 },
  hat: { y: 1.38, d: 3.3, yaw: 0.35 }, face: { y: 1.2, d: 2.3, yaw: 0.3 }, neck: { y: 0.84, d: 2.7, yaw: 0.6 }, ring: { y: 0.5, d: 0.72, yaw: 0.1 },
};
/** What the model wears around the item being shown, so the item stands out. */
const PLAIN: Look = { skin: 2, hair: 1, hairC: 15, top: 0, topC: 1, topC2: 0, bottom: 0, bottomC: 2, shoes: 0, shoesC: 1, hat: 0, hatC: 8, face: 0, faceC: 5, neck: 0, neckC: 19, ring: 0, ringC: 30 };
const SHOWN: Record<ItemSlot, Partial<Look>> = { hair: {}, top: { topC: 30, topC2: 18 }, bottom: { bottomC: 31, top: 8 }, shoes: { shoesC: 8, bottomC: 17, bottom: 1 }, hat: {}, face: { hair: 2 }, neck: { hair: 2 }, ring: {} };

/**
 * Development only: photographs every wardrobe item and saves one sheet per slot in public/wardrobe.
 * Run it from the browser console with `await __wardrobe()` after changing clothes, hair or poses.
 */
export async function saveWardrobe(): Promise<string> {
  const CELL = 256;
  for (const slot of SLOTS) {
    const sheet = document.createElement('canvas');
    sheet.width = CELL * SHEET_COLUMNS;
    sheet.height = CELL * Math.ceil(COUNTS[slot] / SHEET_COLUMNS);
    const g = sheet.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    for (let i = 0; i < COUNTS[slot]; i++) {
      const img = new Image();
      img.src = getStudio().shoot(`${slot}-${i}`, encodeLook({ ...PLAIN, ...SHOWN[slot], [slot]: i }), FRAMES[slot], CELL * 2, null);
      await img.decode();
      g.drawImage(img, (i % SHEET_COLUMNS) * CELL, Math.floor(i / SHEET_COLUMNS) * CELL, CELL, CELL);
    }
    const blob = await new Promise<Blob | null>((r) => sheet.toBlob(r, 'image/webp', 0.86));
    const res = await fetch(`/__wardrobe/${slot}`, { method: 'POST', body: blob });
    if (!res.ok) throw new Error(await res.text());
  }
  return 'Saved in public/wardrobe';
}
if (import.meta.env?.DEV) Object.assign(window, { __wardrobe: saveWardrobe, __studio: getStudio });
