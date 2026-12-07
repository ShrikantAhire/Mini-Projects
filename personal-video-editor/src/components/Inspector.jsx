/**
 * Right panel: properties of the selected clip or overlay, or canvas crop when nothing is selected.
 */
import { useEditor, defaultFilters } from '../store/project.js';
import { ENVELOPE_STEP, toDb } from '../lib/media.js';
import { FONTS } from '../lib/captions/styles.js';

const SPEEDS = [0.5, 1, 1.25, 1.5, 2];

export default function Inspector() {
  const selection = useEditor((s) => s.selection);
  const project = useEditor((s) => s.project);
  const clip = selection?.kind === 'clip' ? project.clips.find((c) => c.id === selection.id) : null;
  const overlay = selection?.kind === 'overlay' ? project.overlays.find((o) => o.id === selection.id) : null;
  return (
    <aside className="scrollbar-thin w-72 shrink-0 overflow-y-auto border-l border-neutral-800 bg-neutral-950 p-4" data-testid="inspector">
      {clip ? <ClipInspector clip={clip} index={project.clips.indexOf(clip)} /> : overlay ? <OverlayInspector o={overlay} /> : <CanvasInspector />}
    </aside>
  );
}

/** Range slider that records one undo step per drag. */
export function Slider({ label, value, min, max, step = 1, onChange, format = (v) => v, testid }) {
  const st = useEditor.getState;
  return (
    <div className="mb-3">
      <div className="mb-1 flex justify-between text-[11px] uppercase tracking-wide text-neutral-400">
        <span>{label}</span>
        <span className="font-mono normal-case text-neutral-300">{format(value)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        data-testid={testid}
        onPointerDown={() => st().beginGesture()}
        onPointerUp={() => st().endGesture()}
        onKeyUp={() => st().endGesture()}
        onChange={(e) => onChange(+e.target.value, true)}
      />
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="mb-5 border-b border-neutral-800 pb-4 last:border-0">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-300">{title}</div>
      {children}
    </div>
  );
}

function ClipInspector({ clip, index }) {
  const st = useEditor.getState;
  const analysis = useEditor((s) => s.media.analysis);
  const up = (fn, live) => st().updateClip(clip.id, fn, live);
  const f = clip.filters;

  const normalize = () => {
    if (!analysis) return st().notify('Audio still analyzing…');
    const a = Math.floor(clip.srcIn / ENVELOPE_STEP);
    const b = Math.ceil(clip.srcOut / ENVELOPE_STEP);
    let peak = 0;
    for (let i = a; i < b && i < analysis.peak.length; i++) peak = Math.max(peak, analysis.peak[i]);
    if (peak < 1e-4) return st().notify('This clip is silent');
    const target = 0.891; // -1 dBFS
    const vol = Math.min(4, target / peak);
    up((c) => ((c.volume = Math.round(vol * 100) / 100), (c.muted = false)));
    st().notify(`Peak was ${toDb(peak).toFixed(1)} dB → volume set to ${Math.round(vol * 100)}%`);
  };

  return (
    <div>
      <div className="panel-title">Clip {index + 1}</div>
      <Section title="Speed">
        <div className="grid grid-cols-5 gap-1">
          {SPEEDS.map((s) => (
            <button
              key={s}
              data-testid={`speed-${s}`}
              onClick={() => up((c) => (c.speed = s))}
              className={`rounded-md py-1.5 text-xs font-semibold ${clip.speed === s ? 'bg-cyan-400 text-black' : 'bg-neutral-800 hover:bg-neutral-700'}`}
            >
              {s}x
            </button>
          ))}
        </div>
      </Section>

      <Section title="Audio">
        <Slider label="Volume" value={Math.round(clip.volume * 100)} min={0} max={400} step={5} format={(v) => `${v}%`} onChange={(v, live) => up((c) => (c.volume = v / 100), live)} />
        <div className="flex gap-2">
          <button className="btn-ghost flex-1" onClick={normalize}>
            Normalize
          </button>
          <button className={`btn flex-1 ${clip.muted ? 'bg-red-500/80 text-white' : 'bg-neutral-800 hover:bg-neutral-700'}`} onClick={() => up((c) => (c.muted = !c.muted))}>
            {clip.muted ? 'Unmute' : 'Mute'}
          </button>
        </div>
      </Section>

      <Section title="Filters">
        <Slider label="Brightness" value={f.brightness} min={0} max={200} format={(v) => `${v}%`} onChange={(v, live) => up((c) => (c.filters.brightness = v), live)} />
        <Slider label="Contrast" value={f.contrast} min={0} max={200} format={(v) => `${v}%`} onChange={(v, live) => up((c) => (c.filters.contrast = v), live)} />
        <Slider label="Saturation" value={f.saturation} min={0} max={200} format={(v) => `${v}%`} onChange={(v, live) => up((c) => (c.filters.saturation = v), live)} />
        <div className="flex gap-2">
          <button className={`btn flex-1 ${f.bw ? 'bg-white text-black' : 'bg-neutral-800 hover:bg-neutral-700'}`} onClick={() => up((c) => (c.filters.bw = !c.filters.bw))}>
            B&amp;W
          </button>
          <button className="btn-ghost flex-1" onClick={() => up((c) => (c.filters = defaultFilters()))}>
            Reset
          </button>
        </div>
        <button className="mt-2 w-full text-xs text-cyan-400 hover:underline" onClick={() => st().commit((p) => p.clips.forEach((c) => (c.filters = { ...clip.filters })))}>
          Apply filters to all clips
        </button>
      </Section>

      <Section title="Transition in">
        {index === 0 ? (
          <div className="text-xs text-neutral-500">The first clip has no incoming transition.</div>
        ) : (
          <>
            <div className="mb-3 grid grid-cols-3 gap-1">
              {[
                ['cut', 'Cut'],
                ['fade', 'Fade'],
                ['dissolve', 'Dissolve'],
              ].map(([id, name]) => (
                <button
                  key={id}
                  onClick={() => up((c) => (c.transitionIn.type = id))}
                  className={`rounded-md py-1.5 text-xs font-semibold ${clip.transitionIn.type === id ? 'bg-cyan-400 text-black' : 'bg-neutral-800 hover:bg-neutral-700'}`}
                >
                  {name}
                </button>
              ))}
            </div>
            {clip.transitionIn.type !== 'cut' && (
              <Slider label="Duration" value={clip.transitionIn.duration} min={0.1} max={2} step={0.05} format={(v) => `${v.toFixed(2)}s`} onChange={(v, live) => up((c) => (c.transitionIn.duration = v), live)} />
            )}
            <button className="mt-1 w-full text-xs text-cyan-400 hover:underline" onClick={() => st().commit((p) => p.clips.forEach((c, i) => i > 0 && (c.transitionIn = { ...clip.transitionIn })))}>
              Use this transition between all clips
            </button>
          </>
        )}
      </Section>
    </div>
  );
}

function OverlayInspector({ o }) {
  const st = useEditor.getState;
  const up = (fn, live) => st().updateOverlay(o.id, fn, live);
  return (
    <div>
      <div className="panel-title">{o.type === 'image' ? 'Image overlay' : o.type === 'emoji' ? 'Sticker' : 'Text overlay'}</div>
      {o.type !== 'image' && (
        <Section title="Content">
          <textarea className="field h-20 resize-none" value={o.text} onChange={(e) => up((ov) => (ov.text = e.target.value))} />
        </Section>
      )}
      <Section title="Style">
        {o.type === 'text' && (
          <>
            <label className="label">Font</label>
            <select className="field mb-3" value={o.font} onChange={(e) => up((ov) => (ov.font = e.target.value))}>
              {FONTS.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <div className="mb-3 flex gap-3">
              <div className="flex-1">
                <label className="label">Color</label>
                <input type="color" className="h-8 w-full cursor-pointer rounded bg-transparent" value={o.color} onChange={(e) => up((ov) => (ov.color = e.target.value))} />
              </div>
              <div className="flex-1">
                <label className="label">Background</label>
                <div className="flex items-center gap-2">
                  <input type="checkbox" checked={!!o.background} onChange={(e) => up((ov) => (ov.background = e.target.checked))} />
                  <input type="color" className="h-8 w-full cursor-pointer rounded bg-transparent" value={o.bgColor || '#000000'} onChange={(e) => up((ov) => (ov.bgColor = e.target.value))} />
                </div>
              </div>
            </div>
            <Slider label="Outline" value={o.outline || 0} min={0} max={20} onChange={(v, live) => up((ov) => (ov.outline = v), live)} />
          </>
        )}
        {o.type === 'image' ? (
          <Slider label="Width" value={Math.round(o.scale * 100)} min={5} max={100} format={(v) => `${v}%`} onChange={(v, live) => up((ov) => (ov.scale = v / 100), live)} />
        ) : (
          <Slider label="Size" value={o.size} min={16} max={300} onChange={(v, live) => up((ov) => (ov.size = v), live)} />
        )}
        <Slider label="Rotation" value={o.rotation || 0} min={-45} max={45} format={(v) => `${v}°`} onChange={(v, live) => up((ov) => (ov.rotation = v), live)} />
      </Section>
      <Section title="Position & timing">
        <Slider label="X" value={Math.round(o.x * 100)} min={0} max={100} format={(v) => `${v}%`} onChange={(v, live) => up((ov) => (ov.x = v / 100), live)} />
        <Slider label="Y" value={Math.round(o.y * 100)} min={0} max={100} format={(v) => `${v}%`} onChange={(v, live) => up((ov) => (ov.y = v / 100), live)} />
        <div className="text-xs text-neutral-500">
          Shows {o.start.toFixed(2)}s → {o.end.toFixed(2)}s. Drag it on the preview or the timeline.
        </div>
      </Section>
    </div>
  );
}

function CanvasInspector() {
  const crop = useEditor((s) => s.project.crop);
  const hasMedia = useEditor((s) => !!s.project.media);
  const st = useEditor.getState;
  const up = (fn, live) => (live ? st().transient(fn) : st().commit(fn));
  if (!hasMedia) return <div className="text-sm text-neutral-500">Import a video to start editing. Select a clip or overlay to see its settings here.</div>;
  return (
    <div>
      <div className="panel-title">Canvas & crop</div>
      <p className="mb-4 text-xs text-neutral-500">Pick the aspect ratio under the preview. Use these to reframe the video inside it (useful for 16:9 → 9:16).</p>
      <Slider label="Zoom" value={Math.round(crop.zoom * 100)} min={100} max={300} format={(v) => `${v}%`} onChange={(v, live) => up((p) => (p.crop.zoom = v / 100), live)} />
      <Slider label="Pan horizontal" value={Math.round(crop.x * 100)} min={0} max={100} format={(v) => `${v}%`} onChange={(v, live) => up((p) => (p.crop.x = v / 100), live)} testid="pan-x" />
      <Slider label="Pan vertical" value={Math.round(crop.y * 100)} min={0} max={100} format={(v) => `${v}%`} onChange={(v, live) => up((p) => (p.crop.y = v / 100), live)} />
      <button className="btn-ghost w-full" onClick={() => up((p) => (p.crop = { x: 0.5, y: 0.5, zoom: 1 }))}>
        Reset crop
      </button>
      <div className="mt-6 rounded-md bg-neutral-900 p-3 text-xs leading-relaxed text-neutral-400">
        <div className="mb-1 font-semibold text-neutral-300">Shortcuts</div>
        Space play/pause · S split · Delete remove · Ctrl+Z undo · Ctrl+Shift+Z redo · ←/→ step · Ctrl+scroll zoom timeline
      </div>
    </div>
  );
}
