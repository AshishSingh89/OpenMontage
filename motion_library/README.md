# motion_library

Standard human motions stored once as character-independent 2D joint tracks (standard 17-joint skeleton, 30 fps,
`side` view (and `front` where it matters), y up, hips at the origin, units of the performer's leg length).

- `catalog.json`: name, category, description, **tags**, source, licence, length, loop info, travel speed, airborne flag, files
- `tracks/<name>.<view>.json`: per-frame joint positions
- `manifest.json`: which CMU clip, window, tags and flags each motion was built from (`build` regenerates the motions)

Categories: locomotion, character (styled walks and sneaks), action, sport, combat, gesture, dance, idle.
Find a motion by phrase: `python -m tools.graphics.mocap_tracks find "sneak past a guard"`, or the `motion_library` tool's `find` operation.

Source: CMU Graphics Lab Motion Capture Database (http://mocap.cs.cmu.edu), free for all uses, including commercial.
The BVH clips themselves are not stored here (large, re-fetchable, in `ink-theater/mocap/bvh/`, git-ignored); each catalog entry records its
clip ("CMU 111_23"). `fly_*` are authored in this repository (MIT), not captured.

Manage with `python -m tools.graphics.mocap_tracks list | find | add | build | remove | validate`, or the `motion_library` tool.
See `.agents/skills/skeleton-motion/SKILL.md`.
