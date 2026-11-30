"""Motion library: BVH reader, 2D track export, loop finder, library store, the tool, and the shipped library."""
import json
import math
from pathlib import Path

import numpy as np
import pytest

from tools.graphics import mocap_tracks as mt
from tools.graphics.bvh import fk, parse_bvh
from tools.graphics.motion_library import MotionLibrary

ROOT = Path(__file__).resolve().parents[2]

NAMES = ["Hips", "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase",
         "Neck", "Head", "LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand"]


def _synthetic_bvh(frames: int, motion=None, frame_time: float = 1 / 120) -> str:
    """CMU-named skeleton, y up. motion(row, u) edits per-joint [Z, Y, X] rotations (degrees) for u in 0..1."""
    def joint(name, off, kids=""):
        return f"JOINT {name}\n{{\nOFFSET {off[0]} {off[1]} {off[2]}\nCHANNELS 3 Zrotation Yrotation Xrotation\n{kids}}}\n"
    leg = lambda side, x: joint(f"{side}UpLeg", (x, -1, 0), joint(f"{side}Leg", (0, -4, 0), joint(f"{side}Foot", (0, -4, 0), joint(f"{side}ToeBase", (0, 0, 1.5)))))
    arm = lambda side, x: joint(f"{side}Arm", (x, 0, 0), joint(f"{side}ForeArm", (x, 0, 0), joint(f"{side}Hand", (x, 0, 0))))
    neck = joint("Neck", (0, 5, 0), joint("Head", (0, 2, 0)) + arm("Left", 3) + arm("Right", -3))
    hier = ("HIERARCHY\nROOT Hips\n{\nOFFSET 0 0 0\nCHANNELS 6 Xposition Yposition Zposition Zrotation Yrotation Xrotation\n"
            + leg("Left", 1.5) + leg("Right", -1.5) + neck + "}\n")
    rows = []
    for f in range(frames):
        u = f / max(1, frames - 1)
        row = {n: [0.0, 0.0, 0.0] for n in NAMES}
        if motion:
            motion(row, u)
        flat = [0.0] * 6
        for n in NAMES[1:]:
            flat += row[n]
        rows.append(" ".join(str(v) for v in flat))
    return hier + f"MOTION\nFrames: {frames}\nFrame Time: {frame_time}\n" + "\n".join(rows) + "\n"


def _gait(row, u):  # a looping leg swing: two full periods over the clip
    s = math.sin(u * 4 * math.pi)
    row["LeftUpLeg"][2] = 30 * s
    row["RightUpLeg"][2] = -30 * s
    row["LeftArm"][2] = -20 * s
    row["RightArm"][2] = 20 * s


@pytest.fixture
def bvh(tmp_path):
    p = tmp_path / "gait.bvh"
    p.write_text(_synthetic_bvh(400, _gait))
    return p


def test_parse_bvh_and_fk_place_the_standard_joints(bvh):
    joints, order, data, ft = parse_bvh(bvh)
    assert set(NAMES) <= set(order) and data.shape[0] == 400 and ft == pytest.approx(1 / 120)
    pos = fk(joints, order, data[1])
    assert pos["Head"][1] > pos["Neck"][1] > pos["Hips"][1]          # y is up
    assert pos["RightFoot"][1] < pos["RightLeg"][1] < pos["RightUpLeg"][1]


@pytest.mark.parametrize("view", mt.VIEWS)
def test_tracks_have_the_standard_shape_in_both_views(bvh, view):
    t = mt.bvh_to_tracks(bvh, start=0.0, end=3.0, view=view)
    assert t["view"] == view and t["fps"] == 30 and t["frames"] > 30
    assert set(t["joints"]) == set(mt.STANDARD_JOINTS)
    assert all(len(s) == t["frames"] for s in t["joints"].values())
    assert t["joints"]["hips"][0] == [0.0, 0.0]                       # hips are the origin; y is up
    assert t["joints"]["head"][0][1] > t["joints"]["neck"][0][1] > 0


