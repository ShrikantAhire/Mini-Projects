/**
 * The compositor. Preview and export both call renderFrame(), so what you see is
 * exactly what gets exported.
 *
 * Layer order: source video (crop + filters + transition) → overlays → captions.
 */
import { locate } from './time.js';
import { getStyle, DEFAULT_SETTINGS, hexToRgba, strokeFill, roundRect } from './captions/styles.js';
import { chunkAt } from './captions/timeline.js';

export const ASPECTS = {
  '16:9': 16 / 9,
  '9:16': 9 / 16,
  '1:1': 1,
  '4:5': 4 / 5,
};

/** Output size for an aspect ratio, given the length of the short side. */
export function sizeFor(aspect, shortSide, media) {
  const r = aspect === 'original' && media ? media.width / media.height : ASPECTS[aspect] || 16 / 9;
  let w, h;
  if (r >= 1) {
    h = shortSide;
    w = Math.round(shortSide * r);
  } else {
    w = shortSide;
    h = Math.round(shortSide / r);
  }
  // encoders want even dimensions
  return { W: w - (w % 2), H: h - (h % 2) };
}

export function filterString(f) {
  if (!f) return 'none';
  const parts = [];
  if (f.brightness !== 100) parts.push(`brightness(${f.brightness}%)`);
  if (f.contrast !== 100) parts.push(`contrast(${f.contrast}%)`);
  if (f.saturation !== 100) parts.push(`saturate(${f.saturation}%)`);
  if (f.bw) parts.push('grayscale(100%)');
  return parts.length ? parts.join(' ') : 'none';
}

/** Draw the source frame "cover"-fitted into W×H with the project's crop pan/zoom and the clip's filters. */
export function drawSource(ctx, frame, fw, fh, clip, crop, W, H) {
  if (!frame || !fw || !fh) return;
  const zoom = crop?.zoom ?? 1;
  const scale = Math.max(W / fw, H / fh) * zoom;
  const dw = fw * scale;
  const dh = fh * scale;
  const dx = (W - dw) * (crop?.x ?? 0.5);
  const dy = (H - dh) * (crop?.y ?? 0.5);
  ctx.save();
  ctx.filter = filterString(clip?.filters);
  ctx.drawImage(frame, dx, dy, dw, dh);
  ctx.restore();
}

/** Transition state for the clip under the playhead. */
export function transitionState(clips, loc) {
  const res = { dissolve: 0, black: 0 };
  if (!loc) return res;
  const { clip, index, local, len } = loc;
  const tin = clip.transitionIn;
  if (index > 0 && tin && tin.type !== 'cut') {
    const prevLen = (clips[index - 1].srcOut - clips[index - 1].srcIn) / clips[index - 1].speed;
    const d = Math.min(tin.duration, len, prevLen);
    if (tin.type === 'dissolve' && local < d) res.dissolve = 1 - local / d;
    if (tin.type === 'fade' && local < d / 2) res.black = 1 - local / (d / 2);
  }
  const next = clips[index + 1];
  if (next?.transitionIn?.type === 'fade') {
    const nextLen = (next.srcOut - next.srcIn) / next.speed;
    const d = Math.min(next.transitionIn.duration, len, nextLen);
    const left = len - local;
    if (left < d / 2) res.black = Math.max(res.black, 1 - left / (d / 2));
  }
  return res;
}

/**
 * @param ctx      2D context of the output canvas
 * @param o.W,o.H  output size
 * @param o.t      timeline time
 * @param o.project
 * @param o.frame  current source frame (video element, canvas, VideoFrame)
 * @param o.fw,o.fh source frame size
 * @param o.hold   canvas holding the previous clip's last frame (already cropped/filtered) for dissolves
 * @param o.chunks caption chunks from buildChunks()
 * @param o.assets { [imageKey]: HTMLImageElement }
 * @param o.hitBoxes optional array, filled with overlay bounding boxes (for drag in preview)
 * @param o.hideOverlayId optional overlay id to skip (none by default)
 */
export function renderFrame(ctx, o) {
  const { W, H, t, project } = o;
  ctx.save();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  const loc = project.clips.length ? locate(project.clips, t) : null;
  if (loc && o.frame) {
    const tr = transitionState(project.clips, loc);
    if (tr.dissolve > 0 && o.hold) {
      ctx.drawImage(o.hold, 0, 0, W, H);
      ctx.globalAlpha = 1 - tr.dissolve;
    }
    drawSource(ctx, o.frame, o.fw, o.fh, loc.clip, project.crop, W, H);
    ctx.globalAlpha = 1;
    if (tr.black > 0) {
      ctx.fillStyle = `rgba(0,0,0,${tr.black})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  const unit = Math.min(W, H) / 1080;
  drawOverlays(ctx, o, unit);
  drawCaptions(ctx, o, unit);
  ctx.restore();
}

function drawCaptions(ctx, o, unit) {
  const cap = o.project.captions;
  if (!cap?.enabled || !o.chunks?.length) return;
  const hit = chunkAt(o.chunks, o.t);
  if (!hit) return;
  const style = getStyle(cap.styleId);
  const settings = { ...DEFAULT_SETTINGS, ...cap.settings };
  ctx.save();
  style.draw(ctx, hit.chunk, hit.active, settings, { W: o.W, H: o.H, t: o.t, unit });
  ctx.restore();
}

function drawOverlays(ctx, o, unit) {
  const { W, H, t } = o;
  for (const ov of o.project.overlays) {
    if (t < ov.start || t >= ov.end) continue;
    ctx.save();
    const cx = ov.x * W;
    const cy = ov.y * H;
    let box = null;
    if (ov.type === 'image') {
      const img = o.assets?.[ov.imageKey];
      if (img && img.naturalWidth) {
        const w = ov.scale * W;
        const h = (w * img.naturalHeight) / img.naturalWidth;
        ctx.translate(cx, cy);
        ctx.rotate(((ov.rotation || 0) * Math.PI) / 180);
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
        box = { w, h };
      }
    } else {
      const size = ov.size * unit;
      const font = ov.type === 'emoji' ? `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif` : `${ov.weight || 800} ${size}px "${ov.font || 'Montserrat'}", sans-serif`;
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.translate(cx, cy);
      ctx.rotate(((ov.rotation || 0) * Math.PI) / 180);
      const lines = String(ov.text || '').split('\n');
      const lh = size * 1.2;
      const widths = lines.map((l) => ctx.measureText(l).width);
      const bw = Math.max(...widths, 1);
      const bh = lh * lines.length;
      if (ov.type === 'text' && ov.background) {
        ctx.fillStyle = hexToRgba(ov.bgColor || '#000000', ov.bgOpacity ?? 0.6);
        roundRect(ctx, -bw / 2 - size * 0.35, -bh / 2 - size * 0.15, bw + size * 0.7, bh + size * 0.3, size * 0.25);
      }
      lines.forEach((l, i) => {
        const y = (i - (lines.length - 1) / 2) * lh;
        if (ov.type === 'emoji') {
          ctx.fillText(l, 0, y);
        } else {
          strokeFill(ctx, l, 0, y, ov.color || '#fff', (ov.outline || 0) * unit, ov.outlineColor || '#000');
        }
      });
      box = { w: bw + size * 0.7, h: bh + size * 0.3 };
    }
    ctx.restore();
    if (box && o.hitBoxes) o.hitBoxes.push({ id: ov.id, x: cx - box.w / 2, y: cy - box.h / 2, w: box.w, h: box.h });
  }
}
