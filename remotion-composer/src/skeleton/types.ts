// Skeleton motion engine: types. This is mechanics, not a creative component: the LOOK of a character is the skin
// a project supplies (a stickman, painted SVG parts); the MOTION comes from stored joint tracks.

export type Vec = [number, number];
export type View = "side" | "front";

/** Joint tracks as stored in motion_library/tracks: per-frame positions, y UP, hips at the origin, units of leg length. */
export type Tracks = {
  fps: number;
  view: View;
  frames: number;
  leg: number;
  joints: Record<string, Vec[]>;
  source?: string;
};

/** One SVG part of a painted character (same shape as lib/parts.generated.json in a project). */
export type Part = { pivot: Vec; size: Vec; inner: string };
export type PartsManifest = Record<string, Part>;

/** Art-space lengths (art px) of a character's own parts. Only ANGLES come from the tracks, so proportions stay the character's. */
export type PartsLayout = {
  torso: number;        // hips to neck
  shoulder: number;     // hips up to the shoulder joint, along the torso
  hipDrop: number;      // hips down to the hip joint
  upperArm: number;
  foreArm: number;
  thigh: number;
  shin: number;
  footLift: number;     // ankle pivot to the sole
  legArt: number;       // hip-to-ankle art length: maps the performer's leg length to this many art px
  headLift?: number;    // extra offset along the neck direction where the head pivot sits
  lateral?: boolean;    // front/back views: put each shoulder and hip at its own x from the tracks (default: both on the centre line, as in side views)
};

/** Part ids per limb. `prefix` may differ per view, so profile art can be added without touching the motion. */
export type PartIds = { torso: string; head: string; upperArm: string; foreArm: string; hand: string; thigh: string; shin: string; foot: string };

export type StickSkin = { kind: "stick"; ink?: string; farInk?: string; fill?: string; width?: number };
export type PartsSkin = { kind: "parts"; parts: PartsManifest; ids: PartIds | Record<View, PartIds>; layout: PartsLayout };
export type Skin = StickSkin | PartsSkin;
