/* eslint-disable ts-patterns/no-magic-numbers -- scene layout: the numbers are pixel positions and beat times (seconds) from storyboards/project-1.md */
// Project 1: Zerodha, 30-second cut. Scene B1..B7 follow storyboards/project-1.md.
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { C, Captions, Card, Coin, Finish, FPS, Stick, Txt, glide, mix, sp } from './kit';
import type { CapPage, CapWord } from './kit';
import caps from './captions.json';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

// ---- camera: spring-eased drift / push-in around a focus point ----
const Cam: React.FC<{ s?: number; x?: number; y?: number; ox?: number; oy?: number; children: React.ReactNode }> = ({
  s = 1, x = 0, y = 0, ox = 540, oy = 900, children,
}) => (
  <div style={{ position: 'absolute', inset: 0, transform: `translate(${x}px, ${y}px) scale(${s})`, transformOrigin: `${ox}px ${oy}px` }}>
    {children}
  </div>
);

const BlueBg: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: C.blue }}>
    {[
      [160, 300, 220], [930, 520, 160], [820, 1250, 260], [120, 1150, 140],
    ].map(([x, y, r], i) => (
      <div
        key={i}
        style={{
          position: 'absolute', left: x - r + 30 * Math.sin(t * 0.7 + i), top: y - r + 24 * Math.cos(t * 0.6 + i * 2),
          width: r * 2, height: r * 2, borderRadius: '50%', background: C.paper, opacity: 0.08,
        }}
      />
    ))}
  </AbsoluteFill>
);
const PaperBg: React.FC = () => <AbsoluteFill style={{ background: C.paper }} />;

// A swinging tag hung from a string; swings on a low-damping spring after it drops in.
const SwingTag: React.FC<{ t: number; at: number; x: number; y: number; w: number; h: number; fill: string; children: React.ReactNode; amp?: number }> = ({
  t, at, x, y, w, h, fill, children, amp = 26,
}) => {
  const drop = sp(t, at, { damping: 12, stiffness: 160 });
  const swing = amp * (1 - sp(t, at, { damping: 4, stiffness: 70 }));
  if (t < at) return null;
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, transform: `translateY(${mix(-900, 0, drop)}px)` }}>
      <div style={{ position: 'absolute', left: x - 4, top: y - h / 2 - 160, width: 8, height: 160, background: C.ink, transformOrigin: `4px 0px`, transform: `rotate(${swing}deg)` }} />
      <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, transformOrigin: `${x}px ${y - h / 2 - 160}px`, transform: `rotate(${swing}deg)` }}>
        <Card x={x} y={y} w={w} h={h} fill={fill}>{children}</Card>
      </div>
    </div>
  );
};

// ---------------- B1: hook (0 to 3.4 s) ----------------
const B1: React.FC<{ t: number }> = ({ t }) => {
  const slam = sp(t, 0, { damping: 9, stiffness: 200 });
  const label = sp(t, 1.8, { damping: 11, stiffness: 220 });
  const phone = sp(t, 1.6, { damping: 14, stiffness: 120 });
  const tap = sp(t, 2.4, { damping: 10, stiffness: 300 });
  const tapped = t >= 2.4;
  return (
    <>
      <PaperBg />
      <Cam s={mix(1, 1.06, glide(t, 0, 3.4))} oy={700}>
        <Txt x={540} y={540} size={600} color={C.orange} stroke={14} shadow={16} scale={mix(1.55, 1, slam)}>₹0</Txt>
        <Card x={540} y={880} w={500} h={110} fill={C.ink} shadow={0} radius={55} scale={label} bw={0}>
          <Txt x={250} y={55} size={62} font="Inter" weight={900} color={C.paper} spacing={4}>BROKERAGE</Txt>
        </Card>
        <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, transform: `translateY(${mix(900, 0, phone)}px) rotate(${mix(8, -4, phone)}deg)`, transformOrigin: '800px 1190px' }}>
          <Card x={800} y={1190} w={290} h={480} fill={C.ink} radius={44} shadow={12} shadowColor="rgba(20,22,31,0.35)" bw={0}>
            <div style={{ position: 'absolute', left: 16, top: 30, right: 16, bottom: 30, background: C.paper, borderRadius: 24 }} />
            <Card x={145} y={290} w={200} h={100} fill={tapped ? C.orange : C.ink} bw={5} radius={22} shadow={0} scale={tapped ? mix(0.86, 1, tap) : 1}>
              <Txt x={95} y={45} size={52} font="Inter" weight={900} color={tapped ? C.ink : C.paper}>BUY</Txt>
            </Card>
            <Txt x={145} y={130} size={40} font="Inter" weight={800} color={C.ink}>FEE: ₹0</Txt>
          </Card>
        </div>
        <Stick x={330} y={1400} s={1.05} t={t} pose={t > 2.0 ? 'point' : 'idle'} seed={1} />
      </Cam>
    </>
  );
};

