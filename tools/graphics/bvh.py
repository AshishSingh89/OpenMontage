"""Minimal BVH (BioVision Hierarchy) motion-capture reader: parser and forward kinematics. numpy only.

Used to turn a mocap clip into joint positions. Nothing here is specific to any renderer.
"""
from __future__ import annotations

import math
from pathlib import Path

import numpy as np


def parse_bvh(path: str | Path):
    """Parse a BVH file -> (joints, order, motion rows, frame time).

    `joints[name]` = {parent, offset, channels, idx}; `order` lists joint names depth-first; `rows` is an
    (frames x channels) array; frame time is in seconds.
    """
    lines = Path(path).read_text().replace("\t", " ").splitlines()
    joints: dict[str, dict] = {}
    stack: list[str] = []
    order: list[str] = []
    i = 0
    while i < len(lines):
        t = lines[i].split()
        if t:
            if t[0] in ("ROOT", "JOINT"):
                joints[t[1]] = dict(parent=stack[-1] if stack else None, offset=None, channels=[], idx=0)
                order.append(t[1])
                stack.append(t[1])
            elif t[0] == "End":
                stack.append("__end__")
            elif t[0] == "OFFSET" and stack[-1] != "__end__":
                joints[stack[-1]]["offset"] = np.array(list(map(float, t[1:4])))
            elif t[0] == "CHANNELS":
                joints[stack[-1]]["channels"] = t[2:2 + int(t[1])]
            elif t[0] == "}":
                stack.pop()
            elif t[0] == "MOTION":
                i += 1
                break
        i += 1
    n = int(lines[i].split()[1])
    ft = float(lines[i + 1].split()[2])
    data = np.array([list(map(float, ln.split())) for ln in lines[i + 2:i + 2 + n] if ln.strip()])
    c = 0
    for name in order:
        joints[name]["idx"] = c
        c += len(joints[name]["channels"])
    return joints, order, data, ft


def _rot(axis: str, deg: float) -> np.ndarray:
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    return {"X": np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), "Y": np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]),
            "Z": np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])}[axis]


def fk(joints, order, row) -> dict[str, np.ndarray]:
    """Forward kinematics: world position of every joint for one motion row."""
    pos: dict[str, np.ndarray] = {}
    R: dict[str, np.ndarray] = {}
    for n in order:
        j = joints[n]
        ch = j["channels"]
        v = row[j["idx"]:j["idx"] + len(ch)]
        lp, lR = np.zeros(3), np.eye(3)
        for name, val in zip(ch, v):
            if name.endswith("position"):
                lp["XYZ".index(name[0])] = val
            else:
                lR = lR @ _rot(name[0], val)
        if j["parent"] is None:
            pos[n], R[n] = lp + j["offset"], lR
        else:
            p = j["parent"]
            pos[n] = pos[p] + R[p] @ j["offset"]
            R[n] = R[p] @ lR
    return pos
