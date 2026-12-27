"""The simulated drop as tables the renderer can read: distances in film units, one table per moment."""
import sys, os; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(1,os.path.join(HERE,'../film'))
import numpy as np, os, sys
from scipy.ndimage import distance_transform_edt
MM = 1 / 21.6                                   # one millimetre of the simulation in film units
class Drop:
    def __init__(s, path, zf=0.022):
        h = np.fromfile(path, np.int32, 4); s.nr, s.nz = int(h[0]), int(h[1]); rec = 4 + s.nr * s.nz + s.nz; d = np.memmap(path, np.float32, 'r', 16); n = len(d) // rec; d = d[:n * rec].reshape(n, rec)
        s.t = d[:, 0].copy(); s.w = d[:, 4 + s.nr * s.nz:].copy(); s.raw = d[:, 4:4 + s.nr * s.nz].reshape(n, s.nz, s.nr); s.dxm = 0.05 if s.nz >= 200 else 0.1; s.dx = s.dxm * MM; s.zf = zf; s.C = {}
    def tab(s, k):
        """Table number k, with true distances also far from the surface."""
        if k not in s.C:
            f = s.raw[k].astype(np.float32); B = 8 * s.dxm; far = np.abs(f) > B; d = distance_transform_edt(far) * s.dxm + B - s.dxm; f = np.where(far, np.sign(f) * d, f)
            if len(s.C) > 40: s.C.pop(next(iter(s.C)))
            s.C[k] = np.ascontiguousarray(f * MM, np.float32)
        return s.C[k]
    def at(s, ms):
        """Between two stored moments the distances are blended."""
        x = np.interp(ms, s.t, np.arange(len(s.t))); k = min(int(x), len(s.t) - 2); a = x - k; return s.tab(k) * np.float32(1 - a) + s.tab(k + 1) * np.float32(a)
    def z(s, mm): return s.zf + mm * MM
