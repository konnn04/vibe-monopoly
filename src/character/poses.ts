/**
 * Hand-written motion. Every pose is a few numbers; anything left out is 0.
 * Limbs: F forward swing, O outward, T twist, E elbow bend, K knee bend.
 */
export const KEYS = [
  'y', 'x', 'z', 'yaw', 'roll', 'pitch', 'chestX', 'chestY', 'chestZ', 'headX', 'headY', 'headZ',
  'laF', 'laO', 'laT', 'laE', 'raF', 'raO', 'raT', 'raE', 'llF', 'llO', 'llK', 'rlF', 'rlO', 'rlK', 'lfX', 'rfX',
  'brow', 'smile', 'frown', 'open', 'shut', 'back', 'hand',
] as const;
export type PoseKey = (typeof KEYS)[number];
export type Pose = Partial<Record<PoseKey, number>>;

const { sin, cos, abs, max, min, PI } = Math;
const step = (t: number, a: number, b: number): number => { const k = min(1, max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
/** 0 → 1 → 0 between a and d. */
const bump = (t: number, a: number, b: number, c: number, d: number): number => step(t, a, b) * (1 - step(t, c, d));

const stride = (p: number, swing: number, knee: number, arm: number, elbow: number, lean: number, hop: number): Pose => ({
  llF: sin(p) * swing, rlF: -sin(p) * swing,
  llK: max(0, sin(p - 1.9)) * knee + 0.08, rlK: max(0, sin(p + PI - 1.9)) * knee + 0.08,
  lfX: sin(p) * 0.25, rfX: -sin(p) * 0.25,
  laF: -sin(p) * arm, raF: sin(p) * arm, laO: 0.14, raO: 0.14, laE: elbow + sin(p) * -0.2, raE: elbow + sin(p) * 0.2,
  y: abs(cos(p)) * hop - hop * 0.5, pitch: lean, chestY: sin(p) * 0.14, headY: -sin(p) * 0.08, roll: sin(p) * 0.03, headX: -lean * 0.6, smile: 1, back: 0.25 + abs(sin(p)) * 0.2,
});
const sit: Pose = { llF: 1.5, rlF: 1.5, llK: 1.35, rlK: 1.35, llO: 0.1, rlO: 0.1, smile: 1 };

export const ANIMS = {
  idle: (t: number): Pose => ({
    y: sin(t * 2.1) * 0.004, chestX: sin(t * 2.1) * 0.014, laO: 0.13 + sin(t * 2.1) * 0.02, raO: 0.13 + sin(t * 2.1) * 0.02, laE: 0.16, raE: 0.16,
    headY: sin(t * 0.7) * 0.16 * (sin(t * 0.31) > 0 ? 1 : 0.25), headZ: sin(t * 0.9) * 0.03, chestY: sin(t * 0.7) * 0.03, llO: 0.03, rlO: 0.03, smile: 1, back: 0.06 + sin(t * 2.1) * 0.02,
  }),
  walk: (t: number): Pose => stride(t * 9.5, 0.62, 0.95, 0.55, 0.32, 0.05, 0.035),
  run: (t: number): Pose => ({ ...stride(t * 14.5, 1.02, 1.6, 0.95, 1.45, 0.24, 0.085), open: 0.55, smile: 0, back: 0.8 }),
  scooter: (t: number): Pose => ({ ...sit, y: sin(t * 26) * 0.004, llF: 1.18, rlF: 1.18, llK: 1.02, rlK: 1.02, laF: 1.02, raF: 1.02, laO: 0.1, raO: 0.1, laE: 0.28, raE: 0.28, pitch: 0.07, headY: sin(t * 1.7) * 0.12, back: 0.75 }),
  drive: (t: number): Pose => ({ ...sit, y: sin(t * 22) * 0.003, laF: 1.18, raF: 1.18, laE: 0.42 + sin(t * 3.4) * 0.12, raE: 0.42 - sin(t * 3.4) * 0.12, headZ: sin(t * 3.4) * 0.05, open: 0.3, smile: 1, back: 0.5 }),
  fly: (t: number): Pose => ({ ...sit, laF: 0.5, laO: 2.3 + sin(t * 9) * 0.22, laE: 0.2, raF: 1.1, raE: 0.4, headX: -0.1, open: 1, smile: 0, back: 0.8 }),
  /** Sitting on the swing under the helicopter, holding both ropes. */
  hang: (t: number): Pose => ({ ...sit, laO: 2.2, raO: 2.2, laE: 0.15, raE: 0.15, llF: 1.4 + sin(t * 5) * 0.12, rlF: 1.4 - sin(t * 5) * 0.12, llK: 1.1 + sin(t * 5) * 0.35, rlK: 1.1 - sin(t * 5) * 0.35, open: 0.6, smile: 0, brow: -0.6, headX: 0.12, headZ: sin(t * 2.5) * 0.06, back: 0.4 }),

  jump: (t: number): Pose => {
    const p = (t * 1.55) % 1, air = max(0, sin(min(1, max(0, (p - 0.18) / 0.62)) * PI)), dip = bump(p, 0, 0.12, 0.14, 0.24) + bump(p, 0.78, 0.86, 0.88, 1);
    return { y: air * 0.34 - dip * 0.09, laF: 0.2 + air * 0.2, raF: 0.2 + air * 0.2, laO: 0.5 + air * 2.2, raO: 0.5 + air * 2.2, laE: 0.5 - air * 0.3, raE: 0.5 - air * 0.3, llK: dip * 1.1 + air * 0.9, rlK: dip * 1.1 + air * 0.5, llF: dip * 0.55 + air * 0.25, rlF: dip * 0.55, open: 1, headX: -air * 0.16, back: air * 0.6 };
  },
  flex: (t: number): Pose => { const b = sin(t * 5) * 0.5 + 0.5; return { laO: 1.5 + b * 0.1, raO: 1.5 + b * 0.1, laE: 1.9 + b * 0.3, raE: 1.9 + b * 0.3, laT: 1.5, raT: -1.5, chestX: -0.1, y: -0.01 * b, smile: 1, brow: 0.5, headZ: sin(t * 2.5) * 0.08, llO: 0.12, rlO: 0.12 }; },
  dance: (t: number): Pose => {
    const p = t * 7.4, s = sin(p), side = sin(p / 2);
    return { x: side * 0.09, y: abs(s) * 0.05 - 0.03, roll: side * 0.09, chestZ: -side * 0.16, chestY: side * 0.35, headZ: side * 0.18, laO: 1.5 + s * 0.6, raO: 1.5 - s * 0.6, laE: 1.3 + side * 0.5, raE: 1.3 - side * 0.5, llF: max(0, side) * 0.5, rlF: max(0, -side) * 0.5, llK: max(0, side) * 0.8 + 0.1, rlK: max(0, -side) * 0.8 + 0.1, llO: 0.12, rlO: 0.12, open: 0.7, back: 0.3 };
  },
  disco: (t: number): Pose => { const p = t * 6, up = sin(p) > 0 ? 1 : 0, k = abs(sin(p)); return { yaw: sin(t * 1.9) * 0.5, y: -0.03 * k, laF: 0.3, laO: up * 2.6 * k + 0.3, raO: (1 - up) * 2.6 * k + 0.3, laE: 0.3, raE: 0.3, chestZ: sin(p) * 0.15, llK: 0.25 * k, rlK: 0.25 * k, llF: 0.12 * k, rlF: 0.12 * k, llO: 0.2, rlO: 0.2, smile: 1, brow: 0.3 }; },
  wave: (t: number): Pose => ({ ...ANIMS.idle(t), raO: 2.5, raE: 0.35 + sin(t * 11) * 0.35, raF: 0.1, headZ: 0.1, open: 0.7, smile: 0 }),
  clap: (t: number): Pose => { const c = abs(sin(t * 9)); return { laF: 1.15, raF: 1.15, laE: 0.95, raE: 0.95, laT: -0.35 - c * 0.45, raT: 0.35 + c * 0.45, y: c * 0.012, headZ: sin(t * 4) * 0.06, smile: 1, laO: 0.1, raO: 0.1 }; },
  /** Left hand held up with its back to the viewer, to show a ring. */
  showHand: (t: number): Pose => ({ ...ANIMS.idle(t), laF: 0.95, laE: 1.85, laO: 0.18, hand: 1.35 + sin(t * 1.5) * 0.22, headY: 0.25, headX: 0.12 }),
  think: (t: number): Pose => ({ ...ANIMS.idle(t), raF: 1.02, raE: 2.15, raO: -0.12, raT: 0.5, laF: 0.62, laE: 1.5, laT: -1.1, headZ: 0.15 + sin(t * 1.6) * 0.05, headX: -0.08, headY: 0.18, brow: 0.6, smile: 0.4 }),
  shrug: (t: number): Pose => { const k = bump(t % 2.4, 0, 0.25, 1.7, 2.1); return { laO: 0.25 + k * 0.45, raO: 0.25 + k * 0.45, laF: k * 0.5, raF: k * 0.5, laE: 0.2 + k * 1.2, raE: 0.2 + k * 1.2, laT: k * 0.9, raT: -k * 0.9, headZ: k * 0.22, chestX: k * 0.04, brow: -k * 0.7, frown: 1 }; },
  shock: (t: number): Pose => { const k = step(t, 0, 0.16); return { y: bump(t, 0, 0.1, 0.12, 0.28) * 0.14, laF: k * 0.95, raF: k * 0.95, laE: k * 2.35, raE: k * 2.35, laO: 0.25, raO: 0.25, chestX: -k * 0.12, headX: -k * 0.12, open: 1.35, brow: -1, x: sin(t * 46) * 0.006, llO: 0.1, rlO: 0.1 }; },
  sad: (t: number): Pose => ({ chestX: 0.3 + sin(t * 2) * 0.02, headX: 0.42, headY: sin(t * 2.3) * 0.12, laF: 0.24, raF: 0.24, laE: 0.12, raE: 0.12, laO: 0.05, raO: 0.05, frown: 1, brow: -1, shut: 0.3, y: sin(t * 2) * 0.004 }),
  cry: (t: number): Pose => { const s = abs(sin(t * 9)); return { y: -0.27, llF: 1.5, rlF: 1.5, llK: 2.35, rlK: 2.35, pitch: 0.12, chestX: 0.2 + s * 0.06, headX: 0.2 + s * 0.05, laF: 1.35, raF: 1.35, laE: 2.1, raE: 2.1, laT: -0.35, raT: 0.35, frown: 1, open: 0.5, brow: -1, shut: 1 }; },
  give: (t: number): Pose => { const k = step(t, 0.1, 0.45); return { raF: k * 1.4, raE: 0.35 - k * 0.1, laF: 0.1, laE: 0.2, laO: 0.1, chestX: k * 0.1, chestY: k * 0.18, headX: 0.12 + k * 0.1, frown: 1, brow: -0.8, y: sin(t * 2) * 0.004 }; },
  take: (t: number): Pose => { const k = step(t, 0.15, 0.5), b = abs(sin(t * 7)) * step(t, 0.7, 0.9); return { laF: k * 1.15, raF: k * 1.15, laE: 0.5, raE: 0.5, laT: -0.15, raT: 0.15, y: b * 0.05, headZ: sin(t * 3.5) * 0.07, open: k * 0.8, smile: 1 - k, brow: 0.3 }; },
  hammer: (t: number): Pose => { const p = (t * 2.6) % 1, up = p < 0.6 ? step(p, 0, 0.55) : 1 - step(p, 0.6, 0.72); return { raF: 0.75 + up * 1.65, raE: 0.35 + up * 0.75, raO: 0.05, laF: 0.75, laE: 0.6, laT: -0.2, chestX: 0.24 - up * 0.26, chestY: 0.2 - up * 0.2, headX: 0.12, llF: 0.35, llK: 0.35, rlF: -0.12, rlK: 0.2, y: -0.035, smile: 1, brow: 0.8 }; },
  plant: (t: number): Pose => { const up = 1 - step(t, 0.35, 0.55); return { laF: 1.0 + up * 1.4, raF: 1.0 + up * 1.4, laE: 0.35, raE: 0.35, laT: -0.35, raT: 0.35, y: up * 0.05 - (1 - up) * 0.04 * (1 - step(t, 0.6, 0.9)), chestX: (1 - up) * 0.2, headX: (1 - up) * 0.1 - up * 0.12, llO: 0.12, rlO: 0.12, llK: (1 - up) * 0.2, rlK: (1 - up) * 0.2, open: 1, brow: 0.6 }; },
  shake: (t: number): Pose => { const k = step(t, 0.1, 0.4); return { raF: k * (1.2 + sin(t * 13) * 0.13 * k), raE: 0.5 * k, raT: k * 0.25, laO: 0.12, laE: 0.2, chestX: k * 0.07, smile: 1, headX: sin(t * 6.5) * 0.06 }; },
  refuse: (t: number): Pose => ({ laF: 0.75, raF: 0.75, laE: 1.75, raE: 1.75, laT: -1.0, raT: 1.0, headY: sin(t * 8) * 0.38, frown: 1, brow: 1 }),
  card: (t: number): Pose => { const k = step(t, 0.05, 0.35); return { ...ANIMS.idle(t), laF: k * 1.25, raF: k * 1.25, laE: 0.95, raE: 0.95, laT: -0.45 * k, raT: 0.45 * k, headX: 0.1, open: 0.5, smile: 0, brow: -0.4 }; },
  bow: (t: number): Pose => { const k = bump(t, 0.1, 0.5, 1.1, 1.5); return { ...ANIMS.idle(t), chestX: k * 0.85, headX: k * 0.25, raF: k * 0.9, raE: 1.3 * k, raT: 0.8 * k, laF: -k * 0.35 }; },
  throwDice: (t: number): Pose => { const w = bump(t, 0, 0.16, 0.2, 0.34), r = step(t, 0.2, 0.36) * (1 - step(t, 0.7, 1)); return { raF: -w * 0.8 + r * 1.7, raE: 0.9 * w + 0.15, raO: 0.1, laO: 0.25, chestY: w * -0.4 + r * 0.35, chestX: r * 0.18, llF: r * 0.3, llK: r * 0.3, open: r, smile: 1 - r, brow: 0.5 }; },
} satisfies Record<string, (t: number) => Pose>;

export type AnimName = keyof typeof ANIMS;
