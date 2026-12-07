/**
 * Loading media into the editor: import, restore after reload, image assets.
 */
import { useEditor, newClip, emptyProject } from '../store/project.js';
import { putFile, getFile, clearFiles } from './db.js';
import { probeVideo, analyzeAudio, makeThumbnails } from './media.js';
import { uid } from './time.js';

const VIDEO_KEY = 'source-video';
const ACCEPT = /\.(mp4|m4v|webm|mov|mkv)$/i;

export const isVideoFile = (f) => f && (f.type.startsWith('video/') || ACCEPT.test(f.name));
export const isImageFile = (f) => f && /^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(f.type);

/** Attach a file to the session (object URL, waveform, thumbnails). */
async function attach(file, meta) {
  const s = useEditor.getState();
  if (s.media.url) URL.revokeObjectURL(s.media.url);
  const url = URL.createObjectURL(file);
  s.set({ media: { url, file, analysis: null, thumbs: null, status: 'analyzing', error: null } });
  const info = meta || (await probeVideo(url));
  // analysis runs in the background; the editor is usable immediately
  (async () => {
    try {
      const [analysis, thumbs] = await Promise.all([
        analyzeAudio(file, info.duration).catch((e) => (console.warn(e), null)),
        makeThumbnails(file, url, info.duration).catch((e) => (console.warn(e), null)),
      ]);
      const cur = useEditor.getState().media;
      if (cur.url === url) useEditor.getState().set({ media: { ...cur, analysis, thumbs, status: 'ready' } });
    } catch (e) {
      console.error(e);
    }
  })();
  return info;
}

export async function importVideo(file) {
  const s = useEditor.getState();
  if (!isVideoFile(file)) return s.notify('Drop a video file (MP4, WebM or MOV)', 'error');
  if (s.project.clips.length && !window.confirm('Replace the current project with this video?')) return;
  let info;
  try {
    const url = URL.createObjectURL(file);
    info = await probeVideo(url);
    URL.revokeObjectURL(url);
  } catch (e) {
    return s.notify(e.message, 'error');
  }
  await clearFiles().catch(() => {});
  putFile(VIDEO_KEY, file).catch((e) => console.warn('could not cache video for auto-save', e));
  const p = emptyProject();
  p.media = { key: VIDEO_KEY, name: file.name, type: file.type, ...info };
  p.clips = [newClip(0, info.duration)];
  p.aspect = info.height > info.width ? '9:16' : '16:9';
  s.set({ project: p, past: [], future: [], playhead: 0, selection: null, silencePreview: null, assets: {} });
  await attach(file, info);
  s.notify(`Imported ${file.name}`);
}

/** On startup: bring back the saved video and overlay images from IndexedDB. */
export async function restoreSession() {
  const s = useEditor.getState();
  const p = s.project;
  if (!p.media) return;
  try {
    const blob = await getFile(p.media.key);
    if (!blob) {
      s.set({ media: { ...s.media, status: 'missing' } });
      return;
    }
    const file = blob instanceof File ? blob : new File([blob], p.media.name, { type: p.media.type });
    await attach(file, p.media);
  } catch (e) {
    console.warn(e);
    s.set({ media: { ...s.media, status: 'missing' } });
  }
  for (const ov of p.overlays) if (ov.imageKey) loadImageAsset(ov.imageKey);
}

export async function loadImageAsset(key, blob) {
  blob = blob || (await getFile(key));
  if (!blob) return;
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  await img.decode().catch(() => {});
  const s = useEditor.getState();
  s.set({ assets: { ...s.assets, [key]: img } });
}

export async function addImageOverlay(file) {
  const key = `img-${uid()}`;
  await putFile(key, file);
  await loadImageAsset(key, file);
  useEditor.getState().addOverlay({ type: 'image', imageKey: key, name: file.name, scale: 0.35, y: 0.25 });
}

export async function newProject() {
  if (!window.confirm('Start a new project? The current one will be cleared.')) return;
  await clearFiles().catch(() => {});
  const s = useEditor.getState();
  if (s.media.url) URL.revokeObjectURL(s.media.url);
  s.set({
    project: emptyProject(),
    past: [],
    future: [],
    playhead: 0,
    selection: null,
    assets: {},
    silencePreview: null,
    media: { url: null, file: null, analysis: null, thumbs: null, status: 'idle', error: null },
  });
}
