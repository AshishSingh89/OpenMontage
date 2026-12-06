#!/usr/bin/env python3
"""Scaffold the next day's intro from the Day 2 look.   python3 battle_engine/new_day.py 3 [--from 2]
Creates (never overwrites):
  battle_engine/scenarios/make_intro_day3.py       copy of the Day N generator: edit formations, heroes, paths, fights, callouts, strikes
  battle_engine/scenarios/intro_lines_day3.json    copy of the narration lines: REWRITE the text (keep ids; add/remove ids in the generator too)
  battle_engine/thumbnail/template_day3.html       thumbnail wording
  projects/pixel-mahabharat-day3-intro/{vo_hi1,music,thumb}/
and prints the checklist.  Soldier counts: take meta.soldiers from the previous day's meta.soldiers minus its meta.fell."""
import re, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
n = sys.argv[1]; src = sys.argv[sys.argv.index("--from") + 1] if "--from" in sys.argv else str(int(n) - 1)
word = {"2": "दूसरा", "3": "तीसरा", "4": "चौथा", "5": "पाँचवाँ", "6": "छठा", "7": "सातवाँ", "8": "आठवाँ", "9": "नौवाँ", "10": "दसवाँ"}
def sub(txt):
    txt = txt.replace(f"day{src}", f"day{n}").replace(f"Day {src}", f"Day {n}").replace(f"DAY {src}", f"DAY {n}").replace(f"day {src}", f"day {n}")
    return txt.replace(word.get(src, "@@"), word.get(n, "@@" + n))
S = ROOT / "battle_engine"
pairs = [(S / f"scenarios/make_intro_day{src}.py", S / f"scenarios/make_intro_day{n}.py"),
         (S / f"scenarios/intro_lines_day{src}.json", S / f"scenarios/intro_lines_day{n}.json"),
         (S / f"thumbnail/template_day{src}.html", S / f"thumbnail/template_day{n}.html")]
for a, b in pairs:
    if not a.exists(): print("missing source", a); continue
    if b.exists(): print("exists, left alone:", b); continue
    b.write_text(sub(a.read_text())); print("created", b.relative_to(ROOT))
for d in ("vo_hi1", "music", "thumb"): (ROOT / f"projects/pixel-mahabharat-day{n}-intro/{d}").mkdir(parents=True, exist_ok=True)
print(f"""
Next, in order:
 1. Rewrite scenarios/intro_lines_day{n}.json (one idea per line, ~10 chars/s pace, every style ends 'projected, clearly audible on a phone speaker').
    Tone audit every sentence (2-3 off-tone lines per video is the norm).
 2. Edit make_intro_day{n}.py: formations (vyuha), heroes, meta.soldiers/fell, paths, fights, strikes (ONLY narrated major attacks get an effect),
    callouts (every super/prime pixel and his place in the formation; no commander line).  Time everything with N.at("line", "phrase").
 3. Rebuild FROM THE JSON, then TTS (a stale JSON voices old text):
      python3 battle_engine/scenarios/make_intro_day{n}.py && .venv/bin/python battle_engine/audio.py battle_engine/scenarios/mahabharat_day{n}_intro.json tts
      rm the wavs you changed first; check by Whisper transcription.  Rebuild again so timings use the new wavs.
 4. Put the music in projects/pixel-mahabharat-day{n}-intro/music/ (self-generated or user-supplied; never library tracks: Content ID claims).
 5. Iterate cheap: SHORT=1 python3 ...make_intro_day{n}.py ; P=projects/pixel-mahabharat-day{n}-intro PREVIEW=1 battle_engine/render_intro.sh battle_engine/scenarios/mahabharat_day{n}_intro_short.json p1 intro_day{n}
 6. Final: P=projects/pixel-mahabharat-day{n}-intro THUMB=1 TEMPLATE=battle_engine/thumbnail/template_day{n}.html battle_engine/render_intro.sh <short json> final_v1 intro_day{n}
    (needs ~5 GB free disk; close other apps: Resolve + render ran the Mac out of memory once)
 7. Upload: see 'Publishing' in battle_engine/README.md.
""")
