# The photos of the meals

Every meal, every family recipe and every everyday food has a photo of its own, about 1,440 in all. They are not photographs of a real plate: a free image model draws each one from what the recipe lists. The app lays the tinted glass over them (`draft/globe.js`).

There are two ways to make a photo, with the same model and the same words:

| | Where | Good for |
|---|---|---|
| **One at a time** | The meal manager, `draft/manage/` | A new meal, or a photo you don't like. Works on a phone too |
| **Many at once** | The scripts in this folder, on a computer | All of them again, for example after a change of style |

## What a photo shows

- `draft/manage/looks.txt` has one line per photo: `id|on|description`, and a number at the end if the picture was drawn with another seed than 7. `on` is `p` plate, `b` bowl, `s` small bowl, `k` small plate, `g` glass or `m` cup.
- `draft/manage/photo.json` holds the words around it that make all photos look alike: from straight above, plain white plate, pale stone, soft cool daylight. They follow the [meal image guide](https://claude.ai/artifact/3sDuae4ucrHRrtweKXFHGg).

A description names what can be seen, in the form it lies on the plate, and nothing the recipe doesn't have. What has proved itself: say the cut and the colour ("sliced golden brown grilled chicken breast"), say how it lies ("two halves lying side by side with their cut ends facing up"), and leave out words with a second meaning.

## Making many at once

You need Python 3.10 or later and 16 GB of memory. The first run fetches the model, about 15 GB. Without a graphics card a photo took 17 seconds on a server with four processor cores; a laptop will be slower. If there is a graphics card it is used, but that hasn't been tried yet.

```sh
python -m venv photos/work/env && . photos/work/env/bin/activate
pip install -r photos/requirements.txt

python photos/make.py                  # every meal that has no photo yet; can be stopped and started again
python photos/make.py --only d-kafta   # or just this one, after changing its description or its seed
```

Then look at the sheets in `photos/work/sheets/`. Is every part of the recipe there and nothing else? Is it seen from above, the right size, and clear in a small circle? Put the good ones into the app and leave the others out:

```sh
python photos/keep.py --not d-kafta,f-rice
node cookbook/build.mjs                # the app's list of photos; also tells phones there is a new version
node cookbook/photos.mjs --missing     # what still has none
```

A meal without a photo shows plain glass, never the photo of something similar.

| File | What it does |
|---|---|
| `make.py` | Reads the descriptions, has the model draw them and hands each picture to `finish.py` |
| `finish.py` | Finds the rim of the plate and cuts to it, sharpens, writes 640 px and 192 px, picks the glass |
| `sheet.py` | Puts finished photos side by side, to look through |
| `keep.py` | Copies them into `draft/photos/` and notes their glass in `cookbook/photos.json` |

`photos/work/` is only a workplace and isn't saved in the project.

## Whose work this is

- The pictures come from [FLUX.2 klein 4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) by Black Forest Labs, under the Apache 2.0 licence. It is free, also for commercial use.
- They are sharpened with [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) general x4v3, under the BSD 3-clause licence.
- The meal manager uses the same image model at Cloudflare Workers AI. How to connect it: `pwa/README.md`.
