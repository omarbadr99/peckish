# Peckish cookbook

This folder is the one place where ingredients and recipes live. The app never stores its own copy of a number: it reads `draft/cookbook.js`, which `build.mjs` makes from these files.

| File | What it holds |
|---|---|
| `ingredients.json` | One line per ingredient: what it is, how it is weighed, nutrition per 100 g, and where that came from |
| `recipes.json` | Every recipe: ingredients with amounts and roles, steps, Rhea's portion, swaps, image |
| `lib.mjs` | Unit maths and the rules both scripts share |
| `check.mjs` | Checks everything and writes `REPORT.md`: errors, warnings, and each recipe's portion for Omar and Ruba |
| `build.mjs` | Runs the same checks, then writes `draft/cookbook.js` for the app |
| `REPORT.md` | The latest check (generated) |
| `AUDIT.md` | The one-time audit of the old numbers, 25 December 2026 |

## Commands

```sh
node cookbook/check.mjs   # check, and write REPORT.md
node cookbook/build.mjs   # check, then write draft/cookbook.js and tell phones there is a new version
```

Both need only Node 18 or later. Run `check` after every edit; `build` refuses to write when there are errors.

## Rules that keep the numbers right

1. **Nutrition is typed once, per 100 g, on the ingredient.** Recipes hold amounts only. Every total in the app is worked out from the two.
2. **Every ingredient says how it is weighed** in `basis`:
   - `raw` for meat, fish, eggs and vegetables, weighed before cooking;
   - `cooked` for rice, pasta, quinoa, bulgur and lentils, weighed after cooking (`buyFactor` turns that into a dry weight for shopping);
   - `dry` for oats, weighed dry;
   - `drained` for canned fish, beans and corn;
   - `as sold` for dairy, bread, spreads and oils.
   The values in `per100` must be for that same state. Using cooked chicken values for raw chicken is the mistake that overstated protein by 15–20 g per chicken meal.
3. **Pieces and spoons have a weight.** An ingredient measured in `pc`, `tsp`, `tbsp`, `clove` or `ml` lists the grams in `units`, e.g. `"units": {"pc": 50}` for an egg.
4. **Every number has a source.** `source.db` is `USDA SR Legacy` with the exact USDA food name, or `label` with the brand, or `estimate` with a note. Estimates are marked `needsLabel` and listed in the report until someone checks them against a pack.
5. **Carbs are total carbs**, fiber included, as USDA and labels from the US list them. European labels leave fiber out of the carbs, so add it when you copy one. The app subtracts fiber where it shows carbs.

## Adding an ingredient

Add one line to `ingredients.json`:

```json
{"id":"cottage","name":"Cottage cheese","emoji":"🧀","aisle":"dairy","group":"dairy","unit":"g","basis":"as sold","per100":{"kcal":98,"protein":11.1,"fat":4.3,"carbs":3.4,"fiber":0},"source":{"db":"USDA SR Legacy","food":"Cheese, cottage, creamed, large or small curd"}}
```

Find the food in [USDA FoodData Central](https://fdc.nal.usda.gov/) (SR Legacy or Foundation), copy the five values per 100 g, and paste the food's name into `source.food`. For a branded product, use the pack's per-100 g column and set `"source":{"db":"label","brand":"…"}`.

## Adding a recipe

Copy a recipe in `recipes.json` and change it. Each ingredient line is `{ "ing": id, "qty": amount, "unit": the ingredient's unit, "role": … }`:

| Role | Meaning | Scaled per person? |
|---|---|---|
| `P` | Protein | Yes |
| `C` | Carb | Yes |
| `V` | Vegetables | No |
| `F` | Fat | No |
| `X` | Extras | No |
| `S` | Seasoning, added after Rhea's portion is taken out | No |

Write amounts for one average portion. The app scales the `P` and `C` lines to each person's meal target. If the check warns that a portion misses its target by more than 10%, the fixed lines are too big or too small for that meal.

Put `{ "rhea": true }` in `steps` where Rhea's portion comes out, and fill `rhea` with what she gets and its texture. Leave `rhea` as `null` if the meal isn't for her.

`image` takes the file name of the recipe's photo in `cookbook/images/`, made with the [meal image guide](https://claude.ai/artifact/3sDuae4ucrHRrtweKXFHGg).

## Where the reference numbers come from

USDA FoodData Central, SR Legacy (public domain). They were read from the SR Legacy rows of the TempoLife food dataset (CC-BY-4.0, "Food nutrition data from TempoLife (tempolife.app), CC-BY-4.0"), because the USDA API wasn't reachable from the build machine. Spot checks against USDA's published values (chicken breast, eggs, salmon, rice, lentils, oats) matched.

## Later: a hosted database

When Omar's and Ruba's phones need to share one plan, the same shape moves into three tables (`ingredients`, `recipes`, `recipe_ingredients`) in a hosted Postgres such as Supabase, with these files as the import. `check.mjs` keeps working as the test that runs before any change is published.
