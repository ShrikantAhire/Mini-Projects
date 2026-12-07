/**
 * Export pipeline.
 *
 * Fast path (Chrome, Edge, Safari 17+, Firefox 130+): WebCodecs via mediabunny.
 *   decode source frames → renderFrame() onto a canvas → VideoEncoder → MP4 muxer.
 *   Runs faster than real time and is frame-accurate. Audio is mixed offline
 *   (audioRender.js) and encoded as AAC, or Opus if the browser has no AAC encoder.
 *
 * Fallback: MediaRecorder records the canvas + Web Audio stream while the edit plays
 * in real time. Output is MP4 when the browser can record MP4, otherwise WebM.
 *
 * ffmpeg.wasm is not needed.
 */
import {
  Input, BlobSource, ALL_FORMATS, CanvasSink, Output, Mp4OutputFormat, BufferTarget,
  CanvasSource, AudioBufferSource, getFirstEncodableVideoCodec, getFirstEncodableAudioCodec,
} from 'mediabunny';
import { locate, totalDuration } from './time.js';
import { renderFrame, drawSource, sizeFor } from './render.js';
import { timelineWords, buildChunks } from './captions/timeline.js';
import { DEFAULT_SETTINGS } from './captions/styles.js';
import { decodeAudioFull, hasWebCodecs } from './media.js';
import { renderTimelineAudio, OUT_RATE } from './audioRender.js';
import { PlaybackEngine } from './playback.js';

export const EXPORT_PRESETS = [
  { id: 'youtube', name: 'YouTube 1080p', detail: '1920×1080 · 16:9', aspect: '16:9', short: 1080, fps: 30, videoBitrate: 8_000_000 },
  { id: 'reels', name: 'Reels / Shorts', detail: '1080×1920 · 9:16', aspect: '9:16', short: 1080, fps: 30, videoBitrate: 8_000_000 },
  { id: 'fast', name: '720p fast export', detail: '720p · current canvas', aspect: null, short: 720, fps: 30, videoBitrate: 3_500_000 },
];
const AUDIO_BITRATE = 128_000;

export function presetSize(preset, project) {
  return sizeFor(preset.aspect || project.aspect, preset.short, project.media);
}

/** Bytes, from bitrate × duration (encoders land within ~±20% of this). */
export function estimateSize(preset, duration, hasAudio = true) {
  return ((preset.videoBitrate + (hasAudio ? AUDIO_BITRATE : 0)) * duration) / 8;
}

async function ensureFonts(project) {
  const fonts = new Set();
  const s = { ...DEFAULT_SETTINGS, ...project.captions.settings };
  fonts.add(`${s.weight} 40px "${s.font}"`);
  project.overlays.forEach((o) => o.type === 'text' && fonts.add(`${o.weight || 800} 40px "${o.font || 'Montserrat'}"`));
  await Promise.all([...fonts].map((f) => document.fonts.load(f).catch(() => {})));
}

/**
 * @param o.project, o.file (source File/Blob), o.url (object URL), o.assets
 * @param o.preset   one of EXPORT_PRESETS
 * @param o.onProgress ({ phase, progress 0..1, eta seconds|null })
 * @param o.signal   AbortSignal
 * @returns { blob, filename, info }
 */
export async function exportVideo(o) {
  await ensureFonts(o.project);
  let res = null;
  if (hasWebCodecs()) {
    try {
      res = await exportWebCodecs(o);
    } catch (e) {
      if (o.signal?.aborted) throw e;
      console.warn('WebCodecs export failed, using MediaRecorder fallback', e);
    }
  }
  if (!res) res = await exportRealtime(o);
  const base = (o.project.media?.name || 'video').replace(/\.[^.]+$/, '');
  return { ...res, filename: `${base}-${o.preset.id}.${res.ext}` };
}

