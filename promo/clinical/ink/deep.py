"""Colour bleeding out of the pearl in deep, still water, seen from the side."""
import numpy as np, sys, time, os
from ink import *
L.ink_visc.argtypes = [P, P, P, C.POINTER(G), F, F, F]
class Deep:
    def __init__(s, res=400, hw=.15, top=.075, bot=.42, br=.036, grav=.30, nu=6.7e-5, seed=3, out=.030, still=.004, spots=14, lift=-.1, tight=1., lat=-.62, band=.30, uneven=.45, kind='ring'):
        s.dx = 1 / res; n = int(round(2 * hw * res / 8)) * 8; s.nz = int(round((top + bot) * res / 8)) * 8; s.n = n; s.hw = n * s.dx / 2; s.g = G(n, n, s.nz, s.dx); s.shape = (s.nz, n, n); z = lambda: np.zeros(s.shape, np.float32)
        s.u, s.v, s.w, s.c, s.q, s.d, s.e = (z() for _ in range(7)); s.t = 0.; s.br = br * res; s.bc = n / 2 - .5; s.bz = bot * res - .5; s.grav, s.nu, s.out = grav, nu, out
        kx = np.cos(np.pi * np.arange(n) / n); kz = np.cos(np.pi * np.arange(s.nz) / s.nz); s.K = (2 * kz[:, None, None] + 2 * kx[None, :, None] + 2 * kx[None, None, :] - 6).astype(np.float32); s.K[0, 0, 0] = 1
        r = int(s.br * 1.5) + 4; i0 = int(s.bc) - r; k0 = int(s.bz) - r; k1 = min(s.nz, k0 + 2 * r + 2); s.box = (slice(k0, k1), slice(i0, i0 + 2 * r + 2), slice(i0, i0 + 2 * r + 2)); zz, yy, xx = np.mgrid[k0:k1, i0:i0 + 2 * r + 2, i0:i0 + 2 * r + 2].astype(np.float32); s.X, s.Y, s.Z = xx - s.bc, yy - s.bc, zz - s.bz; s.rr = np.sqrt(s.X ** 2 + s.Y ** 2 + s.Z ** 2) + 1e-6
        rs = np.random.RandomState(seed); N = s.N = spots; s.dirs = rs.standard_normal((N, 3)); s.dirs[:, 2] = s.dirs[:, 2] * .45 + lift; s.dirs /= np.linalg.norm(s.dirs, axis=1)[:, None]; s.sharp = rs.uniform(40, 160, N) * tight; s.amp = rs.uniform(.3, 1, N); s.ph = rs.uniform(0, 6.28, N); s.om = rs.uniform(.4, 1.1, N); s.on = np.sort(rs.uniform(0, 1.1, N)); s.on[0] = 0; s.lat, s.band, s.uneven, s.kind = lat, band, uneven, kind; s.modes = [(m, rs.uniform(0, 6.28), rs.uniform(-.5, .5), rs.uniform(.4, 1.) / m ** .5) for m in (1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13)]
        s.shell = np.clip((.0054 - np.abs(s.rr * s.dx - br - .0043)) / max(s.dx, .0025) + .5, 0, 1).astype(np.float32); s.D = np.stack([s.X, s.Y, s.Z], -1) / s.rr[..., None]
        for f, k in ((s.u, 1), (s.v, 2), (s.w, 3)): f += still * noise3(s.shape, .10 / s.dx, seed * 10 + k)
        s.u[:, :, 0] = 0; s.v[:, 0] = 0; s.w[0] = 0; s.project()
    carry = Ink.carry
    def project(s, src=None):
        L.ink_div(p(s.u), p(s.v), p(s.w), p(s.d), s.g)
        if src is not None: s.d[s.box] -= src; s.d += src.sum() / s.d.size
        h = dctn(s.d, type=2, workers=4, overwrite_x=True); h /= s.K; h[0, 0, 0] = 0; h = np.ascontiguousarray(idctn(h, type=2, workers=4, overwrite_x=True), np.float32); L.ink_grad(p(s.u), p(s.v), p(s.w), p(h), s.g)
    def ring(s):
        """Where the colour gets out: a soft band on the underside, uneven all the way round."""
        lat = s.D[..., 2]; phi = np.arctan2(s.D[..., 1], s.D[..., 0]); a = np.zeros_like(lat)
        for m, f, o, g in s.modes: a += g * np.cos(m * phi + f + o * s.t + 2.0 * lat * m ** .5)
        return np.exp(-((lat - s.lat) / s.band) ** 2) * np.clip(.62 + s.uneven * a, 0, 1.2)
    def spots(s):
        """Where the colour gets out: a few dozen soft spots, mostly on the underside, waxing and waning."""
        a = np.zeros(s.rr.shape, np.float32)
        for d, k, m, f, o, t in zip(s.dirs, s.sharp, s.amp, s.ph, s.om, s.on): g = min(max((s.t - t) / .5, 0), 1); a = np.maximum(a, g * g * (3 - 2 * g) * m * (.6 + .4 * np.sin(o * s.t + f)) * np.exp(k * ((s.D @ d.astype(np.float32)) - 1)))
        return a
    def visc(s, f, dt):
        n = s.nu * dt / s.dx ** 2; k = 1
        while (k * k + k) / 2 / 6 < n * 1.05: k += 1
        q = 2 / (k * k + k); a = f; b = np.empty_like(f); L.ink_visc(p(b), p(a), p(a), s.g, 1, 0, q * n); y0, y1 = a, b; buf = np.empty_like(f)
        for j in range(2, k + 1): L.ink_visc(p(buf), p(y1), p(y0), s.g, (2 * j - 1) / j, (1 - j) / j, (2 * j - 1) / j * q * n); y0, y1, buf = y1, buf, y0
        return y1
    def step(s, dt, rate, hue):
        src = None
        if rate > 0:                                   # rate is how far open the pearl is, 0 to 1; weak places give off weak colour, so nothing starts with a hard edge
            k = np.clip(getattr(s, s.kind)(), 0, 1) * s.shell; ct = k * rate; c, q = s.c[s.box], s.q[s.box]; up = np.maximum(ct - c, 0) * (1 - np.exp(-22 * dt)); c += up; q += (hue * c - q) * np.minimum(1, up * 3 + ct * .5); src = ct * s.out * 112 * s.dx
        u, v, w = s.carry(s.u, (.5, 0, 0), dt), s.carry(s.v, (0, .5, 0), dt), s.carry(s.w, (0, 0, .5), dt); c, q = s.carry(s.c, (0, 0, 0), dt), s.carry(s.q, (0, 0, 0), dt); s.c, s.q = c, q
        u, v, w = s.visc(u, dt), s.visc(v, dt), s.visc(w, dt)
        L.ink_force(p(s.u), p(s.v), p(s.w), p(u), p(v), p(w), p(s.c), s.g, dt, s.grav, 0., 0., s.bc, s.bc, s.bz, s.br); s.project(src); s.t += dt