def test_side_view_shows_the_leg_swing_that_front_view_hides(bvh):
    side = mt.bvh_to_tracks(bvh, start=0.0, end=3.0, view="side")
    front = mt.bvh_to_tracks(bvh, start=0.0, end=3.0, view="front")
    spread = lambda t: max(abs(p[0]) for p in t["joints"]["anR"])
    assert spread(side) > 0.2 > spread(front)                          # a swing about the hip axis is visible only from the side


def test_in_place_drops_travel_but_keeps_the_hips_bob(tmp_path):
    def bob(row, u):
        row["Hips"][0] = 0.0
    p = tmp_path / "t.bvh"
    text = _synthetic_bvh(200, bob).splitlines()
    # add a steady vertical bob to the hips (Yposition channel) in every motion row
    i = text.index("MOTION") + 3
    for k in range(i, len(text)):
        v = text[k].split()
        v[1] = str(5 * math.sin((k - i) / 10))
        text[k] = " ".join(v)
    p.write_text("\n".join(text) + "\n")
    t = mt.bvh_to_tracks(p, start=0.0, end=1.6)
    ys = [h[1] for h in t["joints"]["hips"]]
    assert max(ys) - min(ys) > 0.05 and all(h[0] == 0.0 for h in t["joints"]["hips"])


def test_missing_joint_and_empty_window_are_rejected(tmp_path, bvh):
    bad = tmp_path / "bad.bvh"
    bad.write_text(_synthetic_bvh(50).replace("RightToeBase", "RToe"))
    with pytest.raises(ValueError, match="RightToeBase"):
        mt.bvh_to_tracks(bad)
    with pytest.raises(ValueError, match="empty"):
        mt.bvh_to_tracks(bvh, start=100.0, end=100.5)
    with pytest.raises(ValueError, match="view"):
        mt.bvh_to_tracks(bvh, view="top")


def test_loop_finder_picks_a_window_that_repeats(bvh):
    a, b = mt.find_loop(bvh, start=0.0, end=3.2, min_seconds=0.6, max_seconds=1.2)
    t = mt.bvh_to_tracks(bvh, start=a, end=b)
    assert 0.5 <= (b - a) <= 1.3 and mt.loop_error(t) < 0.03
    assert mt.loop_error(mt.bvh_to_tracks(bvh, start=0.0, end=0.75)) > mt.loop_error(t)   # a naive cut would not loop as well


def test_add_stage_remove_roundtrip(tmp_path, bvh):
    lib = tmp_path / "lib"
    e = mt.add_motion("gait", bvh, start=0.0, end=3.0, category="locomotion", description="test gait", source="synthetic",
                      loop_search=(0.6, 1.2), library=lib)
    assert e["views"] == ["side", "front"] and e["loopable"] and (lib / e["tracks"]["side"]).is_file()
    assert mt.validate_library(lib) == []
    staged = mt.stage_tracks(["gait"], tmp_path / "public", views=("side", "front"), library=lib)
    assert sorted(staged) == ["tracks/gait.front.json", "tracks/gait.side.json"]
    assert (tmp_path / "public" / "tracks" / "gait.side.json").is_file()
    staged_meta = json.loads((tmp_path / "public" / "tracks" / "catalog.json").read_text())
    assert staged_meta["gait"]["loopable"] is True and staged_meta["gait"]["travel_speed"] == e["travel_speed"]
    with pytest.raises(KeyError, match="unknown motion"):
        mt.stage_tracks(["nope"], tmp_path / "public", library=lib)
    assert mt.remove_motion("gait", lib) and not mt.remove_motion("gait", lib)
    assert mt.load_catalog(lib)["motions"] == [] and not (lib / "tracks" / "gait.side.json").exists()


def test_add_motion_rejects_bad_names(tmp_path, bvh):
    with pytest.raises(ValueError, match="name"):
        mt.add_motion("../evil", bvh, library=tmp_path)


