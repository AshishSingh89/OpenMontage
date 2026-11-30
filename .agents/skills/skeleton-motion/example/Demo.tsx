import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { SkeletonPlayer, frameIndex, useJson, useTracks } from "../../src/skeleton";
import type { PartsManifest, PartsSkin, StickSkin } from "../../src/skeleton";

// Example atelier composition: one choreography of stored motions played by a stickman and by a painted character.
// Copy this folder to remotion-composer/projects/<slug>/ (or keep it under projects/<slug>/; video_compose stages it).
// Stage the motions first:  stage_tracks(["walk", "wave", "punch"], "<public_dir>", views=("side",))
// A painted character needs its parts manifest at <public_dir>/rig/parts.json (see lib/parts.generated.json format).

const CHOREOGRAPHY = [                    // motion, seconds on screen, loop it?
  { motion: "walk", seconds: 3.3, loop: true },
  { motion: "wave", seconds: 2.5, loop: false },
  { motion: "punch", seconds: 1.4, loop: false },
];
const VIEW = "side";
const STICK: StickSkin = { kind: "stick" };
// Layout in the character's own art px. These are Hanuman's numbers from the Bhima humanoid rig; measure yours from your parts.
const LAYOUT = { torso: 282, shoulder: 180, hipDrop: 8, upperArm: 118, foreArm: 110, thigh: 100, shin: 96, footLift: 18, legArt: 204 };
const IDS = (p: string) => ({ torso: `${p}torso`, head: `${p}head`, upperArm: `${p}upperarm`, foreArm: `${p}forearm`, hand: `${p}hand`, thigh: `${p}thigh`, shin: `${p}shin`, foot: `${p}foot` });

export const Demo: React.FC = () => {
  const frame = useCurrentFrame();
  const fps = 30;
  const walk = useTracks(`tracks/walk.${VIEW}.json`), wave = useTracks(`tracks/wave.${VIEW}.json`), punch = useTracks(`tracks/punch.${VIEW}.json`);
  const parts = useJson<PartsManifest>("rig/parts.json");
  if (!walk || !wave || !punch) return null;
  const T = { walk, wave, punch } as const;
  // find the active step of the choreography
  let start = 0, step = CHOREOGRAPHY[CHOREOGRAPHY.length - 1];
  for (const s of CHOREOGRAPHY) { if (frame < start + s.seconds * fps) { step = s; break; } start += s.seconds * fps; }
  if (frame >= start + step.seconds * fps) start = frame - Math.floor(step.seconds * fps) + 1; // after the last step: hold its final pose
  const tracks = T[step.motion as keyof typeof T];
  const i = frameIndex(tracks, frame, Math.round(start), step.loop);
  const skin: PartsSkin | null = parts ? { kind: "parts", parts, ids: IDS("hanuman-"), layout: LAYOUT } : null;
  return (
    <AbsoluteFill style={{ background: "#f4efe6" }}>
      <svg width={1280} height={720} style={{ position: "absolute", inset: 0 }}>
        <SkeletonPlayer tracks={tracks} i={i} x={400} groundY={600} legPx={230} skin={STICK} />
        {skin ? <SkeletonPlayer tracks={tracks} i={i} x={880} groundY={600} legPx={150} skin={skin} /> : null}
      </svg>
    </AbsoluteFill>
  );
};
