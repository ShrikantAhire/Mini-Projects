# Post 1 brief

- Topic: I am building an 8-agent system that writes my LinkedIn posts, with a manager agent that rejects anything below 10/10.
- Pillar: 4, Build in public. Brand goal: "AI with Shrikant", someone who experiments with AI to build better systems for his own work.
- The one point: I split LinkedIn writing into 7 single-task AI agents plus a merger, and a manager agent scores every output against a pass/fail checklist and sends anything below 10/10 back, up to 3 rounds, before I approve it.
- Reader: senior people and managers in IT services and consulting who use AI for content or reports. They get a structure to copy: one task per agent, a written pass/fail checklist, a capped review loop.
- Format: carousel (PDF, 1080x1350).

## Facts allowed
- 7 single-task agents: Topic Scout, Hook Writer, Body Writer, CTA Writer, Voice Editor, Visual Creator, Caption & Hashtags
- 1 Merger agent combines approved parts
- 1 Manager agent scores each output against a pass/fail checklist. 10/10 = every item passes. Below 10 goes back with the failed items. Max 3 rework rounds, then Shrikant sees the best version and what still fails.
- Example checklist (Hook Writer): 210 characters or fewer, a specific number or concrete claim, makes sense alone, zero writing-rule breaks, beats 3 rival hooks the manager writes.
- Voice Editor checks 10 writing rules Shrikant set (e.g. no em dashes, no buzzwords like "game-changer", no "here's the kicker" tee-ups).
- Built in Claude Code. Each agent is a short instruction file.
- Shrikant approves the first 5 posts himself. After that, posts go to Typefully for scheduling on LinkedIn.
- This post itself is the first one the system wrote. (True: it is.)
- Already built before this: custom Claude skills (humanize-post, roast-my-work and others), a read-only morning brief, a Notion content queue.
- Do NOT claim time saved, engagement gains or follower numbers.
