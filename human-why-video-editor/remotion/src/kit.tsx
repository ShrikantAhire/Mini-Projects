/* eslint-disable ts-patterns/no-magic-numbers -- drawing code: the numbers are pixel coordinates, sizes and seconds on the 1080x1920 frame */
// Shared pieces for Human Why videos: palette, springs, stick figures, text, captions, overlays.
import React from 'react';
import { continueRender, delayRender, spring, staticFile } from 'remotion';

export const FPS = 30;
export const W = 1080;
export const H = 1920;
export const C = {
  orange: '#FF6B1A',
  blue: '#2563EB',
  green: '#16A34A',
  paper: '#FFF8EF',
  ink: '#14161F',
};

// ---- fonts ----
const fontHandle = delayRender('fonts');
Promise.all([
  new FontFace('Anton', `url(${staticFile('fonts/Anton.ttf')})`).load(),
  new FontFace('Inter', `url(${staticFile('fonts/Inter.ttf')})`, { weight: '100 900' }).load(),
]).then((fs) => {
  fs.forEach((f) => document.fonts.add(f));
  continueRender(fontHandle);
});

// ---- motion ----
type Cfg = { damping?: number; stiffness?: number; mass?: number };
/** Spring that starts at `at` seconds (global time). 0 before it. */
export const sp = (t: number, at: number, cfg: Cfg = {}) =>
  spring({ frame: Math.round((t - at) * FPS), fps: FPS, config: { damping: 13, stiffness: 140, mass: 0.9, ...cfg } });
/** Slow, overdamped spring stretched across a duration: used for camera drift and counters. */
export const glide = (t: number, at: number, dur: number) =>
  spring({ frame: Math.round((t - at) * FPS), fps: FPS, durationInFrames: Math.round(dur * FPS), config: { damping: 200 } });
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

// ---- text ----
type TxtProps = {
  x: number; y: number; size: number; children: React.ReactNode;
  font?: 'Anton' | 'Inter'; weight?: number; color?: string; stroke?: number;
  shadow?: number; scale?: number; rotate?: number; opacity?: number; spacing?: number;
};
export const Txt: React.FC<TxtProps> = ({
  x, y, size, children, font = 'Anton', weight = 400, color = C.ink, stroke = 0, shadow = 0,
  scale = 1, rotate = 0, opacity = 1, spacing = 0,
}) => (
  <div
    style={{
      position: 'absolute', left: x, top: y, whiteSpace: 'nowrap',
      transform: `translate(-50%, -50%) rotate(${rotate}deg) scale(${scale})`,
      fontFamily: font, fontWeight: font === 'Inter' ? weight : 400, fontSize: size, lineHeight: 1,
      color, opacity, letterSpacing: spacing,
      WebkitTextStroke: stroke ? `${stroke}px ${C.ink}` : undefined, paintOrder: 'stroke fill',
      textShadow: shadow ? `${shadow}px ${shadow}px 0 ${C.ink}` : undefined,
    }}
  >
    {children}
  </div>
);

// ---- card ----
type CardProps = {
  x: number; y: number; w: number; h: number; fill?: string; border?: string; bw?: number;
  shadow?: number; shadowColor?: string; scale?: number; rotate?: number; opacity?: number;
  origin?: string; radius?: number; children?: React.ReactNode;
};
export const Card: React.FC<CardProps> = ({
  x, y, w, h, fill = C.paper, border = C.ink, bw = 8, shadow = 14, shadowColor = C.ink,
  scale = 1, rotate = 0, opacity = 1, origin = 'center', radius = 34, children,
}) => (
  <div
    style={{
      position: 'absolute', left: x - w / 2, top: y - h / 2, width: w, height: h,
      background: fill, border: `${bw}px solid ${border}`, borderRadius: radius,
      boxShadow: shadow ? `${shadow}px ${shadow}px 0 ${shadowColor}` : undefined,
      transform: `rotate(${rotate}deg) scale(${scale})`, transformOrigin: origin, opacity,
      boxSizing: 'border-box',
    }}
  >
    <div style={{ position: 'absolute', inset: 0 }}>{children}</div>
  </div>
);

