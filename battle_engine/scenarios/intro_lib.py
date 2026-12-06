"""Shared building blocks for the Mahabharat day intros (make_intro_dayN.py).  Everything a new day should NOT have to rewrite:
voiced timing from the TTS wavs, tempo matching to the main narration pace, formation shrink/shift, hero tags, callout runs,
the audio block with the approved mix, and the final write.  The per-day script only holds that day's story.

    from intro_lib import *
    N = Narration("intro_lines_dayN.json", "projects/pixel-mahabharat-dayN-intro/vo_hi1", drop=["g1"], short_drop=["i08"])
    N.at("b3", "भीम"), N.LS["cta"], N.LD["cta"], N.voiced_t(...)
Decisions locked on Day 2 (user-approved) live here as defaults; override per day only on purpose.
"""
import copy, json, os, wave
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
SHORT = os.environ.get("SHORT") == "1"          # SHORT=1: no night scene; battle, then the call to action

# ------------------------------------------------------------------ look defaults (Day 1/2 approved)
PANDAVA_COL = dict(c=[255, 140, 30], hi=[255, 196, 110])      # saffron
KAURAVA_COL = dict(c=[236, 230, 208], hi=[255, 253, 240])     # ivory
TIERS = {"regular": {"shape": "pixel", "size": 1.2}, "super": {"shape": "chariot", "glow": 9},
         "prime": {"shape": "disc", "r": 2.3, "glow": 6}, "minor": {"shape": "disc", "r": 1.7, "glow": 4.5}}
LAYOUT = {"x0": 6, "x1": 174, "y0": 14, "y1": 310, "spacing": 1.15, "heroClear": 3.3, "unit": 0.5, "dot": True}
TILT = {"from": 62, "t0": 0.4, "t1": 6.8, "zoom": 1.3}      # opening camera behind the Pandavas, tilted back, rising to top-down (Remotion)
COUNTS_Y, CAP_DY = [296, 23], 16                              # soldier counts in from the board edges; captions nudged
FORM_SCALE, FORM_SHIFT = 0.846, 10                            # both formations ~15% smaller and 10 units closer to the middle
MIX = {"duck_threshold": 0.05, "duck_ratio": 3, "bed_gain": 0.7, "voice_gain": 1.9, "loudness": -16}   # music ~5 dB under voice, medium ducking
RATE = 10.3                                                   # characters/second of the Day 1 narration; new lines are tempo-matched to it
VOICE = {"narrator": {"voice": "Charon", "style": "Grave, epic storyteller; measured and warm."}}
# pauses after each line (seconds, added to GAP); unknown ids get 0
DEFAULT_PAUSE = {"i01": 0.4, "g1": 0.8, "c1": 1.0, "c2": 0.5, "b1": 1.4, "b2": 0.3, "b2b": 0.3, "b3": 0.3, "b4": 0.1, "i07": 1.2, "i08": 0.9}
# these line ids are tempo-matched to RATE automatically when their wav exists (b1, i07, c2, cta keep tempo 1.0 / the dict given)
AUTO_TEMPO = ("i01", "g1", "c1", "b2", "b2b", "b3", "b4", "i08")

def load_base():
    return json.load(open(HERE / "kurukshetra_day1.json"))

def army_colours(S):
    S["armies"][0].update(PANDAVA_COL); S["armies"][1].update(KAURAVA_COL)


