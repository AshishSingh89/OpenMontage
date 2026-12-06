"""Builds mahabharat_intro.json (the ~2 minute introductory Day 1 video) from the Day 1 scenario.
   python3 battle_engine/scenarios/make_intro.py          # writes mahabharat_intro.json next to it
Times live in T (seconds); retime them from the measured narration, then rebuild."""
import copy, json, math
from pathlib import Path

HERE = Path(__file__).resolve().parent
base = json.load(open(HERE / "kurukshetra_day1.json"))
import wave
import os
SHORT = os.environ.get("SHORT") == "1"      # SHORT=1: no blessing/Yuyutsu and no night scene; battle, then the call to action
V = json.load(open(HERE / "intro_lines.json"))
if SHORT: V = [l for l in V if l["id"] not in ("i04", "i08")]
TEMPO = {"i01": 1.1, "c1": 1.0, "c2": 1.0, "g1": 1.1, "i03": 1.2, "i04": 1.15, "b1": 1.0, "b2": 1.0, "b3": 1.0, "b4": 1.0, "i07": 1.1, "i08": 1.08, "cta": 1.1}
VO = Path(__file__).resolve().parents[2] / "projects/pixel-mahabharat-intro/vo_hi1"
GAP = 0.6
LS, LD, TXT = {}, {}, {}
cur = 0.8
for l in V:
    wf = VO / f"t_{l['id']}.wav"
    if wf.exists(): w = wave.open(str(wf)); d = w.getnframes() / w.getframerate() / TEMPO[l["id"]]
    else: d = 10.0
    LS[l["id"]], LD[l["id"]], TXT[l["id"]] = cur, d, l["text"]; cur += d + GAP + {"i01": 0.4, "g1": 0.8, "c1": 1.0, "c2": 0.5, "b1": 1.4, "b2": 0.3, "b3": 0.3, "b4": 0.1, "i07": 1.2, "i08": 0.9}.get(l["id"], 0)
import numpy as np
_CV = {}
def voiced_t(lid, frac):
    """time within line lid at which `frac` of its voiced speech has been spoken (pauses do not count)"""
    if lid not in _CV:
        f = VO / f"t_{lid}.wav.f.wav"
        if f.exists():
            w = wave.open(str(f)); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(float) / 32768
            h = int(sr * 0.01); n = len(x) // h; r = np.convolve(np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1)), np.ones(3) / 3, "same")
            _CV[lid] = np.concatenate([[0], np.cumsum(r > 0.12 * np.percentile(r, 95))]) * 0.01
        else: _CV[lid] = None
    cv = _CV[lid]
    if cv is None or cv[-1] <= 0: return LD[lid] * frac
    return float(np.searchsorted(cv, frac * cv[-1]) * 0.01)
def at(i, sub, nth=0, end=False):
    if i not in TXT: return 0.0
    """time of a phrase inside narration line i (proportional to its characters)"""
    txt = TXT[i]; k = -1
    for _ in range(nth + 1): k = txt.index(sub, k + 1)
    pos = k + (len(sub) if end else 0)
    return round(LS[i] + voiced_t(i, pos / len(txt)), 2)
