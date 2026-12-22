"""Puts labels, captions and transitions on the rendered frames and encodes the film.
usage: compose.py framesdir workdir mix.wav out.mp4 [--sheet out.jpg t1,t2,...]"""
import sys, os, json, math, subprocess, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))
FR, W, MIX, OUT = sys.argv[1:5]
FPS = 24; X, Y = 1080, 1920; NF = 720
SHOTS = dict(field=(0,3.2),cut=(3.2,7.2),cells=(7.2,11.0),press=(11.0,15.6),sieve=(15.6,18.0),drop=(18.0,19.9),inside=(19.9,27.0),glass=(27.0,30.0))
VO = [0.4, 3.3, 7.3, 11.2, 15.95, 17.9, 27.2]
F = lambda w, s: ImageFont.truetype(f'{HERE}/fonts/Fredoka-{w}.ttf', s)
SUB = str.maketrans('', '')
# start, end, anchor key, label box position (centre x, top y), title, second line
LABELS = [
 (1.0, 3.1, 'stem', (300, 330), 'Sugarcane', 'Saccharum officinarum'),
 (5.35, 7.1, 'bundle', (300, 260), 'Vascular bundle', 'pipes for water and sugar'),
 (5.75, 7.1, 'pith', (720, 1235), 'Storage tissue', 'soft, juicy parenchyma'),
 (8.0, 10.9, 'vacuole', (330, 270), 'Vacuole', 'stores the sugary water'),
 (8.6, 10.9, 'wall', (760, 1240), 'Cell wall', 'plant fibre: cellulose'),
 (11.7, 13.9, 'roller', (330, 270), 'Steel rollers', 'crush the cane flat'),
 (13.5, 15.5, 'juice', (680, 1245), 'Raw juice', 'from millions of burst cells'),
 (16.1, 17.9, 'fibre', (310, 250), 'Fibre stays', 'called bagasse'),
 (16.5, 17.9, 'clean', (750, 1235), 'Juice drips through', None),
 (20.15, 21.35, 'water', (330, 300), 'Water', 'about 75 to 85%'),
 (21.65, 22.85, 'sucrose', (540, 215), 'Sucrose', 'C_12_H_22_O_11_, about 10 to 21%'),
 (22.95, 24.35, 'glucose', (330, 205), 'Glucose', 'C_6_H_12_O_6_'),
 (23.5, 24.35, 'fructose', (740, 1315), 'Fructose', 'with glucose: about 0.3 to 3%'),
 (24.85, 26.85, 'potassium', (330, 215), 'Potassium', 'a mineral, in traces'),
 (25.75, 26.85, 'caffeic', (640, 1315), 'Caffeic acid', 'a plant antioxidant'),
]
def ss(a, b, x): x = min(1, max(0, (x-a)/(b-a))); return x*x*(3-2*x)
def back(p): p = min(1, max(0, p)); c = 1.5; return 1 + (c+1)*(p-1)**3 + c*(p-1)**2
def rich(d, xy, s, f, col, measure=False):
    """text with _subscript_ parts"""
    x, y = xy; small = f.font_variant(size=int(f.size*.68))
    for i, part in enumerate(s.split('_')):
        g = small if i % 2 else f
        if not measure: d.text((x, y + (f.size*.42 if i % 2 else 0)), part, font=g, fill=col)
        x += d.textlength(part, font=g)
    return x - xy[0]
def caps():
    text = [l.strip() for l in open(HERE+'/vo.txt') if l.strip()]; out = []
    for i, (l, at) in enumerate(zip(text, VO)):
        ws = json.load(open(f'{W}/vo{i+1}.json')); toks = l.split(); assert len(toks) == len(ws), (l, len(toks), len(ws))
        cl = [[]]
        for k, (tk, w) in enumerate(zip(toks, ws)):
            cl[-1].append((at+w[0], tk, at+w[0]+w[1]))
            if tk[-1] in '.,': cl.append([])
        for c in filter(None, cl):          # split each clause into even lines of at most ~22 characters
            tot = len(' '.join(w[1] for w in c)); m = math.ceil(tot/23); cur = []; acc = 0; done = 0
            for w in c:
                if cur and done < m-1 and acc+len(w[1])/2 > tot*(done+1)/m: out.append([cur[0][0], cur[-1][2]+.25, cur]); cur = []; done += 1
                cur.append(w); acc += len(w[1])+1
            out.append([cur[0][0], cur[-1][2]+.25, cur])
    for a, b in zip(out, out[1:]): a[1] = min(a[1], b[0]-.01)
    return out
