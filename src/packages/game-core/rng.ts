import { RandomSource } from './types';

/**
 * Deterministic Mulberry32 PRNG implementing RandomSource.
 * Guarantees identical game outcomes given the same initial seed and command sequence.
 */
export class SeededRandomSource implements RandomSource {
  private state: number;

  constructor(seed: number = 20261030) {
    this.state = seed >>> 0 || 1;
  }

  nextInt(min: number, max: number): number {
    const low = Math.ceil(Math.min(min, max));
    const high = Math.floor(Math.max(min, max));
    if (low === high) return low;

    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const normalized = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return low + Math.floor(normalized * (high - low + 1));
  }

  getSeedState(): number {
    return this.state >>> 0;
  }
}

/**
 * Deterministic Fisher-Yates shuffle using the provided RandomSource.
 */
export function shuffleDeterministic<T>(items: readonly T[], rng: RandomSource): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = rng.nextInt(0, i);
    const temp = result[i];
    result[i] = result[j];
    result[j] = temp;
  }
  return result;
}
