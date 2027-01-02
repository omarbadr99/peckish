# Peckish cookbook

This folder is where the ingredients and recipes live that come with the app. The app never stores its own copy of a number: it reads `draft/cookbook.js` and `draft/meals.js`, which `build.mjs` makes from these files.

**For a single change, use the meal manager instead: `/manage/` at the app's address, or Settings, Manage meals.** It changes meals, their numbers and photos, takes meals out and adds new ones, without touching a file. What is changed there lies on top of these files and is kept in the app's own store (see `pwa/README.md`). These files are for changes to many meals at once and for the rules.

There are two kinds of recipes. The family's own ones (`recipes.json`) are worked out from their ingredients to the gram. The collection (`meals.json`) holds 1,130 simple meals and 11 sauces to plan weeks with.

| File | What it holds |
|---|---|
| `ingredients.json` | One line per ingredient: what it is, how it is weighed, nutrition per 100 g, and where that came from |
| `recipes.json` | Every family recipe: ingredients with amounts and roles, steps, Rhea's portion, swaps |
| `lib.mjs` | Unit maths and the rules both scripts share |
| `check.mjs` | Checks everything and writes `REPORT.md`: errors, warnings, and what each recipe is adjusted to for Omar and Ruba |
| `meals.json` | The collection: every meal with its ingredient lines, steps and numbers per portion |
| `meals.mjs` | Turns the collection into `draft/meals.js`: numbers it leaves out, filters |
| `photos.json`, `photos.mjs` | Which tone goes with which photo, and the app's list of photos (`draft/photos.js`) |
| `photos-old.txt` | Photos from the first maker that will be made again. The app shows the others first. The file goes away when the list is empty |
| `build.mjs` | Runs the same checks, then writes the files for the app |
| `REPORT.md` | The latest check (generated) |
| `AUDIT.md` | The one-time audit of the old numbers, 25 December 2026 |

Two parts are shared with the app and its meal manager: `draft/larder.js` reads one written ingredient line and says which food it is and how many grams, and `draft/manage/meal.mjs` works out a meal's numbers from its lines and checks them. So a meal typed in on a phone is worked out exactly like one in these files.

## Commands

```sh
node cookbook/check.mjs   # check, and write REPORT.md
node cookbook/build.mjs   # check, then write the files and tell phones there is a new version
node cookbook/meals.mjs --report   # how close the worked-out numbers come where a meal prints its own
node cookbook/photos.mjs --missing # which meals and foods have no photo
```

They need only Node 18 or later. Run `check` after every edit; `build` refuses to write when there are errors.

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

| Role | Meaning |
|---|---|
| `P` | Protein |
| `C` | Carb |
| `V` | Vegetables |
| `F` | Fat |
| `X` | Extras |
| `S` | Seasoning, added after Rhea's portion is taken out |

Write amounts for one average portion. The app never multiplies a recipe: `draft/fit.js` changes its ingredients until the plate has the calories and the protein somebody has for that meal, for example 2 whole eggs and 3 egg whites, less oil and one more slice of bread. If the check warns that a plate misses its goal, the recipe has too little in it that can be changed.

Put `{ "rhea": true }` in `steps` where Rhea's portion comes out, and fill `rhea` with what Rhea gets and its texture. Leave `rhea` as `null` if the meal isn't for Rhea.

The photo goes by the recipe's `id`: describe it in `draft/manage/looks.txt` and make it as `photos/README.md` says. Until then the recipe shows plain glass.

## The collection of meals

One meal in `meals.json`:

| Field | Meaning |
|---|---|
| `slot`, `also` | `b` breakfast, `l` lunch, `d` dinner, `s` snack, `x` sauce, and other times it suits |
| `kcal`, `protein`, `carbs`, `fat` | For one portion, as the recipe prints them. `kcalRange` when it only gives a range |
| `ingredients`, `steps`, `tips` | The recipe in words, for one portion unless `serves` says otherwise. Meat is weighed after cooking |
| `dish`, `cuisine`, `filling`, `lowCarb`, `extras` | What the filters use |
| `baby` | What a baby can have of it: `[0 nothing, 1 a part, 2 suits well; cook plain, offer, leave out, ask the paediatrician about, scoop out before seasoning, soft]` |

- Printed numbers stay as they are, also in the few meals where they don't add up exactly. What is missing (fiber always, sometimes carbs or fat) is worked out from the ingredient lines, and the app calls it an estimate.
- Which foods are in a meal, for the filters and the picture, comes from its ingredient lines, not from its labels. A meal with meat, fish or jello never counts as vegetarian.
- A baby is never offered honey, nuts, sweetener, protein powder, coffee, raw fish or salty sauces from a meal. Where honey is in it, the app says to leave it out.
- `hidden` lists the meals that start out as "never show me this again". Each person can bring them back.
- Every meal has its own photo, drawn from its own ingredient lines (`photos/README.md`). A new meal needs a line in `draft/manage/looks.txt`.

## Where the reference numbers come from

USDA FoodData Central, SR Legacy (public domain). They were read from the SR Legacy rows of the TempoLife food dataset (CC-BY-4.0, "Food nutrition data from TempoLife (tempolife.app), CC-BY-4.0"), because the USDA API wasn't reachable from the build machine. Spot checks against USDA's published values (chicken breast, eggs, salmon, rice, lentils, oats) matched.

## Later: a hosted database

When Omar's and Ruba's phones need to share one plan, the same shape moves into three tables (`ingredients`, `recipes`, `recipe_ingredients`) in a hosted Postgres such as Supabase, with these files as the import. `check.mjs` keeps working as the test that runs before any change is published.
