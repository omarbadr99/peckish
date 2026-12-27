"""A whole day as ink: every meal is a pearl in one shallow dish, and gives off its four nutrients one after another. Fiber leaves first and ends outermost, then carbs, fats, protein.
Saves how much of each nutrient lies under every point of the dish."""
import numpy as np, sys, time, json, os
from ink import *
class Day:
    def __init__(s, meals, n=256, hw=1.0, depth=.09, grav=1.6, nu=5e-5, fk=2.5, seed=1, wall=.955, thick=.034, T=2.2, kick=.5):
        s.n = n; s.hw = hw; s.dx = 2 * hw / n; s.nz = max(8, int(round(depth / s.dx))); s.g = G(n, n, s.nz, s.dx); s.shape = (s.nz, n, n); z = lambda: np.zeros(s.shape, np.float32)
        s.u, s.v, s.w, s.c, s.q, s.d, s.e = (z() for _ in range(7)); s.t = 0.; s.grav, s.nu, s.fk, s.T, s.kick = grav, nu, fk, T, kick
        kx = np.cos(np.pi * np.arange(n) / n); kz = np.cos(np.pi * np.arange(s.nz) / s.nz); s.K = (2 * kz[:, None, None] + 2 * kx[None, :, None] + 2 * kx[None, None, :] - 6).astype(np.float32); s.K[0, 0, 0] = 1
        X = ((np.arange(n) + .5) * s.dx - hw).astype(np.float32); Z = ((np.arange(s.nz) + .5) * s.dx).astype(np.float32); m = np.ones(s.shape, np.float32)
        if wall: r = np.hypot(X[None, :], X[:, None]); m *= np.clip((wall - r) / s.dx + .5, 0, 1)[None]
        s.src = []; rs = np.random.RandomState(seed)
        for me in meals:
            R, b = me['R'], me['b']; pr = max(min(max(R * .12, .0132), .045), 1.6 * s.dx); zc = max(pr, min(depth - .35 * pr, depth)); k = int(pr * 2.1 / s.dx) + 4; i0, j0 = int((me['x'] + hw) / s.dx), int((me['y'] + hw) / s.dx); bx = (slice(0, s.nz), slice(max(j0 - k, 0), min(j0 + k + 1, n)), slice(max(i0 - k, 0), min(i0 + k + 1, n)))
            zz, yy, xx = np.meshgrid(Z - zc, X[bx[1]] - me['y'], X[bx[2]] - me['x'], indexing='ij'); rr = np.sqrt(zz ** 2 + yy ** 2 + xx ** 2) + 1e-6; m[bx] *= np.clip((rr - pr) / s.dx + .5, 0, 1); ph = np.arctan2(yy, xx); lat = zz / rr
            modes = [(q, rs.uniform(0, 6.28), rs.uniform(-1.2, 1.2), rs.uniform(.4, 1.) / q ** .4) for q in (2, 3, 4, 5, 6, 7, 9, 11, 13, 16, 19, 23)]; w = max(.4 * pr, 1.3 * s.dx); sh = np.clip((w - np.abs(rr - pr - w)) / max(s.dx, w * .5) + .5, 0, 1) * np.clip(1.2 - lat * 1.6, 0, 1)
            area = np.array([b[0] ** 2] + [b[i] ** 2 - b[i - 1] ** 2 for i in (1, 2, 3)]) * np.pi * R * R; s.src.append(dict(box=bx, sh=sh.astype(np.float32), ph=ph, lat=lat, modes=modes, vol=area * thick / s.dx ** 3, noise=[[noise3(sh.shape, .02 / s.dx, seed * 1000 + 31 * len(s.src) + 7 * a + c) for c in range(3)] for a in range(10)], near=np.exp(-np.maximum(rr - pr, 0) / .02).astype(np.float32)))
        s.mu = np.minimum(m, np.roll(m, 1, 2)); s.mv = np.minimum(m, np.roll(m, 1, 1)); s.mw = np.minimum(m, np.roll(m, 1, 0)); s.mu[:, :, 0] = 0; s.mv[:, 0] = 0; s.mw[0] = 0; s.m = m
        for f, k in ((s.u, 1), (s.v, 2), (s.w, 3)): f += .010 * noise3(s.shape, .16 / s.dx, seed * 10 + k)
        s.solid(); s.project()
    carry = Ink.carry
    def solid(s): s.u *= s.mu; s.v *= s.mv; s.w *= s.mw
    def project(s, src=()):
        L.ink_div(p(s.u), p(s.v), p(s.w), p(s.d), s.g); tot = 0.
        for b, k in src: s.d[b] -= k; tot += float(k.sum())
        if tot: s.d += tot / s.d.size
        h = dctn(s.d, type=2, workers=int(os.environ.get("OMP_NUM_THREADS", 4)), overwrite_x=True); h /= s.K; h[0, 0, 0] = 0; h = np.ascontiguousarray(idctn(h, type=2, workers=int(os.environ.get("OMP_NUM_THREADS", 4)), overwrite_x=True), np.float32); L.ink_grad(p(s.u), p(s.v), p(s.w), p(h), s.g)
    def step(s, dt):
        src = []; x = s.t / s.T
        if x < 1:
            for me in s.src:
                f = np.cumsum((me['vol'] / me['vol'].sum())[::-1]); y = x * x * (3 - 2 * x) * .3 + x * .7; k = min(int(np.searchsorted(f, y)), 3); hue = 3. - k
                a = sum(g * np.cos(m * me['ph'] + q + o * s.t * 3 + 2 * me['lat']) for m, q, o, g in me['modes']); e = me['sh'] * (np.clip(.60 + .42 * a, .05, 1.6)); r = e / e.sum() * me['vol'].sum() * dt / s.T            # volume given off this step, in cells
                c, q = s.c[me['box']], s.q[me['box']]; w = np.clip(r * 1.2, 0, 1) ; c += (1 - c) * np.minimum(1, w * 2.2); q += (hue * c - q) * np.minimum(1, w * 3.0); src.append((me['box'], (r / dt * s.dx).astype(np.float32)))
                j = s.t / .11; i = int(j) % 10; j -= int(j)
                for fl, n in ((s.u, 0), (s.v, 1), (s.w, 2)): fl[me['box']] += s.kick * dt * me['near'] * (me['noise'][i][n] * np.cos(j * np.pi / 2) + me['noise'][(i + 1) % 10][n] * np.sin(j * np.pi / 2))
        s.solid(); u, v, w = s.carry(s.u, (.5, 0, 0), dt), s.carry(s.v, (0, .5, 0), dt), s.carry(s.w, (0, 0, .5), dt); c, q = s.carry(s.c, (0, 0, 0), dt), s.carry(s.q, (0, 0, 0), dt); s.c, s.q = c, q
        L.ink_force(p(s.u), p(s.v), p(s.w), p(u), p(v), p(w), p(s.c), s.g, dt, s.grav, s.nu, s.fk, -99., -99., -99., 0.); s.solid(); s.project(src); s.t += dt
    def sums(s):
        """How much of each nutrient lies under every point (protein, fats, carbs, fiber), in units of depth."""
        h = np.clip(s.q / np.maximum(s.c, 1e-3), 0, 3); return np.stack([(s.c * np.maximum(0, 1 - np.abs(h - k))).sum(0) * s.dx for k in range(4)])