CAPS = caps()
def shot_frame(shot, f):
    a, b = SHOTS[shot]; n = round((b-a)*FPS); f = max(0, min(n-1, f)); p = f'{FR}/{shot}_{f:04d}.png'
    if not os.path.exists(p):   # preview sets are sparse
        L = sorted(glob.glob(f'{FR}/{shot}_????.png')); p = min(L, key=lambda q: abs(int(q[-8:-4])-f))
    im = Image.open(p).convert('RGB').resize((X, Y), Image.LANCZOS)
    if im.size: im = im.filter(ImageFilter.UnsharpMask(2.2, 55, 2))
    return im, json.load(open(p[:-4]+'.json'))
def base(i):
    t = i/FPS
    for s, (a, b) in SHOTS.items():
        if round(a*FPS) <= i < round(b*FPS): break
    im, an = shot_frame(s, i-round(a*FPS))
    k = i-round(a*FPS)
    if s in ('cells', 'inside') and k < 6:      # going deeper: old frame keeps zooming while the new world opens
        prev = list(SHOTS)[list(SHOTS).index(s)-1]; o, _ = shot_frame(prev, 9999); z = 1 + .10*(k+1); w, h = X/z, Y/z
        o = o.resize((X, Y), Image.BICUBIC, box=((X-w)/2, (Y-h)/2, (X+w)/2, (Y+h)/2)); im = Image.blend(o, im, ss(-1, 6, k))
    return t, im, an
def pill(im, box, r, alpha):
    lay = Image.new('L', im.size, 0); ImageDraw.Draw(lay).rounded_rectangle(box, r, fill=255)
    sh = lay.filter(ImageFilter.GaussianBlur(16)); im.paste(Image.new('RGB', im.size, (20, 30, 5)), (0, 6), sh.point(lambda v: int(v*.30*alpha)))
    im.paste(Image.new('RGB', im.size, (255, 253, 244)), (0, 0), lay.point(lambda v: int(v*.96*alpha)))
