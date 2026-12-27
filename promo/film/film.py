"""Peckish dish film: ten seconds, one take, no text. Everything is a function of time, so any frame can be rendered on its own."""
import sys, math, time, subprocess, argparse
import numpy as np
from core import *

DUR = 10.0
HERO = DATA['heroes']['1']; MAT = HERO['mat']; STEPS = HERO['steps']
T = [0.42, 4.00, 4.40, 4.80]                      # the moment each meal touches the liquid
UP = [1.92, 2.00, 2.08, 2.16]                     # rings lift: protein, fats, carbs, fiber
DN = [3.40, 3.34, 3.28, 3.22]; FALL = 0.24        # and fall back, outer ring first
HZ = (0.60, 0.435, 0.275, 0.135); TH = (0.046, 0.050, 0.048, 0.015)
ZW, ZFL = 0.088, 0.022
FREEZE = 5.50                                     # the day is complete; pigment holds still from here

clamp = lambda x, a=0.0, b=1.0: max(a, min(b, x))
sm = lambda x: (lambda q: q * q * (3 - 2 * q))(clamp(x))
smer = lambda x: (lambda q: q * q * q * (q * (6 * q - 15) + 10))(clamp(x))
mixv = lambda a, b, t: a + (b - a) * t
def spring(t, f=1.5, z=0.62):
    if t <= 0: return 0.0
    w = 2 * math.pi * f; d = w * math.sqrt(1 - z * z); return 1 - math.exp(-z * w * t) * (math.cos(d * t) + z / math.sqrt(1 - z * z) * math.sin(d * t))
def grow(x): x = clamp(x); return 1 - (1 - x) ** 3.4 + 0.05 * math.sin(math.pi * min(1, x * 1.5)) * (1 - x)

# slow motion for the first drop, real time after
def simtime(t): return 0.55 * t if t < 1.6 else 0.55 * 1.6 + (0.55 * (t - 1.6) + 0.45 * (lambda q: q * q / 0.8 if q < 0.4 else 0.2 + (q - 0.4) * 1.0)(t - 1.6))

def bead_r(R): return min(max(R * 0.12, 0.0132), 0.045)
def rest_z(r): return max(ZFL + r, ZW + 0.022 - r)
THR_OFF = []
for i in range(1, 4):
    a, b, q = STEPS[3]['cols'][i - 1], STEPS[3]['cols'][i], STEPS[3]['thr'][i - 1]; dx, dy = b['x'] - a['x'], b['y'] - a['y']
    THR_OFF.append(((q[2] - (a['x'] + b['x']) / 2) * -dy + (q[3] - (a['y'] + b['y']) / 2) * dx) / (dx * dx + dy * dy))

def colonies(t):
    """Where every meal is and how far each of its rings has bloomed."""
    out = []
    for i in range(4):
        c0 = STEPS[i]['cols'][i]; x, y, R = c0['x'], c0['y'], c0['R']
        for n in range(i + 1, 4):
            a, b = STEPS[n - 1]['cols'][i], STEPS[n]['cols'][i]; s = spring(t - T[n] - 0.02, 1.45, 0.70)
            x += (b['x'] - a['x']) * s; y += (b['y'] - a['y']) * s; R += (b['R'] - a['R']) * s
        q = t - T[i]; D = ((0.09, 0.05, 0.015, 0.0), (1.20, 1.12, 1.04, 1.00)) if i == 0 else ((0.05, 0.03, 0.01, 0.0), (0.74, 0.70, 0.66, 0.62))
        rk = []
        for k in range(4): v = R * c0['b'][k] * grow((q - D[0][k]) / D[1][k]); rk.append(max(v, (rk[-1] + 1e-4) if rk else 1e-4))
        Rn = rk[3]; g = Rn / R
        out.append(dict(x=x, y=y, R=Rn if q > 0 else 0.0, Rn=R * (0.55 + 0.45 * min(1, g)), w=c0['w'], b=[v / Rn for v in rk], Rf=R, q=q,
                        age=1.5 * (1 - math.exp(-1.7 * max(q, 0))) + 0.13 * max(q, 0), amt=0.72 + 0.28 * min(1, g)))
    return out
