"""From a picture to a photo for the app: cut to the rim of the plate, sharpened, one large and one small file, and the glass that suits it.

  python photos/finish.py        does all pictures in the working folder again, for example after a change here

draft/manage/photo.mjs does the same in the browser for photos made in the meal manager.
"""
import argparse, colorsys, hashlib, json, sys, urllib.request
from pathlib import Path
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

BIG, SMALL = 640, 192

# ── The rim ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
A = np.linspace(0, 2 * np.pi, 120, endpoint=False); CA, SA = np.cos(A), np.sin(A)


def rays(g, cx, cy, R):
    x = cx + R[:, None] * CA; y = cy + R[:, None] * SA; h, w = g.shape
    return map_coordinates(g, [y, x], order=1, mode="nearest"), (x >= 1) & (x <= w - 2) & (y >= 1) & (y <= h - 2)


def clear(g, cx, cy, R, glass):
    """How clear a rim there is at each of these radii: brighter inside than outside, over a few pixels to both sides of the circle."""
    a, in1 = rays(g, cx, cy, R - 2.); b, in2 = rays(g, cx, cy, R + 2.); d = np.abs(a - b) if glass else a - b; ok = in1 & in2
    s = np.where(ok, np.clip(d / 14, -.35, 1), np.nan)
    return np.where(ok.mean(1) > .55, np.nanmean(np.where(ok.any(1)[:, None], s, 0), axis=1), -1)


def rim(im, glass=False):
    """Middle and radius of the plate, bowl or glass, out to the edge of its rim, and how clear it is (0 to 1)."""
    k = 256 / im.width; a = np.asarray(im.convert("RGB").resize((256, 256), Image.LANCZOS), dtype=np.float32)
    # white is bright and has no colour: what the plate is and the food is not
    g = gaussian_filter(a.mean(2) - .6 * (a.max(2) - a.min(2)), .8); R = np.arange(95, 140, 1.); best = (-9, 128, 128, 0, 0)
    for step, span in ((6, 24), (2, 4), (1, 1)):
        x0, y0 = best[1:3]; got = []
        for cx in np.arange(x0 - span, x0 + span + .1, step):
            for cy in np.arange(y0 - span, y0 + span + .1, step):
                s = clear(g, cx, cy, R, glass); i = int(s.argmax())
                # the hollow of a plate has a round edge too, so the outermost circle counts that is nearly as clear
                far = np.nonzero(s >= max(.3, s[i] * .8))[0]; j = int(far.max()) if len(far) else i
                # the plate stands in the middle, so a circle far from it must be much clearer to count: shadows and bowls have edges too
                got.append((s[j] + R[j] * .0015 - np.hypot(cx - 128, cy - 128) * .012, cx, cy, R[j], s[j]))
        best = max(got)
    return best[1] / k, best[2] / k, best[3] / k, float(best[4])


# ── Sharpening ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
# A small free network, Real-ESRGAN general x4v3 (BSD-3), makes the photo four times as wide without blurring it.
FROM = "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/"
FILES = {"realesr-general-x4v3.pth": "8dc7edb9ac80ccdc30c3a5dca6616509367f05fbc184ad95b731f05bece96292",
         "realesr-general-wdn-x4v3.pth": "1641f8c4464b9f097c9fdda5589273713f67cf59f3d909e0bd688f0cee269dca"}


class Net(nn.Module):
    def __init__(s):
        super().__init__(); b = [nn.Conv2d(3, 64, 3, 1, 1), nn.PReLU(64)]
        for _ in range(32): b += [nn.Conv2d(64, 64, 3, 1, 1), nn.PReLU(64)]
        s.body = nn.ModuleList(b + [nn.Conv2d(64, 48, 3, 1, 1)]); s.up = nn.PixelShuffle(4)

    def forward(s, x):
        o = x.to(s.body[0].weight.dtype)
        for l in s.body: o = l(o)
        return s.up(o.float()) + F.interpolate(x, scale_factor=4, mode="nearest")


def half():
    """Half the digits where the processor can count with them: three times as fast, and nobody can see it."""
    try: return torch.bfloat16 if torch.ops.mkldnn._is_mkldnn_bf16_supported() else torch.float32
    except (AttributeError, RuntimeError): return torch.float32