// ---- stick figure (origin = between the feet) ----
type Pt = [number, number];
const poly = (pts: Pt[]) => pts.map((p) => p.join(',')).join(' ');
type StickProps = {
  x: number; y: number; t: number; s?: number; pose?: 'idle' | 'point' | 'scratch' | 'thumbs' | 'bag' | 'drop';
  seed?: number; hat?: boolean; grin?: boolean; tilt?: number; opacity?: number; color?: string;
};
export const Stick: React.FC<StickProps> = ({
  x, y, t, s = 1, pose = 'idle', seed = 0, hat = false, grin = false, tilt = 0, opacity = 1, color = C.ink,
}) => {
  const breathe = 1 + 0.02 * Math.sin((t * 2 * Math.PI) / 3.1 + seed);
  const sway = 1.8 * Math.sin((t * 2 * Math.PI) / 4.3 + seed * 1.7);
  const bp = (t + seed * 0.37) % 3.3;
  const blink = bp < 0.13 ? 0.12 : 1;
  const sh = -190 * breathe;
  const hip = -95;
  const sw = 6 * Math.sin((t * 2 * Math.PI) / 2.7 + seed);
  const left: Pt[] = [[-12, sh + 8], [-46, sh + 58], [-58 + sw * 0.4, sh + 112]];
  let right: Pt[] = [[12, sh + 8], [46, sh + 58], [58 - sw * 0.4, sh + 112]];
  let extra: React.ReactNode = null;
  if (pose === 'point') right = [[12, sh + 8], [72, sh - 16], [138, sh - 58 + sw]];
  if (pose === 'scratch') right = [[12, sh + 8], [78, sh - 24 + sw * 0.5], [42, sh - 96 + sw]];
  if (pose === 'thumbs') {
    right = [[12, sh + 8], [82, sh - 6], [96, sh - 82 + sw * 0.6]];
    const [hx, hy] = right[2];
    extra = <polyline points={poly([[hx - 6, hy + 6], [hx, hy - 26]])} />;
  }
  if (pose === 'drop') right = [[12, sh + 8], [56, sh - 10], [92, sh - 50 + sw]];
  if (pose === 'bag') {
    right = [[12, sh + 8], [60, sh + 30], [86, sh + 50]];
    left.splice(0, 3, [-12, sh + 8], [30, sh + 40], [84, sh + 58]);
    extra = (
      <g>
        <circle cx={140} cy={sh + 80} r={78} fill={C.paper} />
        <polyline points={poly([[110, sh + 6], [140, sh + 22], [170, sh + 6]])} />
        <text x={140} y={sh + 108} textAnchor="middle" fontFamily="Anton" fontSize={84} fill={color} stroke="none">₹</text>
      </g>
    );
  }
  const head: Pt = [0, sh - 50];
  return (
    <svg
      width={460 * s} height={460 * s} viewBox="-230 -430 460 460"
      style={{ position: 'absolute', left: x - 230 * s, top: y - 430 * s, overflow: 'visible', opacity }}
    >
      <g transform={`rotate(${sway}, 0, 0)`} stroke={color} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" fill="none">
        <polyline points={poly([[-40, 0], [-20, hip / 2], [0, hip], [20, hip / 2], [40, 0]])} />
        <line x1={0} y1={hip} x2={0} y2={sh} />
        <polyline points={poly(left)} />
        <polyline points={poly(right)} />
        {extra}
        <g transform={`rotate(${tilt + sway * 0.6}, ${head[0]}, ${head[1] + 40})`}>
          <circle cx={head[0]} cy={head[1]} r={44} fill={C.paper} />
          <ellipse cx={-15} cy={head[1] - 6} rx={4} ry={8 * blink} fill={color} strokeWidth={4} />
          <ellipse cx={15} cy={head[1] - 6} rx={4} ry={8 * blink} fill={color} strokeWidth={4} />
          <path d={grin ? `M -20 ${head[1] + 12} Q 0 ${head[1] + 34} 20 ${head[1] + 12}` : `M -13 ${head[1] + 16} Q 0 ${head[1] + 25} 13 ${head[1] + 16}`} strokeWidth={7} />
          {hat && (
            <g fill={color}>
              <rect x={-56} y={head[1] - 46} width={112} height={12} rx={6} />
              <rect x={-34} y={head[1] - 112} width={68} height={70} rx={6} />
            </g>
          )}
        </g>
      </g>
    </svg>
  );
};

