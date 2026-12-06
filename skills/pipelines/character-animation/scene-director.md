# Scene Director - Character Animation Pipeline

## Goal

Produce a `scene_plan` where each scene is feasible for rigged character
animation.

## Scene Planning Fields

For each scene, include:

- character IDs,
- emotional beat,
- action sequence,
- camera/framing,
- background,
- props,
- effects,
- required assets,
- transition notes.

Use `type: "character_scene"` for rigged character acting scenes. Store
character-specific detail in `character_actions`; do not put per-scene acting
data in arbitrary metadata because the shared `scene_plan` schema rejects
unknown per-scene fields.

## World-Building and Variety (Required)

Before planning scenes, read the approved `production_plan.taste_profile` in the
proposal packet and `projects/<project-id>/artifacts/visual-style.md`. The scene
plan is where that identity becomes concrete. Do not add new per-scene fields (the
schema rejects them); put the detail in the existing `background`, `camera/framing`,
`effects`, and `transition notes` fields.

For every scene:

- `background` names the specific location from the approved world plan, not a
  generic "forest" or "clearing", and which layers sit far, mid, and near.
- `camera/framing` states shot size (wide, medium, close-up) and the camera move.
  The camera is never "static wide" for the whole scene unless the beat is a
  deliberate hold, and then the hold is named as acting.
- `effects` uses the atmosphere vocabulary from `visual-style.md` (mist, light,
  glow, dust) and says what crosses in front of the characters.
- The recurring visual device from `visual-style.md` appears where the story
  needs it, and not decoratively elsewhere.

Across the whole plan:

- Use the number of distinct locations the proposal approved. Do not collapse the
  story into one set because it is cheaper to build.
- Alternate shot sizes. Include at least one close-up on a face for each main
  character, and vary the wide shots with at least one change of angle or camera
  position. A video that is entirely wide two-shots fails review.
- The palette follows the colour roles in `visual-style.md`; flag any scene that
  needs a colour the style file does not define and update the style file with the
  user's approval rather than improvising.

**Distinctness check (run before checkpointing):** could these backgrounds belong
to any other story? Does the scene list look like one set re-lit? If yes, revise.
List the result in the review notes.

## Complexity Budget

Prefer fewer, stronger shots:

- one establish,
- one action beat,
- one reaction beat,
- one resolution beat.

Avoid scenes that require many unique views or complex physical contact unless
the user approved that complexity.

---

## Gate Reminder (Binding)

This stage gates on human approval (`human_approval_default: true`). After review passes:
checkpoint with `status="awaiting_human"`, present the summary (the Backlot board renders
the artifact), and **END YOUR TURN**. Do not start the next stage in the same response.
Approval is per-gate — an earlier "go ahead" does not cover this gate.
