// Mahabharata, Day 1 of Kurukshetra, told in pixels on a flat Galaga-style board (vertical 9:16): Kauravas on top, Pandavas below.
// Each pixel is a division; the named heroes are glowing "prime pixels".
// AKPixelEffects at 2x detail (640x360 grid). Pure Node + ffmpeg. usage: node make.mjs <out.mp4> | node make.mjs <outprefix> --still t1,t2,...
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { loadEffect, renderFrames } from "../third_party/akpixeleffects/tools/lib/fxlib.mjs";
import { setRes, createFrame, clearFrame, painterFor, posed, posedParts, poseAt, skeleton, READY, STAND } from "../third_party/akpixeleffects/src/core/index.js";

// usage: node battle_engine/engine.mjs <scenario.json> <out.mp4> | ... <outprefix> --still t1,t2,...
// env: NOTEXT=1 (no baked text, for the Remotion overlay)  META=<file> (per-frame labels/counts)  CUES=<file> (audio cues)
const SCEN = process.argv[2]; if (!SCEN) { console.error("usage: node engine.mjs <scenario.json> <out.mp4>"); process.exit(1); }
const S = JSON.parse(readFileSync(SCEN, "utf8"));
const K = +(process.env.AK_K ?? S.meta.k ?? 2); const FXDOT = +(process.env.AK_DOT ?? S.meta.fxDot ?? 0.34); setRes({ k: K, dot: FXDOT });   // dot: the effects' single-pixel stamps (sparks, specks, hairlines) are this fraction of a cell, so impacts read finer
const NOTEXT = process.env.NOTEXT === "1";
const W = S.meta.width, H = S.meta.height, BW = W * K, BH = H * K, FPS = S.meta.fps, DUR = S.meta.duration;
const OUT = process.argv[3] || "out.mp4";
const stills = process.argv.includes("--still") ? process.argv[process.argv.indexOf("--still") + 1].split(",").map(Number) : null;
const N = Math.round(DUR * FPS);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (u) => u * u * (3 - 2 * u);
const snap = (u) => { u = Math.min(1, Math.max(0, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

async function load(id, options) {
  const fx = await loadEffect(id);
  const r = renderFrames(fx, { bg: "none", actor: false, options });
  return { ox: fx.meta.origin[0] * K, oy: fx.meta.origin[1] * K, w: r.w, h: r.h, n: r.n, fps: r.fps, dur: fx.meta.duration, frames: r.frames.map((f) => f.clear) };
}
console.error("loading effects...");
const E = {
  spark: await load("impacts/hit-spark"), crit: await load("impacts/crit-hit"), parry: await load("impacts/parry"),
  plasma: await load("explosions/plasma-explosion"), slam: await load("impacts/ground-slam"), blunt: await load("impacts/blunt-hit"), smite: await load("holy/smite"), ricochet: await load("impacts/ricochet"), shield: await load("impacts/shield-block"), slash: await load("melee/sword-slash"), thrust: await load("melee/thrust"), bolt: await load("lightning/lightning-strike"), soul: await load("spawn/soul-rise"), shatter: await load("spawn/shatter-death"), sun: await load("holy/sunburst"), burst: await load("pickups/collect-burst"),
  hammer: await load("melee/hammer-smash"), cleave: await load("melee/heavy-cleave"), land: await load("impacts/heavy-landing"), dirt: await load("explosions/dirt-explosion"), clap: await load("lightning/thunderclap"),
};

// ---- colours: Pandavas gold, Kauravas crimson
const ARMY = S.armies;
// ---- AK sprite sets for the generals' shots: arrow volleys (1-3 arrows, army colours) and the special volley, per distance bucket
const GEN = !!S.meta.generalsOnly, ASC = +(process.env.ASC ?? 0.2);
const hexc = (c) => "#" + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");
const DB = [30, 45, 65, 90, 120, 150], bucket = (L) => DB.reduce((b, d) => (Math.abs(d - L) < Math.abs(b - L) ? d : b), DB[0]);
const AVs = {}, SPs = {};
if (GEN) {
  for (const army of [0, 1]) { const a = ARMY[army], pal = [hexc(a.c.map((v) => v * 0.45)), hexc(a.c), hexc(a.hi), "#ffffff"]; for (const n of [1, 2, 3]) for (const d of DB) AVs[`${army}_${n}_${d}`] = { ...(await load("custom/arrow-volley", { n, dist: d, palette: pal, seed: 3 + n, wind: "#1a1626" })), d }; }
  for (const d of DB) SPs[d] = { ...(await load("custom/special-volley", { dist: d })), d };
}

// ---- formations: shapes, heroes and tiers all come from the scenario
const SP = S.layout.spacing;
const inPoly = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const shapeTest = (sh) => sh.type === "union" ? (() => { const fs = sh.shapes.map(shapeTest); return (x, y) => fs.some((f) => f(x, y)); })()
  : sh.type === "annulus" ? (x, y) => { const r = Math.hypot(x - sh.center[0], y - sh.center[1]); return r >= sh.r0 && r <= sh.r1; }
  : sh.type === "ellipse" ? (x, y) => ((x - sh.center[0]) / sh.rx) ** 2 + ((y - sh.center[1]) / sh.ry) ** 2 <= 1
  : sh.type === "polygon" ? (x, y) => inPoly(sh.points, x, y)
  : sh.type === "disc" ? (x, y) => { const r = Math.hypot(x - sh.center[0], y - sh.center[1]); return r <= sh.radius && !(sh.rings ?? []).some((g) => Math.abs(r - g.r) <= g.gap); }
  : sh.type === "rect" ? (x, y) => x >= sh.x0 && x <= sh.x1 && y >= sh.y0 && y <= sh.y1 : (() => { throw new Error("unknown shape " + sh.type); })();
const PRIMES = S.heroes.map((h) => ({ ...h, minor: h.tier === "minor" }));
const SUPER = new Set(PRIMES.filter((p) => S.tiers[p.tier].shape === "chariot").map((p) => p.id));
const P = Object.fromEntries(PRIMES.map((p) => [p.id, p]));
const units = [];
function layout(army, inside, f) {
  const cand = [], g = S.layout, sp = f.spacing ?? SP, clear = f.heroClear ?? g.heroClear;
  for (let y = g.y0; y < g.y1; y += sp) for (let x = g.x0; x < g.x1; x += sp) {
    if (!inside(x, y)) continue;
    if (PRIMES.some((p) => Math.hypot(p.x - x, p.y - y) < clear)) continue;
    cand.push([x, y, f.edge && !(inside(x - sp, y) && inside(x + sp, y) && inside(x, y - sp) && inside(x, y + sp))]);
  }
  cand.forEach(([x, y, edge], i) => {
    const h = hash(i * 0.77 + army * 13 + (f.seed ?? 0)), side = hash(i + 3) > 0.5 ? 1 : -1;
    units.push({ army, sx: x, sy: y, side, m0: 0.8 + h * 3.0, td: Infinity, shade: 0.85 + hash(i + 5) * 0.25, size: f.size ?? 1, col: f.col, edge });
  });
}
for (const f of S.formations) layout(f.army, shapeTest(f.shape), f);
const START = [units.filter((u) => u.army === 0).length + PRIMES.filter((p) => !p.army).length, units.filter((u) => u.army === 1).length + PRIMES.filter((p) => p.army).length];
// platoons: every pixel follows the hero nearest to it in the formation
for (const u of units) { let best = null, bd = 1e9; for (const p of PRIMES) if (p.army === u.army) { const d = Math.hypot(p.x - u.sx, p.y - u.sy); if (d < bd) { bd = d; best = p; } } u.pid = best.id; u.lagG = Math.floor(hash(u.sx * 7 + u.sy * 3) * 4); }
const members = Object.fromEntries(PRIMES.map((p) => [p.id, units.filter((u) => u.pid === p.id)]));

// ---- the script, as movement. adv(): the whole army's advance and later withdrawal. path(): a hero's route; his platoon follows.
const MO = S.motion;
const adv = (army, t) => MO.advance.dy[army ? 1 : 0] * snap((t - MO.advance.t0) / MO.advance.dur) * (1 - MO.retreat.frac * snap((t - MO.retreat.t0) / MO.retreat.dur));
const baseP = (p, t) => [p.x, lerp(p.army ? MO.deploy.from[1] : MO.deploy.from[0], p.y, snap((t - MO.deploy.t0) / MO.deploy.dur)) + adv(p.army, t)];
const PATH = {};
function path(id, t0, keys) { PATH[id] = [[t0, ...baseP(P[id], t0)], ...keys]; }   // keys: [t, x, y]; x = null means "back to the formation"
function primePos(p, t) {
  const k = PATH[p.id]; if (!k || t <= k[0][0]) return baseP(p, t);
  const at = (q) => (q[1] === null ? baseP(p, q[0]) : [q[1], q[2]]);
  for (let i = 0; i < k.length - 1; i++) if (t < k[i + 1][0]) { const u = snap((t - k[i][0]) / (0.5 * (k[i + 1][0] - k[i][0]))), a = at(k[i]), b = k[i + 1][1] === null ? baseP(p, t) : at(k[i + 1]); return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)]; }
  return k.at(-1)[1] === null ? baseP(p, t) : at(k.at(-1));
}
const LONE = new Set(PRIMES.filter((p) => p.lone).map((p) => p.id));   // these heroes walk alone; the pixels around them stay put
const disp = (pid, t) => { if (LONE.has(pid)) return [0, 0]; const p = P[pid], a = primePos(p, t), b = baseP(p, t); return [a[0] - b[0], a[1] - b[1]]; };
const dispTab = (t) => { const o = {}; for (const p of PRIMES) o[p.id] = [0, 1, 2, 3].map((g) => disp(p.id, t - g * 0.05)); return o; };
function baseU(u, t) {
  const m = snap((t - u.m0) / 2.6), arc = Math.sin(Math.PI * m) * 46 * u.side, ey = u.army ? -20 : 340;
  return [lerp(u.army ? 90 + u.side * 110 : 90 - u.side * 110, u.sx, m) + arc * 0.4 * (1 - m), lerp(ey, u.sy, m) + adv(u.army, t) + Math.sin(t * 6 + u.sx * 1.7) * (m < 1 ? 0.5 : 0.1)];
}
const CLASH = S.clashes;
let _cc = { t: NaN, v: [] };
function clashes(t) {
  if (_cc.t === t) return _cc.v; const v = [];
  for (const c of CLASH) { const w = smooth(clamp((t - c.t0) / 2.2)) * smooth(clamp((c.t1 - t) / 2.2)); if (w > 0.001) { const a = primePos(P[c.ha], t), b = primePos(P[c.hb], t); v.push({ c, w, cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 }); } }
  _cc = { t, v }; return v;
}
const posU = (u, t, tab) => {
  const b = baseU(u, t), d = tab[u.pid][u.lagG]; let x = b[0] + d[0], y = b[1] + d[1];
  const jn = hash(u.sx * 3.7 + u.sy * 1.3);
  if (jn < 0.36) for (const k of clashes(t)) if (k.c.A.includes(u.pid) || k.c.B.includes(u.pid)) {
    const an = hash(u.sx * 5.1 + u.sy * 2.3) * 6.283 + t * (u.army ? 0.9 : -0.9), rad = Math.sqrt(hash(u.sy * 4.1 + u.sx * 0.7)) * 27;
    const tx = k.cx + Math.cos(an) * rad * 1.15 + Math.sin(t * 9 + u.sx) * 0.9, ty = k.cy + Math.sin(an) * rad * 0.7 + Math.cos(t * 8 + u.sy) * 0.9;
    x = lerp(x, tx, k.w * 0.85); y = lerp(y, ty, k.w * 0.85);
  }
  return [x, y];
};

for (const [id, v] of Object.entries(S.paths)) path(id, v.t0, v.keys);
const DEAD = {};   // hero id -> time he falls (filled in from the duels)
const primeAlpha = (p, t) => (DEAD[p.id] !== undefined ? 1 - smooth(clamp((t - DEAD[p.id]) / 0.3)) : 1);

// ---- casualties: volleys between armies and platoons, melee where platoons meet, Shweta's lane
const arrows = [];
function volley(t0, t1, src, dst, n, seed) {
  const S = typeof src === "number" ? units.filter((u) => u.army === src) : members[src], D = typeof dst === "number" ? units.filter((u) => u.army === dst) : members[dst];
  for (let i = 0; i < n; i++) {
    const ta = lerp(t0, t1, hash(seed * 31 + i * 1.7)), fl = 0.5 + hash(seed * 17 + i) * 0.25, s = S[Math.floor(hash(seed * 13 + i * 3.1) * S.length)], tab = dispTab(ta), a = posU(s, ta, tab);
    const near = D.map((u) => { const q = posU(u, ta + fl, tab); return [Math.hypot(q[0] - a[0], q[1] - a[1]), u, q]; }).sort((p, q) => p[0] - q[0]).slice(0, 5), pick = near[Math.floor(hash(seed * 7 + i * 5.3 + 2) * near.length)];
    const d = pick[1], b = pick[2];
    arrows.push({ src: s.army, su: s, t0: ta, t1: ta + fl, x0: a[0], y0: a[1], x1: b[0], y1: b[1], hi: hash(seed + i * 9.1), dst: d });
  }
}
function killNear(army, x, y, r, t, maxN) {
  const tab = dispTab(t), c = [];
  for (const u of units) { if (u.army !== army || u.td !== Infinity) continue; const q = posU(u, t, tab), d = Math.hypot(q[0] - x, q[1] - y); if (d < r) c.push([d, u]); }
  const got = c.sort((a, b) => a[0] - b[0]).slice(0, maxN).map(([, u]) => u); got.forEach((u) => (u.td = t + hash(u.sx * 9 + u.sy) * 0.15)); return got;
}
function melee(t0, t1, pa, pb, rate) {
  for (let t = t0; t < t1; t += 0.1) { const a = primePos(P[pa], t), b = primePos(P[pb], t), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, n = Math.floor(rate * 0.1 + hash(t * 31 + rate) );
    if (n > 0) { killNear(P[pa].army, mx, my, 16, t, n).forEach((u) => { u.pop = true; }); killNear(P[pb].army, mx, my, 16, t, n).forEach((u) => { u.pop = true; }); } }
}
let vs = 1;
for (const f of S.fights) {
  if (f.type === "volley") volley(f.t0, f.t1, f.src, f.dst, f.n, vs++);
  else if (f.type === "melee") melee(f.t0, f.t1, f.a, f.b, f.rate);
  else if (f.type === "sweep") for (let t = f.t0; t < f.t1; t += f.step) { const u = (t - f.t0) / (f.t1 - f.t0); killNear(f.victimArmy, f.from[0] + (f.to[0] - f.from[0]) * u, f.from[1] + (f.to[1] - f.from[1]) * u, f.radius, t, f.max); }   // a cut across the line, between two points
  else if (f.type === "lane") for (let t = f.t0; t < f.t1; t += f.step) { const q = primePos(P[f.hero], t); killNear(f.victimArmy, q[0], q[1] + f.offset, f.radius, t, f.max); }
}
arrows.sort((a, b) => a.t1 - b.t1).forEach((a) => { if (a.su.td < a.t0) a.skip = true; else { const k = killNear(1 - a.src, a.x1, a.y1, 2.8, a.t1, 1); const inC = clashes(a.t1).some((q) => q.c.A.includes(a.su.pid) || q.c.B.includes(a.su.pid)); if (inC) a.skipDraw = true; if (k.length) { if (inC) k[0].pop = true; else { a.fatal = k[0]; k[0].boom = true; k[0].fx = a.x1; k[0].fy = a.y1; } } } });
const aliveCount = (army, t) => units.reduce((n, u) => n + (u.army === army && u.td > t + 0.4 ? 1 : 0), 0) + PRIMES.filter((p) => p.army === army && !(DEAD[p.id] !== undefined && t > DEAD[p.id] + 1)).length;

// ---- buffers
const buf = new Float32Array(BW * BH * 3), out = Buffer.alloc(BW * BH * 3);
const putS = (x, y, c, a = 1) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= BW || y >= BH) return; const i = (y * BW + x) * 3; buf[i] = lerp(buf[i], c[0], a); buf[i + 1] = lerp(buf[i + 1], c[1], a); buf[i + 2] = lerp(buf[i + 2], c[2], a); };
const paddS = (x, y, c, a = 1) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= BW || y >= BH) return; const i = (y * BW + x) * 3; buf[i] = Math.min(255, buf[i] + c[0] * a); buf[i + 1] = Math.min(255, buf[i + 1] + c[1] * a); buf[i + 2] = Math.min(255, buf[i + 2] + c[2] * a); };
const put = (x, y, c, a = 1) => { const sx = Math.round(x * K), sy = Math.round(y * K); for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) putS(sx + i, sy + j, c, a); };
const padd = (x, y, c, a = 1) => { const sx = Math.round(x * K), sy = Math.round(y * K); for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) paddS(sx + i, sy + j, c, a); };
const frameOf = (e, t) => e.frames[(Math.floor(t * e.fps) % e.n + e.n) % e.n];
const block = (x, y, s, c, a = 1) => { const X = Math.round(x * K), Y = Math.round(y * K), n = Math.max(1, Math.round(s * K)); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) putS(X + i, Y + j, c, a); };
function overlay(rgba, w, h, ox, oy, a) {
  for (let y = 0; y < h; y++) { const sy = y + oy; if (sy < 0 || sy >= BH) continue;
    for (let x = 0; x < w; x++) { const j = (y * w + x) * 4, pa = rgba[j + 3] / 255; if (!pa) continue; const sx = x + ox; if (sx < 0 || sx >= BW) continue;
      const i = (sy * BW + sx) * 3, k = pa * a; buf[i] = Math.min(255, buf[i] + rgba[j] * k); buf[i + 1] = Math.min(255, buf[i + 1] + rgba[j + 1] * k); buf[i + 2] = Math.min(255, buf[i + 2] + rgba[j + 2] * k); } }
}
function overlayRot(fr, w, h, ox, oy, X, Y, ang, sx, a, sp = 1) {   // draw a sprite turned by ang, stretched sx along its length
  const ca = Math.cos(ang), sa = Math.sin(ang); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [cx, cy] of [[0, 0], [w, 0], [0, h], [w, h]]) { const lx = (cx - ox) * sx, ly = (cy - oy) * sp, rx = lx * ca - ly * sa, ry = lx * sa + ly * ca; x0 = Math.min(x0, rx); x1 = Math.max(x1, rx); y0 = Math.min(y0, ry); y1 = Math.max(y1, ry); }
  for (let dy = Math.floor(y0); dy <= Math.ceil(y1); dy++) { const sy = Y + dy; if (sy < 0 || sy >= BH) continue;
    for (let dx = Math.floor(x0); dx <= Math.ceil(x1); dx++) { const sxp = X + dx; if (sxp < 0 || sxp >= BW) continue;
      const lx = (dx * ca + dy * sa) / sx + ox, ly = (-dx * sa + dy * ca) / sp + oy, ix = Math.floor(lx), iy = Math.floor(ly); if (ix < 0 || iy < 0 || ix >= w || iy >= h) continue;
      const j = (iy * w + ix) * 4, pa = fr[j + 3] / 255; if (!pa) continue; const i = (sy * BW + sxp) * 3, k = pa * a;
      buf[i] = Math.min(255, buf[i] + fr[j] * k); buf[i + 1] = Math.min(255, buf[i + 1] + fr[j + 1] * k); buf[i + 2] = Math.min(255, buf[i + 2] + fr[j + 2] * k); } }
}
function spriteAt(e, age, A, B, a = 1, speed = 1, sc = 1) {   // play sprite e from point A aimed at point B; the effect's own distance is stretched to fit
  const fi = Math.floor(age * speed * e.fps); if (fi < 0 || fi >= e.n) return;
  const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1;
  overlayRot(e.frames[fi], e.w, e.h, e.ox, e.oy, Math.round(A[0] * K), Math.round(A[1] * K), Math.atan2(dy, dx), L / e.d, a, sc);
}
function blit(e, t0, t, px, py, a = 1) { const dt = t - t0; if (dt < 0 || dt >= e.dur) return; overlay(e.frames[Math.min(e.n - 1, Math.floor(dt * e.fps))], e.w, e.h, Math.round(px * K - e.ox), Math.round(py * K - e.oy), a); }
const full = (e, t, a) => overlay(e.frames[(Math.floor(t * e.fps) % e.n + e.n) % e.n], e.w, e.h, 0, 0, a);
function glow(cx, cy, r, c, a) { const R = Math.round(r * K), x0 = Math.round(cx * K), y0 = Math.round(cy * K); for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const d = Math.sqrt(x * x + y * y) / R; if (d < 1) paddS(x0 + x, y0 + y, c, a * (1 - d) * (1 - d)); } }
function ring(cx, cy, r, c, a, th = 1) { th = Math.max(1, Math.round(th * K / 2)); const R = r * K, n = Math.ceil(R * 7); for (let i = 0; i < n; i++) { const an = (i / n) * Math.PI * 2; for (let w = 0; w < th; w++) paddS(cx * K + Math.cos(an) * (R + w), cy * K + Math.sin(an) * (R + w), c, a); } }
function sparkle(x, y, c, s, a) { const xi = Math.round(x * K), yi = Math.round(y * K), n = s * K; for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) paddS(xi + i, yi + j, c, a); for (let k = 1; k <= n; k++) { const f = a * (1 - k / (n + 1)) * 0.8; paddS(xi + K - 1 + k, yi, c, f); paddS(xi - k, yi, c, f); paddS(xi, yi + K - 1 + k, c, f); paddS(xi, yi - k, c, f); } }
function shaft(x0, y0, x1, y1, c, w = 2, ox = 0) {   // a hard-edged pixel line, no blending: w sub-pixels thick
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * K * 1.5) + 1;
  for (let i = 0; i <= n; i++) { const u = i / n, X = Math.round(lerp(x0, x1, u) * K) + ox, Y = Math.round(lerp(y0, y1, u) * K) + ox; for (let j = 0; j < w; j++) for (let q = 0; q < w; q++) putS(X + q, Y + j, c, 1); }
}
function beam(x0, y0, x1, y1, col, w = 1) {   // a focused, hard-edged beam: coloured edge, white core, bright tip and origin; no glow
  shaft(x0, y0, x1, y1, col, 2 + 2 * w, -w); shaft(x0, y0, x1, y1, [255, 255, 255], 2, 0);
  block(x1 - 1.1, y1 - 1.1, 2.2 + w * 0.6, [255, 255, 255]); block(x0 - 0.8, y0 - 0.8, 1.6 + w * 0.6, col);
}
function crispArrow(hx, hy, vx, vy, hi, len = 14) {   // dark outline, coloured body, white core, solid head and fletching
  const tx = hx - vx * len, ty = hy - vy * len;
  shaft(tx, ty, hx, hy, [8, 6, 14], 4, -1); shaft(tx, ty, hx, hy, hi, 2); shaft(tx + vx * 2, ty + vy * 2, hx, hy, [255, 255, 255], 1, 0);
  block(hx - 1, hy - 1, 2.2, [8, 6, 14]); block(hx - 0.6, hy - 0.6, 1.5, [255, 255, 255]);
  block(tx - vy * 1.2 - 0.4, ty + vx * 1.2 - 0.4, 0.9, hi); block(tx + vy * 1.2 - 0.4, ty - vx * 1.2 - 0.4, 0.9, hi);
}
function line(x0, y0, x1, y1, c, a, w = 1) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * K * 1.3); for (let i = 0; i <= n; i++) { const u = i / n, X = Math.round((lerp(x0, x1, u)) * K), Y = Math.round((lerp(y0, y1, u)) * K); for (let j = 0; j < w; j++) putS(X, Y + j, c, a * (0.3 + 0.7 * u)); } }

