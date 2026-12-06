"""Motion library: mocap clips stored once as character-independent 2D joint tracks.

A motion is a set of per-frame joint positions on a standard 17-joint humanoid skeleton, in one view
("side": performer's forward is screen-right, "front": performer's right is screen-right), at 30 fps, never
decimated, y UP, hips at the origin, in units of the performer's leg length. Any character drawn on the standard
skeleton (a stickman, painted SVG parts) plays any motion: the player only takes ANGLES from the tracks.

Library layout (repo root):  motion_library/catalog.json  +  motion_library/tracks/<name>.<view>.json

CLI:
    python -m tools.graphics.mocap_tracks add walk path/to/02_01.bvh --start 0.2 --end 3.0 \
        --category locomotion --source "CMU 02_01" --description "walks"
    python -m tools.graphics.mocap_tracks list
    python -m tools.graphics.mocap_tracks find "sneak past a guard"     # ranked search over names, tags, descriptions
    python -m tools.graphics.mocap_tracks build                          # rebuild from motion_library/manifest.json
    python -m tools.graphics.mocap_tracks validate
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path
from typing import Any

import numpy as np

from tools.graphics.bvh import fk, parse_bvh

LIBRARY_DIR = Path(__file__).resolve().parents[2] / "motion_library"
VIEWS = ("side", "front")
FPS = 30
DEFAULT_BVH_DIR = Path(__file__).resolve().parents[2] / "ink-theater" / "mocap" / "bvh"
LICENSE_CMU = "CMU Graphics Lab Motion Capture Database: free for all uses (mocap.cs.cmu.edu)"

# joint name in the BVH (CMU skeleton naming) -> standard skeleton name used by the tracks and the player
JOINTS = {
    "Hips": "hips", "Neck": "neck", "Head": "head",
    "RightArm": "shR", "RightForeArm": "elR", "RightHand": "wrR",
    "LeftArm": "shL", "LeftForeArm": "elL", "LeftHand": "wrL",
    "RightUpLeg": "hpR", "RightLeg": "knR", "RightFoot": "anR", "RightToeBase": "toR",
    "LeftUpLeg": "hpL", "LeftLeg": "knL", "LeftFoot": "anL", "LeftToeBase": "toL",
}
STANDARD_JOINTS = tuple(JOINTS.values())


def _unit(v: np.ndarray) -> np.ndarray:
    n = float(np.linalg.norm(v))
    return v / n if n > 1e-9 else v


WORLD_UP = np.array([0.0, 1.0, 0.0])   # CMU BVH files are Y-up


def bvh_to_tracks(path: str | Path, *, start: float = 0.0, end: float | None = None, fps: int = FPS,
                  view: str = "side", in_place: bool = True, world_up: bool = False) -> dict[str, Any]:
    """Return {"fps", "view", "frames", "leg", "joints": {name: [[x, y], ...]}, "source"}; y is UP.

    By default "up" and the hip height reference come from the first frame's pose (right for clips that start standing).
    `world_up=True` uses the file's own Y axis for "up" and the 90th-percentile hip height as the reference, which is
    right for clips that START in a crouch or a lean (sprint starts, dives): otherwise the whole figure is tilted and
    lifted by that first pose.
    """
    if view not in VIEWS:
        raise ValueError(f"view must be one of {VIEWS}")
    joints, order, data, ft = parse_bvh(path)
    absent = [n for n in JOINTS if n not in joints]
    if absent:
        raise ValueError(f"BVH has no joint '{absent[0]}': the retarget expects the CMU skeleton naming")
    step = max(1, round(1.0 / (fps * ft)))
    i0 = max(1, int(start / ft))  # CMU frame 0 is a T-pose calibration frame, not part of the performance
    i1 = len(data) if end is None else min(len(data), int(end / ft))
    rows = data[i0:i1:step]
    if len(rows) < 2:
        raise ValueError("clip window is empty")
    p0 = fk(joints, order, rows[0])
    up = WORLD_UP if world_up else _unit(p0["Neck"] - p0["Hips"])
    leg = float(np.linalg.norm(p0["RightLeg"] - p0["RightUpLeg"]) + np.linalg.norm(p0["RightFoot"] - p0["RightLeg"]))
    out: dict[str, list[list[float]]] = {n: [] for n in STANDARD_JOINTS}
    hips0 = None
    prev_f = None
    hip_ref = float(np.percentile([float(fk(joints, order, row)["Hips"] @ up) for row in rows], 90)) if world_up else None
    for row in rows:
        W = fk(joints, order, row)
        r_h = W["RightUpLeg"] - W["LeftUpLeg"]
        r_h = _unit(r_h - (r_h @ up) * up)
        f_h = _unit(np.cross(up, r_h))
        if prev_f is not None and float(f_h @ prev_f) < 0:  # keep the heading axis continuous across frames
            f_h, r_h = -f_h, -r_h
        prev_f = f_h
        hips = W["Hips"]
        if hips0 is None:
            hips0 = hips.copy()
        bob = float(hips @ up - hip_ref) if world_up else float((hips - hips0) @ up)  # vertical bob of the hips, kept even when travel is dropped
        for bvh_name, name in JOINTS.items():
            if name == "hips":
                p = np.zeros(3) if in_place else (hips - hips0)
                x = 0.0 if in_place else float(p @ (f_h if view == "side" else r_h))
                out[name].append([round(x / leg, 4), round(bob / leg, 4)])
                continue
            p = W[bvh_name] - hips
            x = float(p @ (f_h if view == "side" else r_h))
            out[name].append([round(x / leg, 4), round((float(p @ up) + bob) / leg, 4)])
    return {"fps": fps, "view": view, "frames": len(rows), "leg": 1.0, "joints": out, "source": Path(path).name}


def travel_speed(path: str | Path, *, start: float, end: float | None = None, fps: int = FPS, world_up: bool = False) -> float:
    """Signed speed of the performer's hips across the ground along their facing direction, in leg lengths per second.

    Positive = moving forward (in the `side` view: screen-right), negative = moving backward, near zero = on the spot.
    The tracks are stored in place; a scene scrolls the ground by this speed (times the character's leg length in px),
    in the opposite direction to the travel, so the feet do not skate.
    """
    joints, order, data, ft = parse_bvh(path)
    step = max(1, round(1.0 / (fps * ft)))
    i0 = max(1, int(start / ft))
    rows = data[i0:(len(data) if end is None else min(len(data), int(end / ft))):step]
    if len(rows) < 2:
        raise ValueError("clip window is empty")
    a, b = fk(joints, order, rows[0]), fk(joints, order, rows[-1])
    up = WORLD_UP if world_up else _unit(a["Neck"] - a["Hips"])
    r = a["RightUpLeg"] - a["LeftUpLeg"]
    r = _unit(r - (r @ up) * up)
    facing = _unit(np.cross(up, r))
    leg = float(np.linalg.norm(a["RightLeg"] - a["RightUpLeg"]) + np.linalg.norm(a["RightFoot"] - a["RightLeg"]))
    d = b["Hips"] - a["Hips"]
    return round(float(d @ facing) / leg / ((len(rows) - 1) / fps), 3)


def loop_error(tracks: dict[str, Any]) -> float:
    """Pose difference between the last and the first frame (leg lengths, mean per joint). Small means it loops cleanly."""
    j = tracks["joints"]
    d = [np.hypot(j[n][-1][0] - j[n][0][0], j[n][-1][1] - j[n][0][1]) for n in j if n != "hips"]
    return round(float(np.mean(d)), 4)


def find_loop(bvh: str | Path, *, start: float, end: float, min_seconds: float, max_seconds: float, view: str = "side",
              min_motion: float = 0.0, world_up: bool = False) -> tuple[float, float]:
    """Best repeating window inside [start, end]: the pair of frames whose poses and velocities match most closely.

    Returns (loop_start, loop_end) in seconds of the source clip. Use for cyclic motions such as walking.
    `min_motion` (leg lengths; try 0.12 for walks and runs) rejects windows where the body hardly moves: without it a still
    stretch at the start of a clip "loops" perfectly and the search returns a standing pose instead of a stride.
    """
    full = bvh_to_tracks(bvh, start=start, end=end, view=view, world_up=world_up)
    names = [n for n in full["joints"] if n != "hips"]
    P = np.array([[full["joints"][n][i] for n in names] for i in range(full["frames"])])
    n = full["frames"]
    lo, hi = max(2, int(min_seconds * FPS)), int(max_seconds * FPS)
    best: tuple[float, int, int] | None = None
    for i in range(n - lo):
        for j in range(i + lo, min(n - 1, i + hi + 1)):
            if min_motion and float(P[i:j + 1].std(axis=0).mean()) < min_motion:
                continue
            pose = float(np.linalg.norm(P[j] - P[i], axis=1).mean())
            vel = float(np.linalg.norm((P[j + 1] - P[j]) - (P[i + 1] - P[i]), axis=1).mean())
            score = pose + 0.5 * vel
            if best is None or score < best[0]:
                best = (score, i, j)
    if best is None:
        raise ValueError("clip is too short for the requested loop length")
    _, i, j = best
    return round(start + i / FPS, 3), round(start + j / FPS, 3)


# ---------------------------------------------------------------- library store
def _catalog_path(library: Path) -> Path:
    return library / "catalog.json"


def load_catalog(library: Path = LIBRARY_DIR) -> dict[str, Any]:
    p = _catalog_path(library)
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {"version": "1.0", "fps": FPS, "joints": list(STANDARD_JOINTS), "motions": []}


def add_motion(name: str, bvh: str | Path, *, start: float = 0.0, end: float | None = None, views: tuple[str, ...] = VIEWS,
               category: str = "action", description: str = "", source: str = "", license: str = LICENSE_CMU,
               loop: bool | None = None, loop_search: tuple[float, float] | None = None, airborne: bool = False,
               tags: list[str] | None = None, min_motion: float = 0.0, world_up: bool = False,
               library: Path = LIBRARY_DIR) -> dict[str, Any]:
    """Convert a BVH window into tracks for each view and register it in the catalog. Returns the catalog entry.

    `loop_search=(min_s, max_s)` first finds the best repeating window inside [start, end] (for cyclic motions).
    `airborne=True` marks motions where the feet leave the ground (jumps): a player must not plant the feet each frame.
    `tags` are search words (see find_motions): what the motion is, the mood it carries, the props or settings it fits.
    """
    if loop_search:
        start, end = find_loop(bvh, start=start, end=end if end is not None else 1e9, min_seconds=loop_search[0], max_seconds=loop_search[1],
                                  min_motion=min_motion, world_up=world_up)
    if not name.replace("_", "").isalnum():
        raise ValueError("motion name must be letters, digits and underscores")
    (library / "tracks").mkdir(parents=True, exist_ok=True)
    tracks_by_view = {v: bvh_to_tracks(bvh, start=start, end=end, view=v, world_up=world_up) for v in views}
    files = {}
    for v, t in tracks_by_view.items():
        rel = f"tracks/{name}.{v}.json"
        (library / rel).write_text(json.dumps(t, separators=(",", ":")), encoding="utf-8")
        files[v] = rel
    any_t = next(iter(tracks_by_view.values()))
    err = loop_error(any_t)
    entry = {
        "name": name, "category": category, "description": description or name, "source": source or Path(bvh).stem,
        "license": license, "fps": FPS, "frames": any_t["frames"], "duration_seconds": round(any_t["frames"] / FPS, 2),
        "window_seconds": [start, end], "in_place": True, "loop_error": err, "loopable": bool(loop if loop is not None else err < 0.06),
        "views": list(views), "tracks": files, "airborne": bool(airborne), "tags": _clean_tags(tags),
        "travel_speed": travel_speed(bvh, start=start, end=end, world_up=world_up),   # leg lengths per second across the ground (scroll the scene at this)
    }
    cat = load_catalog(library)
    cat["motions"] = [m for m in cat["motions"] if m["name"] != name] + [entry]
    cat["motions"].sort(key=lambda m: m["name"])
    _catalog_path(library).write_text(json.dumps(cat, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return entry


def remove_motion(name: str, library: Path = LIBRARY_DIR) -> bool:
    """Delete a motion's tracks and catalog entry. Returns False if it was not in the catalog."""
    cat = load_catalog(library)
    entry = next((m for m in cat["motions"] if m["name"] == name), None)
    if entry is None:
        return False
    for rel in entry.get("tracks", {}).values():
        (library / rel).unlink(missing_ok=True)
    cat["motions"] = [m for m in cat["motions"] if m["name"] != name]
    _catalog_path(library).write_text(json.dumps(cat, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return True


def add_authored_motion(name: str, tracks_by_view: dict[str, dict[str, Any]], *, category: str = "action", description: str = "",
                        source: str = "authored", license: str = "MIT: authored in this repository, not captured data",
                        loop: bool | None = None, airborne: bool = False, tags: list[str] | None = None,
                        library: Path = LIBRARY_DIR) -> dict[str, Any]:
    """Register motions that were built from keyframes instead of captured (see tools/graphics/authored_motion.py).

    The tracks must already be in the standard format. They are labelled with their real source and licence, and
    travel_speed is 0 (authored motions stay on the spot; the scene decides how fast the world moves).
    """
    if not name.replace("_", "").isalnum():
        raise ValueError("motion name must be letters, digits and underscores")
    (library / "tracks").mkdir(parents=True, exist_ok=True)
    files = {}
    for v, t in tracks_by_view.items():
        if v not in VIEWS or t.get("view") != v or set(t["joints"]) != set(STANDARD_JOINTS):
            raise ValueError(f"tracks for view '{v}' are not in the standard format")
        rel = f"tracks/{name}.{v}.json"
        (library / rel).write_text(json.dumps(t, separators=(",", ":")), encoding="utf-8")
        files[v] = rel
    any_t = next(iter(tracks_by_view.values()))
    err = loop_error(any_t)
    entry = {
        "name": name, "category": category, "description": description or name, "source": source, "license": license,
        "fps": FPS, "frames": any_t["frames"], "duration_seconds": round(any_t["frames"] / FPS, 2),
        "window_seconds": [None, None], "in_place": True, "loop_error": err,
        "loopable": bool(loop if loop is not None else err < 0.06), "views": list(tracks_by_view), "tracks": files,
        "airborne": bool(airborne), "travel_speed": 0.0, "tags": _clean_tags(tags),
    }
    cat = load_catalog(library)
    cat["motions"] = [m for m in cat["motions"] if m["name"] != name] + [entry]
    cat["motions"].sort(key=lambda m: m["name"])
    _catalog_path(library).write_text(json.dumps(cat, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return entry


def _clean_tags(tags: list[str] | None) -> list[str]:
    return sorted({t.strip().lower().replace(" ", "_") for t in (tags or []) if t and t.strip()})


def set_metadata(name: str, *, tags: list[str] | None = None, description: str | None = None, category: str | None = None,
                 library: Path = LIBRARY_DIR) -> dict[str, Any]:
    """Edit a motion's search metadata (tags, description, category) without touching its tracks."""
    cat = load_catalog(library)
    entry = next((m for m in cat["motions"] if m["name"] == name), None)
    if entry is None:
        raise KeyError(f"unknown motion '{name}'")
    if tags is not None:
        entry["tags"] = _clean_tags(tags)
    if description is not None:
        entry["description"] = description
    if category is not None:
        entry["category"] = category
    _catalog_path(library).write_text(json.dumps(cat, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return entry


_STOP = {"a", "an", "the", "to", "and", "of", "in", "on", "with", "for", "his", "her", "their", "he", "she", "it", "is", "at", "up", "down", "then", "from", "into"}
_SYNONYMS = {  # query word -> library words it should also reach
    "sprint": ["run"], "jog": ["run"], "dash": ["run"], "stroll": ["walk"], "march": ["march", "walk"], "leap": ["jump"], "hop": ["jump"],
    "tiptoe": ["sneak"], "creep": ["sneak"], "stalk": ["sneak"], "sneaky": ["sneak"], "fight": ["combat", "punch", "kick"], "hit": ["punch"],
    "strike": ["punch"], "attack": ["combat", "punch"], "greet": ["wave"], "hello": ["wave"], "goodbye": ["wave"], "seat": ["sit"], "seated": ["sit"],
    "rise": ["stand"], "fall": ["lie"], "sleep": ["lie"], "lay": ["lie"], "toss": ["throw"], "hurl": ["throw"], "lift": ["pick"], "grab": ["pick"],
    "sad": ["mope"], "tired": ["mope"], "scared": ["duck", "sneak"], "hide": ["duck", "sneak"], "fly": ["flight"], "flying": ["flight"],
    "boogie": ["dance"], "ladder": ["climb"], "stairs": ["climb"], "drunk": ["drunk"], "old": ["old_man"], "elderly": ["old_man"], "zombies": ["zombie"],
}


def _stem(w: str) -> str:
    for suf in ("ing", "ed", "es", "s"):
        if w.endswith(suf) and len(w) - len(suf) >= 3:
            root = w[: -len(suf)]
            if suf in ("ing", "ed") and root[-1] == root[-2] and root[-1] not in "lsz":
                root = root[:-1]                      # running -> run, stopped -> stop, but kissing keeps "kiss"
            return root
    return w


def _words(text: str) -> list[str]:
    return [_stem(w) for w in "".join(c if c.isalnum() or c == "_" else " " for c in text.lower()).split() if w not in _STOP]


def find_motions(query: str, *, limit: int = 8, category: str | None = None, view: str | None = None, loopable: bool | None = None,
                 library: Path = LIBRARY_DIR) -> list[dict[str, Any]]:
    """Rank library motions against a plain-language phrase ("angry shout", "sneak past a guard", "sit down on a chair").

    Matches the name (weight 4) and tags (3) most, then the category (1.5) and the description (1); a motion that matches every
    query word gets a bonus. Words are stemmed and a few synonyms are expanded. Deterministic; no model involved.
    Returns [{name, score, matched, ...the catalog fields an agent needs}] best first, only motions with a score above zero.
    """
    q = _words(query)
    wanted = [(w, {w, *_words(" ".join(_SYNONYMS.get(w, [])))}) for w in dict.fromkeys(q)]
    out = []
    for m in load_catalog(library)["motions"]:
        if (category and m["category"] != category) or (view and view not in m["views"]) or (loopable is not None and m["loopable"] != loopable):
            continue
        name_w, tag_w = set(_words(m["name"].replace("_", " "))), {x for t in m.get("tags", []) for x in _words(t.replace("_", " "))} | set(m.get("tags", []))
        desc_w, cat_w = set(_words(m["description"])), set(_words(m["category"]))
        score, hit, matched_name = 0.0, 0, set()
        for w, alts in wanted:
            matched_name |= alts & name_w
            best = max((4 if alts & name_w else 0, 3 if alts & tag_w else 0, 1.5 if alts & cat_w else 0, 1 if alts & desc_w else 0))
            if best:
                score, hit = score + best, hit + 1
        if hit and hit == len(wanted):
            score += 2
        if score > 0:
            score -= 0.25 * len(name_w - matched_name)      # "sneak" beats "run_to_sneak" for the phrase "sneak past a guard"
        if score > 0:
            out.append({"name": m["name"], "score": round(score, 2), "category": m["category"], "description": m["description"],
                        "tags": m.get("tags", []), "duration_seconds": m["duration_seconds"], "loopable": m["loopable"],
                        "airborne": m.get("airborne", False), "travel_speed": m.get("travel_speed", 0.0), "views": m["views"]})
    out.sort(key=lambda r: (-r["score"], r["name"]))
    return out[:limit]


ONE_SHOT_CATEGORIES = {"action", "sport", "combat", "gesture", "dance"}


def build_from_manifest(manifest: Path, bvh_dir: Path, *, library: Path = LIBRARY_DIR, only: list[str] | None = None) -> list[str]:
    """(Re)build motions from a manifest: {"motions": [{name, bvh, start, end, loop_search, category, description, tags, airborne, source}],
    "retag": {existing name: {tags, description?, category?}}}. A clip whose BVH is not on disk is skipped and reported.

    This keeps the library reproducible: the manifest says which CMU clip and window each motion came from."""
    spec = json.loads(Path(manifest).read_text(encoding="utf-8"))
    report: list[str] = []
    for m in spec.get("motions", []):
        if only and m["name"] not in only:
            continue
        f = Path(bvh_dir) / f"{m['bvh']}.bvh"
        if not f.is_file():
            report.append(f"{m['name']}: SKIPPED, {f} not found")
            continue
        loop = m.get("loop")
        if loop is None and m.get("category", "action") in ONE_SHOT_CATEGORIES:
            loop = False                      # a stand-to-stand pose match must not make a one-shot action look repeatable
        kw = dict(views=tuple(m.get("views", ["side"])), category=m.get("category", "action"), description=m.get("description", ""),
                  source=f"CMU {m['bvh']}", airborne=bool(m.get("airborne", False)), tags=m.get("tags"),
                  world_up=bool(m.get("world_up", False)), library=library)
        try:
            e = add_motion(m["name"], f, start=m.get("start", 0.0), end=m.get("end"), loop=loop,
                           loop_search=tuple(m["loop_search"]) if m.get("loop_search") else None, min_motion=m.get("min_motion", 0.0), **kw)
        except ValueError as exc:
            if not m.get("loop_search"):
                raise
            report.append(f"{m['name']}: no repeating stride found ({exc}); added as a plain non-looping window")
            e = add_motion(m["name"], f, start=m.get("start", 0.0), end=m.get("end") or m.get("start", 0.0) + 8.0, loop=False, **kw)
        report.append(f"{e['name']}: {e['frames']} frames, loop_error {e['loop_error']}, travel {e['travel_speed']}")
    for name, meta in spec.get("retag", {}).items():
        if not only or name in only:
            set_metadata(name, tags=meta.get("tags"), description=meta.get("description"), category=meta.get("category"), library=library)
    return report


def validate_library(library: Path = LIBRARY_DIR) -> list[str]:
    """Return a list of problems (empty means the library is consistent)."""
    problems: list[str] = []
    cat = load_catalog(library)
    seen = set()
    for m in cat["motions"]:
        n = m.get("name", "?")
        if n in seen:
            problems.append(f"{n}: duplicate name")
        seen.add(n)
        for key in ("category", "description", "source", "license", "frames", "views", "tracks", "tags"):
            if not m.get(key):
                problems.append(f"{n}: missing '{key}'")
        for v in m.get("views", []):
            rel = m.get("tracks", {}).get(v)
            f = library / rel if rel else None
            if not f or not f.is_file():
                problems.append(f"{n}: missing tracks file for view '{v}'")
                continue
            t = json.loads(f.read_text(encoding="utf-8"))
            if t.get("view") != v or t.get("fps") != FPS or t.get("frames") != m.get("frames"):
                problems.append(f"{n}/{v}: tracks header disagrees with the catalog")
            if set(t.get("joints", {})) != set(STANDARD_JOINTS):
                problems.append(f"{n}/{v}: joints are not the standard skeleton")
            elif any(len(series) != t["frames"] for series in t["joints"].values()):
                problems.append(f"{n}/{v}: a joint track has the wrong frame count")
    return problems


def stage_tracks(names: list[str], public_dir: str | Path, *, views: tuple[str, ...] = ("side",), library: Path = LIBRARY_DIR) -> list[str]:
    """Copy chosen motions into `<public_dir>/tracks/` so a Remotion project can staticFile() them. Returns the relative paths.

    Also writes `<public_dir>/tracks/catalog.json` ({name: {frames, duration_seconds, loopable, travel_speed, views}})."""
    cat = {m["name"]: m for m in load_catalog(library)["motions"]}
    dest = Path(public_dir) / "tracks"
    dest.mkdir(parents=True, exist_ok=True)
    staged = []
    meta_path = dest / "catalog.json"          # per-project subset: what a scene needs to know about each staged motion
    meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.exists() else {}
    for n in names:
        if n not in cat:
            raise KeyError(f"unknown motion '{n}'; available: {', '.join(sorted(cat))}")
        for v in views:
            rel = cat[n]["tracks"].get(v)
            if not rel:
                raise KeyError(f"motion '{n}' has no '{v}' view (has: {', '.join(cat[n]['views'])})")
            shutil.copy2(library / rel, dest / Path(rel).name)
            staged.append(f"tracks/{Path(rel).name}")
        m = cat[n]
        meta[n] = {k: m.get(k) for k in ("frames", "duration_seconds", "loopable", "travel_speed", "airborne", "views")}
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return staged


def _main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="mocap_tracks")
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("add")
    a.add_argument("name"); a.add_argument("bvh")
    a.add_argument("--start", type=float, default=0.0); a.add_argument("--end", type=float, default=None)
    a.add_argument("--views", default=",".join(VIEWS)); a.add_argument("--category", default="action")
    a.add_argument("--description", default=""); a.add_argument("--source", default="")
    a.add_argument("--loop", choices=["yes", "no", "auto"], default="auto")
    a.add_argument("--airborne", action="store_true", help="the feet leave the ground (jump): players must not plant the feet")
    a.add_argument("--loop-search", default="", help="MIN,MAX seconds: cut the best repeating window out of [start, end]")
    a.add_argument("--tags", default="", help="comma-separated search tags")
    f = sub.add_parser("find"); f.add_argument("query"); f.add_argument("--limit", type=int, default=8)
    b = sub.add_parser("build", help="build motions from motion_library/manifest.json")
    b.add_argument("--manifest", default=str(LIBRARY_DIR / "manifest.json")); b.add_argument("--bvh-dir", default=str(DEFAULT_BVH_DIR))
    b.add_argument("--only", default="", help="comma-separated motion names")
    r = sub.add_parser("remove"); r.add_argument("name")
    sub.add_parser("list"); sub.add_parser("validate")
    args = ap.parse_args(argv)
    if args.cmd == "add":
        e = add_motion(args.name, args.bvh, start=args.start, end=args.end, views=tuple(args.views.split(",")), category=args.category,
                       description=args.description, source=args.source, loop=None if args.loop == "auto" else args.loop == "yes",
                       loop_search=tuple(float(x) for x in args.loop_search.split(",")) if args.loop_search else None, airborne=args.airborne,
                       tags=[t for t in args.tags.split(",") if t])
        print(f"added {e['name']}: {e['frames']} frames, views {e['views']}, loop_error {e['loop_error']}")
    elif args.cmd == "find":
        for r in find_motions(args.query, limit=args.limit):
            print(f"{r['score']:5.1f}  {r['name']:22s} {r['category']:12s} {r['duration_seconds']:5.2f}s loop={r['loopable']}  {r['description']}")
    elif args.cmd == "build":
        print("\n".join(build_from_manifest(Path(args.manifest), Path(args.bvh_dir), only=[x for x in args.only.split(",") if x] or None)))
    elif args.cmd == "remove":
        print("removed" if remove_motion(args.name) else "no such motion")
    elif args.cmd == "list":
        for m in load_catalog()["motions"]:
            print(f"{m['name']:22s} {m['category']:12s} {m['duration_seconds']:5.2f}s  loop={m['loopable']}  views={','.join(m['views'])}  {m['description']}")
    else:
        problems = validate_library()
        print("\n".join(problems) or "library OK")
        return 1 if problems else 0
    return 0


if __name__ == "__main__":
    sys.exit(_main())