class Narration:
    """Timing of the narration lines, from the TTS wavs in vo_dir.  `lines` is the day's intro_lines json.
    LS/LD/TXT: start, duration (tempo applied) and text per line id.  at(id, phrase) = when that phrase is spoken."""
    def __init__(self, lines, vo_dir, drop=(), short_drop=(), pause=None, gap=0.6, start=0.8, auto=AUTO_TEMPO, rate=RATE, tempo=None):
        self.VO = ROOT / vo_dir
        V = json.load(open(HERE / lines)) if isinstance(lines, (str, Path)) else list(lines)
        V = [l for l in V if l["id"] not in drop]
        if SHORT: V = [l for l in V if l["id"] not in short_drop]
        self.V = V
        self.TEMPO = {l["id"]: 1.0 for l in V}; self.TEMPO.update(tempo or {})
        for l in V:
            wf = self.VO / f"t_{l['id']}.wav"
            if l["id"] in auto and wf.exists():
                w = wave.open(str(wf))
                self.TEMPO[l["id"]] = round(min(1.25, max(0.85, rate * (w.getnframes() / w.getframerate()) / len(l["text"]))), 3)
        pause = {**DEFAULT_PAUSE, **(pause or {})}
        self.LS, self.LD, self.TXT = {}, {}, {}
        cur = start
        for l in V:
            wf = self.VO / f"t_{l['id']}.wav"
            if wf.exists(): w = wave.open(str(wf)); d = w.getnframes() / w.getframerate() / self.TEMPO[l["id"]]
            else: d = 10.0
            self.LS[l["id"]], self.LD[l["id"]], self.TXT[l["id"]] = cur, d, l["text"]
            cur += d + gap + pause.get(l["id"], 0)
        self._cv = {}

    def _loud(self, lid):
        f = self.VO / f"t_{lid}.wav.f.wav"
        if not f.exists(): return None
        w = wave.open(str(f)); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(float) / 32768
        h = int(sr * 0.01); n = len(x) // h
        return np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1))

    def voiced_t(self, lid, frac):
        """time within line lid at which `frac` of its voiced speech has been spoken (pauses do not count)"""
        if lid not in self._cv:
            r = self._loud(lid)
            if r is None: self._cv[lid] = None
            else:
                r = np.convolve(r, np.ones(3) / 3, "same")
                self._cv[lid] = np.concatenate([[0], np.cumsum(r > 0.12 * np.percentile(r, 95))]) * 0.01
        cv = self._cv[lid]
        if cv is None or cv[-1] <= 0: return self.LD[lid] * frac
        return float(np.searchsorted(cv, frac * cv[-1]) * 0.01)

    def at(self, lid, sub, nth=0, end=False):
        """time of a phrase inside narration line lid (proportional to its characters, over voiced speech only)"""
        if lid not in self.TXT: return 0.0
        txt = self.TXT[lid]; k = -1
        for _ in range(nth + 1): k = txt.index(sub, k + 1)
        pos = k + (len(sub) if end else 0)
        return round(self.LS[lid] + self.voiced_t(lid, pos / len(txt)), 2)

    def word_times(self, lid, text, t0):
        """[word, start, end] per word, from the loudness of the finished line (for the Remotion subtitles)"""
        ws = text.split(); r = self._loud(lid)
        if r is None: return []
        r = np.convolve(r, np.ones(3) / 3, "same"); on = r > 0.12 * np.percentile(r, 95)
        cv = np.concatenate([[0], np.cumsum(on)]) * 0.01; tot = cv[-1]
        L = np.array([len(q) for q in ws], float); c = np.concatenate([[0], np.cumsum(L)]) / L.sum()
        a = lambda v: float(np.searchsorted(cv, v * tot) * 0.01)
        return [[q, round(t0 + a(c[i]), 2), round(t0 + a(c[i + 1]), 2)] for i, q in enumerate(ws)]

    def audio_lines(self, vo_subdir="vo_hi1", gain=None, tail=None):
        """the scenario's audio.lines for every narration line.  gain: {id: x}; tail: {id: [fraction, gain]}"""
        gain, tail = gain or {}, tail or {}
        return [dict(id=l["id"], kind="narration", who="narrator", t=round(self.LS[l["id"]], 2), max=round(self.LD[l["id"]], 1), text=l["text"],
                     style=l["style"], dir=vo_subdir, tempo=self.TEMPO[l["id"]], words=self.word_times(l["id"], l["text"], round(self.LS[l["id"]], 2)),
                     gain=gain.get(l["id"], 1.0), **({"tail": tail[l["id"]]} if l["id"] in tail else {})) for l in self.V]


# ------------------------------------------------------------------ formations
CX = 90.0
def mirror(pts): return [[2 * CX - x, y] for x, y in pts]

def shrink(S, heroes, fsc=FORM_SCALE, fshift=FORM_SHIFT, cen=None):
    """scale both formations (and the heroes in them) about their own centre and shift them toward the middle of the board"""
    cen = cen or {0: (90.0, 250.0), 1: (90.0, 80.0)}
    def tf_pt(army, x, y): cx, cy = cen[army]; return [round(cx + (x - cx) * fsc, 2), round(cy + (y - cy) * fsc + (-fshift if army == 0 else fshift), 2)]
    def tf_shape(army, sh):
        sh = copy.deepcopy(sh); ty = sh["type"]
        if ty == "union": sh["shapes"] = [tf_shape(army, q) for q in sh["shapes"]]; sh["bounds"] = [tf_pt(army, 90, sh["bounds"][0])[1], tf_pt(army, 90, sh["bounds"][1])[1]]
        elif ty == "polygon": sh["points"] = [tf_pt(army, x, y) for x, y in sh["points"]]
        elif ty == "ellipse": sh["center"] = tf_pt(army, *sh["center"]); sh["rx"] = round(sh["rx"] * fsc, 2); sh["ry"] = round(sh["ry"] * fsc, 2)
        elif ty == "rect": (sh["x0"], sh["y0"]), (sh["x1"], sh["y1"]) = tf_pt(army, sh["x0"], sh["y0"]), tf_pt(army, sh["x1"], sh["y1"])
        return sh
    for f in S["formations"]: f["shape"] = tf_shape(f["army"], f["shape"])
    for h in heroes: h["x"], h["y"] = tf_pt(h["army"], h["x"], h["y"])
    return tf_pt

