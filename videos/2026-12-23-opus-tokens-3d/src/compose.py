"""Backdrop, bloom, labels, captions, encode. usage: compose.py framesdir mix.wav out.mp4 [--sheet out.jpg t1,t2,...]"""
import sys, os, json, math, subprocess, glob, re, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from concurrent.futures import ProcessPoolExecutor
from timing import SHOTS, VO, W, HERE, caps, at
FR, MIX, OUT = sys.argv[1:4]; FPS = 24; X, Y = 1080, 1920; NF = 672
F = lambda w, s: ImageFont.truetype(f'{HERE}/fonts/Fredoka-{w}.ttf', s)
CREAM, CORAL, CYAN, INK = (255, 246, 230), (255, 138, 84), (120, 232, 240), (6, 16, 24)
def ss(a, b, x): x = min(1, max(0, (x-a)/(b-a))); return x*x*(3-2*x)
def back(p): p = min(1, max(0, p)); return 1+2.6*(p-1)**3+1.6*(p-1)**2
yy, xx = np.mgrid[0:Y:4, 0:X:4].astype(np.float32)
def bg(cx, cy, col, r=900):
    d = np.exp(-(((xx-cx*X)/r)**2+((yy-cy*Y)/(r*1.15))**2)); a = np.array((5, 13, 22), np.float32)+d[..., None]*np.array(col, np.float32)
    return Image.fromarray(np.clip(a, 0, 255).astype('uint8')).resize((X, Y), Image.BICUBIC)