def test_validate_catches_a_broken_library(tmp_path, bvh):
    lib = tmp_path / "lib"
    mt.add_motion("gait", bvh, start=0.0, end=2.0, library=lib)
    (lib / "tracks" / "gait.front.json").unlink()
    assert any("missing tracks file" in p for p in mt.validate_library(lib))
    t = json.loads((lib / "tracks" / "gait.side.json").read_text())
    t["joints"]["head"] = t["joints"]["head"][:-1]
    (lib / "tracks" / "gait.side.json").write_text(json.dumps(t))
    assert any("wrong frame count" in p for p in mt.validate_library(lib))


def test_the_shipped_library_is_consistent_and_licensed():
    assert mt.validate_library() == []
    motions = mt.load_catalog()["motions"]
    assert {"walk", "wave"} <= {m["name"] for m in motions}
    for m in motions:
        if m["source"].startswith("authored"):          # authored motions say so, with their own licence
            assert m["license"].startswith("MIT") and "not captured" in m["license"]
        else:
            assert "free for all uses" in m["license"] and m["source"].startswith("CMU")
        for v in m["views"]:
            t = json.loads((mt.LIBRARY_DIR / m["tracks"][v]).read_text())
            head, hips = t["joints"]["head"], t["joints"]["hips"]
            assert all(h[1] > p[1] for h, p in zip(head, hips)), f"{m['name']}/{v}: head below hips"   # upright body in every frame
            assert np.isfinite(np.array(list(t["joints"].values()))).all()                              # no NaN anywhere
    walk = next(m for m in motions if m["name"] == "walk")
    assert walk["loopable"] and walk["loop_error"] < 0.06


def test_the_tool_lists_validates_and_stages(tmp_path):
    tool = MotionLibrary()
    r = tool.execute({"operation": "list"})
    assert r.success and r.data["count"] >= 2
    assert tool.execute({"operation": "list", "category": "nothing"}).data["count"] == 0
    assert tool.execute({"operation": "validate"}).success
    staged = tool.execute({"operation": "stage", "names": ["walk"], "public_dir": str(tmp_path / "pub"), "views": ["side"]})
    assert staged.success and (tmp_path / "pub" / "tracks" / "walk.side.json").is_file()
    assert not tool.execute({"operation": "stage", "names": ["walk"]}).success
    assert "unknown motion" in tool.execute({"operation": "stage", "names": ["zzz"], "public_dir": str(tmp_path)}).error
    assert "Unknown operation" in tool.execute({"operation": "dance"}).error


def test_the_tool_registers_with_its_skill():
    from tools.tool_registry import registry
    registry.discover()
    tool = registry.get("motion_library")
    assert tool is not None and tool.agent_skills == ["skeleton-motion"]
    assert (ROOT / ".agents" / "skills" / "skeleton-motion" / "SKILL.md").is_file()


def test_no_stray_renderer_dependencies_in_the_motion_code():
    # the library is renderer-agnostic: no Blender / bpy / three.js in the new modules or the player
    files = [ROOT / "tools/graphics/bvh.py", ROOT / "tools/graphics/mocap_tracks.py", ROOT / "tools/graphics/motion_library.py",
             *sorted((ROOT / "remotion-composer/src/skeleton").glob("*.ts*"))]
    for f in files:
        txt = f.read_text(encoding="utf-8").lower()
        for banned in ("bpy", "blender", "three.js", "@react-three", "rigby"):
            assert banned not in txt, f"{f.name} mentions {banned}"


def test_the_player_import_is_allowed_in_atelier_projects():
    import re
    from tools.video.video_compose import VideoCompose

    pat = re.compile(VideoCompose._ATELIER_STOCK_IMPORT_RE)
    example = (ROOT / ".agents/skills/skeleton-motion/example/Demo.tsx").read_text(encoding="utf-8")
    assert 'from "../../src/skeleton"' in example
    assert not pat.search(example), "the engine import must not trip the stock-reuse check"


