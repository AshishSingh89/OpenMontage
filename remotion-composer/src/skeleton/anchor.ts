import type { PartsLayout, Tracks, Vec } from "./types";
import { pointAt, solvePose } from "./solve";

// Where a parts-skin character is on screen this frame, computed with exactly the maths SkeletonPlayer uses, so an
// effect (an aura, a glow at the hands, a shadow) can follow the figure. Mechanics only: what to attach is the scene's call.

export type FigureAnchorOptions = {
  tracks: Tracks;
  /** Frame index into the tracks (same `i` passed to SkeletonPlayer). */
  i: number;
  x: number;
  groundY: number;
  legPx: number;
  layout: PartsLayout;
  flip?: boolean;
  /** Same meaning as SkeletonPlayer's `plant` (default true). Pass false for airborne motions. */
  plant?: boolean;
  /** The player sits inside a group mirrored about this x (as Story.tsx does for a left-facing Hanuman): returned points are mirrored to match. */
  mirrorAboutX?: number;
};

export type FigureAnchor = {
  /** Between the feet at the lowest foot's sole. */
  feet: Vec;
  hips: Vec;
  neck: Vec;
  head: Vec;
  /** Estimated top of the head. */
  top: Vec;
  /** Horizontal centre of the body (mid hips-to-neck): where an aura's centre line belongs. */
  centerX: number;
  /** Screen px from feet to top of head. Divide by the effect's own figure height to choose a pixel scale. */
  heightPx: number;
};

export const figureAnchor = ({ tracks, i, x, groundY, legPx, layout, flip = false, plant = true, mirrorAboutX }: FigureAnchorOptions): FigureAnchor => {
  const sol = solvePose(tracks, i, layout, legPx, flip);
  const hipsY = pointAt(tracks, "hips", i, flip)[1];
  const o: Vec = plant ? [x, groundY - sol.groundDrop] : [x, groundY - (layout.legArt + layout.footLift) * sol.k - hipsY * legPx];
  const at = (p: Vec): Vec => [o[0] + p[0], o[1] + p[1]];
  const mir = (p: Vec): Vec => (mirrorAboutX === undefined ? p : [2 * mirrorAboutX - p[0], p[1]]);
  const soleY = o[1] + Math.max(sol.legR.ankle[1], sol.legL.ankle[1]) + layout.footLift * sol.k;
  const feet = mir([o[0] + (sol.legR.ankle[0] + sol.legL.ankle[0]) / 2, soleY]);
  const hips = mir(o), neck = mir(at(sol.neck)), head = mir(at(sol.headAt));
  const top: Vec = [head[0], head[1] - layout.torso * sol.k * 0.22];
  return { feet, hips, neck, head, top, centerX: (hips[0] + neck[0]) / 2, heightPx: feet[1] - top[1] };
};
