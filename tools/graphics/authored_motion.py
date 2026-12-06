"""Authored motions: build library tracks from angle keyframes (for actions no mocap clip covers, such as flying).

A motion is a list of keyframes, each a full pose in the same terms the skeleton player uses (side view, y up):

    hips   [x, y]      hips position in leg lengths; y = 0 is standing on the ground
    torso  deg         clockwise from straight up (positive leans/points forward, i.e. screen-right)
    head   deg         same convention
    armR / armL        [upper arm, forearm] deg, clockwise from straight DOWN (negative = forward, -90 = pointing forward,
                       +90 = pointing back)
    legR / legL        [thigh, shin] deg, same convention (negative thigh = knee forward)
    toes   deg         plantar flexion (0 = foot flat, positive = toes pointed)

Poses are eased between keyframes (smootherstep), converted to joint positions by forward kinematics with the standard
skeleton proportions measured from the mocap library, and written as ordinary tracks. Authored motions are labelled as such
in the catalog (source "authored", MIT licence), so nobody mistakes them for captured data.

    python -m tools.graphics.authored_motion build      # (re)generate the flight motions into motion_library/
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path
from typing import Any

from tools.graphics import mocap_tracks as mt

# Standard skeleton proportions in leg lengths (medians over the shipped mocap clips, side view).
BONES = {"torso": 0.285, "shoulder": 0.27, "head": 0.22, "upperArm": 0.34, "foreArm": 0.23, "thigh": 0.48, "shin": 0.51, "foot": 0.14, "hipDrop": 0.13}
AUTHORED_SOURCE = "authored (OpenMontage)"
AUTHORED_LICENSE = "MIT: authored in this repository, not captured data"

Pose = dict   # a plain class (not dict[str, Any]): the tool registry scans module members with issubclass()

STAND: Pose = {"hips": [0.0, 0.0], "torso": 0.0, "head": 0.0, "armR": [-4.0, -8.0], "armL": [-2.0, -6.0],
               "legR": [0.0, 0.0], "legL": [0.0, 0.0], "toes": 0.0}


def _lerp(a, b, t):
    if isinstance(a, (list, tuple)):
        return [_lerp(x, y, t) for x, y in zip(a, b)]
    return a + (b - a) * t


def _ease(t: float) -> float:  # smootherstep: zero velocity at the keys, so poses settle instead of drifting linearly
    t = min(1.0, max(0.0, t))
    return t * t * t * (t * (t * 6 - 15) + 10)


def pose_at(keys: list[tuple[int, Pose]], frame: int) -> Pose:
    """Eased pose at `frame` from sorted (frame, pose) keys; held before the first and after the last key."""
    if frame <= keys[0][0]:
        return keys[0][1]
    for (f0, p0), (f1, p1) in zip(keys, keys[1:]):
        if frame <= f1:
            w = _ease((frame - f0) / (f1 - f0))
            return {k: _lerp(p0[k], p1[k], w) for k in p0}
    return keys[-1][1]


def _dir_down(a_deg: float) -> tuple[float, float]:
    a = math.radians(a_deg)
    return (-math.sin(a), -math.cos(a))          # clockwise from straight down, y up


def _dir_up(a_deg: float) -> tuple[float, float]:
    a = math.radians(a_deg)
    return (math.sin(a), math.cos(a))            # clockwise from straight up


def _step(p, d, length):
    return [p[0] + d[0] * length, p[1] + d[1] * length]


def pose_to_joints(p: Pose) -> dict[str, list[float]]:
    """Forward kinematics: the standard 17 joints (y up, side view)."""
    B = BONES
    hips = list(p["hips"])
    up = _dir_up(p["torso"])
    neck = _step(hips, up, B["torso"])
    shoulder = _step(hips, up, B["shoulder"])
    head = _step(neck, _dir_up(p["head"]), B["head"])
    J: dict[str, list[float]] = {"hips": hips, "neck": neck, "head": head}
    for side in ("R", "L"):
        a1, a2 = p["arm" + side]
        el = _step(shoulder, _dir_down(a1), B["upperArm"])
        J["sh" + side], J["el" + side], J["wr" + side] = shoulder, el, _step(el, _dir_down(a2), B["foreArm"])
        t, s = p["leg" + side]
        hp = _step(hips, (0.0, -1.0), B["hipDrop"])
        kn = _step(hp, _dir_down(t), B["thigh"])
        an = _step(kn, _dir_down(s), B["shin"])
        # toe vector: the shin direction turned 90 degrees counter-clockwise (foot flat, pointing forward when standing),
        # then plantar-flexed (turned clockwise toward the shin) by `toes`
        sx, sy = _dir_down(s)
        fx, fy = -sy, sx
        c, sn = math.cos(math.radians(p["toes"])), math.sin(math.radians(p["toes"]))
        fx, fy = fx * c + fy * sn, -fx * sn + fy * c
        J["hp" + side], J["kn" + side], J["an" + side], J["to" + side] = hp, kn, an, _step(an, (fx, fy), B["foot"])
    return J


def build_tracks(keys: list[tuple[int, Pose]], frames: int, *, view: str = "side") -> dict[str, Any]:
    """Tracks (the same format mocap export writes) from eased angle keyframes. Only the side view is authored."""
    if view != "side":
        raise ValueError("authored motions are side-view only")
    if keys[0][0] != 0 or keys[-1][0] != frames - 1:
        raise ValueError("keys must start at frame 0 and end at the last frame")
    out: dict[str, list[list[float]]] = {n: [] for n in mt.STANDARD_JOINTS}
    for f in range(frames):
        for name, pt in pose_to_joints(pose_at(keys, f)).items():
            out[name].append([round(pt[0], 4), round(pt[1], 4)])
    return {"fps": mt.FPS, "view": view, "frames": frames, "leg": 1.0, "joints": out, "source": AUTHORED_SOURCE}


# ------------------------------------------------------------------------- the flight motions
def _p(**kw) -> Pose:
    q = json.loads(json.dumps(STAND))
    q.update({k: v for k, v in kw.items()})
    return q


CRUISE_ALT = 2.2   # hips altitude in flight, leg lengths above standing
CRUISE = _p(hips=[0, CRUISE_ALT], torso=80, head=70, armR=[-100, -102], armL=[-96, -98], legR=[80, 86], legL=[74, 82], toes=40)
CROUCH = _p(hips=[0, -0.38], torso=28, head=10, armR=[48, 54], armL=[44, 50], legR=[-62, 24], legL=[-58, 22], toes=0)

TAKEOFF = [
    (0, STAND),
    (11, CROUCH),                                                                                                  # crouch
    (18, _p(hips=[0, -0.44], torso=34, head=14, armR=[62, 66], armL=[58, 62], legR=[-66, 28], legL=[-62, 26])),     # anticipation: lower, arms back
    (28, _p(hips=[0, 0.7], torso=34, head=26, armR=[-118, -126], armL=[-114, -122], legR=[6, 2], legL=[2, 0], toes=40)),   # launch: leaves the ground
    (42, _p(hips=[0, 1.5], torso=62, head=50, armR=[-104, -108], armL=[-100, -104], legR=[46, 58], legL=[40, 54], toes=40)),
    (59, CRUISE),                                                                                                  # pitched over, level flight
]
CRUISE_LOOP = [
    (0, CRUISE),
    (11, _p(hips=[0, CRUISE_ALT + 0.06], torso=78, head=69, armR=[-106, -104], armL=[-102, -100], legR=[70, 82], legL=[84, 90], toes=40)),
    (22, _p(hips=[0, CRUISE_ALT], torso=81, head=71, armR=[-98, -100], armL=[-94, -96], legR=[84, 90], legL=[70, 80], toes=40)),
    (33, _p(hips=[0, CRUISE_ALT - 0.05], torso=79, head=70, armR=[-104, -106], armL=[-100, -102], legR=[72, 83], legL=[82, 88], toes=40)),
    (44, CRUISE),
]
LANDING = [
    (0, CRUISE),
    (14, _p(hips=[0, 1.5], torso=46, head=24, armR=[-62, -72], armL=[-58, -68], legR=[34, 44], legL=[28, 38], toes=30)),   # pitch up, swing the legs down
    (28, _p(hips=[0, 0.5], torso=14, head=6, armR=[24, 30], armL=[20, 26], legR=[-12, 6], legL=[-8, 4], toes=10)),        # reach for the ground, arms out for balance
    (38, _p(hips=[0, -0.4], torso=28, head=14, armR=[-30, -40], armL=[-26, -36], legR=[-62, 24], legL=[-58, 22], toes=0)),  # touchdown: knees absorb
    (50, _p(hips=[0, -0.1], torso=9, head=4, armR=[-10, -16], armL=[-8, -14], legR=[-14, 8], legL=[-12, 6])),              # rise
    (59, STAND),
]

FLIGHT = {
    "fly_takeoff": (TAKEOFF, 60, "action", "crouches, launches off the ground and pitches over into level flight (authored)", False),
    "fly_cruise": (CRUISE_LOOP, 45, "action", "level flight, arms forward, legs trailing, with a gentle sway (authored loop)", True),
    "fly_land": (LANDING, 60, "action", "pitches upright, reaches for the ground, lands in a crouch and stands (authored)", False),
}


FLIGHT_TAGS = {
    "fly_takeoff": ["fly", "flight", "takeoff", "launch", "superhero", "hanuman", "sky", "lift_off"],
    "fly_cruise": ["fly", "flight", "cruise", "glide", "superhero", "hanuman", "sky", "soar", "loop"],
    "fly_land": ["fly", "flight", "land", "landing", "touchdown", "superhero", "hanuman", "descend"],
}


def build_flight_motions(library: Path = mt.LIBRARY_DIR) -> list[dict[str, Any]]:
    entries = []
    for name, (keys, frames, category, desc, loop) in FLIGHT.items():
        tracks = {"side": build_tracks(keys, frames)}
        entries.append(mt.add_authored_motion(name, tracks, category=category, description=desc, loop=loop, airborne=True,
                                              tags=FLIGHT_TAGS[name], source=AUTHORED_SOURCE, license=AUTHORED_LICENSE, library=library))
    return entries


def _main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="authored_motion")
    ap.add_argument("cmd", choices=["build"])
    ap.parse_args(argv)
    for e in build_flight_motions():
        print(f"{e['name']}: {e['frames']} frames, loop_error {e['loop_error']}, airborne {e['airborne']}")
    return 0


if __name__ == "__main__":
    sys.exit(_main())
