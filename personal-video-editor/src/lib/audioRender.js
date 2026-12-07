/**
 * Offline audio mix for export: cut, speed (pitch preserved), volume, mute, fades.
 * Output is always 48 kHz so every encoder (AAC or Opus) accepts it.
 */
import { clipLength } from './time.js';

export const OUT_RATE = 48000;

/** Linear-interpolation resample of a slice [a, b) of `input` (sample indices at rate inRate). */
function resampleSlice(input, a, b, inRate, outRate) {
  const ratio = inRate / outRate;
  const n = Math.max(0, Math.floor((b - a) / ratio));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = a + i * ratio;
    const j = Math.floor(x);
    const f = x - j;
    const s0 = input[j] ?? 0;
    const s1 = input[j + 1] ?? s0;
    out[i] = s0 + (s1 - s0) * f;
  }
  return out;
}

/**
 * WSOLA time-stretch: changes tempo by `rate` (2 = twice as fast) without changing pitch.
 * All channels share the same splice points (chosen on their mix) so stereo stays aligned.
 */
export function timeStretch(channels, rate, sr = OUT_RATE) {
  if (Math.abs(rate - 1) < 1e-3) return channels;
  const N = Math.round(sr * 0.04) & ~1; // 40ms frames
  const Hs = N / 2; // synthesis hop (50% overlap)
  const tol = Math.round(sr * 0.012); // ±12ms search
  const len = channels[0].length;
  const outLen = Math.floor(len / rate);
  const mix = new Float32Array(len);
  channels.forEach((c) => c.forEach((v, i) => (mix[i] += v)));
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N); // periodic Hann, sums to 1 at 50%
  const outs = channels.map(() => new Float32Array(outLen + N));
  let prevIn = 0;
  for (let outPos = 0, k = 0; outPos < outLen; outPos += Hs, k++) {
    const nominal = Math.round(outPos * rate);
    let best = nominal;
    if (k > 0) {
      // natural continuation of the previous frame
      const target = prevIn + Hs;
      let bestScore = -Infinity;
      for (let d = -tol; d <= tol; d += 2) {
        const cand = nominal + d;
        if (cand < 0 || cand + N > len) continue;
        let score = 0;
        for (let i = 0; i < Hs; i += 4) score += mix[cand + i] * (mix[target + i] || 0);
        if (score > bestScore) {
          bestScore = score;
          best = cand;
        }
      }
    }
    best = Math.max(0, Math.min(best, len - 1));
    channels.forEach((c, ci) => {
      const o = outs[ci];
      for (let i = 0; i < N; i++) {
        const v = c[best + i];
        if (v !== undefined) o[outPos + i] += v * win[i];
      }
    });
    prevIn = best;
  }
  return outs.map((o) => o.subarray(0, outLen));
}

/**
 * @param project
 * @param source { sampleRate, channels } from media.decodeAudioFull, or null for silence
 * @returns AudioBuffer at 48kHz
 */
export function renderTimelineAudio(project, source) {
  const nc = source ? source.channels.length : 2;
  const totalSec = project.clips.reduce((s, c) => s + clipLength(c), 0);
  const totalLen = Math.ceil(totalSec * OUT_RATE);
  const out = Array.from({ length: nc }, () => new Float32Array(totalLen));
  let pos = 0;
  project.clips.forEach((clip, i) => {
    const lenOut = Math.round(clipLength(clip) * OUT_RATE);
    if (source && !clip.muted && clip.volume > 0) {
      const sr = source.sampleRate;
      const a = Math.floor(clip.srcIn * sr);
      const b = Math.floor(clip.srcOut * sr);
      let seg = source.channels.map((ch) => resampleSlice(ch, a, b, sr, OUT_RATE));
      seg = timeStretch(seg, clip.speed);
      // fades: 8ms declick on every edge, longer when a fade transition touches this clip
      const edge = Math.round(0.008 * OUT_RATE);
      const next = project.clips[i + 1];
      const fadeIn = i > 0 && clip.transitionIn.type === 'fade' ? Math.round((clip.transitionIn.duration / 2) * OUT_RATE) : edge;
      const fadeOut = next?.transitionIn.type === 'fade' ? Math.round((next.transitionIn.duration / 2) * OUT_RATE) : edge;
      const n = Math.min(lenOut, seg[0].length);
      seg.forEach((s, c) => {
        const o = out[c];
        for (let k = 0; k < n; k++) {
          let g = clip.volume;
          if (k < fadeIn) g *= k / fadeIn;
          if (n - k < fadeOut) g *= (n - k) / fadeOut;
          o[pos + k] += s[k] * g;
        }
      });
    }
    pos += lenOut;
  });

  // safety: if boosted audio clips, pull the whole mix down to -0.5 dBFS
  let peak = 0;
  out.forEach((ch) => ch.forEach((v) => (peak = Math.max(peak, Math.abs(v)))));
  if (peak > 0.944) {
    const g = 0.944 / peak;
    out.forEach((ch) => ch.forEach((v, i) => (ch[i] = v * g)));
  }

  const buf = new AudioBuffer({ length: Math.max(1, totalLen), numberOfChannels: nc, sampleRate: OUT_RATE });
  out.forEach((ch, c) => buf.copyToChannel(ch, c));
  return buf;
}
