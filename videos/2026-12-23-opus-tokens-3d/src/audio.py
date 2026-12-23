"""Soundtrack: Brian voice-over + synthesised music and effects. usage: audio.py out.wav"""
import numpy as np, subprocess, sys, json
from scipy.signal import butter, sosfilt, fftconvolve
from timing import SHOTS, VO, W, at
OUT = sys.argv[1]
SR = 48000; D = 28.0; n = int(SR * D); rng = np.random.default_rng(3)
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
# ---------------- music: 104 bpm, A minor, low pulse and plucks
mus = np.zeros((2, n)); B = 60/104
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
CH = [(33, [57, 60, 64]), (29, [57, 60, 65]), (36, [55, 60, 64]), (31, [55, 59, 62])]
for bar in range(13):
    r, tri = CH[bar % 4]; t0 = bar*4*B
    if t0 > 27: break
    put(mus, pad(tri, 4*B+.4), t0, .15); no = tri+[tri[0]+12]
    for i in range(8):
        put(mus, bass(r+12*(i % 4 == 3), B*.48), t0+i*B/2, .20)
        if i % 2 or bar % 2: put(mus, marimba(no[(i*3) % 4]+12, .7), t0+i*B/2, .08, .5*np.sin(i*2))
        t = t_(.05); put(mus, filt(rng.normal(size=len(t)), 7000)*np.exp(-t*90), t0+i*B/2+B/4, .03, .3)
    for b in (0, 2): t = t_(.28); put(mus, np.sin(2*np.pi*(46*t+6*(1-np.exp(-t*30))))*np.exp(-t*14), t0+b*B, .36)
ir = rng.normal(size=(2, int(SR*1.4)))*np.exp(-t_(1.4)*4.2); ir = np.stack([filt(c, 300, 6000) for c in ir]); ir /= np.sqrt((ir**2).sum(1))[:, None]
mus = mus+.2*np.stack([fftconvolve(mus[c], ir[c])[:n] for c in (0, 1)])
# ---------------- effects, at the picture's own times
fx = np.zeros((2, n))
def swish(d, f0, f1):
    t = t_(d); x = rng.normal(size=len(t)); out = np.zeros(len(t)); K = 10
    for k in range(K):
        c = f0*(f1/f0)**((k+.5)/K); w = np.exp(-((t/d - (k+.5)/K)*K/1.3)**2); out += filt(x, c*.6, c*1.5)*w
    return out*np.sin(np.pi*t/d)**1.5
def plop(f=520, g=1):
    t = t_(.28); return g*np.sin(2*np.pi*(f*t + 1500*t*t*np.exp(-t*4)))*np.exp(-t*17)*np.minimum(1, t*500)
def clack(g=1):
    t = t_(.05); f = rng.uniform(700, 2100); return g*(np.sin(2*np.pi*f*t)+.5*np.sin(2*np.pi*f*2.3*t))*np.exp(-t*110)
def boom(f, d, g): t = t_(d); return g*(np.sin(2*np.pi*(f*t+7*(1-np.exp(-t*22))))*np.exp(-t*4.5)+.35*filt(rng.normal(size=len(t)), 200, 3000)*np.exp(-t*16))
for _ in range(330): put(fx, clack(rng.uniform(.03, .15)), min(3.7, abs(rng.normal(0, 1.35))), 1, rng.uniform(-.8, .8))
put(fx, swish(.5, 300, 3000), 3.55, .3); put(fx, marimba(88, 1.6), 4.0, .22); put(fx, swish(.6, 2500, 300), 5.9, .15)
T = 8.6+1.75; put(fx, swish(.45, 300, 4500), T-.42, .35); put(fx, boom(48, 1.4, 1), T, .9)
for _ in range(110): put(fx, clack(rng.uniform(.03, .14)), T+.08+abs(rng.normal(0, .5)), 1, rng.uniform(-.9, .9))
P = 13.2; t = t_(2.1); put(fx, np.tanh(np.sin(2*np.pi*(52*t+9*t*t))+.4*np.sin(2*np.pi*(104*t+18*t*t)))*np.minimum(1, t/.2)*np.minimum(1, (t[-1]-t)/.05), P+1.2, .09)
for _ in range(120): put(fx, clack(rng.uniform(.03, .16)), P+rng.uniform(2.5, 3.25), 1, rng.uniform(-.4, .4))
put(fx, boom(42, 1.5, 1), P+3.25, .95); t = t_(.9); put(fx, filt(rng.normal(size=len(t)), 2500, 9000)*np.exp(-t*4), P+3.6, .12)
for i in range(16): t = t_(.03); put(fx, np.sin(2*np.pi*(1500-i*45)*t)*np.exp(-t*160), 18.7+1.0+i*.055, .22)
for i in range(6): put(fx, plop(300+i*70), 21.25 if i == 0 else 21.2+.55+(i-1)*.24+.24, .28); 
put(fx, swish(.5, 300, 3000), 24.35, .28)
for k, m in enumerate((69, 76, 81)): put(fx, marimba(m+12, 1.6), 24.75+k*.16, .15)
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
for k, (a, b) in SHOTS.items():
    s = slice(int(a*SR), int(b*SR)); print(f'{k:>6} voice {rms(vo[:, s]):6.1f}  music {rms((mus*.62*duck)[:, s]):6.1f}  fx {rms(fx[:, s]*.62):6.1f}')
