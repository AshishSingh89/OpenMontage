"""Every tool a pipeline stage names must exist in the tool registry, so the agent is never told to use a tool that is not there."""
import glob
from pathlib import Path

import yaml

from tools.tool_registry import registry

ROOT = Path(__file__).resolve().parents[1]

# Named in a stage but provided by the host agent, not the tool registry (pre-existing in the cinematic research stage).
HOST_AGENT_CAPABILITIES = {"web_search"}


def _stage_tools(manifest: dict):
    for stage in manifest.get("stages", []):
        yield stage["name"], list(stage.get("tools_available") or [])
        for sub in stage.get("sub_stages") or []:
            yield f"{stage['name']}/{sub['name']}", list(sub.get("tools_available") or [])


def missing_tools(manifest: dict, known: set) -> list:
    return [f"{stage}:{tool}" for stage, tools in _stage_tools(manifest) for tool in tools
            if tool not in known and tool not in HOST_AGENT_CAPABILITIES]


def test_every_tool_named_by_a_pipeline_stage_is_registered():
    registry.discover()
    known = set(registry.list_all())
    missing = []
    for path in sorted(glob.glob(str(ROOT / "pipeline_defs" / "*.yaml"))):
        manifest = yaml.safe_load(open(path, encoding="utf-8"))
        missing += [f"{Path(path).name}:{m}" for m in missing_tools(manifest, known)]
    assert missing == []


def test_the_checker_flags_a_tool_that_does_not_exist_including_in_sub_stages():
    manifest = {"stages": [{"name": "assets", "tools_available": ["motion_library", "ghost_tool"],
                            "sub_stages": [{"name": "sample", "tools_available": ["another_ghost", "web_search"]}]}]}
    assert missing_tools(manifest, {"motion_library"}) == ["assets:ghost_tool", "assets/sample:another_ghost"]


def test_character_animation_assets_stage_offers_the_motion_library():
    manifest = yaml.safe_load(open(ROOT / "pipeline_defs" / "character-animation.yaml", encoding="utf-8"))
    tools = dict(_stage_tools(manifest))
    assert "motion_library" in tools["assets"]
    # the skill that explains it is one the stage's director tells the agent to read
    director = (ROOT / "skills" / "pipelines" / "character-animation" / "asset-director.md").read_text(encoding="utf-8")
    assert "skeleton-motion" in director and "motion_library" in director
