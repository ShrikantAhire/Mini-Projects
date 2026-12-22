"""Soundtrack: Brian voice-over + synthesised music and effects. usage: audio.py workdir out.wav"""
import numpy as np, subprocess, sys, json
from scipy.signal import butter, sosfilt, fftconvolve
W, OUT = sys.argv[1:3]
SR = 48000; D = 30.0; n = int(SR * D); rng = np.random.default_rng(3)
VO = [0.4, 3.3, 7.3, 11.2, 15.95, 17.9, 27.2]
t_ = lambda d: np.arange(int(SR * d)) / SR
def filt(x, lo=None, hi=None, o=2):
    if lo and hi: s = butter(o, [lo, hi], 'band', fs=SR, output='sos')
    elif lo: s = butter(o, lo, 'high', fs=SR, output='sos')
    else: s = butter(o, hi, 'low', fs=SR, output='sos')
    return sosfilt(s, x)
def put(b, x, at, g=1, pan=0):
    i = int(at * SR)
    if i >= n: return
    x = x[:n - i]
    b[0, i:i + len(x)] += x * g * np.cos((pan + 1) * np.pi / 4) * 1.414
    b[1, i:i + len(x)] += x * g * np.sin((pan + 1) * np.pi / 4) * 1.414
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
# ---------------- music: 96 bpm, D major pentatonic, marimba + plucks + soft bass + shaker
mus = np.zeros((2, n)); B = 60 / 96
def marimba(m, d=1.1):
    t = t_(d); f = hz(m)
    return (np.sin(2*np.pi*f*t)*np.exp(-t*5) + .35*np.sin(2*np.pi*f*3.93*t)*np.exp(-t*16) + .1*np.sin(2*np.pi*f*9.2*t)*np.exp(-t*40)) * np.minimum(1, t*600)
def bass(m, d):
    t = t_(d); f = hz(m)
    return np.tanh(1.4*(np.sin(2*np.pi*f*t) + .3*np.sin(4*np.pi*f*t))) * np.minimum(1, t*90) * np.exp(-t*2.2) * np.minimum(1, (d-t)*30)
def pad(ms, d):
    t = t_(d); x = 0
    for m in ms:
        for c in (-.06, .05): x = x + np.sin(2*np.pi*hz(m+c)*t + rng.uniform(0, 6)) + .25*np.sin(4*np.pi*hz(m+c)*t)
    return x * np.minimum(1, t/.5) * np.minimum(1, (d-t)/.6) / len(ms) / 2
CH = [(38, [62, 66, 69]), (43, [62, 67, 71]), (35, [62, 66, 71]), (45, [61, 64, 69])]
PAT = [0, 2, 1, 2, 3, 2, 1, 2]
for bar in range(12):
    r, tri = CH[bar % 4]; t0 = bar * 4 * B
    calm = 18.0 <= t0 + B < 26.5      # inside the drop: sparse and floating
    if t0 >= 27.4: break
    put(mus, pad(tri, 4*B + .5), t0, .17 if calm else .10)
    notes = tri + [tri[0] + 12]
    for i, k in enumerate(PAT):
        if calm and i % 2: continue
        put(mus, marimba(notes[k] + (12 if calm else 0)), t0 + i*B/2, .15 if i % 4 else .2, .35*np.sin(i*1.7))
    if not calm:
        for b, d in ((0, B*1.4), (1.5, B*.45), (2, B*1.2), (3.5, B*.4)): put(mus, bass(r, d), t0 + b*B, .22)
        for i in range(8):
            t = t_(.07); put(mus, filt(rng.normal(size=len(t)), 6000) * np.exp(-t*70), t0 + i*B/2, .05 if i % 2 else .028, .3)
        for b in (0, 2):
            t = t_(.25); put(mus, np.sin(2*np.pi*(50*t + 5*(1-np.exp(-t*30))))*np.exp(-t*16), t0 + b*B, .33)
for m, a in ((62, 0), (69, .02), (74, .05), (78, .09)): put(mus, marimba(m, 2.4), 28.75 + a, .2)
put(mus, pad([50, 62, 66, 69], 1.25), 28.75, .16)
ir = rng.normal(size=(2, int(SR*1.4))) * np.exp(-t_(1.4)*4.2); ir = np.stack([filt(c, 300, 6000) for c in ir]); ir /= np.sqrt((ir**2).sum(1))[:, None]
mus = mus + .22*np.stack([fftconvolve(mus[c], ir[c])[:n] for c in (0, 1)])
# ---------------- effects, tied to the picture's own timings
fx = np.zeros((2, n))
def env(x, a, r):
    t = np.arange(len(x))/SR; return x*np.minimum(1, t/a)*np.minimum(1, (t[-1]-t)/r)
def wind(d):
    x = filt(rng.normal(size=int(SR*d)), 250, 2400); t = t_(d)[:len(x)]; return env(x*(.6+.4*np.sin(t*2.1)), .4, .5)
def liquid(d, dens=60, lo=350, hi=1700, seed=0):
    """running juice: many small resonant bubbles over filtered noise"""
    g = np.random.default_rng(seed); N_ = int(SR*d); x = filt(g.normal(size=N_), 500, 4200)*.10
    for _ in range(int(dens*d)):
        dd = g.uniform(.02, .07); t = t_(dd); f = np.exp(g.uniform(np.log(lo), np.log(hi))); b = np.sin(2*np.pi*(f*t + f*2.2*t*t))*np.exp(-t*g.uniform(45, 90))*np.minimum(1, t*900)
        i = g.integers(0, max(1, N_-len(b))); x[i:i+len(b)] += b*g.uniform(.05, .3)
    return x
