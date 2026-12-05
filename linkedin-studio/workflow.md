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
1. Publisher is Buffer (Shrikant's choice, 5 Dec 2026; Typefully's monthly publish limit was used up). Media goes in by public file URL (the repo's raw GitHub links). Free plan: no first comment, so Shrikant pastes it after posting.
2. Add a row to the Notion Content Queue (Publisher = Buffer, Approved by me ticked by Shrikant).
3. Schedule or post only after Shrikant approves the post.
4. Paid tools (video credits, Apollo, etc.) need Shrikant's yes first, every time.

## Visual style (Shrikant's brand kit, "Modern AI". Use for every image, GIF, carousel and video)
| Colour | Hex | Role |
|---|---|---|
| Forest Green | #10251D | Primary: dark slide and video backgrounds |
| Warm Off-white | #F5F3EC | Background: light slides, text on dark |
| Lime | #B7E36A | Accent: highlights on dark, CTA backgrounds |
| Charcoal | #202522 | Text on light backgrounds |
| Muted Sage | #8B958C | Secondary: lines, small labels on dark only |
| White | #FFFFFF | Contrast |

Rules from the kit:
- No bright AI gradients. Flat, consistent dark green + off-white + lime.
- Reels and videos: forest green background, off-white text, lime highlights.
- Carousels: alternate off-white and forest green slides.
- Headlines: bold, charcoal (on off-white) or off-white (on green).
- Important words: lime on green slides, forest green on off-white slides (lime on off-white is unreadable).
- CTA: lime background with dark (forest green or charcoal) text.
- Muted Sage fails contrast on off-white for body text: use it only for lines, dividers and small labels on green.
- Font: Inter (bold 700 headlines, 500 body).
- Footer on every visual: "AI with Shrikant" small, bottom left.