if __name__ == '__main__':
    import argparse; ap = argparse.ArgumentParser(); ap.add_argument('day'); ap.add_argument('out'); ap.add_argument('--n', type=int, default=256); ap.add_argument('--hw', type=float, default=1.0); ap.add_argument('--settle', type=float, default=1.0); ap.add_argument('--T', type=float, default=2.2); ap.add_argument('--kick', type=float, default=.5); ap.add_argument('--grav', type=float, default=1.6); ap.add_argument('--nu', type=float, default=5e-5); ap.add_argument('--thick', type=float, default=.034); ap.add_argument('--seed', type=int, default=1); a = ap.parse_args()
    D = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../film/data.json')))
    if a.day == 'one': c = dict(D['heroes']['1']['steps'][0]['cols'][0]); c['x'], c['y'] = .37 * 2 * a.hw / a.n, -.21 * 2 * a.hw / a.n; meals = [c]    # a little off the grid's own line, or the grid shows as a seam
    else: meals = D['month'][int(a.day)]['cols']
    print([(round(m['x'], 2), round(m['y'], 2), round(m['R'], 3), [round(v, 2) for v in m['b']]) for m in meals], flush=True); t0 = time.time(); s = Day(meals, n=a.n, hw=a.hw, wall=.955 if a.hw > .9 else 0, seed=a.seed, T=a.T, kick=a.kick, grav=a.grav, nu=a.nu, thick=a.thick); dt = 1 / 60
    for k in range(int((a.T + a.settle) * 60)): s.step(dt)
    np.save(a.out, s.sums().astype(np.float32)); print(s.shape, 'done', round(time.time() - t0, 1), 'fastest', round(float(np.abs(s.u).max()), 3))
