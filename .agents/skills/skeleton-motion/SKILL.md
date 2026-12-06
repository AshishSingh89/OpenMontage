---
name: skeleton-motion
description: Standard-skeleton motion library for 2D characters. Mocap clips stored once as joint tracks; a Remotion skeleton player draws any character (stickman or painted SVG parts) from them. Use for walks, gestures and actions without re-animating each video.
license: MIT
---

# Skeleton motion

One standard 17-joint humanoid skeleton. A **motion** is stored once as per-frame joint positions. A **skin** (a stickman, or painted SVG parts) is drawn on the skeleton by `SkeletonPlayer`. New character = new skin; new motion = one library entry. Nothing is re-rendered per character.

## Pick and stage motions (tool: `motion_library`)
```python
registry.get("motion_library").execute({"operation": "list"})                    # names, loops, views
registry.get("motion_library").execute({"operation": "stage", "names": ["walk", "wave"],
    "public_dir": "projects/<slug>/public", "views": ["side"]})                  # copies tracks/<name>.<view>.json
```
- Check `loopable`: loop it with `frameIndex(tracks, frame, startFrame, true)`; otherwise it plays once and holds the last pose.
- **Choose the view per scene.** `side` shows walking, running, kicking and stepping best; `front` shows arm gestures toward the viewer. A skin plays whatever view it is given.

## Draw a character (Remotion, atelier)
Import the engine (mechanics, allowed in atelier because it is not a creative component):
```tsx
import { SkeletonPlayer, frameIndex, useTracks, useJson } from "../../src/skeleton";
const tracks = useTracks("tracks/walk.side.json");
<SkeletonPlayer tracks={tracks} i={frameIndex(tracks, frame, 0, true)} x={640} groundY={600} legPx={230} skin={{ kind: "stick" }} />
```
A painted character passes `{ kind: "parts", parts, ids, layout }`: the parts manifest (SVG `inner`, `pivot`, `size` per part, like a project's `lib/parts.generated.json`), the part ids per limb, and the character's own art-space lengths (`PartsLayout`). **Only angles come from the tracks**, so proportions stay the character's (a short-legged hero does not get human legs). The lowest foot is planted on `groundY` every frame. A complete example is in `example/` (copy it to `remotion-composer/projects/<slug>/`).

## Add a motion
```
python -m tools.graphics.mocap_tracks add <name> clip.bvh --start 1.2 --end 3.6 --category locomotion \
    --source "CMU 13_35" --description "climbs steps" [--loop-search 0.9,1.4]
python -m tools.graphics.mocap_tracks validate
```
`--loop-search MIN,MAX` cuts the best repeating window out of the range (use for cyclic motions). BVH files must use the CMU skeleton naming. **Always check a new motion visually** (play it on a stickman) before trusting its description: window choice matters (a "bow" clip turned out to be a kneeling bow).

## Licensing
Library motions come from the CMU Graphics Lab Motion Capture Database (free for all uses, mocap.cs.cmu.edu). Keep `source` and `license` in each catalog entry. Do not add motions with redistribution restrictions.

## Limits (be honest in proposals)
- **2D only:** one view per track, no depth. Toward-the-camera punches, turns and rotations are out of scope.
- **Painted parts are drawn front-on.** In a `side` view they swing in the picture plane (a cut-out puppet look). Proper profile art needs a second part set: pass `ids` per view (`{ side: ..., front: ... }`) and the same motion drives it.
- **Humanoid, upright bodies** with CMU-style proportions. Tails, extra arms and props are the skin's job (attach them to the wrist or hip positions the solver returns).
- Hands are one part: pointing, fists and open palms need hand-shape part variants chosen by the scene.

## Files
`tools/graphics/mocap_tracks.py` (export, library store, CLI) · `tools/graphics/motion_library.py` (tool) · `motion_library/` (catalog and tracks) · `remotion-composer/src/skeleton/` (player) · `example/` (atelier template)
