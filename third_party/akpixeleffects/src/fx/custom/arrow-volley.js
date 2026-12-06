// OpenMontage original (MIT). Several arrows loosed together: each AKPixelEffects arrow (broadhead, shaft, fluttering
// fletching, streaks of air) flies +x to `dist` cells, converging on the mark, and lands in a hit spark. Rotate to aim.
import { chain } from "../../core/index.js";
import * as arrow from "../projectiles/arrow.js";
import * as spark from "../impacts/hit-spark.js";

export const meta = {
  name: "Arrow volley",
  desc: "A handful of arrows loosed at once: they fan slightly, converge on the mark and land together in a burst of sparks.",
  tags: ["custom", "arrow", "volley", "projectile", "directional", "one-shot"],
  size: [200, 90],
  origin: [44, 45],
  duration: 0.95,
  loop: false,
  fps: 30,
  bg: "dark",
  options: { n: 3, dist: 60, spread: 5, fly: 0.3, palette: ["#7a1f2c", "#b8323c", "#e8e2d6", "#ffffff"], seed: 3 },
};

export const create = (o) => {
  const n = o.n ?? 3, d = o.dist ?? 60, fly = o.fly ?? 0.3, sp = o.spread ?? 5, cues = [];
  for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) * sp, t0 = 0.03 * i;
    cues.push({ fx: arrow, t: t0, until: t0 + fly, x: (t) => Math.min(d, ((t - t0) / fly) * d), y: (t) => off * (1 - 0.8 * Math.min(1, (t - t0) / fly)), palette: o.palette });
    cues.push({ fx: spark, t: t0 + fly, x: d - 6, y: off * 0.2 + 8, height: 8, ...(o.sparkPalette ? { palette: o.sparkPalette } : {}) });
  }
  return chain(cues)(o);
};
