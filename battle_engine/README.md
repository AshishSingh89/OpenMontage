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