// ---------------- B2: the profit (3.4 to 7.7 s) ----------------
const B2: React.FC<{ t: number }> = ({ t }) => {
  const slide = sp(t, 3.4, { damping: 15, stiffness: 150 });
  const count = glide(t, 3.6, 1.7);
  const stamp = sp(t, 6.6, { damping: 11, stiffness: 240 });
  const sway = 0.8 * Math.sin(t * 1.7);
  return (
    <>
      <BlueBg t={t} />
      <Cam x={mix(-30, 30, glide(t, 3.4, 4.3))} s={mix(1, 1.04, glide(t, 3.4, 4.3))}>
        <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, transform: `translateX(${mix(1100, 0, slide)}px)` }}>
          <Card x={540} y={760} w={880} h={560} rotate={sway}>
            <Txt x={440} y={130} size={58} font="Inter" weight={900} spacing={6}>PROFIT</Txt>
            <Txt x={440} y={320} size={190} scale={t > 5.3 ? mix(1.12, 1, sp(t, 5.3, { damping: 9 })) : 1}>
              ₹{Math.round(4700 * count).toLocaleString('en-IN')} CR
            </Txt>
          </Card>
        </div>
        {t >= 6.6 && (
          <Card x={760} y={1050} w={460} h={130} rotate={-10} scale={mix(2.2, 1, stamp)} opacity={clamp01(stamp * 3)} radius={14}>
            <Txt x={222} y={58} size={80}>IN ONE YEAR</Txt>
          </Card>
        )}
      </Cam>
    </>
  );
};

// ---------------- B3: the question (7.7 to 11.1 s) ----------------
const B3: React.FC<{ t: number }> = ({ t }) => {
  const l = sp(t, 7.7, { damping: 11, stiffness: 200 });
  const r = sp(t, 7.85, { damping: 11, stiffness: 200 });
  const q = sp(t, 9.3, { damping: 7, stiffness: 180 });
  const wob = 40 * Math.sin(t * 3.1) * (1 - sp(t, 7.9, { damping: 6, stiffness: 40 })) + 12 * Math.sin(t * 2.2);
  const tilt = 16 * sp(t, 10.4, { damping: 8 });
  return (
    <>
      <PaperBg />
      <Cam s={mix(1, 1.08, glide(t, 7.7, 3.4))} oy={860}>
        <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0 }}>
          <path d={`M 285 670 Q 540 ${860 + wob} 795 670`} stroke={C.ink} strokeWidth={8} fill="none" strokeDasharray="22 16" strokeLinecap="round" opacity={Math.min(l, r)} />
        </svg>
        <Card x={285} y={520} w={400} h={300} scale={l} rotate={-3}>
          <Txt x={192} y={142} size={170}>₹0</Txt>
        </Card>
        <Card x={795} y={520} w={400} h={300} scale={r} rotate={3}>
          <Txt x={192} y={142} size={78}>₹4,700 CR</Txt>
        </Card>
        {t >= 9.3 && (
          <Txt x={540} y={900} size={400} color={C.orange} stroke={12} shadow={14} scale={q} rotate={6 * Math.sin(t * 2.4)}>?</Txt>
        )}
        <Stick x={540} y={1400} s={1.05} t={t} pose="scratch" tilt={tilt} seed={2} />
      </Cam>
    </>
  );
};