// ---- text
const cap = createFrame(BW, BH, 0, 0);
function countPlate(str, x, y, c, a) {   // an army count: larger numbers on a dark plate (the plate is drawn by the overlay when text is not baked)
  if (NOTEXT && a > 0.01 && FRAME) { FRAME.tx.push(["n", str, +x.toFixed(1), +y.toFixed(1), c.map(Math.round), +a.toFixed(2)]); return; }
  if (a <= 0.01) return; const w = str.length * 4.6 + 8, h = 11;
  for (let yy = Math.round((y - h / 2) * K); yy < Math.round((y + h / 2) * K); yy++) for (let xx = Math.round((x - w / 2) * K); xx < Math.round((x + w / 2) * K); xx++) putS(xx, yy, [6, 5, 12], 0.74 * a);
  textAt(str, x, y, c, a, { font: "big" });
}
function textAt(str, x, y, c, a, { font = "mini", scale = 1, align = "center" } = {}) {
  if (NOTEXT && a > 0.01 && FRAME) FRAME.tx.push(["t", str, +x.toFixed(1), +y.toFixed(1), c.map(Math.round), +a.toFixed(2), font, align]);
  if (NOTEXT || a <= 0.01) return; clearFrame(cap);
  painterFor(cap).text(str, x, y, 0xffffffff, { font, align, scale, outline: 0xff000000 });
  for (let i = 0; i < cap.color.length; i++) { const v = cap.color[i]; if (!v) continue; const al = (v >>> 24) / 255 * a; const X = i % BW, Y = (i / BW) | 0; if ((v & 0xffffff) === 0) putS(X, Y, [0, 0, 0], 0.65 * al); else putS(X, Y, c, al); }
}
const win = (t, t0, t1, f = 0.4) => Math.min(clamp((t - t0) / f), clamp((t1 - t) / f));

// ---- the board: a deep-blue starfield that scrolls past, with a soft glow behind each army
let BG = null;
const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, h = (a, b) => hash(a * 57.3 + b * 131.7), u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v); };
const fbm = (x, y) => vn(x, y) * 0.55 + vn(x * 2.1 + 7, y * 2.1 + 3) * 0.3 + vn(x * 4.3 + 11, y * 4.3 + 5) * 0.15;
const TREES = S.environment.TREES;
const ROCKS = S.environment.ROCKS;
const WHEELS = S.environment.WHEELS;
const SHIELDS = S.environment.SHIELDS;
const TENTS = S.environment.TENTS;
const POLES = S.environment.POLES;
const FIRES = S.environment.FIRES;
function tree(x, y, r, dry) {   // seen from above: a shaded crown of leaf clumps
  const dk = dry ? [78, 62, 36] : [24, 54, 32], md = dry ? [116, 96, 58] : [44, 92, 52], lt = dry ? [160, 136, 84] : [84, 140, 74], hl = dry ? [196, 172, 112] : [132, 182, 104];
  disc(x + r * 0.25 + 0.8, y + r * 0.35 + 1.2, r * 1.05, [12, 18, 10], 0.45, [12, 18, 10], 0.5);
  disc(x, y, r, dk, 1, [14, 30, 18], 0.9);
  for (let i = 0; i < 8; i++) { const an = hash(x * 3 + i * 11) * 6.283, d = r * 0.5 * hash(y + i * 5); disc(x + Math.cos(an) * d, y + Math.sin(an) * d, r * 0.48, md, 0.95, md, 0.3); }
  for (let i = 0; i < 8; i++) { const an = -2.4 + (hash(x + i * 7) - 0.5) * 2.0, d = r * 0.42 * (0.5 + hash(i)); disc(x + Math.cos(an) * d, y + Math.sin(an) * d, r * 0.3, lt, 0.92, lt, 0.3); }
  for (let i = 0; i < 7; i++) block(x - r * 0.65 + hash(i * 3 + x) * r * 0.9, y - r * 0.65 + hash(i * 7 + y) * r * 0.9, 0.5, hl, 0.9);
}
function buildBG() {
  for (let sy = 0; sy < BH; sy++) for (let x = 0; x < BW; x++) {
    const bx = x / K, by = sy / K, n = fbm(bx / 22, by / 22), g = hash(x * 1.7 + sy * 311.3), road = Math.exp(-(((by - 165) / 40) ** 2)) * (0.6 + 0.4 * fbm(bx / 10, by / 30));
    let c = mixc([62, 78, 42], [110, 90, 58], clamp((n - 0.35) * 2)); c = mixc(c, [124, 102, 70], road * 0.7);
    const streak = road > 0.35 && hash(Math.floor(bx * 1.3) * 3.1) > 0.82 ? 0.86 : 1, k = (0.9 + g * 0.2) * streak, dark = 1 - 0.3 * Math.max(0, Math.abs(by - 160) / 160 - 0.5), i = (sy * BW + x) * 3;
    buf[i] = c[0] * k * dark; buf[i + 1] = c[1] * k * dark; buf[i + 2] = c[2] * k * dark;
  }
  for (let i = 0; i < 380; i++) { const x = hash(i * 3.3) * W, y = hash(i * 7.7 + 1) * H, c = hash(i + 9) > 0.4 ? [92, 124, 62] : [128, 112, 70]; block(x, y, 0.5, c, 0.8); block(x - 0.5, y - 0.5, 0.5, c, 0.6); block(x + 0.5, y - 0.5, 0.5, c, 0.6); }
  // pond
  { const cx = 14, cy = 178, rx = 12, ry = 8; for (let sy = Math.floor((cy - ry - 2) * K); sy < Math.ceil((cy + ry + 2) * K); sy++) for (let x = Math.floor((cx - rx - 2) * K); x < Math.ceil((cx + rx + 2) * K); x++) { const dx = (x / K - cx) / rx, dy = (sy / K - cy) / ry, d = dx * dx + dy * dy + (fbm(x / 14, sy / 14) - 0.5) * 0.25; if (d < 1) putS(x, sy, mixc([40, 92, 128], [24, 58, 96], clamp(dy * 0.5 + 0.5)), 1); else if (d < 1.28) putS(x, sy, [118, 100, 66], 0.9); } for (let i = 0; i < 9; i++) block(cx - rx + 2 + hash(i) * 28, cy + ry - 1 + hash(i + 3) * 2, 0.5, [70, 110, 52]); }
  for (const [x, y, r] of ROCKS) { disc(x + 0.8, y + 1, r, [20, 22, 16], 0.5, [20, 22, 16]); disc(x, y, r, [112, 108, 110], 1, [48, 46, 52], 0.9); disc(x - r * 0.3, y - r * 0.3, r * 0.4, [168, 164, 166], 0.8, [168, 164, 166], 0.5); }
  for (const [x, y] of WHEELS) { for (let a = 0; a < 6.283; a += 0.1) block(x + Math.cos(a) * 3.2, y + Math.sin(a) * 3.2, 0.6, [104, 72, 42]); for (let a = 0; a < 6.283; a += 0.7854) line(x, y, x + Math.cos(a) * 3.2, y + Math.sin(a) * 3.2, [84, 58, 34], 0.9, 1); block(x - 0.5, y - 0.5, 1, [150, 110, 60]); }
  for (const [x, y, side] of SHIELDS) { disc(x + 0.6, y + 0.8, 2.1, [18, 18, 14], 0.5, [18, 18, 14]); disc(x, y, 2.1, side ? [232, 226, 206] : [226, 112, 28], 1, [30, 22, 18], 0.8); disc(x, y, 0.7, [220, 200, 120], 1, [220, 200, 120], 0.3); }
  for (let i = 0; i < 26; i++) { const x = (i % 2 ? 160 : 4) + hash(i * 5.1) * 14, y = 118 + hash(i * 2.9) * 96, an = -1.2 + hash(i + 5) * 0.5, c = i % 2 ? [150, 120, 80] : [196, 190, 176]; line(x, y, x + Math.cos(an) * 3.5, y + Math.sin(an) * 3.5, c, 0.95, 1); block(x - 0.3, y - 0.3, 0.6, [60, 50, 40]); }
  for (const [x, y, side] of TENTS) { const w = 5, h = 4.2, cloth = side ? [226, 220, 198] : [226, 112, 28], trim = side ? [190, 160, 90] : [255, 190, 90]; block(x - w + 0.8, y - h + 1, w * 2, [16, 16, 12], 0.45, 0); for (let yy = -h; yy < h; yy += 0.5) for (let xx = -w; xx < w; xx += 0.5) block(x + xx, y + yy, 0.5, mixc(cloth, xx < 0 ? [255, 255, 255] : [0, 0, 0], 0.16)); for (let yy = -h; yy < h; yy += 0.5) block(x - 0.25, y + yy, 0.5, trim); for (let xx = -w; xx < w; xx += 0.5) { block(x + xx, y - h, 0.5, [24, 18, 18]); block(x + xx, y + h - 0.5, 0.5, [24, 18, 18]); } }
  for (const [x, y, r, dry] of TREES) tree(x, y, r, dry);
  for (const [x, y] of FIRES) { disc(x, y, 2.4, [26, 20, 18], 1, [90, 84, 78], 0.8); }
  for (const [x, y] of POLES) line(x, y - 16, x, y, [96, 72, 48], 1, 1);
  glow(90, 60, 110, [120, 24, 40], 0.1); glow(90, 262, 110, [150, 110, 24], 0.1);
  // high haze at both ends
  for (let sy = 0; sy < BH; sy++) { const by = sy / K, h = Math.max(clamp((40 - by) / 40), clamp((by - 280) / 40)) * 0.35; if (h <= 0) continue; for (let x = 0; x < BW; x++) { const i = (sy * BW + x) * 3; buf[i] *= 1 - h; buf[i + 1] *= 1 - h; buf[i + 2] *= 1 - h; } }
}
function background(t) {
  if (!BG) { buildBG(); BG = Float32Array.from(buf); }
  buf.set(BG);
  for (const [x, y, side] of POLES) for (let r = 0; r < 4; r++) for (let q = 0; q < 8 - r * 0.5; q++) block(x + 0.5 + q, y - 16 + r + Math.sin(t * 5 + q * 0.6 + x) * (q * 0.18), 1, r === 1 || r === 2 ? (side ? [250, 246, 232] : [255, 150, 40]) : (side ? [196, 190, 172] : [214, 104, 20]));
  for (const [x, y] of FIRES) { const fl = 0.6 + 0.4 * Math.sin(t * 17 + x), fl2 = hash(Math.floor(t * 12) + x); glow(x, y, 9, [255, 140, 40], 0.3 * fl); block(x - 1, y - 1.5 - fl2 * 1.5, 2, [255, 190, 70], 0.9); block(x - 0.5, y - 2.5 - fl2 * 2, 1, [255, 240, 150], 0.9); }
  for (let i = 0; i < 7; i++) { const x = (hash(i * 5.1) * 220 + t * (4 + i)) % 220 - 20, y = 40 + hash(i * 9.3) * 240, act = 0.05 + 0.08 * clamp((t - 24) / 6); glow(x, y, 16 + hash(i) * 10, [150, 126, 90], act); }
  for (let i = 0; i < 8; i++) { const ph = (t * 0.7 + hash(i * 3.3) * 6) % 6, x = 3 + hash(i * 1.7) * 18, y = 171 + hash(i * 4.4) * 14; if (ph < 1) block(x, y, 0.8, [200, 230, 255], 0.8 * Math.sin(ph * 3.14)); }
}

