# AKPixelEffects

A fork of the vendored pixelfx (MIT, see LICENSE / NOTICE.md) that renders at a finer grid.

- `setRes({ k, dot })` in `src/core/res.js`: `k` = screen pixels per effect cell (1 = original pixelfx, 2 = 640x360 for a 320x180 effect, 3 = 960x540).
  `dot` scales single-pixel stamps (1 keeps their on-screen size; below 1 they get finer and sparse).
- `src/core/painter.js`: transforms, `cellX/cellY` (sub-cell block placement, so motion is smooth), `line`, `rect`, glows are k-aware. Filled shapes already sampled at screen-pixel centres, so they gain detail for free.
- `src/fx/weather/_lib.js` `rows()` is k-aware (R.x0, R.dx, R.w). Effects with per-column loops must use them (done: god-rays).
- `tools/ak.mjs <id> --k 2 --t 1,5` renders moments to a PNG; `tools/parity.mjs` checks k = 1 matches pixelfx exactly (0 differing pixels for the ported effects).

Ported and checked (k = 1 identical to pixelfx, k = 2 reviewed by eye): weather/god-rays, fireflies, clouds, cherry-blossoms, shooting-stars, fog, falling-leaves, holy/sunburst, impacts/hit-spark, crit-hit, parry, pickups/collect-burst.
`rows()` and `pass()` in weather/_lib.js are k-aware, so any weather effect built on them now renders; tools/parity.mjs also covers snow, rain, storm, aurora and blizzard at k = 1 (their k = 2 look is not reviewed).
Character rig (`src/core/rig.js`): `posed(pose)` now rasterises on a k-times finer buffer (bodies, weapons, bow string, outline); `xs/ys/x0..y1` are in screen pixels at k (divide by `r.k` for cells), `src` still indexes the 24x38 standing grid so attire part maps keep working.
`tools/parity-rig.mjs`: at k = 1 six poses (bow, sword, crouch, greatsword...) match pixelfx exactly. `tools/rig-preview.mjs` renders k = 1, 2, 3 side by side.
Not yet: `act.js` / `actor.js` consumers of posed() (createAct still assumes k = 1), a smoothing pass (planned), and effects outside the list above (reviewed at k = 1 only through the painter).

## Sweep (tools/sweep.mjs)
`node tools/sweep.mjs --k 1` compares all 247 effects against pixelfx (0 differing pixels, 0 errors); `--k 2` renders them at 2x and compares coverage and centroid with k = 1.
Fixed by the sweep: the ten transitions (their fast fills ignored k), weather/aurora and weather/blizzard (per-column loops).
Reviewed by eye and fine (the metric differs only because soft glow grows): explosions/big-explosion, nuke, smoke-bomb, fire/fireball, transitions/burn-away.
Acts: `act.js` (character, target, dust, ghosts, shadow, body-carry for effects that recolour the body) and `chain.js` (cue offsets are in cells) are k-aware; `renderFrames` places the stand-in actor at OX*k. `tools/parity-act.mjs`: all 73 acted effects match pixelfx at k = 1 (0 differing pixels); k = 2 reviewed by eye (sword-slash, earth-stomp, burning, sword-combo, arrow-shot, rocket-launcher, lightning-call, meteor-call).
Still open: a smoothing pass inside the engine (it is a video post-process for now) and text drawn at the old grid.
