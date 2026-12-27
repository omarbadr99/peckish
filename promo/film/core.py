import ctypes as C, json, numpy as np, os
HERE = os.path.dirname(os.path.abspath(__file__))
L = C.CDLL(os.path.join(HERE, 'libfilm.so'))
F = C.c_float; I = C.c_int
class Colony(C.Structure): _fields_ = [('x', F), ('y', F), ('R', F), ('Rn', F), ('w', F), ('b', F * 4), ('age', F), ('amt', F)]
class Thread(C.Structure): _fields_ = [(k, F) for k in ('ax', 'ay', 'qx', 'qy', 'bx', 'by', 't1', 'a')]
class Pig(C.Structure): _fields_ = [('bg', F * 3), ('P', F * 12), ('edge', F * 3), ('thr', F * 3), ('m1', F * 4), ('m2', F * 4), ('m3', F * 4), ('seed', F), ('px', F), ('gap', F), ('wob', F), ('det', F), ('lay', F), ('hf', F), ('ring', F * 4), ('n', I), ('nt', I), ('c', Colony * 8), ('t', Thread * 8)]
L.api_pigment.argtypes = [C.POINTER(Pig), C.c_void_p, I, F, F, F, I]; L.api_film.argtypes = [C.c_void_p, I, I, F, C.c_void_p, C.c_void_p, C.c_void_p]; L.api_relief.argtypes = [C.c_void_p, I, I, F, F]
DATA = json.load(open(os.path.join(HERE, 'data.json')))
PAL = {p['n']: p for p in DATA['pals']}
def make_pig(pal, mat, cols, thr, px=1 / 700, gap=0.0045, wob=1.0, dens=None, thr_t=None, det=0.9, lay=1.0, hf=1.0, ring=(1, 1, 1, 1), hide=1.0):
    g = Pig(); p = PAL[pal] if isinstance(pal, str) else pal
    g.bg[:] = p['bg']; g.P[:] = [v for r in p['r'] for v in r]; g.edge[:] = p['e']; g.thr[:] = p['t']
    m1 = list(mat['m1']); m1[0] *= (dens or p['d']); m1[1] *= hide; g.m1[:] = m1; g.m2[:] = mat['m2']; g.m3[:] = mat['m3']
    g.seed = mat['useed']; g.px = px; g.gap = gap; g.wob = wob; g.det = det; g.lay = lay; g.hf = hf; g.ring[:] = ring; g.n = len(cols); g.nt = len(thr)
    for i, c in enumerate(cols):
        k = g.c[i]; k.x, k.y, k.R, k.w = c['x'], c['y'], c['R'], c['w']; k.Rn = c.get('Rn', c['R']); k.b[:] = c['b']; k.age = c.get('age', 0); k.amt = c.get('amt', 1)
    for i, t in enumerate(thr):
        h = g.t[i]; h.ax, h.ay, h.qx, h.qy, h.bx, h.by = t[:6]; h.t1 = 1 if thr_t is None else thr_t[i]; h.a = 1
    return g
def pigment(g, N, cx=0, cy=0, hw=1.0, maps=3, out=None, relief=0.4, film=((0.020, 0.016, 0.016, 0.0045), (0.42, 0.42, 0.42, 0.10), (1.0, 0.98, 0.98, 0.62))):
    if out is None: out = np.empty((maps, N, N, 8), np.float32)
    L.api_pigment(C.byref(g), out.ctypes.data, N, cx, cy, hw, maps)
    if maps == 5: q = [np.array(v, np.float32) for v in film]; L.api_film(out.ctypes.data, N, maps, hw, *[v.ctypes.data for v in q])
    else: L.api_relief(out.ctypes.data, N, maps, hw, relief)
    return out
def flat(m):
    c = 1.0
    for k in range(m.shape[0]): T = np.exp(-m[k, ..., 0:3]); c = c * T + m[k, ..., 3:6] * (1 - T)
    return c * m[0, ..., 6:7]
