/**
 * Auto captions: local Whisper transcription or .srt/.vtt import, style picker,
 * style controls, and an editable word/line list.
 */
import { useMemo, useRef, useState } from 'react';
import { useEditor } from '../store/project.js';
import { CAPTION_STYLES, FONTS, DEFAULT_SETTINGS } from '../lib/captions/styles.js';
import { parseSubtitles, segmentsToWords, wordsToSrt } from '../lib/captions/parse.js';
import { timelineWords, buildChunks } from '../lib/captions/timeline.js';
import { transcribe, WHISPER_MODELS } from '../lib/transcribe.js';
import { formatTime } from '../lib/time.js';
import { seek } from '../lib/engineRef.js';
import { Slider } from './Inspector.jsx';
import { Sparkles, Upload, Download } from './icons.jsx';

const LANGS = [
  ['', 'Auto-detect'],
  ['english', 'English'],
  ['hindi', 'Hindi'],
  ['marathi', 'Marathi'],
  ['spanish', 'Spanish'],
  ['french', 'French'],
  ['german', 'German'],
  ['portuguese', 'Portuguese'],
];

export default function CaptionsPanel() {
  const captions = useEditor((s) => s.project.captions);
  const clips = useEditor((s) => s.project.clips);
  const media = useEditor((s) => s.project.media);
  const file = useEditor((s) => s.media.file);
  const st = useEditor.getState;
  const fileRef = useRef(null);
  const [model, setModel] = useState(WHISPER_MODELS[0].id);
  const [language, setLanguage] = useState('');
  const [useGpu, setUseGpu] = useState(false);
  const [job, setJob] = useState(null); // { message, progress } | null

  const s = { ...DEFAULT_SETTINGS, ...captions.settings };
  const setS = (patch, live) => (live ? st().transient : st().commit)((p) => Object.assign(p.captions.settings, patch));
  const setWords = (words) => st().commit((p) => (p.captions.words = words));

  const chunks = useMemo(() => buildChunks(timelineWords(clips, captions.words), s.maxWords), [clips, captions.words, s.maxWords]);

  const generate = async () => {
    if (!file) return;
    if (captions.words.length && !window.confirm('Replace the existing captions?')) return;
    setJob({ message: 'Starting…', progress: null });
    try {
      const words = await transcribe(file, media.duration, { model, language, useGpu }, setJob);
      setWords(words);
      st().notify(`Transcribed ${words.length} words`);
    } catch (e) {
      console.error(e);
      st().notify(`Transcription failed: ${e.message}`, 'error');
    } finally {
      setJob(null);
    }
  };

  const importFile = async (f) => {
    const cues = parseSubtitles(await f.text());
    if (!cues.length) return st().notify('No captions found in that file', 'error');
    setWords(segmentsToWords(cues));
    st().notify(`Imported ${cues.length} caption lines`);
  };

  const exportSrt = () => {
    const blob = new Blob([wordsToSrt(chunks)], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(media?.name || 'captions').replace(/\.[^.]+$/, '')}.srt`;
    a.click();
  };

  /** Edit one on-screen line. Same word count keeps timings; otherwise re-spread over the line. */
  const editChunk = (chunk, text) => {
    const ids = new Set(chunk.words.map((w) => w.id));
    const src = captions.words.filter((w) => ids.has(w.id));
    const parts = text.split(/\s+/).filter(Boolean);
    st().commit((p) => {
      if (parts.length === src.length) {
        p.captions.words.forEach((w) => {
          const k = src.findIndex((x) => x.id === w.id);
          if (k >= 0) w.text = parts[k];
        });
      } else {
        const start = Math.min(...src.map((w) => w.start));
        const end = Math.max(...src.map((w) => w.end));
        const fresh = parts.length ? segmentsToWords([{ start, end, text }]) : [];
        const at = p.captions.words.findIndex((w) => ids.has(w.id));
        p.captions.words = p.captions.words.filter((w) => !ids.has(w.id));
        p.captions.words.splice(at, 0, ...fresh);
      }
    });
  };

  return (
    <div data-testid="captions-panel">
      <div className="panel-title">Auto captions</div>
      <div className="mb-4 rounded-lg border border-neutral-800 bg-neutral-900 p-3">
        <label className="label">Whisper model (runs on your computer)</label>
        <select className="field mb-2" value={model} onChange={(e) => setModel(e.target.value)} disabled={!!job}>
          {WHISPER_MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        {!model.includes('.en') && (
          <select className="field mb-2" value={language} onChange={(e) => setLanguage(e.target.value)} disabled={!!job}>
            {LANGS.map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        )}
        <label className="mb-2 flex items-center gap-2 text-xs text-neutral-400">
          <input type="checkbox" checked={useGpu} onChange={(e) => setUseGpu(e.target.checked)} disabled={!!job} /> Use GPU (WebGPU, faster when supported)
        </label>
        <button className="btn-primary w-full" disabled={!file || !!job} onClick={generate} data-testid="generate-captions">
          <Sparkles size={16} /> {job ? 'Working…' : 'Generate captions'}
        </button>
        {job && (
          <div className="mt-2">
            <div className="h-1.5 overflow-hidden rounded bg-neutral-800">
              <div className={`h-full bg-cyan-400 ${!Number.isFinite(job.progress) ? 'w-1/3 animate-pulse' : ''}`} style={Number.isFinite(job.progress) ? { width: `${job.progress * 100}%` } : undefined} />
            </div>
            <div className="mt-1 text-xs text-neutral-400">{job.message}</div>
          </div>
        )}
        <p className="mt-2 text-[11px] leading-snug text-neutral-500">First run downloads the model once and the browser caches it. Audio never leaves your machine.</p>
        <div className="mt-3 flex gap-2">
          <button className="btn-ghost flex-1 !px-2 text-xs" onClick={() => fileRef.current.click()} disabled={!media}>
            <Upload size={14} /> Import .srt/.vtt
          </button>
          <button className="btn-ghost flex-1 !px-2 text-xs" onClick={exportSrt} disabled={!chunks.length}>
            <Download size={14} /> Export .srt
          </button>
        </div>
        <input ref={fileRef} type="file" accept=".srt,.vtt,text/vtt" hidden data-testid="srt-input" onChange={(e) => (e.target.files[0] && importFile(e.target.files[0]), (e.target.value = ''))} />
      </div>

      <div className="mb-2 flex items-center justify-between">
        <div className="panel-title !mb-0">Style</div>
        <label className="flex items-center gap-2 text-xs text-neutral-400">
          <input type="checkbox" checked={captions.enabled} onChange={(e) => st().commit((p) => (p.captions.enabled = e.target.checked))} /> Show captions
        </label>
      </div>
      <div className="mb-4 grid grid-cols-3 gap-2">
        {CAPTION_STYLES.map((cs) => (
          <button
            key={cs.id}
            title={cs.description}
            data-testid={`style-${cs.id}`}
            onClick={() => st().setCaptionStyle(cs.id)}
            className={`flex h-16 flex-col items-center justify-center rounded-lg border bg-neutral-900 px-1 text-center ${captions.styleId === cs.id ? 'border-cyan-400' : 'border-neutral-800 hover:border-neutral-600'}`}
          >
            <StyleSwatch id={cs.id} />
            <span className="mt-1 text-[10px] leading-tight text-neutral-400">{cs.name}</span>
          </button>
        ))}
      </div>

      <div className="mb-4">
        <label className="label">Font</label>
        <select className="field mb-3" value={s.font} onChange={(e) => setS({ font: e.target.value })}>
          {FONTS.map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <Slider label="Size" value={s.size} min={24} max={160} onChange={(v, live) => setS({ size: v }, live)} />
        <Slider label="Position" value={Math.round(s.positionY * 100)} min={5} max={95} format={(v) => `${v}% from top`} onChange={(v, live) => setS({ positionY: v / 100 }, live)} />
        <Slider label="Max words per line" value={s.maxWords} min={1} max={12} onChange={(v, live) => setS({ maxWords: v }, live)} testid="max-words" />
        <Slider label="Outline" value={s.outline} min={0} max={24} onChange={(v, live) => setS({ outline: v }, live)} />
        <div className="mb-3 grid grid-cols-3 gap-2">
          <ColorField label="Text" value={s.color} onChange={(v) => setS({ color: v })} />
          <ColorField label="Highlight" value={s.highlight} onChange={(v) => setS({ highlight: v })} />
          <ColorField label="Outline" value={s.outlineColor} onChange={(v) => setS({ outlineColor: v })} />
        </div>
        <label className="mb-2 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={s.background} onChange={(e) => setS({ background: e.target.checked })} /> Background box
          {s.background && <input type="color" className="ml-auto h-6 w-10 cursor-pointer bg-transparent" value={s.bgColor} onChange={(e) => setS({ bgColor: e.target.value })} />}
        </label>
        {s.background && <Slider label="Background opacity" value={Math.round(s.bgOpacity * 100)} min={0} max={100} format={(v) => `${v}%`} onChange={(v, live) => setS({ bgOpacity: v / 100 }, live)} />}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={s.uppercase} onChange={(e) => setS({ uppercase: e.target.checked })} /> UPPERCASE
        </label>
      </div>

      <div className="mb-2 flex items-center justify-between">
        <div className="panel-title !mb-0">Lines ({chunks.length})</div>
        {captions.words.length > 0 && (
          <button className="text-xs text-red-400 hover:underline" onClick={() => setWords([])}>
            Clear all
          </button>
        )}
      </div>
      {chunks.length === 0 ? (
        <p className="text-xs text-neutral-500">No captions yet. Generate them or import a subtitle file.</p>
      ) : (
        <div className="space-y-1" data-testid="caption-lines">
          {chunks.map((c) => (
            <div key={c.words[0].id} className="flex items-center gap-2">
              <button className="w-12 shrink-0 text-left font-mono text-[10px] text-neutral-500 hover:text-cyan-300" onClick={() => seek(c.tStart)}>
                {formatTime(c.tStart, true)}
              </button>
              <input className="field !py-0.5 text-xs" defaultValue={c.words.map((w) => w.text).join(' ')} key={c.words.map((w) => w.id + w.text).join()} onBlur={(e) => e.target.value !== c.words.map((w) => w.text).join(' ') && editChunk(c, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.target.blur()} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ColorField({ label, value, onChange }) {
  return (
    <div>
      <div className="label">{label}</div>
      <input type="color" className="h-7 w-full cursor-pointer rounded bg-transparent" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function StyleSwatch({ id }) {
  if (id === 'hormozi')
    return (
      <span className="text-sm font-black uppercase" style={{ fontFamily: 'Montserrat', WebkitTextStroke: '0.5px black' }}>
        BIG <span className="text-yellow-400">BOLD</span>
      </span>
    );
  if (id === 'lowerThird') return <span className="rounded bg-black/80 px-1.5 text-[11px] font-semibold text-white">Lower third</span>;
  return (
    <span className="text-xs font-black uppercase" style={{ fontFamily: 'Montserrat' }}>
      sing <span className="text-yellow-400">this</span> line
    </span>
  );
}
