# Token hygiene process

Goal: spend fewer tokens per session without lowering the quality of the work.

## What loads automatically, and what doesn't

| Piece | Loads every session? | Where it lives |
|---|---|---|
| Repo `CLAUDE.md` | Yes, in this repo | `CLAUDE.md` at the repo root |
| Global `CLAUDE.md` | Yes, every repo on your computer | `~/.claude/CLAUDE.md` |
| SessionStart hook | Yes, runs at startup and adds its output to context | `~/.claude/settings.json` |
| `session-hygiene` skill | Only its name and one-line description. The steps load when you type `/session-hygiene` or ask about token use | `.claude/skills/session-hygiene/` (repo) or `~/.claude/skills/session-hygiene/` (global) |

A skill can't run itself at session start. The rules in `CLAUDE.md` and the hook reminder do that job.

## The process

### Stage 0: One-time setup (per computer)
1. Install the global files (see "Install on your computer" below).
2. In each project, disable connectors that project never uses: `/mcp`, pick the server, disable. This is the biggest saving.
3. Remove duplicate connectors (the same app connected directly and through Composio, or one listed twice).
4. Fix or remove servers that fail or need authentication you never complete.

### Stage 1: Start of every session
1. Read the hook reminder.
2. Run `/context` and check the total. A fresh session above about 30% means connectors or skills need another cut.
3. State the task and every constraint in your first message.

### Stage 2: During the session
1. Point Claude at files, cells or rows, not whole datasets.
2. Use Haiku for small edits. Switch to Opus with `/model` only for deep analysis or large refactors.
3. At about 50% context, run `/compact` with a focus line, for example `/compact keep the chart fix and the no-new-dependencies rule`.
4. When the task changes, run `/clear` and start fresh.

### Stage 3: End of session
1. Commit and push what matters. The cloud container is deleted later.
2. Run `/cost` or `/usage` if you want to track spend over time.

### Stage 4: Weekly review
1. Run `/session-hygiene` once a week, or after you add a connector or skill.
2. Act on the rows it marks as "none" or "low" risk.

## Quality guardrails
These rules win over any token rule:
- Claude reads the full function, cell or section it edits.
- Constraints from your first message stay in view until the task is done, including after `/compact`.
- No connector is disabled while the current task needs it.
- No verification step is skipped to save tokens.

## Install on your computer
Run these on your own machine, from this repo's folder.

1. Global rules:
   ```bash
   mkdir -p ~/.claude
   cp templates/user-level/CLAUDE.md ~/.claude/CLAUDE.md
   ```
   If `~/.claude/CLAUDE.md` already exists, paste the sections in instead of overwriting it.

2. Global skill:
   ```bash
   mkdir -p ~/.claude/skills
   cp -r .claude/skills/session-hygiene ~/.claude/skills/
   ```

3. Startup hook: open `~/.claude/settings.json`. If it doesn't exist, copy `templates/user-level/settings.json` there. If it exists, add the `SessionStart` block from the template inside its `hooks` object. Don't replace the whole file: that would delete your other settings.

4. Check the JSON is valid:
   ```bash
   jq -e '.hooks.SessionStart[] | select(.matcher == "startup") | .hooks[] | .command' ~/.claude/settings.json
   ```
   It should print the reminder command. An error means the JSON is broken, and Claude Code then ignores the whole file.

## Test checklist
Tick each one after install.

- [ ] Start a new session. The reminder line appears in context (ask Claude "what did the startup hook say?").
- [ ] Ask "what are the token hygiene rules?" Claude answers from `CLAUDE.md` without reading files.
- [ ] Type `/session-hygiene`. Claude asks for `/context` and `/mcp` output and changes nothing.
- [ ] Paste the outputs. The report starts with the answer, then a table with Action, Where, Est. saving and Risk to quality, under about 300 words.
- [ ] No row suggests disabling a connector the current task needs.
- [ ] Ask for a quick check mid-task above 50% context. Claude suggests `/compact` with a focus line that keeps your first-message constraints.
- [ ] Run `/hooks`. The SessionStart hook is listed.
