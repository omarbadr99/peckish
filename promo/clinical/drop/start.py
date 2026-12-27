import numpy as np, sys
from pendant import *
from scipy.optimize import brentq
def crit(a):
    """Bottom radius of the largest drop, by a coarse then a fine look."""
    b = np.linspace(1.2, 1.9, 36); v = []
    for q in b: y = shape(q, a); v.append(y[3, -1] if y is not None else 0)
    i = int(np.argmax(v)); return b[i], v[i]
def start(a, q, zt, pool, nr, nz, dx):
    bc, vc = crit(a); b = brentq(lambda b: shape(b, a)[3, -1] - q * vc, .7, bc, xtol=1e-4); y = shape(b, a); pr, pz = y[0], y[1] + zt - y[1, -1]
    d, rr, zz = sdf(np.r_[pr, 0], np.r_[pz, pz[-1]], nr, nz, dx); R = np.interp(zz, pz, pr, left=-1, right=-1); inside = (zz > pz[0]) & (zz < pz[-1]) & (rr < R); return np.minimum(np.where(inside, -d, d), zz - pool), vc
if __name__ == '__main__':
    dx, out = float(sys.argv[1]), sys.argv[2]; rmax, zmax, a, zt, pool = 7.5, 12.0, .6, 11.2, 2.55; nu = float(sys.argv[3]); tend = float(sys.argv[4]); nr, nz = round(rmax / dx), round(zmax / dx)
    f, vc = start(a, float(sys.argv[5]), zt, pool, nr, nz, dx); f.astype(np.float32).tofile(out + '.phi0'); print('critical', round(vc, 2))
    open(out + '.set', 'w').write(' '.join(map(str, [rmax, zmax, dx, SIG, nu, G, a, zt, float(sys.argv[6]), tend, .25, 5.6, .5])))
