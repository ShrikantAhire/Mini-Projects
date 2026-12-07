/**
 * Silence detection on the 10ms loudness envelope from media.analyzeAudio().
 *
 * A silence is a run of buckets whose RMS level is below `thresholdDb` lasting at
 * least `minDuration` seconds. Blips shorter than 30ms (mouth clicks, keyboard)
 * inside a silence are ignored. The cut keeps `padding` seconds of the silence on
 * each side so speech doesn't sound clipped.
 */
import { sourceToTimeline } from './time.js';

export function detectSilences(analysis, { thresholdDb = -35, minDuration = 0.5, padding = 0.15 } = {}) {
  const { rms, step } = analysis;
  const thr = Math.pow(10, thresholdDb / 20);
  const n = rms.length;
  const silent = new Uint8Array(n);
  for (let i = 0; i < n; i++) silent[i] = rms[i] < thr ? 1 : 0;

  // fill short loud blips (<= 3 buckets) that sit between silent buckets
  const maxBlip = 3;
  for (let i = 1; i < n; i++) {
    if (silent[i] || !silent[i - 1]) continue;
    let j = i;
    while (j < n && !silent[j] && j - i <= maxBlip) j++;
    if (j < n && silent[j] && j - i <= maxBlip) for (let k = i; k < j; k++) silent[k] = 1;
  }

  const cuts = [];
  let runStart = -1;
  for (let i = 0; i <= n; i++) {
    const s = i < n && silent[i];
    if (s && runStart < 0) runStart = i;
    if (!s && runStart >= 0) {
      const a = runStart * step;
      const b = i * step;
      if (b - a >= minDuration) {
        const start = a + padding;
        const end = b - padding;
        if (end - start > 0.05) cuts.push({ start, end, silenceStart: a, silenceEnd: b, enabled: true });
      }
      runStart = -1;
    }
  }
  return cuts;
}

/** Keep only cuts that overlap the current edit and report how much timeline time each removes. */
export function cutsInEdit(cuts, clips) {
  return cuts
    .map((cut) => {
      let saved = 0;
      for (const c of clips) {
        const a = Math.max(cut.start, c.srcIn);
        const b = Math.min(cut.end, c.srcOut);
        if (b > a) saved += (b - a) / c.speed;
      }
      return { ...cut, saved, at: sourceToTimeline(clips, Math.max(cut.start, clips[0]?.srcIn ?? 0)) };
    })
    .filter((c) => c.saved > 0.01);
}
