import { useEditor } from '../store/project.js';
import { Undo, Redo, Download } from './icons.jsx';

export default function TopBar() {
  const name = useEditor((s) => s.project.media?.name);
  const past = useEditor((s) => s.past.length);
  const future = useEditor((s) => s.future.length);
  const st = useEditor.getState;
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-neutral-800 bg-neutral-950 px-4">
      <div className="flex items-center gap-2 font-semibold text-white">
        <div className="flex h-6 w-6 items-center justify-center rounded-md bg-cyan-400 text-[11px] font-black text-black">▶</div>
        Personal Video Editor
      </div>
      <div className="truncate text-sm text-neutral-500">{name ? `· ${name}` : ''}</div>
      <div className="flex-1" />
      <span className="text-xs text-neutral-600">Auto-saved locally</span>
      <button className="btn-icon" title="Undo (Ctrl+Z)" disabled={!past} onClick={() => st().undo()}>
        <Undo size={16} />
      </button>
      <button className="btn-icon" title="Redo (Ctrl+Shift+Z)" disabled={!future} onClick={() => st().redo()}>
        <Redo size={16} />
      </button>
      <button className="btn-primary" disabled={!name} onClick={() => st().set({ exportOpen: true })} data-testid="open-export">
        <Download size={16} /> Export
      </button>
    </header>
  );
}
