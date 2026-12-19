# Motion rules (anti-static checklist)

Every render is checked against this list before it ships.

- [ ] Slow camera drift or push-in on every scene. Never a locked frame.
- [ ] Idle micro-motion on characters: breathing, blinking, small sway.
- [ ] Spring easing only. No linear motion.
- [ ] A new visual beat every 1.5 to 3 seconds.
- [ ] An SFX on every word pop, card entrance and transition.
- [ ] Light film grain and a soft vignette.
- [ ] Captions: Ink on a Paper plate, key word in Why Orange, word-by-word highlight.

## How to check

Render a contact sheet with one frame every 3 seconds. Compare neighbouring frames: if two frames show the same framing and nothing new, that stretch broke the drift or visual-beat rule. Check SFX against the edit timeline, since a contact sheet can't show audio.