PAND = ["arjuna", "bhima", "abhimanyu", "nakula", "sahadeva", "satyaki", "dhrishtadyumna", "yudhishthira", "drupada", "virata", "shikhandi", "uttara", "shweta"]
KAUR = ["bhishma", "drona", "kripa", "ashwatthama", "bahlika", "duryodhana", "shalya", "dushasana", "shakuni", "jayadratha", "yuyutsu", "karna"]
T = {"dur": round(LS["cta"] + LD["cta"] + 2.5, 1),
     **{"lab_" + h: 3.0 + i * 0.42 for i, h in enumerate(PAND)}, **{"lab_" + h: 3.0 + len(PAND) * 0.42 + 0.6 + j * 0.42 for j, h in enumerate(KAUR)},
     "lab_pandava": 3.0, "lab_pandava_end": 8.6, "lab_kaurava": 3.0 + len(PAND) * 0.42 + 0.4, "lab_kaurava_end": 3.0 + len(PAND) * 0.42 + 0.6 + len(KAUR) * 0.42 + 1.2,
     "cmd_d": at("g1", "पांडवों की ओर"), "cmd_b": at("g1", "कौरवों की ओर"), "cmd_end": at("g1", "पितामह"),
     "walk": at("i04", "तभी"), "cap_bless": at("i04", "भीष्म"), "yuyutsu_go": at("i04", "फिर उन्होंने"), "cap_yuyutsu": at("i04", "और धृतराष्ट्र"),
     "yuyutsu_x": at("i04", "और धृतराष्ट्र") + 4.0,
     "conch": LS["c1"] + 0.3, "go": LS["c2"] + 0.1,
     "push": at("b2", "पीछे"), "cap_abhi": at("b2", "ध्वज"),
     "uttara_fall": at("b3", "टिक पाया", end=True),
     "shweta0": LS["b4"] + 0.2, "shweta_fall": at("b4", "गिर गया", 1) if TXT["b4"].count("गिर गया") > 1 else at("b4", "गिर गया"),
     "arjuna0": at("i07", "अर्जुन भिड़े") - 1, "rally0": at("i07", "धृष्टद्युम्न"), "cap_ten": at("i07", "दस हज़ार"), "arjuna_end": LS["i07"] + LD["i07"] + 1.5,
     "night0": 1e5 if SHORT else LS["i08"], "toll": round(LS["i07"] + LD["i07"] + 0.2, 2) if SHORT else at("i08", "पहला दिन")}
def t(k, d): return T.get(k, d)

S = copy.deepcopy(base)
S["armies"][0].update(c=[255, 140, 30], hi=[255, 196, 110])      # Pandavas: saffron orange
S["armies"][1].update(c=[236, 230, 208], hi=[255, 253, 240])     # Kauravas: ivory white

# ------------------------------------------------------------ meta, board, layout
DUR = t("dur", 114)
S["meta"].update(title="Kurukshetra, Day 1 (intro)", duration=DUR, fadeIn=1.0, fadeOut=2.5, dim=[t("night0", 100), 6, 9999, 1],
                 embersFrom=t("go", 62), out=[360, 640], generalsOnly=True)
S["layout"] = {"x0": 6, "x1": 174, "y0": 14, "y1": 310, "spacing": 1.15, "heroClear": 3.3, "unit": 0.5, "dot": True}

# ------------------------------------------------------------ the vajra, standing upright (tip toward the Kauravas)
CX, CY = 90.0, 250.0
def end(sign):
    def Y(d): return round(CY + sign * d, 2)
    out = []
    out.append({"type": "rect", "x0": CX - 5.5, "x1": CX + 5.5, "y0": min(Y(8), Y(15)), "y1": max(Y(8), Y(15))})   # neck
    fl = [[CX - 5, Y(13)], [CX + 5, Y(13)], [CX + 12, Y(20)], [CX - 12, Y(20)]]                                      # lotus flare
    out.append({"type": "polygon", "points": fl})
    ds = [20, 26, 32, 38, 44, 50, 56]                                                                               # centre spike
    hw = lambda d: 4.6 if d <= 32 else 4.6 * (56 - d) / 24
    left = [[CX - hw(d), Y(d)] for d in ds]; right = [[CX + hw(d), Y(d)] for d in reversed(ds)]
    out.append({"type": "polygon", "points": left + right})
    for sx in (-1, 1):                                                                                                # two curved outer prongs
        dd = [19 + i * 33 / 10 for i in range(11)]
        cen = lambda d: 13 + 8 * math.sin(math.pi * (d - 19) / 33)
        th = lambda d: 3.6 * (1 - (d - 19) / 33) + 0.9
        outer = [[CX + sx * (cen(d) + th(d)), Y(d)] for d in dd]; inner = [[CX + sx * (cen(d) - th(d)), Y(d)] for d in reversed(dd)]
        out.append({"type": "polygon", "points": outer + inner})
    return out
vajra = [{"type": "ellipse", "center": [CX, CY], "rx": 11, "ry": 11}] + end(-1) + end(+1)

