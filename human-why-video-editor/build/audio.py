"""Build the audio stems for project-1: voiceover (from the storyboard EDL), synthesized SFX and a lo-fi music bed.
Usage: python3 build/audio.py <a-roll dir> <captions.json> <out dir>
Mixing and -14 LUFS normalisation happen afterwards in ffmpeg (build/mix.sh)."""
import json, sys, wave
from pathlib import Path
import numpy as np

SR = 48000
DUR = 30.0
N = int(SR * DUR)
rng = np.random.default_rng(7)
aroll, caps_path, out = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
out.mkdir(parents=True, exist_ok=True)


def read_wav(p):
    with wave.open(str(p)) as w:
        sr, ch, n = w.getframerate(), w.getnchannels(), w.getnframes()
        x = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32) / 32768
    x = x.reshape(-1, ch).mean(axis=1)
    if sr != SR:  # linear resample
        x = np.interp(np.arange(int(len(x) * SR / sr)) * sr / SR, np.arange(len(x)), x)
    return x


def write_wav(p, x):
    x = np.clip(x, -1, 1)
    with wave.open(str(p), "w") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype(np.int16).tobytes())


def place(buf, clip, at, gain_db=0.0):
    i = int(at * SR)
    if i >= len(buf):
        return
    clip = clip[: len(buf) - i] * 10 ** (gain_db / 20)
    buf[i : i + len(clip)] += clip


def env(n, attack=0.002, decay=0.1):
    t = np.arange(n) / SR
    return np.minimum(1, t / attack) * np.exp(-t / decay)


def fade(x, ms=8):
    k = int(SR * ms / 1000)
    x = x.copy(); x[:k] *= np.linspace(0, 1, k); x[-k:] *= np.linspace(1, 0, k)
    return x


def lowpass(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.empty_like(x); acc = 0.0
    for i, v in enumerate(x):  # one-pole
        acc = (1 - a) * v + a * acc; y[i] = acc
    return y


def bandnoise(n, lo, hi):
    spec = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    spec[(f < lo) | (f > hi)] = 0
    y = np.fft.irfft(spec, n)
    return y / (np.abs(y).max() + 1e-9)


# ---------- SFX palette ----------
def s_pop(f=900):
    n = int(0.09 * SR); t = np.arange(n) / SR
    return np.sin(2 * np.pi * (f + 900 * np.exp(-t / 0.01)) * t) * env(n, 0.001, 0.025)

def s_thud():
    n = int(0.45 * SR); t = np.arange(n) / SR
    body = np.sin(2 * np.pi * (48 + 90 * np.exp(-t / 0.04)) * t) * env(n, 0.001, 0.16)
    click = bandnoise(n, 800, 4000) * env(n, 0.0005, 0.012) * 0.5
    return body + click

def s_click():
    n = int(0.05 * SR)
    return bandnoise(n, 1500, 7000) * env(n, 0.0005, 0.006) + s_pop(1600)[:n] * 0.4

def s_whoosh(d=0.35, rise=False):
    n = int(d * SR); t = np.arange(n) / SR
    shape = (t / d) ** 2 if rise else np.sin(np.pi * t / d) ** 2
    return bandnoise(n, 400, 5000) * shape * 0.8

def s_tick():
    n = int(0.03 * SR)
    return bandnoise(n, 3000, 9000) * env(n, 0.0003, 0.004)

def s_clink(f=2600):
    n = int(0.35 * SR); t = np.arange(n) / SR
    return sum(np.sin(2 * np.pi * f * m * t) * a for m, a in [(1, 1), (2.76, 0.5), (5.4, 0.25)]) * env(n, 0.0005, 0.07) * 0.5

def s_pluck_up():
    n = int(0.5 * SR); t = np.arange(n) / SR
    f = 330 * (1 + 0.6 * t / 0.5)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.3 * np.sin(4 * np.pi * np.cumsum(f) / SR)) * env(n, 0.003, 0.2)

def s_scratch():
    n = int(0.35 * SR); t = np.arange(n) / SR
    return bandnoise(n, 1200, 6000) * (0.6 + 0.4 * np.sin(2 * np.pi * 28 * t)) * np.sin(np.pi * t / 0.35) * 0.6

def s_chime():
    n = int(1.4 * SR); t = np.arange(n) / SR
    notes = [880, 1108.7, 1318.5]
    return sum(np.sin(2 * np.pi * f * t) * env(n, 0.002, 0.5) * (0.6 ** i) for i, f in enumerate(notes)) * 0.5

