# Mini-Projects: working rules

This repo holds practice notebooks for NumPy, Pandas and Matplotlib.

## Token hygiene
- Read files with grep or line ranges before opening whole files.
- For notebooks, read the failing cell or a few cells, not the whole file. Use `jq` or a short Python script to pull out one cell.
- Don't paste full datasets. Paste the error, the failing cell, or a sample of up to 20 rows.
- Haiku is the default for formatting, renaming and small fixes. If a task needs deep analysis or a large refactor, suggest that I switch to Opus with `/model` and wait for my answer. You can't switch models yourself.
- Don't spawn subagents for lookups that one search or file read can answer.
- Keep answers short unless I ask for detail.
- If the context is above 50% or the task changes, suggest `/compact` (with a focus) or `/clear` before continuing.
- When I type `/session-hygiene` or ask about token use, run the session-hygiene skill. The full process is in `docs/token-hygiene.md`.

## Quality guardrails
- Never cut the visibility of code a change touches. Read the full function or cell you are editing.
- Keep every constraint I give in the first message in view until the task is done.
- Don't disable or remove a connector mid-task if the task still needs it.

## Code conventions
- Use pandas and NumPy idioms that match the existing notebooks.
- Keep each notebook self-contained: imports at the top, outputs cleared before committing.
- Don't add dependencies without asking.

## Git
- Develop on the branch the session names. Don't push to `main`.
- Don't open a pull request unless I ask.
