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


### Narrative Pacing, Attention Direction & Dramatic Rhythm

Maintain an engaging cinematic rhythm while preserving the emotional integrity and continuity of the footage.

#### Pacing
- Identify dramatic escalation, emotional pauses, revelations, conflicts and moments of resolution.
- Vary pacing according to narrative intensity.
- Use faster visual progression during action and confrontation.
- Use slower pacing during emotional exchanges and important dramatic reveals.

#### Attention Resets
- Target a meaningful visual attention reset approximately every 5–6 seconds.
- Align resets with dialogue, character reactions, narrative developments and dramatic beats.
- Use reframing, punch-ins, camera movement, reaction shots and relevant visual emphasis.
- Do not introduce arbitrary cuts simply to satisfy the interval.

#### Attention Direction
- Guide the viewer towards the speaking character, important expressions, objects and significant environmental details.
- Use camera movement, composition, shot changes and visual emphasis to establish focal priority.
- Ensure the viewer understands where to look during important narrative moments.

#### Dramatic Motion
- Use quick punch-ins and abrupt zooms to reinforce surprise, confrontation, tension and revelations.
- Use deliberate camera movement for emotional and atmospheric moments.
- Introduce pauses and visual holds to increase the impact of important moments.
- Vary motion intensity according to dramatic context.

#### Preservation
- Preserve existing cinematic direction, source-footage integrity and continuity.
- Do not introduce unnecessary effects or movements.
- Use only supported editing and rendering capabilities.

### 5. Quality Gate

- the emotional arc is intact,
- reveals land clearly,
- title cards are sparse and timed with intent,
- strong moments are not buried under coverage.

## Common Pitfalls

- Overcutting emotional material.
- Using speed ramps or flashy transitions by default.
- Letting title cards replace editorial clarity.
