# The Human Why: video editor workflow

A repeatable setup for turning a finished Human Why video into short vertical cuts (1080x1920, 30 fps).

## Folders

| Folder | What goes in it |
|---|---|
| `references/` | Videos, screenshots and notes you want the edit to look or feel like. Pull reference clips here with yt-dlp. |
| `raw-footage/project-N/` | Source material for one project. `a-roll/` holds the voiceover (the spine of the edit). `assets/` holds everything else: images, character art, SFX, music, fonts, scene code. |
| `brand-kit/` | The rules every edit follows. `colors.md` is the palette and how to use it. `motion-rules.md` is the anti-static checklist each render is checked against. |
| `storyboards/` | One file per project (`project-N.md`): a scene-by-scene plan (B1, B2...) with visuals, accent colour, motion, captions and SFX. Nothing renders until the storyboard is approved. |
| `exports/` | Finished renders (`project-N-30s.mp4`) and their contact sheets. |

## Workflow

1. Copy the source voiceover to `raw-footage/project-N/a-roll/` and its assets to `assets/`.
2. Transcribe the voiceover with Whisper to get word timings.
3. Write `storyboards/project-N.md` and get it approved.
4. Build and render the cut (Remotion or HyperFrames), mix to -14 LUFS with FFmpeg.
5. Render a contact sheet (one frame every 3 seconds) and check it against `brand-kit/motion-rules.md`.

## Tools

FFmpeg (render, mix, loudness), whisper.cpp (word timings), yt-dlp (reference downloads), Remotion and HyperFrames (motion builds).
