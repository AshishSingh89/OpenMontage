"""Builds mahabharat_day2_intro.json (the ~2 minute introductory Day 2 video), a Day 2 copy of make_intro.py.
   python3 battle_engine/scenarios/make_intro_day2.py     # writes mahabharat_day2_intro.json next to it
Times live in T (seconds); retime them from the measured narration, then rebuild."""
import copy, json, math
from intro_lib import *

N = Narration("intro_lines_day2.json", "projects/pixel-mahabharat-day2-intro/vo_hi1", drop=["g1"],   # the commanders are understood: no commander line or callouts
              short_drop=["i08"], tempo={"i01": 1.1, "c2": 1.0, "b1": 1.0, "i07": 1.1, "i08": 1.08, "cta": 1.1})
LS, LD, TXT, TEMPO, V, VO = N.LS, N.LD, N.TXT, N.TEMPO, N.V, N.VO
at = N.at
HERE_ = HERE
base = load_base()
PAND = ["arjuna", "bhima", "abhimanyu", "nakula", "sahadeva", "satyaki", "dhrishtadyumna", "yudhishthira", "drupada", "virata", "shikhandi", "yuyutsu"]
KAUR = ["bhishma", "drona", "kripa", "ashwatthama", "bahlika", "duryodhana", "shalya", "dushasana", "shakuni", "jayadratha", "bhanumat", "karna"]
T = {"dur": round(LS["cta"] + LD["cta"] + 2.5, 1),
     **{"lab_" + h: 3.0 + i * 0.42 for i, h in enumerate(PAND)}, **{"lab_" + h: 3.0 + len(PAND) * 0.42 + 0.6 + j * 0.42 for j, h in enumerate(KAUR)},
     "lab_pandava": 1.2, "lab_pandava_end": 4.2, "lab_kaurava": 6.3, "lab_kaurava_end": 9.2,
     "conch": LS["c1"] + 0.3, "go": LS["c2"] + 0.1,
     "bow": at("b2", "धनुष", end=True), "stand": at("b2", "पर पांडव"),
     "join": at("b2b", "अभिमन्यु"), "send": at("b3", "दुर्योधन"), "bhima_in": at("b3", "घुस"), "mace": at("b3", "गदा"), "shak_fall": at("b3", "शक्रदेव गिरा", end=True), "kalinga_fall": at("b3", "भानुमान", end=True),
     "cut": at("b4", "और अर्जुन"), "cut_a": at("b4", "भीष्म के आसपास"), "cut_b": at("b4", "काट"),
     "hesitate": at("b4", "ढीला"), "krishna": at("b4", "कृष्ण"),
     "tear": at("i07", "उनके बाण"), "rally0": at("i07", "पर धृष्टद्युम्न"), "arjuna_end": LS["i07"] + LD["i07"] + 1.5, "cap_hold": at("i07", "साँझ"),
     "night0": 1e5 if SHORT else LS["i08"], "toll": round(LS["i07"] + LD["i07"] + 0.2, 2) if SHORT else at("i08", "दूसरा दिन")}
def t(k, d): return T.get(k, d)

S = copy.deepcopy(base)
army_colours(S)

# ------------------------------------------------------------ meta, board, layout
DUR = t("dur", 114)
S["meta"].update(title="Kurukshetra, Day 2 (intro)", duration=DUR, fadeIn=1.0, fadeOut=2.5, dim=[t("night0", 100), 6, 9999, 1],
                 embersFrom=t("go", 62), out=[360, 640], generalsOnly=True, soldiers=[1520900, 2400700], fell=[8000, 8000])
S["meta"]["tilt"] = TILT; S["meta"]["countsY"] = COUNTS_Y; S["meta"]["capDy"] = CAP_DY
S["layout"] = LAYOUT

