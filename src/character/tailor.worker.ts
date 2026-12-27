import { dress } from './garments';
import { decodeLook } from './look';

export interface Sewn { id: number; attributes: Record<string, { array: ArrayBufferView; size: number; normalized: boolean }>; index: ArrayBufferView | null }

/** Builds outfits away from the screen's own thread: one takes 60 to 120 ms, long enough to be felt. */
self.onmessage = ({ data }: MessageEvent<{ id: number; code: string; coarse: boolean }>) => {
  const g = dress(decodeLook(data.code), data.coarse);
  const out: Sewn = { id: data.id, attributes: {}, index: g.index?.array ?? null };
  for (const [name, a] of Object.entries(g.attributes)) out.attributes[name] = { array: a.array as ArrayBufferView, size: a.itemSize, normalized: a.normalized };
  const buffers = new Set([...Object.values(out.attributes).map((a) => a.array.buffer), ...(out.index ? [out.index.buffer] : [])]);
  (self as unknown as Worker).postMessage(out, [...buffers] as Transferable[]);
};
