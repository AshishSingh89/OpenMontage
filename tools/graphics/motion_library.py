"""Motion library tool: pick standard motions (walk, wave, punch ...) by name and stage them into a Remotion project.

Motions are stored once as character-independent joint tracks (see tools/graphics/mocap_tracks.py); a skeleton
player in the project draws any character (stickman or painted parts) from them. Read
.agents/skills/skeleton-motion/SKILL.md before using.
"""
from __future__ import annotations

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
from tools.graphics import mocap_tracks as mt


class MotionLibrary(BaseTool):
    name = "motion_library"
    version = "0.1.0"
    tier = ToolTier.CORE
    capability = "motion_library"
    provider = "local"
    stability = ToolStability.EXPERIMENTAL
    execution_mode = ExecutionMode.SYNC
    determinism = Determinism.DETERMINISTIC
    runtime = ToolRuntime.LOCAL
    dependencies: list[str] = []
    install_instructions = "No install needed. Adding new motions needs a BVH file (CMU Graphics Lab clips are free for all uses)."
    agent_skills = ["skeleton-motion"]
    capabilities = ["list_motions", "find_motions", "stage_motions", "add_motion", "validate_library"]
    supports = {"views": list(mt.VIEWS), "fps": mt.FPS}
    best_for = [
        "standard human motions (walk, run, sneak, sit, throw, kick, dance, gestures ...) for stickmen and painted characters; `find` ranks them against a plain-language phrase",
        "keeping character motion consistent across scenes without re-authoring it each video",
    ]
    not_good_for = [
        "turning or toward-the-camera actions (the tracks are 2D: one view, no depth)",
        "non-humanoid bodies (the skeleton is a 17-joint human)",
    ]
    input_schema = {
        "type": "object",
        "required": ["operation"],
        "properties": {
            "operation": {"type": "string", "enum": ["list", "find", "stage", "add", "validate"]},
            "query": {"type": "string", "description": "find: plain-language phrase, e.g. \"sneak past a guard\" or \"sit down on a chair\""},
            "limit": {"type": "integer", "description": "find: how many matches to return (default 8)"},
            "loopable": {"type": "boolean", "description": "find: only motions that loop (or only those that do not)"},
            "tags": {"type": "array", "items": {"type": "string"}, "description": "add: search tags"},
            "category": {"type": "string", "description": "list/find: filter by category (locomotion, action, gesture, dance, character, ...)"},
            "names": {"type": "array", "items": {"type": "string"}, "description": "stage: motion names"},
            "public_dir": {"type": "string", "description": "stage: the Remotion project's public dir"},
            "views": {"type": "array", "items": {"type": "string", "enum": list(mt.VIEWS)}, "description": "stage/add: views (default side)"},
            "name": {"type": "string", "description": "add: new motion name"},
            "bvh": {"type": "string", "description": "add: path to a BVH clip (CMU skeleton naming)"},
            "start": {"type": "number"}, "end": {"type": "number"},
            "loop_search": {"type": "array", "items": {"type": "number"}, "minItems": 2, "maxItems": 2,
                            "description": "add: [min_s, max_s] find the best repeating window (cyclic motions)"},
            "category_new": {"type": "string"}, "description": {"type": "string"}, "source": {"type": "string"},
        },
    }
    output_schema = {"type": "object"}
    resource_profile = ResourceProfile(cpu_cores=1, ram_mb=128, vram_mb=0, disk_mb=5, network_required=False)
    retry_policy = RetryPolicy(max_retries=0, retryable_errors=[])
    idempotency_key_fields = ["operation", "names", "public_dir", "views", "name", "bvh", "start", "end", "query"]
    side_effects = ["stage: copies track files into public_dir/tracks", "add: writes motion_library/ tracks and catalog.json"]
    user_visible_verification = ["Play the staged motion on a stickman first: check it loops or holds cleanly and reads at the scene's view"]

    def get_status(self) -> ToolStatus:
        return ToolStatus.AVAILABLE if (mt.LIBRARY_DIR / "catalog.json").exists() else ToolStatus.UNAVAILABLE

    def estimate_cost(self, inputs: dict[str, Any]) -> float:
        return 0.0

    def execute(self, inputs: dict[str, Any]) -> ToolResult:
        op = inputs.get("operation")
        try:
            if op == "list":
                motions = mt.load_catalog()["motions"]
                if inputs.get("category"):
                    motions = [m for m in motions if m["category"] == inputs["category"]]
                slim = [{k: m.get(k) for k in ("name", "category", "description", "tags", "duration_seconds", "frames", "loopable", "airborne", "travel_speed", "views", "source")} for m in motions]
                return ToolResult(success=True, data={"motions": slim, "count": len(slim)})
            if op == "find":
                if not str(inputs.get("query", "")).strip():
                    return ToolResult(success=False, error="find needs a query")
                hits = mt.find_motions(inputs["query"], limit=int(inputs.get("limit", 8)), category=inputs.get("category"),
                                       view=(inputs.get("views") or [None])[0], loopable=inputs.get("loopable"))
                return ToolResult(success=True, data={"query": inputs["query"], "matches": hits, "count": len(hits)})
            if op == "validate":
                problems = mt.validate_library()
                return ToolResult(success=not problems, data={"problems": problems}, error="; ".join(problems) or None)
            if op == "stage":
                if not inputs.get("names") or not inputs.get("public_dir"):
                    return ToolResult(success=False, error="stage needs names and public_dir")
                staged = mt.stage_tracks(list(inputs["names"]), inputs["public_dir"], views=tuple(inputs.get("views") or ("side",)))
                return ToolResult(success=True, data={"staged": staged}, artifacts=[str(Path(inputs["public_dir"]) / s) for s in staged])
            if op == "add":
                if not inputs.get("name") or not inputs.get("bvh"):
                    return ToolResult(success=False, error="add needs name and bvh")
                if not Path(inputs["bvh"]).is_file():
                    return ToolResult(success=False, error=f"BVH not found: {inputs['bvh']}")
                entry = mt.add_motion(
                    inputs["name"], inputs["bvh"], start=float(inputs.get("start", 0.0)), end=inputs.get("end"),
                    views=tuple(inputs.get("views") or mt.VIEWS), category=inputs.get("category_new", "action"),
                    description=inputs.get("description", ""), source=inputs.get("source", ""), tags=inputs.get("tags"),
                    loop_search=tuple(inputs["loop_search"]) if inputs.get("loop_search") else None)
                return ToolResult(success=True, data={"entry": entry})
            return ToolResult(success=False, error=f"Unknown operation: {op}")
        except (KeyError, ValueError) as exc:
            return ToolResult(success=False, error=str(exc))
