# Manager workflow

The manager is the main Claude Code session. In Claude Code, sub-agents cannot start other sub-agents, so the manager starts each one.

## Per post
1. Brief: write `posts/post-NN/brief.md` (topic, pillar, format, reader, the one point, facts allowed).
2. Run in order, scoring each against rubrics.md before the next starts:
   topic-scout -> hook-writer -> body-writer -> cta-writer -> voice-editor -> visual-creator + caption-hashtags -> merger
3. Rework: below 10, send the failed items back to the same agent with the fix. Max 3 rounds.
4. Log every score and rework in `posts/post-NN/scorecard.md`.
5. Final review of the merged post. 10/10 on the merger checklist and a whole-post read.
6. Show Shrikant the post, the visual and the scorecard.

## After Shrikant approves 5 posts
1. Upload media to Typefully, create each post as a LinkedIn draft.
2. Add a row to the Notion Content Queue (Publisher = Typefully, Approved by me ticked by Shrikant).
3. Schedule only after Shrikant checks the drafts in Typefully.
4. Paid tools (video credits, Apollo, etc.) need Shrikant's yes first, every time.

## Visual style
- Background #0F1B2D (deep navy), cards #17263D, text #F4F1EA (warm white)
- Accent #F2B33D (mustard, matches the stick character's scarf), secondary #4FB3BF (teal)
- Font: Inter (bold 700 headlines, 500 body)
- Footer on every visual: "AI with Shrikant" small, bottom left
