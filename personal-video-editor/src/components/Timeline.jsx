/**
 * Bottom panel: ruler, overlay track, video track (thumbnails), audio track (waveform),
 * captions track, playhead. Supports scrub, zoom, select, trim handles, overlay drag.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor } from '../store/project.js';
import { layoutClips, totalDuration, formatTime, clamp, MIN_CLIP } from '../lib/time.js';
import { seek, engineRef } from '../lib/engineRef.js';
import { timelineWords, buildChunks } from '../lib/captions/timeline.js';
import { Undo, Redo, Scissors, Trash, ZoomIn, ZoomOut, Maximize } from './icons.jsx';

const LABEL_W = 84;
const H = { ruler: 24, overlay: 30, video: 56, audio: 46, captions: 28 };
const TICK_STEPS = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
const OVERLAY_COLORS = { text: 'bg-violet-500/80 border-violet-300', emoji: 'bg-amber-500/80 border-amber-200', image: 'bg-emerald-600/80 border-emerald-300' };

export default function Timeline() {
  const project = useEditor((s) => s.project);
  const pps = useEditor((s) => s.pxPerSec);
  const selection = useEditor((s) => s.selection);
  const past = useEditor((s) => s.past.length);
  const future = useEditor((s) => s.future.length);
  const media = useEditor((s) => s.media);
  const silencePreview = useEditor((s) => s.silencePreview);
  const st = useEditor.getState;
  const scroller = useRef(null);
  const [view, setView] = useState({ left: 0, width: 1000 });

  const layout = useMemo(() => layoutClips(project.clips), [project.clips]);
  const total = totalDuration(project.clips);
  const contentW = Math.max(view.width, total * pps + 200);

  const chunks = useMemo(
    () => buildChunks(timelineWords(project.clips, project.captions.words), project.captions.settings?.maxWords ?? 3),
    [project.clips, project.captions.words, project.captions.settings?.maxWords],
  );

  // fit to width when a new video comes in
  const fit = () => {
    const w = scroller.current?.clientWidth || 1000;
    if (total > 0) st().set({ pxPerSec: clamp((w - 60) / total, 2, 400) });
  };
  const mediaKey = project.media?.name;
  useEffect(() => {
    fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaKey]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const update = () => setView({ left: el.scrollLeft, width: el.clientWidth });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    el.addEventListener('scroll', update);
    // ctrl/cmd + wheel zooms around the cursor
    const onWheel = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left + el.scrollLeft;
      const tAtCursor = x / st().pxPerSec;
      const next = clamp(st().pxPerSec * (e.deltaY < 0 ? 1.15 : 1 / 1.15), 2, 400);
      st().set({ pxPerSec: next });
      requestAnimationFrame(() => (el.scrollLeft = tAtCursor * next - (e.clientX - r.left)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', update);
      el.removeEventListener('wheel', onWheel);
    };
  }, [st]);

  // ---- scrubbing on ruler / empty space ----
  const scrub = (e) => {
    const el = scroller.current;
    const r = el.getBoundingClientRect();
    const toT = (cx) => clamp((cx - r.left + el.scrollLeft) / st().pxPerSec, 0, totalDuration(st().project.clips));
    engineRef.current?.pause();
    seek(toT(e.clientX));
    const move = (ev) => seek(toT(ev.clientX));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const onEmptyDown = (e) => {
    if (e.target !== e.currentTarget) return;
    st().select(null);
    scrub(e);
  };

  const zoom = (f) => st().set({ pxPerSec: clamp(pps * f, 2, 400) });
  const step = TICK_STEPS.find((s) => s * pps >= 70) || 600;
  const firstTick = Math.floor(view.left / pps / step) * step;
  const ticks = [];
  for (let t = firstTick; t <= (view.left + view.width) / pps + step && t <= total + step; t += step) ticks.push(t);

  const selectedClip = selection?.kind === 'clip' ? project.clips.find((c) => c.id === selection.id) : null;

  return (
    <div className="flex h-[300px] shrink-0 flex-col border-t border-neutral-800 bg-neutral-950" data-testid="timeline">
      {/* toolbar */}
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-neutral-800 px-2">
        <button className="btn-icon" title="Undo (Ctrl+Z)" disabled={!past} onClick={() => st().undo()}>
          <Undo size={16} />
        </button>
        <button className="btn-icon" title="Redo (Ctrl+Shift+Z)" disabled={!future} onClick={() => st().redo()}>
          <Redo size={16} />
        </button>
        <div className="mx-1 h-5 w-px bg-neutral-800" />
        <button className="btn-icon" title="Split at playhead (S)" data-testid="split" disabled={!total} onClick={() => st().splitAtPlayhead()}>
          <Scissors size={16} />
        </button>
        <button className="btn-icon" title="Delete selected (Delete)" disabled={!selection} onClick={() => st().deleteSelection()}>
          <Trash size={16} />
        </button>
        <div className="ml-3 text-xs text-neutral-500">
          {project.clips.length} clip{project.clips.length === 1 ? '' : 's'} · {formatTime(total, true)}
          {selectedClip && ` · selected ${formatTime((selectedClip.srcOut - selectedClip.srcIn) / selectedClip.speed, true)} @ ${selectedClip.speed}x`}
        </div>
        <div className="flex-1" />
        <button className="btn-icon" title="Zoom out" onClick={() => zoom(1 / 1.5)}>
          <ZoomOut size={16} />
        </button>
        <input
          type="range"
          className="!w-28"
          min={Math.log(2)}
          max={Math.log(400)}
          step={0.01}
          value={Math.log(pps)}
          onChange={(e) => st().set({ pxPerSec: Math.exp(+e.target.value) })}
        />
        <button className="btn-icon" title="Zoom in" onClick={() => zoom(1.5)}>
          <ZoomIn size={16} />
        </button>
        <button className="btn-icon" title="Fit timeline" onClick={fit}>
          <Maximize size={16} />
        </button>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* track labels */}
        <div className="shrink-0 border-r border-neutral-800 text-[11px] uppercase tracking-wide text-neutral-500" style={{ width: LABEL_W }}>
          <div style={{ height: H.ruler }} />
          <div className="flex items-center px-3" style={{ height: H.overlay }}>Overlays</div>
          <div className="flex items-center px-3" style={{ height: H.video + 4 }}>Video</div>
          <div className="flex items-center px-3" style={{ height: H.audio + 4 }}>Audio</div>
          <div className="flex items-center px-3" style={{ height: H.captions }}>Captions</div>
        </div>

        <div ref={scroller} className="scrollbar-thin relative min-w-0 flex-1 overflow-x-auto overflow-y-hidden">
          <div className="relative" style={{ width: contentW, height: '100%' }} onPointerDown={onEmptyDown}>
            {/* ruler */}
            <div className="relative cursor-ew-resize border-b border-neutral-800" style={{ height: H.ruler }} onPointerDown={(e) => (e.stopPropagation(), scrub(e))}>
              {ticks.map((t) => (
                <div key={t} className="pointer-events-none absolute bottom-0 h-2 border-l border-neutral-600" style={{ left: t * pps }}>
                  <span className="absolute -top-3.5 left-1 whitespace-nowrap font-mono text-[10px] text-neutral-500">{formatTime(t)}{step < 1 ? `.${Math.round((t % 1) * 10)}` : ''}</span>
                </div>
              ))}
            </div>

            {/* overlay track */}
            <div className="relative" style={{ height: H.overlay }} onPointerDown={onEmptyDown}>
              {project.overlays.map((o) => (
                <OverlayBar key={o.id} o={o} pps={pps} selected={selection?.id === o.id} />
              ))}
            </div>

            {/* video track */}
            <div className="relative my-0.5" style={{ height: H.video }} onPointerDown={onEmptyDown}>
              {layout.map(({ clip, start, end, index }) => (
                <ClipBlock key={clip.id} clip={clip} index={index} start={start} end={end} pps={pps} selected={selection?.id === clip.id} thumbs={media.thumbs} duration={project.media?.duration || 0} kind="video" />
              ))}
              <SilenceMarks cuts={silencePreview} clips={project.clips} pps={pps} />
            </div>

            {/* audio track */}
            <div className="relative my-0.5" style={{ height: H.audio }} onPointerDown={onEmptyDown}>
              {layout.map(({ clip, start, end, index }) => (
                <ClipBlock key={clip.id} clip={clip} index={index} start={start} end={end} pps={pps} selected={selection?.id === clip.id} analysis={media.analysis} kind="audio" />
              ))}
              <SilenceMarks cuts={silencePreview} clips={project.clips} pps={pps} />
            </div>

            {/* captions track */}
            <div className="relative" style={{ height: H.captions }} onPointerDown={onEmptyDown}>
              {chunks.map((c, i) => (
                <div
                  key={i}
                  title={c.words.map((w) => w.text).join(' ')}
                  onPointerDown={(e) => (e.stopPropagation(), seek(c.tStart))}
                  className="absolute top-1 h-[22px] cursor-pointer overflow-hidden whitespace-nowrap rounded border border-sky-300/50 bg-sky-600/60 px-1 text-[11px] leading-[20px] text-white"
                  style={{ left: c.tStart * pps, width: Math.max(4, (c.tEnd - c.tStart) * pps - 1) }}
                >
                  {c.words.map((w) => w.text).join(' ')}
                </div>
              ))}
            </div>

            <Playhead pps={pps} scroller={scroller} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Playhead({ pps, scroller }) {
  const t = useEditor((s) => s.playhead);
  const playing = useEditor((s) => s.playing);
  const x = t * pps;
  // keep the playhead in view while playing
  useEffect(() => {
    const el = scroller.current;
    if (!el || !playing) return;
    if (x > el.scrollLeft + el.clientWidth - 40 || x < el.scrollLeft) el.scrollLeft = x - 80;
  }, [x, playing, scroller]);
  return (
    <div className="pointer-events-none absolute top-0 bottom-0 z-20 w-px bg-white" style={{ left: x }}>
      <div className="absolute -left-[5px] top-0 h-3 w-[11px] rounded-b-sm bg-white" />
    </div>
  );
}

