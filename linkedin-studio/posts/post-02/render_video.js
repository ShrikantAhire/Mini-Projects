// Renders morning-brief.html to morning-brief.mp4 (H.264, 1080x1350, 30 fps, yuv420p, no audio)
// and extracts one preview PNG per scene into previews/.
// Each frame is a pure function of t: the page exposes window.render(t).
// Free local tools only: Playwright + Chromium, ffmpeg.
// Run: NODE_PATH=$(npm root -g) node render_video.js
const path = require('path');
const fs = require('fs');
const { spawn, execFileSync } = require('child_process');
const { chromium } = require('playwright');

const FPS = 30;
const W = 1080, H = 1350;

(async () => {
  const dir = __dirname;
  const out = path.join(dir, 'morning-brief.mp4');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(dir, 'morning-brief.html'), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const fontsOk = await page.evaluate(() => document.fonts.check('700 48px Inter') && document.fonts.check('500 48px Inter'));
  console.log('Inter loaded:', fontsOk);
  const duration = await page.evaluate(() => window.DURATION);
  const frames = Math.round(duration * FPS);

  const ff = spawn('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-r', String(FPS), '-an', '-movflags', '+faststart', out,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', c => (c === 0 ? res() : rej(new Error('ffmpeg exit ' + c)))));

  for (let i = 0; i < frames; i++) {
    const t = i / FPS;
    await page.evaluate(tt => window.render(tt), t);
    const buf = await page.screenshot({ type: 'png' });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 150 === 0) console.log(`frame ${i}/${frames}`);
  }
  ff.stdin.end();
  await done;
  await browser.close();

  // Previews: extracted from the encoded MP4 (proves the file decodes), one per scene after its animations settle.
  const prev = path.join(dir, 'previews');
  fs.mkdirSync(prev, { recursive: true });
  const shots = [[3.3, 'scene-1-time'], [12.0, 'scene-2-steps'], [20.0, 'scene-3-brief'], [27.2, 'scene-4-read-only'], [31.5, 'scene-5-close']];
  for (const [t, name] of shots) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(t), '-i', out, '-frames:v', '1', path.join(prev, name + '.png')]);
  }
  console.log(`Encoded ${frames} frames to ${out}`);
})();
