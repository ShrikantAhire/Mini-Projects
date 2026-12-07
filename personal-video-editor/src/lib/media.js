/**
 * Media helpers: metadata, audio decoding, loudness envelope, thumbnails.
 *
 * Decoding uses mediabunny (WebCodecs) when available because it streams the file
 * instead of loading it all into memory. If WebCodecs is missing or the codec is not
 * supported, we fall back to AudioContext.decodeAudioData.
 */
import { Input, BlobSource, ALL_FORMATS, AudioBufferSink, CanvasSink } from 'mediabunny';

export const ENVELOPE_STEP = 0.01; // seconds per envelope bucket (10ms)
export const hasWebCodecs = () => typeof window !== 'undefined' && 'VideoEncoder' in window && 'AudioDecoder' in window;

/** Read width/height/duration with a throwaway <video> element (works for every format the browser can play). */
export function probeVideo(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.onloadedmetadata = () => {
      const done = () => {
        resolve({ duration: v.duration, width: v.videoWidth, height: v.videoHeight });
        v.removeAttribute('src'); // release the file so the caller can revoke the URL
        v.load();
      };
      // some WebM files report Infinity until you seek to the end
      if (!Number.isFinite(v.duration)) {
        v.currentTime = 1e9;
        v.ondurationchange = () => Number.isFinite(v.duration) && done();
      } else done();
    };
    v.onerror = () => reject(new Error('This browser cannot play that file. Try MP4 (H.264) or WebM.'));
    v.src = url;
  });
}

/**
 * Stream decoded audio chunks: cb(channels: Float32Array[], sampleRate, timestamp).
 * Returns false when the file has no audio track.
 */
async function forEachAudioChunk(file, cb) {
  if (hasWebCodecs()) {
    try {
      const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
      const track = await input.getPrimaryAudioTrack();
      if (!track) return false;
      if (await track.canDecode()) {
        const sink = new AudioBufferSink(track);
        for await (const { buffer, timestamp } of sink.buffers()) {
          const ch = [];
          for (let c = 0; c < buffer.numberOfChannels; c++) ch.push(buffer.getChannelData(c));
          cb(ch, buffer.sampleRate, timestamp);
        }
        return true;
      }
    } catch (e) {
      console.warn('mediabunny audio decode failed, falling back', e);
    }
  }
  const ac = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100);
  let buf;
  try {
    buf = await ac.decodeAudioData(await file.arrayBuffer());
  } catch {
    return false;
  }
  const ch = [];
  for (let c = 0; c < buf.numberOfChannels; c++) ch.push(buf.getChannelData(c));
  cb(ch, buf.sampleRate, 0);
  return true;
}

/**
 * Loudness envelope in 10ms buckets: rms (linear) and peak (linear), mono.
 * Used for the waveform, silence detection and normalize.
 */
export async function analyzeAudio(file, duration) {
  const n = Math.ceil(duration / ENVELOPE_STEP) + 1;
  const sumSq = new Float64Array(n);
  const count = new Uint32Array(n);
  const peak = new Float32Array(n);
  const ok = await forEachAudioChunk(file, (ch, sr, ts) => {
    const len = ch[0].length;
    const nc = ch.length;
    const start = Math.round(ts * sr);
    for (let i = 0; i < len; i++) {
      let v = 0;
      for (let c = 0; c < nc; c++) v += ch[c][i];
      v /= nc;
      const b = Math.floor((start + i) / sr / ENVELOPE_STEP);
      if (b < 0 || b >= n) continue;
      sumSq[b] += v * v;
      count[b]++;
      const a = Math.abs(v);
      if (a > peak[b]) peak[b] = a;
    }
  });
  if (!ok) return null;
  const rms = new Float32Array(n);
  for (let i = 0; i < n; i++) rms[i] = count[i] ? Math.sqrt(sumSq[i] / count[i]) : 0;
  return { step: ENVELOPE_STEP, rms, peak };
}

/** Full-resolution decode (stereo max) for export mixing. */
export async function decodeAudioFull(file, duration) {
  let sampleRate = 0;
  let channels = null;
  const ok = await forEachAudioChunk(file, (ch, sr, ts) => {
    if (!channels) {
      sampleRate = sr;
      const nc = Math.min(2, ch.length);
      channels = Array.from({ length: nc }, () => new Float32Array(Math.ceil((duration + 1) * sr)));
    }
    const start = Math.round(ts * sr);
    channels.forEach((out, c) => {
      const src = ch[Math.min(c, ch.length - 1)];
      for (let i = 0; i < src.length; i++) {
        const j = start + i;
        if (j >= 0 && j < out.length) out[j] = src[i];
      }
    });
  });
  if (!ok || !channels) return null;
  return { sampleRate, channels };
}

/** Mono 16kHz Float32Array for speech recognition. */
export async function decodeMono16k(file, duration) {
  const full = await decodeAudioFull(file, duration);
  if (!full) return null;
  const { sampleRate, channels } = full;
  const mono = new Float32Array(channels[0].length);
  channels.forEach((c) => {
    for (let i = 0; i < mono.length; i++) mono[i] += c[i] / channels.length;
  });
  const outLen = Math.ceil((mono.length * 16000) / sampleRate);
  const ctx = new OfflineAudioContext(1, outLen, 16000);
  const buf = ctx.createBuffer(1, mono.length, sampleRate);
  buf.copyToChannel(mono, 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  src.start();
  const rendered = await ctx.startRendering();
  return rendered.getChannelData(0);
}

/**
 * Thumbnail strip for the timeline: [{ t, canvas }].
 * Uses mediabunny when possible, otherwise seeks a hidden <video>.
 */
export async function makeThumbnails(file, url, duration, height = 48) {
  const count = Math.min(120, Math.max(8, Math.ceil(duration / 1)));
  const times = Array.from({ length: count }, (_, i) => ((i + 0.5) * duration) / count);
  if (hasWebCodecs()) {
    try {
      const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
      const track = await input.getPrimaryVideoTrack();
      if (track && (await track.canDecode())) {
        const sink = new CanvasSink(track, { height, poolSize: 0 });
        const out = [];
        let i = 0;
        for await (const wc of sink.canvasesAtTimestamps(times)) {
          if (wc) out.push({ t: times[i], canvas: wc.canvas });
          i++;
        }
        if (out.length) return out;
      }
    } catch (e) {
      console.warn('thumbnail decode failed, falling back', e);
    }
  }
  const v = document.createElement('video');
  v.muted = true;
  v.src = url;
  await new Promise((r) => (v.onloadeddata = r));
  const out = [];
  for (const t of times) {
    v.currentTime = t;
    await new Promise((r) => (v.onseeked = r));
    const c = document.createElement('canvas');
    c.height = height;
    c.width = Math.round((height * v.videoWidth) / v.videoHeight);
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    out.push({ t, canvas: c });
  }
  return out;
}

/** Linear → dBFS. */
export const toDb = (v) => (v > 1e-9 ? 20 * Math.log10(v) : -120);
