// Zerodha Explained Like You're 5: pure function of time. window.seek(t) paints frame t.
// Timed in SECONDS against the placed VO (vo_timeline.json); docs/shotlist.md is the plan.
import * as M from './lib/motion.js';
import { C, person, phone, bank, tick, city, line, circle, ell } from './art.js';

const { W, H, E, prog, lerp, clamp, spring, SPRING, wobble, font, fill, rrect, mulberry32, hash01, noise1 } = M;
const DISPLAY = 'Display', UI = 'UI';
const B = (t) => (t - 0.0015) / 0.6000;   // seconds -> beats (beats.json: 100 bpm)
const GOLD = '#e3c35c', MUSTARD = '#e0a92e';

// ------------------------------------------------------------------ VO data
let VO = [], LIP = null;
const NARR = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8'];
const CAPTEXT = {
  n1: ['This broker charges ₹0 to buy shares.', 'It took no investor money,', 'and it runs no ads.', 'Yet in one year,', 'it made about ₹4,700 crore in profit.'],
  n2: ['So how does a company that charges nothing', 'make that much?'],
  n3: ['Bengaluru, the late nineties.', 'Teenager Nithin Kamath starts trading stocks,', 'and works night shifts at a call centre.'],
  b1: ['“That\'s half a percent of your trade, sir.”'],
  k1: ['“For pressing one button?”'],
  n4: ['Big brokers took a slice of every trade.', 'The more you traded, the more they took.'],
  n5: ['In 2010,', 'Nithin and his brother Nikhil start Zerodha.', 'Zero, plus rodha, meaning barrier.'],
  n6: ['A flat ₹20 a trade.', 'And from 2015,', 'buying shares to keep costs nothing.'],
  b2: ['“Zero? Then how do they make money?”'],
  n7: ['Millions of customers, a small team,', 'almost no marketing.', 'By 2019, it was India\'s biggest broker.'],
  n8: ['It earns a little from millions of people,', 'instead of a lot from a few.'],
};
const vline = (k) => VO.find((r) => r.key === k) || { start: 0, end: 0 };
const mouthOf = (t, keys) => {
  if (!LIP) return 0;
  for (const k of keys) {
    const r = vline(k);
    if (t >= r.start && t <= r.end) {
      const v = LIP.env[Math.min(LIP.env.length - 1, Math.floor(t * LIP.fps))] || 0;
      return v * (0.75 + 0.25 * Math.abs(Math.sin(t * 23)));
    }
  }
  return 0;
};

