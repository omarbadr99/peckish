"""Puts finished photos into the app. Look at the sheets first and leave out what looks wrong.

  python photos/keep.py --not d-kafta,f-rice
  node cookbook/build.mjs                      afterwards, so that phones hear about them
"""
import argparse, json, shutil
from pathlib import Path
from make import APP, HERE

if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--not", dest="bad", default="", help="ids to leave out"); a.add_argument("--work", default=str(HERE / "work")); o = a.parse_args()
    ready, to = Path(o.work) / "ready", APP / "photos"; bad = set(o.bad.split(",")); note = HERE.parent / "cookbook/photos.json"; (to / "s").mkdir(parents=True, exist_ok=True)
    glass = json.loads(note.read_text("utf8")) if note.exists() else {}; n = 0
    for i, about in json.loads((ready / "photos.json").read_text("utf8")).items():
        a, b = ready / (i + ".webp"), to / (i + ".webp")
        if i in bad or not a.exists() or (b.exists() and a.read_bytes() == b.read_bytes()): continue
        shutil.copyfile(a, b); shutil.copyfile(ready / "s" / (i + ".webp"), to / "s" / (i + ".webp")); glass[i] = about["glass"]; n += 1
    have = sorted(p.stem for p in to.glob("*.webp")); note.write_text("{\n" + ",\n".join(f'  "{i}": {glass[i]}' for i in have) + "\n}\n", "utf8")
    print(n, "photos put into the app,", len(have), "in all")
