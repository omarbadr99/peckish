"""Sound for the dish film. Every effect takes its time, side and strength from the numbers that move the picture (film.py).

Water and glass are short public-domain recordings (sounds/). Notes come from the FluidR3 sound bank (MIT) and the singing
glass from two public-domain recordings that ship with Sonic Pi. Air, pads and bass are made here. Key: D major."""
import sys, os, math, struct, subprocess, tempfile, argparse, functools
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve, resample
from scipy.ndimage import maximum_filter1d, minimum_filter1d
import film as f

SR = 48000; N = SR * 13; T_ = np.arange(N) / SR; TAU = 2 * math.pi
HERE = os.path.dirname(os.path.abspath(__file__)); BANK = '/usr/share/sounds/sf2/FluidR3_GM.sf2'; SINGING = '/usr/share/sonic-pi/samples/'
rng = np.random.RandomState(11)
BUS = {k: np.zeros((2, N)) for k in ('hit', 'drops', 'ticks', 'air', 'notes', 'pulse', 'pad', 'bass', 'glass')}
EFFECTS = ('hit', 'drops', 'ticks', 'air')
hz = lambda m: 440.0 * 2 ** ((m - 69) / 12)
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def m(s): return 12 * (int(s[-1]) + 1) + NOTE[s[0]] + ('#' in s)
def chord(s): return {m(n + '4') % 12 for n in s.split()}
D, E, A, FIVE = chord('D F# A'), chord('E G B D'), chord('A D E G'), chord('D E F# A B')
sos = lambda kind, fc, order=2: butter(order, fc, kind, fs=SR, output='sos')
def put(bus, x, t, pan=0.0, gain=1.0):
    if x.ndim == 1: a = (max(-1, min(1, pan)) + 1) * math.pi / 4; x = np.stack([x * math.cos(a), x * math.sin(a)])
    i = int(round(t * SR)); j = max(0, -i); n = min(x.shape[1] - j, N - i - j)
    if n > 0: BUS[bus][:, i + j:i + j + n] += gain * x[:, j:j + n]
