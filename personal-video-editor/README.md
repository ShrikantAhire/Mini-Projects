# Personal Video Editor

A fast, local video editor for creator videos. It runs entirely in your browser: no login, no backend, no uploads, no API keys.

Drop in a video, cut the silences, add word-by-word captions, export an MP4 for YouTube or Reels/Shorts.

![Editor](docs/screenshots/05-captions-hormozi.png)

## Run it

You need Node.js 18 or newer.

```bash
cd personal-video-editor
npm install
npm run dev
```

Open http://localhost:5173 in **Chrome or Edge** (best support). Safari 17+ and Firefox 130+ also work, with a few limits listed below.

For a production build: `npm run build`, then `npm run preview` (or serve the `dist/` folder with any static file server).

## What it does

| Area | Features |
| --- | --- |
| Timeline | Import one MP4/WebM/MOV, video track with thumbnails, audio waveform track, overlay track, captions track. Play, pause, scrub, zoom (buttons, slider or Ctrl+scroll). Split at playhead, delete clip, trim by dragging clip edges. Undo/redo (100 steps). |
| Silence remover | Detects silences below a threshold (default -35 dB) lasting longer than a minimum (default 0.5s). Both adjustable. Optional padding (default 0.15s). Shows the list of cuts and red bands on the timeline before you apply. Untick any cut to keep it. One undo step. |
| Auto captions | Local Whisper speech-to-text (word timestamps), or import `.srt` / `.vtt`. Three styles: Big bold center (Hormozi), Lower third, Karaoke highlight. Controls for font, size, position, colours, outline, background box, max words per line, uppercase. Edit any line inline. Export captions as `.srt`. |
| Editing tools | Per-clip speed (0.5x, 1x, 1.25x, 1.5x, 2x), volume up to 400%, normalize to -1 dBFS, mute. Canvas presets 9:16, 16:9, 1:1, 4:5, original, plus crop zoom/pan. Text overlays, emoji stickers, PNG/image overlays (drag them on the preview). Transitions: cut, fade, cross-dissolve. Filters: brightness, contrast, saturation, B&W. |
| Export | Real-time preview with captions and overlays. Presets: YouTube 1080p 16:9, Reels/Shorts 1080×1920 9:16, 720p fast. Progress bar with time left, estimated file size before you start. |
| Saving | The project auto-saves: edits to localStorage, the video and images to IndexedDB. Reload the page and you are back where you were. |

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| Space | Play / pause |
| S | Split clip at playhead |
| Delete / Backspace | Delete selected clip or overlay |
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Shift + Z, Ctrl + Y | Redo |
| ← / → | Step one frame (Shift: one second) |
| Ctrl/Cmd + scroll | Zoom the timeline |
| Esc | Clear selection |

## How it works