# ------------------------------------------------------------ the sarvatomukha vyuha: ring in front, star inside, rows and elephants behind
RC = (90.0, 112.0)
star = []
for k in range(6):
    an = k * math.pi / 3 + math.pi / 2
    ux, uy = math.cos(an), math.sin(an); px, py = -uy, ux
    tip = [RC[0] + ux * 21, RC[1] + uy * 21]
    star.append({"type": "polygon", "points": [[RC[0] + px * 2.6, RC[1] + py * 2.6], [RC[0] + ux * 14 + px * 2.2, RC[1] + uy * 14 + py * 2.2],
                 [RC[0] + ux * 14 + px * 4.4, RC[1] + uy * 14 + py * 4.4], tip, [RC[0] + ux * 14 - px * 4.4, RC[1] + uy * 14 - py * 4.4],
                 [RC[0] + ux * 14 - px * 2.2, RC[1] + uy * 14 - py * 2.2], [RC[0] - px * 2.6, RC[1] - py * 2.6]]})
ring_shape = {"type": "union", "shapes": [{"type": "annulus", "center": list(RC), "r0": 27, "r1": 31}] + star, "bounds": [14, 146]}
rows_shape = {"type": "union", "shapes": [{"type": "rect", "x0": 22, "x1": 80, "y0": 64, "y1": 82}, {"type": "rect", "x0": 100, "x1": 158, "y0": 64, "y1": 82},
                                          {"type": "rect", "x0": 83, "x1": 97, "y0": 60, "y1": 82}], "bounds": [64, 82]}
elephants = {"type": "union", "shapes": [{"type": "rect", "x0": 79, "x1": 87, "y0": 18, "y1": 62}, {"type": "rect", "x0": 93, "x1": 101, "y0": 18, "y1": 62}], "bounds": [18, 62]}
S["formations"] = [
    {"army": 0, "name": "VAJRA VYUHA", "shape": {"type": "union", "shapes": vajra, "bounds": [194, 306]}, "edge": True, "labelWin": [t("lab_pandava", 3), t("lab_pandava_end", 8.6)]},
    {"army": 1, "name": "SARVATOMUKHA VYUHA", "shape": ring_shape, "edge": True, "seed": 3, "labelWin": [t("lab_kaurava", 17), t("lab_kaurava_end", 30)]},
    {"army": 1, "name": "", "shape": rows_shape, "noLabel": True, "seed": 5},
    {"army": 1, "name": "", "shape": elephants, "noLabel": True, "spacing": 4.6, "size": 3.4, "col": [206, 200, 180], "seed": 9},
]

# ------------------------------------------------------------ heroes: (id, name, army, x, y, colour, tier, label time)
def H(id, name, army, x, y, col, tier, la, **kw): return dict(id=id, name=name, army=army, x=x, y=y, col=col, tier=tier, labelAt=la, **kw)
LB = lambda k, d: t("lab_" + k, d)
heroes = [
    H("arjuna", "ARJUNA", 0, 90, 203.5, [120, 200, 255], "super", LB("arjuna", 4.6), companion={"name": "KRISHNA", "col": [70, 120, 235]}),
    H("bhima", "BHIMA", 0, 71, 222, [255, 150, 60], "super", LB("bhima", 6.6)),
    H("nakula", "NAKULA", 0, 83, 254, [170, 255, 210], "minor", LB("nakula", 7.6)),
    H("sahadeva", "SAHADEVA", 0, 97, 254, [255, 190, 140], "minor", LB("sahadeva", 8.2)),
    H("yudhishthira", "YUDHISHTHIRA", 0, 90, 248, [255, 255, 200], "super", LB("yudhishthira", 9.0), lone=True),
    H("abhimanyu", "ABHIMANYU", 0, 90, 224, [90, 150, 255], "prime", LB("abhimanyu", 10.2)),
    H("satyaki", "SATYAKI", 0, 71, 209, [255, 235, 110], "minor", LB("satyaki", 11.0)),
    H("dhrishtadyumna", "DHRISHTADYUMNA", 0, 109, 222, [255, 130, 130], "prime", LB("dhrishtadyumna", 11.8)),
    H("shikhandi", "SHIKHANDI", 0, 109, 209, [255, 130, 255], "minor", LB("shikhandi", 12.6)),
    H("drupada", "DRUPADA", 0, 83, 236, [190, 150, 255], "minor", LB("drupada", 13.2)),
    H("virata", "VIRATA", 0, 97, 236, [90, 230, 170], "minor", LB("virata", 13.8)),
    H("uttara", "UTTARA", 0, 74, 201.5, [160, 255, 190], "prime", LB("uttara", 14.4)),
    H("shweta", "SHWETA", 0, 106, 201.5, [255, 255, 255], "prime", LB("shweta", 14.4)),
    H("bhishma", "BHISHMA", 1, 90, 141, [235, 235, 255], "super", LB("bhishma", 19.0)),
    H("drona", "DRONA", 1, 65, 126.5, [255, 200, 120], "super", LB("drona", 20.0)),
    H("kripa", "KRIPA", 1, 115, 126.5, [190, 235, 140], "prime", LB("kripa", 20.8)),
    H("ashwatthama", "ASHWATTHAMA", 1, 65, 97.5, [255, 170, 70], "super", LB("ashwatthama", 21.8)),
    H("bahlika", "BAHLIKA", 1, 115, 97.5, [200, 170, 255], "minor", LB("bahlika", 22.8)),
    H("duryodhana", "DURYODHANA", 1, 90, 83, [255, 90, 90], "super", LB("duryodhana", 23.8)),
    H("shalya", "SHALYA", 1, 40, 72, [255, 120, 200], "prime", LB("shalya", 25.0)),
    H("dushasana", "DUSHASANA", 1, 62, 72, [255, 140, 60], "minor", LB("dushasana", 25.8)),
    H("shakuni", "SHAKUNI", 1, 118, 72, [200, 140, 255], "minor", LB("shakuni", 26.4)),
    H("jayadratha", "JAYADRATHA", 1, 142, 72, [120, 220, 220], "minor", LB("jayadratha", 27.0)),
    H("yuyutsu", "YUYUTSU", 1, 24, 76, [255, 200, 200], "prime", LB("yuyutsu", 27.8), switchT=(1e9 if SHORT else t("yuyutsu_x", 56)), lone=True),
    H("karna", "KARNA", 1, 150, 112, [200, 200, 210], "super", LB("karna", 28.4), sits=True, lone=True),
]
# labels leave when the armies meet; fighters keep theirs a little longer
conch = t("conch", 62)
for h in heroes:
    h["labelAt"] = h["labelTo"] = 99999   # no stray plates: the generals are called out one by one below
