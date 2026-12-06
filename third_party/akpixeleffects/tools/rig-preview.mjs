// Preview the rig at k = 1, 2, 3 at the same physical size. node tools/rig-preview.mjs out.png
import { posed, setRes, READY, STAND } from "../src/core/index.js";
import { encodePNG } from "./lib/png.mjs";
import { writeFileSync } from "node:fs";
const pose = { ...READY, weapon: "bow", sa: 0, fx: 18, fy: -28, bx: -3, by: -29, pull: true, nocked: true, crouch: 4, lean: -2 };
const ks = [1, 2, 3], Z = 12, cw = 60, ch = 48, OW = cw * Z * ks.length, OH = ch * Z, buf = new Uint8Array(OW * OH * 4);
for (let p = 0; p < buf.length; p += 4) { buf[p] = 70; buf[p + 1] = 40; buf[p + 2] = 80; buf[p + 3] = 255; }
ks.forEach((k, ki) => {
  setRes({ k });
  const r = posed(pose), z = Z / k;
  for (let i = 0; i < r.n; i++) {
    const c = r.color[i]; if (!(c >>> 24)) continue;
    const X = (r.xs[i] + 14 * k) * z, Y = (r.ys[i] + 40 * k) * z;
    for (let dy = 0; dy < z; dy++) for (let dx = 0; dx < z; dx++) { const x = ki * cw * Z + X + dx, y = Y + dy; if (x < 0 || y < 0 || x >= OW || y >= OH) continue; const o = (y * OW + x) * 4; buf[o] = c & 255; buf[o + 1] = (c >> 8) & 255; buf[o + 2] = (c >> 16) & 255; buf[o + 3] = 255; }
  }
  console.log("k", k, "pixels", r.n, "bounds", r.x0, r.y0, r.x1, r.y1);
});
writeFileSync(process.argv[2] ?? "/tmp/rig.png", encodePNG(OW, OH, buf));
