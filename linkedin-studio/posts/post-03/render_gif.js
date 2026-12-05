// Renders never-lines.html to never-lines.gif (1080x1080, loops) and previews/state-N.png.
// Free local tools only: Playwright + Chromium for frames, ffmpeg palettegen/paletteuse for the GIF.
// Run: NODE_PATH=$(npm root -g) node render_gif.js
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const FPS = 10;

(async () => {
  const dir = __dirname;
  const framesDir = path.join(dir, 'frames');
  fs.rmSync(framesDir, { recursive: true, force: true });
  fs.mkdirSync(framesDir, { recursive: true });
  fs.mkdirSync(path.join(dir, 'previews'), { recursive: true });

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1080 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(dir, 'never-lines.html'), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);

  const fontsOk = await page.evaluate(() => document.fonts.check('700 40px Inter') && document.fonts.check('500 40px Inter'));
  console.log('Inter loaded:', fontsOk);

  // Overflow check on every scene with everything visible
  const problems = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.scene').forEach(s => {
      s.querySelectorAll('*').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.width && (r.right > 1080 - 40 || r.bottom > 1080 - 40 || r.left < 40 || r.top < 40))
          out.push(`${s.id}: <${el.tagName.toLowerCase()} class="${el.className}"> near/over edge`);
      });
      const card = s.querySelector('.card');
      if (card && card.scrollHeight > card.clientHeight + 1) out.push(`${s.id}: card content overflows`);
    });
    const f = document.querySelector('.footer').getBoundingClientRect();
    document.querySelectorAll('.card, .close').forEach(c => {
      if (c.getBoundingClientRect().bottom > f.top - 20) out.push(`${c.parentElement.id}: overlaps footer`);
    });
    return out;
  });
  console.log(problems.length ? problems.join('\n') : 'Overflow check: OK');

  const total = await page.evaluate(() => window.TOTAL);
  const n = Math.round(total * FPS);
  for (let i = 0; i < n; i++) {
    await page.evaluate(t => render(t), i / FPS);
    await page.screenshot({ path: path.join(framesDir, `f${String(i).padStart(4, '0')}.png`) });
  }

  // 4 previews (title, first card, last card, closing); the LinkedIn card is checked from extracted GIF frames.
  const states = [2.0, 5.8, 13.6, 17.0];
  const names = ['state-1-title', 'state-2-youtube', 'state-3-workos', 'state-4-closing'];
  for (let i = 0; i < states.length; i++) {
    await page.evaluate(t => render(t), states[i]);
    await page.screenshot({ path: path.join(dir, 'previews', `${names[i]}.png`) });
  }
  await browser.close();
  console.log(`Rendered ${n} frames at ${FPS} fps (${total} s)`);

  const gif = path.join(dir, 'never-lines.gif');
  const pattern = path.join(framesDir, 'f%04d.png');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', pattern,
    '-filter_complex',
    '[0:v]split[a][b];[a]palettegen=max_colors=64:stats_mode=full:reserve_transparent=0[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
    '-loop', '0', gif], { stdio: 'inherit' });
  fs.rmSync(framesDir, { recursive: true, force: true });
  console.log('GIF size:', (fs.statSync(gif).size / 1024 / 1024).toFixed(2), 'MB');
})();
