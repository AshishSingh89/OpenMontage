# motion_library

Standard human motions stored once as character-independent 2D joint tracks (standard 17-joint skeleton, 30 fps,
`side` and `front` views, y up, hips at the origin, units of the performer's leg length).

- `catalog.json`: name, category, description, source, licence, length, loop info, files
- `tracks/<name>.<view>.json`: per-frame joint positions

Source: CMU Graphics Lab Motion Capture Database (http://mocap.cs.cmu.edu), free for all uses, including commercial.
The BVH clips themselves are not stored here (large, re-fetchable); the catalog records which clip each motion came from.

Manage with `python -m tools.graphics.mocap_tracks list | add | remove | validate`, or the `motion_library` tool.
See `.agents/skills/skeleton-motion/SKILL.md`.