def read(p): return np.frombuffer(subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
_cam = f.frame(192, 108)
def side(x, y, z, t):
    """Where a point sits on screen, -1 left to 1 right: used to place its sound."""
    f.camera(_cam.c0, t); c = _cam.c0; d = np.array([x, y, z]) - np.array(c.o[:]); return float(np.clip(np.dot(d, c.r[:]) / (np.dot(d, c.f[:]) * c.th * 16 / 9), -1, 1))

# ---- recordings --------------------------------------------------------------------------------------------------
CUT = dict(plop1=('bubbles-3.mp3', .093, .190), plop2=('bubbles-2.mp3', .054, .142), plop3=('bubbles-2.mp3', .170, .258), deep=('bubbles-5.mp3', .139, .302), round=('bubbles-5.mp3', .055, .131),
           blip1=('bubbles-3.mp3', .031, .092), blip2=('bubbles-5.mp3', .339, .398), blip3=('splash-4.mp3', .096, .125), splash=('swim-1.mp3', .238, .420), crown=('splash-1.mp3', .028, .090), touch=('foley-glass-touch.flac', 0, .47),
           **{f'tap{k}': (f'impactGlass_light_00{k}.mp3', 0, .2) for k in range(5)},
           **{f'drip{k}': (n + '.mp3', a, b) for k, (n, a, b) in enumerate((('pour-1', .003, .045), ('pour-1', .106, .143), ('pour-1', .298, .332), ('pour-1', .537, .560), ('drip-1', 1.114, 1.160), ('drip-1', 1.670, 1.720), ('drip-1', 2.226, 2.275), ('drip-1', 3.893, 3.945), ('drip-2', 1.562, 1.610), ('drip-4', .055, .150)))})   # one clean event each: file, from, to
@functools.lru_cache(None)
def raw(name): return sosfiltfilt(sos('highpass', 260), read(os.path.join(HERE, 'sounds', name)))
@functools.lru_cache(None)
def take(name):
    """A cut, faded at both ends, with the pitch it is strongest at."""
    file, a, b = CUT[name]; x = raw(file)[int(a * SR):int(b * SR)].copy(); i, o = int(.0015 * SR), int(len(x) * .3); x[:i] *= np.linspace(0, 1, i); x[-o:] *= np.cos(np.linspace(0, math.pi / 2, o)) ** 2; x /= np.abs(x).max()
    X = np.abs(np.fft.rfft(x, 1 << 17)); fr = np.fft.rfftfreq(1 << 17, 1 / SR); X[(fr < 250) | (fr > 7000)] = 0; return x, float(fr[np.argmax(X)])
def drop(name, t, speed=1.0, gain=1.0, pan=0.0, key=None, note=None, bus='drops'):
    """Place a recording at a playing speed. A key moves the speed to the nearest one that is in tune; a note sets it."""
    x, p = take(name)
    if key: c = np.array([hz(q) for q in range(20, 128) if q % 12 in key]); speed = c[np.argmin(np.abs(np.log(c / (p * speed))))] / p
    if note: speed = hz(m(note)) / p
    put(bus, resample(x, max(16, int(round(len(x) / speed)))), t, pan, gain)
def along(fn): g = np.arange(0, N, 240); return np.interp(np.arange(N), g, [fn(k / SR) for k in g])
def flow(file, level, pan, gain, speed=1.0):
    """Running water whose loudness follows the picture."""
    x = raw(file); x = resample(x, int(len(x) / speed)); x = x / np.sqrt((x ** 2).mean()); c = int(.05 * SR); w = np.linspace(0, 1, c); body = x[:-c].copy(); body[:c] = body[:c] * np.sqrt(w) + x[-c:] * np.sqrt(1 - w)
    a = (np.clip(along(pan), -1, 1) + 1) * math.pi / 4; BUS['drops'] += gain * along(level) * np.resize(body, N) * np.stack([np.cos(a), np.sin(a)])

# ---- made here ---------------------------------------------------------------------------------------------------
def hiss(lo, hi, att, dec):
    t = np.arange(int((att + dec * 7) * SR)) / SR; x = sosfilt(sos('bandpass', (lo, hi)), rng.randn(len(t))); x /= np.abs(x).max(); return x * (1 - np.exp(-t / att)) * np.exp(-t / dec)
def thump(f0, f1, dec):
    t = np.arange(int(dec * 8 * SR)) / SR; p = f1 + (f0 - f1) * np.exp(-t / 0.035); x = np.sin(TAU * np.cumsum(p) / SR) * (1 - np.exp(-t / 0.002)) * np.exp(-t / dec); return np.tanh(1.6 * x) / 1.6
def plop(t, size, key, pan, gain, voice='plop1'):
    """A bead landing: a tap on the surface, spray, the bubble that closes under it (bigger is slower and deeper), a small bubble after it, some weight."""
    put('drops', hiss(2200, 10000, 0.0004, 0.006 * size ** 0.5), t, pan, 0.22 * gain); drop('splash', t, 1.2 / size ** 0.6, 0.26 * gain, pan)
    drop(voice, t + 0.010 * size, 1 / size, 0.80 * gain, pan, key); drop('blip1', t + 0.105 * size, 1.1 / size, 0.26 * gain, pan * 1.2, key); put('hit', thump(150, 72, 0.055 * size), t, pan * 0.3, 0.30 * gain)
def wind(level, centre, width, pan, gain):
    """Air: noise with a moving colour. level, centre (Hz) and pan are functions of time; gain is its loudness at level 1."""
    W = 1024; H = W // 2; win = np.sin(np.pi * (np.arange(W) + .5) / W); fr = np.fft.rfftfreq(W, 1 / SR); out = np.zeros((2, N + W)); lf = np.log2(np.maximum(fr, 20)); noise = lambda: rng.randn(len(fr)) + 1j * rng.randn(len(fr))
    for k in range(N // H):
        t = k * H / SR; g = level(t)
        if g < 1e-3: continue
        s = np.exp(-0.5 * ((lf - math.log2(centre(t))) / width) ** 2) * (fr > 60); s = s / math.sqrt((s ** 2).sum()) * W / 2; c = noise(); a = (max(-1, min(1, pan(t))) + 1) * math.pi / 4
        for ch, w in ((0, math.cos(a)), (1, math.sin(a))): out[ch, k * H:k * H + W] += np.fft.irfft((0.75 * c + 0.66 * noise()) * s) * win * w * g
    BUS['air'] += gain * out[:, :N]
def tick(t, note, k, gain, pan=0.0):
    """One stop of a good dial: a light tap on glass, in tune, with a small dry tock under it."""
    drop(f'tap{k % 5}', t, gain=gain, pan=pan, note=note, bus='ticks'); s = np.arange(int(0.05 * SR)) / SR; put('ticks', np.sin(TAU * (330 * s + 1.1 * (1 - np.exp(-s / 0.004)))) * np.exp(-s / 0.008) * (1 - np.exp(-s / 0.0004)), t, pan, 0.55 * gain); put('ticks', hiss(3500, 12000, 0.0002, 0.0014), t, pan, 0.40 * gain)

# ---- notes -------------------------------------------------------------------------------------------------------
def vlq(n):
    b = [n & 127]; n >>= 7
    while n: b.insert(0, (n & 127) | 128); n >>= 7
    return bytes(b)
def notes(program, qs, low=None):
    """qs: (seconds, name, strength 0-127, length[, side]). The loudest point of the result is 1."""
    qs = [(*q, 0.0)[:5] for q in qs]; sides = sorted({round(q[4], 1) for q in qs}); lane = lambda s: [c for c in range(16) if c != 9][sides.index(round(s, 1))]; ev = [(12500, 9, bytes([0xB0, 64, 0]))]
    for s in sides: ev += [(0, 0, bytes([0xC0 | lane(s), program])), (0, 1, bytes([0xB0 | lane(s), 10, round(64 + 63 * s)]))]
    for t, n, v, l, s in qs: ev += [(round(t * 1000), 3, bytes([0x90 | lane(s), m(n), int(v)])), (round((t + l) * 1000), 2, bytes([0x80 | lane(s), m(n), 0]))]
    tr = b'\x00\xff\x51\x03\x0f\x42\x40'; last = 0
    for t, _, b in sorted(ev): tr += vlq(t - last) + b; last = t
    tr += b'\x00\xff\x2f\x00'
    with tempfile.TemporaryDirectory() as d:
        open(d + '/a.mid', 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, 1000) + b'MTrk' + struct.pack('>I', len(tr)) + tr)
        subprocess.run(['fluidsynth', '-niq', '-r', str(SR), '-R', '0', '-C', '0', '-g', '0.5', '-T', 'raw', '-O', 'float', '-F', d + '/a.raw', BANK, d + '/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        x = np.fromfile(d + '/a.raw', np.float32).reshape(-1, 2).T.astype(float)[:, :N]
    if low: x = sosfilt(sos('lowpass', low), x)
    return x / np.abs(x).max()
_later = []
def play(bus, program, qs, gain, low=None): _later.append((bus, gain, notes, (program, qs, low), 0.0))
def swell(program, names, end, length, gain):
    """A chord played backwards: it grows out of nothing and stops exactly at `end`."""
    def back(): x = notes(program, [(0, n, 84, 2.0) for n in names])[:, :int(length * SR)][:, ::-1] * np.linspace(0, 1, int(length * SR)) ** 1.5; x[:, -96:] *= np.linspace(1, 0, 96); return x
    _later.append(('notes', gain, back, (), end - length))
def pad(names, t0, t1, att, rel, gain, dark, bright):
    """A soft chord: five slightly detuned voices a note, spread across the room, opening from dark to bright."""
    n = int((t1 - t0 + rel * 4) * SR); t = np.arange(n) / SR; u = np.clip(t / max(t1 - t0, 1e-3), 0, 1); shut = (1.35 * dark * (bright / dark) ** u) ** -4.0; out = np.zeros((2, n)); env = (1 - np.exp(-t / att)) * np.where(t < t1 - t0, 1.0, np.exp(-(t - (t1 - t0)) / rel))
    for name in names:
        for v in range(5):
            fr = hz(m(name)) * 2 ** ((v - 2) * 4.0 / 1200); p = rng.rand() * TAU; w = np.exp(1j * (TAU * fr * t + p)); z = np.ones(n, complex); x = np.zeros(n)
            for h in range(1, min(22, int(9000 / fr) + 1)): z *= w; x += h ** -1.1 / np.sqrt(1 + (fr * h) ** 4 * shut) * z.imag
            a = ((v - 2) * 0.42 + 1) * math.pi / 4; out += np.stack([x * math.cos(a), x * math.sin(a)]) * (1 + 0.15 * np.sin(TAU * (0.23 + 0.07 * v) * t + p)) / 5
    put('pad', out * env, t0, gain=gain / len(names) ** 0.5)
def bass(name, t0, t1, gain):
    n = int((t1 - t0 + 0.5) * SR); t = np.arange(n) / SR; fr = hz(m(name)); x = np.sin(TAU * fr * t) + 0.34 * np.sin(TAU * 2 * fr * t) + 0.16 * np.sin(TAU * 3 * fr * t)
    put('bass', np.tanh(x) * (1 - np.exp(-t / 0.012)) * (0.45 + 0.55 * np.exp(-t / 0.35)) * np.where(t < t1 - t0, 1.0, np.exp(-(t - (t1 - t0)) / 0.09)), t0, gain=gain)
def glass(name, t0, t1, att, rel, gain, pan=lambda t: 0.0, note=None):
    """A singing wine glass (one on F#5, or a chord of them on A), moved to any note."""
    x = read(SINGING + name + '.flac')[int(.3 * SR):]; x = resample(x, int(len(x) / (hz(m(note)) / 739.5 if note else 1.0)))[:int((t1 - t0) * SR)]; t = np.arange(len(x)) / SR; x = sosfilt(sos('highpass', 160), x); x = x / np.sqrt((x ** 2).mean()); e = np.clip(t / att, 0, 1) ** 2 * np.clip((len(x) / SR - t) / rel, 0, 1) ** 2
    a = np.interp(t, t[::480], [(max(-1, min(1, pan(t0 + q))) + 1) * math.pi / 4 for q in t[::480]]); put('glass', np.stack([x * np.cos(a), x * np.sin(a)]) * e, t0, gain=gain)

# ---- the film, event by event ------------------------------------------------------------------------------------
def score():
    S = f.STEPS; T = f.T; tap = f.TAP; still = lambda t: 0.0; fall = lambda at, n: (lambda t: max(0.0, 1 - (at - t) / n) ** 2 if t < at else 0.0)
    # 1. the first meal, in slow motion
    glass('ambi_glass_hum', 0.0, 2.25, 0.5, 0.5, 0.030, lambda t: 0.25 * math.sin(2 * t))
    wind(fall(T[0], 0.40), lambda t: 500 + 3000 * (t / 0.42) ** 2, 0.55, still, 0.050)
    put('hit', thump(150, hz(m('D2')), 0.22), T[0], 0, 0.62); plop(T[0], 1.75, D, 0.0, 1.0, 'plop1'); drop('deep', T[0] + 0.045, 0.62, 0.55, -0.15, D); drop('crown', T[0] + 0.004, 0.55, 0.20, 0.1)
    flow('bubbles-1.mp3', lambda t: math.exp(-(t - 0.62) / 0.42) * min(1, (t - 0.62) / 0.05) if 0.62 < t < 1.9 else 0.0, lambda t: 0.4 * math.sin(9 * t), 0.050, 0.8)
    tt = np.linspace(0, 3, 6000); st = np.array([f.simtime(x) for x in tt]); which = ('drip0', 'drip4', 'drip1', 'drip5', 'drip8', 'drip7', 'blip1', 'drip2', 'drip6', 'drip9', 'drip3')
    for n, (a, vo, vu, r, d0) in enumerate(f.DROPS):                       # each droplet, when it falls back in
        q = np.linspace(0, 1.2, 20000); q = q[np.argmax(f.ZW + 0.01 + vu * q - 3.2 * q * q < f.ZW + r * 0.4)]; t = float(np.interp(f.simtime(T[0]) + 0.012 + d0 + q, st, tt)); x = f.c1['x'] + math.cos(a) * (0.055 + vo * q)
        drop(which[n], t, 0.72 * (0.0075 / r) ** 0.5, 0.08 + 23 * r, 1.8 * side(x, f.c1['y'], f.ZW, t), FIVE)
    pad(('D3', 'A3', 'E4', 'F#4'), T[0], 1.90, 0.16, 0.18, 0.15, 500, 2000); bass('D2', T[0], 1.88, 0.17)
    play('notes', 0, [(T[0], 'D2', 62, 2.2), (T[0], 'A2', 48, 2.2), (T[0], 'D3', 52, 2.2), (T[0] + 0.01, 'A4', 44, 2.0), (T[0] + 0.02, 'E5', 40, 2.0)], 0.14, low=2600)
    # 2. the rings lift apart, sing, drop back: one glass each, centre to edge
    ring = ('D5', 'F#5', 'A5', 'D6'); land = [a + f.FALL for a in f.DN]; pans = (0.0, -0.30, 0.30, 0.0); spin = lambda k: (lambda t: 0.55 * math.sin(1.9 * (t - 1.9) + 1.6 * k))
    wind(lambda t: sum(max(0.0, 1 - abs(t - u - 0.13) / 0.16) ** 1.5 for u in f.UP) * 0.5, lambda t: 700 * 2 ** (2.2 * f.clamp((t - 1.92) / 0.5)), 0.7, still, 0.045)
    flow('water_flow-1.mp3', lambda t: sum((1 - math.exp(-(t - u) / 0.03)) * math.exp(-(t - u) / 0.22) for u in f.UP if t > u) * 0.35, lambda t: 0.3 * math.sin(11 * t), 0.030)
    for k in range(4):
        drop(('plop3', 'plop2', 'blip1', 'blip3')[k], f.UP[k] + 0.012, (0.75, 1.0, 1.3, 1.6)[k], (0.40, 0.30, 0.24, 0.18)[k], pans[k], D)                                          # out of the water
        plop(land[k], (1.10, 0.88, 0.78, 0.58)[k], D, pans[k], (0.62, 0.36, 0.32, 0.22)[k], ('plop1', 'plop2', 'blip2', 'round')[k])                                           # and back in
        glass('ambi_glass_rub', f.UP[k] + 0.06, land[k] + 0.03, 0.40, 0.10, (0.030, 0.026, 0.020, 0.009)[k], spin(k), ring[k])
    pad(('B3', 'D4', 'F#4', 'A4'), f.UP[0], 3.92, 0.12, 0.16, 0.15, 900, 2400); bass('G2', f.UP[0], 3.90, 0.15)
    play('notes', 11, [(f.UP[k], ring[k], 70 - 4 * k, 1.5, pans[k]) for k in range(4)] + [(land[k], ring[k], 54 + 4 * (3 - k), 0.9, pans[k]) for k in range(4)], 0.125); play('notes', 0, [(f.UP[0], 'G2', 56, 1.9), (f.UP[0], 'D3', 46, 1.9)] + [(f.UP[k], ring[k], 50, 1.6) for k in range(4)], 0.10, low=3200)
    # 3. three more meals: the bigger the meal, the deeper the drop
    meal = {1: (E, 'E4', 'B4', 'plop1'), 2: (E, 'D5', 'F#5', 'plop2'), 3: (A, 'G4', 'E5', 'round')}
    for i in (1, 2, 3):
        c = S[i]['cols'][i]; w = c['kcal'] / 640; p = 1.4 * side(c['x'], c['y'], f.ZW, T[i]); key, lo, hi, voice = meal[i]; wind(fall(T[i], 0.22), lambda t, at=T[i]: 3200 - 1800 * f.clamp(1 - (at - t) / 0.22), 0.6, lambda t, p=p: p, 0.030); plop(T[i], 0.62 + 0.55 * w, key, p, 0.50 + 0.34 * w, voice)
        play('notes', 12, [(T[i], lo, 84, 0.8, p / 2)], 0.075 * w ** 0.5 + 0.02); play('notes', 0, [(T[i], lo, 62, 1.0, p / 2), (T[i], hi, 52, 1.0, p / 2)], 0.085, low=3600)
    pad(('G3', 'B3', 'D4', 'F#4'), T[1], 4.78, 0.07, 0.10, 0.15, 1300, 2300); pad(('A3', 'D4', 'E4', 'G4'), T[3], 5.84, 0.07, 0.10, 0.15, 1400, 3000); bass('E2', T[1], 4.76, 0.18); bass('A2', T[3], 5.82, 0.16)
    play('pulse', 108, [(1.4, 'A4', 38, .4, -.4), (1.6, 'D5', 44, .4, .4), (1.8, 'E5', 50, .4, -.4)] + [(2.40 + 0.2 * k, n, v, 0.4, p) for k, (n, v, p) in enumerate((('A4', 44, -.4), ('D5', 50, .4), ('F#4', 42, -.4), ('A4', 48, .4), ('D5', 50, -.4)))]
         + [(4.2, 'B4', 54, .4, .4), (4.6, 'G4', 52, .4, -.4), (5.0, 'E5', 58, .4, .4), (5.2, 'A4', 54, .4, -.4), (5.4, 'D5', 60, .4, .4), (5.6, 'E5', 64, .4, -.4)], 0.18)
    # 4. the slider: air at the speed of the dishes, a click as each palette takes the centre, the water rocking after them
    ts = np.arange(5.6, 8.4, 1 / 960); sl = np.array([f.slide(t) for t in ts]); v = np.abs(np.gradient(sl, 1 / 960)); speed = lambda t: float(np.interp(t, ts, v, 0, 0)); cross = [float(ts[np.argmax(sl >= k + 0.5)]) for k in range(f.LAND)]
    clear = lambda t: 1 - 0.65 * max(math.exp(-((t - c - 0.006) / 0.018) ** 2) for c in cross)    # the air dips under every click
    wind(lambda t: (speed(t) / 6.0) ** 0.5 * clear(t) * (1.9 if t < 7.04 else 1.0), lambda t: 420 + 95 * speed(t), 0.75, lambda t: 0.7 - 1.4 * (f.slide(t) % 1) if t < 7.04 else 0.0, 0.042)
    chords = ((('D4', 'F#4', 'A4'), 'F#2', 'A5', 'A6'), (('D4', 'G4', 'B4'), 'G2', 'B5', 'B6'), (('E4', 'A4', 'C#5'), 'A2', 'C#6', 'C#7'))
    for k in range(3):
        t = cross[k]; ch, b, top, click = chords[k]; end = cross[k + 1] - 0.03 if k < 2 else tap - 0.05; tick(t, click, k, 0.48); put('hit', thump(130, 70, 0.07), t, 0, 0.30)
        pad(ch, t - 0.012, end, 0.020, 0.06, 0.16, 2200 + 300 * k, (1500, 1700, 4200)[k]); bass(b, t, end, 0.18)
        play('notes', 46, [(t + 0.012 * j, n, 78, 0.9, (-.3, 0.0, .3)[j]) for j, n in enumerate(ch)] + [(t + 0.036, top, 66, 0.9)], 0.12); play('notes', 11, [(t, top, 60, 0.7)], 0.05)
    run = ('D5', 'E5', 'F#5', 'A5', 'B5', 'D6', 'E6', 'F#6', 'A6'); up = lambda n, o=1: n[:-1] + str(int(n[-1]) + o)
    for k in range(3, f.LAND): tick(cross[k], up(run[k - 3]), k, 0.40 - 0.008 * (k - 3), 0.3 * (-1) ** k)
    play('notes', 108, [(cross[k], run[k - 3], 52 + 4 * (k - 3), 0.5, 0.3 * (-1) ** k) for k in range(3, f.LAND)], 0.085); play('notes', 8, [(cross[k], run[k - 3], 50 + 4 * (k - 3), 0.5, 0.3 * (-1) ** k) for k in range(3, f.LAND)], 0.040)
    sw = np.abs(np.gradient(np.array([f.slosh(t) for t in ts]), 1 / 960)); sw /= sw.max(); rock = lambda t: float(np.interp(t, ts, sw, 0, 0)) ** 0.8; flow('water_flow-1.mp3', rock, lambda t: 0.5 * math.sin(7 * t), 0.040); flow('bubbles-1.mp3', rock, lambda t: -0.4 * math.sin(6 * t), 0.040, 0.9)
    plop(7.90, 0.85, A, 0.0, 0.30, 'plop2')                                # the last dish settles
    glass('ambi_glass_hum', 6.80, 8.50, 0.8, 0.05, 0.034)
    # 5. the camera rises and pulls back
    ct = np.arange(0, 10, 1 / 240); pos = []
    for t in ct: d, _ = f.camera(_cam.c0, t); pos.append((math.log(d), _cam.c0.f[2]))
    pos = np.array(pos); cs = np.hypot(np.gradient(pos[:, 0], 1 / 240), 1.2 * np.gradient(pos[:, 1], 1 / 240)); cam = lambda t: float(np.interp(t, ct, cs))
    wind(lambda t: min(1.6, cam(t) / 2.2) ** 1.2 * f.sm((t - 7.8) / 0.45) * (1.0 if t < tap - 0.03 else 0.45 * math.exp(-(t - tap + 0.03) / 0.16)) if t > 7.8 else 0.0, lambda t: 320 * 2 ** (3.7 * f.clamp((t - 7.8) / 0.72)), 0.8, still, 0.070)
    swell(46, ('A3', 'D4', 'E4', 'A4', 'C#5', 'E5'), tap - 0.005, 0.80, 0.19)
    # 6. one tap, and blue runs through the month: a drop for every day as the wave reaches it
    put('hit', thump(150, hz(m('D2')), 0.26), tap, 0, 0.66); plop(tap, 1.35, D, 0.0, 0.85, 'plop1'); drop('deep', tap + 0.030, 0.80, 0.35, 0.1, D); drop('touch', tap, gain=0.17, note='A6', bus='ticks')
    pad(('D3', 'A3', 'D4', 'F#4', 'A4', 'E5'), tap, 9.9, 0.05, 0.5, 0.20, 3200, 1300); bass('D2', tap, 9.8, 0.20)
    play('notes', 0, [(tap, 'D2', 74, 1.6), (tap, 'A2', 60, 1.6), (tap, 'D3', 62, 1.6), (tap, 'F#3', 56, 1.6), (tap, 'E5', 52, 1.6), (tap, 'A5', 48, 1.6)], 0.16, low=3200); play('notes', 46, [(tap + 0.015 * j, n, 80, 1.4, (-.3, -.1, .1, .3)[j]) for j, n in enumerate(('D4', 'A4', 'D5', 'F#5'))], 0.10)
    far = sorted({round(math.hypot(i, j), 3) for i, j in f.FIELD_PAL}); climb = ('D5', 'A5', 'B5', 'D6', 'E6', 'F#6', 'A6', 'B6', 'D7'); bells, harp = [], []
    for n, (i, j) in enumerate(sorted(f.FIELD_PAL, key=lambda q: (math.hypot(*q), q))):
        k = far.index(round(math.hypot(i, j), 3))
        if not k: continue
        t = tap + 0.04 + 0.80 * (math.hypot(i, j) * f.PAD / f.WR) ** 0.8 + rng.uniform(-0.012, 0.022); p = 0.85 * i / f.COLS; (bells if n % 2 else harp).append((t, climb[k] if n % 2 else up(climb[k], -1), rng.randint(46, 66), 0.9, round(p, 1)))
        what, fast = (('blip1', 1.3), ('blip2', 0.9), ('plop2', 1.5), ('drip0', 0.7), ('blip1', 1.5), ('plop3', 1.7), ('blip2', 1.1))[n % 7]; drop(what, t, fast * (1 + 0.07 * k), 0.11 + 0.045 * rng.rand(), p, FIVE)
    play('notes', 8, bells, 0.050); play('notes', 46, harp, 0.080)
    for k, (n, g) in enumerate((('D5', 0.016), ('F#5', 0.013), ('A5', 0.013))): glass('ambi_glass_rub', tap + 0.10, 10.0, 0.5, 0.5, g, spin(k), n)
    with ThreadPoolExecutor(4) as pool:                                    # the instruments, a few at a time
        for (bus, gain, _, _, t), x in zip(_later, pool.map(lambda q: q[2](*q[3]), _later)): put(bus, x, t, gain=gain)

# ---- the rooms and the desk --------------------------------------------------------------------------------------
LEVEL = dict(hit=1.0, drops=1.0, ticks=1.0, air=1.0, notes=1.0, pulse=1.0, pad=1.0, bass=1.0, glass=1.0)
SEND = dict(hit=(0.05, 0.04), drops=(0.26, 0.13), ticks=(0.14, 0.06), air=(0.0, 0.14), notes=(0.0, 0.30), pulse=(0.0, 0.34), pad=(0.0, 0.25), bass=(0.0, 0.0), glass=(0.0, 0.45))   # small dish-sized room, large room
@functools.lru_cache(None)
def room(rts, pre, seed):
    """An echo built from noise that dies away faster in the highs, like a real room."""
    r = np.random.RandomState(seed); n = int((max(rts) * 1.15 + pre) * SR); t = np.arange(n) / SR; y = np.zeros((2, n)); edges = (90, 250, 500, 1000, 2000, 4000, 8000, 15000)
    for lo, hi, rt in zip(edges, edges[1:], rts): y += sosfilt(sos('bandpass', (lo, hi)), r.randn(2, n)) * 10 ** (-3 * t / rt)
    y *= 1 - np.exp(-t / 0.010); k = int(pre * SR); y = np.concatenate([np.zeros((2, k)), y[:, :n - k]], 1); return y / np.sqrt((y ** 2).sum(1, keepdims=True))
def wet(x, ir): return np.stack([fftconvolve(x[c], ir[c])[:N] for c in (0, 1)])
def mix(keep):
    dry, a, b = np.zeros((2, N)), np.zeros((2, N)), np.zeros((2, N)); duck = np.ones(N)    # the music leans back for a moment when something lands
    for t, k in ((f.T[0], .5), (f.DN[0] + f.FALL, .3), (f.T[1], .4), (f.T[2], .3), (f.T[3], .4), (f.TAP, .5)): duck *= 1 - np.where(T_ >= t, k * np.exp(-(T_ - t).clip(0) / 0.16) * (1 - np.exp(-(T_ - t).clip(0) / 0.006)), 0)
    for k in keep: x = BUS[k] * LEVEL[k] * (duck if k in ('pad', 'pulse', 'glass') else 1); dry += x; a += SEND[k][0] * x; b += SEND[k][1] * x
    y = dry + 1.6 * wet(a, room((0.35, 0.45, 0.55, 0.60, 0.50, 0.35, 0.22), 0.004, 1)) + 1.6 * wet(b, room((1.3, 1.6, 1.9, 1.9, 1.6, 1.1, 0.7), 0.018, 2)); y = sosfilt(sos('highpass', 32), y); y += 0.40 * sosfilt(sos('highpass', 2600, 1), y)
    return (y * np.clip(T_ / 0.012, 0, 1) * np.where(T_ < 9.30, 1, np.cos(np.clip((T_ - 9.30) / 0.68, 0, 1) * math.pi / 2) ** 2))[:, :SR * 10]
def limit(y, top):
    """Turn the loudest moments down smoothly, a few milliseconds ahead of time."""
    L = int(0.004 * SR); up = np.abs(np.stack([np.interp(np.arange(0, y.shape[1], 0.25), np.arange(y.shape[1]), c) for c in y])).max(0).reshape(-1, 4).max(1); g = np.minimum(1, top / np.maximum(maximum_filter1d(up, 2 * L + 1), 1e-9)); g = minimum_filter1d(g, 2 * L + 1); w = np.hanning(4 * L + 1); w /= w.sum(); g = np.convolve(np.pad(g, 2 * L, 'edge'), w, 'valid'); return y * g, g
def save(y, path): subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_s24le', path], input=y.T.astype('<f4').tobytes(), check=True)
def loudness(path):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr; r = r[r.rindex('Summary:'):]; pick = lambda k: float(r.split(k)[1].split()[0]); return pick('I:'), pick('Peak:')
def master(y, path, lufs, top=10 ** (-1.6 / 20)):
    gain = 1.0
    for n in range(5): z, g = limit(y * gain, top); save(z, path); now, peak = loudness(path); gain *= 10 ** ((lufs - now) / 20) if n < 4 else 1
    return '%s: %.1f LUFS, peak %.1f dB (level moved %+.1f dB, loudest moment held back %.1f dB)' % (os.path.basename(path), now, peak, 20 * math.log10(gain), -20 * math.log10(g.min()))

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('-o', default='sound.wav'); ap.add_argument('--effects', help='also write a version without music'); ap.add_argument('--stems', help='also write every layer into this folder'); ap.add_argument('--lufs', type=float, default=-15.0); a = ap.parse_args()
    score(); jobs = [(BUS, a.o, a.lufs)] + ([(EFFECTS, a.effects, a.lufs - 2)] if a.effects else []); mix(())
    with ThreadPoolExecutor(4) as pool:
        for line in pool.map(lambda j: master(mix(j[0]), j[1], j[2]), jobs): print(line)
        if a.stems: os.makedirs(a.stems, exist_ok=True); list(pool.map(lambda k: save(mix((k,)), f'{a.stems}/{k}.wav'), BUS))
