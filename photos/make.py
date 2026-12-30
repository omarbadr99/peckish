"""Makes the photos of the meals with a free image model that runs on your own computer. README.md in this folder says how.

  python photos/make.py                       every meal that has no photo in the app yet
  python photos/make.py --only d-kafta,f-rice these, also when they have one already
  python photos/make.py --some 20             the next twenty

What to draw stands in draft/manage/looks.txt, and the words that make all photos look alike in draft/manage/photo.json.
Everything it makes lands in the working folder, not in the app: look at it first, then run keep.py.
"""
import argparse, hashlib, json, os, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
APP = HERE.parent / "draft"
MODEL = "black-forest-labs/FLUX.2-klein-4B"


def wanted():
    """Every description, with the words around it: {id: {id, prompt, seed, glass}}."""
    words = json.loads((APP / "manage/photo.json").read_text("utf8")); out = {}
    for line in (APP / "manage/looks.txt").read_text("utf8").splitlines():
        if not line or line.startswith("#"): continue
        i, on, look, *seed = line.split("|"); on = words["on"][on]
        out[i] = {"id": i, "seed": int(seed[0]) if seed and seed[0] else 7, "glass": on["name"] == "Glass",
                  "prompt": words["photo"].replace("{look}", look).replace("{on}", on["words"]).replace("{rim}", on["rim"])}
    return out


def pick(o, work):
    """What is still to do. A photo counts as there when it is in the app or was made since, from the same words."""
    all_ = wanted(); ids = [i for i in (o.only or "").split(",") if i]; odd = [i for i in ids if i not in all_]
    if odd: sys.exit("No description in draft/manage/looks.txt for: " + ", ".join(odd))
    def made(r):
        note = work / "pictures" / (r["id"] + ".txt")
        return (work / "pictures" / (r["id"] + ".png")).exists() and note.exists() and note.read_text("utf8") == same(r)
    rows = [all_[i] for i in ids] if ids else [r for r in all_.values() if not (APP / "photos" / (r["id"] + ".webp")).exists()]
    # everyday foods and the family's own recipes first, then the rest well mixed, so that a part of it already helps every meal of the day
    rows = [r for r in rows if not made(r)]
    rows.sort(key=lambda r: (r["id"][1] != "-", hashlib.md5(r["id"].encode()).hexdigest()))
    return rows[:o.some] if o.some else rows


same = lambda r: r["prompt"] + " | " + str(r["seed"])


def device(torch): return "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"


def words(o, work, rows):
    """First step: the descriptions are turned into what the model reads. Its reader is as big as the model itself, so it goes first and alone."""
    import torch
    from transformers import AutoConfig, AutoTokenizer, Qwen3ForCausalLM
    torch.set_grad_enabled(False); at = device(torch); long = 256
    tok = AutoTokenizer.from_pretrained(o.model, subfolder="tokenizer"); c = AutoConfig.from_pretrained(o.model, subfolder="text_encoder")
    c.num_hidden_layers = 28  # only the first 27 layers are read; one more, so that the 27th comes out untouched
    if getattr(c, "layer_types", None): c.layer_types = c.layer_types[:28]
    net = Qwen3ForCausalLM.from_pretrained(o.model, subfolder="text_encoder", config=c, dtype=torch.bfloat16, low_cpu_mem_usage=True).eval().to(at)
    for k in range(0, len(rows), 8):
        part = rows[k:k + 8]
        text = [tok.apply_chat_template([{"role": "user", "content": r["prompt"]}], tokenize=False, add_generation_prompt=True, enable_thinking=False) for r in part]
        x = tok(text, return_tensors="pt", padding="max_length", truncation=True, max_length=long).to(at)
        h = net.model(input_ids=x["input_ids"], attention_mask=x["attention_mask"], output_hidden_states=True, use_cache=False).hidden_states
        e = torch.stack([h[n] for n in (9, 18, 27)], dim=1).permute(0, 2, 1, 3).flatten(2).cpu()
        for r, v, m in zip(part, e, x["attention_mask"]): torch.save({"e": v[:int(m.sum())].clone(), "of": r["prompt"]}, work / "words" / (r["id"] + ".pt"))
    print(len(rows), "descriptions read", flush=True)


