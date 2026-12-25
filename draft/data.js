/* Peckish recipe book: the dietitian's list, digitised (sample values), with portions sized per person.
   Ingredient values are per unit: k kcal, p protein g, and f fat, c carbs, b fiber in grams. */
window.Book = (() => {
const MEAL = { b: 'Breakfast', l: 'Lunch', d: 'Dinner', s: 'Snack' };
const MAINS = ['b', 'l', 'd'];
const SLOTS = ['b', 'l', 'd', 's'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PEOPLE = { ruba: 'Ruba', omar: 'Omar' };
const other = p => (p === 'omar' ? 'ruba' : 'omar');

const PROTEINS = [
  { id: 'chicken', n: 'Chicken', e: '🍗' }, { id: 'beef', n: 'Beef', e: '🥩' },
  { id: 'fish', n: 'Fish', e: '🐟' }, { id: 'shrimp', n: 'Shrimp', e: '🍤' },
  { id: 'eggs', n: 'Eggs', e: '🥚' }, { id: 'dairy', n: 'Dairy', e: '🧀' },
  { id: 'plant', n: 'Plant', e: '🫘' },
];
const BREADS = [
  { id: 'sourdough', s: 'Sourdough', full: '1 large slice (50g) sourdough' },
  { id: 'franje', s: 'Franje', full: '1 small (45g) franje, stuffing removed' },
  { id: 'bun', s: 'Burger bun', full: '1 (50g) burger bun, stuffing removed' },
  { id: 'prunelle', s: 'Prunelle bun', full: '1 prunelle bun, all stuffing removed from both halves' },
  { id: 'baguette', s: 'Baguette', full: '1 side (50g) baguette' },
  { id: 'tannour', s: 'Tannour oat', full: '1 tannour oat' },
];
const AISLES = [['meat', 'Meat & fish'], ['dairy', 'Dairy & eggs'], ['veg', 'Fruit & veg'], ['bread', 'Bread'], ['pantry', 'Pantry']];
const SHOP_SLOTS = ['Sat morning', 'Sat evening', 'Sun morning', 'Order online'];
const ACTIVITY = [
  { id: 'low', n: 'Mostly sitting', sub: 'Desk days, short walks' },
  { id: 'light', n: 'Lightly active', sub: 'On my feet, some walks' },
  { id: 'moderate', n: 'Active', sub: 'Workouts 3 to 4 times a week' },
  { id: 'high', n: 'Very active', sub: 'Training most days' },
];
const SPLITS = [
  { id: 'balanced', n: 'Balanced', b: .25, l: .35, d: .30, s: .10 },
  { id: 'lunch', n: 'Bigger lunch', b: .20, l: .40, d: .30, s: .10 },
  { id: 'dinner', n: 'Bigger dinner', b: .20, l: .30, d: .40, s: .10 },
];
const RATE_TAGS = ['Filling', 'Too dry', 'Loved it', 'Again soon', 'Never again'];

/* Ingredients. k = kcal per unit, p = protein g per unit, grp = substitute family. */
const ING = {};
const ing = (id, n, e, aisle, u, k, p, grp, x) => { ING[id] = Object.assign({ id, n, e, aisle, u, k, p, grp }, x || {}); };
ing('chicken', 'Chicken breast', '🍗', 'meat', 'g', 1.65, .31, 'chicken');
ing('beef', 'Lean minced beef', '🥩', 'meat', 'g', 1.9, .24, 'beef');
ing('steak', 'Beef strips', '🥩', 'meat', 'g', 1.6, .27, 'beef');
ing('salmon', 'Salmon fillet', '🐟', 'meat', 'g', 2.0, .21, 'fish');
ing('whitefish', 'White fish fillet', '🐟', 'meat', 'g', .95, .20, 'fish');
ing('tuna', 'Tuna in water', '🥫', 'pantry', 'g', 1.15, .26, 'fish');
ing('shrimp', 'Shrimp', '🍤', 'meat', 'g', .99, .24, 'shrimp');
ing('egg', 'Eggs', '🥚', 'dairy', 'pc', 72, 6.3, 'egg', { whole: 1 });
ing('yogurt', 'Greek yogurt', '🥛', 'dairy', 'g', .75, .09, 'dairy');
ing('labneh', 'Labneh', '🥛', 'dairy', 'g', 1.6, .07, 'dairy');
ing('halloumi', 'Light halloumi', '🧀', 'dairy', 'g', 2.6, .22, 'cheese');
ing('feta', 'Feta', '🧀', 'dairy', 'g', 2.6, .14, 'cheese');
ing('parmesan', 'Parmesan', '🧀', 'dairy', 'g', 4.0, .36, 'cheese');
ing('milk', 'Milk', '🥛', 'dairy', 'ml', .5, .034, 'dairy');
ing('tomato', 'Tomato', '🍅', 'veg', 'g', .18, .009, 'veg');
ing('cucumber', 'Cucumber', '🥒', 'veg', 'g', .15, .007, 'veg');
ing('lettuce', 'Lettuce', '🥬', 'veg', 'g', .15, .012, 'veg');
ing('spinach', 'Spinach', '🍃', 'veg', 'g', .23, .029, 'veg');
ing('broccoli', 'Broccoli', '🥦', 'veg', 'g', .34, .028, 'veg');
ing('zucchini', 'Zucchini', '🥒', 'veg', 'g', .17, .012, 'veg');
ing('carrot', 'Carrot', '🥕', 'veg', 'g', .41, .009, 'veg');
ing('pepper', 'Bell pepper', '🫑', 'veg', 'g', .26, .01, 'veg');
ing('mushroom', 'Mushrooms', '🍄', 'veg', 'g', .22, .031, 'veg');
ing('greenbeans', 'Green beans', '🌱', 'veg', 'g', .31, .018, 'veg');
ing('corn', 'Sweetcorn', '🌽', 'veg', 'g', .86, .032, 'veg');
ing('onion', 'Onion', '🧅', 'veg', 'g', .4, .011, 'allium');
ing('garlic', 'Garlic', '🧄', 'veg', 'clove', 4, .2, 'allium');
ing('potato', 'Potato', '🥔', 'veg', 'g', .77, .02, 'starch');
ing('sweetpotato', 'Sweet potato', '🍠', 'veg', 'g', .86, .016, 'starch');
ing('avocado', 'Avocado', '🥑', 'veg', 'g', 1.6, .02, 'fat');
ing('lemon', 'Lemon', '🍋', 'veg', 'pc', 17, .6, 'citrus');
ing('banana', 'Banana', '🍌', 'veg', 'pc', 105, 1.3, 'fruit');
ing('apple', 'Apple', '🍎', 'veg', 'pc', 95, .5, 'fruit');
ing('berries', 'Berries', '🫐', 'veg', 'g', .5, .007, 'fruit');
ing('parsley', 'Parsley', '🌿', 'veg', 'bunch', 0, 0, 'herb', { herb: 1 });
ing('mint', 'Mint', '🌿', 'veg', 'bunch', 0, 0, 'herb', { herb: 1 });
ing('bread', 'Bread of choice', '🍞', 'bread', 'pc', 130, 4.5, 'bread');
ing('tortilla', 'Whole-wheat tortilla', '🫓', 'bread', 'pc', 120, 3.5, 'bread');
ing('rice', 'Rice', '🍚', 'pantry', 'g', 1.3, .027, 'grain', { buy: .35, cooked: 1 });
ing('pasta', 'Pasta', '🍝', 'pantry', 'g', 1.5, .055, 'grain', { buy: .45, cooked: 1 });
ing('quinoa', 'Quinoa', '🌾', 'pantry', 'g', 1.2, .044, 'grain', { buy: .35, cooked: 1 });
ing('bulgur', 'Bulgur', '🌾', 'pantry', 'g', .83, .031, 'grain', { buy: .35, cooked: 1 });
ing('oats', 'Oats', '🥣', 'pantry', 'g', 3.8, .13, 'grain');
ing('lentils', 'Lentils', '🫘', 'pantry', 'g', 1.16, .09, 'pulse', { buy: .4, cooked: 1 });
ing('chickpeas', 'Chickpeas, canned', '🫘', 'pantry', 'g', 1.3, .07, 'pulse');
ing('beans', 'Kidney beans, canned', '🫘', 'pantry', 'g', 1.2, .08, 'pulse');
ing('passata', 'Tomato passata', '🥫', 'pantry', 'g', .3, .015, 'sauce');
ing('almonds', 'Almonds', '🌰', 'pantry', 'g', 5.8, .21, 'nut');
ing('walnuts', 'Walnuts', '🌰', 'pantry', 'g', 6.5, .15, 'nut');
ing('darkchoc', 'Dark chocolate', '🍫', 'pantry', 'g', 5.5, .07, 'sweet');
ing('pb', 'Peanut butter', '🥜', 'pantry', 'tbsp', 95, 3.5, 'spread');
ing('tahini', 'Tahini', '🫙', 'pantry', 'tbsp', 89, 2.6, 'spread');
ing('hummus', 'Hummus', '🫙', 'pantry', 'tbsp', 35, 1.2, 'spread');
ing('chia', 'Chia seeds', '🌱', 'pantry', 'tbsp', 60, 2, 'seed');
ing('oliveoil', 'Olive oil', '🫒', 'pantry', 'tsp', 40, 0, 'oil', { staple: 1 });
ing('honey', 'Honey', '🍯', 'pantry', 'tsp', 21, 0, 'sweet', { staple: 1 });
ing('soy', 'Soy sauce', '🍶', 'pantry', 'tbsp', 10, 1, 'season', { staple: 1 });
ing('zaatar', "Za'atar", '🌿', 'pantry', 'tsp', 5, 0, 'season', { staple: 1 });
['salt:Salt & pepper', 'spices:Seven spices', 'cumin:Cumin', 'paprika:Paprika', 'sumac:Sumac', 'thyme:Thyme', 'chilli:Chilli flakes']
  .forEach(s => { const [id, n] = s.split(':'); ing(id, n, '🧂', 'pantry', '', 0, 0, 'season', { staple: 1 }); });

/* Recipes. i: "ingredient amount ROLE" — P protein and C carb scale per person,
   V vegetables, F fat, X extras stay fixed, S seasoning goes in after Rhea's portion.
   steps: "text|minutes" adds a timer; "@rhea" is where her portion comes out. */
const RECIPES = {};
const R = r => {
  r.i = r.i.split(',').map(t => { const [id, a, role] = t.trim().split(/\s+/); return { id, a: +a, role }; });
  RECIPES[r.id] = r;
};
/* Breakfast */
R({ id: 'b-labneh', n: "Labneh & za'atar toast", s: 'Labneh toast', m: 'b', p: 'dairy', dish: 'Toast', t: 8, fill: 3, e: '🥪', bread: 1,
  i: 'bread 1 C, labneh 60 P, cucumber 80 V, tomato 80 V, oliveoil 1 F, zaatar 1 S, mint 0 X',
  steps: ['Toast the bread and spread it with plain labneh.', '@rhea', "Add za'atar, olive oil and a pinch of salt.", 'Slice the cucumber and tomato on the side.'],
  rhea: ['partly', "Plain labneh on a strip of soft bread, before za'atar or salt", 'Finger-size strip, crust off'],
  uc: ['swaps', 'Leave out the raw tomato and the cucumber skin. Peeled cucumber is fine.'] });
R({ id: 'b-omelette', n: 'Spinach & mushroom omelette', s: 'Omelette', m: 'b', p: 'eggs', dish: 'Omelette', t: 10, fill: 4, e: '🍳', bread: 1,
  i: 'egg 2 P, spinach 60 V, mushroom 60 V, bread 1 C, oliveoil 1 F, salt 0 S',
  steps: ['Soften the mushrooms and spinach in the oil.|3', 'Pour in the beaten eggs and cook until just set.|3', '@rhea', 'Season with salt and pepper, fold, and serve with the bread.'],
  rhea: ['easy', 'A strip of plain omelette, before salt', 'Finger-size strips'],
  uc: ['swaps', 'Leave out the mushrooms. Cooked spinach is fine.'] });
R({ id: 'b-oats', n: 'Overnight oats with berries', s: 'Overnight oats', m: 'b', p: 'dairy', dish: 'Bowl', t: 5, fill: 4, e: '🥣',
  i: 'oats 40 C, milk 150 P, yogurt 80 P, chia 1 X, berries 80 V, honey 1 S',
  steps: ['Stir the oats, milk, yogurt and chia together.', '@rhea', 'Sweeten the rest with honey. Chill overnight, or for at least 20 minutes.', 'Top with the berries.'],
  rhea: ['partly', 'A few spoons of the oat mix, before honey. No honey under one', 'Soft and spoonable, with mashed berries'],
  uc: ['swaps', 'Leave out the chia and the berries. Use a ripe banana instead.'] });
R({ id: 'b-shakshuka', n: 'Shakshuka', s: 'Shakshuka', m: 'b', p: 'eggs', dish: 'Skillet', t: 20, fill: 4, e: '🥘', bread: 1,
  i: 'egg 2 P, passata 200 V, pepper 80 V, onion 40 V, garlic 1 X, bread 1 C, oliveoil 1 F, cumin 0 S',
  steps: ['Soften the onion and pepper in the oil.|5', 'Add the garlic and passata and simmer.|8', 'Crack in the eggs, cover and cook until set.|5', '@rhea', 'Season the pan with salt, cumin and chilli. Serve with the bread.'],
  rhea: ['easy', 'One egg with a spoon of sauce, before salt or chilli', 'Mashed together'],
  uc: ['swaps', 'Leave out the chilli and the pepper skins. Keep the sauce smooth.'],
  quick: ['Quick shakshuka', 10, 'Skip the onion and pepper. Warm the passata, crack in the eggs, cover.'] });
R({ id: 'b-yogurt', n: 'Greek yogurt bowl', s: 'Yogurt bowl', m: 'b', p: 'dairy', dish: 'Bowl', t: 3, fill: 3, e: '🫐',
  i: 'yogurt 200 P, banana 1 C, oats 20 C, walnuts 15 F, honey 1 S',
  steps: ['Spoon the yogurt into bowls.', '@rhea', 'Top with banana, oats, walnuts and a little honey.'],
  rhea: ['easy', 'Plain yogurt with mashed banana. No honey, no whole nuts', 'Spoonable'],
  uc: ['swaps', 'Leave out the walnuts and the oats.'] });
R({ id: 'b-halloumi', n: 'Halloumi & tomato wrap', s: 'Halloumi wrap', m: 'b', p: 'dairy', dish: 'Wrap', t: 8, fill: 3, e: '🌯', bread: 1,
  i: 'halloumi 60 P, bread 1 C, tomato 80 V, cucumber 60 V, mint 0 X, oliveoil 1 F',
  steps: ['Grill the halloumi slices until golden.|4', 'Warm the bread.', 'Fill with halloumi, tomato, cucumber and mint.'],
  rhea: null,
  uc: ['swaps', 'Leave out the raw tomato and cucumber. Add a little cooked zucchini instead.'] });
R({ id: 'b-avo', n: 'Egg & avocado toast', s: 'Avocado toast', m: 'b', p: 'eggs', dish: 'Toast', t: 8, fill: 4, e: '🥑', bread: 1,
  i: 'egg 2 P, bread 1 C, avocado 50 F, lemon 0.5 X, salt 0 S',
  steps: ['Boil or fry the eggs.|6', 'Mash the avocado with a squeeze of lemon.', '@rhea', 'Season with salt and pepper. Pile onto the toast.'],
  rhea: ['easy', 'Mashed avocado and a piece of egg, before salt', 'Mashed, or on a soft bread strip'],
  uc: ['friendly', 'Usually fine as is. Go easy on the avocado on a flare day.'] });
R({ id: 'b-pancakes', n: 'Banana oat pancakes', s: 'Pancakes', m: 'b', p: 'eggs', dish: 'Pancakes', t: 12, fill: 3, e: '🥞',
  i: 'banana 1 C, egg 2 P, oats 40 C, yogurt 60 P, berries 60 V, oliveoil 1 F',
  steps: ['Blend the banana, eggs and oats into a batter.', 'Cook small pancakes, about two minutes a side.|6', '@rhea', 'Serve with yogurt and berries.'],
  rhea: ['easy', 'One or two plain pancakes', 'Finger-size strips'],
  uc: ['friendly', 'Usually fine as is. Swap the berries for more banana on a flare day.'] });
R({ id: 'b-pb', n: 'Peanut butter & banana toast', s: 'PB toast', m: 'b', p: 'plant', dish: 'Toast', t: 4, fill: 3, e: '🍞', bread: 1,
  i: 'bread 1 C, pb 1 P, banana 1 C, chia 0.5 X',
  steps: ['Toast the bread.', '@rhea', 'Spread with peanut butter. Top with banana slices and chia.'],
  rhea: ['partly', 'Mashed banana. Peanut butter only if it is already introduced', 'Mashed'],
  uc: ['friendly', 'Use smooth peanut butter and leave out the chia.'] });
/* Lunch */
R({ id: 'l-chicken-rice', n: 'Chicken & rice bowl', s: 'Chicken bowl', m: 'l', p: 'chicken', dish: 'Bowl', t: 25, fill: 4, e: '🍛',
  i: 'chicken 140 P, rice 150 C, broccoli 120 V, carrot 60 V, oliveoil 1 F, lemon 0.5 X, salt 0 S',
  steps: ['Cook the rice.|12', 'Pan-cook the chicken in the oil, unseasoned, until done.|8', 'Steam the broccoli and carrot until soft.|6', '@rhea', 'Season the rest with salt, pepper and lemon.'],
  rhea: ['easy', 'Plain chicken, rice and broccoli, before salt', 'Mashed, or finger-size strips'],
  uc: ['friendly', 'Usually fine as is. Cook the vegetables until very soft.'],
  quick: ['Quick chicken bowl', 10, 'Slice the chicken thin so it cooks in four minutes. Use microwave rice.'] });
R({ id: 'l-tawook', n: 'Shish tawook wrap', s: 'Tawook wrap', m: 'l', p: 'chicken', dish: 'Wrap', t: 20, fill: 4, e: '🥙', bread: 1,
  i: 'chicken 130 P, bread 1 C, yogurt 30 X, lettuce 40 V, tomato 60 V, garlic 1 X, lemon 0.5 X, paprika 0 S',
  steps: ['Cut the chicken into strips.', '@rhea', 'Toss the rest with yogurt, garlic, lemon and paprika.', 'Pan-grill until charred at the edges.|8', 'Wrap with lettuce and tomato.'],
  rhea: ['partly', 'A few plain chicken strips, before the marinade. Cook them in a corner of the pan', 'Finger-size strips, well cooked'],
  uc: ['swaps', 'Leave out the raw garlic and the tomato. Use peeled cucumber.'],
  quick: ['Quick tawook plate', 10, 'Skip the marinade time. Season, sear thin strips, bread on the side.'] });
R({ id: 'l-seafood-salad', n: 'Seafood salad bowl', s: 'Seafood salad', m: 'l', p: 'fish', dish: 'Salad', t: 10, fill: 3, e: '🥗', bread: 1, alts: ['tuna', 'salmon', 'shrimp'],
  i: 'ALT 120 P, bread 1 C, lettuce 60 V, cucumber 80 V, tomato 80 V, corn 40 V, oliveoil 1 F, lemon 0.5 X, salt 0 S',
  steps: ['Cook the fish or shrimp if it is raw. Tuna goes straight in.|6', '@rhea', 'Chop the vegetables and toss with oil, lemon and salt.', 'Top with the fish. Bread on the side.'],
  rhea: ['partly', 'A little plain fish, before dressing. Shellfish only if it is already introduced', 'Flaked and mashed. Check for bones'],
  uc: ['swaps', 'Leave out the corn and raw vegetables. Use peeled, cooked zucchini.'] });
R({ id: 'l-kafta', n: 'Kafta & potato tray', s: 'Kafta tray', m: 'l', p: 'beef', dish: 'Tray bake', t: 35, fill: 5, e: '🥔',
  i: 'beef 130 P, potato 150 C, tomato 100 V, onion 40 V, parsley 0 X, oliveoil 1 F, spices 0 S',
  steps: ['Mix the beef with grated onion and parsley.', '@rhea', 'Season the rest with salt and seven spices. Shape into patties.', 'Layer potato slices, patties and tomato in a tray.', 'Bake at 200°C until the potatoes are soft.|25'],
  rhea: ['easy', 'A small patty, shaped before the salt and spices', 'Crumbled, with mashed potato'],
  uc: ['friendly', 'Peel the potato and tomato. Go light on the spices.'],
  quick: ['Pan kafta', 12, 'Skip the oven. Fry thin patties, with tomato in the same pan.'] });
R({ id: 'l-beef-bowl', n: 'Beef & bean bowl', s: 'Beef bowl', m: 'l', p: 'beef', dish: 'Bowl', t: 20, fill: 5, e: '🫘',
  i: 'beef 110 P, rice 120 C, beans 60 C, corn 40 V, tomato 80 V, avocado 40 F, lettuce 40 V, cumin 0 S',
  steps: ['Cook the rice.|12', 'Brown the beef, unseasoned.|6', '@rhea', 'Season the beef with cumin, paprika and salt. Stir in the beans and corn.|3', 'Serve over rice with tomato, lettuce and avocado.'],
  rhea: ['partly', 'Plain beef and rice, with mashed avocado', 'Mashed together'],
  uc: ['swaps', 'Leave out the beans and corn. Keep the rice, beef and avocado.'],
  quick: ['Quick beef bowl', 10, 'Use microwave rice and brown the beef on high heat.'] });
R({ id: 'l-salmon-quinoa', n: 'Salmon & quinoa bowl', s: 'Salmon bowl', m: 'l', p: 'fish', dish: 'Bowl', t: 20, fill: 4, e: '🍱',
  i: 'salmon 130 P, quinoa 130 C, cucumber 80 V, spinach 40 V, avocado 40 F, soy 1 S, lemon 0.5 X',
  steps: ['Cook the quinoa.|12', 'Pan-sear the salmon, skin side first.|8', '@rhea', 'Dress the rest with soy and lemon.', 'Build the bowls with cucumber, spinach and avocado.'],
  rhea: ['easy', 'Flaked salmon and mashed avocado, before soy', 'Flaked and mashed. Check for bones'],
  uc: ['friendly', 'Usually fine as is. Peel the cucumber and wilt the spinach.'],
  quick: ['Quick salmon bowl', 10, 'Cube the salmon so it cooks in four minutes. Use ready-cooked quinoa.'] });
R({ id: 'l-lentil-soup', n: 'Lentil soup & toast', s: 'Lentil soup', m: 'l', p: 'plant', dish: 'Soup', t: 30, fill: 4, e: '🍲', bread: 1,
  i: 'lentils 200 P, carrot 60 V, onion 40 V, potato 60 C, bread 1 C, oliveoil 1 F, lemon 0.5 X, cumin 0 S',
  steps: ['Soften the onion and carrot in the oil.|4', 'Add lentils, potato and water. Simmer until soft.|20', 'Blend until smooth.', '@rhea', 'Season with salt, cumin and lemon. Serve with the toast.'],
  rhea: ['easy', 'A small bowl of the blended soup, before salt and cumin', 'Smooth, from a spoon'],
  uc: ['friendly', 'Blend it very smooth and leave out the cumin.'],
  quick: ['Quick lentil soup', 12, 'Use red split lentils. They are soft in ten minutes.'] });
R({ id: 'l-fattoush', n: 'Halloumi fattoush', s: 'Fattoush', m: 'l', p: 'dairy', dish: 'Salad', t: 12, fill: 3, e: '🧀', bread: 1,
  i: 'halloumi 80 P, bread 1 C, lettuce 60 V, tomato 80 V, cucumber 80 V, pepper 40 V, oliveoil 1 F, lemon 0.5 X, sumac 0 S',
  steps: ['Toast the bread and break it into pieces.', 'Grill the halloumi.|4', 'Chop the vegetables. Dress with oil, lemon and sumac.', 'Toss everything together.'],
  rhea: null,
  uc: ['swaps', 'Leave out the raw vegetables. Serve the halloumi with cooked zucchini and bread.'] });
R({ id: 'l-fried-rice', n: 'Egg fried rice', s: 'Fried rice', m: 'l', p: 'eggs', dish: 'Stir-fry', t: 12, fill: 4, e: '🍚',
  i: 'egg 2 P, rice 150 C, greenbeans 60 V, carrot 50 V, onion 20 V, soy 1 S, oliveoil 1 F',
  steps: ['Scramble the eggs in the oil and set aside.|2', 'Stir-fry the vegetables until soft.|4', 'Add the cooked rice and the eggs. Toss on high heat.|3', '@rhea', 'Season the rest with soy.'],
  rhea: ['easy', 'Egg, rice and soft carrot, before soy', 'Mashed lightly'],
  uc: ['friendly', 'Cook the vegetables until very soft. Go light on the soy.'] });
R({ id: 'l-chickpea', n: 'Chickpea & tahini bowl', s: 'Chickpea bowl', m: 'l', p: 'plant', dish: 'Bowl', t: 10, fill: 4, e: '🧆',
  i: 'chickpeas 150 P, bulgur 100 C, cucumber 80 V, tomato 80 V, parsley 0 X, tahini 1 F, lemon 0.5 X, salt 0 S',
  steps: ['Soak the bulgur in boiling water.|8', 'Rinse the chickpeas.', '@rhea', 'Whisk tahini, lemon, salt and a splash of water.', 'Toss everything with the chopped vegetables.'],
  rhea: ['partly', 'Chickpeas mashed with a little water, before tahini and salt', 'Mashed smooth'],
  uc: ['swaps', 'Leave out the raw vegetables and whole chickpeas. Try hummus on toast instead.'] });
/* Dinner */
R({ id: 'd-shrimp-tacos', n: 'Shrimp tacos', s: 'Shrimp tacos', m: 'd', p: 'shrimp', dish: 'Tacos', t: 20, fill: 3, e: '🌮',
  i: 'shrimp 150 P, tortilla 2 C, lettuce 50 V, tomato 60 V, avocado 40 F, yogurt 30 X, lemon 0.5 X, paprika 0 S',
  steps: ['Mash the avocado. Chop the lettuce and tomato.', '@rhea', 'Toss the shrimp with paprika, salt and lemon.', 'Sear the shrimp, about two minutes a side.|4', 'Warm the tortillas and fill them. Yogurt on top.'],
  rhea: ['partly', 'Mashed avocado and tomato. Shrimp only if shellfish is already introduced', 'Mashed, with a soft tortilla strip'],
  uc: ['swaps', 'Leave out the paprika and raw tomato. Keep the shrimp, avocado and tortilla.'],
  quick: ['Shrimp taco bowl', 10, 'Skip warming the tortillas. Sear the shrimp and toss everything over lettuce.'] });
R({ id: 'd-salmon-tray', n: 'Baked salmon & potatoes', s: 'Salmon tray', m: 'd', p: 'fish', dish: 'Tray bake', t: 40, fill: 5, e: '🐟',
  i: 'salmon 140 P, potato 180 C, greenbeans 120 V, oliveoil 1 F, lemon 0.5 X, garlic 1 X, salt 0 S',
  steps: ['Cut the potatoes small. Roast with the oil at 200°C.|20', 'Add the salmon and green beans to the tray, unseasoned.|15', '@rhea', 'Season the rest with salt, garlic and lemon.'],
  rhea: ['easy', 'Flaked salmon, potato and soft green beans, before salt', 'Mashed, or finger-size pieces. Check for bones'],
  uc: ['friendly', 'Usually fine as is. Peel the potatoes.'],
  quick: ['Pan salmon', 10, 'Sear the salmon while the potatoes cook in the microwave. Same beans, steamed.'] });
R({ id: 'd-stirfry', n: 'Chicken & veg stir-fry', s: 'Stir-fry', m: 'd', p: 'chicken', dish: 'Stir-fry', t: 20, fill: 4, e: '🥡',
  i: 'chicken 140 P, rice 130 C, pepper 80 V, broccoli 80 V, carrot 50 V, garlic 1 X, soy 1 S, oliveoil 1 F',
  steps: ['Cook the rice.|12', 'Stir-fry the chicken in the oil until golden.|5', 'Add the vegetables and cook until just soft.|5', '@rhea', 'Add garlic and soy to the pan for the last minute.|1'],
  rhea: ['easy', 'Chicken, rice and soft vegetables, before soy and garlic', 'Finger-size strips, or mashed'],
  uc: ['swaps', 'Leave out the pepper and garlic. Cook the broccoli and carrot until soft.'],
  quick: ['Quick stir-fry', 12, 'Use microwave rice and slice everything thin.'] });
R({ id: 'd-bolognese', n: 'Beef bolognese', s: 'Bolognese', m: 'd', p: 'beef', dish: 'Pasta', t: 30, fill: 5, e: '🍝',
  i: 'beef 110 P, pasta 150 C, passata 150 V, onion 40 V, carrot 50 V, garlic 1 X, parmesan 10 X, oliveoil 1 F, salt 0 S',
  steps: ['Soften the onion and carrot in the oil.|5', 'Brown the beef, then add passata and garlic. Simmer.|15', 'Cook the pasta.|10', '@rhea', 'Season the sauce with salt and pepper. Parmesan on top.'],
  rhea: ['easy', 'Pasta with a spoon of sauce, before salt', 'Chopped small, or mashed'],
  uc: ['friendly', 'Usually fine as is. Keep the sauce smooth and go light on garlic.'],
  quick: ['Quick bolognese', 15, 'Skip the onion and carrot. Brown the beef, add passata, simmer while the pasta cooks.'] });
R({ id: 'd-chicken-tray', n: 'Lemon chicken tray bake', s: 'Chicken tray', m: 'd', p: 'chicken', dish: 'Tray bake', t: 40, fill: 4, e: '🍗',
  i: 'chicken 150 P, sweetpotato 160 C, zucchini 100 V, onion 40 V, oliveoil 1 F, lemon 0.5 X, thyme 0 S',
  steps: ['Cut everything into chunks and toss with the oil.', 'Roast at 200°C, unseasoned.|30', '@rhea', 'Season the rest with salt, thyme and lemon. Back in the oven for five minutes.|5'],
  rhea: ['easy', 'Chicken, sweet potato and zucchini, before salt', 'Mashed, or finger-size strips'],
  uc: ['friendly', 'Usually fine as is. Peel the zucchini.'],
  quick: ['Pan lemon chicken', 15, 'Slice thin and pan-fry. Sweet potato in the microwave.'] });
R({ id: 'd-fish-rice', n: 'Fish & rice with tahini', s: 'Fish & rice', m: 'd', p: 'fish', dish: 'Plate', t: 30, fill: 4, e: '🐠',
  i: 'whitefish 150 P, rice 140 C, onion 60 V, tahini 1 F, lemon 0.5 X, oliveoil 1 F, cumin 0 S',
  steps: ['Brown the onion slowly in the oil.|10', 'Cook the rice with the onion.|12', 'Bake or pan-cook the fish, unseasoned.|8', '@rhea', 'Season with salt and cumin. Whisk tahini with lemon and spoon it over.'],
  rhea: ['easy', 'Flaked fish and rice, before salt and cumin', 'Flaked and mashed. Check for bones'],
  uc: ['friendly', 'Usually fine as is. Go light on the onion.'],
  quick: ['Quick fish & rice', 12, 'Pan-cook the fish and use microwave rice. Tahini sauce as usual.'] });
R({ id: 'd-seafood-pasta', n: 'Garlic seafood pasta', s: 'Seafood pasta', m: 'd', p: 'shrimp', dish: 'Pasta', t: 20, fill: 4, e: '🍤', alts: ['shrimp', 'tuna', 'salmon'],
  i: 'ALT 130 P, pasta 150 C, zucchini 100 V, garlic 2 X, oliveoil 1 F, lemon 0.5 X, parsley 0 X, chilli 0 S',
  steps: ['Cook the pasta.|10', 'Soften the zucchini in the oil.|4', '@rhea', 'Add the garlic and chilli, then the seafood. Cook through.|4', 'Toss with the pasta, lemon and parsley.'],
  rhea: ['partly', 'Plain pasta and soft zucchini, before garlic and chilli', 'Chopped small'],
  uc: ['swaps', 'Leave out the chilli and garlic. Peel the zucchini.'],
  quick: ['Quick seafood pasta', 12, 'Use thin pasta and cook the seafood in the same pan as the zucchini.'] });
R({ id: 'd-fajitas', n: 'Beef & pepper fajitas', s: 'Fajitas', m: 'd', p: 'beef', dish: 'Wrap', t: 20, fill: 4, e: '🫑',
  i: 'steak 130 P, tortilla 2 C, pepper 120 V, onion 60 V, avocado 40 F, yogurt 30 X, paprika 0 S, oliveoil 1 F',
  steps: ['Slice the beef, pepper and onion into strips.', 'Sear the beef in the oil, unseasoned.|4', '@rhea', 'Add the pepper and onion with paprika, cumin and salt.|6', 'Fill the tortillas. Avocado and yogurt on top.'],
  rhea: ['partly', 'A few plain beef strips and mashed avocado', 'Very thin strips, or chopped small'],
  uc: ['swaps', 'Leave out the pepper, onion and paprika. Keep the beef, avocado and tortilla.'],
  quick: ['Quick fajita bowl', 10, 'Skip the tortillas. Sear everything together and eat over lettuce.'] });
R({ id: 'd-chickpea-stew', n: 'Chickpea & spinach stew', s: 'Chickpea stew', m: 'd', p: 'plant', dish: 'Stew', t: 25, fill: 4, e: '🥘',
  i: 'chickpeas 160 P, rice 120 C, spinach 100 V, passata 150 V, onion 40 V, garlic 1 X, oliveoil 1 F, cumin 0 S',
  steps: ['Cook the rice.|12', 'Soften the onion in the oil, then add passata and chickpeas.|10', 'Stir in the spinach until it wilts.|2', '@rhea', 'Season with salt, cumin and garlic.'],
  rhea: ['easy', 'Chickpeas and spinach in sauce with rice, before salt', 'Mashed together'],
  uc: ['swaps', 'Leave out the whole chickpeas and garlic. Blend the stew smooth.'],
  quick: ['Quick chickpea stew', 10, 'Skip the onion. Warm passata, chickpeas and spinach together. Microwave rice.'] });
R({ id: 'd-frittata', n: 'Veggie frittata', s: 'Frittata', m: 'd', p: 'eggs', dish: 'Bake', t: 25, fill: 4, e: '🥧',
  i: 'egg 3 P, potato 100 C, zucchini 100 V, onion 40 V, feta 30 X, lettuce 40 V, oliveoil 1 F, salt 0 S',
  steps: ['Soften the potato, zucchini and onion in the oil.|8', '@rhea', 'Season the eggs, pour them over and add the feta.', 'Cook gently, then finish under the grill.|10', 'Serve with the lettuce.'],
  rhea: ['partly', 'A little egg cooked with the soft vegetables, before salt and feta', 'Finger-size strips'],
  uc: ['friendly', 'Usually fine as is. Peel the zucchini and potato.'],
  quick: ['Quick veggie scramble', 10, 'Skip the grill. Scramble the eggs through the softened vegetables.'] });
R({ id: 'd-chicken-soup', n: 'Chicken & vermicelli soup', s: 'Chicken soup', m: 'd', p: 'chicken', dish: 'Soup', t: 30, fill: 3, e: '🍜',
  i: 'chicken 120 P, pasta 80 C, carrot 60 V, potato 80 C, onion 30 V, lemon 0.5 X, parsley 0 X, salt 0 S',
  steps: ['Simmer the chicken with carrot, potato and onion.|20', 'Shred the chicken. Add the vermicelli.|5', '@rhea', 'Season with salt, pepper and lemon.'],
  rhea: ['easy', 'Chicken, carrot and potato from the pot, before salt', 'Mashed with a little broth'],
  uc: ['friendly', 'A good flare-day meal as is.'],
  quick: ['Quick chicken soup', 15, 'Dice the chicken small so it cooks with the vermicelli.'] });
/* Snacks */
R({ id: 's-yogurt', n: 'Yogurt & berries', s: 'Yogurt & berries', m: 's', p: 'dairy', dish: 'Snack', t: 2, fill: 3, e: '🍓', sweet: 1,
  i: 'yogurt 150 P, berries 60 V', steps: ['Spoon the yogurt into a bowl and top with the berries.'], rhea: null, uc: null });
R({ id: 's-apple', n: 'Apple & peanut butter', s: 'Apple & PB', m: 's', p: 'plant', dish: 'Snack', t: 2, fill: 2, e: '🍎', sweet: 1,
  i: 'apple 1 C, pb 1 P', steps: ['Slice the apple. Peanut butter on the side.'], rhea: null, uc: null });
R({ id: 's-hummus', n: 'Hummus & carrot sticks', s: 'Hummus & carrot', m: 's', p: 'plant', dish: 'Snack', t: 3, fill: 2, e: '🥕',
  i: 'hummus 3 P, carrot 100 V', steps: ['Cut the carrot into sticks. Hummus on the side.'], rhea: null, uc: null });
R({ id: 's-labneh', n: 'Labneh & cucumber', s: 'Labneh & cucumber', m: 's', p: 'dairy', dish: 'Snack', t: 3, fill: 2, e: '🥒',
  i: 'labneh 50 P, cucumber 100 V, mint 0 X', steps: ['Slice the cucumber. Labneh and mint on the side.'], rhea: null, uc: null });
R({ id: 's-almonds', n: 'A handful of almonds', s: 'Almonds', m: 's', p: 'plant', dish: 'Snack', t: 1, fill: 2, e: '🌰',
  i: 'almonds 25 P', steps: ['Count out a small handful.'], rhea: null, uc: null });
R({ id: 's-choc', n: 'Banana, yogurt & dark chocolate', s: 'Banana & chocolate', m: 's', p: 'dairy', dish: 'Snack', t: 3, fill: 3, e: '🍫', sweet: 1,
  i: 'banana 1 C, yogurt 100 P, darkchoc 10 X', steps: ['Slice the banana over the yogurt. Grate the chocolate on top.'], rhea: null, uc: null });
R({ id: 's-egg', n: 'Boiled egg & tomato', s: 'Boiled egg', m: 's', p: 'eggs', dish: 'Snack', t: 8, fill: 4, e: '🥚',
  i: 'egg 1 P, tomato 80 V, salt 0 S', steps: ['Boil the egg.|7', 'Slice the tomato. Salt and pepper on top.'], rhea: null, uc: null });

/* Fat, carbs (total) and fiber per unit, approximate. */
const MAC = {
  chicken: [.036, 0, 0], beef: [.10, 0, 0], steak: [.06, 0, 0], salmon: [.13, 0, 0], whitefish: [.01, 0, 0], tuna: [.01, 0, 0],
  shrimp: [.005, .002, 0], egg: [5, .4, 0], yogurt: [.02, .04, 0], labneh: [.12, .05, 0], halloumi: [.17, .02, 0], feta: [.21, .04, 0],
  parmesan: [.28, .03, 0], milk: [.016, .048, 0], tomato: [.002, .039, .012], cucumber: [.001, .036, .005], lettuce: [.002, .029, .013],
  spinach: [.004, .036, .022], broccoli: [.004, .066, .026], zucchini: [.003, .031, .01], carrot: [.002, .096, .028], pepper: [.003, .06, .021],
  mushroom: [.003, .033, .01], greenbeans: [.001, .07, .027], corn: [.012, .19, .02], onion: [.001, .093, .017], garlic: [0, 1, .06],
  potato: [.001, .17, .022], sweetpotato: [.001, .20, .03], avocado: [.15, .085, .067], lemon: [.2, 5.4, 1.6], banana: [.4, 27, 3.1],
  apple: [.3, 25, 4.4], berries: [.003, .12, .024], bread: [1.5, 24, 2.5], tortilla: [3, 19, 3], rice: [.003, .28, .004],
  pasta: [.009, .30, .018], quinoa: [.019, .21, .028], bulgur: [.002, .19, .045], oats: [.07, .66, .10], lentils: [.004, .20, .079],
  chickpeas: [.026, .20, .06], beans: [.005, .21, .065], passata: [.002, .05, .015], almonds: [.5, .21, .12], walnuts: [.65, .14, .067],
  darkchoc: [.43, .46, .11], pb: [8, 3, 1], tahini: [8, 3, 1.4], hummus: [2.4, 2.2, .9], chia: [3.7, 5, 4.1], oliveoil: [4.5, 0, 0],
  honey: [0, 5.7, 0], soy: [0, 1, 0], zaatar: [.2, .6, .3],
};
Object.values(ING).forEach(g => { const m = MAC[g.id] || [0, 0, 0]; g.f = m[0]; g.c = m[1]; g.b = m[2]; });

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const splitOf = prof => SPLITS.find(x => x.id === prof.split) || SPLITS[0];
const mealTarget = (prof, m) => Math.round(prof.target * splitOf(prof)[m]);
function roundAmt(g, a) {
  if (a <= 0) return 0;
  if (g.u === 'g' || g.u === 'ml') { const st = a < 60 ? 5 : 10; return Math.max(st, Math.round(a / st) * st); }
  if (g.whole) return Math.max(1, Math.round(a));
  return Math.max(.5, Math.round(a * 2) / 2);
}
function lines(recipe) {
  return recipe.i.map(l => {
    const id = l.id === 'ALT' ? recipe.alts[0] : l.id, g = ING[id];
    return { id, n: id === 'bread' ? BREADS[0].s : g.n, u: g.u, a: l.a, role: l.role, g };
  });
}
/* One cook, sized per person: protein and carb lines scale to the person's meal target, the rest stays fixed.
   A baby's portion is a quarter of the plain parts, taken out before seasoning, fat and extras. */
function portion(recipe, prof, factor) {
  const ls = lines(recipe);
  let fx = 1, target = 0;
  if (!prof.baby) {
    let fixed = 0, scal = 0;
    ls.forEach(l => { const k = l.a * l.g.k; if (l.role === 'P' || l.role === 'C') scal += k; else fixed += k; });
    target = mealTarget(prof, recipe.m) * (factor || 1);
    fx = scal > 0 ? clamp((target - fixed) / scal, .5, 4.5) : 1;
  }
  const sum = { k: 0, p: 0, f: 0, c: 0, b: 0 };
  const items = ls.filter(l => !prof.baby || l.role === 'P' || l.role === 'C' || l.role === 'V').map(l => {
    const amt = prof.baby ? roundAmt(l.g, l.a * .25) : (l.role === 'P' || l.role === 'C' ? roundAmt(l.g, l.a * fx) : l.a);
    ['k', 'p', 'f', 'c', 'b'].forEach(x => { sum[x] += amt * l.g[x]; });
    return Object.assign({}, l, { amt });
  });
  const r1 = v => Math.round(v);
  return { items, k: Math.round(sum.k / 5) * 5, p: r1(sum.p), f: r1(sum.f), c: r1(Math.max(0, sum.c - sum.b)), b: r1(sum.b), target: Math.round(target) };
}
const FRAC = { '0.5': '½', '0.25': '¼', '0.75': '¾' };
function fmtNum(a) { const w = Math.floor(a), f = +(a - w).toFixed(2); return ((w ? String(w) : '') + (f ? (FRAC[String(f)] || String(f).slice(1)) : '')) || '0'; }
function fmtAmt(a, u) {
  if (!a) return u === 'bunch' ? 'a little' : 'to taste';
  if (u === 'g' || u === 'ml') return a + ' ' + u;
  if (u === 'pc') return fmtNum(a);
  if (u === 'clove') return fmtNum(a) + (a > 1 ? ' cloves' : ' clove');
  return fmtNum(a) + ' ' + u;
}
/* Simple meals for a baby, for slots the family recipe can't cover. Macros in grams; carbs exclude fiber. */
const BABY = [
  { n: 'Oats with mashed banana', k: 150, p: 4, f: 3, c: 25, b: 3 }, { n: 'Plain yogurt and soft pear', k: 110, p: 5, f: 4, c: 13, b: 2 },
  { n: 'Avocado on a soft toast strip', k: 140, p: 3, f: 9, c: 11, b: 4 }, { n: 'Steamed sweet potato and lentils', k: 130, p: 5, f: 1, c: 22, b: 4 },
  { n: 'Scrambled egg and soft bread', k: 150, p: 8, f: 8, c: 10, b: 1 }, { n: 'Mashed banana', k: 90, p: 1, f: 0, c: 21, b: 2 },
];
return { MEAL, SLOTS, SPLITS, PROTEINS, BREADS, ING, RECIPES, BABY, portion, mealTarget, fmtAmt };
})();
