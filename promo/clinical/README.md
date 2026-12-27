# Clinical cut

Source for `../peckish-dish-film-clinical.mp4`: 19.5 seconds, slow and quiet, no text. It tells the same story as the first film (`../peckish-dish-film.mp4`, made in `../film`), but like a laboratory recording. Each picture is out of focus before you can tell what it is.

| Time | What happens | What it shows |
|---|---|---|
| 0–4.9 s | A clear drop with a pearl inside it hangs from a glass pipette with measuring marks, thins, lets go and sinks into the water | Adding a meal |
| 4.9–10.2 s | The pearl stops in still water and bleeds colour in four breaths, light to dark | Fiber, carbs, fats, protein |
| 10.2–15 s | Four lines float in white. The camera rises: they are the rings of the meal, each on its own slip of glass, and they close into one eye | Protein, fats, carbs, fiber, from the centre out |
| 15–19.5 s | A tray of dishes. A narrow band of focus passes over it and leaves Petri blue behind | One palette for every day |

The drop and the ink are simulated, not drawn. The meal's ring sizes, the days and the palettes come from the app through `../film/data.json`. The meal is the same shakshuka as in the first film. The tray uses only the cooler palettes, because one red or orange dish pulled the eye out of the blue.

## Render it

You need what `../film` needs, plus `scipy`.

```sh
../film/build.sh      # compile the renderer, shared by both films
./simulate.sh         # the drop and the ink: about 25 minutes on 4 cores, 1.7 GB on disk, not kept in git
./render.sh           # the film with its sound: about 45 minutes on 4 cores
```

To look at a few moments first:

```sh
python3 clinic.py --stills 1,3.5,9,13.8,17 --size 960x540 --spp 24 --cols 3 -o check.png
SIZE=640x360 SPP=8 FPS=30 ./render.sh draft.mp4      # about a minute
```

## Sound

`clinic_sound.py` reads its timing from `clinic.py`. Four nutrients are four glass tones: they enter one by one with the four breaths of colour, and slide into a single note as the four slips close up. Under them are still air, a very low hum and a slow double pulse. There is no melody and no beat.

It needs the recordings listed in `../film/README.md` (all CC0, `apt-get install sonic-pi-samples`). Everything else is made in the script.

## Files

- `clinic.py`: timing, cameras and focus. Change the film here.
- `render.sh`: renders the parts, joins them and adds the sound.
- `shot_drop.py`, `shot_ink.py`, `shot_slips.py`, `shot_tray.py`: the four scenes.
- `clinic_sound.py`: the sound.
- `drop/`: the drop. `drop.cpp` solves the flow of one round drop with surface tension; `start.py` gives it the shape of the largest drop the tip can hold.
- `ink/`: the colour. `deep.py` is the pearl in deep water, `dish.py` the meals of a day in a shallow dish, seen from above. Both use the flow solver in `ink.py`, `ink.ispc` and `inkrun.cpp`.
- `dropset.py`: reads the drop for the renderer.
