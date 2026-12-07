/**
 * Caption import: .srt / .vtt → word list with source-time timestamps.
 * Cue timing is spread over its words by character length, which is close enough
 * for word-by-word display when the file has no per-word timing.
 */
import { uid } from '../time.js';

const ts = (s) => {
  const m = s.trim().replace(',', '.').match(/(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)/);
  if (!m) return NaN;
  return (Number(m[1] || 0) * 3600) + Number(m[2]) * 60 + Number(m[3]);
};

export function parseSubtitles(text) {
  const cues = [];
  const blocks = text.replace(/\r/g, '').split(/\n\s*\n/);
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim() !== '');
    const idx = lines.findIndex((l) => l.includes('-->'));
    if (idx < 0) continue;
    const [a, b] = lines[idx].split('-->');
    const start = ts(a);
    const end = ts(b.trim().split(/\s+/)[0]);
    const body = lines
      .slice(idx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .replace(/\{[^}]+\}/g, '')
      .trim();
    if (Number.isFinite(start) && Number.isFinite(end) && body) cues.push({ start, end, text: body });
  }
  return cues;
}

/** Split cues (or any segments with start/end/text) into timed words. */
export function segmentsToWords(segments) {
  const words = [];
  for (const seg of segments) {
    const parts = seg.text.split(/\s+/).filter(Boolean);
    const totalChars = parts.reduce((s, p) => s + p.length + 1, 0);
    let t = seg.start;
    const dur = Math.max(0.05, seg.end - seg.start);
    for (const p of parts) {
      const d = (dur * (p.length + 1)) / totalChars;
      words.push({ id: uid(), text: p, start: t, end: t + d });
      t += d;
    }
  }
  return words;
}

/** Export words back to SRT (useful for YouTube uploads). */
export function wordsToSrt(chunks) {
  const f = (s) => {
    const ms = Math.round(s * 1000);
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    const sec = Math.floor((ms % 60000) / 1000);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
  };
  return chunks.map((c, i) => `${i + 1}\n${f(c.tStart)} --> ${f(c.tEnd)}\n${c.words.map((w) => w.text).join(' ')}\n`).join('\n');
}
