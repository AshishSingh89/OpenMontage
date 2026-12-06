# Proposal Director - Character Animation Pipeline

## Goal

Present character-animation concepts that are honest about local rigged motion,
reuse, cost, and runtime choice.

## Required Proposal Elements

Each option must include:

- characters and roles,
- visual style (see "Visual Identity (Required)": taste profile, `visual-style.md`,
  and the named locations),
- action complexity,
- rig reuse strategy,
- sample plan,
- audio architecture,
- music plan,
- render runtime options,
- cost estimate,
- honest limitation note.

## Visual Identity (Required)

Character animation fails quietly when the world around the characters is a single
reused set. Motion can be excellent while the video still reads as thin. Lock the
visual identity **at proposal**, before any character or background asset exists.

1. **Taste profile.** Read `skills/meta/taste-direction.md`. Write
   `production_plan.taste_profile` with a specific design read (not adjectives),
   the three dials (`visual_variance`, `motion_intensity`, `information_density`),
   `palette_discipline`, `layout_variation`, and `anti_patterns`. For narrative
   pieces, set `visual_variance` deliberately: a story with one location and one
   camera is a decision, not a default.
2. **Visual style file.** Write `projects/<project-id>/artifacts/visual-style.md`
   using `.agents/skills/visual-style/SKILL.md` (Create mode). It must define:
   - palette with a **role** for every key colour (what each colour means),
   - how the world is layered (far / mid / near, and what crosses in front of
     the characters),
   - camera language (push-ins, pans, close-ups) and the pace of change,
   - the lighting and atmosphere vocabulary (mist, light shafts, glow),
   - one **recurring visual device** that carries the story across scenes,
   - the mood arc from the first scene to the last.
   Reference style files from earlier projects may be read as examples of depth
   and structure, but never copied: each story gets its own world.
3. **World plan.** In the proposal, list the distinct locations or set-ups the
   story will visit (name them), and state where close-ups are used. If the user
   wants a single setting, record that as an explicit choice in the decision log
   (`category: "visual_identity"`, subject "Number of locations") with the
   alternatives considered.
4. **Approval.** The taste profile, the visual style file, and the world plan are
   presented at this gate with the concept. Do not move to script until the user
   has approved them.

Record the visual identity choice in `decision_log` (`category: "visual_identity"`).

## Runtime Selection

Read `skills/meta/animation-runtime-selector.md` before recommending a runtime.

When both Remotion and HyperFrames are available:

- Remotion: best when the final composition needs deterministic React-rendered
  video, captions, audio, scene JSON, and final MP4 governance.
- HyperFrames: best when the character scene is HTML/SVG/GSAP-heavy and benefits
  from web-native authoring, lint, validate, and registry blocks.
- FFmpeg: post-processing only. Do not pick FFmpeg as the primary runtime for
  character acting.

Present both Remotion and HyperFrames to the user before recommending one.
Record the alternatives considered in the decision log as
`render_runtime_selection`, including why `hyperframes` was accepted or rejected.
Wait for user approval before locking `render_runtime`.

## Sample-First Rule

Before full production, propose a 10-15 second sample containing:

- one main character,
- one expression change,
- one body action,
- one camera/background treatment,
- one audio/music cue if relevant.

Do not batch-generate all assets until this sample is approved.

## Cost Honesty

Local rigging is cheap at render time but expensive in authoring complexity.
Report the difference:

- asset generation cost,
- TTS/music cost,
- local render cost,
- manual complexity risk.

---

## Gate Reminder (Binding)

This stage gates on human approval (`human_approval_default: true`). After review passes:
checkpoint with `status="awaiting_human"`, present the summary (the Backlot board renders
the artifact), and **END YOUR TURN**. Do not start the next stage in the same response.
Approval is per-gate — an earlier "go ahead" does not cover this gate.
