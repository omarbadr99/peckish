# The photos of the meals

Every meal, every family recipe and every everyday food has a photo of its own, about 1,440 in all. They are not photographs of a real plate: a free image model draws each one from what the recipe lists and how it is cooked. The app lays clear glass over them (`draft/globe.js`).

There are two ways to make a photo, with the same words:

| | Where | Good for |
|---|---|---|
| **Many at once** | The scripts in this folder, on a computer | All the photos that come with the app. The most realistic model |
| **One at a time** | The meal manager, `draft/manage/` | A new meal, or a photo you don't like. Works on a phone too, with a smaller and quicker model |

## What a photo shows

- `draft/manage/looks.txt` has one line per photo: `id|on|description`, and a number at the end if the picture was drawn with another seed than 7. `on` is `p` plate, `b` bowl, `s` small bowl, `k` small plate, `o` one piece with empty plate around it, `g` cold drink or `m` hot drink.
- `draft/manage/photo.json` holds the words around it that make all photos look like one cookbook: from straight above, round white ceramic that is wholly in the picture, soft daylight from the upper left, neutral to slightly warm, cooked and plated at home.

To describe a dish, read the whole recipe first, not only its name. Then say what lies on the plate when one has followed it:

- Each ingredient that can still be seen, in the form it has by then: diced, sliced, shredded, mashed, melted, wilted, browned at the edges.
- What is mixed, what lies in layers and what is served beside the rest. How thick the sauce is and what it covers.
- Amounts one can count: "two halved boiled eggs", "three slices". If there is little of it, say "exactly two" and take `o`: on the other plates the food is told to cover most of the plate, and the model then fills up what is missing.
- Nothing the recipe doesn't have, not even a sprig of parsley.
- No words like "smooth", "glossy", "perfect" or "neat" unless the food really is: they make it look like plastic.

### When a picture comes out wrong

The model takes words its own way. What helped most:

| It shows | Write |
|---|---|
| A flower, a star or rings, instead of food that just lies there | Where things lie: "on the left half of the bowl … on the right half", "heaped on one side", "a loose pile of", "stirred together" |
| Five big shrimps in a circle, where the recipe stirs in 300 g | A number, and that they lie unevenly: "fifteen small pink shrimps stirred in unevenly, crowded together on the left side, some half hidden under the rice" |
| A flower of pasta tubes | "fusilli" or "small curved elbow macaroni" |
| A soup, where a salad has a light dressing | "lightly coated with" |
| A pool of sauce | "one small dab of", "a few drops of" |
| Two eggs or two rice cakes that look like eyes | "one lying partly on top of the other" |
| Grill lines that nobody made | "golden brown, pan-fried" |
| Ice cubes in a drink that was blended | "frothy from the blender, with a thick foam of small uneven bubbles", without the word ice |
| Something that isn't in the recipe | Only what is there. A "without parsley" brings parsley |

If the words are right and the picture still isn't, put another seed at the end of the line.

## Making many at once

You need Python 3.10 or later and 16 GB of memory. The first run fetches the model, about 20 GB. A graphics card is used if there is one, but that hasn't been tried yet. Without one it is slow. On a Linux server with a recent processor (AVX-512 with bf16) and `g++`, add `--fast`: the model is made smaller first, and four cores then need about 45 seconds for each photo. The photos in the app were made that way.

```sh
python -m venv photos/work/env && . photos/work/env/bin/activate
pip install -r photos/requirements.txt

python photos/make.py                  # every meal that has no photo yet; can be stopped and started again
python photos/make.py --only d-kafta   # or just this one, after changing its description or its seed
python photos/make.py --all            # or every one again, after changing the words around them
```

Then look at the sheets in `photos/work/sheets/`. Would it come out like this if one followed the recipe? Is every part there, in a believable amount, and nothing else? Is it seen from straight above, is the plate whole, round and white without any blue? Does it look like a real photo, and would one like to eat it? Put the good ones into the app and leave the others out:

```sh
python photos/keep.py --not d-kafta,f-rice
node cookbook/build.mjs                # the app's list of photos; also tells phones there is a new version
node cookbook/photos.mjs --missing     # what still has none
```

A meal without a photo shows plain glass, never the photo of something similar.

| File | What it does |
|---|---|
| `make.py` | Reads the descriptions, has the model draw them and hands each picture to `finish.py` |
| `fast.py`, `fast.cpp` | Make the model smaller and quicker for a processor: eight bits instead of sixteen |
| `finish.py` | Finds the plate and cuts with the same margin everywhere, makes white white, writes 640 px and 192 px, picks the tone of its card |
| `sheet.py` | Puts finished photos side by side, to look through |
| `keep.py` | Copies them into `draft/photos/` and notes their tone in `cookbook/photos.json` |

`photos/work/` is only a workplace and isn't saved in the project.

## Whose work this is

- The pictures come from [Z-Image-Turbo](https://huggingface.co/Tongyi-MAI/Z-Image-Turbo) by Tongyi-MAI, under the Apache 2.0 licence. It is free, also for commercial use.
- The meal manager uses [FLUX.2 klein 4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) by Black Forest Labs at Cloudflare Workers AI, under the same licence. How to connect it: `pwa/README.md`.
