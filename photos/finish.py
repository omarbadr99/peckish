"""From a picture to a photo for the app: the plate found and cut with the same margin everywhere, white made white, one large and one small file, and its tone.

  python photos/finish.py        does all pictures in the working folder again, for example after a change here

draft/manage/photo.mjs cuts the photos made in the meal manager in the same way.
"""
import argparse, json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

BIG, SMALL = 640, 192
PLATE = .9  # how much of the photo's width the plate takes up, so that all of it lies under the glass

# ── The plate ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
# The table is a warm off-white and the plate a plain white: from the edge of the picture inwards, the plate begins where the warmth ends.
W, N = 320, 240
A = np.linspace(0, 2 * np.pi, N, endpoint=False); CA, SA = np.cos(A), np.sin(A)


def small(im):
    """How warm and how bright the picture is at each place, a little blurred."""
    a = np.asarray(im.convert("RGB").resize((W, W), Image.LANCZOS)).astype(np.float32)
    return gaussian_filter((a[..., 0] - a[..., 2]) / np.maximum(a.max(2), 1), 1.0), gaussian_filter(a.mean(2), 1.0)


def rays(cx, cy, rr):
    x = cx + rr[None] * CA[:, None]; y = cy + rr[None] * SA[:, None]; return x, y, (x >= 1) & (x <= W - 2) & (y >= 1) & (y <= W - 2)


def through(p, q, s):
    """The circle through three points."""
    (ax, ay), (bx, by), (cx, cy) = p, q, s; d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by))
    if abs(d) < 1e-6: return None
    a, b, c = ax * ax + ay * ay, bx * bx + by * by, cx * cx + cy * cy
    x = (a * (by - cy) + b * (cy - ay) + c * (ay - by)) / d; y = (a * (cx - bx) + b * (ax - cx) + c * (bx - ax)) / d; return x, y, np.hypot(ax - x, ay - y)


def nearest(x, y, w, c, rounds):
    """The circle closest to these points, starting from c."""
    for _ in range(rounds):
        cx, cy, r = c; d = np.hypot(x - cx, y - cy); v = w(d - r) if callable(w) else w
        u = np.linalg.lstsq(np.stack([-(x - cx) / d, -(y - cy) / d, -np.ones_like(d)], 1) * v[:, None], -(d - r) * v, rcond=None)[0]; c = cx + u[0], cy + u[1], r + u[2]
    return c


