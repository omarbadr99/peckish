# Dish film

Source for `../peckish-dish-film.mp4`: ten seconds, one continuous take, no text, no sound.

| Time | What happens | What it shows |
|---|---|---|
| 0–1.9 s | A bead falls into clear water and colour blooms out of it | Adding a meal |
| 1.9–3.6 s | The rings lift out of the water, hover, and drop back | Protein, fats, carbs, fiber, from the centre out |
| 3.7–5.5 s | Three more beads land and the splashes make room for each other | A full day; splash size follows calories |
| 5.1–8.0 s | Neighbouring dishes slide in and the palettes go past, ending on Petri blue | Choosing a colour palette |
| 8.0–10 s | Pull back to 31 dishes; Petri blue spreads through all of them | One palette for every day |

The layouts, ring sizes, palettes and meals come from the app itself. `dump.js` reads `draft/dish.js`, `draft/cookbook.js` and `draft/data.js` and writes `data.json`. The day in the film is shakshuka, a chicken and rice bowl, hummus with carrot sticks, and baked salmon with potatoes: 2,175 kcal.

Palettes with a red, pink or red-orange background are left out. The list is `PALS_OK` in `film.py`.

## Render it

You need Linux, a CPU with AVX-512, `ispc`, `g++`, `ffmpeg`, and Python 3 with `numpy` and `Pillow`.

```sh
node dump.js          # only after the app's data or layout rules change
./build.sh            # compile the renderer
python3 film.py --stills 0.6,2.6,5.4,9.9 --size 960x540 -o check.png
python3 film.py --size 1920x1080 --spp 36 -o film.mp4     # about 25 minutes on 4 cores
```

## Files

- `film.py`: timing, camera and motion. Change the film here.
- `core.py`: Python side of the renderer.
- `src/pigment.ispc`: the watery colour, ported from the app's shader.
- `src/trace.ispc`: glass, water, beads, lifted rings, light and lens.
- `src/wave.ispc`: ripples.
- `bluenoise.py`: makes `bn.npy`, which keeps the grain even.
