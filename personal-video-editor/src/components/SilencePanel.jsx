/**
 * Silence remover: detect quiet stretches, preview the cuts (list + red bands on
 * the timeline), then apply them in one undoable step.
 */
import { useEffect, useState } from 'react';
import { useEditor } from '../store/project.js';
import { detectSilences, cutsInEdit } from '../lib/silence.js';
import { totalDuration, formatTime } from '../lib/time.js';
import { seek } from '../lib/engineRef.js';
import { Slider } from './Inspector.jsx';

export default function SilencePanel() {
  const analysis = useEditor((s) => s.media.analysis);
  const status = useEditor((s) => s.media.status);
  const clips = useEditor((s) => s.project.clips);
  const preview = useEditor((s) => s.silencePreview);
  const set = useEditor((s) => s.set);
  const [opts, setOpts] = useState({ thresholdDb: -35, minDuration: 0.5, usePadding: true, padding: 0.15 });

  const run = () => {
    if (!analysis) return;
    const raw = detectSilences(analysis, { ...opts, padding: opts.usePadding ? opts.padding : 0 });
    set({ silencePreview: cutsInEdit(raw, clips) });
  };

  // re-detect live while the preview list is open
  useEffect(() => {
    if (preview) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts, analysis]);

  // drop the preview when leaving the panel
  useEffect(() => () => useEditor.getState().set({ silencePreview: null }), []);

  const enabled = preview?.filter((c) => c.enabled) || [];
  const saved = enabled.reduce((s, c) => s + c.saved, 0);
  const total = totalDuration(clips);
  const toggle = (i) => set({ silencePreview: preview.map((c, j) => (j === i ? { ...c, enabled: !c.enabled } : c)) });

  return (
    <div data-testid="silence-panel">
      <div className="panel-title">Silence remover</div>
      {!analysis && <div className="mb-3 rounded-md bg-neutral-900 p-3 text-xs text-neutral-400">{status === 'analyzing' ? 'Analyzing audio…' : 'Import a video with audio first.'}</div>}

      <Slider label="Silence threshold" value={opts.thresholdDb} min={-60} max={-15} format={(v) => `${v} dB`} onChange={(v) => setOpts((o) => ({ ...o, thresholdDb: v }))} testid="silence-threshold" />
      <Slider label="Minimum silence" value={opts.minDuration} min={0.2} max={3} step={0.05} format={(v) => `${v.toFixed(2)} s`} onChange={(v) => setOpts((o) => ({ ...o, minDuration: v }))} testid="silence-min" />
      <label className="mb-2 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={opts.usePadding} onChange={(e) => setOpts((o) => ({ ...o, usePadding: e.target.checked }))} />
        Leave padding around cuts
      </label>
      {opts.usePadding && <Slider label="Padding" value={opts.padding} min={0} max={0.5} step={0.01} format={(v) => `${v.toFixed(2)} s`} onChange={(v) => setOpts((o) => ({ ...o, padding: v }))} />}

      <button className="btn-ghost mb-4 w-full" disabled={!analysis} onClick={run} data-testid="detect-silences">
        Detect silences
      </button>

      {preview && (
        <div>
          <div className="mb-2 rounded-md bg-neutral-900 p-3 text-sm">
            <div className="font-semibold text-white">
              {enabled.length} cut{enabled.length === 1 ? '' : 's'} · saves {saved.toFixed(1)}s
            </div>
            <div className="text-xs text-neutral-400">
              {formatTime(total, true)} → {formatTime(total - saved, true)}. Red bands on the timeline show what goes.
            </div>
          </div>
          <div className="scrollbar-thin mb-3 max-h-48 overflow-y-auto rounded-md border border-neutral-800" data-testid="silence-list">
            {preview.length === 0 && <div className="p-3 text-xs text-neutral-500">No silences found. Raise the threshold or lower the minimum length.</div>}
            {preview.map((c, i) => (
              <div key={i} className="flex items-center gap-2 border-b border-neutral-800 px-3 py-1.5 text-xs last:border-0 hover:bg-neutral-900">
                <input type="checkbox" checked={c.enabled} onChange={() => toggle(i)} />
                <button className="flex-1 text-left font-mono text-neutral-300" onClick={() => c.at != null && seek(Math.max(0, c.at - 0.5))}>
                  {formatTime(c.start, true)} → {formatTime(c.end, true)}
                </button>
                <span className="text-neutral-500">{c.saved.toFixed(2)}s</span>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <button className="btn-ghost flex-1" onClick={() => set({ silencePreview: null })}>
              Cancel
            </button>
            <button className="btn-primary flex-1" disabled={!enabled.length} data-testid="remove-silences" onClick={() => {
                useEditor.getState().applyCuts(enabled);
                useEditor.getState().notify(`Removed ${enabled.length} silences (${saved.toFixed(1)}s)`);
              }}>
              Remove Silences
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
