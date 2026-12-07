/**
 * Left panel: tab rail + Media, Text, Stickers, Captions and Silence panels.
 */
import { useRef } from 'react';
import { useEditor } from '../store/project.js';
import { importVideo, newProject, addImageOverlay, isImageFile } from '../lib/session.js';
import { formatTime } from '../lib/time.js';
import { Film, Type, Smile, Captions, Wave, Upload, ImageIcon, Plus } from './icons.jsx';
import CaptionsPanel from './CaptionsPanel.jsx';
import SilencePanel from './SilencePanel.jsx';

const TABS = [
  { id: 'media', label: 'Media', icon: Film },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'stickers', label: 'Stickers', icon: Smile },
  { id: 'captions', label: 'Captions', icon: Captions },
  { id: 'silence', label: 'Silence', icon: Wave },
];

export default function LeftPanel() {
  const tab = useEditor((s) => s.leftTab);
  const set = useEditor((s) => s.set);
  return (
    <div className="flex shrink-0 border-r border-neutral-800 bg-neutral-950">
      <nav className="flex w-16 flex-col items-center gap-1 border-r border-neutral-800 py-3">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            data-testid={`tab-${id}`}
            onClick={() => set({ leftTab: id })}
            className={`flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-[10px] ${tab === id ? 'bg-neutral-800 text-cyan-300' : 'text-neutral-400 hover:text-white'}`}
          >
            <Icon size={20} />
            {label}
          </button>
        ))}
      </nav>
      <div className="scrollbar-thin w-80 overflow-y-auto p-4">
        {tab === 'media' && <MediaPanel />}
        {tab === 'text' && <TextPanel />}
        {tab === 'stickers' && <StickersPanel />}
        {tab === 'captions' && <CaptionsPanel />}
        {tab === 'silence' && <SilencePanel />}
      </div>
    </div>
  );
}

function MediaPanel() {
  const ref = useRef(null);
  const media = useEditor((s) => s.project.media);
  const status = useEditor((s) => s.media.status);
  const thumbs = useEditor((s) => s.media.thumbs);
  return (
    <div>
      <div className="panel-title">Media</div>
      <button className="btn-primary mb-4 w-full" onClick={() => ref.current.click()} data-testid="import">
        <Upload size={16} /> Import video
      </button>
      <input ref={ref} type="file" accept="video/*,.mov,.mkv" hidden onChange={(e) => e.target.files[0] && importVideo(e.target.files[0])} />
      {media ? (
        <div className="overflow-hidden rounded-lg border border-neutral-800 bg-neutral-900">
          {thumbs?.[0] ? <ThumbImg canvas={thumbs[Math.floor(thumbs.length / 3)].canvas} /> : <div className="aspect-video bg-neutral-800" />}
          <div className="p-3 text-xs">
            <div className="mb-1 truncate font-semibold text-neutral-200" title={media.name}>
              {media.name}
            </div>
            <div className="text-neutral-400">
              {media.width}×{media.height} · {formatTime(media.duration, true)}
            </div>
            <div className="mt-1 text-neutral-500">{status === 'analyzing' ? 'Analyzing audio and thumbnails…' : status === 'missing' ? 'Video file not found. Import it again.' : 'Ready'}</div>
          </div>
        </div>
      ) : (
        <p className="text-sm text-neutral-500">Or drag a video file anywhere onto the window.</p>
      )}
      <div className="mt-6 text-xs leading-relaxed text-neutral-500">
        Projects auto-save in this browser (video in IndexedDB, edits in localStorage). Nothing is uploaded.
      </div>
      <button className="btn-ghost mt-4 w-full" onClick={newProject}>
        New project
      </button>
    </div>
  );
}

function ThumbImg({ canvas }) {
  return <img alt="" className="aspect-video w-full bg-black object-contain" src={canvas.toDataURL?.() || ''} />;
}

const TEXT_PRESETS = [
  { name: 'Title', text: 'YOUR TITLE', font: 'Montserrat', weight: 900, size: 110, color: '#ffffff', outline: 10, outlineColor: '#000000', y: 0.2 },
  { name: 'Hook', text: 'Wait for it…', font: 'Anton', weight: 400, size: 96, color: '#facc15', outline: 8, outlineColor: '#000000', y: 0.18 },
  { name: 'Label', text: 'Step 1', font: 'Inter', weight: 600, size: 54, color: '#ffffff', background: true, bgColor: '#e11d48', bgOpacity: 1, y: 0.12 },
  { name: 'Subtle', text: '@yourhandle', font: 'Inter', weight: 600, size: 40, color: '#ffffff', outline: 0, background: true, bgColor: '#000000', bgOpacity: 0.45, y: 0.92 },
];

function TextPanel() {
  const add = useEditor((s) => s.addOverlay);
  const hasMedia = useEditor((s) => !!s.project.media);
  return (
    <div>
      <div className="panel-title">Text overlays</div>
      <p className="mb-3 text-xs text-neutral-500">Added at the playhead for 3 seconds. Drag on the preview to move.</p>
      <div className="grid grid-cols-2 gap-2">
        {TEXT_PRESETS.map((p) => (
          <button
            key={p.name}
            disabled={!hasMedia}
            data-testid={`text-${p.name}`}
            onClick={() => add({ type: 'text', ...p, name: undefined })}
            className="flex h-20 items-center justify-center rounded-lg border border-neutral-800 bg-neutral-900 px-2 text-center hover:border-cyan-400 disabled:opacity-40"
            style={{ fontFamily: p.font, fontWeight: p.weight, color: p.color }}
          >
            <span className={p.background ? 'rounded px-2 py-0.5' : ''} style={{ background: p.background ? p.bgColor : undefined, WebkitTextStroke: p.outline ? '1px black' : undefined }}>
              {p.name}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

const EMOJIS = ['🔥', '💯', '😂', '🤯', '👀', '✅', '❌', '⚡', '💰', '📈', '🚀', '❤️', '👉', '👇', '🎯', '💡', '⭐', '🙌', '😎', '🤔', '😱', '🎉', '⏰', '📌'];

function StickersPanel() {
  const add = useEditor((s) => s.addOverlay);
  const hasMedia = useEditor((s) => !!s.project.media);
  const ref = useRef(null);
  return (
    <div>
      <div className="panel-title">Emoji stickers</div>
      <div className="mb-6 grid grid-cols-6 gap-1">
        {EMOJIS.map((e) => (
          <button key={e} disabled={!hasMedia} onClick={() => add({ type: 'emoji', text: e, size: 160, y: 0.35 })} className="rounded-md py-1.5 text-2xl hover:bg-neutral-800 disabled:opacity-40">
            {e}
          </button>
        ))}
      </div>
      <div className="panel-title">Image overlay</div>
      <button className="btn-ghost w-full" disabled={!hasMedia} onClick={() => ref.current.click()}>
        <ImageIcon size={16} /> Add PNG / image
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
        hidden
        onChange={(e) => {
          const f = e.target.files[0];
          if (f && isImageFile(f)) addImageOverlay(f);
          e.target.value = '';
        }}
      />
      <p className="mt-2 text-xs text-neutral-500">Logos, product shots, transparent PNG stickers. You can also drop an image onto the window.</p>
    </div>
  );
}

export { Plus };
