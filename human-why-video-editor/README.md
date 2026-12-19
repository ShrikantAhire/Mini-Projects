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

## Build files

| Path | What it does |
|---|---|
| `remotion/` | The Remotion project. `src/kit.tsx` holds the shared brand pieces (palette, springs, stick figures, captions, grain, vignette, progress bar). `src/Project1.tsx` holds the scenes. |
| `build/captions.py` | Word timings for captions, spread across each sentence's measured start and end (used while Whisper has no model in the cloud session). |
| `build/audio.py` | Places the voiceover from the storyboard's edit list, synthesizes the SFX and builds the music bed. |
| `build/mix.sh` | Ducks the music under the voice and normalises the mix to -14 LUFS. |

## Re-render project 1

```bash
cd remotion && npm install
npx remotion render src/index.ts Project1 out/project-1-silent.mp4 --codec=h264 --crf=18
cd .. && python3 build/audio.py raw-footage/project-1/a-roll remotion/src/captions.json remotion/out/audio
build/mix.sh remotion/out/audio remotion/out/audio/mix.wav
ffmpeg -i remotion/out/project-1-silent.mp4 -i remotion/out/audio/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest exports/project-1-30s.mp4
```

Preview and tweak scenes live with `npx remotion studio src/index.ts` inside `remotion/`.
