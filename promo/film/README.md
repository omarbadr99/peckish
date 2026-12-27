# Dish film

Source for `../peckish-dish-film.mp4`: ten seconds, one continuous take, no text, with sound effects and a light music bed.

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

## Sound

`sound.py` reads its timing from `film.py`. If the motion changes, run it again and every drop and click follows. Everything is in D major.

| Time | What you hear |
|---|---|
| 0–1.9 s | A deep, slow plop, then eleven droplets, each as it lands |
| 1.9–3.6 s | Four rising notes and singing glass, one per ring; four plops as they drop back |
| 4.0–5.6 s | A plop per meal: the bigger the meal, the deeper it is |
| 5.8–8.0 s | A swish at the speed of the dishes, and a glass click each time a palette reaches the centre |
| 7.8–10 s | A swell into one clear drop, then a small one for every dish as the blue reaches it |

```sh
apt-get install fluidsynth fluid-soundfont-gm sonic-pi-samples && pip install scipy
python3 sound.py -o sound.wav          # about 10 seconds; add --effects fx.wav for a version without music
ffmpeg -i film.mp4 -i sound.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -movflags +faststart ../peckish-dish-film.mp4
```

For a silent copy: `ffmpeg -i ../peckish-dish-film.mp4 -c copy -an silent.mp4`.

| Sound | Comes from | Licence |
|---|---|---|
| Water and glass taps, `sounds/*.mp3` | npm package `game-sound-effects` 0.2.6 (recordings from OpenGameArt, Freesound and Kenney) | CC0 |
| Glass touch, `sounds/foley-glass-touch.flac` | npm package `@fastmotion/sfx` 0.7.0 (SFX Kit by Wyzowl) | CC0 |
| Singing glass | Ubuntu package `sonic-pi-samples` (`ambi_glass_rub`, `ambi_glass_hum`) | CC0 |
| Piano, vibraphone, harp, kalimba, marimba, celesta | FluidR3 GM sound bank | MIT |
| Air, pads, bass, low thumps | Made in `sound.py` | |

None of these needs a credit in the video.

## Files

The renderer here is shared with the clinical cut in `../clinical`. The parts only that film uses (`Zone`, `Dye` and `Slip` in `src/trace.ispc`) are off in this one.

- `film.py`: timing, camera and motion. Change the film here.
- `sound.py`: effects, music and mix.
- `core.py`: Python side of the renderer.
- `src/pigment.ispc`: the watery colour, ported from the app's shader.
- `src/trace.ispc`: glass, water, beads, lifted rings, light and lens.
- `src/wave.ispc`: ripples.
- `bluenoise.py`: makes `bn.npy`, which keeps the grain even.