# ------------------------------------------------------------ the krauncha (crane) vyuha, beak toward the Kauravas (up)
wingL = [[74, 240], [44, 236], [14, 252], [6, 282], [24, 302], [74, 280]]
crane = [{"type": "rect", "x0": CX - 2.2, "x1": CX + 2.2, "y0": 189, "y1": 198},                                  # beak
         {"type": "ellipse", "center": [CX, 205], "rx": 6, "ry": 7},                                              # head
         {"type": "rect", "x0": CX - 3, "x1": CX + 3, "y0": 210, "y1": 238},                                      # long neck
         {"type": "ellipse", "center": [CX, 262], "rx": 17, "ry": 28},                                            # body
         {"type": "polygon", "points": wingL}, {"type": "polygon", "points": mirror(wingL)},                     # spread wings
         {"type": "rect", "x0": CX - 5, "x1": CX + 5, "y0": 286, "y1": 308}]                                      # tail

# ------------------------------------------------------------ the garuda vyuha: head and beak toward the Pandavas (down), wings wide
wingK = [[78, 52], [46, 36], [14, 24], [6, 62], [22, 96], [78, 100]]
garuda = [{"type": "ellipse", "center": [CX, 84], "rx": 15, "ry": 30},                                            # body
          {"type": "ellipse", "center": [CX, 118], "rx": 7, "ry": 8},                                             # head
          {"type": "polygon", "points": [[CX - 4, 122], [CX + 4, 122], [CX, 138]]},                               # hooked beak
          {"type": "polygon", "points": wingK}, {"type": "polygon", "points": mirror(wingK)},                    # wings
          {"type": "polygon", "points": [[CX - 8, 56], [CX + 8, 56], [CX + 16, 22], [CX - 16, 22]]}]              # tail fan
reserve = {"type": "union", "shapes": [{"type": "rect", "x0": 24, "x1": 156, "y0": 14, "y1": 24}], "bounds": [14, 24]}
S["formations"] = [
    {"army": 0, "name": "KRAUNCHA VYUHA", "shape": {"type": "union", "shapes": crane, "bounds": [189, 308]}, "edge": True, "labelWin": [t("lab_pandava", 3), t("lab_pandava_end", 8.6)]},
    {"army": 1, "name": "GARUDA VYUHA", "shape": {"type": "union", "shapes": garuda, "bounds": [14, 138]}, "edge": True, "seed": 3, "labelWin": [t("lab_kaurava", 17), t("lab_kaurava_end", 30)]},
    {"army": 1, "name": "", "shape": reserve, "noLabel": True, "seed": 5},
]

# ------------------------------------------------------------ heroes: (id, name, army, x, y, colour, tier, label time)
LB = lambda k, d: t("lab_" + k, d)
heroes = [
    H("arjuna", "ARJUNA", 0, 90, 200, [120, 200, 255], "super", LB("arjuna", 4.6), companion={"name": "KRISHNA", "col": [70, 120, 235]}),
    H("bhima", "BHIMA", 0, 52, 262, [255, 150, 60], "super", LB("bhima", 6.6)),
    H("nakula", "NAKULA", 0, 72, 246, [170, 255, 210], "minor", LB("nakula", 7.6)),
    H("sahadeva", "SAHADEVA", 0, 108, 246, [255, 190, 140], "minor", LB("sahadeva", 8.2)),
    H("yudhishthira", "YUDHISHTHIRA", 0, 90, 266, [255, 255, 200], "super", LB("yudhishthira", 9.0), lone=True),
    H("abhimanyu", "ABHIMANYU", 0, 90, 222, [90, 150, 255], "prime", LB("abhimanyu", 10.2)),
    H("satyaki", "SATYAKI", 0, 30, 282, [255, 235, 110], "minor", LB("satyaki", 11.0)),
    H("dhrishtadyumna", "DHRISHTADYUMNA", 0, 128, 262, [255, 130, 130], "super", LB("dhrishtadyumna", 11.8)),
    H("shikhandi", "SHIKHANDI", 0, 150, 282, [255, 130, 255], "minor", LB("shikhandi", 12.6)),
    H("drupada", "DRUPADA", 0, 66, 280, [190, 150, 255], "minor", LB("drupada", 13.2)),
    H("virata", "VIRATA", 0, 114, 280, [90, 230, 170], "minor", LB("virata", 13.8)),
    H("yuyutsu", "YUYUTSU", 0, 90, 296, [255, 200, 200], "prime", LB("yuyutsu", 14.4)),
    H("bhishma", "BHISHMA", 1, 90, 132, [235, 235, 255], "super", LB("bhishma", 19.0)),
    H("drona", "DRONA", 1, 128, 84, [255, 200, 120], "super", LB("drona", 20.0)),
    H("kripa", "KRIPA", 1, 62, 90, [190, 235, 140], "prime", LB("kripa", 20.8)),
    H("ashwatthama", "ASHWATTHAMA", 1, 30, 52, [255, 170, 70], "super", LB("ashwatthama", 21.8)),
    H("bahlika", "BAHLIKA", 1, 150, 52, [200, 170, 255], "minor", LB("bahlika", 22.8)),
    H("duryodhana", "DURYODHANA", 1, 90, 62, [255, 90, 90], "super", LB("duryodhana", 23.8)),
    H("shalya", "SHALYA", 1, 36, 74, [255, 120, 200], "prime", LB("shalya", 25.0)),
    H("dushasana", "DUSHASANA", 1, 140, 74, [255, 140, 60], "minor", LB("dushasana", 25.8)),
    H("shakuni", "SHAKUNI", 1, 90, 36, [200, 140, 255], "minor", LB("shakuni", 26.4)),
    H("jayadratha", "JAYADRATHA", 1, 112, 100, [120, 220, 220], "minor", LB("jayadratha", 27.0)),
    H("bhanumat", "BHANUMAT", 1, 22, 60, [120, 220, 150], "prime", LB("bhanumat", 27.4)),
    H("shakradeva", "SHAKRADEVA", 1, 34, 70, [150, 230, 120], "minor", LB("shakradeva", 27.2)),
    H("karna", "KARNA", 1, 150, 112, [200, 200, 210], "super", LB("karna", 28.4), sits=True, lone=True),
]
tag_all(heroes)
shrink(S, heroes)
S["heroes"] = heroes
S["tiers"] = TIERS