S["heroes"] = heroes
S["tiers"] = {"regular": {"shape": "pixel", "size": 1.2}, "super": {"shape": "chariot", "glow": 9}, "prime": {"shape": "disc", "r": 2.3, "glow": 6}, "minor": {"shape": "disc", "r": 1.7, "glow": 4.5}}

# ------------------------------------------------------------ motion and paths
S["motion"] = {"deploy": {"t0": 1, "dur": 3.5, "from": [350, -30]},
               "advance": {"t0": t("go", 62) + 0.2, "dur": 3, "dy": [-24, 12]},
               "retreat": {"t0": t("night0", 100) - 1, "dur": 4, "frac": 1.15}}
yw = t("walk", 46)      # Yudhishthira walks to the elders
yx = t("yuyutsu_go", 52)
S["paths"] = {} if SHORT else {
    "yudhishthira": {"t0": yw, "keys": [[yw + 4, 90, 160], [yw + 10, 90, 160], [yw + 15, None]]},
    "yuyutsu": {"t0": yx, "keys": [[yx + 3, 30, 120], [yx + 6, 62, 176], [yx + 9, 100, 192], [yx + 11, 112, 214]]},
}
d0 = LS["b1"]                         # the three duels open together, each in its own lane
push, ban = t("push", 80), t("cap_abhi", 84)
sh0, ar0 = t("shweta0", 90), t("arjuna0", 105)
utt_end = t("uttara_fall", 104)
shw_end = t("shweta_fall", 94); arj_end = t("arjuna_end", 120)
adv_dy = 12
S["paths"]["bhima"] = {"t0": d0 - 3, "keys": [[d0 + 1.5, 132, 172], [push - 1, 132, 170], [push + 2.5, 130, 146], [push + 8, None]]}
S["paths"]["duryodhana"] = {"t0": d0 - 3, "keys": [[d0 + 1.5, 132, 148], [push - 1, 132, 150], [push + 2.5, 124, 112], [push + 5, 120, 100]]}
S["paths"]["abhimanyu"] = {"t0": d0 - 3, "keys": [[d0 + 1.5, 90, 176], [ban + 2.0, 90, 174], [ban + 4.5, None]]}
S["paths"]["shalya"] = {"t0": d0 - 3, "keys": [[d0 + 1.5, 48, 124], [utt_end + 1, 48, 124], [shw_end - 2, 48, 112], [shw_end + 4, 48, 112]]}
S["paths"]["uttara"] = {"t0": d0 - 3, "keys": [[d0 + 1.5, 48, 146], [utt_end - 0.3, 48, 142], [utt_end, 48, 142]]}
S["paths"]["shweta"] = {"t0": sh0 - 3, "keys": [[sh0 + 0.3, 76, 178], [sh0 + 2.8, 62, 144], [shw_end - 1.2, 52, 120], [shw_end, 52, 118]]}
i07s, rl = LS["i07"], t("rally0", 112)
S["paths"]["bhishma"] = {"t0": shw_end - 6, "keys": [[shw_end - 3, 66, 126], [shw_end + 1, 66, 126], [i07s, 66, 126], [i07s + 1.4, 78, 162], [ar0, 92, 172], [arj_end + 0.5, 92, 172], [arj_end + 3, None]]}
S["paths"]["drona"] = {"t0": rl - 2, "keys": [[rl + 1.5, 84, 150], [arj_end, 84, 150], [arj_end + 3, None]]}
S["paths"]["arjuna"] = {"t0": ar0 - 3, "keys": [[ar0, 82, 172], [ar0 + 10, 82, 170], [ar0 + 13, None]]}
S["paths"]["dhrishtadyumna"] = {"t0": rl - 0.3, "keys": [[rl + 1.2, 102, 176], [arj_end, 102, 176], [arj_end + 3, None]]}