// ------------------------------------------------------------------ helpers
const sp = (t, t0, cfg = SPRING.bouncy) => spring(t - t0, cfg);
const ez = (t, a, b, f = E.inOutCubic) => f(prog(t, a, b));
const blinkAt = (t, times) => { for (const b of times) { const d = Math.abs(t - b); if (d < 0.09) return 1 - d / 0.09; } return 0; };
const BLINKS = [1.9, 5.8, 9.7, 13.2, 16.8, 19.9, 24.1, 28.3, 33.6, 36.9, 41.2, 45.5, 48.4, 52.1, 55.3, 59.1];
function zoomAt(ctx, s, cx, cy, tx = cx, ty = cy) { ctx.translate(tx, ty); ctx.scale(s, s); ctx.translate(-cx, -cy); }
const logZ = (a, b, p) => a * (b / a) ** p;
function outlined(ctx, str, x, y, size, color = C.white, stroke = C.ink, align = 'left', lw = 0.07) {
  ctx.font = font(size, 400, DISPLAY); ctx.textAlign = align; ctx.lineJoin = 'round';
  if (lw > 0) { ctx.lineWidth = size * lw * 2; ctx.strokeStyle = stroke; ctx.strokeText(str, x, y); }
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function pill(ctx, str, x, y, size, bg = C.red, fg = C.white, align = 'center', pad = 0.42) {
  ctx.font = font(size, 800, UI); const w = ctx.measureText(str).width, h = size * 1.5;
  const x0 = align === 'center' ? x - w / 2 - size * pad : x;
  rrect(ctx, x0, y - h * 0.72, w + size * pad * 2, h, size * 0.25); ctx.fillStyle = bg; ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = C.ink; ctx.stroke();
  ctx.fillStyle = fg; ctx.textAlign = 'left'; ctx.fillText(str, x0 + size * pad, y);
  return w + size * pad * 2;
}
function popPill(ctx, t, t0, str, x, y, size, bg, fg, rot = 0) {
  const k = sp(t, t0, SPRING.bouncy); if (k <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot + 0.08 * wobble(t - t0, 2, 3)); ctx.scale(k, k); pill(ctx, str, 0, 0, size, bg, fg); ctx.restore();
}
function stamp(ctx, str, x, y, size, rot, k, color = C.red) {
  if (k <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); const s = lerp(1.8, 1, clamp(k)); ctx.scale(s, s); ctx.globalAlpha = clamp(k * 3);
  ctx.font = font(size, 400, DISPLAY); const w = ctx.measureText(str).width;
  rrect(ctx, -w / 2 - size * 0.25, -size * 0.92, w + size * 0.5, size * 1.12, 10);
  ctx.lineWidth = size * 0.08; ctx.strokeStyle = color; ctx.stroke();
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.fillText(str, 0, 0);
  ctx.restore();
}
function paperBg(ctx, tone = C.paper) {
  ctx.fillStyle = tone; ctx.fillRect(-W, -H, 3 * W, 3 * H);
  ctx.fillStyle = 'rgba(38,42,51,.05)';
  for (let x = -W; x < 2 * W; x += 60) ctx.fillRect(x, -H, 2, 3 * H);
  for (let y = -H; y < 2 * H; y += 60) ctx.fillRect(-W, y, 3 * W, 2);
}
function darkBg(ctx, seed = 1) {
  const g = ctx.createRadialGradient(W / 2, H * 0.45, 100, W / 2, H * 0.5, W * 0.8);
  g.addColorStop(0, '#36405a'); g.addColorStop(1, '#161b26'); ctx.fillStyle = g; ctx.fillRect(-W, -H, 3 * W, 3 * H);
  // faint candlesticks: the trading-floor texture
  ctx.globalAlpha = 0.09;
  for (let i = 0; i < 48; i++) {
    const x = 20 + i * 40, h = 40 + hash01(i, seed) * 120, y = 640 - noise1(i * 0.3, seed) * 160;
    ctx.fillStyle = hash01(i, seed + 5) > 0.45 ? '#ffffff' : C.red;
    ctx.fillRect(x, y - h / 2, 18, h); ctx.fillRect(x + 8, y - h / 2 - 24, 2, h + 48);
  }
  ctx.globalAlpha = 1;
}
function stringArc(ctx, a, b, k, lift = 120, w = 6, dash = null) {
  if (k <= 0) return;
  const mx = (a[0] + b[0]) / 2, my = Math.min(a[1], b[1]) - lift;
  ctx.beginPath(); const N = 40, n = Math.max(2, Math.round(N * clamp(k)));
  for (let i = 0; i <= n; i++) {
    const s = i / N;
    const x = (1 - s) ** 2 * a[0] + 2 * (1 - s) * s * mx + s * s * b[0], y = (1 - s) ** 2 * a[1] + 2 * (1 - s) * s * my + s * s * b[1];
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.setLineDash(dash || []); ctx.lineWidth = w; ctx.strokeStyle = C.red; ctx.lineCap = 'round'; ctx.stroke(); ctx.setLineDash([]);
  circle(ctx, a[0], a[1], w * 1.4, C.red, 0);
}
const arcPt = (a, b, s, lift = 120) => {
  const mx = (a[0] + b[0]) / 2, my = Math.min(a[1], b[1]) - lift;
  return [(1 - s) ** 2 * a[0] + 2 * (1 - s) * s * mx + s * s * b[0], (1 - s) ** 2 * a[1] + 2 * (1 - s) * s * my + s * s * b[1]];
};
function coin(ctx, x, y, r, label = '₹') {
  circle(ctx, x, y, r, GOLD, Math.max(3, r * 0.12));
  if (r > 14) { ctx.fillStyle = C.ink; ctx.font = font(r * 1.1, 400, DISPLAY); ctx.textAlign = 'center'; ctx.fillText(label, x, y + r * 0.38); }
}
// the Guide, talking whenever the narrator speaks
function guide(ctx, t, x, y, s, extra = {}) {
  return person(ctx, 'guide', x, y, s, { expr: 'smile', mouth: mouthOf(t, NARR), blink: blinkAt(t, BLINKS), ...extra });
}
function officeBg(ctx) {
  ctx.fillStyle = '#d9d2c3'; ctx.fillRect(-W, -H, 3 * W, 3 * H);
  ctx.fillStyle = '#cfc6b4'; for (let x = -W; x < 2 * W; x += 140) ctx.fillRect(x, -H, 6, 3 * H);
  ctx.fillStyle = '#8c6b4c'; ctx.fillRect(-W, 900, 3 * W, H);
  // framed "market" picture on the wall
  rrect(ctx, 1500, 150, 280, 190, 8); ctx.fillStyle = C.white; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = '#6e5238'; ctx.stroke();
  line(ctx, [[1525, 300], [1580, 260], [1630, 285], [1690, 200], [1750, 220]], 7, C.red);
}
function desk(ctx, x, y, w) {
  rrect(ctx, x - w / 2, y, w, 40, 8); ctx.fillStyle = '#9b7552'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = C.ink; ctx.stroke();
  rrect(ctx, x - w / 2 + 20, y + 40, w - 40, 260, 4); ctx.fillStyle = '#7f5e40'; ctx.fill(); ctx.stroke();
}

// ------------------------------------------------------------------ S1 hook (0 - 11.5)
function s1(ctx, t) {
  darkBg(ctx, 3);
  // phone with a zero-brokerage buy screen
  const out = ez(t, 7.2, 7.8, E.inOutCubic);
  const kp = sp(t, 0.45, SPRING.bouncy);
  const px = lerp(1240, 1640, out), py = lerp(640, 690, out), ps = lerp(2.4, 1.5, out);
  if (kp > 0) phone(ctx, px, py + (1 - clamp(kp)) * 500, ps * Math.max(0.01, kp), lerp(0, 0.08, out), (c) => {
    c.fillStyle = C.ink; c.font = font(13, 700, UI); c.textAlign = 'center'; c.fillText('INFY · 1 share', 0, -66);
    line(c, [[-40, -20], [-24, -30], [-8, -24], [8, -44], [24, -38], [40, -54]], 4, C.red);
    rrect(c, -40, 2, 80, 30, 8); c.fillStyle = '#2f9e6e'; c.fill(); c.fillStyle = C.white; c.font = font(15, 800, UI); c.fillText('BUY', 0, 23);
    c.fillStyle = C.red; c.font = font(12, 800, UI); c.fillText('BROKERAGE ₹0', 0, 58);
  });
  stamp(ctx, 'NO INVESTORS', 1660, 360, 64, 0.08, sp(t, 3.8, SPRING.bouncy) * (1 - ez(t, 7.1, 7.4)));
  stamp(ctx, 'NO ADS', 1680, 560, 64, -0.06, sp(t, 5.5, SPRING.bouncy) * (1 - ez(t, 7.1, 7.4)));
  // the profit number
  if (t > 7.5) {
    const k = sp(t, 7.5, SPRING.snappy), n = Math.round(4700 * ez(t, 8.1, 9.9, E.outCubic));
    ctx.save(); ctx.translate(1060, 520); ctx.scale(lerp(0.6, 1, clamp(k)), lerp(0.6, 1, clamp(k))); ctx.globalAlpha = clamp(k * 2);
    outlined(ctx, `₹${n.toLocaleString('en-IN')} CR`, 0, 0, 190, C.white, '#11141a', 'center', 0.05);
    ctx.restore();
    popPill(ctx, t, 9.9, 'PROFIT IN ONE YEAR', 1060, 640, 44, C.red, C.white);
  }
  // the Guide, left, big
  const pt = sp(t, 0.9, SPRING.snappy) * (1 - ez(t, 6.8, 7.3));
  guide(ctx, t, 330, 1420, 1.6, { arms: [[0.15, 0.2], [lerp(0.15, 1.55, pt), lerp(0.2, 0.3, pt)]], look: pt > 0.5 ? 1 : 0, face: 0.4, expr: t > 9.5 ? 'smug' : 'smile' });
  // title, already landing on frame 0
  const ex = ez(t, 2.8, 3.3, E.inBack);
  if (ex < 1) {
    const k = sp(t, -0.12, SPRING.bouncy), dy = -ex * 600;
    ctx.save(); ctx.translate(1120, 260 + dy); const s = lerp(1.25, 1, clamp(k)); ctx.scale(s, s);
    outlined(ctx, 'ZERODHA', 0, 0, 230, C.white, C.ink, 'center'); ctx.restore();
    const k2 = sp(t, 0.35, SPRING.snappy);
    if (k2 > 0) { ctx.save(); ctx.translate(lerp(1400, 0, clamp(k2)), dy); pill(ctx, "EXPLAINED LIKE YOU'RE 5", 1120, 350, 44, C.red, C.white); ctx.restore(); }
  }
}

// ------------------------------------------------------------------ S2 the question (11.5 - 15.1)
function s2(ctx, t) {
  paperBg(ctx);
  const a = [480, 420], b = [1200, 420];
  const ka = sp(t, 11.6, SPRING.bouncy), kb = sp(t, 11.95, SPRING.bouncy);
  if (ka > 0) { ctx.save(); ctx.translate(a[0], a[1]); ctx.scale(ka, ka); outlined(ctx, '₹0', 0, 70, 260, C.white, C.ink, 'center'); ctx.restore(); popPill(ctx, t, 12.2, 'CHARGED', a[0], 600, 40, C.white, C.ink); }
  if (kb > 0) { ctx.save(); ctx.translate(b[0], b[1]); ctx.scale(kb, kb); outlined(ctx, '₹4,700 CR', 0, 50, 150, C.red, C.ink, 'center', 0.06); ctx.restore(); popPill(ctx, t, 12.5, 'PROFIT', b[0], 600, 40, C.white, C.ink); }
  const k = ez(t, 12.4, 13.2, E.outCubic);
  stringArc(ctx, [a[0] + 140, a[1] - 100], [b[0] - 260, b[1] - 120], k, 140, 7, [18, 14]);
  if (k > 0.5) { const m = arcPt([a[0] + 140, a[1] - 100], [b[0] - 260, b[1] - 120], 0.5, 140); const kk = sp(t, 13.0, SPRING.bouncy); circle(ctx, m[0], m[1], 54 * kk, C.red, 5); if (kk > 0.2) outlined(ctx, '?', m[0], m[1] + 32, 92 * Math.min(1, kk), C.white, C.ink, 'center', 0); }
  // the Guide pops up below, shrugging
  const kg = sp(t, 12.8, SPRING.bouncy), sh = sp(t, 13.6, SPRING.wobbly);
  guide(ctx, t, 1760, 1560 - clamp(kg) * 330, 1.05, { expr: 'worried', arms: [[lerp(0.15, 1.1, sh), lerp(0.2, 1.9, sh)], [lerp(0.15, 1.1, sh), lerp(0.2, 1.9, sh)]] });
}

// ------------------------------------------------------------------ S3 Bengaluru, late 90s (15.1 - 22.7)
function s3(ctx, t) {
  if (t < 17.75) {
    ctx.save(); zoomAt(ctx, logZ(1.0, 1.12, ez(t, 15.1, 17.75, E.inOutSine)), 960, 520);
    city(ctx, W, H, 860, { pan: 200 + t * 8, seed: 7 });
    ctx.fillStyle = 'rgba(14,20,38,.72)'; ctx.fillRect(-W, -H, 3 * W, 3 * H);
    const rnd = mulberry32(9); ctx.fillStyle = '#f2d98a';
    for (let i = 0; i < 70; i++) { const x = rnd() * W, y = 380 + rnd() * 440; if (rnd() > 0.4) ctx.fillRect(x, y, 16, 20); }
    circle(ctx, 1640, 170, 70, '#efe9d6', 0); circle(ctx, 1612, 150, 66, 'rgba(14,20,38,.72)', 0);
    ctx.restore();
    stamp(ctx, 'BENGALURU', 960, 420, 170, -0.04, sp(t, 15.35, SPRING.bouncy), '#f2d98a');
    popPill(ctx, t, 16.35, 'LATE 1990s', 960, 560, 48, C.red, C.white);
    return;
  }
  // inside: a teenager trading stocks by day, taking calls by night
  ctx.fillStyle = '#1e2433'; ctx.fillRect(-W, -H, 3 * W, 3 * H);
  ctx.fillStyle = '#263048'; ctx.fillRect(-W, 900, 3 * W, H);
  ctx.save(); zoomAt(ctx, logZ(1.3, 1.4, ez(t, 17.75, 22.7, E.inOutSine)), 1080, 600, 960, 520);
  // window with night skyline
  rrect(ctx, 420, 250, 380, 260, 10); ctx.fillStyle = '#0f1526'; ctx.fill(); ctx.lineWidth = 10; ctx.strokeStyle = C.ink; ctx.stroke();
  for (let i = 0; i < 5; i++) { ctx.fillStyle = '#2c3550'; const h = 60 + hash01(i, 3) * 120; ctx.fillRect(440 + i * 70, 505 - h, 58, h); }
  circle(ctx, 740, 300, 24, '#efe9d6', 0);
  // clock
  const night = ez(t, 20.6, 21.0);
  circle(ctx, 1500, 300, 70, C.white, 7);
  const hr = lerp(-Math.PI / 2 + 0.6, -Math.PI / 2 + Math.PI * 2 / 12 * 2 + Math.PI * 2, night) ; // spins to 2 o'clock at night
  line(ctx, [[1500, 300], [1500 + Math.cos(hr) * 36, 300 + Math.sin(hr) * 36]], 9, C.ink);
  line(ctx, [[1500, 300], [1500 + Math.cos(hr * 12) * 54, 300 + Math.sin(hr * 12) * 54]], 6, C.ink);
  if (night > 0.5) popPill(ctx, t, 20.9, '2 AM · NIGHT SHIFT', 1480, 430, 30, C.red, C.white);
  // teen behind the desk
  const T = person(ctx, 'teen', 900, 1010, 1.05, { expr: night > 0.5 ? 'worried' : 'smile', headset: t > 20.65, blink: blinkAt(t, BLINKS), look: t < 20.6 ? 1 : -1, arms: [[0.15, 0.2], [0.5, 1.6]] });
  desk(ctx, 960, 760, 1100);
  // trading monitor
  const km = sp(t, 17.9, SPRING.bouncy);
  if (km > 0) {
    ctx.save(); ctx.translate(1300, 760); ctx.scale(km, km);
    rrect(ctx, -170, -250, 340, 220, 14); ctx.fillStyle = '#11151f'; ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = C.ink; ctx.stroke();
    rrect(ctx, -20, -30, 40, 30, 4); ctx.fillStyle = '#3a4150'; ctx.fill();
    const n = Math.floor(ez(t, 18.0, 20.3, E.linear) * 12);
    for (let i = 0; i < n; i++) { const up = hash01(i, 11) > 0.4, h = 20 + hash01(i, 12) * 60, y = -140 - noise1(i * 0.4, 5) * 50; ctx.fillStyle = up ? '#2f9e6e' : C.red; ctx.fillRect(-150 + i * 25, y - h / 2, 16, h); }
    ctx.fillStyle = '#9fb3c8'; ctx.font = font(16, 700, UI); ctx.textAlign = 'left'; ctx.fillText('SENSEX', -150, -222);
    ctx.restore();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ S4 skit: half a percent (22.7 - 26.58)
function s4(ctx, t) {
  officeBg(ctx);
  ctx.save(); zoomAt(ctx, logZ(1.4, 1.48, ez(t, 22.7, 26.6, E.inOutSine)), 940, 640, 960, 560);
  const cut = ez(t, 23.6, 24.1, E.outCubic);
  const Bk = person(ctx, 'broker', 1260, 1040, 1.05, { expr: 'smug', mouth: mouthOf(t, ['b1']), blink: blinkAt(t, [25.4]), look: -1, face: -0.5, arms: [[0.15, 0.2], [lerp(0.4, 1.1, cut), 1.4]] });
  const Tn = person(ctx, 'teen', 620, 1040, 1.0, { expr: t > 24.8 ? 'annoyed' : 'neutral', mouth: mouthOf(t, ['k1']), blink: blinkAt(t, [23.3]), look: 1, face: 0.6, arms: [[0.15, 0.2], [t > 24.9 ? 1.3 : 0.15, t > 24.9 ? 1.6 : 0.2]] });
  desk(ctx, 960, 800, 1300);
  // a big coin of the trade; a slice goes to the broker
  const cx = 900, cy = 730, r = 80;
  coin(ctx, cx, cy, r);
  if (cut > 0) {
    const sx = lerp(cx, 1160, cut), sy = lerp(cy, 700, cut);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r + 5, -0.3, 0.3); ctx.closePath(); ctx.fillStyle = '#9b7552'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, r, -0.3, 0.3); ctx.closePath(); ctx.fillStyle = GOLD; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = C.ink; ctx.stroke();
  }
  ctx.restore();
  popPill(ctx, t, 23.4, '0.5% OF YOUR TRADE', 1260, 200, 46, C.red, C.white, 0.05);
}

// ------------------------------------------------------------------ S5 big brokers take a slice (26.58 - 31.44)
function s5(ctx, t) {
  darkBg(ctx, 8);
  const fast = ez(t, 29.4, 30.0);
  // stream of trades along the bottom
  const speed = lerp(260, 820, fast), gap = lerp(170, 95, fast);
  const off = (t - 26.58) * 260 + Math.max(0, t - 29.4) * (820 - 260) * 0.5;
  line(ctx, [[-50, 900], [W + 50, 900]], 8, '#59627a');
  for (let i = -2; i < 24; i++) { const x = ((i * gap + off) % (W + 300)) - 150; coin(ctx, x, 860, 30); }
  ctx.fillStyle = '#c9ced6'; ctx.font = font(30, 700, UI); ctx.textAlign = 'left'; ctx.fillText('EVERY TRADE  →', 40, 970);
  // three big brokers with strings pulling coins up
  const xs = [480, 960, 1440];
  xs.forEach((x, i) => {
    const kb = sp(t, 26.75 + i * 0.18, SPRING.bouncy);
    const ks = ez(t, 27.3 + i * 0.25, 27.9 + i * 0.25, E.outCubic);
    stringArc(ctx, [x, 840], [x, 420], ks, -60, 6);
    if (ks >= 1) for (let q = 0; q < 3; q++) { const s = ((t - 27.9 - i * 0.25) * lerp(0.7, 1.8, fast) + q / 3) % 1; const p = arcPt([x, 840], [x, 420], s, -60); coin(ctx, p[0], p[1], 18); }
    if (kb > 0) bank(ctx, x, 420, 1.0 * Math.max(0.01, kb), 'BIG BROKER');
  });
  // fee meter
  const fee = Math.round(120 * ez(t, 27.4, 29.4, E.linear) + 600 * ez(t, 29.4, 31.3, E.inQuad));
  const km = sp(t, 27.2, SPRING.snappy);
  if (km > 0) {
    ctx.save(); ctx.translate(1600, 130); ctx.scale(km, km);
    rrect(ctx, -170, -60, 340, 120, 16); ctx.fillStyle = C.white; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = C.ink; ctx.stroke();
    ctx.fillStyle = C.grey; ctx.font = font(24, 700, UI); ctx.textAlign = 'center'; ctx.fillText('YOU PAID IN FEES', 0, -22);
    ctx.fillStyle = C.red; ctx.font = font(56, 400, DISPLAY); ctx.fillText('₹' + fee.toLocaleString('en-IN'), 0, 42);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ S6 2010, zero + rodha (31.44 - 38.04)
function s6(ctx, t) {
  paperBg(ctx);
  ctx.fillStyle = 'rgba(38,42,51,.08)'; ctx.fillRect(-W, 900, 3 * W, H); line(ctx, [[-W, 900], [2 * W, 900]], 5, C.ink);
  stamp(ctx, '2010', 960, 190, 150, -0.07, sp(t, 31.55, SPRING.bouncy) * (1 - ez(t, 34.3, 34.6)));
  const kn = sp(t, 33.0, SPRING.bouncy), kk = sp(t, 33.9, SPRING.bouncy);
  if (kn > 0) person(ctx, 'nithin', 430, 900 + (1 - clamp(kn)) * 700, 1.15, { expr: 'smile', blink: blinkAt(t, BLINKS), look: 1, arms: [[0.15, 0.2], [lerp(0.15, 1.2, ez(t, 35.6, 36.0)), 1.6]] });
  if (kk > 0) person(ctx, 'nikhil', 780, 900 + (1 - clamp(kk)) * 700, 1.15, { expr: 'smile', blink: blinkAt(t, [36.2]), look: -0.5 });
  popPill(ctx, t, 34.6, 'NITHIN', 430, 210, 32, C.white, C.ink);
  popPill(ctx, t, 34.8, 'NIKHIL', 780, 210, 32, C.white, C.ink);
  // the name builds
  const kz = sp(t, 35.75, SPRING.bouncy), kr = sp(t, 36.4, SPRING.bouncy);
  if (kz > 0) { ctx.save(); ctx.translate(1200, 330); ctx.scale(kz, kz); outlined(ctx, 'ZERO', 0, 0, 170, C.white, C.ink, 'left'); ctx.restore(); }
  if (kr > 0) { ctx.save(); ctx.translate(1200, 520); ctx.scale(kr, kr); outlined(ctx, '+RODHA', 0, 0, 170, C.red, C.ink, 'left', 0.06); ctx.restore(); }
  popPill(ctx, t, 37.0, 'rodha = barrier', 1430, 620, 36, C.white, C.ink);
  // boom barrier lifts
  const lift = ez(t, 37.2, 37.8, E.outBack);
  const bx = 1230, by = 860;
  ctx.beginPath(); rrect(ctx, bx - 24, by - 140, 48, 180, 6); ctx.fillStyle = '#5c6470'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = C.ink; ctx.stroke();
  ctx.save(); ctx.translate(bx, by - 110); ctx.rotate(-1.35 * lift);
  rrect(ctx, 0, -18, 560, 36, 10); ctx.fillStyle = C.white; ctx.fill(); ctx.lineWidth = 6; ctx.stroke();
  ctx.save(); rrect(ctx, 0, -18, 560, 36, 10); ctx.clip(); ctx.fillStyle = C.red; for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(40 + i * 80, -18); ctx.lineTo(80 + i * 80, -18); ctx.lineTo(60 + i * 80, 18); ctx.lineTo(20 + i * 80, 18); ctx.closePath(); ctx.fill(); } ctx.restore();
  ctx.restore();
  circle(ctx, bx, by - 110, 20, C.ink, 0);
  if (lift > 0.6) popPill(ctx, t, 37.55, 'ZERO BARRIERS', 1540, 800, 38, C.red, C.white);
}

// ------------------------------------------------------------------ S7 ₹20 flat, then ₹0 (38.04 - 44.25)
function s7(ctx, t) {
  paperBg(ctx);
  // left: the old way crossed out, the new flat fee
  const k1 = sp(t, 38.2, SPRING.bouncy);
  if (k1 > 0) {
    ctx.save(); ctx.translate(480, 300); ctx.scale(k1, k1); ctx.rotate(-0.05);
    pill(ctx, '0.5% OF EVERY TRADE', 0, 0, 46, C.white, C.ink);
    const x = ez(t, 38.75, 39.05, E.outCubic); if (x > 0) line(ctx, [[-290, 10], [lerp(-290, 290, x), lerp(10, -30, x)]], 12, C.red);
    ctx.restore();
  }
  const k2 = sp(t, 39.1, SPRING.bouncy);
  if (k2 > 0) {
    ctx.save(); ctx.translate(480, 590); ctx.scale(lerp(1.6, 1, clamp(k2)), lerp(1.6, 1, clamp(k2))); ctx.globalAlpha = clamp(k2 * 3);
    outlined(ctx, '₹20', 0, 40, 260, C.white, C.ink, 'center'); ctx.restore();
    popPill(ctx, t, 39.5, 'FLAT, PER TRADE', 480, 720, 40, C.red, C.white);
  }
  line(ctx, [[960, 160], [960, 860]], 4, 'rgba(38,42,51,.25)');
  // right: 2015, buy-and-hold is free
  stamp(ctx, '2015', 1440, 230, 130, 0.06, sp(t, 40.5, SPRING.bouncy));
  popPill(ctx, t, 41.3, 'BUY SHARES & KEEP THEM', 1440, 380, 40, C.white, C.ink);
  const k3 = sp(t, 43.2, { stiffness: 420, damping: 20 });
  if (k3 > 0) {
    ctx.save(); ctx.translate(1440, 700); const s = lerp(2.2, 1, clamp(k3)); ctx.scale(s, s); ctx.globalAlpha = clamp(k3 * 3);
    outlined(ctx, '₹0', 0, 0, 300, C.red, C.ink, 'center', 0.06); ctx.restore();
  }
}

// ------------------------------------------------------------------ S8 skit: "Zero?" (44.25 - 46.36)
function s8(ctx, t) {
  officeBg(ctx);
  ctx.save();
  const sh = t > 44.45 ? Math.max(0, 1 - (t - 44.45) / 0.4) : 0;
  ctx.translate(noise1(t * 60, 3) * 18 * sh, noise1(t * 60, 8) * 18 * sh);
  zoomAt(ctx, logZ(1.45, 1.6, ez(t, 44.25, 46.4, E.outCubic)), 960, 600, 960, 520);
  const up = sp(t, 44.4, SPRING.wobbly);
  person(ctx, 'broker', 960, 1040, 1.05, { expr: t > 45.3 ? 'worried' : 'shock', mouth: mouthOf(t, ['b2']), blink: 0, arms: [[lerp(0.15, 1.1, up), lerp(0.2, 1.9, up)], [lerp(0.15, 1.1, up), lerp(0.2, 1.9, up)]], bob: up * 10 });
  desk(ctx, 960, 830, 1200);
  ctx.restore();
  // sweat drops
  for (let i = 0; i < 2; i++) { const p = ((t - 44.6) * 1.4 + i * 0.5) % 1; if (t > 44.6) { ctx.globalAlpha = 1 - p; ell(ctx, 1150 + i * 50, 200 + p * 120, 14, 22, '#9fd0ef', 4); ctx.globalAlpha = 1; } }
}

// ------------------------------------------------------------------ S9 the Guide explains (46.36 - 53.9)
function s9(ctx, t) {
  paperBg(ctx);
  const point = ez(t, 46.55, 46.85, E.outCubic) * (1 - ez(t, 53.3, 53.6));
  guide(ctx, t, 320, 1180, 1.2, { arms: [[0.15, 0.2], [lerp(0.15, 1.6, point), 0.3]], look: 1, face: 0.5, expr: t > 51 ? 'smug' : 'smile' });
  const away = ez(t, 50.3, 50.8, E.inBack);
  const cards = [
    [46.6, 'MILLIONS OF', 'CUSTOMERS', (c, x, y) => { for (let i = 0; i < 9; i++) circle(c, x - 80 + (i % 5) * 40 + (i > 4 ? 20 : 0), y + (i > 4 ? 36 : 0), 16, ['#c48a5c', '#dca57a', '#b47a50'][i % 3], 4); }],
    [48.0, 'A SMALL', 'TEAM', (c, x, y) => { for (let i = 0; i < 3; i++) circle(c, x - 40 + i * 40, y + 16, 18, ['#c48a5c', '#dca57a', '#b47a50'][i % 3], 4); }],
    [49.0, 'ALMOST', 'NO ADS', (c, x, y) => { c.beginPath(); c.moveTo(x - 40, y); c.lineTo(x + 20, y - 26); c.lineTo(x + 20, y + 46); c.lineTo(x - 40, y + 20); c.closePath(); c.fillStyle = C.paper; c.fill(); c.lineWidth = 5; c.strokeStyle = C.ink; c.stroke(); line(c, [[x - 60, y - 34], [x + 50, y + 56]], 9, C.red); }],
  ];
  cards.forEach(([t0, a, b, icon], i) => {
    const k = sp(t, t0, SPRING.bouncy); if (k <= 0 || away >= 1) return;
    const x = 860 + i * 340, y = 420 - away * 900;
    ctx.save(); ctx.translate(x, y + (1 - clamp(k)) * 300); ctx.rotate((i - 1) * 0.04);
    rrect(ctx, -150, -170, 300, 340, 22); ctx.fillStyle = C.white; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = C.ink; ctx.stroke();
    icon(ctx, 0, -70);
    ctx.fillStyle = C.ink; ctx.font = font(30, 800, UI); ctx.textAlign = 'center'; ctx.fillText(a, 0, 60); ctx.fillStyle = C.red; ctx.font = font(44, 400, DISPLAY); ctx.fillText(b, 0, 118);
    ctx.restore();
  });
  // 2019: the climb to number one
  if (t > 50.4) {
    const x0 = 760, x1 = 1780, y0 = 860, y1 = 300;
    const ka = ez(t, 50.4, 50.8);
    ctx.globalAlpha = ka; line(ctx, [[x0, y1 - 40], [x0, y0], [x1, y0]], 6, C.ink); ctx.globalAlpha = 1;
    ctx.fillStyle = C.ink; ctx.font = font(30, 700, UI); ctx.textAlign = 'left'; ctx.fillText('2010', x0, y0 + 44); ctx.textAlign = 'right'; ctx.fillText('2019', x1, y0 + 44);
    const k = ez(t, 50.7, 52.4, E.inOutSine); const pts = [];
    for (let i = 0; i <= 60 * k; i++) { const s = i / 60; pts.push([lerp(x0, x1, s), y0 - (s ** 2.2) * (y0 - y1) - noise1(s * 10, 6) * 12 * s]); }
    if (pts.length > 1) { line(ctx, pts, 12, C.red); const e = pts[pts.length - 1]; circle(ctx, e[0], e[1], 14, C.red, 5); }
    popPill(ctx, t, 52.2, "INDIA'S #1 BROKER", 1420, 260, 50, C.red, C.white);
    const kn = sp(t, 52.6, SPRING.snappy); if (kn > 0) { ctx.globalAlpha = clamp(kn); ctx.fillStyle = C.grey; ctx.font = font(26, 600, UI); ctx.textAlign = 'center'; ctx.fillText('by active clients, 2019', 1420, 330); ctx.globalAlpha = 1; }
  }
}

// ------------------------------------------------------------------ S10 a little from millions (53.9 - 57.75)
function s10(ctx, t) {
  paperBg(ctx);
  line(ctx, [[-W, 940], [2 * W, 940]], 5, C.ink);
  // the jar
  const jx = 620, jy = 900, fillK = ez(t, 54.4, 56.2, E.linear);
  ctx.beginPath(); rrect(ctx, jx - 150, jy - 300, 300, 300, 40); ctx.fillStyle = 'rgba(190,220,235,.55)'; ctx.fill();
  ctx.save(); ctx.clip(); ctx.fillStyle = GOLD; ctx.fillRect(jx - 150, jy - 300 * fillK, 300, 300 * fillK);
  for (let i = 0; i < 40 * fillK; i++) circle(ctx, jx - 130 + hash01(i, 2) * 260, jy - 20 - hash01(i, 3) * 280 * fillK, 16, '#ecd27a', 3);
  ctx.restore();
  ctx.beginPath(); rrect(ctx, jx - 150, jy - 300, 300, 300, 40); ctx.lineWidth = 7; ctx.strokeStyle = C.ink; ctx.stroke();
  // a crowd, each dropping one small coin
  const who = ['arjun', 'meena', 'raju', 'nithin', 'teen'];
  for (let i = 0; i < 8; i++) {
    const x = [130, 290, 950, 1110][i], s = 0.62, y = 940; if (x === undefined) continue;
    if (Math.abs(x - jx) < 170) continue;
    const t0 = 54.2 + hash01(i, 4) * 1.6;
    const P = person(ctx, who[i % who.length] in { arjun: 1, meena: 1, raju: 1, nithin: 1, teen: 1 } ? who[i % who.length] : 'teen', x, y, s, { expr: 'smile', blink: blinkAt(t, [55 + i * 0.2]), arms: [[0.15, 0.2], [lerp(0.15, 1.4, ez(t, t0 - 0.3, t0)), 0.6]] });
    const p = ez(t, t0, t0 + 0.6, E.inOutCubic);
    if (p > 0 && p < 1) { const pt = arcPt(P.rhand, [jx, jy - 310], p, 140); coin(ctx, pt[0], pt[1], 14); }
  }
  popPill(ctx, t, 54.3, 'A LITTLE FROM MILLIONS', jx, 470, 44, C.red, C.white);
  // the old way: one rich client, one big bag
  const ko = sp(t, 56.3, SPRING.bouncy);
  if (ko > 0) {
    ctx.save(); ctx.translate(0, (1 - clamp(ko)) * 400);
    const Bk = person(ctx, 'broker', 1450, 940, 0.75, { expr: 'smug', arms: [[0.15, 0.2], [0.9, 1.4]] });
    ell(ctx, Bk.rhand[0] + 70, Bk.rhand[1] + 30, 90, 80, '#c9a46a', 6);
    ctx.fillStyle = C.ink; ctx.font = font(70, 400, DISPLAY); ctx.textAlign = 'center'; ctx.fillText('₹', Bk.rhand[0] + 70, Bk.rhand[1] + 56);
    ctx.restore();
    popPill(ctx, t, 56.6, 'NOT A LOT FROM A FEW', 1450, 300, 40, C.white, C.ink);
  }
}

// ------------------------------------------------------------------ S11 end card (57.75 - 60)
function s11(ctx, t) {
  paperBg(ctx, C.white);
  const k = sp(t, 57.75, SPRING.bouncy);
  guide(ctx, t, 1480, 1130 + (1 - clamp(k)) * 400, 1.1, { arms: [[0.15, 0.2], [2.5 + 0.22 * Math.sin((t - 57.75) * 11), 0.5]], expr: 'smile' });
  ctx.save(); ctx.translate(140, 500); const s = lerp(1.3, 1, clamp(k)); ctx.scale(s, s); outlined(ctx, 'ZERODHA', 0, 0, 230); ctx.restore();
  const k2 = sp(t, 58.0, SPRING.snappy);
  if (k2 > 0) { ctx.save(); ctx.translate(lerp(-900, 0, clamp(k2)), 0); pill(ctx, "EXPLAINED LIKE YOU'RE 5", 148, 600, 46, C.red, C.white, 'left'); ctx.restore(); }
  const k3 = sp(t, 58.4, SPRING.snappy);
  if (k3 > 0) { ctx.globalAlpha = clamp(k3); ctx.fillStyle = C.grey; ctx.font = font(30, 600, UI); ctx.textAlign = 'left'; ctx.fillText('The whole story in 60 seconds.', 150, 700); ctx.globalAlpha = 1; }
}

// ------------------------------------------------------------------ edit
const SHOTS = [[0, s1], [11.5, s2], [15.1, s3], [22.7, s4], [26.58, s5], [31.44, s6], [38.04, s7], [44.25, s8], [46.36, s9], [53.9, s10], [57.75, s11]];
const WHIPS = { 15.1: 0.38, 26.58: 0.4, 38.04: 0.38, 46.36: 0.38 };
function shotAt(t) { let i = 0; while (i + 1 < SHOTS.length && t >= SHOTS[i + 1][0]) i++; return i; }
function drawShot(ctx, i, t) { ctx.save(); SHOTS[i][1](ctx, t); ctx.restore(); }

function captions(ctx, t) {
  for (const r of VO) {
    if (t < r.start - 0.05 || t > r.end + 0.25) continue;
    const parts = CAPTEXT[r.key]; if (!parts) return;
    const tot = parts.reduce((a, p) => a + p.length, 0);
    let acc = 0, cur = parts[parts.length - 1];
    for (const p of parts) { const a = r.start + (acc / tot) * (r.end - r.start); acc += p.length; const b = r.start + (acc / tot) * (r.end - r.start); if (t >= a - 0.05 && t < b) { cur = p; break; } }
    const quote = r.key[0] !== 'n';
    ctx.font = font(quote ? 46 : 44, quote ? 700 : 600, UI);
    const w = ctx.measureText(cur).width;
    rrect(ctx, W / 2 - w / 2 - 28, H - 128, w + 56, 74, 16); ctx.fillStyle = 'rgba(20,22,28,.78)'; ctx.fill();
    ctx.fillStyle = quote ? '#ffd9d9' : C.white; ctx.textAlign = 'center'; ctx.fillText(cur, W / 2, H - 77);
    return;
  }
}

const HITS_S = [
  [0, 'title slam', 'impact'], [0.35, 'subtitle', 'whoosh', { len: 0.3 }], [0.45, 'phone', 'pop', { pitch: 'D6' }], [2.8, 'title out', 'whoosh', { len: 0.35, from: 2400, to: 600 }],
  [3.8, 'no investors', 'thud'], [5.5, 'no ads', 'thud'], [7.2, 'phone aside', 'whoosh', { len: 0.4 }], [8.1, 'counter', 'riser', { len: 1.8 }], [9.9, 'profit', 'bell', { pitch: 'A5' }],
  [11.5, 'cut', 'click'], [11.6, 'zero', 'pop', { pitch: 'C5' }], [11.95, 'profit', 'pop', { pitch: 'G5' }], [13.0, 'question', 'pop', { pitch: 'E5' }], [13.6, 'shrug', 'boing', { pitch: 'G4', to: 'C4' }],
  [15.1, 'whip', 'whoosh', { len: 0.38 }], [15.35, 'bengaluru', 'thud'], [16.35, 'late 90s', 'pop', { pitch: 'A5' }],
  [17.75, 'inside', 'click'], [17.9, 'monitor', 'pop', { pitch: 'C6' }], [20.65, 'headset', 'tok', { pitch: 'D5' }], [20.9, 'night shift', 'pop', { pitch: 'F5' }],
  [22.7, 'cut office', 'click'], [23.4, '0.5%', 'pop', { pitch: 'E5' }], [23.6, 'slice', 'coins'],
  [26.58, 'whip', 'whoosh', { len: 0.4 }], [27.3, 'string 1', 'tok', { pitch: 'D5' }], [27.55, 'string 2', 'tok', { pitch: 'F5' }], [27.8, 'string 3', 'tok', { pitch: 'A5' }], [29.4, 'faster', 'riser', { len: 0.6 }], [29.4, 'coins', 'coins'],
  [31.44, 'cut', 'click'], [31.55, '2010', 'thud'], [33.0, 'nithin', 'pop', { pitch: 'C5' }], [33.9, 'nikhil', 'pop', { pitch: 'E5' }], [35.75, 'zero', 'thud'], [36.4, 'rodha', 'thud'], [37.2, 'barrier lifts', 'boing', { pitch: 'C4', to: 'G5' }], [37.55, 'zero barriers', 'bell', { pitch: 'D6' }],
  [38.04, 'whip', 'whoosh', { len: 0.38 }], [38.2, 'old fee', 'pop', { pitch: 'C5' }], [38.75, 'cross', 'click'], [39.1, '₹20', 'thud'], [40.5, '2015', 'thud'], [41.3, 'buy & keep', 'pop', { pitch: 'A5' }], [43.2, '₹0', 'impact'],
  [44.25, 'cut', 'click'], [44.45, 'shock', 'boing', { pitch: 'A5', to: 'C4' }],
  [46.36, 'whip', 'whoosh', { len: 0.38 }], [46.6, 'card 1', 'pop', { pitch: 'C5' }], [48.0, 'card 2', 'pop', { pitch: 'E5' }], [49.0, 'card 3', 'pop', { pitch: 'G5' }], [50.3, 'cards away', 'whoosh', { len: 0.4 }], [50.7, 'climb', 'riser', { len: 1.5 }], [52.2, 'number one', 'bell', { pitch: 'A5' }],
  [53.9, 'cut', 'click'], [54.3, 'millions', 'pop', { pitch: 'C6' }], [55.0, 'coins', 'coins'], [56.3, 'old way', 'thud'],
  [57.75, 'end card', 'impact'], [58.0, 'subtitle', 'bell', { pitch: 'D6' }],
];
const HITS = HITS_S.map(([s, l, sfx, o]) => [Math.round(B(s) * 1000) / 1000, l, sfx, o].filter((x) => x !== undefined));

M.film({
  fonts: [font(100, 400, DISPLAY), font(40, 800, UI), font(40, 600, UI)],
  hits: HITS,
  samples: 6,
  async init() {
    VO = await fetch('vo_timeline.json').then((r) => r.json());
    LIP = await fetch('lipsync.json').then((r) => r.json());
  },
  draw(ctx, u, t) {
    fill(ctx, C.paper);
    for (const [tc, d] of Object.entries(WHIPS)) {
      const c = Number(tc);
      if (t >= c - d / 2 && t < c + d / 2) {
        const p = E.inOutCubic((t - (c - d / 2)) / d), a = shotAt(c - 0.001), b = shotAt(c + 0.001);
        const edge = (1 - p) * W;
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, edge, H); ctx.clip(); ctx.translate(-p * W, 0); drawShot(ctx, a, Math.min(t, c - 0.001)); ctx.restore();
        ctx.save(); ctx.beginPath(); ctx.rect(edge, 0, W - edge, H); ctx.clip(); ctx.translate(edge, 0); drawShot(ctx, b, Math.max(t, c)); ctx.restore();
        line(ctx, [[edge, 0], [edge, H]], 10, C.ink);
        captions(ctx, t);
        return;
      }
    }
    drawShot(ctx, shotAt(t), t);
    captions(ctx, t);
  },
});
