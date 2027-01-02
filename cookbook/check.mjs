// Checks the cookbook and writes cookbook/REPORT.md. Exit code 1 when there are errors.
// Usage: node cookbook/check.mjs
// Plates are worked out with the app's own code (draft/data.js, draft/fit.js), so the report shows what the app shows.
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { load, validate, atwater, SLOTS } from './lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const { ingredients, recipes } = load(here);
const errors = validate(ingredients, recipes);
const warn = [];
const r0 = n => Math.round(n);

/* Ingredient checks */
ingredients.forEach(g => {
  const p = g.per100;
  if (p.kcal >= 20) {
    const a = atwater(p), d = p.kcal - a;
    if (Math.abs(d) > 15 && Math.abs(d) / p.kcal > 0.12) warn.push(`${g.id}: ${p.kcal} kcal per 100 g, but its macros add up to ${r0(a)} kcal. Check the numbers.`);
  }
});
const toLabel = ingredients.filter(g => g.needsLabel);
const noPhoto = recipes.filter(r => !fs.existsSync(path.join(here, '..', 'draft', 'photos', r.id + '.webp')));
const estimated = ingredients.filter(g => g.source && g.source.db === 'estimate');

/* Everyone's plate, with the app's code */
const ctx = { window: { COOKBOOK: { ingredients, recipes } } };
ctx.window.window = ctx.window;
vm.createContext(ctx.window);
['larder.js', 'data.js', 'fit.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(here, '..', 'draft', f), 'utf8'), ctx.window));
const B = ctx.window.Book, Fit = ctx.window.Fit;
const PEOPLE = [
  { key: 'Omar', target: 2100, protein: 150, split: 'balanced' },
  { key: 'Ruba', target: 1650, protein: 110, split: 'balanced' },
];
const rows = [];
recipes.forEach(r => {
  const R = B.RECIPES[r.id];
  const per = PEOPLE.map(pr => { const goal = B.mealGoal(pr, r.slot), z = Fit.usual(R, goal, r.slot); return Object.assign(Fit.sum(R, z), { goal, plate: Fit.brief(R, z) }); });
  const om = per[0];
  /* Snacks are taken as they are written, the other meals are adjusted to their goal. */
  if (r.slot !== 's') per.forEach((pt, i) => {
    const d = (pt.k - pt.goal.k) / pt.goal.k;
    if (Math.abs(d) > 0.1 || pt.p < pt.goal.p * 0.9) warn.push(`${r.id}: ${PEOPLE[i].key}'s plate has ${pt.k} kcal and ${pt.p} g protein, the goal for ${SLOTS[r.slot].toLowerCase()} is ${pt.goal.k} kcal and ${pt.goal.p} g. Its ingredients can't be adjusted that far.`);
  });
  const kcalCheck = 4 * om.p + 4 * om.c + 2 * om.b + 9 * om.f;
  if (Math.abs(kcalCheck - om.k) / om.k > 0.08) warn.push(`${r.id}: Omar's plate says ${om.k} kcal but its macros add up to ${r0(kcalCheck)} kcal.`);
  if (om.b > 20) warn.push(`${r.id}: ${om.b} g fiber in one meal is unusually high. Check the amounts.`);
  if (r.slot !== 's' && om.p < 20) warn.push(`${r.id}: only ${om.p} g protein in Omar's main meal.`);
  rows.push({ r, om, ru: per[1] });
});

/* Report */
const slotOrder = ['b', 'l', 'd', 's'];
rows.sort((a, b) => slotOrder.indexOf(a.r.slot) - slotOrder.indexOf(b.r.slot) || a.r.name.localeCompare(b.r.name));
const pct = (v, t) => t ? Math.round(v / t * 100) + '%' : '';
const many = warn.length + (warn.length === 1 ? ' warning' : ' warnings');
let md = `# Cookbook report\n\nMade by \`node cookbook/check.mjs\` from ${ingredients.length} ingredients and ${recipes.length} recipes. `;
md += errors.length ? `**${errors.length} errors** must be fixed before the app can be built.` : 'No errors.';
md += ` ${many}.\n\n`;
if (errors.length) md += '## Errors\n\n' + errors.map(e => '- ' + e).join('\n') + '\n\n';
if (warn.length) md += '## Warnings\n\n' + warn.map(e => '- ' + e).join('\n') + '\n\n';
md += '## Ingredients to check against a label\n\n';
md += toLabel.length ? toLabel.map(g => `- **${g.name}** (\`${g.id}\`): ${(g.source && g.source.note) || 'no reference value yet.'}`).join('\n') + '\n\n' : 'None.\n\n';
md += `## Photos\n\n${recipes.length - noPhoto.length} of ${recipes.length} recipes have a photo.${noPhoto.length ? ` Still to make: ${noPhoto.map(r => r.name).join(', ')}.` : ''}\n\n`;
md += '## Plates\n\nWhat each recipe is adjusted to for Omar (2,100 kcal, 150 g protein) and Ruba (1,650 kcal, 110 g protein) on the balanced split. Carbs here exclude fiber.\n\n';
md += '| Recipe | Slot | Omar kcal | of goal | Protein (g) | Fat (g) | Carbs (g) | Fiber (g) | On the plate | Ruba kcal | Protein (g) | On the plate |\n|---|---|---:|---:|---:|---:|---:|---:|---|---:|---:|---|\n';
rows.forEach(({ r, om, ru }) => { md += `| ${r.name} | ${SLOTS[r.slot]} | ${om.k} | ${pct(om.k, om.goal.k)} | ${om.p} | ${om.f} | ${om.c} | ${om.b} | ${om.plate} | ${ru.k} | ${ru.p} | ${ru.plate} |\n`; });
md += `\n## Where the numbers come from\n\nPer-100 g values are from USDA FoodData Central, SR Legacy (public domain), read from the TempoLife food dataset (CC-BY-4.0), which carries the SR Legacy rows. ${estimated.length} ingredients are estimates until checked against a label. Seasonings and garnish herbs count as zero.\n`;
fs.writeFileSync(path.join(here, 'REPORT.md'), md);
console.log(errors.length ? `${errors.length} errors` : 'No errors', '·', many, '· wrote cookbook/REPORT.md');
if (errors.length) { console.error(errors.map(e => '✗ ' + e).join('\n')); process.exit(1); }
