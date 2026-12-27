"""Colour seeping out of the pearl: heavy dye in still, shallow water. Four dyes follow one another, so they end up in order: fiber leads, then carbs, fats, protein."""
import numpy as np, ctypes as C, sys, time, os
from scipy.fft import dctn, idctn
L = C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'libink.so')); P = C.c_void_p; F = C.c_float
class G(C.Structure): _fields_ = [('nx', C.c_int), ('ny', C.c_int), ('nz', C.c_int), ('dx', F)]
L.ink_carry.argtypes = [P] * 7 + [C.POINTER(G)] + [F] * 4 + [C.c_int]; L.ink_div.argtypes = [P] * 4 + [C.POINTER(G)]; L.ink_grad.argtypes = [P] * 4 + [C.POINTER(G)]; L.ink_force.argtypes = [P] * 7 + [C.POINTER(G)] + [F] * 8
p = lambda a: a.ctypes.data
def noise3(shape, cells, seed):
    """Smooth random field, cubic between coarse random points."""
    from scipy.ndimage import zoom
    r = np.random.RandomState(seed).standard_normal([max(4, int(round(s / cells)) + 3) for s in shape]).astype(np.float32); z = zoom(r, [s / (q - 2) for s, q in zip(shape, r.shape)], order=3); return z[tuple(slice(0, s) for s in shape)]
class Ink:
    def __init__(s, n=256, hw=0.56, depth=0.118, br=0.036, bz=0.104, grav=2.2, nu=2.5e-5, fk=5.0, seed=2, kick=1.1):
        s.n = n; s.hw = hw; s.dx = 2 * hw / n; s.nz = int(round(depth / s.dx)); s.g = G(n, n, s.nz, s.dx); s.shape = (s.nz, n, n); z = lambda: np.zeros(s.shape, np.float32)
        s.u, s.v, s.w, s.c, s.q, s.a, s.b, s.d, s.e, s.f = (z() for _ in range(10)); s.t = 0.0; s.br = br / s.dx; s.bc = hw / s.dx - .5; s.bz = bz / s.dx - .5; s.grav, s.nu, s.fk = grav, nu, fk
        kx = np.cos(np.pi * np.arange(n) / n); kz = np.cos(np.pi * np.arange(s.nz) / s.nz); s.K = (2 * kz[:, None, None] + 2 * kx[None, :, None] + 2 * kx[None, None, :] - 6).astype(np.float32); s.K[0, 0, 0] = 1
        r = int(s.br * 1.9) + 4; i0 = int(s.bc) - r; s.box = (slice(0, s.nz), slice(i0, i0 + 2 * r + 2), slice(i0, i0 + 2 * r + 2)); zz, yy, xx = np.mgrid[0:s.nz, i0:i0 + 2 * r + 2, i0:i0 + 2 * r + 2].astype(np.float32); s.X, s.Y, s.Z = xx - s.bc, yy - s.bc, zz - s.bz; s.rr = np.sqrt(s.X ** 2 + s.Y ** 2 + s.Z ** 2)
        s.ph = np.arctan2(s.Y, s.X); rs = np.random.RandomState(seed); s.modes = [(m, rs.uniform(0, 6.28), rs.uniform(-.9, .9), rs.uniform(.5, 1.0) / m ** .35) for m in (1, 2, 3, 4, 5, 6, 7, 9, 11, 13, 16, 19)]
        s.kick = kick; bs = s.X.shape; s.N = [[noise3(bs, 0.017 / s.dx, seed * 100 + 7 * a + b) for b in range(3)] for a in range(24)]; s.near = np.exp(-np.maximum(s.rr - s.br, 0) / (0.022 / s.dx)) * (s.rr > s.br)
        amp = 0.016                                             # the water is never perfectly still
        for f, k in ((s.u, 1), (s.v, 2), (s.w, 3)): f += amp * noise3(s.shape, 0.10 / s.dx, seed * 10 + k) + .5 * amp * noise3(s.shape, 0.045 / s.dx, seed * 10 + k + 5)
        s.u[:, :, 0] = 0; s.v[:, 0] = 0; s.w[0] = 0; s.project()
    def carry(s, f, off, dt):
        L.ink_carry(p(s.u), p(s.v), p(s.w), p(f), None, None, p(s.d), s.g, dt, *off, 0); L.ink_carry(p(s.u), p(s.v), p(s.w), p(s.d), None, None, p(s.e), s.g, -dt, *off, 0); o = np.empty_like(f); L.ink_carry(p(s.u), p(s.v), p(s.w), p(f), p(s.d), p(s.e), p(o), s.g, dt, *off, 1); return o
    def project(s):
        L.ink_div(p(s.u), p(s.v), p(s.w), p(s.d), s.g); h = dctn(s.d, type=2, workers=4, overwrite_x=True); h /= s.K; h[0, 0, 0] = 0; h = np.ascontiguousarray(idctn(h, type=2, workers=4, overwrite_x=True), np.float32); L.ink_grad(p(s.u), p(s.v), p(s.w), p(h), s.g)
    def feed(s, dt, rate, hue):
        if rate <= 0: return
        n = sum(a * np.cos(m * s.ph + f + w * s.t * 1.5) for m, f, w, a in s.modes); n = 1 / (1 + np.exp(-(n - .15) * 2.2))
        sh = np.clip(1.8 - np.abs(s.rr - s.br - 1.0), 0, 1) * (s.Z < s.br * .45); k = np.clip(sh * n * rate * dt, 0, 1); c, q = s.c[s.box], s.q[s.box]; c += (1 - c) * k; q += (hue * c - q) * np.minimum(1, k * 1.5)
    def step(s, dt, rate, hue):
        s.feed(dt, rate, hue); x = s.t / .13; a = int(x) % 24; b = (a + 1) % 24; x -= int(x)
        for f, i in ((s.u, 0), (s.v, 1), (s.w, 2)): f[s.box] += (s.kick * dt * min(1, rate / 10)) * s.near * (s.N[a][i] * np.cos(x * np.pi / 2) + s.N[b][i] * np.sin(x * np.pi / 2))
        s.w[0] = 0; u, v, w = s.carry(s.u, (.5, 0, 0), dt), s.carry(s.v, (0, .5, 0), dt), s.carry(s.w, (0, 0, .5), dt); c, q = s.carry(s.c, (0, 0, 0), dt), s.carry(s.q, (0, 0, 0), dt); s.c, s.q = c, q
        L.ink_force(p(s.u), p(s.v), p(s.w), p(u), p(v), p(w), p(s.c), s.g, dt, s.grav, s.nu, s.fk, s.bc, s.bc, s.bz, s.br); s.project(); s.t += dt
