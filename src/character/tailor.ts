import * as THREE from 'three';
import { dress } from './garments';
import { decodeLook } from './look';
import type { Sewn } from './tailor.worker';

let worker: Worker | null | undefined;
let seq = 0;
const waiting = new Map<number, { code: string; coarse: boolean; done: (g: THREE.BufferGeometry) => void }>();
const here = (code: string, coarse: boolean) => dress(decodeLook(code), coarse);

function start(): Worker | null {
  if (worker !== undefined) return worker;
  const fail = () => {
    // Blocked or broken: sew on the main thread from now on.
    worker = null;
    waiting.forEach((w) => w.done(here(w.code, w.coarse)));
    waiting.clear();
  };
  try {
    worker = new Worker(new URL('./tailor.worker.ts', import.meta.url), { type: 'module' });
    worker.onerror = fail;
    worker.onmessage = ({ data }: MessageEvent<Sewn>) => {
      const g = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(data.attributes)) g.setAttribute(name, new THREE.BufferAttribute(a.array as THREE.TypedArray, a.size, a.normalized));
      if (data.index) g.setIndex(new THREE.BufferAttribute(data.index as THREE.TypedArray, 1));
      waiting.get(data.id)?.done(g);
      waiting.delete(data.id);
    };
  } catch {
    worker = null;
  }
  return worker;
}

/** Sews an outfit in the background. */
export function sew(code: string, coarse: boolean): Promise<THREE.BufferGeometry> {
  const w = start();
  if (!w) return Promise.resolve(here(code, coarse));
  return new Promise((done) => {
    const id = ++seq;
    waiting.set(id, { code, coarse, done });
    w.postMessage({ id, code, coarse });
  });
}
