// Parity check: at k = 1 AKPixelEffects must draw exactly what the vendored pixelfx draws. node tools/parity.mjs
import * as AK from "./lib/fxlib.mjs";
import * as OR from "../../pixelfx/tools/lib/fxlib.mjs";
for (const id of ["weather/god-rays", "weather/fireflies", "weather/clouds", "weather/cherry-blossoms", "weather/shooting-stars", "weather/fog", "weather/falling-leaves", "weather/snow", "weather/rain", "weather/storm", "weather/aurora", "weather/blizzard", "holy/sunburst", "impacts/hit-spark", "impacts/crit-hit", "impacts/parry", "pickups/collect-burst"]) {
  const a = AK.renderFrames(await AK.loadEffect(id), { bg: "none", actor: false }), o = OR.renderFrames(await OR.loadEffect(id), { bg: "none", actor: false });
  let diff = 0, tot = 0;
  for (const i of [0, 10, 40, 120, 200].filter((v) => v < a.n)) { const x = a.frames[i].raw, y = o.frames[i].raw; for (let j = 0; j < x.length; j++) { tot++; if (x[j] !== y[j]) diff++; } }
  console.log(id, "sizes", a.w, a.h, o.w, o.h, "differing px", diff, "of", tot);
}
