/**
 * Editor state (zustand).
 *
 *  project  – everything that is saved and undoable (clips, overlays, captions, crop...)
 *  past / future – undo / redo stacks of project snapshots
 *  everything else – UI/session state (playhead, selection, decoded media, ...)
 *
 * Mutations go through:
 *   commit(fn)       – one undo step. fn receives a mutable copy of the project.
 *   beginGesture() / transient(fn) / endGesture()
 *                    – for drags: many live updates, a single undo step at the end.
 */
import { create } from 'zustand';
import { uid, locate, clipLength, layoutClips, MIN_CLIP, totalDuration, clamp } from '../lib/time.js';
import { DEFAULT_SETTINGS, getStyle } from '../lib/captions/styles.js';

const LS_KEY = 'pve.project.v1';
const HISTORY_LIMIT = 100;

export const defaultFilters = () => ({ brightness: 100, contrast: 100, saturation: 100, bw: false });

export const newClip = (srcIn, srcOut) => ({
  id: uid(),
  srcIn,
  srcOut,
  speed: 1,
  volume: 1,
  muted: false,
  filters: defaultFilters(),
  transitionIn: { type: 'cut', duration: 0.5 },
});

export const emptyProject = () => ({
  version: 1,
  media: null, // { key, name, type, duration, width, height }
  clips: [],
  overlays: [],
  captions: {
    enabled: true,
    styleId: 'hormozi',
    settings: { ...DEFAULT_SETTINGS, ...getStyle('hormozi').defaults },
    words: [], // { id, text, start, end } in SOURCE seconds
  },
  aspect: '9:16',
  crop: { x: 0.5, y: 0.5, zoom: 1 },
});

function loadSaved() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    return p?.version === 1 ? { ...emptyProject(), ...p } : null;
  } catch {
    return null;
  }
}

const clone = (o) => structuredClone(o);