def threads(cs, t):
    tl, ts = [], []
    for i in range(1, 4):
        p = sm((t - T[i] - 0.22) / 0.42)
        if p > 0: a, b = cs[i - 1], cs[i]; dx, dy = b['x'] - a['x'], b['y'] - a['y']; o = THR_OFF[i - 1]; tl.append((a['x'], a['y'], (a['x'] + b['x']) / 2 - dy * o, (a['y'] + b['y']) / 2 + dx * o, b['x'], b['y'])); ts.append(p)
    return tl, ts
def bead_z(i, t, r):
    """Fall, plunge, settle."""
    zc, zr, q = ZW + r, rest_z(r), t - T[i]
    if q < 0: v, g = (0.17, 2.1) if i == 0 else (3.6, 13.0); return zc - v * q + 0.5 * g * q * q
    k = 9.0 if i == 0 else 20.0; return zr + (zc - zr) * math.exp(-k * q) - 0.010 * math.exp(-k * 0.5 * q) * math.sin(k * 1.4 * q)
def lift(k, t):
    """(height 0..1, film thickness 0..1, pigment left in the liquid 0..1)"""
    land = DN[k] + FALL
    if t < UP[k]: return 0.0, 0.0, 1.0
    l = spring(t - UP[k], 1.12, 0.70)
    if t > DN[k]: q = (t - DN[k]) / FALL; l *= max(0.0, 1 - q ** 2.1)
    f = sm((t - UP[k]) / 0.20) * (1 - sm((t - land + 0.015) / 0.07)); w = 1 - sm((t - UP[k] - 0.02) / 0.15) + sm((t - land + 0.052) / 0.05)
    return l, f, clamp(w)

WAVES = Waves(N=640, c=1.30, damp=1.5, visc=0.055)
c1 = STEPS[0]['cols'][0]
PRE = 0.9
for k, (x, y, r, a) in enumerate([(-.62, -.35, .20, .010), (.55, -.60, .24, .012), (.70, .30, .18, .008), (-.35, .62, .22, .009), (.05, -.72, .16, .007)]): WAVES.drop(0.04 + 0.09 * k, x, y, r, a, 3.0, 0.10)
WAVES.drop(PRE + simtime(T[0]), c1['x'], c1['y'], 0.050, 0.62, 10.5, 0.090)
for k in (3, 2, 1, 0): WAVES.drop(PRE + simtime(DN[k] + FALL), c1['x'], c1['y'], (0.16, 0.22, 0.27, 0.30)[k], (0.040, 0.030, 0.022, 0.026)[k], 5.0, 0.09)
for i in (1, 2, 3): WAVES.drop(PRE + simtime(T[i]), STEPS[i]['cols'][i]['x'], STEPS[i]['cols'][i]['y'], 0.055, 0.50, 9.0, 0.085)
TAP = 8.52; WR = 10.6; WAVES.drop(PRE + simtime(TAP), 0.0, 0.0, 0.10, 0.12, 6.0, 0.10)

# ---- the slider: palettes in a row -------------------------------------------------------------------------------
STEP_T = (5.78, 6.22, 6.66); FLICK = (7.04, 8.00); LAND = 12
ROW = ['Petri blue', 'Sunflower', 'Nightshade', 'Violet ink', 'Pond', 'Amber', 'Cobalt', 'Lagoon', 'Midnight bloom', 'Pistil', 'Periwinkle', 'Sea glass', 'Petri blue', 'Sunflower', 'Teal sun', 'Blue petal', 'Amber', 'Nightshade', 'Pond', 'Violet ink']
LEFT = ['Sea glass', 'Periwinkle', 'Teal sun', 'Blue petal']
row_pal = lambda i: ROW[i] if i >= 0 else LEFT[(-1 - i) % 4]
_x = np.linspace(0, 1, 2001); _v = _x ** 0.9 * (1 - _x) ** 2.0; _E = np.cumsum(_v); _E /= _E[-1]
def slide(t): return sum(spring(t - s, 1.9, 0.76) for s in STEP_T) + (LAND - 3) * float(np.interp((t - FLICK[0]) / (FLICK[1] - FLICK[0]), _x, _E))
_ts = np.arange(5.0, DUR + .02, 1 / 480); _s = np.array([slide(t) for t in _ts]) * 2.4
_acc = np.gradient(np.gradient(_s, 1 / 480), 1 / 480); _acc = np.convolve(_acc, np.hanning(25) / np.hanning(25).sum(), 'same')
def rock(f, z, k, lim):
    """The dish moves, the liquid follows late: a damped spring driven by the dish's acceleration."""
    out = np.zeros_like(_s); v = 0.0; w = 2 * math.pi * f
    for i in range(1, len(_s)): v += (-w * w * (out[i - 1] - lim * math.tanh(_acc[i] * k / lim)) - 2 * z * w * v) / 480; out[i] = out[i - 1] + v / 480
    return out