// ---- coin ----
export const Coin: React.FC<{ x: number; y: number; r?: number; opacity?: number }> = ({ x, y, r = 30, opacity = 1 }) => (
  <svg width={r * 2 + 12} height={r * 2 + 12} style={{ position: 'absolute', left: x - r - 6, top: y - r - 6, opacity }}>
    <circle cx={r + 6} cy={r + 6} r={r} fill={C.paper} stroke={C.ink} strokeWidth={6} />
    <text x={r + 6} y={r + 6 + r * 0.38} textAnchor="middle" fontFamily="Anton" fontSize={r * 1.1} fill={C.ink}>₹</text>
  </svg>
);

// ---- captions ----
export type CapWord = { text: string; start: number; end: number; key: boolean };
export type CapPage = { words: number[]; start: number; end: number; hold: number };
export const Captions: React.FC<{ t: number; words: CapWord[]; pages: CapPage[] }> = ({ t, words, pages }) => {
  const page = pages.find((p) => t >= p.start - 0.05 && t < p.hold);
  if (!page) return null;
  const inK = sp(t, page.start - 0.05, { damping: 14, stiffness: 220 });
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 1570, display: 'flex', justifyContent: 'center' }}>
      <div
        style={{
          transform: `translateY(-50%) scale(${mix(0.96, 1, inK)})`,
          background: C.paper, border: `7px solid ${C.ink}`, borderRadius: 30, boxShadow: `10px 10px 0 ${C.ink}`,
          padding: '22px 34px', maxWidth: 960, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0 22px',
        }}
      >
        {page.words.map((i) => {
          const w = words[i];
          const said = t >= w.start;
          const pop = sp(t, w.start, { damping: 10, stiffness: 260 });
          const color = w.key ? C.orange : C.ink;
          return (
            <span
              key={i}
              style={{
                fontFamily: 'Inter', fontWeight: 900, fontSize: 74, lineHeight: 1.18, textTransform: 'uppercase',
                color, opacity: said ? 1 : 0.22, display: 'inline-block',
                transform: `scale(${said ? mix(1.18, 1, pop) : 1})`,
                WebkitTextStroke: w.key && said ? `3px ${C.ink}` : undefined, paintOrder: 'stroke fill',
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>
    </div>
  );
};

// ---- overlays: grain + vignette + progress bar ----
export const Finish: React.FC<{ frame: number }> = ({ frame }) => (
  <>
    <svg width={W} height={H} style={{ position: 'absolute', inset: 0, mixBlendMode: 'multiply', opacity: 0.16 }}>
      <filter id="grain">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={frame % 12} stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width={W} height={H} filter="url(#grain)" />
    </svg>
    <div
      style={{
        position: 'absolute', inset: 0,
        background: 'radial-gradient(ellipse 75% 62% at 50% 46%, rgba(20,22,31,0) 58%, rgba(20,22,31,0.34) 100%)',
      }}
    />
    <div style={{ position: 'absolute', left: 0, top: 0, height: 16, width: W, background: 'rgba(20,22,31,0.18)' }} />
    <div style={{ position: 'absolute', left: 0, top: 0, height: 16, width: (W * frame) / 899, background: C.orange }} />
  </>
);