BG = {k: bg(*v) for k, v in dict(flood=(.5, .42, (18, 82, 98)), ratio=(.5, .35, (18, 82, 98)), clear=(.5, .42, (14, 92, 104)), press=(.5, .55, (92, 44, 26)), dial=(.5, .5, (14, 70, 86)), price=(.5, .5, (18, 80, 96)), end=(.5, .4, (92, 50, 28))).items()}
CAPS = caps()
def base(i):
    t = i/FPS
    for s, (a, b) in SHOTS.items():
        if round(a*FPS) <= i < round(b*FPS): break
    f = i-round(a*FPS); p = f'{FR}/{s}_{f:04d}.png'
    if not os.path.exists(p): p = min(glob.glob(f'{FR}/{s}_????.png'), key=lambda q: abs(int(q[-8:-4])-f))
    im = Image.open(p).resize((X, Y), Image.LANCZOS); o = BG[s].copy(); o.paste(im.convert('RGB'), (0, 0), im.split()[3]); o = o.filter(ImageFilter.UnsharpMask(2, 60, 2))
    sm = np.asarray(o.resize((X//4, Y//4), Image.BILINEAR), np.float32); br = np.clip(sm-168, 0, 87)*2.0; br = Image.fromarray(np.clip(br, 0, 255).astype('uint8'))
    g = np.asarray(br.filter(ImageFilter.GaussianBlur(7)), np.float32)*.5+np.asarray(br.filter(ImageFilter.GaussianBlur(26)), np.float32)*.6
    g = np.asarray(Image.fromarray(np.clip(g, 0, 255).astype('uint8')).resize((X, Y), Image.BILINEAR), np.float32); a = np.asarray(o, np.float32); a = 255-(255-a)*(255-g)/255
    return t, s, Image.fromarray(a.astype('uint8')), json.load(open(p[:-4]+'.json'))
def text(im, xy, s, f, col, al=1, anchor='mm', sh=1):
    if al <= 0: return
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).text(xy, s, font=f, fill=255, anchor=anchor)
    x0, y0, x1, y1 = [int(v) for v in (m.getbbox() or (0, 0, 1, 1))]; bx = (max(0, x0-50), max(0, y0-50), min(X, x1+50), min(Y, y1+50)); m = m.crop(bx)
    d = m.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(11)); im.paste(INK, bx[:2], d.point(lambda v: int(min(255, v*1.5)*.8*al*sh))); im.paste(col, bx[:2], m.point(lambda v: int(v*al)))
def head(im, t, t0, t1, big, small, col=CREAM, size=170, y=300):
    if not t0 <= t < t1: return
    p = (t-t0)/.3; al = min(1, p*2.2)*min(1, (t1-t)/.14); dy = (1-back(p))*46
    text(im, (X/2, y+dy), big, F(600, size), col, al); text(im, (X/2, y+size*.5+58+dy), small, F(600, 58), CREAM, al)
def tag(im, t, t0, t1, an, s, off, col=CREAM, size=56):
    if not t0 <= t < t1: return
    al = min(1, (t-t0)/.2)*min(1, (t1-t)/.14); ax, ay = an[0]*X, (1-an[1])*Y; f = F(600, size); w = f.getlength(s)/2+50
    tx, ty = min(max(ax+off[0], w), X-w), ay+off[1]; q = back((t-t0)/.3); l = im.copy(); d = ImageDraw.Draw(l); ey = ty+(size*.68 if off[1] < 0 else -size*.68)
    d.line((ax, ay, ax+(tx-ax)*q, ay+(ey-ay)*q), fill=CREAM, width=6); d.ellipse((ax-11, ay-11, ax+11, ay+11), fill=CREAM); im.paste(l, (0, 0), Image.new('L', im.size, int(255*al))); text(im, (tx, ty), s, f, col, al)
def frame(i):
    t, s, im, an = base(i); d = ImageDraw.Draw(im)
    if t < 3.8:
        n = int(18701682*(.12+.88*ss(-.6, 2.7, t))) if t < 2.7 else 18701682; al = min(1, (3.8-t)/.12); f = F(600, 158); st = f'{n:,}'
        x = X/2-f.getlength('18,701,682')/2; text(im, (x, 300), st, f, CORAL, al, 'lm'); text(im, (X/2, 425), 'tokens for one 30-second reel', F(600, 58), CREAM, al)
    c2 = at(2, 'again', 1)
    if s == 'ratio': tag(im, t, 4.05, 6.0, an['white'], 'Claude wrote 0.5%', (60, -400), CREAM, 104); head(im, t, 6.1, 8.6, '96%', 're-read from the session cache', CORAL, 210)
    tc = at(3, 'clear')-.25; head(im, t, tc, 13.2, '/clear', 'in Claude Code, for a new task', CYAN, 210)
    if s == 'clear': tag(im, t, at(3, 'files')-.2, 13.2, an['file'], 'Your files stay', (190, -230))
    head(im, t, at(4, 'compact')-.25, 18.7, '/compact', 'for the same task', CORAL, 170, 215)
    head(im, t, 18.95, 21.2, '/effort', 'lower it for simple jobs', CYAN, 190, 235)
    if s == 'dial':
        for k, n in enumerate(('low', 'medium', 'high', 'xhigh', 'max')): x, y, _ = an[f'n{k}']; text(im, (min(max(x*X, 110), X-110), (1-y)*Y), n, F(600, 54), CREAM)
    if s == 'price':
        head(im, t, 21.3, 24.6, 'Output costs 5x', 'Opus 5.6 API price, per million tokens', CREAM, 118, 250)
        text(im, (an['in'][0]*X, (1-an['in'][1])*Y-60), 'Input $4', F(600, 64), CREAM, ss(21.3, 21.6, t)); text(im, (an['out'][0]*X, (1-an['out'][1])*Y-26), 'Output $20', F(600, 64), CORAL, ss(23.0, 23.3, t))
    if s == 'end':
        for k, (a, b, c) in enumerate((('/clear', 'new task', CYAN), ('/compact', 'same task', CORAL), ('/effort low', 'simple job', CYAN))):
            p = (t-24.72-k*.16)/.28
            if p > 0: y = 245+k*118+(1-back(p))*40; al = min(1, p*2); text(im, (130, y), a, F(600, 86), c, al, 'lm'); text(im, (X-130, y), b, F(600, 64), CREAM, al, 'rm')
        text(im, (X/2, 640), '3D scenes coded by Claude', F(500, 46), CREAM, ss(25.4, 25.8, t))
    for c0, c1, ws in CAPS:
        if c0-.04 <= t < c1:
            f = F(600, 72); st = ' '.join(w[1] for w in ws); x = X/2-f.getlength(st)/2; y = 1430; cur = max([q[0] for q in ws if q[0]-.04 <= t] or [-1]); text(im, (x, y), st, f, CREAM, 1, 'lm', 1.2); d = ImageDraw.Draw(im)
            for w0, w, _ in ws:
                if w0 == cur: d.text((x, y), w, font=f, fill=(255, 214, 90), anchor='lm')
                x += f.getlength(w+' ')
    return im.tobytes()
if __name__ == '__main__':
    if '--sheet' in sys.argv:
        k = sys.argv.index('--sheet'); ts = [float(x) for x in sys.argv[k+2].split(',')]
        with ProcessPoolExecutor(4) as ex: R = list(ex.map(frame, [round(x*FPS) for x in ts]))
        c = 7; sh = Image.new('RGB', (c*300, math.ceil(len(R)/c)*533))
        for i, q in enumerate(R): sh.paste(Image.frombytes('RGB', (X, Y), q).resize((300, 533), Image.LANCZOS), (i % c*300, i//c*533))
        sh.save(sys.argv[k+1], quality=90); sys.exit()
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{X}x{Y}', '-r', str(FPS), '-i', '-', '-i', MIX, '-t', '28', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,noise=alls=3:allf=t', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', OUT], stdin=subprocess.PIPE)
    with ProcessPoolExecutor(4) as ex:
        for a in range(0, NF, 48):
            for r in ex.map(frame, range(a, min(NF, a+48))): p.stdin.write(r)
    p.stdin.close(); p.wait(); print('done', p.returncode)