# ------------------------------------------------------------ clashes and fights
S["clashes"] = [
    {"A": ["bhima", "satyaki"], "B": ["duryodhana", "shakuni"], "ha": "bhima", "hb": "duryodhana", "t0": d0 + 1, "t1": push + 5},
    {"A": ["abhimanyu"], "B": ["bhishma"], "ha": "abhimanyu", "hb": "bhishma", "t0": d0 + 1, "t1": ban + 3},
    {"A": ["uttara", "virata"], "B": ["shalya", "dushasana"], "ha": "uttara", "hb": "shalya", "t0": d0 + 1, "t1": utt_end + 2},
    {"A": ["shweta"], "B": ["shalya", "dushasana"], "ha": "shweta", "hb": "shalya", "t0": sh0 + 2, "t1": shw_end + 2},
    {"A": ["arjuna", "abhimanyu"], "B": ["bhishma"], "ha": "arjuna", "hb": "bhishma", "t0": ar0, "t1": arj_end},
    {"A": ["dhrishtadyumna", "shikhandi"], "B": ["drona", "kripa"], "ha": "dhrishtadyumna", "hb": "drona", "t0": rl, "t1": arj_end},
]
F = []
def vol(a, b, src, dst, n): F.append({"type": "volley", "t0": a, "t1": b, "src": src, "dst": dst, "n": n})
c0 = t("go", 62) + 0.5
for i in range(2):
    vol(c0 + i * 1.8, c0 + i * 1.8 + 0.9, 1, 0, 110); vol(c0 + 0.9 + i * 1.8, c0 + 1.8 + i * 1.8, 0, 1, 70)
vol(d0 + 1, push + 3, "bhima", "duryodhana", 44); vol(d0 + 2, push + 3, "duryodhana", "bhima", 36)
F.append({"type": "melee", "t0": d0 + 3, "t1": push + 4, "a": "bhima", "b": "duryodhana", "rate": 16, "dust": True})
vol(d0 + 1, ban + 2, "abhimanyu", "bhishma", 30); vol(d0 + 1, ban + 2, "bhishma", "abhimanyu", 44)
F.append({"type": "melee", "t0": d0 + 3, "t1": ban + 2, "a": "abhimanyu", "b": "bhishma", "rate": 12, "dust": True})
vol(d0 + 1, utt_end, "uttara", "shalya", 36); vol(d0 + 2, utt_end, "shalya", "uttara", 52)
F.append({"type": "melee", "t0": d0 + 3, "t1": utt_end, "a": "uttara", "b": "shalya", "rate": 10, "dust": True})
vol(sh0 + 1, shw_end, "shweta", "shalya", 30); vol(shw_end - 5, shw_end, "bhishma", "shweta", 60)
F.append({"type": "lane", "hero": "shweta", "t0": sh0 + 0.3, "t1": shw_end - 1.5, "step": 0.05, "offset": -3, "radius": 8, "max": 4, "victimArmy": 1})
F.append({"type": "melee", "t0": shw_end - 4, "t1": shw_end + 1, "a": "shweta", "b": "bhishma", "rate": 20, "dust": True})
vol(ar0 + 1, arj_end, "arjuna", "bhishma", 30); vol(ar0 + 1, arj_end, "bhishma", "arjuna", 90)
F.append({"type": "melee", "t0": ar0 + 2, "t1": arj_end, "a": "arjuna", "b": "bhishma", "rate": 26, "dust": True})
F.append({"type": "lane", "hero": "bhishma", "t0": i07s, "t1": ar0 + 1.5, "step": 0.05, "offset": 3, "radius": 9, "max": 5, "victimArmy": 0})
vol(i07s, ar0 + 1, "bhishma", 0, 90)
vol(rl, arj_end, "dhrishtadyumna", "drona", 30); vol(rl, arj_end, "drona", "dhrishtadyumna", 40)
S["fights"] = F
S["duels"] = {"specs": [], "looks": {}, "panel": S["duels"]["panel"]}

