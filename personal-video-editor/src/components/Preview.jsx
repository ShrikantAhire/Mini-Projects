/**
 * Center panel: real-time preview canvas (video + overlays + captions) and transport.
 * Overlays can be dragged directly on the canvas.
 */
import { useEffect, useRef, useState } from 'react';
import { Input, BlobSource, ALL_FORMATS, CanvasSink } from 'mediabunny';
import { useEditor } from '../store/project.js';
import { PlaybackEngine } from '../lib/playback.js';
import { engineRef } from '../lib/engineRef.js';
import { sizeFor } from '../lib/render.js';
import { totalDuration, formatTime, clamp } from '../lib/time.js';
import { hasWebCodecs } from '../lib/media.js';
import { importVideo } from '../lib/session.js';
import { Play, Pause, SkipBack, Upload } from './icons.jsx';

const ASPECT_OPTIONS = ['9:16', '16:9', '1:1', '4:5', 'original'];

export default function Preview() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const fileRef = useRef(null);
  const url = useEditor((s) => s.media.url);
  const file = useEditor((s) => s.media.file);
  const status = useEditor((s) => s.media.status);
  const aspect = useEditor((s) => s.project.aspect);
  const mediaMeta = useEditor((s) => s.project.media);
  const project = useEditor((s) => s.project);
  const playing = useEditor((s) => s.playing);
  const playhead = useEditor((s) => s.playhead);
  const [box, setBox] = useState({ w: 0, h: 0 });

  const { W, H } = sizeFor(aspect, 540, mediaMeta);

  // create the engine once per source file
  useEffect(() => {
    if (!url) return;
    const st = useEditor.getState;
    let sink = null;
    if (hasWebCodecs() && file) {
      // frame grabber used only for scrubbing into cross-dissolves
      const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
      sink = input.getPrimaryVideoTrack().then((t) => (t ? new CanvasSink(t, { height: 540 }) : null)).catch(() => null);
    }
    const engine = new PlaybackEngine({
      video: videoRef.current,
      canvas: canvasRef.current,
      getProject: () => st().project,
      getAssets: () => st().assets,
      onTime: (t) => st().setPlayhead(t),
      onState: (p) => st().set({ playing: p }),
      holdFrameAt: async (t) => {
        const s = await sink;
        const wc = s && (await s.getCanvas(t));
        return wc?.canvas || null;
      },
    });
    engineRef.current = engine;
    engine.seek(st().playhead);
    // keep the paused frame in sync with edits (trim, undo, ...)
    const unsub = useEditor.subscribe((s, prev) => {
      if (s.project.clips !== prev.project.clips && !engine.playing) engine.seek(s.playhead);
    });
    return () => {
      unsub();
      engine.destroy();
      engineRef.current = null;
    };
  }, [url, file]);

  // fit canvas into the available area
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const scale = Math.min((r.width - 24) / W, (r.height - 24) / H);
      setBox({ w: Math.max(0, W * scale), h: Math.max(0, H * scale) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [W, H]);

  // redraw immediately when the canvas size changes
  useEffect(() => engineRef.current?.draw(), [W, H]);

  const total = totalDuration(project.clips);

  // ---- drag overlays on the canvas ----
  const drag = useRef(null);
  const onPointerDown = (e) => {
    const eng = engineRef.current;
    if (!eng) return;
    const r = canvasRef.current.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const py = ((e.clientY - r.top) / r.height) * H;
    const hit = [...eng.hitBoxes].reverse().find((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
    const st = useEditor.getState();
    if (!hit) {
      if (st.selection?.kind === 'overlay') st.select(null);
      return;
    }
    const ov = st.project.overlays.find((o) => o.id === hit.id);
    st.select({ kind: 'overlay', id: hit.id });
    st.beginGesture();
    drag.current = { id: hit.id, sx: e.clientX, sy: e.clientY, ox: ov.x, oy: ov.y, r };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const nx = clamp(d.ox + (e.clientX - d.sx) / d.r.width, 0, 1);
    const ny = clamp(d.oy + (e.clientY - d.sy) / d.r.height, 0, 1);
    useEditor.getState().updateOverlay(d.id, (o) => ((o.x = nx), (o.y = ny)), true);
  };
  const onPointerUp = () => {
    if (drag.current) useEditor.getState().endGesture();
    drag.current = null;
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-neutral-900">
      <div ref={wrapRef} className="relative flex min-h-0 flex-1 items-center justify-center">
        {url ? (
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            data-testid="preview-canvas"
            style={{ width: box.w, height: box.h }}
            className="rounded-sm bg-black shadow-2xl shadow-black/60"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
          />
        ) : (
          <button
            onClick={() => fileRef.current.click()}
            className="flex h-64 w-[28rem] max-w-[90%] flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-neutral-700 text-neutral-400 hover:border-cyan-400 hover:text-cyan-300"
          >
            <Upload size={36} />
            <div className="text-base font-semibold text-neutral-200">
              {status === 'missing' ? 'Re-import your video to continue this project' : 'Drop a video here'}
            </div>
            <div className="text-sm">MP4, WebM or MOV. Nothing leaves your computer.</div>
          </button>
        )}
        <input ref={fileRef} type="file" accept="video/*,.mov,.mkv" hidden onChange={(e) => e.target.files[0] && importVideo(e.target.files[0])} />
        {/* hidden source video: decoded and painted onto the canvas */}
        <video ref={videoRef} src={url || undefined} playsInline preload="auto" crossOrigin="anonymous" className="pointer-events-none absolute h-px w-px opacity-0" />
        {status === 'analyzing' && <div className="absolute right-3 top-3 rounded bg-black/60 px-2 py-1 text-xs text-neutral-300">Analyzing audio…</div>}
      </div>

      <div className="flex h-12 shrink-0 items-center gap-3 border-t border-neutral-800 px-4">
        <button className="btn-icon" title="Go to start" onClick={() => engineRef.current?.seek(0)} disabled={!url}>
          <SkipBack size={16} />
        </button>
        <button
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black hover:bg-cyan-300 disabled:opacity-30"
          title="Play / pause (Space)"
          data-testid="play"
          disabled={!url}
          onClick={() => engineRef.current?.toggle()}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <div className="font-mono text-sm tabular-nums text-neutral-300">
          <span className="text-white">{formatTime(playhead, true)}</span> / {formatTime(total, true)}
        </div>
        <div className="flex-1" />
        <label className="text-xs text-neutral-400">Canvas</label>
        <select
          className="field !w-auto"
          value={aspect}
          data-testid="aspect"
          onChange={(e) => useEditor.getState().commit((p) => (p.aspect = e.target.value))}
        >
          {ASPECT_OPTIONS.map((a) => (
            <option key={a} value={a}>
              {a === 'original' ? 'Original' : a}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
