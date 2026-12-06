# Pixel battle engine

Turns a scenario file into a pixel-art battle video (vertical 1080x1920, 30 fps) using AKPixelEffects.
The engine knows how to draw armies, formations, heroes, platoons, arrows, clashes, big blows and the
corner duel panel. The scenario says what happens.

```bash
node battle_engine/engine.mjs battle_engine/scenarios/kurukshetra_day1.json out.mp4
node battle_engine/engine.mjs <scenario> <outprefix> --still 7,61.5      # PPM stills, for quick checks
NOTEXT=1 META=meta.json node battle_engine/engine.mjs <scenario> notext.mp4   # no baked text; meta for the Remotion overlay
CUES=cues.json node battle_engine/engine.mjs <scenario> x.mp4            # audio cue times, then exits
```

Status: the Day 1 scenario renders pixel-identical to the old `projects/pixel-mahabharat-day1/make.mjs`
(checked at 7, 61.5, 100, 120 and 140 s). Audio and the Remotion text overlay are scenario-driven too (see below).

## Scenario file

| Key | What it holds |
|---|---|
| `meta` | title, board size (units), fps, duration, `soldiers` (starting strength per army), `fell` (estimated losses per army), fades, final dim |
| `armies` | `[bottom, top]`: id, name, colour `c`, highlight `hi` |
| `tiers` | tier definitions. `regular` = the pixels that make up an army. A hero names one tier. `shape`: `chariot` (pill with wheels and pennant) or `disc` (circle); `r`, `glow`, and `label` timing |
| `layout` | grid area, spacing, and the clear radius around each hero |
| `formations` | one per army: `shape` = `polygon` (points), `disc` (center, radius, concentric `rings` with gaps) or `rect`; plus a `name` shown at the start |
| `motion` | `deploy` (armies swoop in), `advance` (both armies close the gap), `retreat` |
| `heroes` | id, name, army, x, y, colour, `tier`; optional `lone` (walks alone), `sits`, `companion` (e.g. Krishna's name plate and blue charioteer) |
| `paths` | per hero: start time and keyframes `[t, x, y]`; `null` means back to the formation. His platoon follows |
| `clashes` | two platoons merge into a loose scrum while their heroes trade arrows: `A`, `B`, `ha`, `hb`, `t0`, `t1` |
| `fights` | the casualty script, in order: `volley` (src, dst, n), `melee` (a, b, rate, dust), `lane` (a hero cutting through the enemy) |
| `duels` | `specs` (the corner panel fights: who, when, beat list with kind, style, charge, knockout, shatter, storm) and `looks` (clothes and colours per hero) |
| `captions` | `[t0, t1, [lines]]` banner text |
| `environment` | trees, rocks, wheels, shields, tents, poles, fire pits |
| `events` | conch rings, a roar ring, a halo that follows one hero |
| `hud` | title, legend and its window |
| `toll` | end screen heading, per-army notes, tomorrow line |

Duel beat kinds: `deflect`, `miss` (with `dodge`: back, leap, slide, duck), `hit` (`big`, `ko`, `charge`),
`flag`, `boulder`, plus a `shatter` flag on the hit that breaks it. Arrow styles: wind, fire, triple, ring,
holy, rain, spear, lightning, brahma. `storm: true` turns the panel into the fire-and-lightning scene.

## Audio

The scenario's `audio` block holds the speech lines (id, kind narration/dialogue, who, t, text, voice, style), a voice per
speaker, tempo per kind, the SFX `track` (an ordered list: arrows, rally, booms, deaths, duels from the engine's cues, plus
conch, boom, bell, horn, swell at fixed times; `"T0"`/`"T1"` mean the toll times), the music (file, start, fades, gain) and the
mix (duck threshold/ratio, bed and voice gain, loudness).

```bash
CUES=cues.json node battle_engine/engine.mjs <scenario> x.mp4                    # engine cue times
.venv/bin/python battle_engine/audio.py <scenario> tts                           # Gemini TTS for lines with no wav yet
python3 battle_engine/audio.py <scenario> all cues.json <video.mp4> <final.mp4>  # sfx + voice track + mix
```

Checked on Day 1: the SFX track and voice track are sample-identical to the old scripts, and the final mix has the same
audio md5 as the old `mix.sh`. `tts` is written but was not re-run (the Day 1 lines already exist).

## Text overlay

`remotion-composer/src/pixel-day1/Day1.tsx` reads `scenario.json` (copy of the scenario, placed in the Remotion public folder next
to `meta.json` and `notext.mp4`). Name plates come from `heroes` (plus a companion plate), captions, duel titles, legend, title,
toll and dialogue bubbles from `captions`, `duels.specs[].title`, `hud`, `toll` and `audio.lines` (kind `dialogue`, with `dur`),
counts from `meta.soldiers` / `meta.fell`, and the overlay's own colours and positions from the `overlay` block.
Checked on Day 1: stills at 5, 40, 50 and 140 s show the same text and layout as the v11 render.

## Still Day 1 specific

- `duelScene` assumes two archers (`A` left, `B` right) built from one rig.
- `story()` holds a few Day 1 effects beyond the `events` block.
- The overlay component and composition are still named `Day1` and the length is fixed at 4380 frames.

## Day 1 intro: locked look and settings (reuse for Day 2+)

The Day 1 intro (`scenarios/mahabharat_intro.json` full cut "v18", `mahabharat_intro_short.json` short cut "v1") is the approved look.
Both are generated by `scenarios/make_intro.py` from `scenarios/intro_lines.json` (the narration) and the voiced timing of the TTS wavs.
`SHORT=1 python3 battle_engine/scenarios/make_intro.py` builds the short cut (drops lines i04 and i08, keeps the CTA). For Day 2, copy
`make_intro.py` and `intro_lines.json`, then change the lines, paths, clashes and fights.

**Look (scenario `meta` / `layout` / `armies`)**
- Board 180x320 units, 30 fps. Native render is `AK_K=6` -> 1080x1920 (K=2 gives 360x640 previews; use those while iterating).
- `meta.generalsOnly: true`: the armies are formations of dots plus named generals only (no per-soldier figures), `layout.unit 0.5`, `layout.dot: true`.
- `meta.fxDot` (default 0.34, or `AK_DOT`): size of the effects' single-pixel stamps. Smaller means finer sparks and impacts.
- Army colours: Pandavas saffron `c=[255,140,30] hi=[255,196,110]`; Kauravas ivory `c=[236,230,208] hi=[255,253,240]`. Blue is left to Krishna.
- Camp tents, poles and shields are recoloured ivory and saffron in `engine.mjs`.
- Arrows are tiny projectiles (bucketed by distance, `DB=[30,45,65,90,120,150]`). In generals-only mode `drawArrows` is skipped.
- Impacts (`IMP` table in `engine.mjs`): slam, parry, spear, smite, ricochet, crit, plus a push dust trail. Use a different one per kind of blow.
- Prime-pixel focus rings: `spot(t)` draws a ring on the active general. Plates dock to the top or bottom so they never cover the fight (`dockPlate`, `events.dockFrom`).
- Commanders callout (`link` callout) names both generals around 11-18 s.
- Text is NOT burned into the engine render for the final: `NOTEXT=1` records plates, captions, toll and subtitles into `meta.json`, and the Remotion overlay draws them sharp (see Text overlay below).

**Audio (scenario `audio`)**
- Voice: Gemini TTS `Charon`, narrator style "grave, epic storyteller". Every line is RMS-levelled to the same loudness; `tail: [fraction, gain]` on a line lifts its last part. Style strings always end "projected, clearly audible on a phone speaker".
- Mix: music `kurukshetra.mp3` (`gain 0.55`), `duck_threshold 0.03`, `duck_ratio 4`, `bed_gain 0.7`, `voice_gain 1.9`, loudness -16 LUFS.
- Sound effects: `sfx.py` synthesises impact, slash and death stand-ins. Drop real files in `sfx_library/battle/impact*.wav`, `slash*.wav`, `death*.wav` and `op_strikes` uses them automatically (not supplied yet).
- Music file lives in `projects/pixel-mahabharat-day1/music/` (the `projects/` folder is gitignored, so keep a copy if you move machines).

**Render the whole thing**
```
battle_engine/render_intro.sh battle_engine/scenarios/mahabharat_intro_short.json short_v1 intro_short
```
Engine at K=6 (needs `--max-old-space-size=4096` on an 8 GB machine), cues, mix, then the Remotion `Intro` composition with `--props='{"dir":"<overlay dir>"}'`
reading `remotion-composer/public/<dir>/{notext.mp4,meta.json,scenario.json,audio.wav}`. Output goes to `projects/pixel-mahabharat-intro/`.
TTS for new lines first: `.venv/bin/python battle_engine/audio.py <scenario> tts`.

**Thumbnail** (formations prominent, dot colours kept, dark silhouette behind them):
`battle_engine/thumbnail/make_thumb.sh <notext.mp4> <out_dir> [second]`; edit `thumbnail/template.html` for the wording. Also writes a JPEG under 2 MB for YouTube.

**Known open items:** real impact/slash/death sound files; stacked plates can overlap in the busiest moments; the subtitle bar covers the bottom of the Pandava formation;
canon items still marked `[VERIFY]` (Bhima pushing Duryodhana back, Shalya's spear on Uttara, Abhimanyu cutting Bhishma's banner, casualty figures).

## Making the next day fast (Day 2 look is the template)

```bash
python3 battle_engine/new_day.py 3          # scaffolds make_intro_day3.py, intro_lines_day3.json, thumbnail template, project folders; prints the checklist
```
`scenarios/intro_lib.py` holds everything reusable: voiced timing from the TTS wavs (`Narration.at("b3", "भीम")`), auto tempo-matching to the Day 1
pace (10.3 ch/s), formation shrink/shift (`shrink`), hero tags (`tag_all`), callout runs, `strike()`, `slash_run()` + `sweeps()` (cuts through the
enemy ranks), and `audio_block()` with the approved mix. A day's script holds only its story: lines, formations, heroes, paths, fights, callouts, strikes.
Rebuilding Day 2 through the library is byte-identical to the pre-refactor JSON.

**Locked decisions (defaults in the library, change only on purpose)**
- Narration: Gemini `Charon`, grave measured style, ~10 chars/s (Day 1 pace). Never "brisk/quick" styles (14-20 ch/s sounded bad). One short opening line, one-line conch call, no commander line or callouts.
  **Build the scenario JSON first, then run `tts`** (TTS reads the JSON; a stale JSON voices old text). Delete the changed wavs first and check with Whisper.
- Effects only for narrated major attacks (`events.strikes`, timed with `N.at(...)`). Arjuna-type = slash (`slashes` + `sweep` behind the commander); Bhima-type = melee (`melee` fight, no arrows).
- Every super/prime pixel is called out once with his formation position (`callout_run`); small name tags follow all heroes (`tag_all`).
- Formations 15% smaller and 10 units closer (`FORM_SCALE`, `FORM_SHIFT`); soldier counts carried over from the previous day (`meta.soldiers` = previous strength - previous `fell`), larger, on dark plates, in from the edges (`COUNTS_Y`).
- Opening camera: behind the Pandavas, tilted, rising to top-down with zoom-out, no empty sides (`meta.tilt`, Remotion layer). All text, plates, captions and modals are drawn by Remotion (`NOTEXT=1`).
- Music: user-supplied or self-generated only (library tracks got Content ID claims). Bed ~5 dB under the voice, medium ducking (`MIX`).

**Render** (`render_intro.sh`): `PREVIEW=1` = 360p engine + half-scale Remotion for fast checks; `THUMB=1 TEMPLATE=...` also makes the thumbnail; the script copies the scenario for Remotion itself.
```bash
P=projects/pixel-mahabharat-dayN-intro PREVIEW=1 battle_engine/render_intro.sh battle_engine/scenarios/mahabharat_dayN_intro_short.json p1 intro_dayN
P=projects/pixel-mahabharat-dayN-intro THUMB=1 TEMPLATE=battle_engine/thumbnail/template_dayN.html battle_engine/render_intro.sh <short json> final_v1 intro_dayN
```
Final needs ~5 GB free disk (Remotion temp frames; `--jpeg-quality=80` is set) and free RAM (close Resolve/Chrome tabs; macOS ran out of memory once).

## Publishing (Day 2 learnings)
Upload through free DaVinci Resolve, channel KS Story Vault, default Private, ask before uploading.
1. Check Preferences > Internet Accounts shows the channel handle, not just the email.
2. Media page: cmd+I imports the final mp4 (cmd+shift+G types a path). Edit page: double-click the clip, click the timeline, F10 puts it on V1 (delete the old clip first; dragging does not work).
3. Deliver > YouTube 1080p: set Title, Description, Private. "Upload Thumbnail" in Resolve did NOT stick on Day 2, so set the thumbnail in YouTube Studio (Chrome file_upload works for the <1 MB thumb.jpg).
4. Add to Render Queue: if "Replace Existing File?" appears choose Rename and pick the day's project folder (Replace overwrites the previous day's render).
5. Studio refuses to Save until "made for kids" is answered; that declaration is the user's call.