def to8(x): return (np.clip(x, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)

class Cam(C.Structure): _fields_ = [('o', F * 3), ('r', F * 3), ('u', F * 3), ('f', F * 3), ('th', F)]
class Lamp(C.Structure): _fields_ = [('d', F * 3), ('a', F * 3), ('b', F * 3), ('hw', F), ('hh', F), ('soft', F), ('power', F)]
class Ball(C.Structure): _fields_ = [(k, F) for k in ('x0', 'y0', 'z0', 'x1', 'y1', 'z1', 'r')] + [('kind', I)]
class Film(C.Structure): _fields_ = [('z', F), ('h', F), ('a', F), ('dx', F), ('dy', F), ('map', I)]
class DishU(C.Structure):
    _fields_ = [(k, F) for k in ('x0', 'y0', 'x1', 'y1', 's', 'sx', 'sy', 'seed')] + [('map', C.c_void_p), ('mapB', C.c_void_p), ('wave', C.c_void_p),
        ('mcx', F), ('mcy', F), ('mh', F), ('mn', I), ('nz', I), ('fx', F), ('fy', F), ('fr', F), ('fw', F), ('wamp', F), ('wn', I),
        ('bg', F * 3), ('bgB', F * 3), ('thS', F * 3), ('thJ', F * 3), ('thSB', F * 3), ('thJB', F * 3), ('nb', I), ('b', Ball * 8), ('nf', I), ('film', Film * 4), ('fmap', C.c_void_p), ('fn', I), ('fcx', F), ('fcy', F), ('fhw', F), ('ox', F), ('oy', F)]
class Zone(C.Structure): _fields_ = [(k, I) for k in ('on', 'nr', 'nz')] + [(k, F) for k in ('ax', 'ay', 'rb', 'ra', 'tz0', 'z1', 'dx', 'zt', 'ro', 'ri', 'tp', 'mk')] + [('b', Ball), ('p0', C.c_void_p), ('p1', C.c_void_p)]
class Dye(C.Structure): _fields_ = [(k, I) for k in ('on', 'nx', 'ny', 'nz', 'steps')] + [(k, F) for k in ('cx', 'cy', 'hw', 'hy', 'z0', 'z1', 'k', 'amb', 'top', 'bot', 'sha')] + [('S', F * 12), ('J', F * 12), ('Fl', F * 3), ('m', C.c_void_p)]
class Slip(C.Structure): _fields_ = [('z', F), ('a', F), ('map', I)]
class Frame(C.Structure):
    _fields_ = [('c0', Cam), ('c1', Cam), ('W', I), ('H', I), ('spp', I), ('seed', I)] + [(k, F) for k in ('lens', 'focus', 'expo', 'H0', 'zw', 'zf', 'menis', 'caus', 'kx', 'ky', 'kz', 'ksoft', 'spread', 'tableK', 'vign', 'slices', 'par', 'wallTint', 'room0', 'room1', 'room2', 'wet', 'sheet', 'cast', 'filmk', 'bend', 'horizon', 'glare')] + [('nl', I), ('l', Lamp * 8), ('ndrop', I), ('nfly', I), ('fly', Ball * 24), ('bn', C.c_void_p)] + [(k, F) for k in ('tfx', 'tfy', 'panel', 'panelS', 'panelD', 'aoK', 'floorK')] + [('fsteps', I), ('z', Zone), ('dye', Dye), ('ns', I), ('sn', I)] + [(k, F) for k in ('sr', 'sh', 'shw', 'pearl', 'shadeK', 'slipE')] + [('sl', Slip * 4), ('sm', C.c_void_p)]
L.api_trace.argtypes = [C.POINTER(Frame), C.POINTER(DishU), I, C.c_void_p]
L.api_dye.argtypes = [C.c_void_p, C.c_void_p, I, I, I, F, C.c_void_p]; L.api_wave.argtypes = [C.c_void_p] * 4 + [I, F, F, F]; L.api_push.argtypes = [C.c_void_p, I, F, F, F, F]; L.api_waveout.argtypes = [C.c_void_p] * 3 + [I]
unit = lambda v: np.asarray(v, float) / np.linalg.norm(v)
def look(cam, eye, at, fov, up=(0, -1e-3, 1), roll=0):
    eye = np.asarray(eye, float); f = unit(np.asarray(at, float) - eye); r = np.cross(up, f)
    r = unit(r); u = np.cross(r, f); u = unit(u)
    if u[2] < 0 or (abs(u[2]) < 1e-6 and u[1] > 0): u = -u
    if roll: c, s = np.cos(roll), np.sin(roll); r, u = r * c + u * s, u * c - r * s
    cam.o[:] = eye; cam.f[:] = f; cam.r[:] = r; cam.u[:] = u; cam.th = np.tan(np.radians(fov) / 2)
def lamp(l, d, hw, hh, soft, power, up=(0, 0, 1)):
    d = unit(d); a = unit(np.cross(up, d)) if abs(np.dot(unit(up), d)) < 0.999 else np.array([1., 0, 0]); b = np.cross(d, a)
    l.d[:] = d; l.a[:] = a; l.b[:] = b; l.hw = hw; l.hh = hh; l.soft = soft; l.power = power
BN = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bn.npy'))
def frame(W, H, spp=8, seed=1):
    f = Frame(); f.W, f.H, f.spp, f.seed = W, H, spp, seed; f.bn = BN.ctypes.data
    f.lens = 0; f.focus = 3; f.expo = 1.0; f.H0 = 0.235; f.zw = 0.088; f.zf = 0.022; f.menis = 0.010; f.caus = 0.02
    f.kx, f.ky, f.kz = -0.47, -0.56, 0.68; f.ksoft = 0.16; f.spread = 0.20; f.tableK = 0.42; f.slices = 4; f.par = 0.02; f.wallTint = 1.0; f.room0, f.room1, f.room2 = 0.10, 0.34, 0.20; f.wet = 0.25; f.sheet = 0.45; f.cast = 0.55; f.filmk = 1.0; f.bend = 0.5; f.horizon = 0.85; f.glare = 0.06; f.aoK = 1.0; f.floorK = 0.46; f.panel = 0.64; f.panelS = 0.16; f.panelD = 0.30; f.shadeK = 0.10; f.slipE = 1.0
    lamp(f.l[0], (-0.47, -0.56, 0.68), 0.34, 0.22, 0.03, 5.0); lamp(f.l[1], (0.85, -0.25, 0.42), 0.10, 0.45, 0.03, 2.2); lamp(f.l[2], (-0.10, -0.13, 1.0), 0.055, 0.035, 0.006, 6.0); f.nl = 3
    return f
def thread_ink(pal, mat, kk=1.0):
    P = np.maximum(np.array(PAL[pal]['t']), 4e-4); lum = P @ [0.2126, 0.7152, 0.0722]; kA = mat['m1'][0] * PAL[pal]['d']; kS = mat['m1'][1]
    s = -np.log(P) * kA * 0.55 * (1 - 0.6 * lum) + kS * (0.45 + 0.8 * lum); h = 1 - np.exp(-kS * (0.45 + 0.8 * lum)); T = np.exp(-s); return s * kk, P * h / np.maximum(1 - T, 1e-4)
ZF, BEADR = 0.022, lambda R: min(max(R * 0.12, 0.0132), 0.045)
def dish(d, m, pal, mat, cols, mc=(0, 0), hw=1.0, x=0, y=0, s=1):
    d.x0 = d.x1 = x; d.y0 = d.y1 = y; d.s = s; d.map = m.ctypes.data; d.mn = m.shape[1]; d.nz = m.shape[0]; d.mcx, d.mcy = mc; d.mh = hw; d.seed = mat['useed']; d.wn = 0
    S, J = thread_ink(pal, mat); d.thS[:] = S; d.thJ[:] = J; d.bg[:] = -np.log(np.maximum(np.array(PAL[pal]['bg']), 0.003)); d.nb = len(cols)
    for i, c in enumerate(cols):
        b = d.b[i]; r = BEADR(c['R']); b.x0 = b.x1 = c['x']; b.y0 = b.y1 = c['y']; b.r = r; b.z0 = b.z1 = max(ZF + r, 0.088 + 0.022 - r)
    return d
def trace(f, ds):
    out = np.empty((f.H, f.W, 3), np.float32); L.api_trace(C.byref(f), ds, len(ds), out.ctypes.data); return out

class Waves:
    """Ripples for one dish. Time runs in fixed small steps so every frame is repeatable."""
    HZ = 960
    def __init__(s, N=512, c=1.35, damp=1.3, visc=0.05):
        s.N = N; yy, xx = np.mgrid[0:N, 0:N]; r = np.hypot((xx + .5) * 2 / N - 1, (yy + .5) * 2 / N - 1)
        s.mask = (r < 0.955).astype(np.float32); s.a, s.b, s.c = (np.zeros((N, N), np.float32) for _ in range(3)); s.o = np.zeros((N, N, 4), np.float32)
        s.cc = (c / s.HZ * N / 2) ** 2; s.damp = damp / s.HZ; s.visc = visc; s.k = 0; s.src = []
    def drop(s, t, x, y, r=0.05, amp=1.0, f=11.0, tau=0.085, delay=0.0): s.src.append((t, x, y, r, amp, f, tau))
    def to(s, t):
        n = int(round(t * s.HZ))
        while s.k < n:
            now = s.k / s.HZ
            for (t0, x, y, r, amp, f, tau) in s.src:
                q = now - t0
                if 0 <= q < tau * 6: L.api_push(s.b.ctypes.data, s.N, x, y, r, -amp * np.exp(-q / tau) * np.cos(2 * np.pi * f * q) * 4e-4)
            L.api_wave(s.a.ctypes.data, s.b.ctypes.data, s.c.ctypes.data, s.mask.ctypes.data, s.N, s.cc, s.damp, s.visc)
            s.a, s.b, s.c = s.b, s.c, s.a; s.k += 1
        L.api_waveout(s.b.ctypes.data, s.o.ctypes.data, s.mask.ctypes.data, s.N); return s.o

def films(d, fm, mc, hw, z, h, a=(1, 1, 1, 1)):
    """Lift the four rings to heights z with thickness h."""
    d.fmap = fm.ctypes.data; d.fn = fm.shape[1]; d.fcx, d.fcy = mc; d.fhw = hw; order = sorted(range(4), key=lambda k: -z[k]); d.nf = 4
    for i, k in enumerate(order): q = d.film[i]; q.z, q.h, q.a, q.map = z[k], h[k], a[k], k + 1
