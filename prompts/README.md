# prompts/

Finished prompt files live here, one per video (for example `rag_explainer_prompt_497.md`).

Files arrive from the prompt generator (saved to `~/Downloads`) and are copied in with:

```bash
make pull-prompt FILE=~/Downloads/rag_explainer_prompt_497.md
```

After you confirm, the helper (`tools/pull_prompt.py`) copies the file here and launches `claude` to read it
and follow it. Add `NORUN=1` to copy only and print the command instead.

The helper never moves, edits or deletes the original,
and never overwrites a file already here (a numeric suffix is added instead).
