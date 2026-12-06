#!/usr/bin/env node
// AKPixelEffects renderer: node tools/ak.mjs <id> [--k 2] [--dot 1] [--t 1.5,4] [--bg dark|none] [--out file.png]
// Renders an effect at resolution k and writes a PNG of the chosen moments (each frame is shown at 3 px per screen pixel / k).
import { join } from "node:path";
import { setRes } from "../src/core/res.js";
import { loadEffect, renderFrames, save } from "./lib/fxlib.mjs";
import { encodePNG } from "./lib/png.mjs";
const a = process.argv.slice(2), flag = (n, d) => (a.includes("--" + n) ? a[a.indexOf("--" + n) + 1] : d);
const id = a.find((x) => !x.startsWith("--") && !/^\d/.test(x) && a.indexOf(x) === 0) ?? a[0];
const k = +flag("k", 1), dot = +flag("dot", 1), ts = flag("t", "1").split(",").map(Number), bg = flag("bg", "ground");
setRes({ k, dot });
const fx = await loadEffect(id), r = renderFrames(fx, { bg, actor: false });
const out = flag("out", `/tmp/ak_${id.replace("/", "-")}_k${k}.png`), w = r.w, h = r.h, z = Math.max(1, Math.round(3 / k));
const frames = ts.map((t) => r.frames[Math.min(r.n - 1, Math.round(t * r.fps))].color);
const OW = w * z * ts.length, OH = h * z, buf = new Uint8Array(OW * OH * 4);
frames.forEach((f, fi) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let dy = 0; dy < z; dy++) for (let dx = 0; dx < z; dx++) { const o = ((y * z + dy) * OW + fi * w * z + x * z + dx) * 4, s = (y * w + x) * 4; buf[o] = f[s]; buf[o + 1] = f[s + 1]; buf[o + 2] = f[s + 2]; buf[o + 3] = 255; } });
save(out, encodePNG(OW, OH, buf));
console.log(out, `${w}x${h}`);