def s_crash():
    n = int(0.6 * SR)
    y = bandnoise(n, 300, 6000) * env(n, 0.001, 0.12) * 0.6
    for k in range(7):
        clink = s_clink(2000 + 300 * k)
        i = int(rng.uniform(0, 0.25) * SR); y[i : i + len(clink)] += clink[: n - i] * 0.6
    return y


sfx = np.zeros(N)
caps = json.loads(caps_path.read_text())
for w in caps["words"]:  # a soft pop on every caption word
    place(sfx, s_pop(1100 if w["key"] else 850), w["start"], -14 if w["key"] else -21)

CUES = [
    # B1
    (0.0, s_thud(), -1), (1.6, s_whoosh(0.4), -10), (1.8, s_pop(700), -6), (2.4, s_click(), -6),
    # B2
    (3.38, s_whoosh(0.3), -6), *[(3.6 + i * 0.085, s_tick(), -14) for i in range(20)], (5.3, s_pop(1300), -6), (6.6, s_thud(), -3),
    # B3
    (7.68, s_whoosh(0.3), -6), (7.7, s_pop(600), -6), (7.85, s_pop(750), -6), (9.3, s_pluck_up(), -4),
    # B4
    (11.08, s_whoosh(0.3), -6), (11.2, s_pop(500), -8),
    *[(ct, s_clink(2600), -6) for ct in [12.9, 13.6, 14.2, 14.6, 14.95, 15.25]],
    *[(ct + 0.45, s_clink(1800), -12) for ct in [12.9, 13.6, 14.2, 14.6, 14.95, 15.25]],
    (15.45, s_crash(), -4),
    # B5
    (16.03, s_whoosh(0.3), -6), (16.25, s_scratch(), -6), (17.0, s_whoosh(0.45), -8), (18.5, s_thud(), -3),
    (20.2, s_whoosh(0.45), -8), (20.45, s_pop(900), -6),
    # B6
    (21.6, s_whoosh(0.7, rise=True), -8), (22.3, s_pop(500), -8), *[(22.9 + i * 0.17 + 0.5, s_clink(3000 + 60 * i), -16) for i in range(16)],
    (24.8, s_chime(), -6), (25.6, s_pop(350), -10),
    # B7
    (26.38, s_whoosh(1.6, rise=True), -10), (28.0, s_thud(), -4), (28.02, s_pop(1200), -8), (29.4, s_chime(), -6),
]
for at, clip, g in CUES:
    place(sfx, fade(clip, 3), at, g)

# ---------- voiceover from the storyboard EDL ----------
EDL = [("n1", 0.00, 3.18, 0.10), ("n1", 7.18, 11.19, 3.50), ("n2", 0.00, 3.18, 7.80), ("n4", 0.00, 4.68, 11.25),
       ("n6", 0.00, 5.95, 16.20), ("n8", 0.00, 3.89, 22.40), ("n7", 4.18, 7.32, 26.55)]
vo = np.zeros(N)
for name, a, b, at in EDL:
    x = read_wav(aroll / f"{name}.wav")
    place(vo, fade(x[int(a * SR) : int(b * SR)], 10), at)

# ---------- lo-fi music bed: Am F C G, 100 bpm, one chord per bar ----------
BEAT = 0.6
CHORDS = [[220.0, 261.6, 329.6], [174.6, 220.0, 261.6], [196.0, 261.6, 329.6], [196.0, 246.9, 293.7]]
music = np.zeros(N)
t_all = np.arange(N) / SR
bar = 4 * BEAT
for k in range(int(DUR / bar) + 1):
    ch = CHORDS[k % 4]; n = int(bar * SR); t = np.arange(n) / SR
    pad = sum(np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 1.003 * t) for f in ch)
    pad *= np.minimum(1, t / 0.25) * np.minimum(1, (bar - t) / 0.3) * 0.12
    bass = np.sin(2 * np.pi * ch[0] / 2 * t) * env(n, 0.005, 0.9) * 0.35
    place(music, pad + bass, k * bar)
for b in range(int(DUR / BEAT)):
    n = int(0.25 * SR); t = np.arange(n) / SR
    if b % 2 == 0:
        place(music, np.sin(2 * np.pi * (50 + 70 * np.exp(-t / 0.03)) * t) * env(n, 0.001, 0.09) * 0.6, b * BEAT)
    place(music, s_tick() * 0.25, b * BEAT + BEAT / 2)
music = lowpass(music, 2200)
music *= np.minimum(1, t_all / 0.5) * np.minimum(1, (DUR - t_all) / 1.2)  # fade in/out

for name, x in [("vo", vo), ("sfx", sfx), ("music", music)]:
    write_wav(out / f"{name}.wav", x / max(1.0, np.abs(x).max()))
print("stems written to", out)