# ------------------------------------------------------------ motion and paths
S["motion"] = {"deploy": {"t0": 1, "dur": 3.5, "from": [350, -30]},
               "advance": {"t0": t("go", 62) + 0.2, "dur": 3, "dy": [-28, 22]},
               "retreat": {"t0": t("night0", 100) - 1, "dur": 4, "frac": 1.15}}
d0 = LS["b1"]                         # the three duels open together, each in its own lane
bow, stand, mace, kfall = t("bow", 78), t("stand", 82), t("mace", 90), t("kalinga_fall", 96)
ca, cb = t("cut_a", 108), t("cut_b", 112) + 0.5   # the cut runs from "around Bhishma" to "cut down" in the narration
join, send, shak, cut = t("join", 70), t("send", 86), t("shak_fall", 94), t("cut", 108)
hes, kr, tear, rl = t("hesitate", 100), t("krishna", 104), t("tear", 112), t("rally0", 116)
i07s, arj_end = LS["i07"], t("arjuna_end", 125)
S["paths"] = {
    "arjuna": {"t0": d0 - 3, "keys": [[d0 + 1.5, 90, 184], [kr + 4, 90, 182], [arj_end, 90, 182], [arj_end + 3, None]]},
    "bhishma": {"t0": d0 - 3, "keys": [[d0 + 1.5, 90, 160], [kr + 4, 90, 162], [i07s, 90, 162], [i07s + 1.4, 78, 172], [arj_end + 0.5, 78, 172], [arj_end + 3, None]]},
    "dhrishtadyumna": {"t0": d0 - 3, "keys": [[d0 + 1.5, 128, 190], [bow + 1, 128, 184], [bow + 2.5, 126, 196], [stand + 3, 128, 178], [arj_end, 128, 178], [arj_end + 3, None]]},
    "drona": {"t0": d0 - 3, "keys": [[d0 + 1.5, 128, 150], [bow + 1, 128, 154], [stand + 4, 126, 140], [i07s + 1, 120, 156], [arj_end, 120, 156], [arj_end + 3, None]]},
    "bhima": {"t0": d0 - 3, "keys": [[d0 + 1.5, 52, 200], [t("bhima_in", 88), 50, 174], [kfall + 3, 48, 150], [kfall + 9, None]]},
    "bhanumat": {"t0": d0 - 3, "keys": [[d0 + 1.5, 40, 150], [kfall, 44, 140], [kfall + 0.1, 44, 140]]},
    "satyaki": {"t0": join - 3, "keys": [[join + 1.5, 140, 196], [arj_end, 140, 192], [arj_end + 3, None]]},
    "abhimanyu": {"t0": join - 3, "keys": [[join + 1.5, 114, 190], [arj_end, 114, 186], [arj_end + 3, None]]},
    "shakradeva": {"t0": d0 - 3, "keys": [[d0 + 1.5, 30, 152], [shak, 34, 146], [shak + 0.1, 34, 146]]},
}