def pictures(o, work, rows):
    """Second step: the pictures, each cut to the rim of its plate and sharpened at once."""
    import torch
    from diffusers import AutoencoderKLFlux2, FlowMatchEulerDiscreteScheduler, Flux2KleinPipeline, Flux2Transformer2DModel
    from finish import Finish
    torch.set_grad_enabled(False); at = device(torch); T = torch.bfloat16
    part = lambda kind, name: kind.from_pretrained(o.model, subfolder=name, torch_dtype=T, low_cpu_mem_usage=True).eval().to(at)
    pipe = Flux2KleinPipeline(scheduler=FlowMatchEulerDiscreteScheduler.from_pretrained(o.model, subfolder="scheduler"), vae=part(AutoencoderKLFlux2, "vae").to(memory_format=torch.channels_last),
                              transformer=part(Flux2Transformer2DModel, "transformer"), text_encoder=None, tokenizer=None, is_distilled=True)
    pipe.set_progress_bar_config(disable=True); finish = Finish(work); t0 = time.time()
    for n, r in enumerate(rows, 1):
        t = time.time(); e = torch.load(work / "words" / (r["id"] + ".pt"))["e"][None].to(at)
        im = pipe(prompt_embeds=e, height=o.size, width=o.size, num_inference_steps=o.steps, guidance_scale=1.0, generator=torch.Generator().manual_seed(r["seed"])).images[0]
        p = work / "pictures" / (r["id"] + ".png"); im.save(str(p) + ".part", "PNG"); os.replace(str(p) + ".part", p); p.with_suffix(".txt").write_text(same(r), "utf8")
        note = finish.one(r["id"], im, r["glass"])
        print(f"{n} of {len(rows)}  {r['id']}  {time.time() - t:.0f} s" + ("" if note["rim"] >= .55 else "  (no clear rim: have a look)"), flush=True)
    print(len(rows), "photos in", round((time.time() - t0) / 60), "minutes. Look at", work / "sheets", "and then run keep.py", flush=True)


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--only", help="ids, with commas in between"); a.add_argument("--some", type=int, help="how many at most")
    a.add_argument("--steps", type=int, default=4, help="4 is what the model is made for; 3 is quicker and hardly any different; 2 is quicker still, but shapes go wrong now and then")
    a.add_argument("--size", type=int, default=512, help="width of the picture before it is sharpened")
    a.add_argument("--model", default=MODEL, help="a folder, if you have the model already"); a.add_argument("--work", default=str(HERE / "work"))
    a.add_argument("--step", choices=["words", "pictures"], help=argparse.SUPPRESS)
    o = a.parse_args(); work = Path(o.work).resolve(); list_ = work / "now.json"
    if o.step:
        rows = json.loads(list_.read_text("utf8")); (words if o.step == "words" else pictures)(o, work, rows); sys.exit()
    for d in ("words", "pictures", "ready/s", "sheets"): (work / d).mkdir(parents=True, exist_ok=True)
    rows = pick(o, work)
    if not rows: print("Nothing to do: everything has its photo."); sys.exit()
    list_.write_text(json.dumps(rows), "utf8"); print(len(rows), "to make", flush=True)
    # each step in a program of its own, so that the memory of the first is free again for the second; on Linux the second is a sixth faster
    # when it keeps the memory it has used instead of handing it back and asking for it again
    keep = {"MALLOC_MMAP_MAX_": "0", "MALLOC_TRIM_THRESHOLD_": str(2 ** 31 - 1)}
    for step in ("words", "pictures"):
        if subprocess.run([sys.executable, __file__, "--step", step, "--model", o.model, "--work", str(work), "--steps", str(o.steps), "--size", str(o.size)],
                          env={**os.environ, **(keep if step == "pictures" else {})}).returncode: sys.exit(step + " stopped")
    subprocess.run([sys.executable, str(HERE / "sheet.py"), "--work", str(work), "--only", ",".join(r["id"] for r in rows)])
