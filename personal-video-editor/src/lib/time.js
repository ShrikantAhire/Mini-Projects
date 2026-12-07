/**
 * Timeline math.
 *
 * The project holds ONE source video. The edit is an ordered list of clips, each a
 * range [srcIn, srcOut) of that source played at `speed`. Clips are packed end to end
 * on the timeline (no gaps), so a clip's timeline position is the sum of the lengths
 * of the clips before it.
 */

export const MIN_CLIP = 0.1; // seconds of timeline, smallest clip we allow

export const clipLength = (c) => Math.max(0, (c.srcOut - c.srcIn) / c.speed);

/** [{ clip, index, start, end }] in timeline seconds. */
export function layoutClips(clips) {
  let t = 0;
  return clips.map((clip, index) => {
    const start = t;
    t += clipLength(clip);
    return { clip, index, start, end: t };
  });
}

export const totalDuration = (clips) => clips.reduce((s, c) => s + clipLength(c), 0);

/** Find which clip plays at timeline time t and the matching source time. */
export function locate(clips, t) {
  let start = 0;
  for (let i = 0; i < clips.length; i++) {
    const c = clips[i];
    const len = clipLength(c);
    const isLast = i === clips.length - 1;
    if (t < start + len || isLast) {
      const local = Math.min(Math.max(0, t - start), len);
      return { index: i, clip: c, start, local, len, src: c.srcIn + local * c.speed };
    }
    start += len;
  }
  return null;
}

/** Map a source time to timeline time (first clip that contains it), or null if it was cut. */
export function sourceToTimeline(clips, s) {
  let start = 0;
  for (const c of clips) {
    if (s >= c.srcIn && s < c.srcOut) return start + (s - c.srcIn) / c.speed;
    start += clipLength(c);
  }
  return null;
}

export function formatTime(sec, withFrames = false) {
  if (!Number.isFinite(sec)) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const base = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  if (!withFrames) return base;
  const cs = Math.floor((sec % 1) * 100);
  return `${base}.${String(cs).padStart(2, '0')}`;
}

export const uid = () => Math.random().toString(36).slice(2, 10);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