def plan(t):
    """Which dye leaves the pearl, and how fast: 3 fiber, 2 carbs, 1 fats, 0 protein."""
    h = np.interp(t, [0, .30, .42, 1.15, 1.35, 2.05, 2.30, 9], [3, 3, 2, 2, 1, 1, 0, 0]); r = np.interp(t, [0, .15, 2.9, 3.6], [6, 26, 26, 0]); return r, h
if __name__ == '__main__':
    n = int(sys.argv[1]); T = float(sys.argv[2]); out = sys.argv[3]; every = int(sys.argv[4]) if len(sys.argv) > 4 else 2; I = Ink(n); dt = 1 / 60; N = int(T * 60); t0 = time.time(); keep = []
    print(I.shape)
    for k in range(N):
        r, h = plan(I.t); I.step(dt, r, h)
        if k % every == every - 1: keep.append(np.stack([I.c, np.where(I.c > 1e-3, I.q / np.maximum(I.c, 1e-3), 3)], -1).astype(np.float16))
        if k % 30 == 0: print(k, round(time.time() - t0, 1), 'dye', round(float(I.c.sum() * I.dx ** 3), 6), 'fastest', round(float(np.abs(I.w).max()), 3), round(float(np.abs(I.u).max()), 3), flush=True)
    np.save(out, np.array(keep)); print('done', round(time.time() - t0, 1))
