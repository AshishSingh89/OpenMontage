import React from "react";
import type { PartIds, PartsSkin, StickSkin, Tracks, Vec, View } from "./types";
import { pointAt, solvePose } from "./solve";

export type SkeletonPlayerProps = {
  tracks: Tracks;
  /** Frame index into the tracks (use frameIndex() to loop or hold). */
  i: number;
  /** Where the feet land (screen px). */
  x: number;
  groundY: number;
  /** On-screen hip-to-ankle length in px: sets the character's size. */
  legPx: number;
  skin: StickSkin | PartsSkin;
  flip?: boolean;
  shadow?: boolean;
  /** Plant the lowest foot on groundY every frame (default). Set false for airborne motions (jumps) so the body keeps its real height. */
  plant?: boolean;
};

const Shadow: React.FC<{ x: number; y: number; w: number }> = ({ x, y, w }) => <ellipse cx={x} cy={y} rx={w} ry={w * 0.11} fill="rgba(0,0,0,0.15)" />;

const Stick: React.FC<SkeletonPlayerProps & { skin: StickSkin }> = ({ tracks, i, x, groundY, legPx, skin, flip, shadow = true, plant = true }) => {
  const ink = skin.ink ?? "#1b1b24", far = skin.farInk ?? "#6b6b78", w = skin.width ?? Math.max(5, legPx * 0.042);
  // planted: the lower ankle sits at a standing ankle height (-1.0 leg lengths from the hips' standing height) every frame, so a clip
  // that starts in a crouch does not float. Airborne motions keep the track's real heights.
  const lowestAnkle = Math.min(pointAt(tracks, "anR", i, flip)[1], pointAt(tracks, "anL", i, flip)[1]);
  // unplanted: tracks stand with the ankle 1.12 leg lengths below the hips (hip drop + thigh + shin), so lift by 0.12 to rest where planted does
  const lift = plant ? -1.0 - lowestAnkle : 0.12;
  const P = (j: string): Vec => { const p = pointAt(tracks, j, i, flip); return [x + p[0] * legPx, groundY - 1.06 * legPx - (p[1] + lift) * legPx]; };
  const bone = (a: string, b: string, c = ink, ww = w) => { const A = P(a), B = P(b); return <line key={a + b + c} x1={A[0]} y1={A[1]} x2={B[0]} y2={B[1]} stroke={c} strokeWidth={ww} strokeLinecap="round" />; };
  const n = P("neck"), h = P("head");
  return (
    <g>
      {shadow ? <Shadow x={x} y={groundY} w={legPx * 0.55} /> : null}
      {bone("shL", "elL", far)}{bone("elL", "wrL", far)}{bone("hpL", "knL", far)}{bone("knL", "anL", far)}{bone("anL", "toL", far)}
      {bone("hips", "neck", ink, w * 1.15)}
      {bone("hpR", "knR")}{bone("knR", "anR")}{bone("anR", "toR")}{bone("shR", "elR")}{bone("elR", "wrR")}
      <circle cx={h[0] + (h[0] - n[0]) * 0.35} cy={h[1] + (h[1] - n[1]) * 0.35 - legPx * 0.07} r={legPx * 0.13} fill={skin.fill ?? "#f4efe6"} stroke={ink} strokeWidth={w} />
    </g>
  );
};

const idsFor = (ids: PartsSkin["ids"], view: View): PartIds => ("torso" in ids ? (ids as PartIds) : (ids as Record<View, PartIds>)[view]);

const Parts: React.FC<SkeletonPlayerProps & { skin: PartsSkin }> = ({ tracks, i, x, groundY, legPx, skin, flip, shadow = true, plant = true }) => {
  const sol = solvePose(tracks, i, skin.layout, legPx, flip);
  const id = idsFor(skin.ids, tracks.view);
  // planted: the lowest foot sits on the ground. Airborne: hips keep the track's real height above a standing pose.
  const hipsY = pointAt(tracks, "hips", i, flip)[1];
  const origin: Vec = plant ? [x, groundY - sol.groundDrop] : [x, groundY - (skin.layout.legArt + skin.layout.footLift) * sol.k - hipsY * legPx];
  const Part: React.FC<{ id: string; p: Vec; rot: number }> = ({ id: pid, p, rot }) => {
    const part = skin.parts[pid];
    if (!part) return null;
    return <g transform={`translate(${origin[0] + p[0]} ${origin[1] + p[1]}) rotate(${rot}) scale(${sol.k}) translate(${-part.pivot[0]} ${-part.pivot[1]})`} dangerouslySetInnerHTML={{ __html: part.inner }} />;
  };
  const O: Vec = [0, 0];
  return (
    <g>
      {shadow ? <Shadow x={x} y={groundY} w={legPx * 0.55} /> : null}
      {/* far side (L) behind the torso, near side (R) in front */}
      <Part id={id.thigh} p={sol.hipJoint} rot={sol.legL.a1} /><Part id={id.shin} p={sol.legL.knee} rot={sol.legL.a2} /><Part id={id.foot} p={sol.legL.ankle} rot={sol.legL.footAngle} />
      <Part id={id.upperArm} p={sol.shoulder} rot={sol.armL.a1} /><Part id={id.foreArm} p={sol.armL.elbow} rot={sol.armL.a2} /><Part id={id.hand} p={sol.armL.wrist} rot={sol.armL.a2} />
      <Part id={id.torso} p={O} rot={sol.torsoAngle} />
      <Part id={id.thigh} p={sol.hipJoint} rot={sol.legR.a1} /><Part id={id.shin} p={sol.legR.knee} rot={sol.legR.a2} /><Part id={id.foot} p={sol.legR.ankle} rot={sol.legR.footAngle} />
      <Part id={id.head} p={sol.headAt} rot={sol.headAngle} />
      <Part id={id.upperArm} p={sol.shoulder} rot={sol.armR.a1} /><Part id={id.foreArm} p={sol.armR.elbow} rot={sol.armR.a2} /><Part id={id.hand} p={sol.armR.wrist} rot={sol.armR.a2} />
    </g>
  );
};

/** Draws any character on the standard skeleton from stored motion tracks. Render inside an <svg>. */
export const SkeletonPlayer: React.FC<SkeletonPlayerProps> = (props) =>
  props.skin.kind === "stick" ? <Stick {...props} skin={props.skin} /> : <Parts {...props} skin={props.skin} />;
