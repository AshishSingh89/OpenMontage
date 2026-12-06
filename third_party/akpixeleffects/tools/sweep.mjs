// Sweep every effect. node tools/sweep.mjs --k 1 (parity vs pixelfx) | --k 2 (renders + coverage vs k=1). Writes tools/sweep-k<k>.json
import { writeFileSync } from "node:fs";
import { setRes } from "../src/core/res.js";
import * as AK from "./lib/fxlib.mjs";
import * as OR from "../../pixelfx/tools/lib/fxlib.mjs";
const a = process.argv.slice(2), k = +(a[a.indexOf("--k") + 1] ?? 1); setRes({ k });
const idx = (n) => [0, Math.floor(n * 0.25), Math.floor(n * 0.5), Math.floor(n * 0.75), n - 1].filter((v, i, s) => v >= 0 && v < n && s.indexOf(v) === i);
const res = {};
for (const id of AK.allIds()) {
  const t0 = Date.now(); const r = { ok: true };
  try {
    const A = AK.renderFrames(await AK.loadEffect(id), { bg: "none", actor: false }); r.size = [A.w, A.h]; r.n = A.n;
    const lit = (f) => { let c = 0, sx = 0, sy = 0; for (let y = 0; y < A.h; y++) for (let x = 0; x < A.w; x++) if (f[(y * A.w + x) * 4 + 3] > 8) { c++; sx += x; sy += y; } return [c, c ? sx / c : 0, c ? sy / c : 0]; };
    r.lit = idx(A.n).map((i) => lit(A.frames[i].clear));
    if (k === 1) { const O = OR.renderFrames(await OR.loadEffect(id), { bg: "none", actor: false }); let d = 0; for (const i of idx(A.n)) { const x = A.frames[i].raw, y = O.frames[i].raw; if (!x || !y || x.length !== y.length) { d = -1; break; } for (let j = 0; j < x.length; j++) if (x[j] !== y[j]) d++; } r.diff = d; }
  } catch (e) { r.ok = false; r.err = String(e.message ?? e).slice(0, 160); }
  r.ms = Date.now() - t0; res[id] = r;
}
writeFileSync(new URL(`./sweep-k${k}.json`, import.meta.url), JSON.stringify(res));
console.log("done", Object.keys(res).length);
