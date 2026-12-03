# Edit Director - Cinematic Pipeline

## When To Use

This stage turns the beat map into a paced cinematic timeline. Rhythm and restraint matter more than effect count.

## Prerequisites

| Layer | Resource | Purpose |
|-------|----------|---------|
| Schema | `schemas/artifacts/edit_decisions.schema.json` | Artifact validation |
| Prior artifacts | `state.artifacts["assets"]["asset_manifest"]`, `state.artifacts["scene_plan"]["scene_plan"]`, `state.artifacts["script"]["script"]` | Assets, hero frames, beat map |
| Playbook | Active style playbook | Typography and transition consistency |

## Process

### 1. Cut By Emotion First

Cuts should follow:

- emotional emphasis,
- reveal timing,
- musical turns,
- visual contrast.

Do not optimize only for information density.

### 2. Protect Strong Moments

If a look, line, or gesture is doing the work, let it live. Do not over-cover it with extra inserts.

### 3. Use Sound To Push The Edit

Ambience, impacts, dropouts, and music changes should help create momentum between scenes.

### 4. Use Metadata For Timing Logic

Recommended metadata keys:

- `beat_timing`
- `audio_turns`
- `title_card_windows`
- `reframe_notes`

### 5. Attention Pacing & Motion Direction

Maintain a meaningful visual-attention refresh approximately every 5–6 seconds across active content. This is a requirement for a perceptible visual change, not for a cut, transition, or conspicuous effect.

- Measure against the actual edit timeline and narration/audio timestamps where available, not scene count.
- Connect resets to emotional emphasis, a reveal, a change in story beat, musical turn, or meaningful visual information.
- Prefer restrained options consistent with cinematic storytelling: motivated reframing, shot-size change, camera movement, subject gesture, a relevant source-led insert, or a selective title/keyword treatment.
- A continuous shot can contain a reset; do not cut solely to satisfy the cadence.
- Vary treatments and avoid decorative motion. Protect strong performances, source footage, emotional holds, and reveal dwell time.
- If preserving a powerful moment requires a longer interval, retain the moment and record the reason; do not damage the emotional arc to meet a timestamp mechanically.
- Use only supported production capabilities and preserve all existing editorial and human-approval rules.

Quality check: review the timeline for meaningful attention refreshes at roughly 5–6-second intervals, confirm each is motivated and style-consistent, and note justified exceptions.

### 6. Quality Gate

- the emotional arc is intact,
- reveals land clearly,
- title cards are sparse and timed with intent,
- strong moments are not buried under coverage.

## Common Pitfalls

- Overcutting emotional material.
- Using speed ramps or flashy transitions by default.
- Letting title cards replace editorial clarity.