def frame(i):
    t, im, an = base(i); a = np.asarray(im, np.float32)/255
    a = np.clip((a-.5)*1.06+.5, 0, 1); im = Image.fromarray((a*255+.5).astype('uint8')); d = ImageDraw.Draw(im)
    dark, green = (30, 45, 12), (62, 110, 20)
    for t0, t1, key, (cx, ty), ti, su in LABELS:
        if not t0 <= t < t1: continue
        p = (t-t0)/.33; al = min(1, p*2)*min(1, (t1-t)/.16); pp = back(p); f1, f2 = F(600, 58), F(500, 37)
        w = max(rich(d, (0, 0), ti, f1, 0, True), rich(d, (0, 0), su, f2, 0, True) if su else 0) + 72; h = 146 if su else 98
        cx = min(max(cx, 60+w/2), X-60-w/2)
        ax, ay = an[key][0]*X, (1-an[key][1])*Y; inside = 20 < ax < X-20 and 20 < ay < Y-20
        lay = im.copy(); dl = ImageDraw.Draw(lay); y0 = ty + (1-pp)*34; bx = (cx-w/2, y0, cx+w/2, y0+h)
        if inside:
            sy = bx[3]-4 if ay > bx[3] else bx[1]+4; sx = min(max(ax, bx[0]+60), bx[2]-60); q = ss(0, 1, (t-t0)/.4); ex, ey = sx+(ax-sx)*q, sy+(ay-sy)*q
            dl.line([(sx, sy), (ex, ey)], fill=(255, 253, 244), width=7)
            r = 15*ss(.6, 1.2, p) ; dl.ellipse((ax-r, ay-r, ax+r, ay+r), fill=(255, 253, 244)); r *= .55; dl.ellipse((ax-r, ay-r, ax+r, ay+r), fill=green)
        pill(lay, bx, 38, 1); dl = ImageDraw.Draw(lay)
        x1 = cx - rich(dl, (0, 0), ti, f1, 0, True)/2; rich(dl, (x1, y0+14), ti, f1, green)
        if su: x2 = cx - rich(dl, (0, 0), su, f2, 0, True)/2; rich(dl, (x2, y0+82), su, f2, dark)
        im = Image.blend(im, lay, al); d = ImageDraw.Draw(im)
    if 20.1 < t < 26.9:
        s = 'Enlarged model, not to scale'; f = F(500, 32); d.text((X/2-d.textlength(s, font=f)/2, 1602), s, font=f, fill=(90, 58, 0))
    if t >= 28.55:
        al = ss(28.55, 28.85, t); lay = im.copy(); f1, f2 = F(600, 100), F(500, 46); dy = (1-back((t-28.55)/.45))*40; dl = ImageDraw.Draw(lay)
        s1, s2 = 'Sugarcane juice', 'Enjoy a small glass. It is still sugar.'; w = dl.textlength(s2, font=f2)+90
        pill(lay, (X/2-w/2, 250+dy, X/2+w/2, 480+dy), 48, 1); dl = ImageDraw.Draw(lay)
        dl.text((X/2-dl.textlength(s1, font=f1)/2, 268+dy), s1, font=f1, fill=green); dl.text((X/2-dl.textlength(s2, font=f2)/2, 392+dy), s2, font=f2, fill=dark); im = Image.blend(im, lay, al); d = ImageDraw.Draw(im)
    for c0, c1, ws in CAPS:
        if c0-.04 <= t < c1:
            f = F(600, 70); s = ' '.join(w[1] for w in ws); L = d.textlength(s, font=f); x = X/2-L/2; y = 1495
            sh = Image.new('L', im.size, 0); ImageDraw.Draw(sh).text((x, y+4), s, font=f, fill=255, stroke_width=12, stroke_fill=255); im.paste((14, 22, 4), (0, 0), sh.filter(ImageFilter.GaussianBlur(9)).point(lambda v: int(v*.62))); d = ImageDraw.Draw(im)
            for w0, w, _ in ws:
                on = t >= w0-.04; d.text((x, y), w, font=f, fill=(255, 232, 92) if on and t < w0+.45 and w0 == max(q[0] for q in ws if q[0]-.04 <= t) else (255, 255, 255), stroke_width=6, stroke_fill=(24, 36, 8)); x += d.textlength(w+' ', font=f)
    return np.asarray(im).tobytes()
if __name__ == '__main__':
    if '--sheet' in sys.argv:
        k = sys.argv.index('--sheet'); ts = [float(x) for x in sys.argv[k+2].split(',')]
        with ProcessPoolExecutor(3) as ex: R = list(ex.map(frame, [int(round(x*FPS)) for x in ts]))
        th = [Image.frombytes('RGB', (X, Y), r).resize((360, 640), Image.LANCZOS) for r in R]; c = 7; sh = Image.new('RGB', (c*360, math.ceil(len(th)/c)*640))
        for i, q in enumerate(th): sh.paste(q, (i % c*360, i//c*640))
        sh.save(sys.argv[k+1], quality=90); sys.exit()
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{X}x{Y}', '-r', str(FPS), '-i', '-', '-i', MIX, '-t', '30', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,noise=alls=3:allf=t', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', OUT], stdin=subprocess.PIPE)
    with ProcessPoolExecutor(4) as ex:
        for a in range(0, NF, 48):
            for r in ex.map(frame, range(a, min(NF, a+48))): p.stdin.write(r)
    p.stdin.close(); p.wait(); print('done', p.returncode)
