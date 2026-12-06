import type { PartsLayout, Tracks, Vec } from "./types";

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Clockwise screen angle (degrees) of the bone a->b for a part that hangs DOWN at rest (limbs). Track y is UP. */
export const downAngle = (a: Vec, b: Vec) => deg(Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])));
/** Same for a part that points UP at rest (torso, head). */
export const upAngle = (a: Vec, b: Vec) => deg(Math.atan2(b[0] - a[0], b[1] - a[1]));
/** Unit vectors in SCREEN space (y down) after rotating the rest direction clockwise by `a` degrees. */
export const downDir = (a: number): Vec => [-Math.sin(rad(a)), Math.cos(rad(a))];
export const upDir = (a: number): Vec => [Math.sin(rad(a)), -Math.cos(rad(a))];

export const pointAt = (t: Tracks, joint: string, i: number, flip = false): Vec => {
  const series = t.joints[joint];
  if (!series) throw new Error(`tracks have no joint '${joint}'`);
  const p = series[Math.min(Math.max(0, i), t.frames - 1)];
  return [flip ? -p[0] : p[0], p[1]];
};

export type PoseSolution = {
  k: number;                       // px per art px
  torsoAngle: number; headAngle: number;
  neck: Vec; headAt: Vec; shoulder: Vec; hipJoint: Vec;
  shoulderR: Vec; shoulderL: Vec; hipR: Vec; hipL: Vec;   // equal to shoulder / hipJoint unless layout.lateral
  armR: ArmSolution; armL: ArmSolution; legR: LegSolution; legL: LegSolution;
  groundDrop: number;              // art px to lower the hips so the lowest foot sits on the ground
};
export type ArmSolution = { a1: number; a2: number; elbow: Vec; wrist: Vec };
export type LegSolution = { a1: number; a2: number; knee: Vec; ankle: Vec; footAngle: number };

const add = (p: Vec, v: Vec, len: number, k: number): Vec => [p[0] + v[0] * len * k, p[1] + v[1] * len * k];

/**
 * Forward kinematics in the character's OWN art space (hips at the origin, screen y down), taking only angles from
 * the tracks. `legPx` is the on-screen length of the character's hip-to-ankle (so scale = legPx / layout.legArt).
 */
export const solvePose = (t: Tracks, i: number, layout: PartsLayout, legPx: number, flip = false): PoseSolution => {
  const k = legPx / layout.legArt;
  const P = (j: string) => pointAt(t, j, i, flip);
  const tA = upAngle(P("hips"), P("neck")), hdA = upAngle(P("neck"), P("head"));
  const O: Vec = [0, 0];
  const neck = add(O, upDir(tA), layout.torso, k);
  const headAt = layout.headLift ? add(neck, upDir(hdA), layout.headLift, k) : neck;
  const shoulder = add(O, upDir(tA), layout.shoulder, k);
  const lat = (a: string, b: string, scale: number): number => (layout.lateral ? (P(a)[0] - (P(a)[0] + P(b)[0]) / 2) * scale : 0);
  const shR: Vec = [shoulder[0] + lat("shR", "shL", legPx), shoulder[1]], shL: Vec = [shoulder[0] + lat("shL", "shR", legPx), shoulder[1]];
  const arm = (sh: string, el: string, wr: string, shoulder: Vec): ArmSolution => {
    const a1 = downAngle(P(sh), P(el)), a2 = downAngle(P(el), P(wr));
    const elbow = add(shoulder, downDir(a1), layout.upperArm, k);
    return { a1, a2, elbow, wrist: add(elbow, downDir(a2), layout.foreArm, k) };
  };
  const hipJoint = add(O, [0, 1], layout.hipDrop, k);
  const hpR: Vec = [hipJoint[0] + lat("hpR", "hpL", legPx), hipJoint[1]], hpL: Vec = [hipJoint[0] + lat("hpL", "hpR", legPx), hipJoint[1]];
  const leg = (hp: string, kn: string, an: string, to: string, hipJoint: Vec): LegSolution => {
    const a1 = downAngle(P(hp), P(kn)), a2 = downAngle(P(kn), P(an));
    const knee = add(hipJoint, downDir(a1), layout.thigh, k), ankle = add(knee, downDir(a2), layout.shin, k);
    const A = P(an), B = P(to);
    return { a1, a2, knee, ankle, footAngle: -deg(Math.atan2(B[1] - A[1], B[0] - A[0])) };
  };
  const legR = leg("hpR", "knR", "anR", "toR", hpR), legL = leg("hpL", "knL", "anL", "toL", hpL);
  return {
    k, torsoAngle: tA, headAngle: hdA, neck, headAt, shoulder, hipJoint, shoulderR: shR, shoulderL: shL, hipR: hpR, hipL: hpL,
    armR: arm("shR", "elR", "wrR", shR), armL: arm("shL", "elL", "wrL", shL), legR, legL,
    groundDrop: Math.max(legR.ankle[1], legL.ankle[1]) + layout.footLift * k,
  };
};
