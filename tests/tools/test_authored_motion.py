"""Authored motions: forward kinematics from angle keyframes, easing, and the flight motions in the library."""
import json
import math

import numpy as np
import pytest

from tools.graphics import authored_motion as am
from tools.graphics import mocap_tracks as mt


def _joints(**kw):
    return am.pose_to_joints({**am.STAND, **kw})


def test_standing_pose_matches_the_skeleton_proportions():
    j = _joints()
    assert j["hips"] == [0.0, 0.0]
    B = am.BONES
    assert j["anR"][1] == pytest.approx(-(B["hipDrop"] + B["thigh"] + B["shin"]), abs=0.02)   # hips stand 1.12 leg lengths above the ankles
    assert j["head"][1] == pytest.approx(B["torso"] + B["head"], abs=0.01)
    assert j["toR"][0] > j["anR"][0]                                                           # the foot points forward (screen right)


@pytest.mark.parametrize("torso, expect", [(90, "forward"), (-90, "back"), (0, "up")])
def test_torso_angle_is_clockwise_from_up(torso, expect):
    j = _joints(torso=torso)
    dx, dy = j["neck"][0] - j["hips"][0], j["neck"][1] - j["hips"][1]
    assert {"forward": dx > 0.25 and abs(dy) < 0.02, "back": dx < -0.25 and abs(dy) < 0.02, "up": abs(dx) < 0.01 and dy > 0.25}[expect]


def test_limb_angles_are_clockwise_from_down_forward_negative():
    fwd = _joints(armR=[-90, -90])                  # arm pointing forward: wrist far to the right of the shoulder at the same height
    assert fwd["wrR"][0] - fwd["shR"][0] > 0.5 and abs(fwd["wrR"][1] - fwd["shR"][1]) < 0.02
    back = _joints(legR=[90, 90])                   # leg trailing behind: ankle far to the left of the hips
    assert back["anR"][0] < -0.9
    knee_fwd = _joints(legR=[-60, 20])              # crouch: knee ahead of the hip, ankle under it
    assert knee_fwd["knR"][0] > knee_fwd["hpR"][0] and knee_fwd["anR"][0] < knee_fwd["knR"][0]


def test_poses_ease_through_the_keys_and_settle_there():
    a, b = am._p(hips=[0, 0]), am._p(hips=[0, 1.0])
    keys = [(0, a), (10, b), (20, a)]
    assert am.pose_at(keys, 0)["hips"] == [0.0, 0.0] and am.pose_at(keys, 10)["hips"] == [0.0, 1.0] and am.pose_at(keys, 25)["hips"] == [0.0, 0.0]
    mid = am.pose_at(keys, 5)["hips"][1]
    assert mid == pytest.approx(0.5, abs=0.01)
    assert am.pose_at(keys, 1)["hips"][1] < 0.01 and am.pose_at(keys, 9)["hips"][1] > 0.99      # zero velocity at the keys: it settles, it does not drift


def test_build_tracks_checks_its_inputs():
    keys = [(0, am.STAND), (9, am.STAND)]
    t = am.build_tracks(keys, 10)
    assert t["frames"] == 10 and set(t["joints"]) == set(mt.STANDARD_JOINTS) and all(len(v) == 10 for v in t["joints"].values())
    with pytest.raises(ValueError, match="start at frame 0"):
        am.build_tracks([(2, am.STAND), (9, am.STAND)], 10)
    with pytest.raises(ValueError, match="side-view only"):
        am.build_tracks(keys, 10, view="front")


def test_authored_proportions_agree_with_the_captured_skeleton():
    """The bones were measured from the mocap clips: a freshly measured walk must agree within 20 percent."""
    cat = {m["name"]: m for m in mt.load_catalog()["motions"]}
    t = json.loads((mt.LIBRARY_DIR / cat["walk"]["tracks"]["side"]).read_text())
    d = lambda a, b: float(np.median([math.hypot(t["joints"][a][i][0] - t["joints"][b][i][0], t["joints"][a][i][1] - t["joints"][b][i][1]) for i in range(t["frames"])]))
    for bone, (a, b) in {"thigh": ("hpR", "knR"), "shin": ("knR", "anR"), "foot": ("anR", "toR"), "hipDrop": ("hips", "hpR")}.items():
        assert am.BONES[bone] == pytest.approx(d(a, b), rel=0.2), bone


def _shipped(name):
    c = {m["name"]: m for m in mt.load_catalog()["motions"]}[name]
    return c, json.loads((mt.LIBRARY_DIR / c["tracks"]["side"]).read_text())


def _frame(t, i):
    return {k: v[i] for k, v in t["joints"].items()}


def test_the_flight_motions_chain_seamlessly_from_the_ground_and_back():
    _, take = _shipped("fly_takeoff")
    _, cruise = _shipped("fly_cruise")
    _, land = _shipped("fly_land")
    same = lambda a, b: max(math.hypot(a[k][0] - b[k][0], a[k][1] - b[k][1]) for k in a) < 1e-3
    assert same(_frame(take, -1), _frame(cruise, 0)) and same(_frame(cruise, 0), _frame(land, 0))     # take off -> fly -> land has no pop
    assert same(_frame(take, 0), _frame(land, -1))                                                      # starts and ends standing, identically
    assert same(_frame(cruise, 0), _frame(cruise, -1))                                                  # the cruise loops


def test_the_flight_really_leaves_the_ground_and_comes_back():
    _, take = _shipped("fly_takeoff")
    _, land = _shipped("fly_land")
    up = [h[1] for h in take["joints"]["hips"]]
    assert min(up) < -0.3 and max(up) == pytest.approx(am.CRUISE_ALT, abs=0.01)         # crouches first, then climbs to cruise altitude
    assert all(b >= a - 1e-6 for a, b in zip(up[28:], up[29:]))                          # after the launch it only climbs
    down = [h[1] for h in land["joints"]["hips"]]
    assert down[0] == pytest.approx(am.CRUISE_ALT, abs=0.01) and min(down) < -0.3 and down[-1] == pytest.approx(0.0, abs=0.01)   # lands in a crouch, then stands
    # level flight: the body is nearly horizontal (neck far in front of the hips, barely above them)
    _, cruise = _shipped("fly_cruise")
    f = _frame(cruise, 0)
    assert f["neck"][0] - f["hips"][0] > 0.25 and abs(f["neck"][1] - f["hips"][1]) < 0.08


def test_flight_motions_are_labelled_authored_and_airborne():
    for name in ("fly_takeoff", "fly_cruise", "fly_land"):
        c, _ = _shipped(name)
        assert c["source"].startswith("authored") and "not captured" in c["license"] and c["airborne"] and c["views"] == ["side"]
    assert _shipped("fly_cruise")[0]["loopable"] and not _shipped("fly_takeoff")[0]["loopable"]
    assert mt.validate_library() == []


def test_building_into_a_temp_library_is_repeatable(tmp_path):
    first = am.build_flight_motions(tmp_path)
    second = am.build_flight_motions(tmp_path)           # rebuilding replaces entries, it does not duplicate them
    assert [e["name"] for e in first] == [e["name"] for e in second]
    assert len(mt.load_catalog(tmp_path)["motions"]) == 3 and mt.validate_library(tmp_path) == []


def test_the_tool_registry_can_scan_the_module():
    """Regression: a module-level generic alias (dict[str, Any]) crashed registry discovery with 'issubclass() arg 1 must be a class'."""
    from tools.tool_registry import registry
    registry.discover()
    assert registry.get("motion_library") is not None
