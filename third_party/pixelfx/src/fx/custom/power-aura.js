// OpenMontage original (MIT). A soft power aura for a standing figure: a flickering halo hugging the body outline,
// energy wisps and sparks rising off it, a pulse on the floor. Mostly translucent so it sits on painted art.
// Drawn for a figure about 100 px tall standing at (0, 0); scale it in Remotion to fit the character.
import { fit, cycle, loopNoise, smooth, TAU, WHITE, sparkle } from "../../core/index.js";

const D = 2.4, H = 100;

export const meta = {
  name: "Power aura",
  desc: "Power seeping off a standing figure: a flickering halo hugs the body, wisps and sparks of energy rise off it, the floor pulses. Translucent, for painted scenes.",
  tags: ["custom", "aura", "power", "energy", "glow", "ooze", "buff", "rage", "loop"],
  size: [104, 152],
  origin: [52, 140],
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#3b1204", "#7a2a08", "#c2560f", "#f28a1c", "#ffc13a", "#ffe27a", "#fff6c8"],
    seed: 4,
    width: 1, // body width multiplier
    strength: 1, // 0..1.5 halo and wisp intensity
  },
};

// the body the halo hugs: legs, hips, shoulders, neck, head as a continuous half-width profile. y is up-negative from the feet.
const PROFILE = [[0, 0.15], [0.3, 0.17], [0.5, 0.22], [0.68, 0.27], [0.76, 0.28], [0.8, 0.12], [0.84, 0.08], [0.88, 0.1], [0.95, 0.09], [1.0, 0.05], [1.04, 0]];
const bodyHalf = (y, w) => {
  const u = -y / H;
  if (u < 0 || u >= 1.04) return 0;
  let i = 0;
  while (PROFILE[i + 1][0] < u) i++;
  const [u0, h0] = PROFILE[i], [u1, h1] = PROFILE[i + 1];
  return (h0 + (h1 - h0) * ((u - u0) / (u1 - u0))) * H * w;
};

export function drawBack(p, t, o) {
  const C = fit(o.palette, 7), ph = t / D, k = o.strength, w = o.width;
  // pulse on the floor, a breath each loop
  const pulse = 0.5 + 0.5 * Math.sin(ph * TAU * 2);
  p.shade(-34, -3, 34, 7, (x, y, out) => {
    const d = Math.hypot(x / (24 + 5 * pulse), (y - 1) / 4);
    if (d >= 1) return;
    out.c = d > 0.85 ? C[4] : 0;
    out.a = 0.5 * k;
    out.l = C[3];
    out.k = 0.28 * (1 - d) * k * (0.7 + 0.3 * pulse);
  });
  // the halo is light, not paint: a soft glow hugging the body, flickering as it travels up
  p.shade(-44, -H - 26, 44, 2, (x, y, out) => {
    const hw = bodyHalf(y, w);
    if (hw <= 0) return;
    const flick = 0.75 + 0.25 * loopNoise(((ph - y * 0.01) % 1 + 1) % 1, 1.2, 7 + o.seed) + 0.1 * Math.sin(ph * TAU * 2);
    const d = (Math.abs(x) - hw) / (11 + 7 * (-y / H)); // 0 at the body edge .. 1 at the reach
    if (d > 1) return;
    out.l = C[d < 0.35 ? 4 : 3];
    out.k = (d <= 0 ? 0.05 : 0.3 * (1 - d) * (1 - d)) * flick * k;
  });
}

// one flame tongue: filled, tapering to a tip, leaning and swaying as it rises. Colour runs hot at the base to deep at the tip.
function wisp(p, C, x, y, lx, h, u, a, sway, wd) {
  const cx = (f) => x + lx * f + sway * f * f;
  p.shade(x - wd - Math.abs(lx) - Math.abs(sway) - 1, y - h - 1, x + wd + Math.abs(lx) + Math.abs(sway) + 1, y + 1, (px, py, out) => {
    const f = (y - py) / h;
    if (f < 0 || f > 1) return;
    const half = wd * Math.pow(1 - f, 0.75) * (0.55 + 0.45 * Math.min(1, f * 5)), d = Math.abs(px - cx(f));
    if (d > half) return;
    const core = 1 - d / Math.max(0.6, half);
    out.c = C[Math.max(1, Math.min(6, Math.round(1 + (1 - f) * 3 + core * 2 - u * 1.5)))];
    out.a = a * (0.5 + 0.5 * core) * (1 - f * 0.5);
    out.l = C[3];
    out.k = 0.07 * a * (1 - f);
  });
}

export function draw(p, t, o) {
  const C = fit(o.palette, 7), ph = t / D, k = o.strength, w = o.width;
  // flame wisps peeling off the shoulders, arms and torso: they rise, lean out, thin and fade
  cycle(t, D, 28, o.seed, (r) => r.range(1.0, 1.7), (age, life, r, i) => {
    const side = r.next() < 0.5 ? -1 : 1, y0 = -r.range(14, 88), x0 = side * (bodyHalf(y0, w) + r.range(0, 3));
    const u = age / life, rise = u * (2 - u), h = r.range(14, 30) * (0.4 + 0.9 * rise);
    const a = Math.min(1, u * 6) * (1 - u * u) * k * 0.85;
    if (a < 0.06) return;
    wisp(p, C, x0 + side * 4 * u, y0 - 20 * rise, side * r.range(1, 5), h, u, a, Math.sin(u * 5 + i * 1.7) * 4, r.range(3.4, 5.2));
  });
  // sparks: single bright pixels climbing and winking out
  cycle(t, D, 24, o.seed + 3, (r) => r.range(0.8, 1.5), (age, life, r, i) => {
    const u = age / life, y0 = -r.range(8, 90), side = r.next() < 0.5 ? -1 : 1;
    const x = side * (bodyHalf(y0, w) * r.range(0.8, 1.3) + r.range(0, 8)) + Math.sin(u * 7 + i) * 2.5 * u, y = y0 - 42 * u * r.range(0.6, 1.2);
    const c = u < 0.3 ? WHITE : u < 0.65 ? C[5] : C[3];
    if (Math.sin(u * 30 + i) > -0.55) p.dot(x, y, c, (1 - u) * k);
    p.light(x, y, C[4], 0.3 * (1 - u) * k);
  });
  // a few glints high on the halo
  cycle(t, D, 4, o.seed + 9, 0.5, (age, life, r) => {
    const u = age / life, x = r.range(-18, 18), y = -r.range(70, 112);
    sparkle(p, x, y, 1 + 3 * Math.sin(u * Math.PI), C[6], C[4], 0.5 * k);
  });
}