// ---------------- B4: the old way (11.1 to 16.05 s) ----------------
const COIN_TIMES = [12.9, 13.6, 14.2, 14.6, 14.95, 15.25];
const TOPPLE = 15.45;
const B4: React.FC<{ t: number }> = ({ t }) => {
  const enter = sp(t, 11.1, { damping: 14, stiffness: 140 });
  // conveyor distance: integrate a speed that springs up at 14.0 s
  const first = Math.round(11.1 * FPS);
  const dist = Array.from({ length: Math.max(0, Math.round(t * FPS) - first) }, (_, i) => first + i).reduce(
    (a, f) => a + (230 * (1 + 1.7 * sp(f / FPS, 14.0, { damping: 30, stiffness: 40 }))) / FPS,
    0,
  );
  const knifeJolt = COIN_TIMES.reduce((a, ct) => {
    const k = t - ct;
    return k > 0 && k < 0.8 ? a + 10 * Math.sin(k * 22) * Math.exp(-k * 6) : a;
  }, 0);
  const landed = COIN_TIMES.reduce((a, ct) => a + sp(t, ct + 0.45, { damping: 20 }), 0);
  const topple = sp(t, TOPPLE, { damping: 13, stiffness: 120 });
  return (
    <>
      <BlueBg t={t} />
      <Cam x={mix(40, -40, glide(t, 11.1, 4.95))} s={mix(1.02, 1.06, glide(t, 11.1, 4.95))} oy={1000}>
        <div style={{ position: 'absolute', inset: 0, transform: `translateY(${mix(500, 0, enter)}px)` }}>
          {/* fee meter */}
          <Card x={910} y={210} w={230} h={90} radius={45} shadow={8}>
            <Txt x={107} y={40} size={50} font="Inter" weight={900}>FEES</Txt>
          </Card>
          <Card x={910} y={530} w={150} h={460} radius={28} shadow={10}>
            <div style={{ position: 'absolute', left: 14, right: 14, bottom: 14, height: 416 * (landed / COIN_TIMES.length), background: C.ink, borderRadius: 16 }} />
          </Card>
          {/* broker behind the desk */}
          <Stick x={180} y={1110} s={1.15} t={t} hat grin seed={3} />
          {/* coin pile */}
          {COIN_TIMES.map((ct, i) => {
            if (t < ct + 0.45) return null;
            const dx = (i - 2.5) * 70 * topple;
            const dy = i * 22 * topple;
            return <Coin key={i} x={360 + dx} y={975 - i * 22 + dy} r={34} />;
          })}
          <Card x={250} y={1110} w={420} h={220} radius={18} shadow={10} />
          {/* belt + boxes */}
          <div style={{ position: 'absolute', left: 470, top: 1240, width: 640, height: 40, background: C.ink, borderRadius: 20 }} />
          {[0, 1, 2, 3, 4].map((i) => {
            const bx = 1200 - ((dist + i * 290) % 1450);
            return (
              <Card key={i} x={bx} y={1180} w={130} h={110} radius={14} shadow={0} bw={7} opacity={clamp01((bx - 470) / 70)}>
                <Txt x={58} y={50} size={64}>₹</Txt>
              </Card>
            );
          })}
          {/* knife tag */}
          <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, transformOrigin: '770px 820px', transform: `rotate(${knifeJolt}deg)` }}>
            <div style={{ position: 'absolute', left: 766, top: 820, width: 8, height: 90, background: C.ink }} />
            <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0 }}>
              <polygon points="735,1010 805,1010 770,1110" fill={C.ink} />
            </svg>
            <Card x={770} y={960} w={230} h={110} radius={16} shadow={8}>
              <Txt x={107} y={48} size={84}>0.5%</Txt>
            </Card>
          </div>
          {/* coins flying from the knife to the pile */}
          {COIN_TIMES.map((ct, i) => {
            if (t < ct || t > ct + 0.45) return null;
            const p = sp(t, ct, { damping: 22, stiffness: 160 });
            const ty = 975 - i * 22;
            return <Coin key={i} x={mix(770, 360, p)} y={mix(1120, ty, p) - Math.sin(p * Math.PI) * 260} r={34} />;
          })}
        </div>
      </Cam>
    </>
  );
};