# ------------------------------------------------------------ captions, events, hud, toll
cap = []
def C(a, b, *lines): cap.append([a, b, list(lines)])
C(t("go", 62), t("go", 62) + 2.5, "THE WAR BEGINS")
if not SHORT:
    C(t("cap_bless", 47.5), t("cap_bless", 47.5) + 3, "THE ELDERS'", "BLESSING")
    C(t("cap_yuyutsu", 55), t("cap_yuyutsu", 55) + 3, "YUYUTSU CROSSES", "OVER")
C(conch + 0.2, conch + 3, "SHANKHA NAAD", "THE CONCHES SOUND")
C(d0 + 0.2, d0 + 3.5, "THREE DUELS BEGIN")
C(t("cap_ten", 118), t("cap_ten", 118) + 3, "10,000 FALL")
if not SHORT: C(t("night0", 100) + 1, t("night0", 100) + 6, "NIGHT FALLS")
C(LS["cta"] + 0.2, DUR - 0.8, "LIKE AND SUBSCRIBE", "COMMENT: WHAT DETAILS", "FOR THE LONG VIDEO?")
S["captions"] = cap
S["events"] = {
    "conch": {"t": conch, "rings": 4, "gap": 0.35, "at": [[90, 262, 0], [90, 62, 1]]},
    "roar": {"hero": "bhima", "t": conch + 0.4},
    **({} if SHORT else {"halo": {"hero": "yudhishthira", "t0": yw - 1, "t1": yw + 16}}),
    "dockFrom": t("go", 62),
    "falls": [{"hero": "shweta", "t": shw_end}, {"hero": "uttara", "t": utt_end}],
    "callouts": [
        *[{"t": 3.6 + i * 0.95, "dur": 0.95, "hero": h, "text": txt, "col": col, "pulse": True, "dy": 14} for i, (h, txt, col) in enumerate([
            ("arjuna", "ARJUNA AND KRISHNA - THE TIP", [120, 200, 255]), ("abhimanyu", "ABHIMANYU - BEHIND THE TIP", [90, 150, 255]),
            ("bhima", "BHIMA - LEFT PRONG", [255, 150, 60]), ("dhrishtadyumna", "DHRISHTADYUMNA - RIGHT PRONG", [255, 130, 130]),
            ("yudhishthira", "YUDHISHTHIRA - THE CENTRE", [255, 255, 200])])],
        *[{"t": 8.0 + i * 0.75, "dur": 0.75, "hero": h, "text": txt, "col": col, "pulse": True, "dy": 14} for i, (h, txt, col) in enumerate([
            ("drona", "DRONA - FRONT LEFT", [255, 200, 120]), ("kripa", "KRIPA - FRONT RIGHT", [190, 235, 140]),
            ("ashwatthama", "ASHWATTHAMA - REAR LEFT", [255, 170, 70]), ("bahlika", "BAHLIKA - REAR RIGHT", [200, 170, 255]),
            ("duryodhana", "DURYODHANA - REAR OF THE RING", [255, 90, 90]), ("karna", "KARNA - STANDS APART", [200, 200, 210])])],
        {"t": t("cmd_d", 12.8), "dur": 2.4, "hero": "dhrishtadyumna", "text": "COMMANDER - DHRISHTADYUMNA", "col": [255, 215, 90], "pulse": True, "dy": 14},
        {"t": t("cmd_b", 15), "dur": 2.4, "hero": "bhishma", "text": "COMMANDER - BHISHMA", "col": [235, 235, 255], "pulse": True, "dy": 14},
        {"t": t("cmd_end", 17) + 0.4, "dur": 2.8, "link": ["dhrishtadyumna", "bhishma"], "text": "THE TWO COMMANDERS", "col": [255, 230, 170]},
        {"t": at("b1", "दाईं"), "dur": 3.4, "mid": ["bhima", "duryodhana"], "text": "BHIMA vs DURYODHANA", "col": [255, 150, 60]},
        {"t": at("b1", "बीच में"), "dur": 3.4, "mid": ["abhimanyu", "bhishma"], "text": "ABHIMANYU vs BHISHMA", "col": [90, 150, 255]},
        {"t": at("b1", "बाईं"), "dur": 4.0, "mid": ["uttara", "shalya"], "text": "UTTARA vs SHALYA", "col": [160, 255, 190]},
        {"t": i07s + 0.1, "dur": 3.2, "hero": "bhishma", "text": "BHISHMA TEARS THROUGH THE LINES", "col": [255, 253, 240], "pulse": True, "dy": 14},
        {"t": rl + 1.2, "dur": 3.4, "link": ["dhrishtadyumna", "arjuna"], "text": "DHRISHTADYUMNA RALLIES TO ARJUNA", "col": [255, 196, 110]},
        {"t": utt_end + 0.2, "dur": 3.0, "hero": "uttara", "text": "UTTARA FALLS", "col": [160, 255, 190], "dy": 10},
        {"t": sh0 + 1.5, "dur": 4.5, "hero": "shweta", "text": "SHWETA PIERCES THE LINES", "col": [255, 255, 255]},
        {"t": shw_end + 0.2, "dur": 3.0, "hero": "shweta", "text": "SHWETA FALLS", "col": [255, 255, 255], "dy": 10},
    ],
    "strikes": [
        {"t": push - 1.4, "from": "bhima", "to": "duryodhana", "big": True, "impact": "slam", "push": True, "text": "BHIMA'S MACE BLOW", "dur": 2.6, "fly": 0.6, "col": [255, 170, 80]},
        {"t": ban - 0.3, "from": "abhimanyu", "to": "bhishma", "impact": "parry", "text": "BHISHMA'S BANNER FALLS", "dur": 3.0, "fly": 0.6, "col": [140, 190, 255]},
        {"t": shw_end - 1.4, "from": "bhishma", "to": "shweta", "impact": "smite", "text": "BHISHMA'S ARROWS", "dur": 2.6, "fly": 0.6, "col": [235, 235, 255]},
        {"t": utt_end - 1.0, "from": "shalya", "to": "uttara", "big": True, "impact": "spear", "text": "SHALYA'S SPEAR", "dur": 2.6, "fly": 0.6, "col": [255, 140, 210]},
        {"t": i07s + 0.4, "from": "bhishma", "to": "satyaki", "impact": "crit", "text": "BHISHMA'S ARROWS", "dur": 2.4, "fly": 0.6, "col": [255, 253, 240]},
        {"t": rl + 1.6, "from": "dhrishtadyumna", "to": "drona", "impact": "ricochet", "text": "DHRISHTADYUMNA STRIKES", "dur": 2.4, "fly": 0.6, "col": [255, 196, 110]},
        {"t": ar0 + 1.5, "from": "arjuna", "to": "bhishma", "impact": "ricochet", "text": "ARJUNA'S ARROWS", "dur": 2.6, "fly": 0.6, "col": [140, 210, 255]},
        {"t": ar0 + 4.5, "from": "bhishma", "to": "arjuna", "impact": "crit", "text": "BHISHMA'S ARROWS", "dur": 2.6, "fly": 0.6, "col": [235, 235, 255]},
    ],
    **({} if SHORT else {"night": {"t0": t("night0", 100), "t1": DUR - 0.5, "fires": [[28, 52, 1], [58, 38, 1], [90, 30, 1], [122, 38, 1], [152, 52, 1], [90, 284, 0]]}}),
}
S["hud"] = {"title": ["KURUKSHETRA", "YUDDHA KA PEHLA DIN"], "titleUntil": 4.5, "legend": [], "legendWindow": [0, 0]}
S["toll"] = {"t0": t("toll", 106), "heading": "END OF DAY 1", "notes": ["INCL. UTTARA AND SHWETA", "BHISHMA STANDS UNHARMED"],
             "tomorrow": "DAY 2 OF 18 - SEVENTEEN DAYS REMAIN", "bgA": 0.5}

