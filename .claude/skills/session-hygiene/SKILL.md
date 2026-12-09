---
name: session-hygiene
description: Audit this session's token load and setup. Use when the user types /session-hygiene, asks to check context or token use, or asks what to disable. Reports connected servers, duplicate capabilities, skill count and context size, then suggests cuts. Makes no changes without approval.
---

# Session hygiene audit

Goal: cut token overhead without reducing what the model can see for the task at hand.

## Steps

1. **Context size.** Ask the user to run `/context` and paste the result, or state the total if it is already in the conversation. Flag anything above 50%.

2. **Connected servers.** Ask the user to run `/mcp` and paste the output. Sort the servers into:
   - Used in this repo (keep)
   - Not used in this repo (suggest disabling for this project)
   - Failing, needs authentication or not configured (suggest removing or fixing)
   - Duplicates (two servers doing the same job, e.g. Gmail direct and through Composio, or Apify listed twice)

3. **Skills.** List skills in `.claude/skills/` in this repo with `ls`. For user-level and plugin skills, read the Skills section of the `/context` output from step 1. Flag duplicates and any skill with an overlapping description.

4. **Project instructions.** Check that `CLAUDE.md` exists at the repo root and is under about 200 lines. Flag it if it is longer.

5. **Report.** Give the answer first, then a table with one row per action:

   | Action | Where | Est. saving | Risk to quality |
   |---|---|---|---|

   Rank by saving. Mark each risk as none, low or medium. Do not recommend disabling a server the repo's current task needs.

## Mid-session checkpoint

If the user asks for a quick check during a task, skip steps 2 to 4. Read the context figure, and if it is above 50%:
- List the constraints from the user's first message that must survive.
- Suggest `/compact` with a focus line that names the task and those constraints, for example `/compact keep the notebook fix plan and the no-new-dependencies rule`.
- If the task has changed, suggest `/clear` instead.

## Rules

- Do not disable servers, delete skills or edit settings. The user makes those changes in `/mcp`, settings, or by approving a file change.
- Do not guess savings. Use the numbers from `/context` and `/mcp`, and say when an estimate is rough.
- Keep the report under about 300 words unless the user asks for detail.
