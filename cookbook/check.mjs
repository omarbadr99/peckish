// Checks the cookbook and writes cookbook/REPORT.md. Exit code 1 when there are errors.
// Usage: node cookbook/check.mjs
// Portions are worked out with the app's own code (draft/data.js), so the report shows what the app shows.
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
recipes.forEach(r => { if (r.image && !fs.existsSync(path.join(here, 'images', r.image))) errors.push(`recipe ${r.id}: image ${r.image} is not in cookbook/images`); });
const noPhoto = recipes.filter(r => !r.image);
const estimated = ingredients.filter(g => g.source && g.source.db === 'estimate');

/* Portions, with the app's code */
const ctx = { window: { COOKBOOK: { ingredients, recipes } } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(here, '..', 'draft', 'data.js'), 'utf8'), ctx);
const B = ctx.window.Book;
const PEOPLE = [
  { key: 'Omar', target: 2100, protein: 150, split: 'balanced' },
  { key: 'Ruba', target: 1650, protein: 110, split: 'balanced' },
];
const rows = [];
recipes.forEach(r => {
  const R = B.RECIPES[r.id];
  const per = PEOPLE.map(pr => B.portion(R, pr));
  const om = per[0];
  const off = per.map((pt, i) => ({ who: PEOPLE[i].key, pt, d: (pt.k - pt.target) / pt.target }));
  off.forEach(o => { if (Math.abs(o.d) > 0.10) warn.push(`${r.id}: ${o.who}'s portion is ${o.pt.k} kcal against a ${o.pt.target} kcal ${SLOTS[r.slot].toLowerCase()} target (${o.d > 0 ? '+' : ''}${Math.round(o.d * 100)}%). The fixed ingredients are too big or too small to scale to it.`); });
  const kcalCheck = 4 * om.p + 4 * om.c + 2 * om.b + 9 * om.f;
  if (Math.abs(kcalCheck - om.k) / om.k > 0.08) warn.push(`${r.id}: Omar's portion says ${om.k} kcal but its macros add up to ${r0(kcalCheck)} kcal.`);
  if (om.b > 20) warn.push(`${r.id}: ${om.b} g fiber in one meal is unusually high. Check the amounts.`);
  if (r.slot !== 's' && om.p < 20) warn.push(`${r.id}: only ${om.p} g protein in Omar's main meal.`);
  rows.push({ r, om, ru: per[1] });
});

/* Report */
const slotOrder = ['b', 'l', 'd', 's'];
rows.sort((a, b) => slotOrder.indexOf(a.r.slot) - slotOrder.indexOf(b.r.slot) || a.r.name.localeCompare(b.r.name));
const pct = (v, t) => t ? Math.round(v / t * 100) + '%' : '';
let md = `# Cookbook report\n\nMade by \`node cookbook/check.mjs\` from ${ingredients.length} ingredients and ${recipes.length} recipes. `;
md += errors.length ? `**${errors.length} errors** must be fixed before the app can be built.` : 'No errors.';
md += ` ${warn.length} warnings.\n\n`;
if (errors.length) md += '## Errors\n\n' + errors.map(e => '- ' + e).join('\n') + '\n\n';
if (warn.length) md += '## Warnings\n\n' + warn.map(e => '- ' + e).join('\n') + '\n\n';
md += '## Ingredients to check against a label\n\n';
md += toLabel.length ? toLabel.map(g => `- **${g.name}** (\`${g.id}\`): ${(g.source && g.source.note) || 'no reference value yet.'}`).join('\n') + '\n\n' : 'None.\n\n';
md += `## Photos\n\n${recipes.length - noPhoto.length} of ${recipes.length} recipes have a photo. Still to make: ${noPhoto.map(r => r.name).join(', ')}.\n\n`;
md += '## Portions\n\nWhat each recipe comes to for Omar (2,100 kcal, 150 g protein) and Ruba (1,650 kcal, 110 g protein) on the balanced split. Carbs here exclude fiber.\n\n';
md += '| Recipe | Slot | Omar kcal | of target | Omar protein (g) | Fat (g) | Carbs (g) | Fiber (g) | Ruba kcal | Ruba protein (g) |\n|---|---|---:|---:|---:|---:|---:|---:|---:|---:|\n';
rows.forEach(({ r, om, ru }) => { md += `| ${r.name} | ${SLOTS[r.slot]} | ${om.k} | ${pct(om.k, om.target)} | ${om.p} | ${om.f} | ${om.c} | ${om.b} | ${ru.k} | ${ru.p} |\n`; });
md += `\n## Where the numbers come from\n\nPer-100 g values are from USDA FoodData Central, SR Legacy (public domain), read from the TempoLife food dataset (CC-BY-4.0), which carries the SR Legacy rows. ${estimated.length} ingredients are estimates until checked against a label. Seasonings and garnish herbs count as zero.\n`;
fs.writeFileSync(path.join(here, 'REPORT.md'), md);
console.log(errors.length ? `${errors.length} errors` : 'No errors', '·', warn.length, 'warnings · wrote cookbook/REPORT.md');
if (errors.length) { console.error(errors.map(e => '✗ ' + e).join('\n')); process.exit(1); }