_sl, _dr = rock(2.4, 0.14, 1 / 900, 0.050), rock(1.7, 0.42, 1 / 700, 0.075)
slosh = lambda t: float(np.interp(t, _ts, _sl)) if t > 5 else 0.0      # surface tilt
drift = lambda t: -float(np.interp(t, _ts, _dr)) if t > 5 else 0.0     # pigment left behind by the glass

PAD = 2.36; COLS, ROWS = 3, 2
month_day = lambda i, j: abs(i) <= COLS and abs(j) <= ROWS and not (j == -ROWS and i < -1) and not (j == ROWS and i > 1)
def field_q(t): return smer((t - 7.82) / 0.95)
def place(u, t):
    rho = 6.2; gap = mixv(4.4, 2.42, smer((t - 5.10) / 0.72)); a = clamp(u * gap / rho, -2.6, 2.6); x, y = rho * math.sin(a), -rho * (1 - math.cos(a)); q = field_q(t)
    return mixv(x, u * PAD, q), mixv(y, 0.0, q)
PALS_OK = [p['n'] for p in DATA['pals'] if p['n'] not in ('Coral', 'Rosé', 'Marigold', 'Petri blue')]
KIN = [{'Amber', 'Sunflower', 'Pistil'}, {'Target', 'Cobalt', 'Petri blue'}, {'Nightshade', 'Midnight bloom', 'Deep teal'}, {'Lagoon', 'Blue petal', 'Sea glass', 'Violet ink'}, {'Pond', 'Teal sun'}, {'Periwinkle'}]
kin = lambda p: next(i for i, s in enumerate(KIN) if p in s)
def month_palettes(seed):
    """Row 0 is the slider itself; the other days are drawn so that no neighbours match and no two of a kind touch."""
    rnd = np.random.RandomState(seed); out = {(i, 0): row_pal(LAND + i) for i in range(-COLS, COLS + 1)}
    for j in (-1, 1, -2, 2):
        for i in range(-COLS, COLS + 1):
            if not month_day(i, j): continue
            near = {out.get((i + a, j + b)) for a in (-1, 0, 1) for b in (-1, 0, 1)}; used = list(out.values()); side = {kin(out[p]) for p in ((i - 1, j), (i + 1, j), (i, j - 1), (i, j + 1)) if p in out}
            left = [p for p in PALS_OK if p not in near and kin(p) not in side]; few = min(used.count(p) for p in left)
            out[i, j] = str(rnd.choice([p for p in left if used.count(p) == few]))
    return out
FIELD_PAL = month_palettes(5)
CACHE = {}
def hide_of(n): b = np.array(PAL[n]['bg']) @ [0.2126, 0.7152, 0.0722]; return 1.0 if n == 'Petri blue' else (1.5 if b > 0.6 else 3.0)
def day_map(pal, day, N, nz):
    """A finished day in one palette. day -1 is the hero's day."""
    key = (pal, day, N, nz)
    if key not in CACHE:
        if day < 0: cs = colonies(FREEZE); tl, ts = threads(cs, FREEZE); mat = MAT
        else: m = DATA['month'][day]; cs = [dict(c, Rf=c['R']) for c in m['cols']]; tl, ts, mat = m['thr'], [1] * len(m['thr']), m['mat']
        g = make_pig(pal, mat, cs, tl, px=max(1 / 800, 2 / N * 0.9), thr_t=ts, hide=hide_of(pal), dens=None if pal == 'Petri blue' else 1.3)
        CACHE[key] = (pigment(g, N, maps=nz), cs, mat)
    return CACHE[key]