# ------------------------------------------------------------ clashes and fights
S["clashes"] = [
    {"A": ["arjuna", "abhimanyu"], "B": ["bhishma"], "ha": "arjuna", "hb": "bhishma", "t0": d0 + 1, "t1": arj_end},
    {"A": ["dhrishtadyumna", "shikhandi", "abhimanyu", "satyaki"], "B": ["drona", "kripa"], "ha": "dhrishtadyumna", "hb": "drona", "t0": d0 + 1, "t1": arj_end},
    {"A": ["bhima"], "B": ["bhanumat", "shakradeva", "shalya"], "ha": "bhima", "hb": "bhanumat", "t0": d0 + 1, "t1": kfall + 4},
]
F = []
def vol(a, b, src, dst, n): F.append({"type": "volley", "t0": a, "t1": b, "src": src, "dst": dst, "n": n})
c0 = t("go", 62) + 0.5
for i in range(2):
    vol(c0 + i * 1.8, c0 + i * 1.8 + 0.9, 1, 0, 110); vol(c0 + 0.9 + i * 1.8, c0 + 1.8 + i * 1.8, 0, 1, 70)
vol(d0 + 1, arj_end, "arjuna", "bhishma", 36); vol(d0 + 1, arj_end, "bhishma", "arjuna", 60)
F.append({"type": "melee", "t0": d0 + 3, "t1": arj_end, "a": "arjuna", "b": "bhishma", "rate": 18, "dust": True})
vol(d0 + 1, stand + 4, "drona", "dhrishtadyumna", 56); vol(d0 + 2, arj_end, "dhrishtadyumna", "drona", 36)
F.append({"type": "melee", "t0": d0 + 3, "t1": arj_end, "a": "dhrishtadyumna", "b": "drona", "rate": 14, "dust": True})
F.append({"type": "melee", "t0": d0 + 2, "t1": shak, "a": "bhima", "b": "shakradeva", "rate": 26, "dust": True})   # Bhima fights hand to hand: a scrum, no arrows
F.append({"type": "melee", "t0": shak, "t1": kfall + 2, "a": "bhima", "b": "bhanumat", "rate": 30, "dust": True})
F += sweeps(ca, cb)   # two passes through the Kaurava ranks just behind Bhishma, in step with the line "Arjuna cut the lines around Bhishma"
F.append({"type": "lane", "hero": "bhima", "t0": t("bhima_in", 88), "t1": kfall + 2, "step": 0.05, "offset": 3, "radius": 9, "max": 5, "victimArmy": 1})
F.append({"type": "lane", "hero": "bhishma", "t0": i07s, "t1": arj_end, "step": 0.05, "offset": 3, "radius": 9, "max": 5, "victimArmy": 0})
vol(i07s, arj_end, "bhishma", 0, 90); vol(i07s, arj_end, "drona", 0, 70)
vol(rl, arj_end, "dhrishtadyumna", "drona", 30)
S["fights"] = F
S["duels"] = {"specs": [], "looks": {}, "panel": S["duels"]["panel"]}

