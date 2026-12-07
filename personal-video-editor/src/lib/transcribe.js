/**
 * Main-thread wrapper around whisper.worker.js.
 *
 * Note on the Web Speech API: browsers only expose it for live microphone input,
 * so it cannot transcribe a video file. Local Whisper is used instead.
 */
import { decodeMono16k } from './media.js';
import { uid } from './time.js';

export const WHISPER_MODELS = [
  { id: 'onnx-community/whisper-tiny.en_timestamped', name: 'Tiny (English) · fastest · ~40 MB' },
  { id: 'onnx-community/whisper-base.en_timestamped', name: 'Base (English) · better · ~80 MB' },
  { id: 'onnx-community/whisper-small.en_timestamped', name: 'Small (English) · best · ~250 MB' },
  { id: 'onnx-community/whisper-tiny_timestamped', name: 'Tiny (multilingual) · ~40 MB' },
  { id: 'onnx-community/whisper-base_timestamped', name: 'Base (multilingual) · ~80 MB' },
];

let worker = null;

/**
 * @returns words [{ id, text, start, end }] in source seconds
 * @param onProgress ({ message, progress }) progress 0..1 or null
 */
export async function transcribe(file, duration, { model, language, useGpu }, onProgress) {
  onProgress({ message: 'Decoding audio…', progress: null });
  const audio = await decodeMono16k(file, duration);
  if (!audio) throw new Error('This video has no audio track.');

  if (!worker) worker = new Worker(new URL('./whisper.worker.js', import.meta.url), { type: 'module' });
  const device = useGpu && 'gpu' in navigator ? 'webgpu' : 'wasm';
  const files = {};

  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress' && data.status === 'progress' && data.total) {
        files[data.file] = { loaded: data.loaded, total: data.total };
        const all = Object.values(files);
        const loaded = all.reduce((s, f) => s + f.loaded, 0);
        const total = all.reduce((s, f) => s + f.total, 0);
        onProgress({ message: `Downloading model… ${(loaded / 1e6).toFixed(0)} / ${(total / 1e6).toFixed(0)} MB`, progress: loaded / total });
      } else if (data.type === 'status') {
        onProgress({ message: data.message, progress: null });
      } else if (data.type === 'done') {
        resolve(chunksToWords(data.chunks, duration));
      } else if (data.type === 'error') {
        reject(new Error(data.message));
      }
    };
    worker.onerror = (e) => reject(new Error(e.message || 'Transcription worker failed'));
    const copy = new Float32Array(audio); // AudioBuffer memory is not transferable
    worker.postMessage({ audio: copy, model, language, device }, [copy.buffer]);
  });
}

function chunksToWords(chunks, duration) {
  const words = [];
  for (const c of chunks) {
    const text = c.text.trim();
    if (!text) continue;
    const [s, e] = c.timestamp;
    const start = Math.max(0, s ?? 0);
    const end = Math.min(duration, e ?? start + 0.3);
    words.push({ id: uid(), text, start, end: Math.max(end, start + 0.05) });
  }
  return words;
}