def set_dish(d, pal, day, N, nz, x0, y0, x1, y1, rf=lambda c: bead_r(c['Rf'])):
    m, cs, mat = day_map(pal, day, N, nz); dish(d, m, pal, mat, cs); d.x0, d.y0, d.x1, d.y1 = x0, y0, x1, y1
    for i, c in enumerate(cs): r = rf(c); b = d.b[i]; b.r = r; b.z0 = b.z1 = rest_z(r)
def rocked(d, t):
    d.sx = slosh(t); d.ox = o = drift(t)
    for i in range(d.nb):                                      # beads drift with the pigment and float on the tilting surface
        b = d.b[i]; k = o * max(0.0, 1 - b.x0 ** 2 - b.y0 ** 2); b.x0 += k; b.x1 += k; h = d.sx * b.x0; h /= math.sqrt(1 + (h / 0.038) ** 2); b.z0 += h; b.z1 += h
RIP = None
def ripples():
    """A short library of rings in a small dish, shared by the whole field."""
    global RIP
    if RIP is None:
        w = Waves(N=224, c=1.3, damp=2.2, visc=0.05); w.drop(0.0, 0, 0, 0.12, 0.055, 4.0, 0.12); RIP = [w.to(k / 60).copy() for k in range(70)]
    return RIP

# ---- camera ------------------------------------------------------------------------------------------------------
KEYS = np.array([
 # t     tx    ty    tz    az   el    dist  fov  lens
 [0.00, .00, -.02, .150, -38, 12.5, 1.34, 24, .017], [0.42, .00, -.01, .118, -31, 14.0, 1.20, 24, .017], [0.95, .00, .00, .085, -18, 20.0, 1.42, 25, .015],
 [1.85, .00, .01, .130,   2, 28.0, 2.28, 28, .012], [2.55, .00, .00, .330,  26, 25.0, 2.42, 29, .012], [3.25, .00, .00, .320,  54, 29.0, 2.34, 29, .012],
 [3.80, .00, .00, .110,  46, 52.0, 3.40, 28, .008], [4.35, .00, .00, .050,  15, 79.0, 5.00, 26, .004], [4.90, .00, .00, .050,   2, 88.4, 5.40, 25.5, .002],
 [5.22, .00, .00, .050,   0, 88.4, 5.30, 25.5, .002], [5.78, .00, .06, .050,  -3, 50.0, 5.25, 27, .030], [7.00, .00, .06, .050,   0, 46.0, 5.05, 27, .036],
 [7.84, .00, .06, .050,   3, 46.0, 5.05, 27, .036], [8.50, .00, .10, .000,   1, 64.0, 15.5, 27, .030], [9.02, .00, .16, .000,   0, 73.0, 25.0, 27, .010],
 [10.0, .00, .06, .000,   0, 83.0, 28.8, 27, .000]])
def track(K):
    """Catmull-Rom through the keys, then a short blur in time so nothing ever jerks."""
    n = 480; ts = np.arange(-0.5, DUR + 0.5, 1 / n); t = K[:, 0]; V = K[:, 1:].copy(); V[:, 5] = np.log(V[:, 5]); m = np.zeros_like(V)
    for i in range(1, len(t) - 1):
        a, b = (V[i] - V[i - 1]) / (t[i] - t[i - 1]), (V[i + 1] - V[i]) / (t[i + 1] - t[i]); h0, h1 = t[i] - t[i - 1], t[i + 1] - t[i]
        m[i] = np.where(a * b > 0, 3 * (h0 + h1) / ((2 * h1 + h0) / np.where(a == 0, 1, a) + (h1 + 2 * h0) / np.where(b == 0, 1, b)), 0)
    m[0] = (V[1] - V[0]) / (t[1] - t[0]); m[-1] = (V[-1] - V[-2]) / (t[-1] - t[-2])
    out = np.zeros((len(ts), V.shape[1]))
    for q, tt in enumerate(ts):
        c = min(max(tt, 0), DUR); i = min(int(np.searchsorted(t, c, 'right')) - 1, len(t) - 2); h = t[i + 1] - t[i]; s = (c - t[i]) / h
        out[q] = (2 * s ** 3 - 3 * s ** 2 + 1) * V[i] + (s ** 3 - 2 * s ** 2 + s) * h * m[i] + (-2 * s ** 3 + 3 * s ** 2) * V[i + 1] + (s ** 3 - s ** 2) * h * m[i + 1]
        if tt < 0: out[q] += tt * m[0]
        if tt > DUR: out[q] += (tt - DUR) * m[-1]
    r = int(0.10 * n); k = np.exp(-0.5 * (np.arange(-3 * r, 3 * r + 1) / r) ** 2); k /= k.sum(); pad = np.pad(out, ((3 * r, 3 * r), (0, 0)), 'edge')
    out = np.stack([np.convolve(pad[:, j], k, 'valid') for j in range(out.shape[1])], 1); out[:, 5] = np.exp(out[:, 5]); return ts, out