// ---- units and primes
const UNIT = S.layout.unit ?? 1;
function drawUnits(t) {
  const tab = dispTab(t), vibP = new Set(); for (const k of clashes(t)) if (k.w > 0.25) { for (const id of k.c.A) vibP.add(id); for (const id of k.c.B) vibP.add(id); }
  for (const u of units) {
    const [x, y] = posU(u, t, tab), a = ARMY[u.army];
    if (t > u.td + 0.9) { block(x, y + 0.3, 0.9 * UNIT * u.size, mixc(u.col ?? a.c, [20, 14, 14], 0.75), 0.6); continue; } // fallen
    if (t > u.td) { const f = (t - u.td) / 0.9; block(x, y - f * 1.5, 1, mixc([255, 255, 255], a.c, f), 1 - f * 0.4); continue; }
    const z = u.size * UNIT, cc = u.col ?? a.c;
    if (S.layout.dot) {   // a single crisp dot; where armies are locked in battle it shivers, and some flash
      let X = x, Y = y;
      if (vibP.has(u.pid)) { const fr = Math.floor(t * 30), h1 = hash(u.sx * 3.1 + u.sy * 1.7 + fr * 7.3), h2 = hash(u.sx * 1.9 + u.sy * 4.3 + fr * 5.1); X += (h1 - 0.5) * 1.6; Y += (h2 - 0.5) * 1.6; if (hash(u.sx + u.sy * 2 + fr * 3.7) > 0.93) { block(X, Y, z * 1.4, [255, 255, 255]); continue; } }
      block(X, Y, z, u.edge ? mixc(cc, [255, 230, 150], 0.6) : mixc([cc[0] * u.shade, cc[1] * u.shade, cc[2] * u.shade], a.hi, 0.35));
      continue;
    }
    block(x + 0.3 * z, y + 0.4 * z, z, [0, 0, 0], 0.4);
    block(x - 0.1 * z, y - 0.1 * z, 1.2 * z, u.edge ? mixc(cc, [255, 214, 120], 0.55) : [cc[0] * u.shade, cc[1] * u.shade, cc[2] * u.shade]);
    block(x, y, 0.5 * z, u.edge ? [255, 244, 190] : a.hi, 0.6);
  }
}
const inDuel = (p, t) => DUEL_SPECS.some((d) => (d.a === p.id || d.b === p.id) && t > d.t0 - 1 && t < d.t1);
function disc(cx, cy, r, c, al, rim = [18, 8, 14], rw = 1.0) {
  const X = cx * K, Y = cy * K, R = r * K;
  for (let y = Math.floor(Y - R - 1); y <= Math.ceil(Y + R + 1); y++) for (let x = Math.floor(X - R - 1); x <= Math.ceil(X + R + 1); x++) {
    const dx = x + 0.5 - X, dy = y + 0.5 - Y, d = Math.hypot(dx, dy); if (d > R) continue;
    let col; if (d > R - rw) col = rim; else { const lit = clamp((-dx - dy) / (1.5 * R), -1, 1); col = mixc(c, lit > 0 ? [255, 255, 255] : [0, 0, 0], Math.abs(lit) * 0.45); if (Math.hypot(dx + R * 0.35, dy + R * 0.35) < R * 0.22) col = [255, 255, 255]; }
    putS(x, y, col, al);
  }
}
function capsule(cx, y0, y1, r, fill, rim, al) {
  const X = cx * K, A = y0 * K, B = y1 * K, R = r * K;
  for (let y = Math.floor(A - R - 1); y <= Math.ceil(B + R + 1); y++) for (let x = Math.floor(X - R - 1); x <= Math.ceil(X + R + 1); x++) {
    const px = x + 0.5 - X, py = y + 0.5, qy = clamp(py, A, B), d = Math.hypot(px, py - qy); if (d > R) continue;
    putS(x, y, d > R - 1.4 ? rim : mixc(fill, [255, 255, 255], clamp(-px / R, 0, 1) * 0.25), al);
  }
}
function plate(str, x, y, c, a, sc = 1) {   // sc < 1: a small name tag
  if (NOTEXT && a > 0.02 && FRAME) FRAME.tx.push(["p", str, +x.toFixed(1), +y.toFixed(1), c.map(Math.round), +a.toFixed(2), sc]);
  if (NOTEXT || a <= 0.02) return; const w = (str.length * 3.6 + 4) * sc, h = 7.5 * sc, x0 = Math.round((x - w / 2) * K), y0 = Math.round((y - h / 2) * K), x1 = Math.round((x + w / 2) * K), y1 = Math.round((y + h / 2) * K);
  for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const ex = xx === x0 || xx === x1 - 1, ey = yy === y0 || yy === y1 - 1; if (ex && ey) continue; putS(xx, yy, ex || ey ? mixc(c, [0, 0, 0], 0.25) : [10, 8, 20], (ex || ey ? 0.85 : 0.78) * a); }
  textAt(str, x, y, [255, 246, 220], a, { font: "mini" });
}
function drawPrime(p, t) {
  const al0 = primeAlpha(p, t); if (al0 <= 0.01) return; const al = al0 * (p.sits ? 0.6 : 1);
  const [x, y] = primePos(p, t), a = ARMY[p.switchT !== undefined && t > p.switchT ? 1 - p.army : p.army], fighting = inDuel(p, t), sup = SUPER.has(p.id), dir = p.army ? 1 : -1;
  const pc = sup ? mixc(a.c, [255, 255, 255], 0.3) : mixc(a.c, [255, 255, 255], 0.12);
  const clashing = clashes(t).some((k) => k.c.ha === p.id || k.c.hb === p.id), pul = 0.75 + 0.25 * Math.sin(t * 6 + p.x) + (clashing ? 0.4 : 0), shk = fighting ? Math.sin(t * 50) * 0.5 : 0, X = x + shk;
  for (let k = 6; k >= 1; k--) { const q = primePos(p, t - k * 0.04); if (Math.hypot(q[0] - x, q[1] - y) > 0.8) glow(q[0], q[1], (sup ? 5 : 3.8) - k * 0.4, pc, 0.22 * (1 - k / 7) * al); }
  glow(x, y, (sup ? 9 : p.minor ? 4.5 : 6) + (fighting || clashing ? 4 : 0), pc, (sup ? 0.5 : 0.4) * pul * al);
  let labelY;
  if (sup) {   // a chariot: one snug, ornate pill around the warrior (front) and the charioteer (behind)
    const rr = 1.9, f = y + dir * rr, r = y - dir * rr;
    for (const sx of [-1, 1]) { disc(X + sx * (rr + 0.95), y, 1.05, [36, 28, 24], al, [255, 214, 110], 0.5); block(X + sx * (rr + 0.95) - 0.25, y - 0.25, 0.5, [255, 214, 110], al); }   // wheels
    capsule(X, Math.min(f, r), Math.max(f, r), rr + 0.6, mixc(a.c, [24, 18, 26], 0.5), [255, 226, 140], al);
    for (const sx of [-1, 1]) line(X + sx * (rr + 0.1), y - 3.2, X + sx * (rr + 0.1), y + 3.2, [255, 226, 140], 0.55 * al, 1);   // gilded side bands
    block(X - 0.5, f + dir * (rr + 0.4) - 0.5, 1, [255, 236, 160], al); block(X - 0.25, f + dir * (rr + 1.3) - 0.25, 0.5, [255, 255, 255], al);   // crest
    const py0 = r - dir * (rr + 0.7); line(X, py0, X, py0 - dir * 4.2, [214, 180, 96], 0.95 * al, 1);                                          // pennant pole and flag
    for (let q = 0; q < 3; q++) block(X + 0.3 + q * 0.9, py0 - dir * 3.8 + Math.sin(t * 8 + q) * 0.35, 0.9, a.hi, al);
    disc(X, r, rr, p.companion ? p.companion.col : mixc(pc, [40, 30, 34], 0.5), al, [18, 8, 14], 0.7);
    disc(X, f, rr, pc, al, [18, 8, 14], 0.7);
    sparkle(X, f, pc, 2, 0.5 * al);
    labelY = y + 8;
  } else { disc(X, y, p.minor ? 1.7 : 2.3, pc, al, [18, 8, 14], 0.8); labelY = y + (p.minor ? 5 : 6); }
  const bp = baseP(p, t), away = LONE.has(p.id) ? 0 : smooth(clamp((Math.hypot(x - bp[0], y - bp[1]) - 8) / 6));
  const L0 = p.labelAt ?? 6.5, L1 = p.labelTo ?? (p.minor ? 21 : Infinity);
  const la = (DUEL_SPECS.some((d) => t > d.t0 - 0.5 && t < d.t1 + 0.5) ? 0 : 1) * (1 - away) * win(t, L0, L1, 0.6) * al * 0.95;
  plate(p.name, x, labelY, pc, la);
  if (p.tag) { const ta = win(t, S.events.tagFrom ?? 5, S.events.tagTo ?? 1e9, 0.8) * al * 0.85 * (inDuel(p, t) ? 0.7 : 1); plate(p.name, x, y - dir * (sup ? 7.5 : 5.5), pc, ta, 0.62); }   // small tag on the rear side, clear of the fight
  if (p.companion) plate(p.companion.name, x, labelY + 8, p.companion.col, la);
  if (FRAME) FRAME.l.push([p.id, +x.toFixed(1), +labelY.toFixed(1), +la.toFixed(2)]);
}
const SCOL = { wind: [190, 240, 255], fire: [255, 150, 50], lightning: [150, 190, 255], triple: [150, 210, 255], ring: [255, 215, 100], holy: [255, 235, 150], spear: [200, 100, 255], rain: [150, 255, 180], beam: [200, 230, 255] };
const RALLY = [];
for (const c of CLASH) for (const side of [0, 1]) {
  const per = GEN ? 1.1 : 0.3;
  for (let j = 0; c.t0 + 1.2 + j * per < c.t1 - 0.8; j++) {
    const t0 = c.t0 + 1.2 + j * per + side * 0.15 + (hash(j * 3.7 + side * 9 + c.t0) - 0.5) * 0.08, r = hash(j * 5.3 + side * 11 + c.t0);
    const nA = 1 + Math.floor(hash(j * 2.3 + side * 5 + c.t0) * 3); RALLY.push({ c, side, j, t0: GEN ? t0 + side * 0.4 : t0, n: nA, kind: GEN ? nA - 1 : r < 0.55 ? 0 : r < 0.85 ? 1 : 2, fl: GEN ? 0.3 : 0.45 });
  }
}
function rally(t) {   // a steady exchange of big glowing arrows between the two heroes of every clash
  const tabPos = new Map();
  if (GEN) { for (const r of RALLY) { const age = t - r.t0; if (age < 0 || age > 1.0) continue; const c = r.c, A = primePos(P[r.side ? c.hb : c.ha], r.t0), V = primePos(P[r.side ? c.ha : c.hb], r.t0), army = P[r.side ? c.hb : c.ha].army, L = Math.hypot(V[0] - A[0], V[1] - A[1]); spriteAt(AVs[`${army}_${r.n}_${bucket(L / ASC)}`], age, A, V, 1, 1, ASC); } return; }
  for (const r of RALLY) {
    const age = t - r.t0; if (age < -0.01 || age > r.fl + 0.35) continue;
    const c = r.c, key = c.ha + c.hb, A = tabPos.get(key + "a") ?? primePos(P[c.ha], t), B = tabPos.get(key + "b") ?? primePos(P[c.hb], t); tabPos.set(key + "a", A); tabPos.set(key + "b", B);
    const S = r.side ? B : A, V = r.side ? A : B, army = r.side ? P[c.hb].army : P[c.ha].army, ac = ARMY[army];
    const dx = V[0] - S[0], dy = V[1] - S[1], L = Math.hypot(dx, dy), vx = dx / L, vy = dy / L, px = -vy, py = vx, arc = Math.sin(r.j * 1.7 + r.side) * 3.5;
    const reach = r.kind === 0 ? 0.8 : r.kind === 2 ? 1.6 : 1, u = clamp(age / r.fl) * reach, bow = Math.sin(Math.PI * clamp(u)) * arc, hx = S[0] + dx * u + px * bow, hy = S[1] + dy * u + py * bow;
    if (age < 0.14) { const k = 1 - age / 0.14; ring(S[0], S[1], 3 + (1 - k) * 8, [255, 255, 255], 0.8 * k, 1); sparkle(S[0] + vx * 2.5, S[1] + vy * 2.5, [255, 255, 255], 4, k); }
    if (age <= r.fl + 0.12) { const tl = clamp((age - r.fl) / 0.12), tx = lerp(S[0], hx, tl), ty = lerp(S[1], hy, tl); beam(tx, ty, hx, hy, ac.hi, 1); }
    const ia = age - r.fl * (r.kind === 0 ? 0.8 : 1);
    if (r.kind !== 2 && ia > -0.02 && ia < 0.35) {
      const k = 1 - Math.max(0, ia) / 0.35, f = r.kind === 0 ? 0.8 : 1, ix = S[0] + dx * f, iy = S[1] + dy * f;
      if (r.kind === 0) { ring(ix, iy, 1.5 + ia * 22, [255, 240, 190], 0.95 * k, 2); sparkle(ix, iy, [255, 255, 255], 5, k); }
      else { ring(ix, iy, 2 + ia * 18, ac.hi, 0.9 * k, 1); sparkle(ix, iy, [255, 255, 255], 5, k); }
    }
  }
}
function zoomBuf(z, cx, cy) {
  const src = Float32Array.from(buf), X = cx * K, Y = cy * K;
  for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) { const sx = clamp(Math.round(X + (x - X) / z), 0, BW - 1), sy = clamp(Math.round(Y + (y - Y) / z), 0, BH - 1), i = (y * BW + x) * 3, j = (sy * BW + sx) * 3; buf[i] = src[j]; buf[i + 1] = src[j + 1]; buf[i + 2] = src[j + 2]; }
}
function heroArrows(t) {
  for (const d of DUELS_B) {
    if (t < d.spec.t0 || t > d.spec.t1 + 1) continue;
    const A = primePos(P[d.spec.a], d.spec.t0 + 3), B = primePos(P[d.spec.b], d.spec.t0 + 3);
    for (const c of d.charges) if (t >= c.t0 && t <= c.t1) { const u = (t - c.t0) / (c.t1 - c.t0), S = c.who === "A" ? A : B; glow(S[0], S[1], 8 + 12 * u, c.col, 0.55 * u); ring(S[0], S[1], 12 * (1 - u) + 3, [255, 255, 255], 0.7 * u, 1); for (let i = 0; i < 8; i++) { const an = i * 0.785 + t * 6, rr = 14 * (1 - u) + 3; sparkle(S[0] + Math.cos(an) * rr, S[1] + Math.sin(an) * rr, [255, 255, 255], 1, 0.8 * u); } }
    for (const s of d.segs) {
      if (!s.main) continue;
      const S = s.who === "A" ? A : B, V = s.who === "A" ? B : A, ko = !!(d.fatal && d.fatal.seg === s), big = !!s.big, tf = big ? s.tEnd - s.t0 : 0.55, age = t - s.t0; if (age < -0.02 || age > tf + 1.0) continue;
      const dx = V[0] - S[0], dy = V[1] - S[1], L = Math.hypot(dx, dy), vx = dx / L, vy = dy / L, px = -vy, py = vx, col = s.col || SCOL[s.style] || [255, 255, 255];
      const reach = s.kind === "miss" ? 1.9 : 1, u = clamp(age / tf), hx = S[0] + dx * reach * u, hy = S[1] + dy * reach * u;
      if (age >= 0 && (age <= tf || s.kind === "miss")) {
        const len = big ? 26 : 6, tx = hx - vx * len, ty = hy - vy * len, fr = Math.floor(t * 24);
        if (big && s.style === "brahma") {
          const sp0 = 0.38, Nn = 13, cx0 = S[0] + dx * u, cy0 = S[1] + dy * u;
          if (u < sp0) { for (let k = 0; k < 24; k++) glow(cx0 - vx * k * 0.8, cy0 - vy * k * 0.8, 3.6 - k * 0.1, k < 5 ? [255, 255, 255] : [255, 215, 110], 0.4 * (1 - k / 24)); line(cx0 - vx * 18, cy0 - vy * 18, cx0, cy0, [255, 255, 255], 1, 1); sparkle(cx0, cy0, [255, 255, 255], 6, 1); glow(cx0, cy0, 11, [255, 255, 255], 0.6); }
          else { const w = (u - sp0) / (1 - sp0);
            for (let i = 0; i < Nn; i++) { const off = (i - (Nn - 1) / 2) * 2.6 * Math.sin(Math.PI * Math.pow(w, 0.85)), ax = cx0 + px * off, ay = cy0 + py * off; for (let k = 0; k < 8; k++) glow(ax - vx * k * 0.9, ay - vy * k * 0.9, 1.7, i % 2 ? [255, 255, 255] : [255, 215, 110], 0.5 * (1 - k / 8)); line(ax - vx * 8, ay - vy * 8, ax, ay, i % 2 ? [255, 255, 255] : [255, 220, 120], 1, 1); sparkle(ax, ay, [255, 255, 255], 2, 0.95); }
            if (w < 0.35) { const sx0 = S[0] + dx * sp0, sy0 = S[1] + dy * sp0; ring(sx0, sy0, w * 70, [255, 255, 255], 1 - w / 0.35, 2); glow(sx0, sy0, 12 * (1 - w / 0.35) + 2, [255, 240, 190], 0.8 * (1 - w / 0.35)); } }
        } else if (big) {
          for (let k = 0; k < 34; k++) glow(hx - vx * k * 0.8, hy - vy * k * 0.8, 3.8 - k * 0.07, k < 6 ? [255, 255, 255] : col, 0.42 * (1 - k / 34));
          for (const o of [-1.2, 0, 1.2]) line(tx + px * o * 0.6, ty + py * o * 0.6, hx, hy, o ? col : [255, 255, 255], o ? 0.85 : 1, 1);
          for (let i = 0; i < 7; i++) { const an = t * 22 + i * 0.9, bk = i * 3.4; sparkle(hx - vx * bk + Math.cos(an) * 2.4, hy - vy * bk + Math.sin(an) * 2.4, i % 2 ? [255, 255, 255] : col, 1, 0.9); }
          sparkle(hx, hy, [255, 255, 255], 6, 1); glow(hx, hy, 12, [255, 255, 255], 0.6); ring(hx, hy, 4 + 1.5 * Math.sin(t * 30), col, 0.8, 1);
        } else {
          if (s.style === "wind") for (let k = 0; k < 26; k++) { const o = Math.sin(k * 0.8 - t * 40) * 1.8; block(hx - vx * k * 0.5 + px * o, hy - vy * k * 0.5 + py * o, 0.6, k % 2 ? [255, 255, 255] : col, 1 - k / 26); }
          else if (s.style === "fire") for (let k = 0; k < 24; k++) block(hx - vx * k * 0.5 + (hash(k + fr) - 0.5) * 2, hy - vy * k * 0.5 + (hash(k * 3 + fr) - 0.5) * 2, 0.8, k < 8 ? [255, 235, 150] : col, 1 - k / 24);
          else if (s.style === "lightning") { let cx = S[0], cy = S[1]; for (let i = 1; i <= 8; i++) { const nx = lerp(S[0], hx, i / 8) + (i < 8 ? (hash(i * 7 + fr + s.id) - 0.5) * 4 : 0), ny = lerp(S[1], hy, i / 8) + (i < 8 ? (hash(i * 11 + fr + s.id) - 0.5) * 4 : 0); line(cx, cy, nx, ny, [255, 255, 255], 0.95, 1); cx = nx; cy = ny; } glow(hx, hy, 5, col, 0.6); }
          else if (s.style === "triple") for (const o of [-3, 0, 3]) line(tx + px * o, ty + py * o, hx + px * o, hy + py * o, col, 0.95, 1);
          else if (s.style === "ring") { for (let a = 0; a < 16; a++) { const an = (a / 16) * 6.283 + t * 14; block(hx + Math.cos(an) * 3.2, hy + Math.sin(an) * 3.2, 0.7, col); } }
          else { line(tx, ty, hx, hy, col, 0.9, 1); glow(hx, hy, 4, col, 0.5); }
          block(hx - 0.5, hy - 0.5, 1, [255, 255, 255]);
        }
      }
      const ia = t - (s.t0 + tf);   // impact
      if (ia >= 0 && ia < (big ? 0.9 : 0.6) && s.kind !== "miss") {
        const k = 1 - ia / (big ? 0.9 : 0.6);
        if (big) {
          glow(V[0], V[1], 16 + ia * 75, [255, 255, 255], 0.95 * k * k); glow(V[0], V[1], 12 + ia * 40, col, 0.7 * k);
          for (let r = 0; r < 4; r++) { const ar = ia - r * 0.07; if (ar > 0) ring(V[0], V[1], ar * 60, r % 2 ? col : [255, 255, 255], 0.9 * (1 - ar / 0.9), 2); }
          for (let i = 0; i < 40; i++) { const an = (i / 40) * 6.283 + hash(i) * 0.4, dd = ia * (26 + hash(i + 9) * 34); block(V[0] + Math.cos(an) * dd, V[1] + Math.sin(an) * dd, 1.4, i % 3 ? [255, 255, 255] : col, k); sparkle(V[0] + Math.cos(an) * dd * 0.6, V[1] + Math.sin(an) * dd * 0.6, [255, 255, 255], 1, 0.6 * k); }
        } else if (s.kind === "deflect") { ring(V[0], V[1], 2 + ia * 14, [255, 240, 190], 0.8 * k, 1); sparkle(V[0], V[1], [255, 255, 255], 3, 0.9 * k); }
        else { glow(V[0], V[1], 6 + ia * 12, col, 0.7 * k); sparkle(V[0], V[1], [255, 255, 255], 3, k); }
      }
    }
  }
  for (const b of BIGS) {
    const age = t - b.T; if (age < 0) continue;
    if (age < 0.3) { const a = 0.4 * (1 - age / 0.3); for (let i = 0; i < buf.length; i++) buf[i] += (255 - buf[i]) * a; }
    if (b.ko && age < 1.1) for (let i = 0; i < 16; i++) { const an = hash(i * 3) * 6.283, sp = 12 + hash(i + 4) * 22; block(b.pos[0] + Math.cos(an) * sp * age, b.pos[1] + Math.sin(an) * sp * age + 38 * age * age, 1.2, i % 3 ? mixc(ARMY[b.army].c, [255, 255, 255], 0.3) : [255, 255, 255], 1 - age / 1.1); }
  }
}
function drawArrows(t) {
  if (GEN) return;
  for (const a of arrows) {
    if (a.skip || a.skipDraw) continue;
    const c = ARMY[a.src], dx = a.x1 - a.x0, dy = a.y1 - a.y0, L = Math.hypot(dx, dy) || 1, vx = dx / L, vy = dy / L, age = t - a.t1;
    if (t >= a.t0 && t < a.t0 + 0.14) { const k = 1 - (t - a.t0) / 0.14; sparkle(a.x0, a.y0, [255, 255, 255], 2, 0.9 * k); glow(a.x0, a.y0, 3, c.hi, 0.5 * k); }   // muzzle flash
    if (t < a.t0 || age > (a.fatal ? 0.3 : 0.05)) continue;
    const u = Math.min(1, (t - a.t0) / (a.t1 - a.t0)), hx = lerp(a.x0, a.x1, u) + (u >= 1 && a.fatal ? vx * 1.8 : 0), hy = lerp(a.y0, a.y1, u) + (u >= 1 && a.fatal ? vy * 1.8 : 0);
    const len = a.fatal ? 8 : 3.4, tx = hx - vx * len, ty = hy - vy * len;
    if (a.fatal) {
      beam(hx - vx * 10, hy - vy * 10, hx, hy, c.hi, 1);
    } else {
      shaft(tx, ty, hx, hy, mixc(c.hi, [255, 255, 255], 0.2), 2); block(hx - 0.5, hy - 0.5, 1.2, [255, 255, 255]);
    }
  }
  for (const a of arrows) { if (a.skip || a.fatal || a.skipDraw) continue; const age = t - a.t1; if (age > 0 && age < 0.3) sparkle(a.x1, a.y1 - age * 5, ARMY[1 - a.src].hi, 1, 0.8 * (1 - age / 0.3)); }
}