def plan(t, gap=1.05, on=.80, sizes=(.60, 1.0, .80, 1.0)):
    """Four slow breaths, one for each nutrient: fiber, carbs, fats, protein."""
    k = int(t / gap); x = t - k * gap
    if k > 3: return 0., 0.
    e = np.clip(x / (on * (.7 + .3 * sizes[k])), 0, 1); return float(np.sin(np.pi * e) ** 1.4 * (.45 + .55 * sizes[k])), 3. - k
def pack(D, path, k):
    """One moment on disk: the box that holds colour, amount (square root) and hue in 8 bits each."""
    on = D.c > 1.5e-5; z = np.flatnonzero(on.any((1, 2))); f = open(f'{path}/{k:04d}', 'wb')
    if not len(z): np.array([0] * 6, np.int32).tofile(f); return
    y = np.flatnonzero(on.any((0, 2))); x = np.flatnonzero(on.any((0, 1))); b = [z[0], z[-1] + 1, y[0], y[-1] + 1, x[0], x[-1] + 1]; w = (slice(b[0], b[1]), slice(b[2], b[3]), slice(b[4], b[5])); c = D.c[w]
    np.array(b, np.int32).tofile(f); (np.sqrt(np.clip(c, 0, 1)) * 255 + .5).astype(np.uint8).tofile(f); (np.clip(np.where(c > 1e-3, D.q[w] / np.maximum(c, 1e-3), 3), 0, 3) * 85 + .5).astype(np.uint8).tofile(f)
if __name__ == '__main__':
    import argparse; ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('--res', type=int, default=400); ap.add_argument('--T', type=float, default=5); ap.add_argument('--every', type=int, default=25); ap.add_argument('--grav', type=float, default=.30); ap.add_argument('--nu', type=float, default=6.7e-5); ap.add_argument('--push', type=float, default=.030); ap.add_argument('--seed', type=int, default=3); ap.add_argument('--spots', type=int, default=14); ap.add_argument('--lift', type=float, default=-.1); ap.add_argument('--tight', type=float, default=1.); ap.add_argument('--rate', type=float, default=1.); ap.add_argument('--lat', type=float, default=-.62); ap.add_argument('--band', type=float, default=.3); ap.add_argument('--uneven', type=float, default=.45); ap.add_argument('--gap', type=float, default=1.05); ap.add_argument('--hw', type=float, default=.15); ap.add_argument('--top', type=float, default=.075); ap.add_argument('--pack', default=''); a = ap.parse_args()
    D = Deep(a.res, hw=a.hw, top=a.top, grav=a.grav, nu=a.nu, out=a.push, seed=a.seed, spots=a.spots, lift=a.lift, tight=a.tight, lat=a.lat, band=a.band, uneven=a.uneven); dt = 1 / 60; t0 = time.time(); keep = []; os.environ.setdefault('OMP_NUM_THREADS', '4'); print(D.shape, flush=True)
    for k in range(int(a.T * 60)):
        r, h = plan(D.t, a.gap); D.step(dt, r * a.rate, h)
        if a.pack: pack(D, a.pack, k)
        elif k % a.every == a.every - 1: keep.append(np.stack([D.c, np.where(D.c > 1e-3, D.q / np.maximum(D.c, 1e-3), 3)], -1).astype(np.float16))
        if k % 60 == 0: print(k, round(time.time() - t0, 1), 'dye', round(float(D.c.sum() * D.dx ** 3), 7), 'down', round(float(-D.w.min()), 3), 'side', round(float(np.abs(D.u).max()), 3), flush=True)
    if not a.pack: np.save(a.out, np.array(keep))
    print('done', round(time.time() - t0, 1))