TRACK = []
def camera(cam, t):
    if not TRACK: TRACK.extend(track(KEYS))
    ts, V = TRACK; v = [float(np.interp(t, ts, V[:, j])) for j in range(8)]; tx, ty, tz, az, el, dist, fov, lens = v; a, e = math.radians(az), math.radians(el)
    look(cam, (tx + dist * math.sin(a) * math.cos(e), ty + dist * math.cos(a) * math.cos(e), tz + dist * math.sin(e)), (tx, ty, tz), fov); return dist, lens

# ---- one frame ---------------------------------------------------------------------------------------------------
DROPS = []
_r = np.random.RandomState(3)
for i in range(11): a = _r.uniform(0, 2 * math.pi); DROPS.append((a, _r.uniform(0.16, 0.46), _r.uniform(0.62, 1.12), _r.uniform(0.0045, 0.0115), _r.uniform(0.0, 0.05)))
def fly_drops(f, t, n):
    """A few droplets thrown up by the first drop, in the same slow motion as the ripples."""
    for a, vo, vu, r, d0 in DROPS:
        q = simtime(t) - simtime(T[0]) - 0.012 - d0
        if q <= 0: continue
        z = ZW + 0.01 + vu * q - 0.5 * 6.4 * q * q; x, y = c1['x'] + math.cos(a) * (0.055 + vo * q), c1['y'] + math.sin(a) * (0.055 + vo * q)
        if z < ZW + r * 0.4: continue
        b = f.fly[n]; b.x0 = b.x1 = x; b.y0 = b.y1 = y; b.z0 = z; b.z1 = z + (vu - 6.4 * q) * 0.55 / 120; b.r = r; b.kind = 1; n += 1
    return n