async function exportWebCodecs({ project, file, assets, preset, onProgress, signal }) {
  const { W, H } = presetSize(preset, project);
  const fps = preset.fps;
  const total = totalDuration(project.clips);
  const nFrames = Math.max(1, Math.round(total * fps));

  const vcodec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], { width: W, height: H, bitrate: preset.videoBitrate });
  if (!vcodec) throw new Error('No WebCodecs video encoder available');

  onProgress({ phase: 'Mixing audio…', progress: 0, eta: null });
  const source = await decodeAudioFull(file, project.media.duration);
  const mix = renderTimelineAudio(project, source);
  const acodec = source ? await getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: mix.numberOfChannels, sampleRate: OUT_RATE, bitrate: AUDIO_BITRATE }) : null;

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: false });
  const videoSource = new CanvasSource(canvas, { codec: vcodec, bitrate: preset.videoBitrate, keyFrameInterval: 2, latencyMode: 'quality' });
  output.addVideoTrack(videoSource, { frameRate: fps });
  let audioSource = null;
  if (acodec) {
    audioSource = new AudioBufferSource({ codec: acodec, bitrate: AUDIO_BITRATE });
    output.addAudioTrack(audioSource);
  }
  await output.start();

  // audio is fed in 1s slices interleaved with video so the muxer never waits on one track
  let audioSec = 0;
  const audioSlice = async (untilSec) => {
    if (!audioSource) return;
    while (audioSec < untilSec && audioSec * OUT_RATE < mix.length) {
      const a = Math.round(audioSec * OUT_RATE);
      const b = Math.min(mix.length, Math.round((audioSec + 1) * OUT_RATE));
      const slice = new AudioBuffer({ length: b - a, numberOfChannels: mix.numberOfChannels, sampleRate: OUT_RATE });
      for (let c = 0; c < mix.numberOfChannels; c++) slice.copyToChannel(mix.getChannelData(c).subarray(a, b), c);
      await audioSource.add(slice);
      audioSec += 1;
    }
  };

  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) throw new Error('Cannot decode the source video with WebCodecs');
  const sink = new CanvasSink(track, { poolSize: 0 });

  const chunks = buildChunks(timelineWords(project.clips, project.captions.words), project.captions.settings?.maxWords ?? 3);
  const locs = Array.from({ length: nFrames }, (_, f) => locate(project.clips, f / fps));
  const hold = document.createElement('canvas');
  hold.width = W;
  hold.height = H;
  const holdCtx = hold.getContext('2d');
  let prev = null;
  const t0 = performance.now();

  let f = 0;
  for await (const wc of sink.canvasesAtTimestamps(locs.map((l) => l.src + 1e-4))) {
    if (signal?.aborted) {
      await output.cancel();
      throw new DOMException('Export cancelled', 'AbortError');
    }
    const loc = locs[f];
    const frame = wc?.canvas || prev?.canvas;
    // freeze the outgoing clip's last frame for cross-dissolves
    if (prev && prev.index !== loc.index && prev.canvas) {
      holdCtx.fillStyle = '#000';
      holdCtx.fillRect(0, 0, W, H);
      drawSource(holdCtx, prev.canvas, prev.canvas.width, prev.canvas.height, project.clips[prev.index], project.crop, W, H);
    }
    renderFrame(ctx, { W, H, t: f / fps, project, frame, fw: frame?.width, fh: frame?.height, hold, chunks, assets });
    await videoSource.add(f / fps, 1 / fps);
    await audioSlice(f / fps + 1);
    prev = { index: loc.index, canvas: frame };
    f++;
    if (f % 5 === 0) {
      const p = f / nFrames;
      const el = (performance.now() - t0) / 1000;
      onProgress({ phase: `Encoding frame ${f} / ${nFrames}`, progress: p, eta: p > 0.02 ? (el / p) * (1 - p) : null });
    }
    if (f >= nFrames) break;
  }
  await audioSlice(Infinity);
  onProgress({ phase: 'Finalizing…', progress: 1, eta: 0 });
  await output.finalize();
  const blob = new Blob([output.target.buffer], { type: 'video/mp4' });
  return { blob, ext: 'mp4', info: { method: 'WebCodecs', video: vcodec, audio: acodec || 'none', width: W, height: H, fps } };
}

async function exportRealtime({ project, url, assets, preset, onProgress, signal }) {
  if (!('MediaRecorder' in window)) throw new Error('This browser cannot export video. Use a recent Chrome, Edge or Safari.');
  const { W, H } = presetSize(preset, project);
  const fps = preset.fps;
  const total = totalDuration(project.clips);
  const types = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  const mimeType = types.find((t) => MediaRecorder.isTypeSupported(t)) || '';

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const video = document.createElement('video');
  video.src = url;
  video.playsInline = true;
  await new Promise((r, j) => ((video.onloadeddata = r), (video.onerror = () => j(new Error('Could not load video')))));
  const actx = new AudioContext();
  const dest = actx.createMediaStreamDestination();
  const engine = new PlaybackEngine({ video, canvas, getProject: () => project, getAssets: () => assets, audioDestination: dest });
  const stream = new MediaStream([...canvas.captureStream(fps).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: preset.videoBitrate, audioBitsPerSecond: AUDIO_BITRATE });
  const parts = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const done = new Promise((r) => (rec.onstop = r));

  engine.seek(0);
  await new Promise((r) => setTimeout(r, 300));
  rec.start(1000);
  const t0 = performance.now();
  engine.onTime = (t) => onProgress({ phase: 'Recording in real time (keep this tab visible)…', progress: t / total, eta: total - t });
  await new Promise((resolve, reject) => {
    engine.onEnded = resolve;
    signal?.addEventListener('abort', () => reject(new DOMException('Export cancelled', 'AbortError')));
    engine.play().catch(reject);
  }).finally(() => {
    engine.destroy();
    if (rec.state !== 'inactive') rec.stop();
  });
  await done;
  actx.close().catch(() => {});
  const type = mimeType.split(';')[0] || 'video/webm';
  const blob = new Blob(parts, { type });
  console.info('realtime export took', (performance.now() - t0) / 1000, 's');
  return { blob, ext: type.includes('mp4') ? 'mp4' : 'webm', info: { method: 'MediaRecorder (real-time)', video: mimeType || 'default', width: W, height: H, fps } };
}