function overlayAdd(rgba, w, h, ox, oy, a, mirrorX = null, z = 1) { // z: enlarge the effect picture z times
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const j = (y * w + x) * 4, pa = rgba[j + 3] / 255; if (!pa) continue; const k = pa * a;
    for (let dy = 0; dy < z; dy++) { const sy = oy + y * z + dy; if (sy < 0 || sy >= BH) continue;
      for (let dx = 0; dx < z; dx++) { const sx = mirrorX === null ? ox + x * z + dx : mirrorX - x * z - dx; if (sx < 0 || sx >= BW) continue;
        const i = (sy * BW + sx) * 3; buf[i] = Math.min(255, buf[i] + rgba[j] * k); buf[i + 1] = Math.min(255, buf[i + 1] + rgba[j + 1] * k); buf[i + 2] = Math.min(255, buf[i + 2] + rgba[j + 2] * k); } } }
}
function blitM(e, t0, t, px, py, mirror, a = 1) { const dt = t - t0; if (dt < 0 || dt >= e.dur) return; const fr = e.frames[Math.min(e.n - 1, Math.floor(dt * e.fps))], X = Math.round(px * KD), Y = Math.round(py * KD); if (!mirror) overlayAdd(fr, e.w, e.h, X - e.ox * ZOOM, Y - e.oy * ZOOM, a, null, ZOOM); else overlayAdd(fr, e.w, e.h, 0, Y - e.oy * ZOOM, a, X + e.ox * ZOOM - 1, ZOOM); }

// ================= the duel: Shweta (left) and Bhishma (right) as full archers, a zoom-in on the clash =================
const KD = K, ZOOM = 1;                          // the duel is drawn twice as large as the board
const putD = (x, y, c, a = 1) => { const sx = Math.round(x * KD), sy = Math.round(y * KD); for (let j = 0; j < KD; j++) for (let i = 0; i < KD; i++) putS(sx + i, sy + j, c, a); };
const paddD = (x, y, c, a = 1) => { const sx = Math.round(x * KD), sy = Math.round(y * KD); for (let j = 0; j < KD; j++) for (let i = 0; i < KD; i++) paddS(sx + i, sy + j, c, a); };
function sparkleD(x, y, c, s, a) { const xi = Math.round(x * KD), yi = Math.round(y * KD), n = s * KD; for (let j = 0; j < KD; j++) for (let i = 0; i < KD; i++) paddS(xi + i, yi + j, c, a); for (let k = 1; k <= n; k++) { const f = a * (1 - k / (n + 1)) * 0.8; paddS(xi + KD - 1 + k, yi, c, f); paddS(xi - k, yi, c, f); paddS(xi, yi + KD - 1 + k, c, f); paddS(xi, yi - k, c, f); } }
const PANEL = { w: 104, h: 80, cy: 78, margin: 3, y: 256, xa: 25, xb: 72, ...(S.duels.panel ?? {}) };   // the corner panel, from the scenario
const GY = 107, XA = PANEL.xa, XB = PANEL.xb, MUZ = 24;          // arena, in duel units (1 unit = 2 board cells): ground line and the archers' x
const BASE = { A: XA, B: XB }, DIR = { A: 1, B: -1 };
const COL = { gold: [255, 224, 130], white: [235, 240, 255] };
const REST = { ...READY, weapon: "bow", sa: -0.4, fx: 12, fy: -20, bx: 6, by: -17, x: -2, y: 0 };
const AIM = { ...REST, crouch: 3, lean: 1, fx: 18, fy: -28, sa: 0, bx: 10, by: -27, nocked: true, ffx: 11, fbx: -9 };
const DRAWN = { ...AIM, crouch: 4, lean: -2, bx: -3, by: -29, pull: true };
const LOOSED = { ...AIM, crouch: 3, lean: 2, fx: 19, bx: -9, by: -32, nocked: false, pull: false };
const HIT = { ...REST, crouch: 6, lean: -7, x: -9, fx: 4, fy: -18, bx: 2, by: -22, ffx: 4, fbx: -9 };
const KO = { ...HIT, crouch: 13, lean: -14, x: -20, fx: -2, fy: -10, bx: -1, by: -10, ffx: 1, ffy: -2, fbx: -12, fby: -2 };
const DODGE = { ...REST, crouch: 15, lean: -12, x: -5, fx: 10, fy: -12, bx: 4, by: -14, ffx: 8, fbx: -8 };
const DV = { back: { ...DODGE, crouch: 6, lean: -9, x: -16, fy: -18 }, leap: { ...DODGE, crouch: 3, lean: -5, y: -17, x: -6, fy: -24, fbx: 4, ffx: 4 }, slide: { ...DODGE, crouch: 19, lean: -18, x: -14 }, duck: { ...DODGE, crouch: 17, lean: 4, x: 2, fy: -26 } };
const GUARD = { ...REST, crouch: 4, lean: 3, x: 1, fx: 16, fy: -30, sa: -1.2, bx: 12, by: -26 };
const WIN = { ...REST, fy: -42, sa: -1.1, crouch: 0, x: -1 };



