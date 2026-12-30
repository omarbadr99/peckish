"""Finished photos side by side with their names, to look through: photos/work/sheets/1.jpg, 2.jpg …

  python photos/sheet.py                      all that are not in the app yet
  python photos/sheet.py --only d-kafta,f-rice
"""
import argparse, json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from make import APP, HERE

COLS, ROWS, CELL = 8, 7, 200


def names():
    out = {}
    for f in ("meals", "recipes"):
        d = json.loads((HERE.parent / "cookbook" / (f + ".json")).read_text("utf8")); out.update({r["id"]: r["name"] for r in (d["meals"] if isinstance(d, dict) else d)})
    return out


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument("--only"); a.add_argument("--work", default=str(HERE / "work")); o = a.parse_args()
    ready = Path(o.work) / "ready"; have = sorted(p.stem for p in ready.glob("*.webp")); N = names(); out = Path(o.work) / "sheets"; out.mkdir(parents=True, exist_ok=True)
    new = lambda i: not (APP / "photos" / (i + ".webp")).exists() or (APP / "photos" / (i + ".webp")).read_bytes() != (ready / (i + ".webp")).read_bytes()
    L = [i for i in o.only.split(",") if i in have] if o.only else [i for i in have if new(i)]; font = ImageFont.load_default(11)
    for k in range(0, len(L), COLS * ROWS):
        part = L[k:k + COLS * ROWS]; im = Image.new("RGB", (COLS * CELL, -(-len(part) // COLS) * (CELL + 28)), "white"); d = ImageDraw.Draw(im)
        for n, i in enumerate(part):
            x, y = n % COLS * CELL, n // COLS * (CELL + 28); im.paste(Image.open(ready / (i + ".webp")).convert("RGB").resize((CELL - 4, CELL - 4), Image.LANCZOS), (x + 2, y + 2))
            d.text((x + 4, y + CELL - 2), i, fill="black", font=font); d.text((x + 4, y + CELL + 11), N.get(i, i[2:])[:34], fill="#666", font=font)
        im.save(out / f"{k // (COLS * ROWS) + 1}.jpg", quality=86)
    print(len(L), "photos on", -(-len(L) // (COLS * ROWS)), "sheets in", out)
