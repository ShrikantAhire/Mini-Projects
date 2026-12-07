import { useEffect, useState } from 'react';
import { useEditor } from './store/project.js';
import { restoreSession, importVideo, addImageOverlay, isVideoFile, isImageFile } from './lib/session.js';
import { engineRef } from './lib/engineRef.js';
import TopBar from './components/TopBar.jsx';
import LeftPanel from './components/LeftPanel.jsx';
import Preview from './components/Preview.jsx';
import Inspector from './components/Inspector.jsx';
import Timeline from './components/Timeline.jsx';
import ExportPanel from './components/ExportPanel.jsx';

export default function App() {
  const toast = useEditor((s) => s.toast);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    restoreSession();
  }, []);

  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable) return;
      const st = useEditor.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (e.code === 'Space') {
        e.preventDefault();
        engineRef.current?.toggle();
      } else if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? st.redo() : st.undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        st.redo();
      } else if (!mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        st.splitAtPlayhead();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        st.deleteSelection();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const step = e.shiftKey ? 1 : 1 / 30;
        engineRef.current?.seek(st.playhead + (e.key === 'ArrowLeft' ? -step : step));
      } else if (e.key === 'Escape') {
        st.select(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // drag-and-drop import anywhere on the window
  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (!f) return;
    if (isVideoFile(f)) importVideo(f);
    else if (isImageFile(f)) {
      if (!useEditor.getState().project.media) return useEditor.getState().notify('Import a video first');
      addImageOverlay(f);
    } else useEditor.getState().notify('Unsupported file type', 'error');
  };

  return (
    <div
      className="flex h-full flex-col"
      onDragOver={(e) => (e.preventDefault(), setDragging(true))}
      onDragLeave={(e) => e.relatedTarget == null && setDragging(false)}
      onDrop={onDrop}
    >
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <LeftPanel />
        <Preview />
        <Inspector />
      </div>
      <Timeline />
      <ExportPanel />
      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center border-4 border-dashed border-cyan-400 bg-cyan-400/10 text-2xl font-semibold text-cyan-200">
          Drop video or image
        </div>
      )}
      {toast && (
        <div
          data-testid="toast"
          className={`fixed bottom-[316px] left-1/2 z-50 -translate-x-1/2 rounded-lg px-4 py-2 text-sm shadow-xl ${toast.kind === 'error' ? 'bg-red-600 text-white' : 'bg-neutral-100 text-neutral-900'}`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