- **Edit model.** One source video. The edit is a list of clips, each a source range `[srcIn, srcOut)` with its own speed, volume, filters and incoming transition. Clips sit end to end on the timeline. Captions are stored in *source* time, so they stay in sync when you cut, trim or change speed.
- **Preview** (`src/lib/playback.js`). A hidden `<video>` element plays through the clip list. Each frame is painted onto a canvas by `renderFrame()` (`src/lib/render.js`), which also draws overlays and captions. Audio goes through Web Audio so volume can go above 100%.
- **Export** (`src/lib/export.js`). The same `renderFrame()` draws every output frame, so the export matches the preview.
  - Fast path: WebCodecs through [mediabunny](https://mediabunny.dev). Source frames are decoded, composited, encoded to H.264 (VP9/AV1 if H.264 is unavailable) and muxed to MP4. Audio is mixed offline (`src/lib/audioRender.js`), with a WSOLA time-stretch so sped-up clips keep their pitch, and encoded as AAC (Opus where the browser has no AAC encoder). This runs faster than real time: the 20-second test edit exported at 1080×1920 in 13 seconds.
  - Fallback: if WebCodecs is missing, MediaRecorder records the canvas while the edit plays in real time. Output is MP4 where the browser can record MP4, otherwise WebM.
  - ffmpeg.wasm is not used.
- **Silence detection** (`src/lib/silence.js`). Audio is decoded once into a 10ms loudness envelope, which also draws the waveform. Runs below the threshold longer than the minimum become cuts, minus the padding on each side. Clicks shorter than 30ms inside a silence are ignored.
- **Transcription** (`src/lib/transcribe.js`, `src/lib/whisper.worker.js`). Whisper runs in a Web Worker via transformers.js / ONNX Runtime Web. The first run downloads the model from the Hugging Face hub (about 40 MB for Tiny) and the browser caches it, so later runs work offline. Audio never leaves your machine. The Web Speech API is not used because browsers only offer it for live microphone input, not for transcribing a file.

## Project structure

```
src/
  App.jsx                    layout, keyboard shortcuts, drag-and-drop
  store/project.js           zustand store: project state, undo/redo, auto-save, edit actions
  components/
    TopBar.jsx
    LeftPanel.jsx            Media, Text, Stickers tabs (+ hosts Captions and Silence)
    CaptionsPanel.jsx        Whisper, SRT/VTT import/export, style picker and controls
    SilencePanel.jsx         silence detection settings and cut preview
    Preview.jsx              preview canvas, transport, overlay dragging
    Inspector.jsx            clip / overlay / canvas properties
    Timeline.jsx             ruler, tracks, trimming, scrubbing, zoom
    ExportPanel.jsx          presets, size estimate, progress, download
  lib/
    time.js                  timeline ↔ source time math
    render.js                the compositor used by preview and export
    playback.js              PlaybackEngine (preview + real-time export fallback)
    export.js                WebCodecs export + MediaRecorder fallback
    audioRender.js           offline audio mix, WSOLA speed change
    media.js                 decoding, loudness envelope, thumbnails
    silence.js               silence detection
    transcribe.js            Whisper wrapper   whisper.worker.js  the worker
    session.js               import / restore / image assets
    db.js                    IndexedDB helpers
    captions/
      styles.js              caption style registry  ← add styles here
      timeline.js            source words → timeline words → on-screen chunks
      parse.js               SRT/VTT parsing, SRT export
```

## Adding a new caption style

Caption styles live in `src/lib/captions/styles.js`. A style is a plain object with a `draw()` function that paints one on-screen chunk of words onto the canvas. The same function draws the preview and the export.

1. Add an object next to `hormozi`, `lowerThird` and `karaoke`:

```js
/** Words appear one at a time, like typing. */
const typewriter = {
  id: 'typewriter',                 // saved in the project, keep it stable
  name: 'Typewriter',               // label in the Captions panel
  description: 'Words appear one by one.',
  // applied when the user picks the style; they can tweak everything after
  defaults: { font: 'Inter', weight: 600, size: 56, positionY: 0.8, uppercase: false, outline: 6, maxWords: 6 },

  // chunk:  { words: [{ text, tStart, tEnd }], tStart, tEnd }  (timeline seconds)
  // active: index of the word being spoken, or -1
  // s:      merged settings (see DEFAULT_SETTINGS)
  // frame:  { W, H, t, unit }  canvas size, current time, unit = px per 1080p pixel
  draw(ctx, chunk, active, s, { W, H, unit }) {
    ctx.font = fontString(s, unit);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const shown = chunk.words.slice(0, active + 1).map((w) => (s.uppercase ? w.text.toUpperCase() : w.text));
    const { boxes } = layoutWords(ctx, shown, W * 0.86, s.size * unit * 1.2);
    boxes.forEach((b) => strokeFill(ctx, b.text, W / 2 + b.x, H * s.positionY + b.y, s.color, s.outline * unit, s.outlineColor));
  },
};
```

2. Register it:

```js
export const CAPTION_STYLES = [hormozi, lowerThird, karaoke, typewriter];
```

3. Optional: give it a mini preview in the style picker by adding a case to `StyleSwatch` in `src/components/CaptionsPanel.jsx`. Without one it shows a karaoke-style swatch with its name.

Helpers you can use in `styles.js`: `fontString()`, `layoutWords()` (centred word wrapping, returns a box per word), `strokeFill()` (outlined text), `roundRect()`, `hexToRgba()`. Sizes are in "1080p pixels"; multiply by `unit` so they scale with the output resolution.

## Tested flow

Tested with a 31-second sample (synthesized speech with seven pauses, 1280×720 H.264) in headless Chromium:

1. **Import** → 1 clip, thumbnails and waveform ready.
2. **Remove silences** (defaults) → 7 cuts, 31.0s → 20.8s.
3. **Auto captions** (Whisper Tiny English) → 52 words in about 15s including the first model download, Big bold center style on a 9:16 canvas.
4. Dissolve on one cut, fade plus 1.5x on another clip, emoji sticker.
5. **Export Reels/Shorts 9:16** → 1080×1920, 30fps, H.264 MP4, 19.7s, 19.6 MB (estimate was 20.0 MB), 13s to export. ffmpeg found no remaining silence over 0.4s.

Screenshots of each step are in `docs/screenshots/`.

## Known limits

- **One source video per project.** Multi-file projects and a second audio track (music) are not built yet.
- **Cross-dissolve** blends from a frozen last frame of the outgoing clip into the live incoming clip. Clips don't overlap in time, so the edit length doesn't change.
- **Whisper Tiny** is fast but sometimes misplaces a sentence's last word. Use Base or Small for better timing, and fix any word inline in the Captions panel.
- **Audio codec.** Chrome on Linux has no AAC encoder, so exports there use Opus inside MP4 (plays in browsers, VLC, YouTube and Instagram uploads; some older desktop players may not play it). Chrome on Windows/macOS and Safari export AAC.
- **Filters** use canvas `ctx.filter`. Older Safari versions ignore it.
- **Real-time fallback export** (no WebCodecs) needs the tab to stay visible while it records.
- **Big files.** Audio is decoded in full for export, so very long videos (an hour or more) need a lot of memory.
