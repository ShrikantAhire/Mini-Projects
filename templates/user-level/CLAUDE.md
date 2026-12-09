# Global working rules (all projects)

Copy this file to `~/.claude/CLAUDE.md` on your computer. It loads in every Claude Code session on that machine. Repo-level `CLAUDE.md` files add to it.

## Token hygiene
- Read files with grep or line ranges before opening whole files.
- For notebooks and large data files, read the failing cell or a sample of up to 20 rows, not the whole file.
- Don't spawn subagents for lookups that one search or file read can answer.
- Load only the connector tools the task needs. Don't load a whole server's tools to use one.
- Keep answers short unless I ask for detail.
- If the context is above 50% or the task changes, suggest `/compact` (with a focus) or `/clear` before continuing.
- Haiku is the default for formatting, renaming and small fixes. If a task needs deep analysis or a large refactor, suggest that I switch to Opus with `/model` and wait for my answer.

## Quality guardrails
- Never cut the visibility of code or text a change touches. Read the full function, cell or section you are editing.
- Keep every constraint I give in the first message in view until the task is done.
- Don't disable or remove a connector mid-task if the task still needs it.
- Token savings never justify skipping a verification step.

## Audit
- When I type `/session-hygiene` or ask about token use, run the session-hygiene skill.
