/**
 * Caption style registry.
 *
 * A style is a plain object:
 *   id        unique key stored in the project
 *   name      label shown in the Captions panel
 *   defaults  settings applied when the user picks the style (they can tweak them after)
 *   draw(ctx, chunk, activeIndex, settings, frame)
 *        chunk       { words: [{ text, tStart, tEnd }], tStart, tEnd }  (timeline seconds)
 *        activeIndex index of the word being spoken right now (-1 if between words)
 *        settings    merged caption settings (see DEFAULT_SETTINGS)
 *        frame       { W, H, t, unit }  canvas size, timeline time, unit = px per "1080p pixel"
 *
 * To add a style: write an object like the ones below and add it to CAPTION_STYLES.
 * See README.md, "Adding a caption style".
 */

export const FONTS = ['Montserrat', 'Anton', 'Bebas Neue', 'Inter', 'Arial', 'Georgia', 'Impact'];

/** Settings every style understands. Styles override some of these in `defaults`. */
export const DEFAULT_SETTINGS = {
  font: 'Montserrat',
  weight: 900,
  size: 72, // px at 1080 (short side); scaled to the output size
  positionY: 0.62, // 0 = top, 1 = bottom (centre of the caption block)
  color: '#ffffff',
  highlight: '#facc15',
  uppercase: true,
  outline: 8, // px at 1080
  outlineColor: '#000000',
  background: false,
  bgColor: '#000000',
  bgOpacity: 0.6,
  maxWords: 3,
  lines: 2,
};

// ---------- shared drawing helpers ----------

export function fontString(s, unit, scale = 1) {
  return `${s.weight} ${Math.round(s.size * unit * scale)}px "${s.font}", sans-serif`;
}

/** Break words into centred lines no wider than maxWidth. Returns per-word boxes. */
export function layoutWords(ctx, texts, maxWidth, lineHeight, gap = 1) {
  const space = ctx.measureText(' ').width * gap;
  const lines = [[]];
  let lineW = 0;
  texts.forEach((text, i) => {
    const w = ctx.measureText(text).width;
    const cur = lines[lines.length - 1];
    if (cur.length && lineW + space + w > maxWidth) {
      lines.push([]);
      lineW = 0;
    }
    lines[lines.length - 1].push({ i, text, w });
    lineW += (lines[lines.length - 1].length > 1 ? space : 0) + w;
  });
  const boxes = [];
  lines.forEach((line, li) => {
    const total = line.reduce((s, b) => s + b.w, 0) + space * (line.length - 1);
    let x = -total / 2;
    line.forEach((b) => {
      boxes[b.i] = { text: b.text, x: x + b.w / 2, y: (li - (lines.length - 1) / 2) * lineHeight, w: b.w, line: li };
      x += b.w + space;
    });
  });
  return { boxes, lines: lines.length, widths: lines.map((l) => l.reduce((s, b) => s + b.w, 0) + space * (l.length - 1)) };
}

