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


## Narrative Pacing, Attention Direction & Motion Rhythm

### 1. Narrative Pacing
Control the visual pace to support the narration and the purpose of each moment.

- Match visual progression to the narration's natural rhythm.
- Use faster visual changes for energetic explanations, reveals, and dramatic moments.
- Use slower pacing and longer holds for emotional moments, important information, and complex visuals.
- Do not make every scene move at the same speed.
- Preserve readability and give viewers enough time to understand important visual information.

### 2. Mandatory Visual Attention Resets
Introduce a meaningful visual attention reset approximately every 5–6 seconds.

- Measure this against actual narration and video timestamps, not scene count or estimated script length.
- An attention reset must create a perceptible change in what the viewer is looking at.
- Possible techniques include reframing, zooming, changing the focal subject, introducing a relevant visual, highlighting a keyword, or changing the visual composition.
- Choose the technique that best supports the content.
- Do not add arbitrary cuts, zooms, or effects just to satisfy the interval.
- If the current visual is already dynamic, use a subtle but meaningful change instead.
- Never interrupt an important emotional or dramatic moment merely to meet the timing target.

### 3. Attention Direction
Actively guide the viewer's eyes towards the most important screen element.

Use supported visual techniques where appropriate:
- Zoom or punch-in towards the subject or relevant detail.
- Pan or reframe towards a specific screen region.
- Use arrows, callouts, highlights, or visual pointers.
- Introduce kinetic typography to emphasize important spoken words.
- Use contrast, scale, positioning, and visual hierarchy to establish the focal point.

Ensure that every movement has a clear purpose. Avoid clutter and competing focal points.

### 4. Dramatic Motion and Micro-Drama Rhythm
For dramatic storytelling, make visual changes responsive to dramatic beats.

- Use quick punch-ins, reaction close-ups, abrupt reframing, and purposeful pauses for confrontations, reveals, and emotional turning points.
- Build anticipation through controlled holds and changes in visual intensity.
- Allow important reactions and dialogue to breathe.
- Use faster motion during moments of conflict or urgency and slower motion during emotional or reflective moments.
- Keep attention resets meaningful rather than mechanically applying the same effect every 5–6 seconds.

### 5. Visual Rhythm and Variation
- Avoid repeating identical zooms, transitions, pans, or typography animations consecutively.
- Vary movement, scale, framing, and visual emphasis.
- Use motion to communicate meaning, not simply to make the video look busy.
- Maintain continuity between adjacent shots and preserve the established visual style.

### 6. Audio and Narration Synchronisation
- Synchronise visual emphasis with actual narration timestamps.
- Align important visual changes with relevant spoken words, phrases, dialogue, pauses, and meaningful audio cues.
- Do not allow visual effects to compete with dialogue or important narration.
- Respect the timing and readability of on-screen text.

### 7. Backward Compatibility
- Preserve existing scene plans, editing decisions, transitions, and rendering behaviour unless a change is explicitly required.
- Treat these rules as an additional editing layer, not a replacement for existing instructions.
- Use existing supported animation and editing capabilities.
- Do not introduce unsupported effects or alter schemas solely to accommodate these rules.

### 8. Pacing and Attention Quality Gate
Before finalising the edit, verify:

- Visual pacing supports the narration and storytelling intent.
- Meaningful attention resets occur approximately every 5–6 seconds where appropriate.
- Attention is directed towards the intended subject or screen region.
- Dramatic moments receive suitable motion, framing, and pauses.
- Visual techniques are varied rather than repetitive.
- Important text and visuals remain readable.
- Visual changes are synchronised with the actual audio and narration.
- Existing continuity, style, and editing requirements remain intact.


### 5. Quality Gate

- key information has enough dwell time,
- movement clarifies hierarchy,
- transitions stay consistent,
- the edit remains readable on the target platform.

## Common Pitfalls

- Overcrowding the timeline with continuous motion.
- Revealing all elements at once.
- Letting stylistic motion reduce readability.
