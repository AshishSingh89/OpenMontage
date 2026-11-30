---
name: pixelfx
description: Small, sharp pixel-art accents for Remotion videos (hit sparks, pickup glints, small bursts, UI pops, magic flickers, a power aura on one figure). 244 code-drawn effects from the vendored pixelfx library, rendered to transparent sprite sheets and played at an integer pixel scale. Use for small accents on part of a scene; not for full-frame backgrounds, weather or characters.
license: MIT
---

# pixelfx

244 pixel-art effects, each a small piece of code (MIT, vendored in `third_party/pixelfx`, see `VENDORED.md`). The `pixelfx` tool renders one to a transparent PNG sprite sheet + JSON and stages it into a Remotion project; the `PixelFx` component plays it. Nothing to install beyond Node.

## When to use it (decide this first)
**Scope (decided with the user, 2026-12-01): small, sharp effects only.** An accent that covers part of the frame and lasts a moment: a hit spark, a pickup glint, a small burst, a UI pop, a magic flicker, a power aura on one figure. Our scenes are painted, so pixel art stays an accent, never the look of the whole frame.
- **Do not add full-frame layers** (fireflies, snow, fog, rain, god rays) unless the user asks for one. They worked in the test but are out of scope by default.
- **Hard impacts over painted scenes are risky** (`impacts/crit-hit`, `ground-slam`, `parry`): crisp pixel starbursts sit on soft art like stickers and make a calm scene read as a fight. Keep them small, use them only on a beat that is genuinely a hit, and judge them on the real scene. `impacts/hit-spark` is small and nearly invisible on painted art. Fully pixel-art scenes are the exception.
- **Not for characters.** Its body is one fixed built-in dummy; it cannot take our motion library. Characters go through `SkeletonPlayer` (see `skeleton-motion`).
- It makes overlay sprites, not a filter: it cannot pixelate existing footage.
- **Optional, and say so.** Mention the plan in the proposal (which effect, on which beat) so the user can veto it; drop it if it only decorates.

## Our own effects (`custom/`)
- `custom/power-aura`: power seeping off a standing figure (flame wisps rising along the body, soft light halo, floor pulse, sparks). Drawn for a figure ~100 px tall with feet at the pivot: scale it so 100 px x scale = the character's on-screen height (Hanuman at 960x540 is ~300 px: `scale={3}`, `x/y` at his feet). Options: `palette`, `width` (body width), `strength` (0..1.5). To make it follow a `SkeletonPlayer` character, use `figureAnchor` (below).
- Author more with the upstream authoring loop (write `src/fx/custom/<name>.js`, `node tools/render.mjs custom/<name> --zoom 3`, look at the contact sheet, fix, `node tools/check.mjs custom/<name>`). Mind the toolkit's signatures (e.g. `smooth(e0, e1, x)`): a NaN coordinate makes `p.line` loop forever.

## Pick and stage (tool: `pixelfx`)
```python
tool = registry.get("pixelfx")
tool.execute({"operation": "find", "query": "fireflies at dusk", "limit": 5})     # ranked: id, desc, tags, size, duration, loop, options
tool.execute({"operation": "list", "category": "transitions"})                    # also returns the named palette ramps
tool.execute({"operation": "stage", "effect": "weather/fireflies", "public_dir": "projects/<slug>/public"})
tool.execute({"operation": "stage", "effect": "weather/snow", "public_dir": "...", "palette": "ice", "as_name": "snow-ice", "seed": 3})
```
Staging writes `public/pixelfx/<name>.png` + `.json` (`as_name` defaults to the id with `/` as `-`; use it to keep several recolors of one effect). `palette` is a named ramp (`fire ember lava smoke dust ice water electric volt poison holy heal arcane shadow blood earth stone gold leaf wood metal bone neon cyber matrix candy night`) or hex colours dark to bright. Effect-specific knobs (counts, sizes, text) are in each effect's `options` from `list`; pass them as `options`. Rendering takes a second or two.

## Play it (component: `remotion-composer/src/pixelfx`)
```tsx
import { PixelFx } from "../../remotion-composer/src/pixelfx";
<PixelFx sheet="pixelfx/fireflies.png" scale={3} anchor="topLeft" cropBottom={26} />          // full-frame ambient layer
<PixelFx sheet="pixelfx/spark.png" x={560} y={300} scale={3} startFrame={60} />               // one-shot, pivot lands on (x, y)
```
- **Scale:** whole numbers only (rounded). A 320x180 screen-sized effect at `scale={3}` exactly fills 960x540; at 1080p width use 6. Use **one scale for every pixel element in a scene**: mixed scales look wrong.
- **Timing:** `startFrame`; loops loop, one-shots play once and vanish (`holdLast` freezes the last frame; `loop` overrides). Frames are chosen by time, so any composition fps works.
- **`cropBottom`** (effect pixels): cuts the effect's baked-in ground. `weather/fireflies` draws grass along the bottom (crop about 26 to remove it) and `weather/snow` a snowdrift: both would sit over your own ground and subtitles. Check the bottom edge of every full-frame effect.
- **Full-frame effects** (320x180, 16:9) suit 16:9 videos; for 9:16 render with a bigger scale and offset, or pick small effects.
- `opacity` and `blendMode` (`screen` suits glows) soften an effect further.

## Follow a skeleton character (`figureAnchor`)
```tsx
import { figureAnchor } from "../../remotion-composer/src/skeleton";
const a = figureAnchor({ tracks, i, x, groundY, legPx, layout, mirrorAboutX: HAN.x });   // same args as SkeletonPlayer (+ plant:false for jumps)
const scale = Math.max(1, Math.round(a.heightPx / 100));                                  // 100 = the aura's own figure height (effect px)
<PixelFx sheet="pixelfx/aura.png" x={a.centerX} y={a.feet[1]} scale={scale} />
```
`figureAnchor` uses the player's own maths, so it matches every frame: `feet`, `hips`, `neck`, `head`, `top`, `centerX`, `heightPx`. Pass `mirrorAboutX` when the player sits in a mirrored group (a left-facing character in Story.tsx). Put the `PixelFx` outside any camera-zoom group, or apply the same camera transform to it. The aura follows position and crouch, not lean: the sprite stays upright (rotating pixel art breaks the grid). Effects at a limb (a glow at the hands) use `a.neck` / the solved wrists the same way: stage a small effect and place it on that point.

## Check before delivering
Scrub the real scene at the effect's key frames (a still at start, middle and after a one-shot ends). Confirm: crisp pixels (no blur), the scale matches other pixel elements, nothing covers captions, and the effect's mood fits the beat. Remove it if it only decorates.
