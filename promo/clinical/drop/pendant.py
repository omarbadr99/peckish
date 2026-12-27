"""The hanging drop at rest: Young-Laplace shapes from small to the largest one the tip can hold, and the starting field for the simulation."""
import numpy as np, sys
from scipy.integrate import solve_ivp
from scipy.interpolate import interp1d
from scipy.spatial import cKDTree
SIG, G = 0.072, 9.81e-3
def shape(b, a, sig=SIG, smax=14):
    """Profile from the lowest point up, until it is back at the tip's edge. b is the radius of curvature at the bottom."""
    def f(s, y): r, z, p, v = y; k = 1 / b if r < 1e-6 else np.sin(p) / r; return [np.cos(p), np.sin(p), 2 / b - G / sig * z - k, np.pi * r * r * np.sin(p)]
    ev = lambda s, y: y[0] - a
    ev.terminal = False; ev.direction = -1
    o = solve_ivp(f, (0, smax), [0, 0, 0, 0], events=ev, max_step=.02, rtol=1e-9, atol=1e-10)
    if not len(o.t_events[0]): return None
    s = o.t_events[0][0]; k = o.t < s; y = np.hstack([o.y[:, k], o.y_events[0][0][:, None]]); return y            # r, z, psi, volume
def family(a, sig=SIG):
    """All shapes by volume, up to the critical one."""
    bs = np.linspace(a * 1.02, 4.0, 700); out = []
    for b in bs:
        y = shape(b, a, sig)
        if y is None: continue
        out.append((y[3, -1], b, y[1, -1]))
    return np.array(out)
def sdf(pr, pz, nr, nz, dx):
    """Signed distance on the grid from a closed outline (negative inside)."""
    s = np.r_[0, np.cumsum(np.hypot(np.diff(pr), np.diff(pz)))]; t = np.linspace(0, s[-1], 6000); R, Z = np.interp(t, s, pr), np.interp(t, s, pz); r, z = (np.arange(nr) + .5) * dx, (np.arange(nz) + .5) * dx; rr, zz = np.meshgrid(r, z)
    d, _ = cKDTree(np.c_[R, Z]).query(np.c_[rr.ravel(), zz.ravel()]); return d.reshape(nz, nr), rr, zz
if __name__ == '__main__':
    a = float(sys.argv[1]) if len(sys.argv) > 1 else .6
    F = family(a); i = F[:, 0].argmax(); print('largest volume', F[i, 0].round(2), 'b', F[i, 1].round(3), 'length', F[i, 2].round(2), 'as a ball r =', ((3 * F[i, 0] / 4 / np.pi) ** (1 / 3)).round(3)); y = shape(F[i, 1], a); print('widest', y[0].max().round(3))
    for q in (.3, .5, .7, .9, .98): k = np.abs(F[:i + 1, 0] - q * F[i, 0]).argmin(); y = shape(F[k, 1], a); print(q, 'V', F[k, 0].round(2), 'b', F[k, 1].round(3), 'len', F[k, 2].round(2), 'wide', y[0].max().round(3))
