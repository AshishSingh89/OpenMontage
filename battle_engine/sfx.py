"""Synthesised sound effects for a battle scenario. Reads engine cues (CUES=... from engine.mjs) and the
scenario's audio.sfx.track, writes a stereo wav. Usage: python3 sfx.py <scenario.json> <cues.json> <out.wav>"""
import json, sys, wave
import numpy as np

SR = 44100
scn = json.load(open(sys.argv[1])); c = json.load(open(sys.argv[2])); out = sys.argv[3]
DUR = scn["meta"]["duration"]; A = scn["audio"]["sfx"]
L = np.zeros(int(DUR * SR) + SR); R = np.zeros_like(L)
rng = np.random.default_rng(A.get("seed", 7))

def lp(x, fc):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= 1 / (1 + (f / fc) ** 4); return np.fft.irfft(X, len(x))
def bp(x, f0, f1):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= (f >= f0) & (f <= f1); return np.fft.irfft(X, len(x))
def put(t, sig, g=1, pan=0.0):
    i = int(t * SR)
    if i < 0 or i >= len(L): return
    n = min(len(sig), len(L) - i); L[i:i + n] += sig[:n] * g * np.sqrt((1 - pan) / 2); R[i:i + n] += sig[:n] * g * np.sqrt((1 + pan) / 2)
def tt(d): return np.arange(int(d * SR)) / SR
noise = lambda d: rng.standard_normal(int(d * SR))

def whoosh(d=0.28):
    t = tt(d); return bp(noise(d), 1500, 6000) * np.sin(np.pi * t / d) ** 2
def thock():
    t = tt(0.09); return (np.sin(2 * np.pi * (260 - 1200 * t) * t) * np.exp(-t / 0.02)) * 0.8 + bp(noise(0.09), 2000, 7000) * np.exp(-t / 0.01) * 0.5
def twang(f=190, d=0.5):
    t = tt(d); return np.sin(2 * np.pi * f * t * (1 + 0.03 * np.exp(-t / 0.05))) * np.exp(-t / 0.14) + 0.5 * np.sin(2 * np.pi * f * 2.01 * t) * np.exp(-t / 0.08) + bp(noise(d), 1800, 5000) * np.exp(-t / 0.02) * 0.4
def clang(f=900, d=1.2):
    t = tt(d); s = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / dc) for r, a, dc in [(1, 1, .4), (2.76, .7, .25), (5.4, .5, .15), (8.9, .3, .08)]); return s * 0.5 + bp(noise(d), 3000, 9000) * np.exp(-t / 0.02) * 0.5
def boom(d=1.8):
    t = tt(d); return np.sin(2 * np.pi * (48 + 90 * np.exp(-t / 0.09)) * t) * np.exp(-t / 0.5) + lp(noise(d), 400) * np.exp(-t / 0.25) * 1.2 + bp(noise(d), 1500, 8000) * np.exp(-t / 0.03) * 0.6
def conch(f, d=3.2):
    t = tt(d); vib = 1 + 0.006 * np.sin(2 * np.pi * 5 * t); ph = 2 * np.pi * np.cumsum(f * vib) / SR
    s = sum(a * np.sin(ph * h) for h, a in [(1, 1), (2, .55), (3, .4), (4, .25), (5, .15)])
    e = np.minimum(t / 0.35, 1) * np.where(t < d - 1.2, 1, np.exp(-(t - (d - 1.2)) / 0.5))
    return (s + 0.15 * bp(noise(d), f, f * 6) * 5) * e * 0.5
def horn(f, d=3.0):
    t = tt(d); ph = 2 * np.pi * np.cumsum(f * (1 - 0.04 * np.exp(-t / 0.4))) / SR; s = sum(a * np.sin(ph * h) for h, a in [(1, 1), (2, .7), (3, .5), (4, .35), (5, .2)])
    return s * np.minimum(t / 0.5, 1) * np.exp(-np.maximum(t - 1.5, 0) / 0.6) * 0.45
def bell(f=220, d=4.0):
    t = tt(d); return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / dc) for r, a, dc in [(0.5, .6, 2.5), (1, 1, 2), (2.4, .5, 1.2), (3.0, .3, .8), (4.1, .2, .4)]) * 0.5
def pop():
    t = tt(0.05); return np.sin(2 * np.pi * (700 + 500 * t * 20) * t) * np.exp(-t / 0.012) * 0.5