// ---------------- B5: the flat fee (16.05 to 22.3 s) ----------------
const B5: React.FC<{ t: number }> = ({ t }) => {
  const oldIn = sp(t, 16.05, { damping: 14, stiffness: 160 });
  const cross = sp(t, 16.25, { damping: 20, stiffness: 120 });
  const stamp = sp(t, 18.5, { damping: 11, stiffness: 240 });
  const push = sp(t, 21.5, { damping: 26, stiffness: 50 });
  return (
    <>
      <PaperBg />
      <Cam s={mix(1, 1.04, glide(t, 16.05, 6.25)) + 0.07 * push} oy={mix(800, 1170, push)} ox={mix(540, 640, push)}>
        <Card x={540} y={mix(-200, 300, oldIn)} w={880} h={160} opacity={mix(1, 0.5, cross)}>
          <Txt x={432} y={72} size={60} font="Inter" weight={900}>0.5% OF EVERY TRADE</Txt>
          <div style={{ position: 'absolute', left: -20, top: 62, width: 900 * cross, height: 20, background: C.ink, borderRadius: 10, transform: 'rotate(-4deg)', transformOrigin: 'left center' }} />
        </Card>
        <SwingTag t={t} at={17.0} x={540} y={680} w={700} h={250} fill={C.orange}>
          <Txt x={342} y={117} size={170}>₹20 FLAT</Txt>
        </SwingTag>
        {t >= 18.5 && (
          <Card x={290} y={1000} w={330} h={150} rotate={-10} scale={mix(2.3, 1, stamp)} opacity={clamp01(stamp * 3)} radius={14}>
            <Txt x={157} y={67} size={110}>2015</Txt>
          </Card>
        )}
        <SwingTag t={t} at={20.2} x={640} y={1190} w={740} h={180} fill={C.orange} amp={20}>
          <Txt x={362} y={82} size={104}>BUY &amp; HOLD: ₹0</Txt>
        </SwingTag>
        <Stick x={150} y={1405} s={0.78} t={t} pose={t > 20.3 ? 'point' : 'idle'} seed={4} />
      </Cam>
    </>
  );
};

// ---------------- B6: the insight (22.3 to 26.4 s) ----------------
const CROWD = Array.from({ length: 30 }, (_, i) => {
  const r = Math.floor(i / 6);
  const c = i % 6;
  return { x: 100 + c * 100 + (r % 2) * 48, y: 760 + r * 100, d: (r * 6 + c) * 0.028 };
});
const B6: React.FC<{ t: number }> = ({ t }) => {
  const fill = glide(t, 23.2, 2.6);
  const card = sp(t, 24.8, { damping: 10, stiffness: 200 });
  const grey = sp(t, 25.6, { damping: 20 });
  return (
    <>
      <PaperBg />
      <Cam s={mix(1.14, 1, glide(t, 22.3, 4.1))} oy={760}>
        {/* jar */}
        <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0 }}>
          <defs>
            <clipPath id="jar"><rect x={230} y={230} width={320} height={300} rx={40} /></clipPath>
          </defs>
          <rect x={230} y={530 - 300 * fill} width={320} height={300 * fill} fill={C.green} clipPath="url(#jar)" />
          <rect x={230} y={230} width={320} height={300} rx={40} fill="none" stroke={C.ink} strokeWidth={10} />
          <rect x={250} y={200} width={280} height={36} rx={14} fill={C.paper} stroke={C.ink} strokeWidth={10} />
        </svg>
        {/* coins thrown up into the jar */}
        {Array.from({ length: 16 }, (_, i) => {
          const at = 22.9 + i * 0.17;
          if (t < at || t > at + 0.5) return null;
          const src = CROWD[(i * 7) % CROWD.length];
          const p = sp(t, at, { damping: 22, stiffness: 150 });
          return <Coin key={i} x={mix(src.x, 390, p)} y={mix(src.y - 260, 260, p) - Math.sin(p * Math.PI) * 140} r={20} />;
        })}
        {CROWD.map((m, i) => {
          const k = sp(t, 22.3 + m.d, { damping: 11, stiffness: 200 });
          if (k <= 0) return null;
          return <Stick key={i} x={m.x} y={m.y} s={0.34 * k} t={t} pose={i % 3 === 0 ? 'drop' : 'idle'} seed={i * 1.3} />;
        })}
        <Stick x={830} y={1150} s={0.95} t={t} pose="bag" seed={7} opacity={mix(1, 0.22, grey)} />
        <Txt x={870} y={720} size={46} font="Inter" weight={900} opacity={mix(1, 0.22, grey) * clamp01((t - 22.6) * 3)}>ONE BIG CLIENT</Txt>
        {t >= 24.8 && (
          <Card x={540} y={1290} w={840} h={210} border={C.green} bw={12} shadowColor={C.green} scale={card}>
            <Txt x={410} y={50} size={44} font="Inter" weight={900} spacing={3}>A LITTLE FROM</Txt>
            <Txt x={410} y={125} size={92} color={C.green}>MILLIONS</Txt>
          </Card>
        )}
      </Cam>
    </>
  );
};

