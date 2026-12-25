// Shared by build.mjs and check.mjs: loading, unit maths and the structural checks.
import fs from 'fs';
import path from 'path';

export const ROLES = { P: 'protein', C: 'carb', V: 'vegetables', F: 'fat', X: 'extra', S: 'seasoning' };
export const SLOTS = { b: 'Breakfast', l: 'Lunch', d: 'Dinner', s: 'Snack' };
export const NO_AMOUNT = ['pinch', 'bunch'];

export function load(dir) {
  const read = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  return { ingredients: read('ingredients.json'), recipes: read('recipes.json') };
}

/* Grams in one of the ingredient's units. Grams and millilitres count as 1 unless the file says otherwise. */
export function gramsPer(ing, unit) {
  if (unit === 'g') return 1;
  if (ing.units && ing.units[unit] != null) return ing.units[unit];
  if (unit === 'ml') return 1;
  return null;
}

/* kcal, protein, fat, carbs (total) and fiber for one unit of an ingredient. */
export function perUnit(ing, unit) {
  const g = NO_AMOUNT.includes(unit) ? 0 : gramsPer(ing, unit);
  const f = (g || 0) / 100, p = ing.per100;
  return { kcal: p.kcal * f, protein: p.protein * f, fat: p.fat * f, carbs: p.carbs * f, fiber: p.fiber * f };
}

/* Energy from the macros with general Atwater factors; fiber counted at 2 kcal/g. */
export const atwater = p => 4 * p.protein + 4 * Math.max(0, p.carbs - p.fiber) + 2 * p.fiber + 9 * p.fat;

export function validate(ingredients, recipes) {
  const errs = [], byId = new Map();
  ingredients.forEach((g, i) => {
    const at = 'ingredient ' + (g.id || '#' + i);
    if (!g.id || !/^[a-z0-9-]+$/.test(g.id)) errs.push(at + ': id must be lowercase letters, digits or dashes');
    if (byId.has(g.id)) errs.push(at + ': duplicate id');
    byId.set(g.id, g);
    if (!g.name) errs.push(at + ': missing name');
    if (!g.unit) errs.push(at + ': missing unit');
    if (!g.basis) errs.push(at + ': missing basis (raw, cooked, dry, drained, as sold, garnish, to taste)');
    if (!g.source || !g.source.db) errs.push(at + ': missing source');
    const p = g.per100 || {};
    ['kcal', 'protein', 'fat', 'carbs', 'fiber'].forEach(k => { if (typeof p[k] !== 'number' || p[k] < 0) errs.push(at + ': per100.' + k + ' must be a number ≥ 0'); });
    if (p.fiber > p.carbs) errs.push(at + ': fiber is more than total carbs');
    if (p.protein + p.fat + p.carbs > 100.5) errs.push(at + ': protein + fat + carbs is more than 100 g per 100 g');
    if (!NO_AMOUNT.includes(g.unit) && gramsPer(g, g.unit) == null) errs.push(at + ': unit "' + g.unit + '" needs a weight in units');
  });
  const ids = new Set();
  recipes.forEach((r, i) => {
    const at = 'recipe ' + (r.id || '#' + i);
    if (!r.id || ids.has(r.id)) errs.push(at + ': missing or duplicate id');
    ids.add(r.id);
    if (!r.name) errs.push(at + ': missing name');
    if (!SLOTS[r.slot]) errs.push(at + ': slot must be b, l, d or s');
    if (!(r.minutes > 0)) errs.push(at + ': minutes must be more than 0');
    if (!Array.isArray(r.ingredients) || !r.ingredients.length) errs.push(at + ': no ingredients');
    (r.ingredients || []).forEach(l => {
      if (!ROLES[l.role]) errs.push(at + ': ' + l.ing + ' has role "' + l.role + '"; use one of ' + Object.keys(ROLES).join(', '));
      const list = l.ing === 'ALT' ? (r.alts || []) : [l.ing];
      if (l.ing === 'ALT' && !list.length) errs.push(at + ': uses ALT but has no alts');
      list.forEach(id => {
        const g = byId.get(id);
        if (!g) return errs.push(at + ': unknown ingredient "' + id + '"');
        const unit = l.ing === 'ALT' ? g.unit : l.unit;
        if (unit !== g.unit) errs.push(at + ': ' + id + ' is measured in ' + g.unit + ', not ' + unit);
      });
      if (typeof l.qty !== 'number' || l.qty < 0) errs.push(at + ': ' + l.ing + ' needs a quantity ≥ 0');
    });
    const steps = r.steps || [];
    if (!steps.some(s => s.text)) errs.push(at + ': no steps');
    const rheaStep = steps.some(s => s.rhea);
    if (r.rhea && !rheaStep) errs.push(at + ': has a portion for Rhea but no step that takes it out');
    if (!r.rhea && rheaStep) errs.push(at + ': has a Rhea step but no portion for her');
  });
  return errs;
}
