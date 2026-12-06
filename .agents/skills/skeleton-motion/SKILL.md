---
name: skeleton-motion
description: Standard-skeleton motion library for 2D characters. Mocap clips stored once as joint tracks; a Remotion skeleton player draws any character (stickman or painted SVG parts) from them. Use for walks, gestures and actions without re-animating each video.
license: MIT
---

# Skeleton motion

One standard 17-joint humanoid skeleton. A **motion** is stored once as per-frame joint positions. A **skin** (a stickman, or painted SVG parts) is drawn on the skeleton by `SkeletonPlayer`. New character = new skin; new motion = one library entry. Nothing is re-rendered per character.

## Pick and stage motions (tool: `motion_library`)
The library has ~118 motions. **Search it with `find` instead of reading the whole list**: describe the beat in plain words.
```python
tool = registry.get("motion_library")
tool.execute({"operation": "find", "query": "sneak past a guard", "limit": 5})   # ranked: name, score, description, tags, loopable, airborne, travel_speed
tool.execute({"operation": "find", "query": "run", "loopable": True, "category": "locomotion"})
tool.execute({"operation": "list", "category": "combat"})                        # categories: locomotion, character, action, sport, combat, gesture, dance, idle
tool.execute({"operation": "stage", "names": ["sneak", "run"], "public_dir": "projects/<slug>/public", "views": ["side"]})
```
`find` matches the name and tags most, then category and description (stemmed, a few synonyms: "jog" reaches run, "seat" reaches sit). An empty result means nothing fits: say so, do not stretch a wrong motion. It ranks, you decide: read the top descriptions and check `loopable`, `airborne` and `travel_speed` before choosing.
- **Looping:** `loopable` true: loop with `frameIndex(tracks, frame, startFrame, true)`. False: plays once and holds the last pose (all one-shot actions, sports, combat, gestures and dances are one-shot even when they end where they began). To fill a longer beat with a non-looping walk, chain it or hold.
- **Travel:** `travel_speed` is signed (leg lengths per second, + forward, − backward). Scroll the world at `travel_speed × legPx` against the direction of travel so the feet do not skate. The staged `tracks/catalog.json` carries it per motion.
- **Airborne:** motions flagged `airborne` (jumps, dives, flight) must be played with `plant={false}`, otherwise the player pins the lowest foot to the ground every frame.
- **Chaining:** `blendFrame` (in `src/skeleton`) blends two motions' poses so a run can ease into a sneak. Authored flight motions (`fly_takeoff` then `fly_cruise` then `fly_land`) are built to chain pose for pose.
- **Choose the view per scene.** `side` shows walking, running, kicking and stepping best; `front` shows arm gestures toward the viewer. Sideways motions (`walk_sideways`, `sneak_sideways`, `jump_sideways`) also ship a `front` view because a side-on camera hides a sidestep.
- **Authored motions** (`fly_*`, source "authored (OpenMontage)") are keyframed, not captured, side view only.

## Draw a character (Remotion, atelier)
Import the engine (mechanics, allowed in atelier because it is not a creative component):
```tsx
import { SkeletonPlayer, frameIndex, useTracks, useJson } from "../../src/skeleton";
const tracks = useTracks("tracks/walk.side.json");
<SkeletonPlayer tracks={tracks} i={frameIndex(tracks, frame, 0, true)} x={640} groundY={600} legPx={230} skin={{ kind: "stick" }} />
```
A painted character passes `{ kind: "parts", parts, ids, layout }`: the parts manifest (SVG `inner`, `pivot`, `size` per part, like a project's `lib/parts.generated.json`), the part ids per limb, and the character's own art-space lengths (`PartsLayout`). **Only angles come from the tracks**, so proportions stay the character's (a short-legged hero does not get human legs). The lowest foot is planted on `groundY` every frame. A complete example is in `example/` (copy it to `remotion-composer/projects/<slug>/`).

## Add a motion
One at a time:
```
python -m tools.graphics.mocap_tracks add <name> clip.bvh --start 1.2 --end 3.6 --category locomotion \
    --source "CMU 13_35" --description "climbs steps" --tags climb,stairs,up [--loop-search 0.9,1.4]
python -m tools.graphics.mocap_tracks validate
```
Many at once: edit `motion_library/manifest.json` (which CMU clip, window, category, description, tags, flags per motion) and run `python -m tools.graphics.mocap_tracks build [--only name,name]`. The manifest is what makes the library reproducible; `build` skips clips whose BVH is not on disk and reports them. BVH clips live in `ink-theater/mocap/bvh/` (git-ignored; fetch from `https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/<subject, 3 digits>/<subject>_<trial>.bvh`).

- `--loop-search MIN,MAX` cuts the best repeating window out of the range (cyclic motions). Add `"min_motion": 0.045` in the manifest for walks and runs so a still stretch is not picked as a "loop". If no stride fits, the build falls back to a plain non-looping window and says so.
- `"world_up": true` (manifest) uses the file's own Y axis and the 90th-percentile hip height as reference. **Use it for every new clip**: without it a clip that starts in a crouch or a lean is tilted and lifted by that first pose (sprint starts, dives, ducks).
- `"airborne": true` for jumps and dives. Category decides looping: `action, sport, combat, gesture, dance` never loop unless the manifest says `"loop": true`.
- Tags: what it is, the mood it carries, props and settings it fits, and the words a script would use ("flee", "chase", "stealth"). `python -m tools.graphics.mocap_tracks find "<phrase>"` shows how a phrase ranks.
- **Always check a new motion visually** (play it on a stickman or draw a contact sheet) before trusting its description: window choice matters (a "bow" clip turned out to be a kneeling bow).

## Licensing
Library motions come from the CMU Graphics Lab Motion Capture Database (free for all uses, mocap.cs.cmu.edu). Keep `source` and `license` in each catalog entry. Do not add motions with redistribution restrictions.

## Limits (be honest in proposals)
- **2D only:** one view per track, no depth. Toward-the-camera punches, turns and rotations are out of scope.
- **Painted parts are drawn front-on.** In a `side` view they swing in the picture plane (a cut-out puppet look). Proper profile art needs a second part set: pass `ids` per view (`{ side: ..., front: ... }`) and the same motion drives it.
- **Humanoid, upright bodies** with CMU-style proportions. Tails, extra arms and props are the skin's job (attach them to the wrist or hip positions the solver returns).
- Hands are one part: pointing, fists and open palms need hand-shape part variants chosen by the scene.

## Files
`tools/graphics/mocap_tracks.py` (export, library store, CLI) · `tools/graphics/motion_library.py` (tool) · `motion_library/` (catalog and tracks) · `remotion-composer/src/skeleton/` (player) · `example/` (atelier template)
