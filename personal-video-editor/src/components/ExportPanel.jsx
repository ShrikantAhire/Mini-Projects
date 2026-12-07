/**
 * Export dialog: presets, size estimate, progress, download.
 */
import { useRef, useState } from 'react';
import { useEditor } from '../store/project.js';
import { EXPORT_PRESETS, estimateSize, exportVideo, presetSize } from '../lib/export.js';
import { totalDuration, formatTime } from '../lib/time.js';
import { hasWebCodecs } from '../lib/media.js';
import { engineRef } from '../lib/engineRef.js';
import { X, Download } from './icons.jsx';

const mb = (b) => `${(b / 1e6).toFixed(b > 1e8 ? 0 : 1)} MB`;

export default function ExportPanel() {
  const open = useEditor((s) => s.exportOpen);
  const project = useEditor((s) => s.project);
  const media = useEditor((s) => s.media);
  const assets = useEditor((s) => s.assets);
  const set = useEditor((s) => s.set);
  const [presetId, setPresetId] = useState(project.aspect === '9:16' ? 'reels' : 'youtube');
  const [job, setJob] = useState(null); // { phase, progress, eta }
  const [result, setResult] = useState(null);
  const abort = useRef(null);
  if (!open) return null;

  const preset = EXPORT_PRESETS.find((p) => p.id === presetId);
  const duration = totalDuration(project.clips);
  const { W, H } = presetSize(preset, project);
  const aspectChanged = preset.aspect && preset.aspect !== project.aspect;

  const start = async () => {
    engineRef.current?.pause();
    setResult(null);
    abort.current = new AbortController();
    setJob({ phase: 'Starting…', progress: 0, eta: null });
    const t0 = performance.now();
    try {
      const res = await exportVideo({ project, file: media.file, url: media.url, assets, preset, signal: abort.current.signal, onProgress: setJob });
      res.url = URL.createObjectURL(res.blob);
      res.seconds = (performance.now() - t0) / 1000;
      setResult(res);
      window.__lastExport = { size: res.blob.size, type: res.blob.type, info: res.info, seconds: res.seconds, filename: res.filename };
    } catch (e) {
      if (e.name !== 'AbortError') {
        console.error(e);
        useEditor.getState().notify(`Export failed: ${e.message}`, 'error');
      }
    } finally {
      setJob(null);
    }
  };

  const close = () => {
    if (job) return;
    set({ exportOpen: false });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="w-[34rem] max-w-[95vw] rounded-xl border border-neutral-800 bg-neutral-900 p-5 shadow-2xl" data-testid="export-panel">
        <div className="mb-4 flex items-center justify-between">
          <div className="text-lg font-semibold">Export video</div>
          <button className="btn-icon" onClick={close} disabled={!!job}>
            <X size={18} />
          </button>
        </div>

        <div className="mb-4 grid grid-cols-3 gap-2">
          {EXPORT_PRESETS.map((p) => (
            <button
              key={p.id}
              disabled={!!job}
              data-testid={`preset-${p.id}`}
              onClick={() => setPresetId(p.id)}
              className={`rounded-lg border p-3 text-left ${p.id === presetId ? 'border-cyan-400 bg-cyan-400/10' : 'border-neutral-700 hover:border-neutral-500'}`}
            >
              <div className="text-sm font-semibold">{p.name}</div>
              <div className="text-[11px] text-neutral-400">{p.detail}</div>
            </button>
          ))}
        </div>

        <div className="mb-4 grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg bg-neutral-950 p-3 text-sm">
          <span className="text-neutral-400">Resolution</span>
          <span>
            {W}×{H} @ {preset.fps} fps
          </span>
          <span className="text-neutral-400">Duration</span>
          <span>{formatTime(duration, true)}</span>
          <span className="text-neutral-400">Estimated size</span>
          <span data-testid="est-size">≈ {mb(estimateSize(preset, duration))}</span>
          <span className="text-neutral-400">Engine</span>
          <span>{hasWebCodecs() ? 'WebCodecs (faster than real time)' : 'MediaRecorder (real time)'}</span>
        </div>
        {aspectChanged && (
          <div className="mb-4 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-200">
            Your canvas is {project.aspect}. This preset renders {preset.aspect} and crops to fill. Adjust the crop in the right panel first if needed.
          </div>
        )}

        {job && (
          <div className="mb-4" data-testid="export-progress">
            <div className="mb-1 flex justify-between text-xs text-neutral-400">
              <span>{job.phase}</span>
              <span>
                {Math.round(job.progress * 100)}%{job.eta != null && ` · ~${Math.ceil(job.eta)}s left`}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded bg-neutral-800">
              <div className="h-full bg-cyan-400 transition-[width]" style={{ width: `${job.progress * 100}%` }} />
            </div>
          </div>
        )}

        {result && (
          <div className="mb-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm" data-testid="export-result">
            <div className="font-semibold text-emerald-300">Done in {result.seconds.toFixed(1)}s · {mb(result.blob.size)}</div>
            <div className="text-xs text-neutral-400">
              {result.info.method} · video {result.info.video} · audio {result.info.audio ?? 'included'}
            </div>
            <a href={result.url} download={result.filename} className="btn-primary mt-3 w-full" data-testid="download">
              <Download size={16} /> Download {result.filename}
            </a>
          </div>
        )}

        <div className="flex justify-end gap-2">
          {job ? (
            <button className="btn-ghost" onClick={() => abort.current?.abort()}>
              Cancel
            </button>
          ) : (
            <button className="btn-primary" onClick={start} disabled={!project.clips.length || !media.file} data-testid="start-export">
              {result ? 'Export again' : 'Export MP4'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