/** Red bands where the silence remover will cut (preview before applying). */
function SilenceMarks({ cuts, clips, pps }) {
  if (!cuts?.length) return null;
  const bands = [];
  let start = 0;
  for (const c of clips) {
    for (const cut of cuts) {
      if (!cut.enabled) continue;
      const a = Math.max(cut.start, c.srcIn);
      const b = Math.min(cut.end, c.srcOut);
      if (b > a) bands.push({ l: start + (a - c.srcIn) / c.speed, r: start + (b - c.srcIn) / c.speed });
    }
    start += (c.srcOut - c.srcIn) / c.speed;
  }
  return bands.map((b, i) => (
    <div key={i} className="pointer-events-none absolute top-0 bottom-0 z-10 border-x-2 border-red-400 bg-red-600/60 bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgba(0,0,0,0.35)_6px_12px)]" style={{ left: b.l * pps, width: Math.max(1, (b.r - b.l) * pps) }} />
  ));
}

function ClipBlock({ clip, index, start, end, pps, selected, thumbs, analysis, duration, kind }) {
  const st = useEditor.getState;
  const canvasRef = useRef(null);
  const width = Math.max(2, (end - start) * pps);

  // paint thumbnails or waveform for this clip's source range
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const w = Math.min(4096, Math.round(width));
    const h = cv.clientHeight || 40;
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    const k = w / width; // canvas px per css px (<1 when clip is huge)
    const srcAt = (x) => clip.srcIn + (x / k / pps) * clip.speed;
    if (kind === 'video' && thumbs?.length) {
      const tw = (thumbs[0].canvas.width / thumbs[0].canvas.height) * h * k;
      for (let x = 0; x < w; x += tw) {
        const s = srcAt(x + tw / 2);
        const idx = clamp(Math.floor((s / duration) * thumbs.length), 0, thumbs.length - 1);
        ctx.drawImage(thumbs[idx].canvas, x, 0, tw, h);
      }
    } else if (kind === 'audio' && analysis) {
      const { rms, peak, step } = analysis;
      ctx.fillStyle = clip.muted ? '#525252' : '#34d399';
      const mid = h / 2;
      const gain = clip.muted ? 0.3 : Math.min(2, clip.volume);
      for (let x = 0; x < w; x++) {
        const a = Math.floor(srcAt(x) / step);
        const b = Math.max(a + 1, Math.floor(srcAt(x + 1) / step));
        let p = 0;
        let r = 0;
        for (let i = a; i < b && i < peak.length; i++) {
          if (peak[i] > p) p = peak[i];
          if (rms[i] > r) r = rms[i];
        }
        const ph = Math.min(mid, p * gain * mid * 1.6);
        ctx.globalAlpha = 0.45;
        ctx.fillRect(x, mid - ph, 1, ph * 2);
        const rh = Math.min(mid, r * gain * mid * 2.4);
        ctx.globalAlpha = 1;
        ctx.fillRect(x, mid - rh, 1, rh * 2);
      }
    }
  }, [clip, width, pps, thumbs, analysis, duration, kind]);

  const onDown = (e) => {
    e.stopPropagation();
    st().select({ kind: 'clip', id: clip.id });
  };

  const trim = (side) => (e) => {
    e.stopPropagation();
    st().select({ kind: 'clip', id: clip.id });
    st().beginGesture();
    const x0 = e.clientX;
    const { srcIn, srcOut, speed } = clip;
    const maxSrc = st().project.media?.duration ?? srcOut;
    const move = (ev) => {
      const dt = ((ev.clientX - x0) / st().pxPerSec) * speed;
      st().updateClip(
        clip.id,
        (c) => {
          if (side === 'l') c.srcIn = clamp(srcIn + dt, 0, srcOut - MIN_CLIP * speed);
          else c.srcOut = clamp(srcOut + dt, srcIn + MIN_CLIP * speed, maxSrc);
        },
        true,
      );
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      st().endGesture();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const tr = clip.transitionIn?.type;
  return (
    <div
      onPointerDown={onDown}
      data-testid={`${kind}-clip`}
      className={`group absolute top-0 h-full overflow-hidden rounded-md border ${selected ? 'border-white ring-1 ring-white' : kind === 'video' ? 'border-cyan-700' : 'border-emerald-800'} ${kind === 'video' ? 'bg-cyan-950' : 'bg-emerald-950/70'}`}
      style={{ left: start * pps, width: width - 1 }}
    >
      <canvas ref={canvasRef} className="pointer-events-none h-full w-full" />
      {kind === 'video' && (
        <div className="pointer-events-none absolute left-1 top-0.5 rounded bg-black/60 px-1 text-[10px] text-white">
          {clip.speed !== 1 && `${clip.speed}x `}
          {clip.muted && '🔇 '}
          {(clip.filters.bw || clip.filters.brightness !== 100 || clip.filters.contrast !== 100 || clip.filters.saturation !== 100) && 'fx'}
        </div>
      )}
      {kind === 'video' && index > 0 && tr !== 'cut' && (
        <div className="pointer-events-none absolute left-0 top-0 h-full w-3 bg-gradient-to-r from-white/70 to-transparent" title={tr} />
      )}
      {/* trim handles */}
      <div onPointerDown={trim('l')} className={`absolute left-0 top-0 h-full w-2 cursor-ew-resize bg-white/0 hover:bg-white/80 ${selected ? 'bg-white/70' : ''}`} />
      <div onPointerDown={trim('r')} className={`absolute right-0 top-0 h-full w-2 cursor-ew-resize bg-white/0 hover:bg-white/80 ${selected ? 'bg-white/70' : ''}`} />
    </div>
  );
}

function OverlayBar({ o, pps, selected }) {
  const st = useEditor.getState;
  const drag = (mode) => (e) => {
    e.stopPropagation();
    st().select({ kind: 'overlay', id: o.id });
    st().beginGesture();
    const x0 = e.clientX;
    const { start, end } = o;
    const move = (ev) => {
      const dt = (ev.clientX - x0) / st().pxPerSec;
      st().updateOverlay(
        o.id,
        (ov) => {
          if (mode === 'move') {
            const s = Math.max(0, start + dt);
            ov.start = s;
            ov.end = s + (end - start);
          } else if (mode === 'l') ov.start = clamp(start + dt, 0, end - 0.1);
          else ov.end = Math.max(start + 0.1, end + dt);
        },
        true,
      );
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      st().endGesture();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const label = o.type === 'image' ? o.name || 'Image' : o.text;
  return (
    <div
      onPointerDown={drag('move')}
      className={`absolute top-1 h-[22px] cursor-grab overflow-hidden whitespace-nowrap rounded border px-2 text-[11px] leading-[20px] text-white ${OVERLAY_COLORS[o.type]} ${selected ? 'ring-1 ring-white' : ''}`}
      style={{ left: o.start * pps, width: Math.max(6, (o.end - o.start) * pps) }}
    >
      {label}
      <div onPointerDown={drag('l')} className="absolute left-0 top-0 h-full w-1.5 cursor-ew-resize hover:bg-white/80" />
      <div onPointerDown={drag('r')} className="absolute right-0 top-0 h-full w-1.5 cursor-ew-resize hover:bg-white/80" />
    </div>
  );
}
