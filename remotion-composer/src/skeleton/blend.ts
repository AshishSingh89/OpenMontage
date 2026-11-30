import type { Tracks, Vec } from "./types";

/**
 * A one-frame Tracks that is `w` of the way from pose (a, i) to pose (b, j) (w = 0 gives a, w = 1 gives b).
 * Use it for the first few frames of a motion so a cut between two different motions does not pop:
 *   const t = blendFrame(prevTracks, prevTracks.frames - 1, nextTracks, 0, easeInOut(k / 6));  // then play it with i = 0
 * Both tracks must use the same view.
 */
export const blendFrame = (a: Tracks, i: number, b: Tracks, j: number, w: number): Tracks => {
  if (a.view !== b.view) throw new Error(`cannot blend a '${a.view}' motion with a '${b.view}' motion`);
  const ww = Math.min(1, Math.max(0, w));
  const joints: Record<string, Vec[]> = {};
  for (const name of Object.keys(a.joints)) {
    const p = a.joints[name][Math.min(Math.max(0, i), a.frames - 1)];
    const q = b.joints[name][Math.min(Math.max(0, j), b.frames - 1)];
    joints[name] = [[p[0] + (q[0] - p[0]) * ww, p[1] + (q[1] - p[1]) * ww]];
  }
  return { fps: a.fps, view: a.view, frames: 1, leg: a.leg, joints, source: `${a.source ?? "a"}>${b.source ?? "b"}` };
};
