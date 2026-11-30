"""pixelfx tool: small sharp pixel-art accents (sparks, glints, bursts, pops, auras) rendered to transparent sprite sheets for Remotion.

Wraps the vendored MIT library in third_party/pixelfx (244 code-drawn effects). `find` ranks effects against a phrase,
`stage` renders one to a transparent PNG sprite sheet + JSON and copies both into a Remotion project's public dir, where the
`PixelFx` component (remotion-composer/src/pixelfx) plays it at an integer pixel scale. Read .agents/skills/pixelfx/SKILL.md first.
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import tempfile
from functools import lru_cache
from pathlib import Path
from typing import Any

from tools.base_tool import (
    BaseTool,
    Determinism,
    ExecutionMode,
    ResourceProfile,
    RetryPolicy,
    ToolResult,
    ToolRuntime,
    ToolStability,
    ToolStatus,
    ToolTier,
)

VENDOR_DIR = Path(__file__).resolve().parents[2] / "third_party" / "pixelfx"
TIMEOUT_S = 120


def _node(args: list[str], cwd: Path = VENDOR_DIR) -> subprocess.CompletedProcess:
    return subprocess.run(["node", *args], cwd=cwd, capture_output=True, text=True, timeout=TIMEOUT_S)


@lru_cache(maxsize=1)
def load_catalog() -> dict[str, Any]:
    """{effects: [{id, name, desc, tags, size, duration, loop, fps, actor, options}], palettes: {name: [hex...]}}."""
    res = _node(["tools/openmontage_catalog.mjs"])
    if res.returncode != 0:
        raise RuntimeError(f"pixelfx catalog failed: {res.stderr.strip()[-400:]}")
    return json.loads(res.stdout)


def find_effects(query: str, limit: int = 8) -> list[dict[str, Any]]:
    """Rank effects by how many query words hit the id (x3), name/tags (x2) or description (x1)."""
    words = [w for w in re.split(r"[^a-z0-9]+", query.lower()) if w]
    scored = []
    for e in load_catalog()["effects"]:
        ident, name, tags, desc = e["id"].lower(), e["name"].lower(), " ".join(e["tags"]).lower(), e["desc"].lower()
        score = sum((3 if w in ident else 0) + (2 if (w in name or w in tags) else 0) + (1 if w in desc else 0) for w in words)
        if score:
            scored.append((score, e))
    scored.sort(key=lambda s: (-s[0], s[1]["id"]))
    return [e for _, e in scored[:limit]]


def resolve_palette(palette: Any) -> list[str] | None:
    """A named ramp (fire, ember, ice, holy ...) or a list of hex colours, dark to bright."""
    if palette is None:
        return None
    if isinstance(palette, str):
        ramps = load_catalog()["palettes"]
        if palette not in ramps:
            raise ValueError(f"unknown palette '{palette}'; named ramps: {', '.join(sorted(ramps))}")
        return ramps[palette]
    if not palette or not all(isinstance(c, str) and re.fullmatch(r"#[0-9a-fA-F]{3,8}", c) for c in palette):
        raise ValueError("palette must be a named ramp or a list of hex colours like '#102'")
    return list(palette)


def render_sheet(effect_id: str, out_dir: Path, options: dict[str, Any] | None = None, seed: int | None = None, fps: int | None = None) -> dict[str, Any]:
    """Render a transparent sprite sheet; returns {png, json, meta} (meta is the sheet's pixelfx block: fps, loop, frames, frameSize, pivot, columns)."""
    ids = {e["id"] for e in load_catalog()["effects"]}
    if effect_id not in ids:
        raise ValueError(f"no effect '{effect_id}' (try the find operation)")
    args = ["tools/render.mjs", effect_id, "--sheet", "--bg", "none", "--out", str(out_dir)]
    if options:
        args += ["--opts", json.dumps(options)]
    if seed is not None:
        args += ["--seed", str(int(seed))]
    if fps is not None:
        args += ["--fps", str(int(fps))]
    res = _node(args)
    if res.returncode != 0:
        raise RuntimeError(f"pixelfx render failed for {effect_id}: {(res.stderr or res.stdout).strip()[-400:]}")
    name = effect_id.split("/")[1]
    png, js = out_dir / effect_id / f"{name}.png", out_dir / effect_id / f"{name}.json"
    if not png.is_file() or not js.is_file():
        raise RuntimeError(f"pixelfx render produced no sheet for {effect_id}")
    return {"png": png, "json": js, "meta": json.loads(js.read_text())["meta"]["pixelfx"]}


def stage_effect(effect_id: str, public_dir: str | Path, as_name: str | None = None, **render_kwargs) -> dict[str, Any]:
    """Render and copy `pixelfx/<as_name>.png` + `.json` into the project's public dir. Returns the public paths and the sheet meta."""
    name = as_name or effect_id.replace("/", "-")
    if not re.fullmatch(r"[A-Za-z0-9._-]+", name):
        raise ValueError("as_name may only use letters, digits, '.', '_' and '-'")
    dest = Path(public_dir) / "pixelfx"
    dest.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        sheet = render_sheet(effect_id, Path(tmp), **render_kwargs)
        shutil.copyfile(sheet["png"], dest / f"{name}.png")
        shutil.copyfile(sheet["json"], dest / f"{name}.json")
    return {"name": name, "sheet": f"pixelfx/{name}.png", "json": f"pixelfx/{name}.json", "meta": sheet["meta"]}


class PixelFx(BaseTool):
    name = "pixelfx"
    version = "0.1.0"
    tier = ToolTier.CORE
    capability = "pixel_effects"
    provider = "local"
    stability = ToolStability.EXPERIMENTAL
    execution_mode = ExecutionMode.SYNC
    determinism = Determinism.DETERMINISTIC
    runtime = ToolRuntime.LOCAL
    dependencies = ["cmd:node"]
    install_instructions = "Needs Node 18+ (the pixelfx library is vendored in third_party/pixelfx, no npm install)."
    agent_skills = ["pixelfx"]
    capabilities = ["list_effects", "find_effects", "stage_effect"]
    supports = {"effects": 244, "palettes": "named ramps or hex lists", "output": "transparent PNG sprite sheet + JSON"}
    best_for = [
        "small, sharp accents on part of a scene: hit sparks, pickup glints, small bursts and pops, magic flickers, a power aura on one figure",
        "scenes that are fully pixel art, where bigger impacts also fit",
    ]
    not_good_for = [
        "full-frame weather or background layers (fireflies, snow, fog) unless the user asks for one: our scenes are painted, keep pixel effects small",
        "large hard-edged impacts (crit hit, ground slam) over painted scenes: they read as stickers",
        "pixelating existing footage (this makes overlay sprites, not a filter)",
        "characters: its body is one fixed built-in dummy; use our skeleton player for characters",
    ]
    input_schema = {
        "type": "object",
        "required": ["operation"],
        "properties": {
            "operation": {"type": "string", "enum": ["list", "find", "stage"]},
            "query": {"type": "string", "description": "find: plain-language phrase, e.g. \"fireflies at dusk\" or \"glitch transition\""},
            "limit": {"type": "integer", "description": "find: how many matches (default 8)"},
            "category": {"type": "string", "description": "list: only effect ids under this category, e.g. weather, fire, transitions"},
            "effect": {"type": "string", "description": "stage: effect id like weather/fireflies"},
            "public_dir": {"type": "string", "description": "stage: the Remotion project's public dir"},
            "as_name": {"type": "string", "description": "stage: file name to stage under (default: the id with '/' as '-'); use it to keep several recolors of one effect"},
            "palette": {"description": "stage: named ramp (fire, ember, ice, holy, ...) or list of hex colours, dark to bright"},
            "options": {"type": "object", "description": "stage: the effect's own options (see `list`), e.g. {\"seed\": 3}; a palette here is overridden by `palette`"},
            "seed": {"type": "integer"},
            "fps": {"type": "integer"},
        },
    }
    output_schema = {"type": "object"}
    resource_profile = ResourceProfile(cpu_cores=1, ram_mb=256, vram_mb=0, disk_mb=20, network_required=False)
    retry_policy = RetryPolicy(max_retries=0, retryable_errors=[])
    idempotency_key_fields = ["operation", "effect", "public_dir", "as_name", "palette", "options", "seed", "fps", "query"]
    side_effects = ["stage: writes public_dir/pixelfx/<name>.png and .json"]
    user_visible_verification = ["Scrub the staged effect over the real scene: check the pixel scale matches other pixel elements and it does not cover subtitles"]

    def get_status(self) -> ToolStatus:
        if shutil.which("node") and (VENDOR_DIR / "tools" / "render.mjs").exists():
            return ToolStatus.AVAILABLE
        return ToolStatus.UNAVAILABLE

    def estimate_cost(self, inputs: dict[str, Any]) -> float:
        return 0.0

    def execute(self, inputs: dict[str, Any]) -> ToolResult:
        op = inputs.get("operation")
        try:
            if op == "list":
                effects = load_catalog()["effects"]
                if inputs.get("category"):
                    effects = [e for e in effects if e["id"].startswith(inputs["category"].rstrip("/") + "/")]
                slim = [{k: e[k] for k in ("id", "desc", "tags", "size", "duration", "loop", "fps", "actor", "options")} for e in effects]
                return ToolResult(success=True, data={"effects": slim, "count": len(slim), "palettes": sorted(load_catalog()["palettes"])})
            if op == "find":
                if not str(inputs.get("query", "")).strip():
                    return ToolResult(success=False, error="find needs a query")
                hits = find_effects(inputs["query"], limit=int(inputs.get("limit", 8)))
                return ToolResult(success=True, data={"query": inputs["query"], "matches": hits, "count": len(hits)})
            if op == "stage":
                if not inputs.get("effect") or not inputs.get("public_dir"):
                    return ToolResult(success=False, error="stage needs effect and public_dir")
                options = dict(inputs.get("options") or {})
                palette = resolve_palette(inputs.get("palette"))
                if palette:
                    options["palette"] = palette
                staged = stage_effect(inputs["effect"], inputs["public_dir"], as_name=inputs.get("as_name"),
                                      options=options or None, seed=inputs.get("seed"), fps=inputs.get("fps"))
                root = Path(inputs["public_dir"])
                return ToolResult(success=True, data={"staged": staged}, artifacts=[str(root / staged["sheet"]), str(root / staged["json"])])
            return ToolResult(success=False, error=f"Unknown operation: {op}")
        except (KeyError, ValueError, RuntimeError, subprocess.TimeoutExpired) as exc:
            return ToolResult(success=False, error=str(exc))
