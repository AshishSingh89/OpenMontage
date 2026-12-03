# Edit Director - Animation Pipeline

## When To Use

This stage turns the scene plan into an animatic-grade edit plan. Timing is the product.

## Prerequisites

| Layer | Resource | Purpose |
|-------|----------|---------|
| Schema | `schemas/artifacts/edit_decisions.schema.json` | Artifact validation |
| Prior artifacts | `state.artifacts["assets"]["asset_manifest"]`, `state.artifacts["scene_plan"]["scene_plan"]`, `state.artifacts["script"]["script"]` | Assets, timing plan, and beats |
| Playbook | Active style playbook | Motion and typography rules |

## Process

### 1. Protect Hold Time

After key reveals, plan enough time for the viewer to process the frame. Do not stack every scene edge to edge with motion.

### 2. Stagger Secondary Elements

Primary element first, supporting elements second. The edit decisions should reinforce hierarchy.

### 3. Keep Motion Meaningful

Motion should signal:

- emphasis,
- transition,
- transformation,
- contrast.

### 4. Use Metadata For Timing Detail

Recommended metadata keys:

- `hold_windows`
- `stagger_rules`
- `transition_map`
- `scene_timing_notes`

### 5. Attention Pacing & Motion Direction

Maintain a deliberate visual-attention rhythm across the complete video timeline.

**Mandatory attention-reset cadence:** Plan a meaningful, perceptible visual attention reset approximately every 5–6 seconds during active content. Treat this as a requirement for a meaningful visual change, not a requirement to add a particular animation or create a new scene. Do not allow an interval to drift beyond 6 seconds without a clear editorial reason.

- Measure cadence on the actual video timeline, using narration/audio timestamps when available; do not count scenes or estimate from script length.
- Align resets with a phrase, story beat, reveal, emotional turn, or informational transition wherever possible.
- A reset may be a composition/reframe change, camera move, new relevant visual, character action or expression, selective kinetic typography, keyword highlight, diagram/callout, or meaningful change in visual state.
- Use the least intrusive treatment that creates a perceptible refresh and reinforces the content. A subtle change is valid; a zoom, cut, or text animation is not mandatory.
- Avoid repeating the same treatment consecutively. Respect the active style playbook.
- Protect readability and dwell time. Do not interrupt a key phrase, reveal, or emotional hold merely to hit a timestamp. If a moment needs to breathe, use a restrained in-shot change or document the justified timing exception.
- Use only effects supported by the selected production path. If a planned treatment is unsupported, choose an existing supported alternative.

Before finalising, check the timeline for meaningful resets at roughly 5–6-second intervals, confirm they are content-led and varied, and record any justified exceptions. Preserve all existing sequencing, transition, timing, and rendering behaviour outside these additive decisions.

### 6. Quality Gate

- key information has enough dwell time,
- movement clarifies hierarchy,
- transitions stay consistent,
- the edit remains readable on the target platform.

## Common Pitfalls

- Overcrowding the timeline with continuous motion.
- Revealing all elements at once.
- Letting stylistic motion reduce readability.