let tracks, segs, events, flashes, charges, lastReact;
const add = (who, ...k) => tracks[who].push(...k);
function shots(who, looses, slow = 0.56) {
  const L0 = looses[0];
  add(who, [L0 - slow - 0.4, REST], [L0 - slow - 0.1, AIM], [L0 - slow + 0.2, DRAWN]);
  looses.forEach((L, i) => {
    add(who, [L - 0.003, DRAWN], [L, LOOSED, "snap"]);
    const nx = looses[i + 1];
    if (nx !== undefined) add(who, [L + 0.1, AIM], [Math.min(L + 0.22, nx - 0.08), DRAWN]);
  });
  const Ll = looses.at(-1);
  add(who, [Ll + 0.35, { ...LOOSED, bx: -6, by: -25 }], [Ll + 0.8, REST]);
}
const tgt = (who, jy = 0, jx = 0) => [who === "A" ? XB - 6 + jx : XA + 6 + jx, GY - 30 + jy];
const rel = (who) => [BASE[who] + DIR[who] * MUZ, GY - 29];
function react(defender, th, big, ko) {
  flashes.push({ who: defender, t: th });
  if (th - lastReact[defender] < 0.45 && !ko) return;
  lastReact[defender] = th;
  if (ko) add(defender, [th - 0.05, REST], [th + 0.06, HIT, "snap"], [th + 0.9, { ...HIT, x: -14, crouch: 9, lean: -10 }], [th + 2.0, KO]);
  else add(defender, [th - 0.05, REST], [th + 0.06, HIT, "snap"], [th + 0.5, { ...HIT, x: -12, crouch: 4 }], [th + 0.95, REST]);
}
function arrow(who, t0, from, to, { speed = 60, kind = "hit", col = null, big = false, ko = false, id = 0, style = null, main = false } = {}) {
  const dx = to[0] - from[0], dy = to[1] - from[1], d = Math.hypot(dx, dy), v = [dx / d, dy / d], tEnd = t0 + d / speed, defender = who === "A" ? "B" : "A";
  segs.push({ who, t0, tEnd, from, v, speed, kind, col, id, style, big, main, stuck: kind === "hit" || kind === "stop" ? 0.25 : 0 });
  if (kind === "hit") { events.push({ t: tEnd, type: big ? "crit" : "spark", at: to, who, big }); react(defender, tEnd, big, ko); }
  if (kind === "deflect") events.push({ t: tEnd, type: "parry", at: to, who });
}
// the four duels of the day. Beat times are seconds from the moment the slit opens.
const LOOKS = S.duels.looks;
const DUEL_SPECS = S.duels.specs;
let sid = 1;
const DUELS_B = DUEL_SPECS.map((sp) => {
  tracks = { A: [[0, REST]], B: [[0, REST]] }; segs = []; events = []; flashes = []; charges = []; lastReact = { A: -9, B: -9 };
  let bou = null, SH = null; const fb = sp.beats.find((x) => x.shatter);
  if (fb) { const TA = sp.t0 + 0.9 + fb.t, Pt = [51.2, GY - 57], fr = rel("A"); SH = { TA, Pt, TI: TA + Math.hypot(Pt[0] - fr[0], Pt[1] - fr[1]) / (fb.speed ?? 60) }; }
  for (const b of sp.beats) {
    if (b.kind === "boulder") { const tb = SH.TI - 2.3; tracks.B = tracks.B.filter((p) => p[0] < tb - 0.55); add("B", [tb - 0.5, REST], [tb + 0.25, { ...WIN, x: 0 }, "snap"], [SH.TI + 0.02, { ...WIN, x: 0 }]); bou = { tb, TI: SH.TI }; continue; }
    const t = sp.t0 + 0.9 + b.t, who = b.who, other = who === "A" ? "B" : "A", from = rel(who);
    shots(who, [t], b.charge ? b.charge + 0.3 : 0.56);
    if (b.charge) charges.push({ who, t0: t - b.charge, t1: t, col: b.col });
    const to = b.shatter ? SH.Pt : sp.storm && b.kind === "deflect" && who === "A" ? [56.5, GY - 29] : b.kind === "flag" ? [XB + 12, GY - 56] : b.kind === "miss" ? (who === "A" ? [XB + 70, GY - 33] : [XA - 70, GY - 33]) : tgt(who, b.jy ?? 0);
    const speed = b.speed ?? 60, fly = Math.hypot(to[0] - from[0], to[1] - from[1]) / speed;
    arrow(who, t, from, to, { speed, kind: b.kind === "flag" || b.shatter ? "stop" : b.kind, big: b.big, ko: b.ko, col: b.charge ? b.col : null, id: sid++, style: b.style, main: true });
    if (sp.storm && b.kind === "deflect" && who === "A") events.push({ t: t + fly, type: "dome", at: to, who });
    if (b.shatter) { const TI = SH.TI; events.push({ t: TI, type: "shatter", at: SH.Pt, who }, { t: TI, type: "crit", at: SH.Pt, who, big: true }); flashes.push({ who: "B", t: TI + 0.08 }); lastReact.B = TI;
      tracks.B = tracks.B.filter((p) => p[0] < TI); add("B", [TI + 0.03, HIT, "snap"], [TI + 0.7, { ...HIT, x: -22, crouch: 8, lean: -12, y: -4 }], [TI + 1.4, { ...HIT, x: -12, crouch: 5 }], [TI + 1.9, REST]); }
    if (b.style === "triple") for (const dy of [-26, 26]) arrow(who, t, from, [to[0], to[1] + dy], { speed, kind: "miss", id: sid++, style: "triple" });
    if (b.style === "rain") for (let i = 0; i < 7; i++) { const ox = (hash(i * 3 + sid) - 0.5) * 44; arrow(who, t + 0.1 + i * 0.08, [to[0] + ox + (who === "A" ? -22 : 22), GY - 150], [to[0] + ox, GY - 26], { speed: 95, kind: "stop", id: sid++, style: "rain" }); }
    if (b.kind === "deflect") add(other, [t + fly * 0.9 - 0.2, REST], [t + fly * 0.9 - 0.05, GUARD, "snap"], [t + fly + 0.4, GUARD], [t + fly + 0.85, REST]);
    if (b.kind === "miss") { const dv = DV[b.dodge ?? "back"]; add(other, [t + 0.1, REST], [t + 0.4, dv, "snap"], [t + 1.1, dv], [t + 1.5, REST]); }
    if (b.kind === "flag") events.push({ t: t + fly, type: "flagcut" });
  }
  for (const k of Object.keys(tracks)) { tracks[k].sort((p, q) => p[0] - q[0]); tracks[k] = tracks[k].filter((p, i, a) => i === a.length - 1 || a[i + 1][0] > p[0]); }
  return { spec: sp, bou, SH, tracks, segs, events, flashes, charges, flagCut: events.find((e) => e.type === "flagcut")?.t ?? Infinity };
});
let SIL = false;
setRes({ k: KD });
// ---- Indian attire: part map built once from the standing pose
const CELLS = 24 * 38;
const cellPart = new Int8Array(CELLS).fill(-1);
const PN = ["pelvis", "waist", "chest", "neck", "head", "face", "upperN", "elbowN", "foreN", "handN", "upperF", "elbowF", "foreF", "handF", "thighN", "kneeN", "shinN", "footN", "thighF", "kneeF", "shinF", "footF", "weapon", "offWeapon"];
{
  const st = posed({ ...STAND }), parts = posedParts({ ...STAND }), at = new Map();
  for (const p of parts) for (let i = 0; i < p.n; i++) { const k = p.xs[i] + "," + p.ys[i]; if (!at.has(k)) at.set(k, []); at.get(k).push([p.name, p.color[i]]); }
  for (let i = 0; i < st.n; i++) { const L = at.get(st.xs[i] + "," + st.ys[i]) || []; const m = L.find(([, c]) => c === st.color[i]) || L[0]; if (m && st.src[i] >= 0) cellPart[st.src[i]] = PN.indexOf(m[0]); }
  // fill gaps from the nearest known cell on the same row, then the nearest row
  for (let y = 0; y < 38; y++) for (let x = 0; x < 24; x++) if (cellPart[y * 24 + x] < 0) {
    for (let d = 1; d < 24 && cellPart[y * 24 + x] < 0; d++) { const l = x - d >= 0 ? cellPart[y * 24 + x - d] : -1, r = x + d < 24 ? cellPart[y * 24 + x + d] : -1; if (l >= 0) cellPart[y * 24 + x] = l; else if (r >= 0) cellPart[y * 24 + x] = r; }
  }
  for (let y = 1; y < 38; y++) for (let x = 0; x < 24; x++) if (cellPart[y * 24 + x] < 0) cellPart[y * 24 + x] = cellPart[(y - 1) * 24 + x];
}
setRes({ k: K });
const isSkin = (p) => ["neck", "head", "face", "upperN", "elbowN", "foreN", "handN", "upperF", "elbowF", "foreF", "handF", "chest", "waist", "footN", "footF"].includes(p);
const LOOK = {
  A: { skin: [172, 112, 74], cloth: [238, 232, 214], trim: [226, 176, 60], sash: [214, 140, 30], shawl: [60, 110, 200], hair: [26, 18, 20], bow: [200, 150, 50], crown: [240, 190, 60], gem: [210, 40, 50] },
  B: { skin: [196, 140, 98], cloth: [166, 44, 40], trim: [230, 190, 80], sash: [240, 150, 30], shawl: [232, 120, 30], hair: [20, 14, 16], bow: [120, 40, 40], crown: [90, 60, 40], gem: [120, 240, 255] },
};
function shadeOf(R, G, B) { return clamp(0.3 + 1.05 * ((R + G + B) / 765)); }
function attire(who, q, t) {
  const L = LOOK[who], flip = who === "B", r = posed(q), sk = skeleton(q).joints;
  const bxS = BASE[who] * KD + (flip ? -Math.round((q.x ?? 0) * KD) : Math.round((q.x ?? 0) * KD)), byS = GY * KD + Math.round((q.y ?? 0) * KD);
  const bx = bxS / KD, by = byS / KD;
  const fl = flashes.some((f) => f.who === who && t >= f.t && t < f.t + 0.1);
  const PS = (xs, ys, c, a = 1) => putS(flip ? bxS - xs - 1 : bxS + xs, byS + ys, fl ? [255, 255, 255] : SIL ? [10, 8, 18] : c, a);
  // ornament stamp: a KD x KD block at a (fractional) local cell position
  const P = (lx, ly, c, a = 1) => { const X = Math.round(lx * KD), Y = Math.round(ly * KD); for (let j = 0; j < KD; j++) for (let i = 0; i < KD; i++) PS(X + i, Y + j, c, a); };
  for (let i = 0; i < r.n; i++) {
    const c = r.color[i]; if (!(c >>> 24)) continue;
    const R0 = c & 255, G0 = (c >>> 8) & 255, B0 = (c >>> 16) & 255, part = r.src[i] >= 0 ? PN[cellPart[r.src[i]]] : "weapon";
    const xs = r.xs[i], ys = r.ys[i], x = xs / KD, y = ys / KD;
    let base;
    if (part === "weapon" || part === "offWeapon") { const lum = (R0 + G0 + B0) / 765; base = lum > 0.8 ? [244, 236, 214] : mixc([R0, G0, B0], L.bow, 0.75); PS(xs, ys, base); continue; }
    if (part === "head" || part === "face") { base = (y <= sk.head[1] - 1.6 || x <= sk.head[0] - 1.8) ? L.hair : L.skin; }
    else if (part === "pelvis") base = L.sash;
    else if (isSkin(part)) base = L.skin;
    else if (/^shin/.test(part)) base = y > Math.min(sk.ankleN[1], sk.ankleF[1]) - 3.4 ? L.trim : L.cloth;
    else base = L.cloth; // thighs, knees: dhoti
    let k = shadeOf(R0, G0, B0);
    let col = [base[0] * k, base[1] * k, base[2] * k];
    if (r.ink[i]) col = mixc(base, [18, 8, 8], 0.78);
    PS(xs, ys, [clamp(col[0], 0, 255), clamp(col[1], 0, 255), clamp(col[2], 0, 255)]);
  }
  // dhoti folds hanging in front of the knees
  const hm = sk.pelvis;
  for (let k = 0; k < 7; k++) P(hm[0] + 2.5 + Math.sin(t * 3 + k) * 0.6, hm[1] + 2 + k, k % 2 ? L.cloth : mixc(L.cloth, [120, 100, 90], 0.3));
  // necklace, armlets, bracelets
  const nk = sk.neck, ch = sk.chest;
  for (let dx = -3; dx <= 3; dx++) P(nk[0] + dx, nk[1] + 2 + Math.abs(dx) * 0.4, L.trim);
  P(nk[0], nk[1] + 5, L.gem); P(nk[0], nk[1] + 4, L.trim);
  for (const [s, e, h] of [[sk.shoulderN, sk.elbowN, sk.handN], [sk.shoulderF, sk.elbowF, sk.handF]]) {
    const mx = lerp(s[0], e[0], 0.55), my = lerp(s[1], e[1], 0.55);
    P(mx, my, L.trim); P(mx + 1, my, L.trim); P(mx, my + 1, L.trim);
    P(h[0] - 1, h[1], L.trim); P(h[0] - 1, h[1] + 1, L.trim);
  }
  // angavastra: a shawl streaming from the near shoulder
  const sh = sk.shoulderN;
  for (let k = 0; k < 15; k++) {
    const fx = -k * 0.55 + Math.sin(t * 5 + k * 0.55) * k * 0.2 - 0.5, fy = k * 0.85 + Math.cos(t * 4 + k * 0.4) * 0.5;
    const c = k % 4 === 0 ? mixc(L.shawl, [255, 255, 255], 0.25) : L.shawl;
    P(sh[0] + fx, sh[1] + fy, c); P(sh[0] + fx + 1, sh[1] + fy, mixc(c, [0, 0, 0], 0.25));
  }
  // head: kundala earring, tilak, then crown (Abhimanyu) or topknot with the mani gem (Ashwatthama)
  const hd = sk.head;
  P(hd[0] + 0.5, hd[1] + 2.5, L.trim); P(hd[0] + 0.5, hd[1] + 3.5, L.trim);
  if (who === "A") {
    P(hd[0] + 3, hd[1] - 1.3, L.gem);
    for (let k = 0; k < 5; k++) for (let dx = -3 + (k > 2 ? 1 : 0); dx <= 3 - (k > 2 ? 1 : 0); dx++) P(hd[0] + dx - 0.5, hd[1] - 3.4 - k, k === 0 ? L.trim : k % 2 ? L.crown : mixc(L.crown, [255, 240, 160], 0.4));
    P(hd[0] - 0.5, hd[1] - 5.5, L.gem); P(hd[0] - 0.5, hd[1] - 9.4, [255, 240, 160]);
  } else {
    const pulse = 0.6 + 0.4 * Math.sin(t * 4);
    P(hd[0] + 3, hd[1] - 1.4, L.gem); P(hd[0] + 3, hd[1] - 2.4, mixc(L.gem, [255, 255, 255], pulse));
    for (let k = 0; k < 4; k++) for (let dx = -2; dx <= 1 + (k < 2 ? 1 : 0); dx++) P(hd[0] + dx, hd[1] - 3.4 - k, L.hair);
    P(hd[0] - 1, hd[1] - 8, L.hair); P(hd[0] - 2, hd[1] - 8, L.hair); // topknot
    P(hd[0] + 1, hd[1] - 4, L.trim);
    for (let d = 1; d <= 3 * KD; d++) { const lx = Math.round((hd[0] + 3) * KD) + d; paddS(flip ? bxS - lx - 1 : bxS + lx, byS + Math.round((hd[1] - 1.4) * KD), L.gem, 0.18 * pulse); } // mani glow
  }
  for (let xx = -9 * KD; xx <= 9 * KD; xx++) for (let j = 0; j < KD; j++) putS(Math.round(bxS) + xx, GY * KD + KD + j, [20, 14, 28], 0.4 * (1 - Math.abs(xx / KD) / 11));
}


LOOK.A = { skin: [196, 140, 98], cloth: [240, 236, 224], trim: [226, 190, 80], sash: [240, 200, 60], shawl: [255, 255, 255], hair: [30, 20, 20], bow: [220, 200, 120], crown: [250, 215, 90], gem: [120, 220, 255] };   // Shweta: white and gold
LOOK.B = { skin: [186, 130, 92], cloth: [234, 234, 246], trim: [220, 190, 110], sash: [215, 215, 235], shawl: [190, 205, 240], hair: [238, 238, 244], bow: [235, 235, 255], crown: [200, 200, 225], gem: [150, 200, 255] };  // Bhishma: white hair, white robes
const STYLE_COL = { holy: [255, 235, 150], spear: [200, 100, 255], rain: [150, 255, 180], triple: [150, 210, 255], ring: [255, 215, 100] };
function lineD(x0, y0, x1, y1, c, a) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * KD * 1.2); for (let i = 0; i <= n; i++) { const u = i / n; paddD(lerp(x0, x1, u), lerp(y0, y1, u), c, a); } }
function styleFx(s, t, hx, hy, v, fade) {
  const st = s.style, px = -v[1], py = v[0], fr = Math.floor(t * 24);
  if (st === "wind") for (let k = 0; k < 70; k++) { const bk = k * 0.55, o = Math.sin(bk * 0.9 - t * 40) * (2.5 + k * 0.1); for (const w of [0, 0.7]) { paddD(hx - v[0] * bk + px * (o + w), hy - v[1] * bk + py * (o + w), [190, 240, 255], (1 - k / 70) * 1.0 * fade); paddD(hx - v[0] * bk - px * (o + w), hy - v[1] * bk - py * (o + w), [255, 255, 255], (1 - k / 70) * 0.8 * fade); } }
  if (st === "fire") for (let k = 0; k < 64; k += 0.5) { const j = (hash(k * 3 + s.id + fr) - 0.5) * (3 + k * 0.25), c = k < 8 ? [255, 240, 160] : k < 22 ? [255, 150, 40] : [220, 60, 20]; paddD(hx - v[0] * k * 0.6 + px * j, hy - v[1] * k * 0.6 + py * j - k * 0.15, c, (1 - k / 64) * 1.0 * fade); if (k % 6 === 0) sparkleD(hx - v[0] * k + px * j, hy - v[1] * k + py * j - 2, [255, 200, 80], 1, 0.6 * fade); }
  if (st === "lightning") { let cx = s.from[0], cy = s.from[1]; const n = 16; for (let pass = 0; pass < 2; pass++) { cx = s.from[0]; cy = s.from[1]; for (let i = 1; i <= n; i++) { const u = i / n, jx = i < n ? (hash(i * 7 + fr + s.id + pass * 5) - 0.5) * 8 : 0, jy = i < n ? (hash(i * 11 + fr + s.id + pass * 9) - 0.5) * 8 : 0, nx = lerp(s.from[0], hx, u) + jx, ny = lerp(s.from[1], hy, u) + jy; { lineD(cx, cy, nx, ny, pass ? [255, 255, 255] : [110, 170, 255], (pass ? 1 : 0.7) * fade); if (!pass) { lineD(cx, cy + 1, nx, ny + 1, [140, 190, 255], 0.6 * fade); lineD(cx + 1, cy, nx + 1, ny, [140, 190, 255], 0.6 * fade); } } cx = nx; cy = ny; } } sparkleD(hx, hy, [255, 255, 255], 3, 0.9 * fade); }
  if (st === "ring") { for (let a = 0; a < 24; a++) { const an = (a / 24) * 6.283 + t * 14; paddD(hx + Math.cos(an) * 7, hy + Math.sin(an) * 7, [255, 215, 100], 0.9 * fade); paddD(hx + Math.cos(an) * 5.5, hy + Math.sin(an) * 5.5, [255, 255, 200], 0.5 * fade); } for (let a = 0; a < 4; a++) { const an = (a / 4) * 6.283 + t * 14; lineD(hx, hy, hx + Math.cos(an) * 7, hy + Math.sin(an) * 7, [255, 240, 160], 0.7 * fade); } }
  if (st === "brahma") { const total = s.speed * (s.tEnd - s.t0), u = clamp(Math.hypot(hx - s.from[0], hy - s.from[1]) / total), sp0 = 0.38, N = 11;
    if (u < sp0) { glow(hx, hy, 8, [255, 255, 255], 0.6 * fade); for (let k = 0; k < 18; k++) paddD(hx - v[0] * k * 0.6, hy - v[1] * k * 0.6, [255, 230, 150], (1 - k / 18) * fade); sparkleD(hx, hy, [255, 255, 255], 4, fade); }
    else { const w = (u - sp0) / (1 - sp0); for (let i = 0; i < N; i++) { const off = (i - (N - 1) / 2) * 2.3 * Math.sin(Math.PI * Math.pow(w, 0.85)), ax = hx + px * off, ay = hy + py * off; for (let k = 0; k < 10; k++) paddD(ax - v[0] * k * 0.7, ay - v[1] * k * 0.7, i % 2 ? [255, 255, 255] : [255, 215, 110], (1 - k / 10) * fade); sparkleD(ax, ay, [255, 255, 255], 2, 0.9 * fade); } if (w < 0.3) for (let a = 0; a < 20; a++) { const an = a * 0.314; paddD(hx - v[0] * w * 30 + Math.cos(an) * w * 40, hy - v[1] * w * 30 + Math.sin(an) * w * 20, [255, 255, 255], (1 - w / 0.3) * fade); } } }
  if (st === "beam") { const L = Math.hypot(hx - s.from[0], hy - s.from[1]), n = Math.ceil(L * KD); for (let i = 0; i <= n; i++) { const u = i / n, bx = lerp(s.from[0], hx, u), by = lerp(s.from[1], hy, u), w = 3.2 + Math.sin(i * 0.3 - t * 30) * 0.5; for (let o = -Math.ceil(w); o <= Math.ceil(w); o++) { const f = 1 - Math.abs(o) / (w + 0.5); if (f > 0) paddD(bx + px * o * 0.5, by + py * o * 0.5, f > 0.6 ? [255, 255, 255] : [140, 210, 255], f * 0.8 * fade); } } sparkleD(hx, hy, [255, 255, 255], 5, fade); }
  if (st === "spear") { for (let k = 0; k < 22; k++) { const c = k < 4 ? [255, 230, 255] : [150, 70, 200]; paddD(hx - v[0] * k + px * 0.8, hy - v[1] * k + py * 0.8, c, 0.8 * fade); paddD(hx - v[0] * k - px * 0.8, hy - v[1] * k - py * 0.8, c, 0.8 * fade); } for (let k = 0; k < 5; k++) { const wdt = 3 - k * 0.6; for (let o = -wdt; o <= wdt; o += 0.5) paddD(hx + v[0] * (k - 1) + px * o, hy + v[1] * (k - 1) + py * o, [255, 240, 255], 0.9 * fade); } }
}
function drawArrow(s, t) {
  const age = t - s.t0; if (age < 0) return;
  const dur = s.tEnd - s.t0, total = s.speed * dur;
  let travel = s.speed * age, stuck = false;
  if (s.kind === "miss") { if (age > dur + 0.6) return; }
  else if (travel > total) { if (s.kind === "split" || s.kind === "deflect" || age > dur + s.stuck) return; travel = total; stuck = true; }
  const hx = s.from[0] + s.v[0] * travel, hy = s.from[1] + s.v[1] * travel, v = s.v, glow = s.col || STYLE_COL[s.style];
  const fade = stuck ? clamp(1 - (age - dur) / s.stuck) : 1;
  if (glow) {
    for (let k = 0; k < 16; k++) {
      const bk = k * 2.2, tx = hx - v[0] * bk + (hash(k + s.id * 7 + Math.floor(t * 30) * 0.37) - 0.5) * 5, ty = hy - v[1] * bk + (hash(k * 3 + s.id + Math.floor(t * 30) * 0.53) - 0.5) * 5;
      const tw = hash(k + Math.floor(t * 20) + s.id * 11) > 0.45 ? 1 : 0.35;
      paddD(tx, ty, glow, (1 - k / 16) * 0.9 * tw * fade);
      if (k % 4 === 1) sparkleD(tx, ty, [255, 255, 255], 1, 0.7 * tw * fade);
    }
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (dx * dx + dy * dy <= 9) paddD(hx + dx, hy + dy, glow, 0.18 * fade);
  }
  if (s.style) styleFx(s, t, hx, hy, v, fade);
  for (let k = 0; k <= (s.style === "spear" ? 20 : 11) * KD; k++) { // AK: a thin shaft sampled at render-grid steps
    const kk = k / KD, px = (hx - v[0] * kk) * KD, py = (hy - v[1] * kk) * KD;
    const c = kk < 2 ? [236, 244, 255] : kk > 8 ? (s.who === "A" ? [255, 255, 255] : [190, 215, 255]) : [190, 150, 90];
    const w = Math.max(1, KD - 1);
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) putS(Math.round(px) + i, Math.round(py) + j, c, fade);
    if (kk > 8) for (let o = 1; o <= Math.max(1, KD - 1); o++) { putS(Math.round(px), Math.round(py) - o, c, fade * 0.8); putS(Math.round(px), Math.round(py) + w - 1 + o, c, fade * 0.8); }
  }
}
function chargeFx(t) {
  for (const c of charges) {
    if (t < c.t0 || t > c.t1 + 0.1) continue;
    const u = clamp((t - c.t0) / (c.t1 - c.t0)), [cx, cy] = rel(c.who);
    for (let i = 0; i < 14; i++) {
      const ph = (u * 1.6 + hash(i + 3 * (c.who === "A" ? 1 : 7))) % 1, ang = hash(i + 50) * 6.283 + t * 4, rad = 20 * (1 - ph) + 2;
      sparkleD(cx + Math.cos(ang) * rad, cy - 4 + Math.sin(ang) * rad * 0.8, c.col, ph > 0.5 ? 2 : 1, 0.5 + 0.5 * ph);
    }
    const rr = 8 + 6 * u; for (let a = 0; a < 360; a += 12) paddD(cx + Math.cos(a * 0.01745) * rr, cy + Math.sin(a * 0.01745) * rr, c.col, 0.35 * u);
    const sf = frameOf(E.sun, t); overlay(sf, E.sun.w, E.sun.h, Math.round(cx * KD - E.sun.ox), Math.round(cy * KD - E.sun.oy), 0.45 * u, { add: true });
  }
}

