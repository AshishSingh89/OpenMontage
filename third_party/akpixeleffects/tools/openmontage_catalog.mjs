#!/usr/bin/env node
// OpenMontage addition (not upstream): dump every effect's metadata and the named palettes as JSON on stdout.
import { allIds, loadEffect } from "./lib/fxlib.mjs";
import { PAL } from "../src/core/color.js";

const effects = [];
for (const id of allIds()) {
  try {
    const m = (await loadEffect(id)).meta;
    effects.push({ id, name: m.name, desc: m.desc, tags: m.tags ?? [], size: m.size, duration: m.duration, loop: !!m.loop, fps: m.fps ?? 30, actor: !!m.actor, options: m.options ?? {} });
  } catch { /* skip effects that fail to load */ }
}
process.stdout.write(JSON.stringify({ effects, palettes: PAL }));
