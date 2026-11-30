import React from "react";
import { Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { useJson } from "../skeleton/useTracks";

// Plays a pixelfx sprite sheet (staged by the `pixelfx` tool into the project's public/pixelfx/) at an integer pixel scale.
// Mechanics only: WHICH effect, WHERE and WHEN is the scene's decision. See .agents/skills/pixelfx/SKILL.md.

/** The sheet JSON the pixelfx renderer writes (Aseprite-style, plus a `meta.pixelfx` block). */
export type PixelFxSheet = {
  meta: { size: { w: number; h: number }; pixelfx: { id: string; fps: number; loop: boolean; frames: number; frameSize: [number, number]; pivot: [number, number]; columns: number } };
};

export type PixelFxProps = {
  /** Public path of the staged sheet, e.g. "pixelfx/weather-fireflies.png"; its JSON sits beside it with a .json extension. */
  sheet: string;
  /** Where the effect goes, in composition px. With `anchor="pivot"` (default) the effect's own pivot (its origin) lands here; with "topLeft" its top-left corner does. */
  x?: number;
  y?: number;
  anchor?: "pivot" | "topLeft";
  /** Whole-number pixel scale (1 effect px = scale screen px). Default 4. Keep one scale across a scene. */
  scale?: number;
  /** Composition frame the effect starts on. */
  startFrame?: number;
  /** Repeat when it ends (default: what the effect was made for: loops loop, one-shots play once). */
  loop?: boolean;
  /** One-shots disappear when done; set true to freeze on the last frame instead. */
  holdLast?: boolean;
  /** Mirror left-right. */
  flip?: boolean;
  opacity?: number;
  /** Cut this many EFFECT pixels off the bottom (e.g. the baked-in grass of weather/fireflies). */
  cropBottom?: number;
  /** CSS blend mode, e.g. "screen" to make light effects glow over dark scenes. */
  blendMode?: React.CSSProperties["mixBlendMode"];
  style?: React.CSSProperties;
};

/** Which sheet frame to show at a composition frame, or null when a one-shot is over (and not held). Pure, so it can be tested. */
export const pixelFxFrameIndex = (
  frame: number, startFrame: number, videoFps: number, fx: { fps: number; frames: number; loop: boolean }, loop?: boolean, holdLast = false,
): number | null => {
  if (frame < startFrame) return null;
  const i = Math.floor(((frame - startFrame) / videoFps) * fx.fps);
  if (loop ?? fx.loop) return i % fx.frames;
  if (i >= fx.frames) return holdLast ? fx.frames - 1 : null;
  return i;
};

export const PixelFx: React.FC<PixelFxProps> = ({
  sheet, x = 0, y = 0, anchor = "pivot", scale = 4, startFrame = 0, loop, holdLast = false, flip = false, opacity = 1, cropBottom = 0, blendMode, style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const data = useJson<PixelFxSheet>(sheet.replace(/\.png$/i, ".json"));
  if (!data) return null;
  const fx = data.meta.pixelfx;
  const idx = pixelFxFrameIndex(frame, startFrame, fps, fx, loop, holdLast);
  if (idx === null) return null;
  const [fw, fh] = fx.frameSize;
  const k = Math.max(1, Math.round(scale));
  const col = idx % fx.columns, row = Math.floor(idx / fx.columns);
  const shownH = Math.max(1, fh - Math.max(0, cropBottom));
  const [px, py] = anchor === "pivot" ? fx.pivot : [0, 0];
  return (
    <div
      style={{
        position: "absolute",
        left: x - px * k, top: y - py * k, width: fw * k, height: shownH * k, overflow: "hidden",
        opacity, mixBlendMode: blendMode, transform: flip ? "scaleX(-1)" : undefined, transformOrigin: `${px * k}px 0`, pointerEvents: "none",
        ...style,
      }}
    >
      <Img
        src={staticFile(sheet)}
        style={{ position: "absolute", left: -col * fw * k, top: -row * fh * k, width: data.meta.size.w * k, height: data.meta.size.h * k, imageRendering: "pixelated", maxWidth: "none" }}
      />
    </div>
  );
};
