// k = 1 parity of acted effects (character, target, dust, ghosts) against pixelfx. node tools/parity-act.mjs
import { execSync } from "node:child_process";
import * as AK from "./lib/fxlib.mjs";
import * as OR from "../../pixelfx/tools/lib/fxlib.mjs";
const ids = AK.allIds().filter((id) => { try { return execSync(`grep -l "export const act" ${AK.FX_DIR}/${id}.js`, { stdio: ["ignore", "pipe", "ignore"] }).length > 0; } catch { return false; } });
let bad = 0;
for (const id of ids) {
  const a = AK.renderAct(await AK.loadEffect(id), { bg: "none", seconds: 3, fps: 30 }), o = OR.renderAct(await OR.loadEffect(id), { bg: "none", seconds: 3, fps: 30 });
  let d = 0;
  if (a.w !== o.w || a.h !== o.h || a.frames.length !== o.frames.length) d = -1;
  else for (const i of [0, 20, 45, 70, 89].filter((v) => v < a.frames.length)) { const x = a.frames[i].clear, y = o.frames[i].clear; for (let j = 0; j < x.length; j++) if (x[j] !== y[j]) d++; }
  if (d) { bad++; console.log("DIFF", id, d, a.w, a.h, o.w, o.h); }
}
console.log(ids.length, "acted effects,", bad, "differ at k = 1");