export function strokeFill(ctx, text, x, y, fill, outline, outlineColor) {
  if (outline > 0) {
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = outline;
    ctx.strokeStyle = outlineColor;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

export function hexToRgba(hex, a) {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const prep = (w, s) => (s.uppercase ? w.toUpperCase() : w);

// ---------- styles ----------

/** Big bold centre words, current word pops in the highlight colour. */
const hormozi = {
  id: 'hormozi',
  name: 'Big bold center',
  description: 'Hormozi-style: 1 to 3 huge words, active word pops in colour.',
  defaults: { font: 'Montserrat', weight: 900, size: 92, positionY: 0.6, uppercase: true, outline: 12, maxWords: 3, highlight: '#facc15', background: false },
  draw(ctx, chunk, active, s, { W, H, t, unit }) {
    ctx.font = fontString(s, unit);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const texts = chunk.words.map((w) => prep(w.text, s));
    const lh = s.size * unit * 1.15;
    const { boxes } = layoutWords(ctx, texts, W * 0.86, lh, 1.8); // extra gap: the active word scales up
    const cy = H * s.positionY;
    if (s.background) drawBlockBg(ctx, boxes, cy, lh, s, unit);
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 18 * unit;
    ctx.shadowOffsetY = 6 * unit;
    boxes.forEach((b, i) => {
      const isActive = i === active;
      // quick "pop" for the active word during its first 120ms
      const age = isActive ? t - chunk.words[i].tStart : 1;
      const scale = isActive ? 1 + 0.12 * Math.max(0, 1 - age / 0.12) + 0.04 : 1;
      ctx.save();
      ctx.translate(W / 2 + b.x, cy + b.y);
      ctx.scale(scale, scale);
      strokeFill(ctx, b.text, 0, 0, isActive ? s.highlight : s.color, s.outline * unit, s.outlineColor);
      ctx.restore();
    });
    ctx.shadowColor = 'transparent';
  },
};

/** Clean sentence on a dark bar near the bottom. */
const lowerThird = {
  id: 'lowerThird',
  name: 'Lower third',
  description: 'Sentence-case line on a translucent bar near the bottom.',
  defaults: { font: 'Inter', weight: 600, size: 44, positionY: 0.86, uppercase: false, outline: 0, maxWords: 8, background: true, bgColor: '#000000', bgOpacity: 0.65, color: '#ffffff', highlight: '#ffffff' },
  draw(ctx, chunk, active, s, { W, H, unit }) {
    ctx.font = fontString(s, unit);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const texts = chunk.words.map((w) => prep(w.text, s));
    const lh = s.size * unit * 1.3;
    const { boxes } = layoutWords(ctx, texts, W * 0.8, lh);
    const cy = H * s.positionY;
    if (s.background) drawBlockBg(ctx, boxes, cy, lh, s, unit);
    boxes.forEach((b, i) => {
      const fill = i === active && s.highlight !== s.color ? s.highlight : s.color;
      strokeFill(ctx, b.text, W / 2 + b.x, cy + b.y, fill, s.outline * unit, s.outlineColor);
    });
  },
};

/** Whole line visible, words already spoken stay white, current word yellow. */
const karaoke = {
  id: 'karaoke',
  name: 'Karaoke highlight',
  description: 'Full line on screen, the current word lights up yellow.',
  defaults: { font: 'Montserrat', weight: 900, size: 64, positionY: 0.75, uppercase: true, outline: 9, maxWords: 6, highlight: '#facc15', color: '#ffffff', background: false },
  draw(ctx, chunk, active, s, { W, H, unit }) {
    ctx.font = fontString(s, unit);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const texts = chunk.words.map((w) => prep(w.text, s));
    const lh = s.size * unit * 1.2;
    const { boxes } = layoutWords(ctx, texts, W * 0.86, lh);
    const cy = H * s.positionY;
    if (s.background) drawBlockBg(ctx, boxes, cy, lh, s, unit);
    boxes.forEach((b, i) => {
      const fill = i === active ? s.highlight : i < active ? s.color : hexToRgba(s.color, 0.75);
      strokeFill(ctx, b.text, W / 2 + b.x, cy + b.y, fill, s.outline * unit, s.outlineColor);
    });
  },
};

/** Rounded background behind each line of a laid-out block. */
function drawBlockBg(ctx, boxes, cy, lh, s, unit) {
  const lines = {};
  boxes.forEach((b) => {
    const l = (lines[b.line] ||= { min: Infinity, max: -Infinity, y: b.y });
    l.min = Math.min(l.min, b.x - b.w / 2);
    l.max = Math.max(l.max, b.x + b.w / 2);
  });
  const W = ctx.canvas.width;
  ctx.fillStyle = hexToRgba(s.bgColor, s.bgOpacity);
  const padX = 22 * unit;
  const padY = 8 * unit;
  Object.values(lines).forEach((l) => {
    roundRect(ctx, W / 2 + l.min - padX, cy + l.y - lh / 2 - padY / 2, l.max - l.min + padX * 2, lh + padY, 14 * unit);
  });
}

export const CAPTION_STYLES = [hormozi, lowerThird, karaoke];
export const getStyle = (id) => CAPTION_STYLES.find((s) => s.id === id) || hormozi;