# ------------------------------------------------------------ audio
A = S["audio"]
A["dir"] = "projects/pixel-mahabharat-intro"
A["voice_track"] = "voice_short.wav" if SHORT else "voice_all.wav"; A["sfx_track"] = "short_sfx.wav" if SHORT else "intro_sfx.wav"
A["tempo"] = {"narration": 1.1, "dialogue": 1.0}
A["voices"] = {"narrator": {"voice": "Charon", "style": "Grave, epic storyteller; measured and warm."}}
import numpy as np
def word_times(lid, text, t0):
    """when each word is spoken, from the loudness of the finished line (pauses count for nothing, so words sit where the voice is)"""
    f = VO / f"t_{lid}.wav.f.wav"
    ws = text.split()
    if not f.exists(): return []
    w = wave.open(str(f)); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(float) / 32768
    h = int(sr * 0.01); n = len(x) // h; r = np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1))
    r = np.convolve(r, np.ones(3) / 3, "same"); on = r > 0.12 * np.percentile(r, 95)
    cv = np.concatenate([[0], np.cumsum(on)]) * 0.01; tot = cv[-1]
    L = np.array([len(q) for q in ws], float); c = np.concatenate([[0], np.cumsum(L)]) / L.sum()
    at_ = lambda v: float(np.searchsorted(cv, v * tot) * 0.01)
    return [[q, round(t0 + at_(c[i]), 2), round(t0 + at_(c[i + 1]), 2)] for i, q in enumerate(ws)]