def swell(t0, t1, g):
    d = t1 - t0; n = bp(noise(d), 150, 1200) * (0.6 + 0.4 * np.sin(2 * np.pi * rng.uniform(2, 4) * tt(d)))
    e = np.minimum(tt(d) / 1.5, 1) * np.minimum((d - tt(d)) / 1.5, 1).clip(0); put(t0, n * e, g)

def op_arrows():
    for t0, t1, x, src, fat in c["arrows"]:
        pan = (x - 0.5) * 0.8; put(t0, whoosh(0.3), 0.05, pan)
        if fat:
            tp = tt(0.25); put(t1 - 0.05, bp(noise(0.25), 3500, 10000) * np.exp(-tp / 0.05) + np.sin(2 * np.pi * 2400 * tp) * np.exp(-tp / 0.08) * 0.6, 0.14, pan)
        else: put(t1, thock(), 0.07, pan)
def op_rally():
    for t0, te, kind, side in c["rally"]:
        pan = -0.3 if side == 0 else 0.3; put(t0, whoosh(0.4), 0.13, pan)
        if kind == 0: put(t0 + 0.36, clang(900 + rng.uniform(-90, 90), 0.8), 0.16, -pan)
        elif kind == 1: put(te, thock(), 0.2, -pan)
def op_booms():
    for b in c["booms"]:
        pb = rng.uniform(-.6, .6); put(b, boom(0.7), 0.05, pb); put(b, bp(noise(0.4), 600, 6000) * np.exp(-tt(0.4) / 0.1), 0.10, pb)
def op_deaths():
    bins = {}
    for d in c["deaths"]:
        k = round(d * 8) / 8; bins[k] = bins.get(k, 0) + 1
    for b, n in bins.items(): put(b, pop(), min(0.07 * np.sqrt(n), 0.25), rng.uniform(-.6, .6))
LIB = __import__("pathlib").Path(__file__).resolve().parents[1] / "sfx_library" / "battle"
def lib(kind):
    """a supplied sound for this kind (impact, slash, death): sfx_library/battle/<kind>*.wav, picked at random; None if there is none"""
    fs = sorted(LIB.glob(kind + "*.wav")) if LIB.exists() else []
    if not fs: return None
    w = wave.open(str(fs[rng.integers(len(fs))])); n = w.getnframes(); x = np.frombuffer(w.readframes(n), "<i2").astype(float) / 32768; ch = w.getnchannels(); sr = w.getframerate()
    x = x.reshape(-1, ch).mean(1) if ch > 1 else x
    return np.interp(np.arange(int(len(x) * SR / sr)) / SR * sr, np.arange(len(x)), x) if sr != SR else x
def play(kind, t, g, pan=0.0):
    x = lib(kind)
    if x is None:   # nothing supplied yet: a synthesised stand-in
        def add(a, b): n = max(len(a), len(b)); return np.pad(a, (0, n - len(a))) + np.pad(b, (0, n - len(b)))
        x = {"impact": lambda: add(boom(0.9) * 0.8, bp(noise(0.4), 500, 5000) * np.exp(-tt(0.4) / 0.08) * 0.8), "slash": lambda: add(whoosh(0.35) * 1.6, clang(1400, 0.6) * 0.4), "death": lambda: add(boom(1.6) * 0.7, bell(110, 1.6) * 0.3)}[kind]()
    put(t, x / (np.max(np.abs(x)) + 1e-9), g, pan)
def op_strikes():
    kinds = {"slam": ["impact"], "parry": ["slash"], "spear": ["slash", "impact"], "smite": ["impact"], "ricochet": ["slash"], "crit": ["impact"],
             "smash": ["impact", "impact"], "cleave": ["slash", "impact"], "thunder": ["impact", "slash"]}   # Day 2 kinds; heavy ones layer two takes
    for t0, imp in c.get("strikes", []):
        for k in kinds.get(imp, ["impact"]): play(k, t0, 0.55 if k == "impact" else 0.5)
    for t0 in c.get("falls", []): play("death", t0 + 0.1, 0.6)