## Day 2 intro (built from the Day 1 look)

`scenarios/make_intro_day2.py` + `scenarios/intro_lines_day2.json` write `mahabharat_day2_intro.json` (full, ~109 s) and, with `SHORT=1`, `mahabharat_day2_intro_short.json` (no night scene).
Same look, colours, audio mix and overlay as Day 1. Changes: Pandavas in a **Krauncha (crane)** vyuha, Kauravas in a **Garuda** vyuha; Uttara and Shweta are gone and Yuyutsu is a Pandava;
duels are Arjuna vs Bhishma (centre), Dhrishtadyumna vs Drona (right, Drona breaks his bow), Bhima vs the Kalingas (left, Bhanumat falls). Closes "16 days remain".
TTS wavs live in `projects/pixel-mahabharat-day2-intro/vo_hi1` (already generated). Render:
`battle_engine/render_intro.sh battle_engine/scenarios/mahabharat_day2_intro_short.json short_v1 intro_day2` with `P=projects/pixel-mahabharat-day2-intro`.
Stills checked at 6, 20, 45, 60, 80 s (K=2); not yet rendered at full quality or listened to.
**[VERIFY] canon:** Kaurava formation name on Day 2 (Garuda is usually Day 3), Bhanumat as Bhima's Kalinga victim, the "bow broken, horses and charioteer killed" beat, the "both sides in the thousands" casualty line (no estimate used), `meta.soldiers` = Day 1 strength minus Day 1 estimated losses (1,520,900 / 2,400,700); `meta.fell` for Day 2 is still a placeholder (8,000 each).
