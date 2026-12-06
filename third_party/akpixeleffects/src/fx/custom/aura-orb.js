// OpenMontage original (MIT). A glow of power, vaguely round like light pouring out of a source: a white-gold heart, uneven
// halo rings that breathe in and out, flares of light streaking outward, orbiting sparks and a soft bloom.
// The outline is deliberately not a circle: it wobbles with a looping sum of lobes. Drawn on its origin; scale in Remotion.
import { fit, cycle, TAU, WHITE, sparkle } from "../../core/index.js";

const D = 1.2;

export const meta = {
  name: "Aura orb",
  desc: "A vaguely round glow of golden power, like light coming out of a source: bright heart, uneven rings, flares streaking out, sparks. Loops; move it along a path.",
  tags: ["custom", "aura", "orb", "power", "energy", "glow", "light", "transfer", "loop"],
  size: [80, 80],
  origin: [40, 40],
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#3b1f00", "#7a4a05", "#c98a0f", "#ffc93c", "#ffd95e", "#ffe9a8", "#fffbe6"],
    seed: 5,
    strength: 1, // 0..1.5 bloom, flare and spark intensity
    size: 1, // radius multiplier; the sprite box stays 80x80
  },
};

// looping lumpiness of the outline: angle and phase in, radius factor out (about -0.28 .. 0.28)
const wob = (a, ph, seed) =>
  0.13 * Math.sin(2 * a + ph * TAU + seed) + 0.1 * Math.sin(3 * a - ph * TAU * 2 + seed * 1.7) + 0.07 * Math.sin(5 * a + ph * TAU * 3 + seed * 0.6);

export function drawBack(p, t, o) {
  const C = fit(o.palette, 7), ph = t / D, k = o.strength, s = o.size;
  p.shade(-39, -39, 39, 39, (x, y, out) => {
    const r = Math.hypot(x, y), a = Math.atan2(y, x), re = r * (1 - 0.8 * wob(a, ph, o.seed));
    const d = re / ((30 + 4 * Math.sin(ph * TAU * 2)) * s);
    if (d > 1) return;
    out.l = C[d < 0.5 ? 4 : 3];
    out.k = 0.42 * (1 - d) * (1 - d) * k;
  });
}

export function draw(p, t, o) {
  const C = fit(o.palette, 7), ph = t / D, k = o.strength, s = o.size, sd = o.seed;
  const pulse = 0.5 + 0.5 * Math.sin(ph * TAU * 2);
  const R0 = (7 + 1.4 * pulse) * s;
  p.shade(-39, -39, 39, 39, (x, y, out) => {
    const r = Math.hypot(x, y), a = Math.atan2(y, x), w = wob(a, ph, sd), re = r * (1 - w);
    if (re < R0 * 0.55) { out.c = C[6]; out.a = 1; return; }
    if (re < R0) { out.c = C[5]; out.a = 1; return; }
    if (re < R0 + 3 * s) { out.c = C[5]; out.a = 1; return; }
    if (re >= R0 + 5.5 * s && re < R0 + (8 + (Math.sin(3 * a + ph * TAU) + 1) * 0.8) * s) { out.c = C[4]; out.a = 0.95; return; }
    if (re >= R0 + 11.5 * s && re < R0 + 13.5 * s && Math.sin(2 * a + ph * TAU * 2 + sd) > -0.5) { out.c = C[3]; out.a = 0.85 * k; return; }
    if (re >= R0 + 18 * s && re < R0 + 20 * s && Math.sin(5 * a + ph * TAU * 2) > 0.1) { out.c = C[3]; out.a = 0.8 * k; return; }
  });
  // flares: tapered streaks of light pouring out of the heart at uneven angles, each swelling and thinning
  const N = 7;
  for (let i = 0; i < N; i++) {
    const a = (i * TAU) / N + 0.35 * Math.sin(ph * TAU + i * 2.1) + sd, len = (9 + 11 * (0.5 + 0.5 * Math.sin(ph * TAU * 2 + i * 1.9))) * s;
    for (let u = 0; u < len; u += 0.8) {
      const rr = R0 + 4 * s + u, x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      p.dot(x, y, u < len * 0.45 ? C[5] : C[4], (1 - u / len) * 0.85 * k);
    }
    p.light(Math.cos(a) * (R0 + 6 * s), Math.sin(a) * (R0 + 6 * s), C[4], 0.22 * k);
  }
  for (let i = 0; i < 6; i++) {
    const rr = R0 + (9 + (i % 3) * 7) * s, a = ph * TAU * (i % 2 ? -1 : 1) + (i * TAU) / 6;
    const x = Math.cos(a) * rr * (1 + wob(a, ph, sd) * 0.5), y = Math.sin(a) * rr * (1 + wob(a, ph, sd) * 0.5);
    p.dot(x, y, i % 2 ? C[6] : C[5], k);
    p.light(x, y, C[4], 0.3 * k);
  }
  cycle(t, D, 3, sd, 0.4, (age, life, r) => {
    const u = age / life, a = r.range(0, TAU), rr = R0 + r.range(8, 20) * s;
    sparkle(p, Math.cos(a) * rr, Math.sin(a) * rr, 1 + 2 * Math.sin(u * Math.PI), C[6], C[4], 0.5 * k);
  });
}
