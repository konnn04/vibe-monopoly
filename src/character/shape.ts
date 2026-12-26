import { J } from './body';
import { B, Shape, V3, Weights } from './sew';

/**
 * Chibi proportions. Clothes and body are modelled at everyday proportions, then every corner is moved here:
 * short legs, a compact torso and a head about two fifths of the height.
 */
const ALL = 1.12;
const LEG = 0.66, BODY = 0.8, ARM = 0.7, HAND = 1.0, HEAD = 1.3;
const HIP_Y = J.hip * LEG;
const body = (y: number): number => (y < J.hip ? y * LEG : HIP_Y + (y - J.hip) * BODY);
const SHOULDER_Y = body(J.shoulder);
const arm = (y: number): number => SHOULDER_Y + (y - J.shoulder) * (y > J.shoulder ? BODY : ARM);
const WRIST_Y = arm(J.wrist);
const NECK = 1.185, NECK_Y = body(NECK) - 0.028;

const heads = new Set([B.head, B.eyes, B.browL, B.browR, B.smile, B.frown, B.open, B.tail]);
const arms = new Set([B.armL, B.foreL, B.armR, B.foreR]);
const hands = new Set([B.handL, B.handR]);
const feet = new Set([B.footL, B.footR]);

/** Where one bone's part of the figure puts a point, and how much it stretches there. */
function place(bone: number, x: number, y: number, z: number): [V3, V3] {
  if (heads.has(bone)) return [[x * HEAD, NECK_Y + (y - NECK) * HEAD, z * HEAD], [HEAD, HEAD, HEAD]];
  if (hands.has(bone)) { const c = Math.sign(x) * J.armX; return [[c + (x - c) * HAND, WRIST_Y + (y - J.wrist) * HAND, z * HAND], [HAND, HAND, HAND]]; }
  if (arms.has(bone)) return [[x, arm(y), z], [1, y > J.shoulder ? BODY : ARM, 1]];
  if (feet.has(bone)) return [[x, y * 0.84, z * 0.96], [1, 0.84, 0.96]];
  return [[x, body(y), z], [1, y < J.hip ? LEG : BODY, 1]];
}

export const chibi: Shape = (x, y, z, w: Weights) => {
  const at: V3 = [0, 0, 0], scale: V3 = [0, 0, 0];
  for (const [bone, share] of w) {
    const [p, s] = place(bone, x, y, z);
    for (let i = 0; i < 3; i++) { at[i] += p[i] * share * ALL; scale[i] += s[i] * share * ALL; }
  }
  return { at, scale };
};
/** The same for a single joint. */
export const joint = (bone: number, x: number, y: number, z: number): V3 => chibi(x, y, z, [[bone, 1]]).at;