// ---------------- B7: closing line (26.4 to 30 s) ----------------
const LINE: [number, number][] = [[160, 1060], [260, 1030], [350, 990], [440, 930], [530, 880], [620, 770], [710, 700], [800, 570], [900, 450]];
const SEGS = LINE.slice(1).map((p, i) => Math.hypot(p[0] - LINE[i][0], p[1] - LINE[i][1]));
const LEN = SEGS.reduce((a, b) => a + b, 0);
// cumulative length at the start of each segment
const STARTS = SEGS.map((_, i) => SEGS.slice(0, i).reduce((a, b) => a + b, 0));
const pointAt = (p: number): [number, number] => {
  const d = p * LEN;
  const i = Math.max(0, STARTS.findIndex((s, j) => d >= s && d <= s + SEGS[j]));
  const k = SEGS[i] ? (d - STARTS[i]) / SEGS[i] : 1;
  return [mix(LINE[i][0], LINE[i + 1][0], k), mix(LINE[i][1], LINE[i + 1][1], k)];
};
const B7: React.FC<{ t: number }> = ({ t }) => {
  const draw = glide(t, 26.4, 1.6);
  const [tx, ty] = pointAt(draw);
  const badge = sp(t, 28.0, { damping: 9, stiffness: 200 });
  const lock = sp(t, 29.4, { damping: 12, stiffness: 220 });
  return (
    <>
      <PaperBg />
      <Cam s={mix(1, 1.07, glide(t, 26.4, 3.6))} ox={tx} oy={ty}>
        <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0 }}>
          <polyline points="130,380 130,1090 970,1090" fill="none" stroke={C.ink} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
          <polyline points={LINE.map((p) => p.join(',')).join(' ')} fill="none" stroke={C.green} strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={LEN} strokeDashoffset={LEN * (1 - draw)} />
          <circle cx={tx} cy={ty} r={20} fill={C.paper} stroke={C.green} strokeWidth={10} />
        </svg>
        <Txt x={190} y={1135} size={44} font="Inter" weight={800}>2010</Txt>
        <Txt x={900} y={1135} size={44} font="Inter" weight={800}>2019</Txt>
        {t >= 28.0 && (
          <Card x={540} y={300} w={860} h={200} border={C.green} bw={12} shadowColor={C.green} scale={badge}>
            <Txt x={418} y={50} size={48} font="Inter" weight={900} color={C.green} spacing={4}>2019</Txt>
            <Txt x={418} y={124} size={92}>INDIA&apos;S #1 BROKER</Txt>
          </Card>
        )}
        <Stick x={140} y={1405} s={0.8} t={t} pose="thumbs" seed={5} />
      </Cam>
      {t >= 29.4 && (
        <>
          <AbsoluteFill style={{ background: C.paper, opacity: 0.82 * lock }} />
          <Card x={540} y={820} w={820} h={330} scale={lock}>
            <Txt x={402} y={100} size={120}>THE HUMAN</Txt>
            <Txt x={402} y={230} size={160} color={C.orange} stroke={8}>WHY</Txt>
          </Card>
        </>
      )}
    </>
  );
};

// ---------------- timeline ----------------
const SCENES: [number, number, React.FC<{ t: number }>][] = [
  [0, 3.4, B1], [3.4, 7.7, B2], [7.7, 11.1, B3], [11.1, 16.05, B4], [16.05, 22.3, B5], [22.3, 26.4, B6], [26.4, 30.01, B7],
];

export const Project1: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const idx = SCENES.findIndex(([s, e]) => t >= s && t < e);
  const [start, , Scene] = SCENES[idx];
  // whip-in: the new scene slides in on a stiff spring (skipped for the first scene)
  const whip = idx === 0 ? 1 : sp(t, start, { damping: 18, stiffness: 260 });
  return (
    <AbsoluteFill style={{ background: C.paper, overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `translateX(${mix(260, 0, whip)}px) rotate(${mix(2.5, 0, whip)}deg)` }}>
        <Scene t={t} />
      </AbsoluteFill>
      <Captions t={t} words={caps.words as CapWord[]} pages={caps.pages as CapPage[]} />
      <Finish frame={frame} />
    </AbsoluteFill>
  );
};
