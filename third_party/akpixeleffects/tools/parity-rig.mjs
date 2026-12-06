// Rig parity: at k = 1 posed() must match the vendored pixelfx exactly. node tools/parity-rig.mjs
import * as AK from "../src/core/index.js";
import * as OR from "../../pixelfx/src/core/index.js";
const R = AK.READY;
const poses = [
  { ...AK.STAND }, { ...R, weapon: "bow", sa: -0.4, fx: 12, fy: -20, bx: 6, by: -17, nocked: true, crouch: 3 },
  { ...R, weapon: "bow", sa: 0, fx: 18, fy: -28, bx: -3, by: -29, pull: true, nocked: true, crouch: 4, lean: -2 },
  { ...R, weapon: "sword", fx: 16, fy: -37, sa: -1.45, bx: -7, by: -24, crouch: 2, lean: 3 },
  { ...R, weapon: "sword", crouch: 13, lean: -14, x: -20, fx: -2, fy: -10 }, { ...R, weapon: "greatsword", two: true, fx: 11, fy: -33, sa: -1.3, yaw: 1.3 },
];
let bad = 0;
for (const p of poses) {
  const a = AK.posed(p), o = OR.posed(p);
  let d = a.n !== o.n ? 1 : 0;
  for (let i = 0; i < Math.min(a.n, o.n); i++) if (a.xs[i] !== o.xs[i] || a.ys[i] !== o.ys[i] || a.color[i] !== o.color[i] || a.src[i] !== o.src[i]) d++;
  console.log("pose", JSON.stringify(p).slice(0, 60), "n", a.n, o.n, "differences", d); bad += d;
}
console.log(bad === 0 ? "RIG PARITY OK" : "RIG PARITY FAILED");