def test_travel_speed_is_signed_forward_positive_backward_negative_and_zero_on_the_spot(tmp_path):
    """Hips moving 5 units in 1 s along the facing axis, against it, and not at all."""
    def build(travel):
        text = _synthetic_bvh(121, None).splitlines()
        i = text.index("MOTION") + 3
        for k in range(i, len(text)):
            v = text[k].split()
            v[2] = str(travel * (k - i) / 120)       # Zposition of the root, 120 fps: the synthetic skeleton faces +Z
            text[k] = " ".join(v)
        return "\n".join(text) + "\n"
    paths = {}
    for name, travel in (("fwd", 5.0), ("back", -5.0), ("still", 0.0)):
        paths[name] = tmp_path / f"{name}.bvh"
        paths[name].write_text(build(travel))
    leg = 8.0  # synthetic skeleton: hip-to-ankle is 4 + 4
    fwd, back = (mt.travel_speed(paths[n], start=0.0, end=1.0) for n in ("fwd", "back"))
    assert abs(fwd) == pytest.approx(5.0 / leg, abs=0.03) and abs(back) == pytest.approx(5.0 / leg, abs=0.03)
    assert fwd * back < 0                                                         # opposite signs for opposite travel
    assert mt.travel_speed(paths["still"], start=0.0, end=1.0) == pytest.approx(0.0, abs=0.01)


def test_every_shipped_motion_records_a_travel_speed():
    speeds = {m["name"]: m["travel_speed"] for m in mt.load_catalog()["motions"]}
    assert all(isinstance(v, float) for v in speeds.values())
    assert 1.0 < speeds["walk"] < 2.0 and speeds["wave"] < 0.3     # walking travels about 1.4 leg lengths per second


def test_airborne_flag_is_stored_staged_and_set_only_where_the_feet_leave_the_ground(tmp_path, bvh):
    lib = tmp_path / "lib"
    jump = mt.add_motion("hop", bvh, start=0.0, end=2.0, airborne=True, library=lib)
    walk = mt.add_motion("stroll", bvh, start=0.0, end=2.0, library=lib)
    assert jump["airborne"] is True and walk["airborne"] is False
    mt.stage_tracks(["hop", "stroll"], tmp_path / "public", library=lib)
    staged = json.loads((tmp_path / "public" / "tracks" / "catalog.json").read_text())
    assert staged["hop"]["airborne"] is True and staged["stroll"]["airborne"] is False
    shipped = {m["name"]: m for m in mt.load_catalog()["motions"]}
    assert shipped["jump"]["airborne"] is True
    assert {n for n, m in shipped.items() if m["airborne"]} == {"jump", "fly_takeoff", "fly_cruise", "fly_land"}


def test_the_requested_motions_are_in_the_library_with_the_right_character():
    shipped = {m["name"]: m for m in mt.load_catalog()["motions"]}
    assert {"jump", "slide", "lean", "back_slide"} <= set(shipped)
    assert shipped["back_slide"]["travel_speed"] < -0.5 and shipped["back_slide"]["loopable"]     # backward, and it loops
    assert shipped["slide"]["travel_speed"] > 0.4                                                  # travels forward
    # the jump really leaves the ground: the hips rise well above their starting height
    t = json.loads((mt.LIBRARY_DIR / shipped["jump"]["tracks"]["side"]).read_text())
    assert max(h[1] for h in t["joints"]["hips"]) > 0.3
    # the lean really leans: the head gets far in front of the hips, much further than in an upright walk
    def head_offset(name):
        t = json.loads((mt.LIBRARY_DIR / shipped[name]["tracks"]["side"]).read_text())
        return max(abs(h[0] - p[0]) for h, p in zip(t["joints"]["head"], t["joints"]["hips"]))
    assert head_offset("lean") > 0.25 and head_offset("lean") > 3 * head_offset("walk")