def agreed(warm, light):
    """A first guess: up to four edges in every direction, then the circle that most directions agree on. A rim has an outer and an inner edge, the outer one counts."""
    k = 4; rr = np.arange(W * .30, W * .54, .5); x, y, ok = rays(W / 2, W / 2, rr); w = map_coordinates(warm, [y, x], order=1, mode="nearest"); l = map_coordinates(light, [y, x], order=1, mode="nearest")
    s = np.clip((w[:, k:] - w[:, :-k]) / .05, 0, 1) + .7 * np.clip(np.abs(l[:, k:] - l[:, :-k]) / 22, 0, 1); s[~(ok[:, k:] & ok[:, :-k])] = 0; mid = rr[k // 2: k // 2 + s.shape[1]]; P, who, much = [], [], []
    for n in range(N):
        v = s[n].copy()
        for _ in range(4):
            j = int(v.argmax())
            if v[j] < .22: break
            P.append((W / 2 + mid[j] * CA[n], W / 2 + mid[j] * SA[n])); who.append(n); much.append(min(1, v[j])); v[max(0, j - 7): j + 8] = 0
    if len(P) < 40: return None
    P, who, much = np.array(P), np.array(who), np.array(much); R = np.random.default_rng(1); got = []
    def votes(c): t = np.zeros(N); np.maximum.at(t, who, np.exp(-((np.hypot(P[:, 0] - c[0], P[:, 1] - c[1]) - c[2]) / 1.3) ** 2) * much); return t.sum() / N
    for _ in range(2600):
        t = R.integers(0, len(P), 3); n = np.sort(who[t])
        if min(n[1] - n[0], n[2] - n[1], n[0] + N - n[2]) < N / 9: continue
        c = through(*P[t])
        if c and np.hypot(c[0] - W / 2, c[1] - W / 2) < W * .07 and W * .33 < c[2] < W * .495: got.append((votes(c), *c))
    if not got: return None
    got.sort(reverse=True); far = max((g for g in got[:400] if g[0] > got[0][0] * .74), key=lambda g: g[3])
    c = max(g for g in got if abs(g[3] - far[3]) < 3 and np.hypot(g[1] - far[1], g[2] - far[2]) < 4)[1:]
    return nearest(P[:, 0], P[:, 1], lambda e: np.exp(-(e / 1.6) ** 2) * much, c, 6)


def closer(warm, light, start=None):
    """Middle, radius and how sure (0 to 1), with the plate's own white as the measure of where the table ends."""
    q = 26; table = np.median(np.concatenate([warm[a, b].ravel() for a in (slice(q), slice(-q, None)) for b in (slice(q), slice(-q, None))])); cx, cy, R0 = start or (W / 2, W / 2, W * .41); best = None; k = 4
    for turn in range(3):
        rr = np.arange(W * .30, W * .56, .5); x, y, ok = rays(cx, cy, rr); w = map_coordinates(warm, [y, x], order=1, mode="nearest"); l = map_coordinates(light, [y, x], order=1, mode="nearest")
        ring = (rr > R0 * .88) & (rr < R0 * .97)
        if not ring.any(): break  # smaller than what is looked at here
        plate = np.quantile(w[:, ring], .35); s = np.clip((w[:, k:] - w[:, :-k]) / max(table - plate, .02), 0, 1) + .35 * np.clip(np.abs(l[:, k:] - l[:, :-k]) / 30, 0, 1)
        s[~ok[:, k:]] = -1; mid = rr[k // 2: k // 2 + s.shape[1]]; s = s - np.abs(mid - R0)[None] / (W * .05) * .25 if turn or start else s + mid[None] / W * .6
        j = s.argmax(1); r = mid[j]; good = s[np.arange(N), j] > .25
        if good.sum() < 40: break
        px, py = cx + r * CA, cy + r * SA; v = good * (np.abs(r - np.median(r[good])) < W * .06).astype(float)
        for _ in range(12):
            if (v > .05).sum() < 30: break
            M = np.stack([px, py, np.ones(N)], 1) * v[:, None]; c = np.linalg.lstsq(M, (px * px + py * py) * v, rcond=None)[0]; a, b = c[0] / 2, c[1] / 2
            c = nearest(px, py, v, (a, b, np.sqrt(max(1, c[2] + a * a + b * b))), 4); e = np.abs(np.hypot(px - c[0], py - c[1]) - c[2]); v = good / (1 + (e / 1.2) ** 4)
        else: cx, cy, R0 = c; best = cx / W, cy / W, R0 / W, float((e[good] < 2).mean() * good.mean())
    return best or (.5, .5, .41, 0.)


def rim(im):
    """Middle and radius of the plate, as parts of the picture's width, and how sure that is. A small cup is looked at again from closer by."""
    x, y, r, sure = found(im)
    if sure < .6:
        q = im.width // 8; a, b, c, more = found(im.crop((q, q, im.width - q, im.width - q)))
        if more > sure: x, y, r, sure = .125 + .75 * a, .125 + .75 * b, .75 * c, more
    return x, y, r, sure


def found(im):
    """The same for a plate of the usual size. From two starts: the surer one counts, and of two sure ones the outer one."""
    warm, light = small(im); a, g = closer(warm, light), agreed(warm, light); b = closer(warm, light, g) if g else a
    return b if b[3] > a[3] + .02 or (b[3] > a[3] - .12 and b[2] > a[2] + .012) else a


# ── White ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
v = np.arange(256) / 255; LIGHT = np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4).astype(np.float32); SEEN = np.array([.2126, .7152, .0722], np.float32)
WARM = np.array([1.0, .985, .955], np.float32)  # late morning: white, and a touch warm


def daylight(im, rich=1.12, level=.80):
    """The empty ring of the plate says what white is, in its light and in its shade. The food keeps its own colours, a little richer."""
    a = LIGHT[np.asarray(im.convert("RGB").resize((160, 160), Image.BILINEAR))]; y, x = np.mgrid[0:160, 0:160]; r = np.hypot(x - 79.5, y - 79.5) / 80 / PLATE; p = a[(r > .78) & (r < .97)]; hi, lo = p.max(1), p.min(1)
    p = np.maximum(p[((hi - lo) / np.maximum(hi, 1e-4) < .45) & (hi > .12)], 1e-4); cast, q = [(-.14, 0), (-.01, 0), (.13, 0)], np.log(level)
    if len(p) >= 300:
        L = np.log(p @ SEEN); q = np.quantile(L, .6); w = np.ones(len(p)); cast = []
        for c in range(3):
            d = np.log(p[:, c]) - L
            for _ in range(3): b, m = np.polyfit(L - q, d, 1, w=w) if L.std() > .05 else (0., np.average(d, weights=w ** 2)); w = 1 / (1 + np.abs(d - m - b * (L - q)) / .04)
            cast.append((float(m), float(np.clip(b, -.3, .3))))
    a = np.maximum(LIGHT[np.asarray(im.convert("RGB"))], 1e-5); off = np.clip(np.log(a @ SEEN) - q, -2.2, .4); b = a * np.array([np.exp(-m) for m, _ in cast], np.float32)
    # the shade is bluer than the light: that goes where there is no colour of its own, never from the food
    plain = np.clip(1.5 - (b.max(2) - b.min(2)) / np.maximum(b.max(2), 1e-4) / .22, 0, 1) * (b[..., 2] >= b[..., 0] * .9)
    a = b * np.stack([WARM[c] * np.exp(-cast[c][1] * off * plain) for c in range(3)], -1) * np.clip(level / np.exp(q), .8, 1.5); a = np.where(a > .8, .8 + .2 * np.tanh((a - .8) / .2), a)
    a = np.clip(a, 0, 1); s = np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055); m = (s @ np.array([.299, .587, .114], np.float32))[..., None]; c = s.max(2) - s.min(2)
    return Image.fromarray((np.clip(m + (s - m) * (1 + (rich - 1) * np.clip(1.25 - c, 0, 1))[..., None], 0, 1) * 255 + .5).astype(np.uint8))


