# pixelfx (vendored)

Upstream: https://github.com/patch-gg/pixelfx, commit 5294518ce7c72e48b6100a744596e0acf57f2826 (v0.3.1), MIT.
Copied unmodified: `src/`, `tools/lib/`, `tools/render.mjs`, `tools/list.mjs`, `LICENSE`, `NOTICE.md`, `package.json`.
Not vendored: `gallery/` (its font is Patch's own and NOT MIT), docs, README gifs, the Claude skill (ours: `.agents/skills/pixelfx`).
Added by us: `tools/openmontage_catalog.mjs` (JSON catalog dump for tools/graphics/pixelfx.py).
To update: re-copy the same paths from a newer upstream commit and change the commit above.
Also added by us: `tools/check.mjs` (copied unmodified from upstream) and `src/fx/custom/` (our own effects, MIT, not from upstream; the first is `custom/power-aura`).
