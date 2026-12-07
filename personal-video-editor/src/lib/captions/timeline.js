/**
 * Turns caption words (stored in SOURCE time, so they survive edits) into
 * timeline-time words and display chunks for the current edit.
 */
import { sourceToTimeline } from '../time.js';

/**
 * Words that survived the edit, mapped to timeline time.
 * A word is kept if its start, middle or end is still in a clip: speech-to-text
 * often stretches a word's end into the following silence, which may have been cut.
 */
export function timelineWords(clips, words) {
  const out = [];
  for (const w of words) {
    const len = Math.max(0.001, w.end - w.start);
    const probes = [w.start + Math.min(0.03, len / 4), (w.start + w.end) / 2, w.end - Math.min(0.03, len / 4)];
    const hits = probes.map((s) => sourceToTimeline(clips, s));
    const first = hits.findIndex((h) => h != null);
    if (first < 0) {
      // Entirely inside a cut. Transcribers often stamp a sentence's last word late,
      // into the pause that the silence remover just cut. If the word sits within 1s
      // after the end of a kept clip, show it at that cut point instead of losing it.
      const snap = snapToCut(clips, w.start);
      if (snap != null) out.push({ id: w.id, text: w.text, tStart: Math.max(0, snap - 0.3), tEnd: snap + 0.15, snapped: true });
      continue;
    }
    const anchor = hits[first];
    let ts = sourceToTimeline(clips, w.start);
    let te = null;
    for (let i = hits.length - 1; i >= 0; i--) if (hits[i] != null) { te = hits[i]; break; }
    // word crosses a cut: clamp to the part that survived
    if (ts == null || ts > anchor) ts = anchor - 0.02;
    if (te == null || te < anchor + 0.05) te = anchor + 0.05;
    out.push({ id: w.id, text: w.text, tStart: Math.max(0, ts), tEnd: te });
  }
  out.sort((a, b) => a.tStart - b.tStart);
  return out;
}

function snapToCut(clips, s) {
  let t = 0;
  let best = null;
  for (const c of clips) {
    t += (c.srcOut - c.srcIn) / c.speed;
    if (c.srcOut <= s && s - c.srcOut <= 1.0) best = t;
  }
  return best;
}

/**
 * Group words into on-screen chunks of at most `maxWords`, breaking early
 * on long pauses or sentence-ending punctuation.
 */
export function buildChunks(words, maxWords) {
  const chunks = [];
  let cur = null;
  words.forEach((w, i) => {
    const prev = words[i - 1];
    const gap = prev ? w.tStart - prev.tEnd : 0;
    const sentenceEnd = prev && /[.!?]$/.test(prev.text);
    if (!cur || cur.words.length >= maxWords || gap > 0.6 || sentenceEnd) {
      cur = { words: [] };
      chunks.push(cur);
    }
    cur.words.push(w);
  });
  chunks.forEach((c) => (c.tStart = c.words[0].tStart));
  chunks.forEach((c, i) => {
    const lastEnd = c.words[c.words.length - 1].tEnd;
    const next = chunks[i + 1];
    // hold the chunk a little after the last word, but never over the next chunk
    c.tEnd = Math.min(lastEnd + 0.35, next ? next.tStart : lastEnd + 0.35);
  });
  return chunks;
}

/** Chunk visible at time t and the active word index inside it. */
export function chunkAt(chunks, t) {
  // binary search on tStart
  let lo = 0;
  let hi = chunks.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (chunks[mid].tStart <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  if (found < 0) return null;
  const c = chunks[found];
  if (t >= c.tEnd) return null;
  let active = -1;
  c.words.forEach((w, i) => {
    if (w.tStart <= t) active = i;
  });
  if (active >= 0 && t > c.words[active].tEnd + 0.15 && active === c.words.length - 1) active = -1;
  return { chunk: c, active };
}