def swish(d, f0, f1):
    t = t_(d); x = rng.normal(size=len(t)); out = np.zeros(len(t)); K = 10
    for k in range(K):
        c = f0*(f1/f0)**((k+.5)/K); w = np.exp(-((t/d - (k+.5)/K)*K/1.3)**2); out += filt(x, c*.6, c*1.5)*w
    return out*np.sin(np.pi*t/d)**1.5
def plop(f=520, g=1):
    t = t_(.28); return g*np.sin(2*np.pi*(f*t + 1500*t*t*np.exp(-t*4)))*np.exp(-t*17)*np.minimum(1, t*500)
put(fx, wind(3.5), 0, .16)
# chop: blade contact is 0.8 s into the cut shot
put(fx, swish(.4, 900, 5000), 3.62, .35)
t = t_(.35); put(fx, np.sin(2*np.pi*(95*t+4*(1-np.exp(-t*40))))*np.exp(-t*20) + .6*filt(rng.normal(size=len(t)), 900, 5000)*np.exp(-t*60), 4.0, .75)
for i, f in enumerate((180, 150, 170)): t = t_(.16); put(fx, np.sin(2*np.pi*f*t)*np.exp(-t*32), 4.45+i*.17, .16, .4)
put(fx, swish(.7, 300, 2200), 6.75, .28)
for i in range(9): put(fx, plop(rng.uniform(300, 620)), 7.5 + i*.4 + rng.uniform(-.1, .1), .09, rng.uniform(-.6, .6))
# press: motor hum, fibre crackle, juice
t = t_(4.6); hum = np.tanh(np.sin(2*np.pi*48*t) + .5*np.sin(2*np.pi*96*t+.4) + .25*np.sin(2*np.pi*192*t))*(.8+.2*np.sin(2*np.pi*5.4*t)); put(fx, env(hum, .15, .3), 11.0, .10)
for _ in range(120): t = t_(.012); put(fx, filt(rng.normal(size=len(t)), 1200, 6500)*np.exp(-t*350), rng.uniform(11.1, 15.4), rng.uniform(.05, .28), rng.uniform(-.2, .7))
put(fx, env(liquid(4.3, 80, 300, 1300, 1), .7, .3), 11.3, .42, -.2)
put(fx, env(liquid(2.5, 120, 500, 2400, 2), .12, .25), 15.55, .48)
# drop: release and wobble, then the dive through the surface
put(fx, plop(620), 18.55, .5); put(fx, swish(1.0, 250, 2600), 19.0, .42)
t = t_(1.2); put(fx, np.sin(2*np.pi*(60*t+9*(1-np.exp(-t*9))))*np.exp(-t*4.5), 19.88, .42)
for at, m in ((20.25, 81), (21.77, 86), (22.91, 88), (23.54, 90), (24.95, 93), (26.12, 95)):
    t = t_(1.0); put(fx, (np.sin(2*np.pi*hz(m)*t)+.3*np.sin(2*np.pi*hz(m)*2.76*t)*np.exp(-t*9))*np.exp(-t*5.5)*np.minimum(1, t*400), at, .06)
put(fx, swish(.6, 400, 3000), 26.7, .26)
put(fx, env(liquid(1.35, 130, 380, 1700, 5), .1, .2), 27.0, .55)
for i, a in enumerate((27.35, 27.62, 28.1, 28.35)):
    t = t_(.4); f = (2900, 3500, 3150, 3800)[i]; put(fx, (np.sin(2*np.pi*f*t)+.6*np.sin(2*np.pi*f*1.52*t))*np.exp(-t*24), a, .05, .3)
# ---------------- voice
vo = np.zeros((2, n))
for i, at in enumerate(VO):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{W}/vo{i+1}.mp3', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True).stdout
    x = np.frombuffer(raw, np.float32).astype(float); x = filt(x, 80); put(vo, x*.95, at)
e = np.abs(vo[0]); k = int(SR*.18); e = np.convolve(np.minimum(1, e*9), np.ones(k)/k, 'same'); duck = 1 - .58*np.clip(e*2.2, 0, 1)
mix = vo*1.0 + mus*.62*duck + fx*.62*(1-.35*np.clip(e*2.2, 0, 1))
fade = np.ones(n); f = int(SR*.35); fade[-f:] = np.linspace(1, 0, f)**1.5; mix *= fade
mix = np.tanh(mix*.9)/.9
from scipy.io import wavfile
wavfile.write(W + '/raw.wav', SR, (np.clip(mix/np.abs(mix).max()*.9, -1, 1).T*32767).astype(np.int16))
p = subprocess.run(['ffmpeg', '-hide_banner', '-i', W+'/raw.wav', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=9:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
j = json.loads(p[p.rindex('{'):])
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', W+'/raw.wav', '-af', f"loudnorm=I=-14:TP=-1.5:LRA=9:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true", '-ar', str(SR), OUT])
rms = lambda x: 20*np.log10(np.sqrt((x**2).mean())+1e-9)
for a, b in ((0, 3.2), (3.2, 7.2), (7.2, 11), (11, 15.6), (15.6, 18), (18, 27), (27, 30)):
    s = slice(int(a*SR), int(b*SR)); print(f'{a:>5}-{b:<5} voice {rms(vo[:, s]):6.1f}  music {rms((mus*.62*duck)[:, s]):6.1f}  fx {rms(fx[:, s]*.62):6.1f}')