A["lines"] = [dict(id=l["id"], kind="narration", who="narrator", t=round(LS[l["id"]], 2), max=round(LD[l["id"]], 1), text=l["text"], style=l["style"], dir="vo_hi1", tempo=TEMPO[l["id"]], words=word_times(l["id"], l["text"], round(LS[l["id"]], 2)), gain={"b3": 1.5, "b4": 1.4, "i08": 1.5}.get(l["id"], 1.0), **({"tail": [0.24, 2.4]} if l["id"] == "b4" else {"tail": [0.3, 2.2]} if l["id"] == "i08" else {})) for l in V]
A["music"] = {"file": "projects/pixel-mahabharat-day1/music/kurukshetra.mp3", "start": 0, "length": DUR, "fade_in": 1.5, "fade_out_at": DUR - 6, "fade_out": 5, "gain": 0.55}
A["mix"] = {"duck_threshold": 0.03, "duck_ratio": 4, "bed_gain": 0.7, "voice_gain": 1.9, "loudness": -16}
tr = [{"op": "arrows"}, {"op": "rally"}, {"op": "booms"}, {"op": "deaths"}, {"op": "strikes"},
      {"op": "conch", "t": conch, "f": 196, "d": 3.4, "g": 0.9, "pan": -0.25}, {"op": "conch", "t": conch + 0.3, "f": 262, "d": 3.2, "g": 0.8, "pan": 0.25},
      {"op": "boom", "t": conch + 0.4, "d": 2.5, "g": 0.9},
      {"op": "swell", "t0": conch + 1, "t1": min(t("night0", 100), DUR - 4), "g": 0.12},
      {"op": "swell", "t0": d0, "t1": shw_end + 3, "g": 0.2}, {"op": "swell", "t0": ar0, "t1": arj_end + 2, "g": 0.2},
      {"op": "bell", "t": shw_end, "f": 165, "d": 4, "g": 0.4}, {"op": "bell", "t": utt_end, "f": 147, "d": 4, "g": 0.4},
      {"op": "bell", "t": t("toll", 106), "f": 196, "d": 6, "g": 0.5}]
A["sfx"] = {"seed": 7, "gain": 0.75, "track": tr}
S["overlay"] = base["overlay"]
OUTJ = HERE / ("mahabharat_intro_short.json" if SHORT else "mahabharat_intro.json")
json.dump(S, open(OUTJ, "w"), ensure_ascii=False)
print("wrote", OUTJ, "heroes", len(heroes))