def H(id, name, army, x, y, col, tier, la, **kw):
    return dict(id=id, name=name, army=army, x=x, y=y, col=col, tier=tier, labelAt=la, **kw)

def tag_all(heroes):
    """no stray big plates (the generals are called out by callouts); a small name tag follows every general"""
    for h in heroes: h["labelAt"] = h["labelTo"] = 99999; h["tag"] = True

# ------------------------------------------------------------------ callouts, strikes
def callout_run(t0, step, items, dy=14):
    """items: [(hero, text, colour)].  One callout per hero, `step` seconds apart: 'every super/prime pixel and his place in the formation'"""
    return [{"t": t0 + i * step, "dur": step, "hero": h, "text": txt, "col": col, "pulse": True, "dy": dy} for i, (h, txt, col) in enumerate(items)]

def strike(t, frm, to, impact, text, col, dur=2.4, big=False, push=None, fly=0.6):
    """a narrated major attack: the only things that get an effect.  impact in smash, cleave, thunder, slam, ricochet, crit, spear, parry, smite"""
    d = {"t": t, "from": frm, "to": to, "impact": impact, "text": text, "dur": dur, "fly": fly, "col": col}
    if big: d["big"] = True
    if push is not None: d["push"] = push
    return d

def slash_run(ca, cb, y_pass1=134, y_pass2=120, x0=50, x1=130, n=6):
    """n slash arcs, two passes through the enemy ranks (behind the commander) between ca and cb; pair with two `sweep` fights"""
    return [{"t": ca + (cb - ca) * i / n, "x": (x0 + (x1 - x0) * (i % 3) / 2.0) if i < 3 else (x1 - (x1 - x0) * (i % 3) / 2.0),
             "y": y_pass1 if i < 3 else y_pass2, "ang": (0.3 if i % 2 else -0.3), "sx": 1.4, "a": 0.95} for i in range(n)]

def sweeps(ca, cb, victim_army=1, y_pass1=134, y_pass2=120, x0=50, x1=130):
    mid = (ca + cb) / 2
    mk = lambda a, b, f, to: {"type": "sweep", "t0": a, "t1": b, "from": f, "to": to, "step": 0.04, "radius": 12, "max": 12, "victimArmy": victim_army}
    return [mk(ca, mid, [x0, y_pass1], [x1, y_pass1]), mk(mid, cb, [x1, y_pass2], [x0, y_pass2])]

# ------------------------------------------------------------------ audio
def audio_block(S, N, project, music, dur, short=SHORT, gain=None, tail=None, tempo=None, mix=None, tr=None, seed=7):
    """fills S['audio']: lines, music bed (user-supplied file), the approved mix, and the SFX track `tr` (a list of ops)"""
    A = S["audio"]
    A["dir"] = project
    A["voice_track"] = "voice_short.wav" if short else "voice_all.wav"; A["sfx_track"] = "short_sfx.wav" if short else "intro_sfx.wav"
    A["tempo"] = tempo or {"narration": 1.1, "dialogue": 1.0}
    A["voices"] = VOICE
    A["lines"] = N.audio_lines(gain=gain, tail=tail)
    A["music"] = {"file": music, "start": 0, "length": dur, "fade_in": 1.5, "fade_out_at": dur - 6, "fade_out": 5, "gain": 0.55}
    A["mix"] = {**MIX, **(mix or {})}
    A["sfx"] = {"seed": seed, "gain": 0.75, "track": tr or []}

BASE_SFX = [{"op": "arrows"}, {"op": "rally"}, {"op": "booms"}, {"op": "deaths"}, {"op": "strikes"}]
def conch_sfx(t): return [{"op": "conch", "t": t, "f": 196, "d": 3.4, "g": 0.9, "pan": -0.25}, {"op": "conch", "t": t + 0.3, "f": 262, "d": 3.2, "g": 0.8, "pan": 0.25}, {"op": "boom", "t": t + 0.4, "d": 2.5, "g": 0.9}]

def write(S, stem, short=SHORT):
    """writes scenarios/<stem>.json (or <stem>_short.json) and prints a one-line summary"""
    out = HERE / (f"{stem}_short.json" if short else f"{stem}.json")
    json.dump(S, open(out, "w"), ensure_ascii=False)
    print("wrote", out, "heroes", len(S["heroes"]), "dur", S["meta"]["duration"])
    return out