def clean(im):
    """What is left of blue or violet in the shade of the plate goes, and the table becomes a quiet off-white, or the plate looks blue beside it."""
    a = np.asarray(im).astype(np.float32); n = a.shape[0]; y, x = np.mgrid[0:n, 0:n]; r = np.hypot(x - n / 2 + .5, y - n / 2 + .5) / (n / 2); hi, lo = a.max(2), a.min(2)
    white = (a @ np.array([.299, .587, .114], np.float32))[..., None] * np.array([1.006, 1.0, .985], np.float32)
    cool = np.clip((a[..., 2] - a[..., 0]) / np.maximum(hi, 1) / .05 + .9, 0, 1) * np.clip((.26 - (hi - lo) / np.maximum(hi, 1)) / .10, 0, 1) * np.clip((hi - 70) / 60, 0, 1)
    return Image.fromarray(np.clip(a + (white - a) * np.maximum(cool, np.clip((r - PLATE - .004) / .012, 0, 1) * .62)[..., None] + .5, 0, 255).astype(np.uint8))


# ── The tone ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
def tone(im):
    """Which of the eight quiet tones goes with the food. The same rule as Globe.tone in draft/globe.js."""
    a = np.asarray(im.convert("RGB").resize((192, 192), Image.LANCZOS)).astype(int)[::2, ::2]; y, x = np.mgrid[0:192:2, 0:192:2]; a = a[np.hypot(x / 192 - .5, y / 192 - .5) <= .34]; n = len(a)
    hi = a.max(1); d = hi - a.min(1); k = (d >= 34) & (hi >= 40); a, hi, d = a[k], hi[k], d[k]
    if not len(a): return 6
    r, g, b = a.T; h = np.where(hi == r, ((g - b) / d + 6) % 6, np.where(hi == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    t = np.select([(h > 295) | (h < 4), h < 24, h < 40, h < 60, h < 95, h < 170], [5, 3, np.where((hi > 170) & (d > 90), 2, 4), np.where(hi > 150, 2, 4), 0, 1], 5)
    s = np.bincount(t, weights=d, minlength=8); return int(s.argmax()) if s.max() > n * 6 else 6


class Finish:
    def __init__(s, work): s.out = Path(work) / "ready"; (s.out / "s").mkdir(parents=True, exist_ok=True); s.note = s.out / "photos.json"

    def one(s, i, im):
        im = im.convert("RGB"); w = im.width; x, y, r, sure = rim(im)
        if sure < .4: x = y = .5; r = .41  # no clear rim: where it mostly is
        h = min(r / PLATE, .52); box = [(x - h) * w, (y - h) * w, (x + h) * w, (y + h) * w]; pad = int(max(0, -box[0], -box[1], box[2] - w, box[3] - w)) + 2
        # a plate a little off the middle: the missing strip of table is its own mirror image
        a = np.pad(np.asarray(im), ((pad, pad), (pad, pad), (0, 0)), mode="symmetric"); big = clean(daylight(Image.fromarray(a).resize((BIG, BIG), Image.LANCZOS, box=[v + pad for v in box])))
        little = big.resize((SMALL, SMALL), Image.LANCZOS); big.save(s.out / f"{i}.webp", quality=84, method=6); little.save(s.out / "s" / f"{i}.webp", quality=82, method=6)
        got = json.loads(s.note.read_text("utf8")) if s.note.exists() else {}; got[i] = {"rim": round(sure, 2), "size": round(2 * r, 3), "tone": tone(little)}; s.note.write_text(json.dumps(got), "utf8"); return got[i]


if __name__ == "__main__":
    from make import HERE
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument("--work", default=str(HERE / "work")); o = a.parse_args()
    f = Finish(o.work); P = sorted((Path(o.work) / "pictures").glob("*.png"))
    for p in P: f.one(p.stem, Image.open(p))
    print(len(P), "photos finished")