def network(folder):
    """One set of weights smooths noise away, the other keeps it. A mix keeps the grain of real food."""
    folder.mkdir(parents=True, exist_ok=True); w = []
    for name, sha in FILES.items():
        p = folder / name
        if not p.exists():
            data = urllib.request.urlopen(FROM + name, timeout=60).read()
            if hashlib.sha256(data).hexdigest() != sha: sys.exit(name + " is not the file it should be")
            p.write_bytes(data)
        w.append(torch.load(p, map_location="cpu", weights_only=True)["params"])
    n = Net(); n.load_state_dict({k: w[0][k] * .25 + w[1][k] * .75 for k in w[0]}); return n.eval().to(half(), memory_format=torch.channels_last)


# ── The glass ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
GOES = {"red": [1, 7, 6, 0], "brown": [2, 6, 0, 5, 7, 1, 3], "yellow": [6, 5, 7, 1], "green": [2, 1, 3, 7, 5], "blue": [3, 2, 4], "pale": [6, 1, 5, 3, 7, 2, 0]}


def suit(im, name):
    """Which of the eight glasses goes with the photo. The same rule as Globe.suit in draft/globe.js."""
    W = 64; a = np.asarray(im.convert("RGB").resize((W, W), Image.BILINEAR, reducing_gap=2), dtype=np.int32); s = {}; n = 0
    for y in range(0, W, 2):
        for x in range(0, W, 2):
            if np.hypot(x / W - .5, y / W - .5) > .36: continue
            r, g, b = map(int, a[y, x]); hi, lo = max(r, g, b), min(r, g, b); d = hi - lo; n += 1
            if d < 34 or hi < 40: continue
            h = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)[0] * 360
            k = "red" if h < 14 or h > 330 else "brown" if h < 40 else "yellow" if h < 64 else "green" if h < 170 else "blue"; s[k] = s.get(k, 0) + d
    top = max(s, key=s.get) if s else None; l = GOES[top if top and s[top] > n * 6 else "pale"]; h = 7
    for ch in name: h = (h * 31 + ord(ch)) & 0xFFFFFFFF
    return l[(h ^ h >> 7) % len(l)]


class Finish:
    def __init__(s, work):
        s.out = Path(work) / "ready"; (s.out / "s").mkdir(parents=True, exist_ok=True); s.net = network(Path(work) / "sharpen"); s.note = s.out / "photos.json"

    @torch.inference_mode()
    def one(s, i, im, glass=False):
        im = im.convert("RGB"); W = im.width; cx, cy, r, sure = rim(im, glass)
        if sure < .55: cx = cy = W / 2; r = W * .46  # no clear rim: the middle of the picture
        r = min(r, cx + 4, cy + 4, W - cx + 4, W - cy + 4); d = round(2 * r); x, y = round(cx - r), round(cy - r)
        if x >= 0 and y >= 0 and x + d <= W and y + d <= W: c = im.crop((x, y, x + d, y + d))
        else: c = im.transform((d, d), Image.Transform.EXTENT, (max(0, x), max(0, y), min(W, x + d), min(W, y + d)), Image.BICUBIC)
        v = torch.from_numpy(np.asarray(c, dtype=np.float32) / 255).permute(2, 0, 1)[None].contiguous(memory_format=torch.channels_last)
        c = Image.fromarray((s.net(v)[0].clamp(0, 1).permute(1, 2, 0).numpy() * 255 + .5).astype(np.uint8))
        c.resize((BIG, BIG), Image.LANCZOS).save(s.out / f"{i}.webp", quality=74, method=6)
        c = c.resize((SMALL, SMALL), Image.LANCZOS); c.save(s.out / "s" / f"{i}.webp", quality=76, method=6)
        got = json.loads(s.note.read_text("utf8")) if s.note.exists() else {}
        got[i] = {"rim": round(sure, 2), "size": round(2 * r / W, 3), "glass": suit(c, i)}; s.note.write_text(json.dumps(got), "utf8"); return got[i]


if __name__ == "__main__":
    from make import HERE, wanted
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument("--work", default=str(HERE / "work")); o = a.parse_args()
    f = Finish(o.work); all_ = wanted(); P = sorted((Path(o.work) / "pictures").glob("*.png"))
    for p in P: f.one(p.stem, Image.open(p), all_.get(p.stem, {}).get("glass", False))
    print(len(P), "photos finished")
