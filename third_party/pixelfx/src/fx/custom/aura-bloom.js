// OpenMontage original (MIT). Power gathering round someone, like light pouring out of them: an uneven glowing halo that
// breathes, ragged rings that keep rolling outward and fading, long flares of light, sparks flowing in, a bright heart.
// The outline is never a clean circle: it wobbles with a looping sum of lobes. Drawn on its origin; scale in Remotion.
import { fit, cycle, TAU, WHITE, sparkle } from "../../core/index.js";

const D = 1.6;

export const meta = {
  name: "Aura bloom",
  desc: "Power building round someone like light coming out: an uneven breathing halo, ragged rings rolling outward, flares, sparks flowing in, a bright heart. Loops.",
  tags: ["custom", "aura", "bloom", "power", "absorb", "gather", "overload", "glow", "light", "loop"],
  size: [136, 136],
  origin: [68, 68],
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#3b1f00", "#7a4a05", "#c98a0f", "#ffc93c", "#ffd95e", "#ffe9a8", "#fffbe6"],
    seed: 7,
    strength: 1, // 0..1.5: halo size, ring weight, flare and spark count
    solid: 0, // 1 = opaque rings (no dither fill), for use over bright or busy art
  },
};

const wob = (a, ph, seed) =>
  0.15 * Math.sin(2 * a + ph * TAU + seed) + 0.11 * Math.sin(3 * a - ph * TAU * 2 + seed * 1.7) + 0.08 * Math.sin(5 * a + ph * TAU * 3 + seed * 0.6);

export function drawBack(p, t, o) {
  const C = fit(o.palette, 7), k = o.strength, ph = t / D;
  p.shade(-66, -66, 66, 66, (x, y, out) => {
    const r = Math.hypot(x, y), a = Math.atan2(y, x), re = r * (1 - 0.9 * wob(a, ph, o.seed));
    const d = re / (50 + 8 * k + 4 * Math.sin(ph * TAU * 2));
    if (d > 1) return;
    out.l = C[d < 0.45 ? 4 : 3];
    out.k = 0.5 * (1 - d) * (1 - d) * k;
  });
}

export function draw(p, t, o) {
  const C = fit(o.palette, 7), k = o.strength, ph = t / D, sd = o.seed;
  const pulse = 0.5 + 0.5 * Math.sin(ph * TAU * 2);
  p.shade(-67, -67, 67, 67, (x, y, out) => {
    const r = Math.hypot(x, y), a = Math.atan2(y, x), re = r * (1 - wob(a, ph, sd));
    for (let i = 0; i < 3; i++) {
      const u = (ph + i / 3) % 1, R = 12 + u * 50, wd = (2 + 2 * k) * (1 - u * 0.5);
      if (Math.abs(re - R) < wd && Math.sin(3 * a + u * 9 + i * 2) > -0.7) { out.c = o.solid ? C[u < 0.3 ? 6 : u < 0.6 ? 5 : u < 0.85 ? 4 : 3] : (u < 0.4 ? C[5] : C[3]); out.a = o.solid ? 1 : (1 - u) * Math.min(1, 0.5 + k * 0.5); return; }
    }
    const Rh = 26 + 5 * k + 2 * pulse;
    if (re > Rh - 2.5 && re < Rh && Math.sin(2 * a + ph * TAU) > -0.6) { out.c = C[4]; out.a = 0.9; return; }
    if (re < 8 + 2 * pulse) { out.c = re < 4 ? C[6] : C[5]; out.a = 1; return; }
    if (!o.solid && re < Rh - 2.5 && re > 9 + 2 * pulse) { out.c = C[2]; out.a = 0.18 * k; }
  });
  // long flares of light streaking out at uneven angles
  const N = Math.round(8 + 4 * k);
  for (let i = 0; i < N; i++) {
    const a = (i * TAU) / N + 0.4 * Math.sin(ph * TAU + i * 1.7) + sd, len = (16 + 22 * (0.5 + 0.5 * Math.sin(ph * TAU * 2 + i * 2.3))) * (0.7 + 0.3 * k);
    for (let u = 0; u < len; u += 0.9) {
      const rr = 14 + u, x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      p.dot(x, y, u < len * 0.4 ? C[5] : C[4], (1 - u / len) * 0.8 * k);
    }
  }
  cycle(t, D, Math.round(14 * k) + 6, sd, (r) => r.range(0.5, 0.9), (age, life, r) => {
    const u = age / life, a = r.range(0, TAU), rr = 62 * (1 - u * u);
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    p.dot(x, y, u < 0.7 ? C[5] : C[6], (1 - u * 0.4) * k);
    p.light(x, y, C[4], 0.25 * k);
  });
  cycle(t, D, 3, sd + 4, 0.5, (age, life, r) => {
    const u = age / life, a = r.range(0, TAU), rr = r.range(14, 36);
    sparkle(p, Math.cos(a) * rr, Math.sin(a) * rr, 1 + 3 * Math.sin(u * Math.PI), C[6], C[4], 0.6 * k);
  });
}