KEEP = {}
def build(t, W, H, spp, fps, quality=1.0):
    f = frame(W, H, spp, int(round(t * fps)) + 1); sh = 0.5 / fps
    f.focus, f.lens = camera(f.c0, t); camera(f.c1, t + sh)
    f.sheet = mixv(0.30, 0.55, sm((t - 3.4) / 1.0)); f.spread = 0.30; f.horizon = mixv(1.15, 0.85, sm((t - 0.45) / 0.8)); f.caus = 0.020; f.par = 0.015
    ds = []; hero_live = t < FREEZE + 1e-6
    wave = WAVES.to(PRE + simtime(t)) if (t < 5.95 or t > 8.2) else None
    if hero_live:
        cs = colonies(t); live = [c for c in cs if c['R'] > 0.004]; tl, ts = threads(cs, t); d = DishU(); lifting = UP[0] <= t <= DN[0] + FALL + 0.12
        rings = [lift(k, t) for k in range(4)]; N0 = int(2560 * quality) // 8 * 8
        if t < 3.75: mc, hw = (c1['x'], c1['y']), 0.62
        else: mc, hw, N0 = (0, 0), 1.0, int(2304 * quality) // 8 * 8
        ring = [r[2] for r in rings] if lifting else (1, 1, 1, 1)
        m = pigment(make_pig('Petri blue', MAT, live, tl, px=1 / 1100 if t < 3.75 else 1 / 900, thr_t=ts, ring=ring), N0, *mc, hw); KEEP['m'] = m
        dish(d, m, 'Petri blue', MAT, live, mc=mc, hw=hw); d.nb = 0; nf = 0
        for i, c in enumerate(cs):
            r = bead_r(c['Rf']); z0, z1 = bead_z(i, t, r), bead_z(i, t + sh, r)
            if t < T[i] - (0.6 if i == 0 else 0.52) or math.dist((c['x'], c['y'], z0), tuple(f.c0.o)[:3]) < 0.45: continue
            if i == 0 and lifting:
                for w, tt in ((0, t), (1, t + sh)):
                    l, h, _ = lift(0, tt); zz = mixv(rest_z(r), HZ[0] + TH[0] / 2 + 0.80 * r + 0.006 * math.sin(2 * math.pi * 0.55 * (tt - UP[0])) * l, l); z0, z1 = (zz, z1) if w == 0 else (z0, zz)
            b = d.b[d.nb]; b.x0 = b.x1 = c['x']; b.y0 = b.y1 = c['y']; b.z0, b.z1, b.r, b.kind = z0, z1, r, 0; d.nb += 1
            if max(z0, z1) + r > 0.22: g = f.fly[nf]; C.memmove(C.byref(g), C.byref(b), C.sizeof(Ball)); nf += 1
        n0 = nf; nf = fly_drops(f, t, nf); f.nfly = nf; f.ndrop = nf - n0
        if lifting and any(r[1] > 0 for r in rings):
            hf = mixv(1.0, 0.13, sm((t - UP[0]) / 0.35)); hf = mixv(hf, 0.6, sm((t - DN[3]) / 0.4)); cc = dict(cs[0])
            fm = pigment(make_pig('Petri blue', MAT, [cc], [], px=1 / 1100, det=1.35, hf=hf), int(1536 * quality) // 8 * 8, *mc, 0.62, maps=5); KEEP['f'] = fm
            bob = lambda k: 0.006 * math.sin(2 * math.pi * 0.55 * (t - UP[k])) * rings[k][0]
            films(d, fm, mc, 0.62, [mixv(ZW + 0.003 - TH[k] * 0.5 * rings[k][1], HZ[k] + bob(k), rings[k][0]) for k in range(4)], [TH[k] * rings[k][1] for k in range(4)], [1 if r[1] > 0.01 else 0 for r in rings])
        ds.append((d, 0))
    if t > 5.10:
        s0, s1 = slide(t), slide(t + sh); q = field_q(t); span = range(-3, 20) if q <= 0 else range(LAND - COLS, LAND + COLS + 1); wr = -1.0 if t < TAP + 0.04 else WR * clamp((t - TAP - 0.04) / 0.80) ** 1.25
        def add(pal, day, N, nz, x0, y0, x1, y1, hero=False):
            d = DishU(); dist = math.hypot(x0, y0); final = 'Petri blue'
            if pal != final and wr > dist + 1.45: pal = final
            set_dish(d, pal, day, N, nz, x0, y0, x1, y1)
            if pal != final and wr > dist - 1.45:
                mb = day_map(final, day, N, nz)[0]; d.mapB = mb.ctypes.data; d.fx, d.fy, d.fr, d.fw = -x0, -y0, wr, 0.10; S, J = thread_ink(final, day_map(final, day, N, nz)[2]); d.thSB[:] = S; d.thJB[:] = J
            if hero and wave is not None: d.wave = wave.ctypes.data; d.wn = wave.shape[0]; d.wamp = 1.0
            elif wr > dist: k = (wr_t(dist, t)) * 60; R = ripples(); a = R[min(int(k), len(R) - 1)]; d.wave = a.ctypes.data; d.wn = a.shape[0]; d.wamp = 1.0
            rocked(d, t); ds.append((d, dist))
        for i in span:
            u0, u1 = i - s0, i - s1
            if (hero_live and i == 0) or (q <= 0 and abs(u0) > 3.6): continue
            x0, y0 = place(u0, t); x1, y1 = place(u1, t + sh); near = abs(i) <= 5 or abs(i - LAND) <= 2; day = -1 if (i <= 5 or i == LAND) else (i * 7 + 3) % 80
            if q > 0.75: near = False
            pal = row_pal(i) if i < len(ROW) else 'Amber'; add(pal, day, int((1280 if near else 768) * max(quality, 0.5)) // 8 * 8, 3, x0, y0, x1, y1, hero=(i == LAND or i == 0))
        if q > 0:
            for j in range(-ROWS, ROWS + 1):
                if j == 0: continue
                for i in range(-COLS, COLS + 1):
                    if not month_day(i, j): continue
                    o = (1 if j > 0 else -1) * 4.6 * (1 - q) * (1 + 0.10 * abs(i)); o1 = (1 if j > 0 else -1) * 4.6 * (1 - field_q(t + sh)) * (1 + 0.10 * abs(i)); cl = abs(i) <= 3 and abs(j) <= 1
                    add(FIELD_PAL[i, j], (i * 13 + j * 29 + 400) % 80, 512 if cl else 320, 1, i * PAD, j * PAD + o, i * PAD, j * PAD + o1)
    if ds and hero_live and wave is not None: d = ds[0][0]; d.wave = wave.ctypes.data; d.wn = wave.shape[0]; d.wamp = 1.0; rocked(d, t)
    arr = (DishU * len(ds))()
    for i, (d, _) in enumerate(ds): C.memmove(C.byref(arr[i]), C.byref(d), C.sizeof(DishU))
    KEEP['ds'] = ds; return f, arr
def wr_t(dist, t): return max(0.0, t - (TAP + 0.04 + 0.80 * (dist / WR) ** 0.8))

def finish(im):
    """Print: a soft shoulder so highlights roll off, white stays white."""
    x = np.maximum(im, 0); k = 0.86; hi = x > k; x[hi] = k + (1.02 - k) * (1 - np.exp(-(x[hi] - k) / (0.55 * (1.02 - k)))); return x * (1 / 0.9874)
def out8(im, seed=0):
    x = np.clip(finish(im), 0, 1) ** (1 / 2.2) * 255; n = np.random.RandomState(seed).random_sample(im.shape[:2] + (1,)).astype(np.float32); return np.clip(x + n, 0, 255).astype(np.uint8)
def render(t, W, H, spp, fps=60, quality=1.0):
    k = 2.0 if (5.76 < t < 9.2) else 1.0; f, arr = build(t, W, H, int(spp * k), fps, quality); return trace(f, arr)

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--stills'); ap.add_argument('--range', nargs=2, type=float, default=(0, DUR)); ap.add_argument('--size', default='1920x1080'); ap.add_argument('--spp', type=int, default=16)
    ap.add_argument('--fps', type=int, default=60); ap.add_argument('--q', type=float, default=1.0); ap.add_argument('-o', default='out.mp4'); ap.add_argument('--cols', type=int, default=3); ap.add_argument('--crf', default='14'); ap.add_argument('--master', action='store_true'); a = ap.parse_args()
    W, H = map(int, a.size.split('x'))
    if a.stills:
        from PIL import Image
        ims = []; t0 = time.time()
        for t in map(float, a.stills.split(',')): t1 = time.time(); ims.append(out8(render(t, W, H, a.spp, a.fps, a.q))); print(f'{t:.2f}s took {time.time() - t1:.2f}', flush=True)
        while len(ims) % a.cols: ims.append(np.full_like(ims[0], 255))
        Image.fromarray(np.vstack([np.hstack(ims[i:i + a.cols]) for i in range(0, len(ims), a.cols)])).save(a.o); print('total', round(time.time() - t0, 1)); sys.exit()
    n0, n1 = int(round(a.range[0] * a.fps)), int(round(a.range[1] * a.fps))
    enc = ['-c:v', 'ffv1', '-level', '3', '-pix_fmt', 'gbrp', a.o] if a.master else ['-c:v', 'libx264', '-preset', 'medium', '-crf', a.crf, '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=out_color_matrix=bt709', '-movflags', '+faststart', a.o]
    ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', a.size, '-r', str(a.fps), '-i', '-', *enc], stdin=subprocess.PIPE)
    t0 = time.time()
    for k in range(n0, n1):
        ff.stdin.write(out8(render(k / a.fps, W, H, a.spp, a.fps, a.q), k).tobytes())
        if (k - n0) % 30 == 0: print(f'{k}/{n1} {time.time() - t0:.0f}s', flush=True)
    ff.stdin.close(); ff.wait(); print('done', round(time.time() - t0, 1), 's')