export const useEditor = create((set, get) => ({
  project: loadSaved() || emptyProject(),
  past: [],
  future: [],
  _gestureBase: null,

  // ---- session / UI state (not undoable, not saved) ----
  playhead: 0,
  playing: false,
  pxPerSec: 60,
  selection: null, // { kind: 'clip' | 'overlay', id }
  leftTab: 'media',
  media: { url: null, file: null, analysis: null, thumbs: null, status: 'idle', error: null },
  assets: {}, // imageKey → HTMLImageElement
  silencePreview: null, // [{ start, end, enabled }] in source seconds
  exportOpen: false,
  toast: null,

  // ---- history ----
  commit(fn) {
    const { project, past } = get();
    const draft = clone(project);
    fn(draft);
    set({ project: draft, past: [...past, project].slice(-HISTORY_LIMIT), future: [] });
  },
  beginGesture() {
    set({ _gestureBase: get().project });
  },
  transient(fn) {
    const draft = clone(get().project);
    fn(draft);
    set({ project: draft });
  },
  endGesture() {
    const { _gestureBase, project, past } = get();
    if (_gestureBase && _gestureBase !== project) {
      set({ past: [...past, _gestureBase].slice(-HISTORY_LIMIT), future: [], _gestureBase: null });
    } else set({ _gestureBase: null });
  },
  undo() {
    const { past, project, future } = get();
    if (!past.length) return;
    set({ project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future] });
  },
  redo() {
    const { past, project, future } = get();
    if (!future.length) return;
    set({ project: future[0], future: future.slice(1), past: [...past, project] });
  },

  // ---- small setters ----
  set: (patch) => set(patch),
  setPlayhead: (t) => set({ playhead: Math.max(0, t) }),
  select: (selection) => set({ selection }),
  notify(message, kind = 'info') {
    const id = uid();
    set({ toast: { id, message, kind } });
    setTimeout(() => get().toast?.id === id && set({ toast: null }), 3500);
  },

  // ---- clip editing ----
  splitAtPlayhead() {
    const { project, playhead } = get();
    const loc = locate(project.clips, playhead);
    if (!loc) return;
    if (loc.local < MIN_CLIP || loc.len - loc.local < MIN_CLIP) return get().notify('Too close to a clip edge to split');
    get().commit((p) => {
      const c = p.clips[loc.index];
      const right = { ...clone(c), id: uid(), srcIn: loc.src, transitionIn: { type: 'cut', duration: c.transitionIn.duration } };
      c.srcOut = loc.src;
      p.clips.splice(loc.index + 1, 0, right);
    });
  },
  deleteSelection() {
    const { selection, project } = get();
    if (!selection) return;
    if (selection.kind === 'clip') {
      if (project.clips.length <= 1) return get().notify('Keep at least one clip. Trim it instead.');
      get().commit((p) => {
        p.clips = p.clips.filter((c) => c.id !== selection.id);
        if (p.clips[0]) p.clips[0].transitionIn.type = 'cut';
      });
      const total = totalDuration(get().project.clips);
      if (get().playhead > total) set({ playhead: total });
    } else if (selection.kind === 'overlay') {
      get().commit((p) => {
        p.overlays = p.overlays.filter((o) => o.id !== selection.id);
      });
    }
    set({ selection: null });
  },
  updateClip(id, fn, live = false) {
    const apply = (p) => {
      const c = p.clips.find((x) => x.id === id);
      if (c) fn(c, p);
    };
    live ? get().transient(apply) : get().commit(apply);
  },
  updateOverlay(id, fn, live = false) {
    const apply = (p) => {
      const o = p.overlays.find((x) => x.id === id);
      if (o) fn(o, p);
    };
    live ? get().transient(apply) : get().commit(apply);
  },
  addOverlay(ov) {
    const { playhead, project } = get();
    const total = totalDuration(project.clips) || 5;
    const start = Math.min(playhead, Math.max(0, total - 0.5));
    const o = { id: uid(), x: 0.5, y: 0.3, rotation: 0, start, end: Math.min(total, start + 3), ...ov };
    get().commit((p) => p.overlays.push(o));
    set({ selection: { kind: 'overlay', id: o.id } });
  },

  /** Remove source ranges (silences) from every clip, splitting clips around them. */
  applyCuts(cuts) {
    if (!cuts.length) return;
    const sorted = [...cuts].sort((a, b) => a.start - b.start);
    get().commit((p) => {
      const out = [];
      for (const c of p.clips) {
        let pieces = [[c.srcIn, c.srcOut]];
        for (const cut of sorted) {
          pieces = pieces.flatMap(([a, b]) => {
            if (cut.end <= a || cut.start >= b) return [[a, b]];
            const res = [];
            if (cut.start - a > 0.04) res.push([a, cut.start]);
            if (b - cut.end > 0.04) res.push([cut.end, b]);
            return res;
          });
        }
        pieces.forEach(([a, b], i) => {
          const n = clone(c);
          n.id = i === 0 ? c.id : uid();
          n.srcIn = a;
          n.srcOut = b;
          if (i > 0) n.transitionIn = { type: 'cut', duration: c.transitionIn.duration };
          out.push(n);
        });
      }
      p.clips = out;
    });
    set({ silencePreview: null, selection: null });
    const total = totalDuration(get().project.clips);
    if (get().playhead > total) set({ playhead: total });
  },

  setCaptionStyle(styleId) {
    get().commit((p) => {
      p.captions.styleId = styleId;
      // keep the user's font choice only if it was customised away from the old style default
      p.captions.settings = { ...DEFAULT_SETTINGS, ...getStyle(styleId).defaults };
    });
  },
}));

// ---- auto-save project JSON (media blobs are stored in IndexedDB separately) ----
let saveTimer;
useEditor.subscribe((s, prev) => {
  if (s.project === prev.project) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(s.project));
    } catch (e) {
      console.warn('autosave failed', e);
    }
  }, 400);
});

export const clearSavedProject = () => localStorage.removeItem(LS_KEY);
export { layoutClips, clipLength, clamp };