function drawFlag(t, d) {
  const px = XB + 12, base = GY, top = GY - 52, cut = d.flagCut, age = t - cut;
  for (let y = top; y < base; y += 0.5) putD(px, y, [70, 50, 40], 1);
  const fx = age < 0 ? px + 1 : px + 1 + age * 12, fy = age < 0 ? top : top + 0.5 * 70 * age * age, tilt = age < 0 ? 0 : age * 2.2;
  if (fy > base + 4) return;
  for (let r = 0; r < 7; r++) for (let q = 0; q < 11 - r * 0.5; q++) { const wv = Math.sin(t * 5 + q * 0.5) * (q * 0.12) + tilt * q * 0.35; putD(fx + q, fy + r + wv, r === 3 && q > 3 && q < 7 ? [255, 255, 255] : [235, 235, 245], 1); }
}
const BOLTS = [1.9, 3.4, 5.5, 7.1];
function stormCol(ux, y, t, fl) {
  const dx = ux - 52, dy = y - 34, r = Math.hypot(dx, dy) + 0.01, an = Math.atan2(dy, dx);
  const v = Math.sin(an * 2 + r * 0.17 - t * 1.2 + 1.6 * Math.sin(r * 0.06 + t * 0.4)) + 0.5 * Math.sin(an * 5 - r * 0.33 - t * 2.1);
  let c = v < -0.45 ? [8, 12, 34] : v < 0.15 ? [24, 38, 88] : v < 0.8 ? [58, 88, 176] : [190, 215, 255];
  c = mixc(c, [255, 120, 40], clamp((62 - ux) / 62) * clamp(y / 107) * 0.32);
  return mixc(c, [235, 240, 255], fl * 0.5);
}
function stormFx(t, sp, d) {
  const gnd = GY;
  for (let ux = 0; ux < 70; ux += 1) { const h = 3 + 8 * fbm(ux * 0.45 + t * 0.9, 3 + (ux % 3)), fa = clamp((78 - ux) / 56); for (let k = 0; k < h; k += 0.6) paddD(ux + Math.sin(t * 6 + ux) * 0.4, gnd - k, k < h * 0.28 ? [255, 240, 170] : k < h * 0.65 ? [255, 150, 45] : [200, 50, 20], (1 - k / h) * 0.9 * fa); }
  for (let i = 0; i < 16; i++) { const ph = (t * 0.5 + hash(i * 5)) % 1; sparkleD(8 + hash(i) * 56 + Math.sin(t * 3 + i) * 3, gnd - 4 - ph * 60, [255, 190 + hash(i + 2) * 50, 90], 1, 0.7 * (1 - ph) * clamp((70 - (8 + hash(i) * 56)) / 40)); }
  for (const bt of BOLTS) { const age = t - (sp.t0 + bt); if (age < 0 || age > 0.2) continue; const a = 1 - age / 0.2; let x = 44 + hash(bt * 9) * 30, y = 0; const tx = x + (hash(bt * 3) - 0.5) * 40; for (let i = 1; i <= 14; i++) { const nx = lerp(x, tx, i / 14) + (i < 14 ? (hash(i * 7 + bt * 13) - 0.5) * 9 : 0), ny = (i / 14) * gnd; lineD(x, y, nx, ny, [150, 190, 255], 0.5 * a); lineD(x + 0.6, y, nx + 0.6, ny, [255, 255, 255], 0.9 * a); x = nx; y = ny; } }
}
function boulderPos(d, t) { const b = d.bou; if (!b || t < b.tb || t > b.TI) return null; const tau = t - b.tb, u = smooth(clamp(tau / 1.9)); let x = lerp(70, 56, u), y = lerp(GY - 40, GY - 57, u); if (tau > 1.9) x -= (tau - 1.9) * 12; return [x, y + (tau < 1.9 ? Math.sin(tau * 7) * 0.6 : 0), tau]; }
function drawBoulder(p) {
  const [cx, cy, tau] = p, R = lerp(4, 9, clamp(tau / 0.9)), rot = tau * 1.4;
  glow(cx, cy, R + 5, [255, 70, 100], 0.32 + 0.12 * Math.sin(tau * 9));
  for (let py = Math.floor((cy - R - 2) * KD); py <= Math.ceil((cy + R + 2) * KD); py++) for (let px = Math.floor((cx - R - 2) * KD); px <= Math.ceil((cx + R + 2) * KD); px++) {
    const dx = px / KD - cx, dy = py / KD - cy, rr = Math.hypot(dx, dy), an = Math.atan2(dy, dx), edge = R * (0.8 + 0.3 * vn(Math.cos(an + rot) * 1.6 + 4, Math.sin(an + rot) * 1.6 + 4));
    if (rr > edge) continue;
    const n = fbm(dx * 0.5 + 9 + Math.cos(rot), dy * 0.5 + 9), l = clamp((-dx * 0.6 - dy * 0.8) / R * 0.5 + 0.55), crack = Math.abs(Math.sin((dx * Math.cos(rot) - dy * Math.sin(rot)) * 0.9 + n * 6)) < 0.07;
    const k = (0.45 + l * 0.9) * (0.75 + 0.5 * n) * (crack ? 0.45 : 1) * (rr > edge - 0.7 ? 0.6 : 1);
    putS(px, py, [clamp(104 * k, 0, 255), clamp(90 * k, 0, 255), clamp(84 * k, 0, 255)].map((v) => Math.min(255, v)), 1);
    if (rr > edge - 1.2 && dx < 0) paddS(px, py, [255, 80, 110], 0.35);
  }
}
function shatterFx(d, t, e) {
  const age = t - e.t; if (age < 0 || age > 2.4) return; const [px, py] = e.at;
  if (age < 0.55) { ring(px, py, age * 70, [255, 235, 200], 0.85 * (1 - age / 0.55), 2); ring(px, py, age * 38, [255, 170, 80], 0.7 * (1 - age / 0.55), 1); }
  if (age < 0.45) { glow(px, py, 12 + age * 26, [255, 200, 120], 0.7 * (1 - age / 0.45)); glow(px, py, 6, [255, 255, 255], 0.55 * (1 - age / 0.2 > 0 ? 1 - age / 0.2 : 0)); }
  for (let i = 0; i < 12; i++) {
    const an = hash(i * 3.3) * 6.283, sp = 16 + hash(i + 7) * 30, vx = Math.cos(an) * sp, vy = Math.sin(an) * sp * 0.8 - 14, r = 1.3 + hash(i + 21) * 2.4;
    let x = px + vx * age, y = py + vy * age + 0.5 * 70 * age * age; const lim = GY - 1;
    if (y > lim) { y = lim; if (age > 1.4) { /* settled */ } }
    const fade = age > 1.9 ? 1 - (age - 1.9) / 0.5 : 1; if (fade <= 0) continue;
    for (let qy = Math.floor((y - r) * KD); qy <= Math.ceil((y + r) * KD); qy++) for (let qx = Math.floor((x - r) * KD); qx <= Math.ceil((x + r) * KD); qx++) { const dd = Math.hypot(qx / KD - x, qy / KD - y); if (dd > r) continue; const l = clamp((-(qx / KD - x) - (qy / KD - y)) / r * 0.5 + 0.55), hot = age < 0.9 ? (1 - age / 0.9) * 0.6 : 0; putS(qx, qy, mixc([90 * (0.4 + l), 78 * (0.4 + l), 72 * (0.4 + l)], [255, 140, 50], hot), fade); }
    if (age < 1.2 && y < lim) sparkleD(x - vx * 0.03, y - vy * 0.03, [255, 170, 80], 1, 0.6 * (1 - age / 1.2));
  }
  for (let i = 0; i < 26; i++) { const an = hash(i * 1.7) * 6.283, sp = 8 + hash(i + 9) * 40, x = px + Math.cos(an) * sp * age, y = py + Math.sin(an) * sp * age * 0.9 + 18 * age * age; sparkleD(x, y, i % 3 ? [255, 190, 90] : [255, 255, 255], 1, 0.9 * clamp(1 - age / 1.6)); }
}
function domeFx(e, t) {
  const age = t - (e.t - 0.14); if (age < 0 || age > 1.3) return; const cx = 71, cy = GY - 24, R = 16 * smooth(clamp(age / 0.2)), fa = age < 1.0 ? 1 : 1 - (age - 1.0) / 0.3;
  for (let th = Math.PI; th <= 2 * Math.PI + 0.01; th += 0.025) { const x = cx + Math.cos(th) * R, y = cy + Math.sin(th) * R; paddD(x, y, [255, 225, 140], 0.9 * fa); paddD(x, y, [255, 255, 255], 0.5 * fa); paddD(cx + Math.cos(th) * (R - 0.6), cy + Math.sin(th) * (R - 0.6), [255, 170, 80], 0.5 * fa); }
  for (let i = 0; i <= 12; i++) { const th = Math.PI + (i * Math.PI) / 12; lineD(cx + Math.cos(th) * R * 0.4, cy + Math.sin(th) * R * 0.4, cx + Math.cos(th) * R, cy + Math.sin(th) * R, [255, 215, 120], 0.55 * fa); sparkleD(cx + Math.cos(th) * R, cy + Math.sin(th) * R, [255, 245, 200], 1, 0.8 * fa); }
  glow(cx, cy, R + 3, [255, 190, 90], 0.22 * fa);
  const ia = t - e.t; if (ia > 0 && ia < 0.6) { const ix = cx - R * 0.93, iy = cy - R * 0.35; ring(ix, iy, ia * 22, [255, 255, 255], 0.8 * (1 - ia / 0.6), 1); sparkleD(ix, iy, [255, 255, 255], 4, 1 - ia / 0.6); }
}
function godRays(t, u) { for (let i = 0; i < 7; i++) { const th = Math.PI / 2 + (i - 3) * 0.19; for (let r = 4; r < 150; r += 0.7) { const x = 52 + Math.cos(th) * r, y = -8 + Math.sin(th) * r; if (y > GY) break; const a = 0.12 * u * (1 - r / 160) * (0.6 + 0.4 * Math.sin(t * 2 + i)); for (let w = -1; w <= 1; w++) paddD(x + w * 0.8, y, [255, 225, 160], a * (w ? 0.5 : 1)); } } }
function duelScene(t) {
  const d = DUELS_B.find((d) => t >= d.spec.t0 && t <= d.spec.t1); if (!d) return;
  const sp = d.spec, o = smooth(clamp((t - sp.t0) / 0.7)) * smooth(clamp((sp.t1 - t) / 0.6)); if (o <= 0.02) return;
  tracks = d.tracks; segs = d.segs; events = d.events; flashes = d.flashes; charges = d.charges; LOOK.A = LOOKS[sp.a]; LOOK.B = LOOKS[sp.b];
  SIL = t < sp.t0 + 1.2; if (FRAME) FRAME.d = [DUEL_SPECS.indexOf(sp), +o.toFixed(2), SIL ? 1 : 0];
  const full = PANEL.h, cy = PANEL.cy, PWB = PANEL.w, PWP = PWB * K, DXB = W - PWB - PANEL.margin, DYB = PANEL.y, top = cy - o * full / 2, bot = cy + o * full / 2, gnd = GY, snap = Float32Array.from(buf);
  // the panel is drawn at the top-left of the board (arena coordinates) over a copy of what lies under its final corner, then moved there
  for (let sy = Math.floor(top * K); sy < Math.ceil(bot * K); sy++) { const dy = sy + Math.round((DYB - cy) * K); if (dy < 0 || dy >= BH) continue; for (let x = 0; x < PWP; x++) { const si = (sy * BW + x) * 3, di = (dy * BW + x + DXB * K) * 3; buf[si] = snap[di]; buf[si + 1] = snap[di + 1]; buf[si + 2] = snap[di + 2]; } }
  const FLASH = sp.storm ? Math.max(0, ...BOLTS.map((b) => { const a = t - (sp.t0 + b); return a >= 0 && a < 0.3 ? 1 - a / 0.3 : 0; })) : 0;
  for (let sy = Math.floor(top * K); sy < Math.ceil(bot * K); sy++) { const y = sy / K, ground = y > gnd + 2; if (sp.storm && !ground) { for (let x = 0; x < PWP; x++) putS(x, sy, stormCol(x / K, y, t, FLASH), 0.86); continue; } const c = ground ? mixc([86, 62, 44], [40, 28, 24], clamp((y - gnd) / 20)) : mixc([30, 22, 66], [190, 96, 90], clamp((y - 40) / (gnd - 40)) ** 1.5); for (let x = 0; x < PWP; x++) putS(x, sy, c, 0.64); }
  for (let x = 0; x < PWP; x++) { putS(x, Math.floor(top * K), [240, 200, 100], 1); putS(x, Math.floor(bot * K) - 1, [240, 200, 100], 1); } for (let sy = Math.floor(top * K); sy < Math.ceil(bot * K); sy++) { putS(0, sy, [240, 200, 100], 1); putS(PWP - 1, sy, [240, 200, 100], 1); }
  if (o > 0.9) textAt(sp.title, PWB / 2, top + 6, [255, 230, 170], clamp((o - 0.9) / 0.1), { font: "mini" });
  if (sp.flag) drawFlag(t, d);
  setRes({ k: KD });
  if (sp.storm) stormFx(t, sp, d);
  try { for (const who of ["A", "B"]) {
      const q = { ...poseAt(d.tracks[who], t) }, ph = who === "A" ? 0 : 1.9, kb = sp.beats.find((b) => b.ko), ko = kb && kb.who !== who && t > sp.t0 + 0.9 + kb.t;
      if (!ko) { q.x = (q.x ?? 0) + 2.2 * Math.sin(t * 2.4 + ph) + 1.2 * Math.sin(t * 5.1 + ph); q.crouch = (q.crouch ?? 0) + 0.9 * Math.max(0, Math.sin(t * 4.7 + ph)); }
      for (const c of d.charges) if (c.who === who) { const u = t - c.t1; if (u > 0 && u < 0.7) q.x = (q.x ?? 0) + 8 * Math.sin(Math.PI * clamp(u / 0.7)); }
      attire(who, q, t);
    } } finally { setRes({ k: K }); }
  if (!SIL && o > 0.9) { textAt(sp.a.toUpperCase(), XA + 7, top + 17, [255, 246, 220], 1, { font: "mini" }); textAt(sp.b.toUpperCase(), XB - 2, top + 17, [255, 246, 220], 1, { font: "mini" }); }
  if (!SIL) {
    for (const c of d.charges) {
      if (t < c.t0 || t > c.t1 + 0.1) continue;
      const u = clamp((t - c.t0) / (c.t1 - c.t0)), [cx, cy2] = rel(c.who);
      for (let i = 0; i < 14; i++) { const ph = (u * 1.6 + hash(i + 7)) % 1, ang = hash(i + 50) * 6.283 + t * 4, rad = 20 * (1 - ph) + 2; sparkleD(cx + Math.cos(ang) * rad, cy2 - 4 + Math.sin(ang) * rad * 0.8, c.col, ph > 0.5 ? 2 : 1, 0.5 + 0.5 * ph); }
      overlayAdd(frameOf(E.sun, t), E.sun.w, E.sun.h, Math.round(cx * KD - E.sun.ox * ZOOM), Math.round(cy2 * KD - E.sun.oy * ZOOM), 0.45 * u, null, ZOOM);
    }
    for (const s of d.segs) drawArrow(s, t);
    { const bp = boulderPos(d, t); if (bp) drawBoulder(bp); }
    for (const e of d.events) { if (e.type === "dome") domeFx(e, t); if (e.type === "shatter") shatterFx(d, t, e); }
    for (const c of d.charges) if (d.spec.storm && c.who === "A" && t > c.t0 && t < c.t1 + 0.15) { // close-up feel: bars and rushing lines on the bow
      const u = clamp((t - c.t0) / (c.t1 - c.t0)), [bx0, by0] = rel("A"), ba = 0.6 * smooth(clamp(u * 3)) * clamp((c.t1 + 0.15 - t) / 0.15);
      for (let sy = Math.floor(top * K); sy < Math.floor((top + 9) * K); sy++) for (let x = 0; x < PWP; x++) putS(x, sy, [4, 4, 12], ba);
      for (let sy = Math.floor((bot - 9) * K); sy < Math.ceil(bot * K); sy++) for (let x = 0; x < PWP; x++) putS(x, sy, [4, 4, 12], ba);
      for (let i = 0; i < 26; i++) { const an = hash(i * 2.9) * 6.283, r0 = 40 - 22 * u + hash(i) * 14, r1 = r0 + 10 + hash(i + 5) * 12; lineD(bx0 + Math.cos(an) * r0, by0 + Math.sin(an) * r0 * 0.8, bx0 + Math.cos(an) * r1, by0 + Math.sin(an) * r1 * 0.8, [255, 235, 190], 0.5 * u); }
      glow(bx0, by0, 6 + 8 * u, [255, 215, 120], 0.5 * u);
    }
    if (d.spec.storm) { const gu = clamp((t - (d.spec.t0 + 8.1)) / 0.8); if (gu > 0) godRays(t, gu); }
    for (const e of d.events) {
      const mirror = e.who === "B";
      if (e.type === "spark") blitM(E.spark, e.t, t, e.at[0], e.at[1] + 8, mirror);
      if (e.type === "crit") { blitM(E.crit, e.t, t, e.at[0] - (mirror ? -5 : 5), e.at[1] + 20, mirror, 0.55); blitM(E.plasma, e.t, t, e.at[0], e.at[1] + 3, false, 0.4); }
      if (e.type === "parry") blitM(E.parry, e.t, t, e.at[0], e.at[1] + 17, mirror, 0.7);
    }
  }
  // cut the panel out, restore the board, and set the panel into its corner (with a thin pointer from the fighters)
  const rows0 = Math.floor(top * K), rows1 = Math.ceil(bot * K), patch = new Float32Array((rows1 - rows0) * PWP * 3);
  for (let sy = rows0; sy < rows1; sy++) for (let x = 0; x < PWP; x++) { const si = (sy * BW + x) * 3, pi = ((sy - rows0) * PWP + x) * 3; patch[pi] = buf[si]; patch[pi + 1] = buf[si + 1]; patch[pi + 2] = buf[si + 2]; }
  buf.set(snap);
  { const A = primePos(P[sp.a], t), B = primePos(P[sp.b], t); line((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, DXB + PWB / 2, DYB - o * full / 2, [255, 235, 190], 0.35 * o, 1); }
  for (let sy = rows0; sy < rows1; sy++) { const dy = sy + Math.round((DYB - cy) * K); if (dy < 0 || dy >= BH) continue; for (let x = 0; x < PWP; x++) { const pi = ((sy - rows0) * PWP + x) * 3, di = (dy * BW + x + DXB * K) * 3; buf[di] = patch[pi]; buf[di + 1] = patch[pi + 1]; buf[di + 2] = patch[pi + 2]; } }
}

// the big blows: their times, and the platoon each one decimates
const BIGS = [];
for (const d of DUELS_B) for (const seg of d.segs) {
  if (!seg.main || !seg.big) continue;
  const kb = d.spec.beats.find((b) => b.ko), ko = !!(kb && kb.who === seg.who), victim = seg.who === "A" ? d.spec.b : d.spec.a, T = seg.tEnd;
  if (ko) { DEAD[victim] = T; d.fatal = { T, victim, seg }; }
  const q = primePos(P[victim], T); killNear(P[victim].army, q[0], q[1], ko ? 24 : 18, T, ko ? 80 : 40).forEach((u) => { u.boom = true; });
  BIGS.push({ T, victim, ko, pos: q, army: P[victim].army });
}
for (const f of S.events.falls ?? []) {   // heroes who fall without a duel panel: the same big blow, zoom and shake
  DEAD[f.hero] = f.t; const q = primePos(P[f.hero], f.t);
  killNear(P[f.hero].army, q[0], q[1], 24, f.t, 80).forEach((u) => { u.boom = true; });
  BIGS.push({ T: f.t, victim: f.hero, ko: true, pos: q, army: P[f.hero].army });
}
// ---- the story beats drawn over the board
function story(t) {
  // Arjuna's bow slips from his hand, and he lifts it again
  if (S.events.bow) { const b = S.events.bow, [x, y] = primePos(P[b.hero], t);
    if (t > b.t0 && t < b.t1) { const f = smooth(clamp((t - b.t0) / 0.9)), r = smooth(clamp((t - b.lift) / 0.9)), pr = f * (1 - r), by = y - 9 + pr * 15, rot = pr * 2.4;
      for (let i = 0; i <= 14; i++) { const an = -1.15 + (i / 14) * 2.3 + rot; block(x + Math.cos(an) * 5 + 4 * pr, by + Math.sin(an) * 5, 0.9, i === 7 ? [255, 255, 255] : [255, 214, 110]); }
      if (r > 0 && r < 1) { glow(x, y - 2, 10 + r * 10, [255, 240, 170], 0.55 * (1 - r)); ring(x, y - 2, r * 18, [255, 240, 170], 0.7 * (1 - r), 1); }
      if (t < b.lift) glow(x, y, 7, [120, 160, 255], 0.2 * f); } }
  for (const k of clashes(t)) for (let i = 0; i < 4; i++) { const f = Math.floor(t * 10) + i * 7, x = k.cx + (hash(f * 1.3) - 0.5) * 54, y = k.cy + (hash(f * 2.9 + 4) - 0.5) * 34; sparkle(x, y, i % 2 ? [255, 255, 255] : [255, 210, 120], 1, 0.5 * k.w); }
  // Yudhishthira's blessing: a small halo follows him
  if (S.events.halo) { const hh = S.events.halo, y0 = primePos(P[hh.hero], t); if (t > hh.t0 && t < hh.t1) glow(y0[0], y0[1], 12, [255, 255, 200], 0.18); }
  // conches, and Bhima's roar
  if (S.events.conch) for (const [cx, cy, ai] of S.events.conch.at) for (let r = 0; r < S.events.conch.rings; r++) { const c = ARMY[ai].hi, age = t - (S.events.conch.t + r * S.events.conch.gap); if (age > 0 && age < 1.6) ring(cx, cy, age * 80, c, 0.6 * (1 - age / 1.6), 2); }
  if (S.events.roar) { const b = primePos(P[S.events.roar.hero], S.events.roar.t), age = t - S.events.roar.t; if (age > 0 && age < 1.4) ring(b[0], b[1], age * 40, [255, 190, 90], 0.7 * (1 - age / 1.4), 2); }
  // a meeting mark just before each silhouette opens
  for (const sp of DUEL_SPECS) { const age = t - (sp.t0 - 1.1); if (age > 0 && age < 1.1) { const a = primePos(P[sp.a], t), b = primePos(P[sp.b], t), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; ring(mx, my, 3 + age * 18, [255, 255, 255], 0.8 * (1 - age / 1.1), 2); glow(mx, my, 10, [255, 240, 200], 0.4 * (1 - age / 1.1)); } }
  // Shweta falls: a burst on the board as the slit closes
  
  // --- extra effects: arrow impacts, death flashes, embers, dust at the melee, slit streak
  if (!GEN) for (const ar of arrows) { if (ar.skip) continue; const age = t - ar.t1; if (age < 0 || age > 0.28) continue; const k = 1 - age / 0.28; sparkle(ar.x1, ar.y1, ar.src ? [255, 200, 120] : [255, 150, 130], 1 + (k > 0.5 ? 1 : 0), 0.8 * k); }
  { const tab = dispTab(t); for (const u of units) { const age = t - u.td; if (age < 0 || age > 0.6) continue; const q = posU(u, t, tab), a = ARMY[u.army];
    if (GEN) { if (age > 0.25) continue; const k = 1 - age / 0.25; block(q[0] - age * 0.5, q[1] - age * 3, 1.2 * k + 0.4, [255, 255, 255], k); continue; }
    if (u.pop && !u.boom) { if (age > 0.3) continue; const k = 1 - age / 0.3; glow(q[0], q[1], 1.5 + age * 7, [255, 245, 220], 0.6 * k); for (let i = 0; i < 4; i++) { const an = hash(u.sx + i * 3) * 6.283, d = age * 8; block(q[0] + Math.cos(an) * d, q[1] + Math.sin(an) * d, 0.8, i % 2 ? [255, 255, 255] : a.hi, k); } continue; }
    if (!u.boom) { if (age > 0.35) continue; const k = 1 - age / 0.35; glow(q[0], q[1], 2 + age * 8, u.army ? [255, 110, 90] : [255, 220, 120], 0.55 * k); continue; }
    const k = 1 - age / 0.6; glow(q[0], q[1], 3 + age * 16, [255, 255, 255], 0.7 * k * k); ring(q[0], q[1], age * 14, a.hi, 0.8 * k, 1);
    for (let i = 0; i < 9; i++) { const an = (i / 9) * 6.283 + hash(u.sx + i) * 0.6, d = age * (11 + hash(i + u.sy) * 8); block(q[0] + Math.cos(an) * d, q[1] + Math.sin(an) * d, 1, i % 2 ? [255, 255, 255] : a.hi, k); } } }
  if (t > S.meta.embersFrom) for (let i = 0; i < 70; i++) { const sp = 3 + hash(i + 1) * 5, ph = (t * sp * 0.1 + hash(i + 9) * 40) % 40, x = (hash(i + 3) * 190 + Math.sin(t * 0.7 + i) * 6) % W, y = 330 - ph * 8.5, fl = 0.5 + 0.5 * Math.sin(t * 9 + i * 2.3); padd(x, y, [255, 150 + hash(i) * 70, 60], 0.28 * fl * smooth(clamp((t - S.meta.embersFrom) / 4)) * (y > 0 && y < 320 ? 1 : 0)); }
  for (const [m0, m1, pa, pb] of S.fights.filter((f) => f.type === "melee" && f.dust).map((f) => [f.t0, f.t1, f.a, f.b])) if (t > m0 && t < m1) { const A = primePos(P[pa], t), B = primePos(P[pb], t), mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, fade = Math.min(clamp((t - m0) / 1.5), clamp((m1 - t) / 1.5)); for (let i = 0; i < 9; i++) { const an = hash(i + t * 2) * 6.28 + t, r = 3 + 8 * hash(i * 3), pu = 0.5 + 0.5 * Math.sin(t * 7 + i); glow(mx + Math.cos(an) * r, my + Math.sin(an) * r * 0.7, 4, [190, 150, 100], 0.16 * fade * pu); } }
  for (const sp of DUEL_SPECS) { const age = t - sp.t0; if (age > 0 && age < 0.6) { const k = 1 - age / 0.6, yy = Math.floor(176 * K); for (let x = 0; x < BW; x++) for (let j = -1; j <= 1; j++) paddS(x, yy + j, [255, 235, 190], 0.7 * k * (j ? 0.4 : 1)); } }
  // major attacks: a hard-edged arrow or mace-blow flies from one hero to another, lands with a burst, and is named
  for (const k of S.events.slashes ?? []) {   // a sword-slash sprite laid across the line at (x, y), turned by ang, stretched by sx
    const age = t - k.t, e = E.slash; if (age < 0 || age >= e.dur) continue;
    overlayRot(e.frames[Math.min(e.n - 1, Math.floor(age * e.fps))], e.w, e.h, e.ox, e.oy, Math.round(k.x * K), Math.round(k.y * K), k.ang ?? 0, k.sx ?? 2.5, k.a ?? 1);
  }
  for (const k of S.events.strikes ?? []) {
    const age = t - k.t, fly = k.fly ?? 0.35; if (age < -0.01 || age > k.dur) continue;
    const A = primePos(P[k.from], k.t), B = primePos(P[k.to], Math.min(t, k.t + fly)), col = k.col ?? ARMY[P[k.from].army].hi, dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, vx = dx / L, vy = dy / L;
    if (GEN) spriteAt(SPs[bucket(L)], age, A, B, 1, 0.85 / fly);
    else if (age <= fly + 0.2) { const u = clamp(age / fly), hx = A[0] + dx * u, hy = A[1] + dy * u, tl = clamp((age - fly) / 0.2), tx = A[0] + dx * tl * u, ty = A[1] + dy * tl * u;
      { beam(tx, ty, hx, hy, col, 2); beam(tx - vy * 3.5 + vx * 4, ty + vx * 3.5 + vy * 4, hx - vy * 3.5, hy + vx * 3.5, col, 0); beam(tx + vy * 3.5 + vx * 4, ty - vx * 3.5 + vy * 4, hx + vy * 3.5, hy - vx * 3.5, col, 0); } }
    if (GEN) { const ang = Math.atan2(vy, vx), IMP = {
        slam: [{ e: "slam" }, { e: "blunt" }],
        parry: [{ e: "slash", rot: 1, back: 12, a: 0.95 }, { e: "slash", rot: 1, back: 12, d: 0.14, da: 0.9, a: 0.95 }, { e: "spark", d: 0.05 }],
        spear: [{ e: "thrust", rot: 1, back: 30 }, { e: "crit", d: 0.12, a: 0.8 }, { e: "shatter", d: 0.3 }, { e: "soul", d: 0.8 }],
        smite: [{ e: "bolt" }, { e: "crit", d: 0.25, a: 0.7 }, { e: "soul", d: 0.9 }],
        smash: [{ e: "hammer" }, { e: "land", d: 0.1, a: 0.85 }, { e: "dirt", d: 0.15, a: 0.7 }],     // heavy mace blow: starburst dome, shockwave, dust
        cleave: [{ e: "cleave" }, { e: "spark", d: 0.08 }, { e: "dirt", d: 0.2, a: 0.5 }],               // a bow or weapon cut apart
        thunder: [{ e: "clap" }, { e: "crit", d: 0.15, a: 0.7 }],                                          // a thunderous volley
        ricochet: [{ e: "ricochet" }, { e: "spark" }], crit: [{ e: "crit" }] }[k.impact ?? "crit"];
      for (const m of IMP) { const t0 = k.t + fly + (m.d ?? 0), e = E[m.e], dt = t - t0; if (dt < 0 || dt >= e.dur) continue;
        if (m.rot) overlayRot(e.frames[Math.min(e.n - 1, Math.floor(dt * e.fps))], e.w, e.h, e.ox, e.oy, Math.round((B[0] - vx * m.back) * K), Math.round((B[1] - vy * m.back) * K), ang + (m.da ?? 0), 1, m.a ?? 1);
        else blit(e, t0, t, B[0], B[1], m.a ?? 1); }
      if (k.push) { const ia = t - (k.t + fly); if (ia > 0 && ia < 0.9) for (let i = 0; i < 14; i++) { const d = ia * (10 + hash(i + k.t) * 26), o = (hash(i * 3 + 1) - 0.5) * 7; block(B[0] + vx * d - vy * o, B[1] + vy * d + vx * o, 0.8 + hash(i) * 0.8, mixc([210, 180, 130], [255, 255, 255], hash(i + 5) * 0.5), 1 - ia / 0.9); } } }
    else { const ia = age - fly; if (ia > 0 && ia < 0.8) { const q = 1 - ia / 0.8; for (let r = 0; r < 3; r++) { const ar = ia - r * 0.07; if (ar > 0) ring(B[0], B[1], ar * 34, r % 2 ? col : [255, 255, 255], 0.95 * (1 - ar / 0.8), 2); }
      for (let i = 0; i < 16; i++) { const an = (i / 16) * 6.283 + hash(i + k.t) * 0.4, dd = ia * (14 + hash(i + 9) * 22); block(B[0] + Math.cos(an) * dd, B[1] + Math.sin(an) * dd, 1.2, i % 2 ? [255, 255, 255] : col, q); } } }
    const ta = win(t, k.t, k.t + k.dur, 0.25); if (ta > 0.02) { if (t >= DOCK) dockPlate(k.text, B[0], B[1], col, ta); else plate(k.text, clamp(B[0], 24, 156), clamp(B[1] - 15, 12, 308), col, ta); }
  }
  for (const k of S.events.callouts ?? []) {   // a named moment: a plate over a hero, or between two
    if (k.link && t >= k.t && t <= k.t + k.dur) { const [qa, qb] = k.link.map((id) => primePos(P[id], t)), age = t - k.t, w = win(t, k.t, k.t + k.dur, 0.25), mx = (qa[0] + qb[0]) / 2, my = (qa[1] + qb[1]) / 2, cc = k.col ?? [255, 230, 170];
      for (const q of [qa, qb]) { ring(q[0], q[1], 7 + 1.5 * Math.sin(t * 8), cc, 0.9 * w, 1); ring(q[0], q[1], 10, cc, 0.45 * w, 1); }
      const n = Math.floor(Math.hypot(qb[0] - qa[0], qb[1] - qa[1]) / 2.2); for (let i = 0; i <= n; i++) if ((i + Math.floor(t * 12)) % 2 === 0) block(lerp(qa[0], qb[0], i / n), lerp(qa[1], qb[1], i / n), 0.8, cc, 0.9 * w);
      ring(mx, my, 4 + age * 3 + 1.2 * Math.sin(t * 10), [255, 255, 255], 0.95 * w, 1); sparkle(mx, my, [255, 255, 255], 3, w);
      if (t >= DOCK) dockPlate(k.text, mx, my, cc, w); else plate(k.text, clamp(mx, 40, 140), clamp(my - 12, 12, 308), cc, w); continue; }
    if (t < k.t || t > k.t + k.dur) continue; const ps = (k.mid ?? [k.hero]).map((id) => primePos(P[id], t)), x = ps.reduce((a, q) => a + q[0], 0) / ps.length, y = ps.reduce((a, q) => a + q[1], 0) / ps.length;
    const hw = k.text.length * 1.8 + 4, age = t - k.t, cc = k.col ?? [255, 230, 170];
    if (k.pulse) { if (age < 0.9) { ring(x, y, 3 + age * 16, cc, 0.95 * (1 - age / 0.9), 2); sparkle(x, y, [255, 255, 255], 4, 1 - age / 0.9); } ring(x, y, 6.5, cc, 0.85 * win(t, k.t, k.t + k.dur, 0.2), 1); }
    if (t >= DOCK) dockPlate(k.text, x, y, cc, win(t, k.t, k.t + k.dur, 0.25)); else plate(k.text, clamp(x, hw + 2, 178 - hw), clamp(y - (k.dy ?? 16), 12, 308), cc, win(t, k.t, k.t + k.dur, 0.25));
  }
  // night: both camps. Kaurava fires leap and spark; the Pandava fire is small and still
  if (S.events.night) { const n = S.events.night, u = smooth(clamp((t - n.t0) / 1.5)) * smooth(clamp((n.t1 - t) / 1.0));
    if (u > 0.01) { for (let i = 0; i < buf.length; i += 3) { buf[i] *= 1 - 0.5 * u; buf[i + 1] *= 1 - 0.46 * u; buf[i + 2] *= 1 - 0.28 * u; }
      for (const [x, y, army] of n.fires) { const fl = army ? 0.7 + 0.3 * Math.sin(t * 19 + x) : 0.85 + 0.1 * Math.sin(t * 6 + x), big = army ? 1.5 : 0.8, h = hash(Math.floor(t * (army ? 14 : 8)) + x);
        glow(x, y, (army ? 24 : 15) * big / 1.5, [255, 150, 50], 0.5 * fl * u); block(x - 1.5 * big, y - 2 * big - h * 2, 3 * big, [255, 190, 70], u); block(x - 0.8 * big, y - 3.4 * big - h * 3, 1.6 * big, [255, 240, 150], u);
        if (army) for (let k = 0; k < 6; k++) { const ph = (t * 1.6 + hash(x + k) * 3) % 1; sparkle(x + (hash(k + x * 3) - 0.5) * 12, y - 4 - ph * 22, [255, 210, 120], 1, 0.8 * (1 - ph) * u); } } } }
}
function spot(t) {   // draw the eye to every prime or super prime pixel that is active: fighting, striking or marching out
  for (const p of PRIMES) {
    const al = primeAlpha(p, t); if (al < 0.05) continue; const [x, y] = primePos(p, t), bp = baseP(p, t); let w = 0;
    for (const k of S.events.strikes ?? []) if ((k.from === p.id || k.to === p.id) && t > k.t - 0.4 && t < k.t + k.dur) w = 1;
    for (const c of clashes(t)) if ((c.c.ha === p.id || c.c.hb === p.id) && c.w > 0.3) w = Math.max(w, c.w);
    w = Math.max(w, smooth(clamp((Math.hypot(x - bp[0], y - bp[1]) - 8) / 6)));
    if (w < 0.05) continue;
    const sup = SUPER.has(p.id), R = (sup ? 9.5 : 6.5) * (1 + 0.1 * Math.sin(t * 9)), col = mixc(ARMY[p.switchT !== undefined && t > p.switchT ? 1 - p.army : p.army].hi, [255, 255, 255], 0.55), A = w * al;
    glow(x, y, R + 4, col, 0.22 * A); ring(x, y, R, col, 0.95 * A, 1); ring(x, y, R + 1.4, col, 0.4 * A, 1);
    for (let i = 0; i < 4; i++) { const an = t * 2.4 + i * Math.PI / 2; block(x + Math.cos(an) * (R + 3.2) - 0.5, y + Math.sin(an) * (R + 3.2) - 0.5, 1, [255, 255, 255], 0.9 * A); }
  }
}
const DOCK = S.events.dockFrom ?? 1e9;
function dockPlate(str, hx, hy, c, a) {   // battle callouts live on the top or bottom edge, never over the fight; a thin line runs from the plate to the action
  const top = hy < 150, d = FRAME.dk ?? (FRAME.dk = { top: 0, bot: 0 }), n = top ? d.top++ : d.bot++, py = top ? 17 + n * 9 : 258 - n * 9, hw = str.length * 1.8 + 4, px = clamp(hx, hw + 2, 178 - hw);
  if (a > 0.02) { const dy = top ? 4 : -4; for (let i = 0; i <= 30; i++) { const u = i / 30; if (i % 2 === 0) block(lerp(px, hx, u), lerp(py + dy, hy, u), 0.8, c, 0.55 * a * (0.4 + 0.6 * u)); } ring(hx, hy, 2.2, c, 0.7 * a, 1); }
  plate(str, px, py, c, a);
}
const CAPS = S.captions;
const soldiersAlive = (army, t) => Math.round((S.meta.soldiers[army] - (START[army] - aliveCount(army, t)) * (S.meta.fell[army] / Math.max(1, START[army] - aliveCount(army, 999)))) / 10) * 10;
const soldiersFell = (army) => Math.round(S.meta.fell[army] / 100) * 100;
const shapeBounds = (sh) => sh.bounds ? { y0: sh.bounds[0], y1: sh.bounds[1] } : sh.type === "polygon" ? { y0: Math.min(...sh.points.map((p) => p[1])), y1: Math.max(...sh.points.map((p) => p[1])) } : { y0: sh.center[1] - sh.radius, y1: sh.center[1] + sh.radius };
function hud(t) {
  const lines = (arr, y, c, a, o = {}) => arr.forEach((L, i) => textAt(L, W / 2, y + i * (o.gap ?? 13), c, a, o));
  const hd = S.hud, tl = S.toll;
  if (t < hd.titleUntil) { const a = win(t, 0.4, hd.titleUntil, 0.8); textAt(hd.title[0], W / 2, 150, [255, 220, 150], a, { font: "big" }); textAt(hd.title[1], W / 2, 166, [255, 255, 255], a, { font: "big" }); }
  if (t > 3.8 && t < 9.2) { const a = 0.55 * win(t, 3.8, 9.2, 0.6);   // the formations' outlines, drawn from their shapes
    for (const f of S.formations) { const sh = f.shape, c = ARMY[f.army].hi;
      if (sh.type === "polygon") sh.points.forEach((p, i) => { const q = sh.points[(i + 1) % sh.points.length]; line(p[0], p[1], q[0], q[1], c, a, 1); line(q[0], q[1], p[0], p[1], c, a, 1); });
      else if (sh.type === "disc") for (const r of [sh.radius + 1, ...(sh.rings ?? []).map((g) => g.r)]) ring(sh.center[0], sh.center[1], r, c, a * 0.6, 1); } }
  if (t > hd.legendWindow[0] && t < hd.legendWindow[1]) { const a = win(t, hd.legendWindow[0], hd.legendWindow[1], 0.5); lines(hd.legend, 160, [255, 240, 200], a, { gap: 9 }); }
  for (const f of S.formations) { if (f.noLabel) continue; const [l0, l1] = f.labelWin ?? [4.5, 9]; if (t > l0 - 0.5 && t < l1) { const b = shapeBounds(f.shape); textAt(`${ARMY[f.army].name} - ${f.name}`, W / 2, f.army ? b.y1 + 13 : b.y0 - 18.5, ARMY[f.army].hi, win(t, l0, l1, 0.5)); } }
  const CD = S.meta.capDy ?? 0;
  for (const [t0, t1, arr] of CAPS) if (t > t0 && t < t1) { const a = win(t, t0, t1, 0.5), y0 = Math.round((14 + CD) * K), y1 = Math.round((14 + CD + arr.length * 14 + 2) * K); if (NOTEXT && FRAME) FRAME.tx.push(["r", 14, 14 + CD, W - 14, 14 + CD + arr.length * 14 + 2, [240, 200, 100], +a.toFixed(2), "cap"]); if (!NOTEXT) for (let yy = y0; yy < y1; yy++) for (let xx = 14 * K; xx < (W - 14) * K; xx++) putS(xx, yy, yy === y0 || yy === y1 - 1 ? [240, 200, 100] : [8, 6, 16], (yy === y0 || yy === y1 - 1 ? 0.8 : 0.66) * a); lines(arr, 22 + CD, [255, 240, 200], a, { font: "big", gap: 14 }); }
  if (t > 5 && t < tl.t0) for (const army of [0, 1]) { const a = ARMY[army]; countPlate(`${a.name} ${soldiersAlive(army, t).toLocaleString("en-US")}`, W / 2, army ? (S.meta.countsY ?? [312, 6])[1] : (S.meta.countsY ?? [312, 6])[0], a.hi, clamp((t - 5) / 1)); }
  if (t > tl.t0) {
    const a = win(t, tl.t0, DUR - 0.4, 0.8);
    if (NOTEXT && FRAME) FRAME.tx.push(["r", 10, 92, 170, 238, [8, 6, 16], +((tl.bgA ?? 0.84) * a).toFixed(2), "toll"]);
    if (!NOTEXT) for (let y = 92 * K; y < 238 * K; y++) for (let x = 10 * K; x < 170 * K; x++) putS(x, y, [8, 6, 16], (tl.bgA ?? 0.84) * a);
    textAt(tl.heading, W / 2, 104, [255, 220, 150], a, { font: "big" });
    [0, 1].forEach((army, i) => { textAt(ARMY[army].name, W / 2, 128 + i * 46, ARMY[army].hi, a, { font: "big" }); textAt(`~ ${soldiersFell(army).toLocaleString("en-US")} SOLDIERS FELL`, W / 2, 142 + i * 46, ARMY[army].hi, a, { font: "big" }); textAt(tl.notes[army], W / 2, 156 + i * 46, [255, 255, 255], a * 0.9, { font: "mini" }); });
    textAt(tl.tomorrow, W / 2, 224, [255, 220, 150], clamp((t - (tl.t0 + 3.5)) / 1) * a, { font: "mini" });
  }
}

const VIG = new Float32Array(BW * BH); for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) { const dx = (x / BW - 0.5) * 2, dy = (y / BH - 0.5) * 2; VIG[y * BW + x] = 1 - 0.32 * Math.min(1, (dx * dx * 0.6 + dy * dy * 0.5)); }
let FRAME = null; const FM = [];
function drawFrame(n) {
  const t = n / FPS; FRAME = { l: [], tx: [], c: [aliveCount(0, t), aliveCount(1, t)], d: null }; FM[n] = FRAME;
  background(t);
  drawUnits(t);
  for (const p of PRIMES) drawPrime(p, t);
  spot(t);
  drawArrows(t);
  rally(t);
  heroArrows(t);
  story(t);
  { let zz = 1, zc = null; for (const b of BIGS) { const amp = b.ko ? 0.4 : 0.22, bump = smooth(clamp((t - (b.T - 0.55)) / 0.45)) * (1 - smooth(clamp((t - (b.T + 0.7)) / 0.5))); if (1 + amp * bump > zz) { zz = 1 + amp * bump; zc = b.pos; } } if (zz > 1.002) zoomBuf(zz, zc[0], zc[1]); if (FRAME) { FRAME.z = +zz.toFixed(3); FRAME.zi = FRAME.tx.length; } }
  duelScene(t);
  hud(t);
  const hit = [...DUELS_B.flatMap((d) => d.events.filter((e) => e.type === "crit").map((e) => e.t)), ...BIGS.map((b) => b.T), ...(S.events.strikes ?? []).map((k) => k.t + (k.fly ?? 0.35))], sh = hit.reduce((m, h) => (t > h && t < h + 0.6 ? Math.max(m, 3 * (1 - (t - h) / 0.6)) : m), 0), f = Math.floor(t * 60);
  const sx = Math.round(Math.sin(f * 2.4) * sh * K), sy = Math.round(Math.cos(f * 3.7) * sh * 0.7 * K);
  const dm = S.meta.dim, fade = Math.min(clamp(t / S.meta.fadeIn), clamp((DUR - t) / S.meta.fadeOut)), dim = 1 - 0.3 * smooth(clamp((t - dm[0]) / dm[1])) * (1 - smooth(clamp((t - dm[2]) / dm[3])));
  for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
    const xs = clamp(x - sx, 0, BW - 1), ys = clamp(y - sy, 0, BH - 1), i = (ys * BW + xs) * 3, o = (y * BW + x) * 3, vg = VIG[y * BW + x];
    out[o] = clamp(buf[i] * fade * dim * vg, 0, 255); out[o + 1] = clamp(buf[i + 1] * fade * dim * vg, 0, 255); out[o + 2] = clamp(buf[i + 2] * fade * dim * vg * (1 + 0.1 * (1 - dim)), 0, 255);
  }
  return out;
}
if (process.env.CUES) {
  const cues = { strikes: (S.events.strikes ?? []).map((k) => [+(k.t + (k.fly ?? 0.35)).toFixed(2), k.impact ?? "crit"]), falls: (S.events.falls ?? []).map((f) => +f.t.toFixed(2)), rally: RALLY.map((r) => [+r.t0.toFixed(2), +(r.t0 + r.fl).toFixed(2), r.kind, r.side]), arrows: arrows.filter((a) => !a.skip && !a.skipDraw).map((a) => [+a.t0.toFixed(2), +a.t1.toFixed(2), +(a.x1 / W).toFixed(2), a.src, a.fatal ? 1 : 0]), booms: units.filter((u) => u.boom && u.td < 1e8).map((u) => +u.td.toFixed(2)), T: Object.values(DEAD), deaths: units.filter((u) => u.td < 1e8).map((u) => +u.td.toFixed(2)),
    duels: DUELS_B.map((d) => ({ t0: d.spec.t0, t1: d.spec.t1, segs: d.segs.map((s) => [+s.t0.toFixed(2), +s.tEnd.toFixed(2), s.kind, !!s.col, s.who, s.style ?? null]), events: d.events.map((e) => [+e.t.toFixed(2), e.type, !!e.big]) })) };
  writeFileSync(process.env.CUES, JSON.stringify(cues)); console.error("cues", cues.arrows.length, cues.deaths.length); process.exit(0);
}
mkdirSync(dirname(OUT), { recursive: true });
if (stills) { for (const s of stills) { drawFrame(Math.round(s * FPS)); writeFileSync(`${OUT}_${s}.ppm`, Buffer.concat([Buffer.from(`P6 ${BW} ${BH} 255\n`), out])); } process.exit(0); }
const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${BW}x${BH}`, "-r", `${FPS}`, "-i", "-",
  "-vf", ((OW, OH) => OW === BW && OH === BH ? "null" : process.env.AK_SMOOTH === "0" ? `scale=${OW}:${OH}:flags=neighbor` : `scale=${OW}:${OH}:flags=bicubic,unsharp=3:3:0.4:3:3:0`)(...(process.env.OUT_SIZE ? process.env.OUT_SIZE.split("x").map(Number) : S.meta.out ?? [1080, 1920])), "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", OUT], { stdio: ["pipe", "inherit", "inherit"] });
for (let i = 0; i < N; i++) { if (!ff.stdin.write(Buffer.from(drawFrame(i)))) await new Promise((r) => ff.stdin.once("drain", r)); }
ff.stdin.end();
if (process.env.META) writeFileSync(join(dirname(process.env.META), "scenario.json"), JSON.stringify(S));   // the overlay reads this copy, so it never goes stale
if (process.env.META) writeFileSync(process.env.META, JSON.stringify({ start: START, soldiers: S.meta.soldiers, fell: S.meta.fell, scenario: S.meta.title, fm: FM.map((f) => [f.l, f.c, f.d, f.z ?? 1, f.tx, f.zi ?? 0]) }));
await new Promise((r) => ff.on("close", r));
console.error("done", OUT);
