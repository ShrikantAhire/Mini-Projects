// Post 05: renders carousel.html to carousel.pdf (1080x1350 px per page, 8 slides) and previews/slide-N.png.
// Free local tools only: Playwright + Chromium.
// Run: NODE_PATH=$(npm root -g) node render_carousel.js
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

(async () => {
  const dir = __dirname;
  const html = 'file://' + path.join(dir, 'carousel.html');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  await page.goto(html, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);

  // Overflow check: any element extending past its slide bounds
  const problems = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.slide').forEach((s, i) => {
      const sr = s.getBoundingClientRect();
      s.querySelectorAll('*').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.width === 0) return;
        if (r.right > sr.right + 0.5 || r.bottom > sr.bottom + 0.5 || r.left < sr.left - 0.5 || r.top < sr.top - 0.5)
          out.push(`slide ${i + 1}: <${el.tagName.toLowerCase()} class="${el.className}"> out of bounds`);
        if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible')
          out.push(`slide ${i + 1}: <${el.tagName.toLowerCase()}> clipped`);
      });
    });
    return out;
  });
  console.log(problems.length ? problems.join('\n') : 'Overflow check: OK');

  fs.mkdirSync(path.join(dir, 'previews'), { recursive: true });
  const slides = await page.$$('.slide');
  for (let i = 0; i < slides.length; i++) {
    await slides[i].screenshot({ path: path.join(dir, 'previews', `slide-${i + 1}.png`) });
  }
  await page.pdf({
    path: path.join(dir, 'carousel.pdf'),
    width: '11.25in', height: '14.0625in', // = 1080 x 1350 px at 96 dpi
    printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 },
    preferCSSPageSize: true,
  });
  await browser.close();
  console.log(`Rendered ${slides.length} slides`);
})();