def op_duels():
    for D in c["duels"]:
        put(D["t0"] - 1.1, boom(1.6), 0.5); put(D["t0"] - 0.3, whoosh(0.7) * np.linspace(0.2, 1, int(0.7 * SR)), 0.25)
        for t0, te, kind, ch, who, sty in D["segs"]:
            pan = -0.3 if who == "A" else 0.3
            put(t0, twang(190 if who == "A" else 230), 0.28, pan); put(t0 + 0.02, whoosh(max(te - t0, 0.1)), 0.14, pan)
            fl = max(te - t0, 0.3)
            if sty == "wind": put(t0, lp(noise(fl), 900) * np.sin(np.pi * tt(fl) / fl) * 2.5, 0.30, pan)
            elif sty == "fire": put(t0, bp(noise(fl), 600, 5000) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 40 * tt(fl)))) * np.sin(np.pi * tt(fl) / fl), 0.22, pan)
            elif sty == "lightning": put(t0, bp(noise(0.35), 1000, 9000) * np.exp(-tt(0.35) / 0.06) * 2 + np.sin(2 * np.pi * 120 * tt(0.35)) * np.exp(-tt(0.35) / 0.1) * 0.5, 0.4, pan)
            elif sty == "beam": tb = tt(1.0); put(t0, np.sin(2 * np.pi * np.cumsum(180 + 700 * tb) / SR) * np.sin(np.pi * tb) * 0.6 + bp(noise(1.0), 200, 3000) * np.sin(np.pi * tb) * 0.4, 0.35, pan)
            elif sty == "ring": tr = tt(fl); put(t0, np.sin(2 * np.pi * 680 * tr) * (0.5 + 0.5 * np.sin(2 * np.pi * 28 * tr)) * np.sin(np.pi * tr / fl) * 0.5, 0.3, pan)
            elif sty == "spear": put(t0, boom(0.9) * 0.6, 0.3, pan); put(t0, whoosh(0.6) * 1.2, 0.3, pan)
            elif sty == "rain":
                for i in range(7): put(t0 + 0.35 + i * 0.08, thock(), 0.12, pan)
            elif sty == "triple": put(t0 + 0.04, twang(220), 0.2, pan); put(t0 + 0.08, twang(260), 0.2, pan)
            if ch: put(t0 - 0.7, np.sin(2 * np.pi * (300 + 500 * tt(0.7) / 0.7 * tt(0.7) / 0.7 * 300) * tt(0.7)) * np.linspace(0, 1, int(0.7 * SR)) * 0.4, 0.25)
        for te, typ, big in D["events"]:
            if typ == "parry": put(te, clang(850 + rng.uniform(-80, 80)), 0.35)
            elif typ == "spark": put(te, thock(), 0.4)
            elif typ == "crit": put(te, boom(2.2), 0.9); put(te, clang(520, 1.5), 0.3)
            elif typ == "flagcut": put(te, whoosh(0.4), 0.4); put(te + 0.25, boom(1.0), 0.3)
        put(D["t1"] - 0.4, whoosh(0.6) * np.linspace(1, 0.2, int(0.6 * SR)), 0.2)

def tref(v): return c["T"][int(v[1])] if isinstance(v, str) else v   # "T0", "T1" = the engine's toll times

for it in A["track"]:
    op = it["op"]
    if op in ("arrows", "rally", "booms", "deaths", "duels", "strikes"): globals()["op_" + op]()
    elif op == "conch": put(it["t"], conch(it["f"], it.get("d", 3.2)), it["g"], it.get("pan", 0))
    elif op == "boom": put(tref(it["t"]), boom(it.get("d", 1.8)), it["g"], it.get("pan", 0))
    elif op == "bell": put(tref(it["t"]), bell(it["f"], it.get("d", 4.0)), it["g"], it.get("pan", 0))
    elif op == "horn": put(it["t"], horn(it["f"], it.get("d", 3.0)), it["g"], it.get("pan", 0))
    elif op == "swell": swell(it["t0"], it["t1"], it["g"])
    else: raise SystemExit("unknown sfx op: " + op)

M = np.stack([L, R], 1)[:int(DUR * SR)]; M = np.tanh(M * 1.4) / np.tanh(1.4)
M[:SR] *= np.linspace(0, 1, SR)[:, None]; M[-int(2 * SR):] *= np.linspace(1, 0, int(2 * SR))[:, None]
M = M / np.max(np.abs(M)) * 0.89 * A.get("gain", 0.75)
w = wave.open(out, "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((M * 32767).astype("<i2").tobytes()); w.close(); print("sfx ok", out)