# ------------------------------------------------------------ captions, events, hud, toll
cap = []
def C(a, b, *lines): cap.append([a, b, list(lines)])
C(t("go", 62), t("go", 62) + 2.5, "THE WAR BEGINS")
conch = t("conch", 62)
C(conch + 0.2, conch + 3, "SHANKHA NAAD", "THE CONCHES SOUND")
C(d0 + 0.2, d0 + 3.5, "THREE DUELS BEGIN")
C(t("cap_hold", 118), t("cap_hold", 118) + 3, "THE LINES HOLD")
if not SHORT: C(t("night0", 100) + 1, t("night0", 100) + 6, "NIGHT FALLS")
C(LS["cta"] + 0.2, DUR - 0.8, "LIKE AND SUBSCRIBE", "COMMENT: WHAT DETAILS", "FOR THE LONG VIDEO?")
S["captions"] = cap
S["events"] = {
    "conch": {"t": conch, "rings": 4, "gap": 0.35, "at": [[90, 262, 0], [90, 62, 1]]},
    "roar": {"hero": "bhima", "t": conch + 0.4},
    "dockFrom": t("go", 62),
    "slashes": slash_run(ca, cb),
    "falls": [{"hero": "shakradeva", "t": shak}, {"hero": "bhanumat", "t": kfall}],
    "callouts": [
        # every super and prime pixel called out in turn, with his place in the formation
        *[{"t": 1.4 + i * 0.8, "dur": 0.8, "hero": h, "text": txt, "col": col, "pulse": True, "dy": 14} for i, (h, txt, col) in enumerate([
            ("arjuna", "ARJUNA AND KRISHNA - THE BEAK", [120, 200, 255]), ("abhimanyu", "ABHIMANYU - THE NECK", [90, 150, 255]),
            ("bhima", "BHIMA - LEFT WING", [255, 150, 60]), ("dhrishtadyumna", "DHRISHTADYUMNA - RIGHT WING", [255, 130, 130]),
            ("yudhishthira", "YUDHISHTHIRA - THE BODY", [255, 255, 200]), ("yuyutsu", "YUYUTSU - THE TAIL", [255, 200, 200])])],
        *[{"t": 6.3 + i * 0.7, "dur": 0.7, "hero": h, "text": txt, "col": col, "pulse": True, "dy": 14} for i, (h, txt, col) in enumerate([
            ("bhishma", "BHISHMA - THE HEAD", [235, 235, 255]), ("drona", "DRONA - RIGHT WING", [255, 200, 120]),
            ("kripa", "KRIPA - LEFT WING", [190, 235, 140]), ("shalya", "SHALYA - LEFT WING", [255, 120, 200]),
            ("ashwatthama", "ASHWATTHAMA - LEFT WING TIP", [255, 170, 70]), ("bhanumat", "BHANUMAT - THE KALINGAS", [120, 220, 150]),
            ("duryodhana", "DURYODHANA - THE BODY", [255, 90, 90]), ("karna", "KARNA - STANDS APART", [200, 200, 210])])],
        {"t": at("b1", "बीच में"), "dur": 3.4, "mid": ["arjuna", "bhishma"], "text": "ARJUNA vs BHISHMA", "col": [120, 200, 255]},
        {"t": at("b1", "दाईं"), "dur": 3.4, "mid": ["dhrishtadyumna", "drona"], "text": "DHRISHTADYUMNA vs DRONA", "col": [255, 130, 130]},
        {"t": at("b1", "बाईं"), "dur": 4.0, "mid": ["bhima", "bhanumat"], "text": "BHIMA vs THE KALINGAS", "col": [255, 150, 60]},
        {"t": join + 0.2, "dur": 2.8, "link": ["abhimanyu", "dhrishtadyumna"], "text": "ABHIMANYU AND SATYAKI JOIN", "col": [255, 196, 110]},
        {"t": send + 0.2, "dur": 2.6, "link": ["duryodhana", "bhanumat"], "text": "DURYODHANA SENDS THE KALINGAS", "col": [255, 90, 90]},
        {"t": shak + 0.2, "dur": 2.2, "hero": "shakradeva", "text": "KALINGA PRINCE SHAKRADEVA FALLS", "col": [150, 230, 120], "dy": 10},
        {"t": ca, "dur": 3.4, "hero": "bhishma", "text": "ARJUNA CUTS DOWN THE LINES BEHIND BHISHMA", "col": [140, 210, 255], "pulse": True, "dy": 14},
        {"t": kfall + 0.2, "dur": 3.0, "hero": "bhanumat", "text": "BHANUMAT FALLS", "col": [120, 220, 150], "dy": 10},
        {"t": i07s + 0.1, "dur": 3.2, "hero": "bhishma", "text": "BHISHMA TEARS THROUGH THE LINES", "col": [255, 253, 240], "pulse": True, "dy": 14},
        {"t": rl + 0.6, "dur": 3.4, "link": ["dhrishtadyumna", "arjuna"], "text": "DHRISHTADYUMNA RALLIES THE LINES", "col": [255, 196, 110]},
    ],
    "strikes": [
        {"t": t("go", 62) + 2.2, "from": "arjuna", "to": "bhishma", "big": True, "impact": "smash", "push": False, "text": "THE TWO FORMATIONS COLLIDE", "dur": 3.0, "fly": 0.5, "col": [255, 230, 170]},
        {"t": bow - 1.2, "from": "drona", "to": "dhrishtadyumna", "big": True, "impact": "cleave", "text": "DRONA BREAKS THE BOW", "dur": 2.6, "fly": 0.6, "col": [255, 200, 120]},
        {"t": stand - 0.3, "from": "dhrishtadyumna", "to": "drona", "impact": "ricochet", "text": "DHRISHTADYUMNA STANDS", "dur": 2.4, "fly": 0.6, "col": [255, 196, 110]},
        {"t": shak - 1.0, "from": "bhima", "to": "shakradeva", "impact": "slam", "text": "BHIMA'S MACE", "dur": 2.0, "fly": 0.6, "col": [255, 170, 80]},
        {"t": kfall - 1.0, "from": "bhima", "to": "bhanumat", "big": True, "impact": "smash", "push": True, "text": "BHIMA'S MACE", "dur": 2.6, "fly": 0.6, "col": [255, 170, 80]},
        {"t": at("b4", "बाण") - 0.4, "from": "arjuna", "to": "bhishma", "impact": "ricochet", "text": "ARJUNA'S ARROWS", "dur": 2.6, "fly": 0.6, "col": [140, 210, 255]},
        {"t": hes - 0.6, "from": "bhishma", "to": "arjuna", "impact": "crit", "text": "ARJUNA HOLDS BACK", "dur": 2.8, "fly": 0.6, "col": [235, 235, 255]},
        {"t": i07s + 0.4, "from": "bhishma", "to": "satyaki", "impact": "thunder", "text": "BHISHMA'S ARROWS", "dur": 2.4, "fly": 0.6, "col": [255, 253, 240]},
        {"t": at("i07", "भीष्म और द्रोण") + 0.6, "from": "drona", "to": "abhimanyu", "impact": "spear", "text": "DRONA'S ARROWS", "dur": 2.4, "fly": 0.6, "col": [255, 200, 120]},
    ],
    **({} if SHORT else {"night": {"t0": t("night0", 100), "t1": DUR - 0.5, "fires": [[28, 52, 1], [58, 38, 1], [90, 30, 1], [122, 38, 1], [152, 52, 1], [90, 284, 0]]}}),
}
S["hud"] = {"title": ["KURUKSHETRA", "YUDDHA KA DOOSRA DIN"], "titleUntil": 3.5, "legend": [], "legendWindow": [0, 0]}
S["toll"] = {"t0": t("toll", 106), "heading": "END OF DAY 2", "notes": ["BOTH ARMIES BLEED", "NO COMMANDER FALLS"],
             "tomorrow": "DAY 3 OF 18 - SIXTEEN DAYS REMAIN", "bgA": 0.5}

# ------------------------------------------------------------ audio
tr = [*BASE_SFX, *conch_sfx(conch),
      {"op": "swell", "t0": conch + 1, "t1": min(t("night0", 100), DUR - 4), "g": 0.12},
      {"op": "swell", "t0": d0, "t1": kfall + 3, "g": 0.2}, {"op": "swell", "t0": i07s, "t1": arj_end + 2, "g": 0.2},
      {"op": "bell", "t": kfall, "f": 147, "d": 4, "g": 0.35},
      {"op": "bell", "t": t("toll", 106), "f": 196, "d": 6, "g": 0.5}]
audio_block(S, N, "projects/pixel-mahabharat-day2-intro", "projects/pixel-mahabharat-day2-intro/music/dawn_of_kurukshetra.mp3", DUR,
            gain={"b2": 1.2, "i08": 1.5}, tail={"i08": [0.3, 2.2]}, tr=tr)
S["overlay"] = base["overlay"]
write(S, "mahabharat_day2_intro")
