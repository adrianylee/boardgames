// Generates art/*.svg, cards.theme.json and theme.json. Run: node build-art.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DRINKS } from './drinks.src.mjs';
import { SPIRITS, PATRONS, LETTER_TO_COLOR } from './theme.src.mjs';
import { drinkSvg, spiritSvg, portraitSvg } from './art-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)).replace(/^\\\\/, '//');
const root = path.join(here, '..', '..');
const cards = JSON.parse(fs.readFileSync(root + '/data/cards.json', 'utf8'));
const out = (p, s) => { fs.mkdirSync(path.dirname(here + '/' + p), { recursive: true }); fs.writeFileSync(here + '/' + p, s); };
const round5 = v => (v < 10 ? Math.max(1, Math.round(v)) : Math.round(v / 5) * 5);
const problems = [];

function parse(line) {
  const [a, name, tags = ''] = line.split('~');
  const num = /^\d+(\.\d+)?$/.test(a);
  return { ml: num ? Number(a) : 0, text: num ? '' : a, name, tags: [...tags].map(t => LETTER_TO_COLOR[t]) };
}

function fit(drink, card) {
  const cost = card.cost, base = card.bonus;
  const ings = drink.ings.map(parse);
  const target = {};
  for (const c of Object.keys(cost)) if (cost[c] > 0) target[c] = cost[c];
  const sumCost = Object.values(target).reduce((a, b) => a + b, 0);
  if (!target[base]) target[base] = Math.max(1, Math.round(sumCost * 0.25));
  const allowed = new Set(Object.keys(target));
  for (const i of ings) i.fam = i.tags.find(t => allowed.has(t)) ?? null;
  const cur = {};
  for (const i of ings) if (i.fam && i.ml) cur[i.fam] = (cur[i.fam] ?? 0) + i.ml;
  for (const f of allowed) if (!cur[f]) problems.push(`${card.id} ${drink.name}: family ${f} has no measured ingredient`);
  const sumCur = Object.values(cur).reduce((a, b) => a + b, 0), sumT = [...allowed].reduce((a, f) => a + target[f], 0);
  const unit = sumCur / sumT;
  let maxChange = 0;
  for (const i of ings) {
    if (!i.fam || !i.ml || !cur[i.fam]) continue;
    const nv = round5(i.ml * (target[i.fam] * unit) / cur[i.fam]);
    maxChange = Math.max(maxChange, Math.abs(nv - i.ml) / i.ml);
    i.orig = i.ml; i.ml = nv;
  }
  const after = {};
  for (const i of ings) if (i.fam && i.ml) after[i.fam] = (after[i.fam] ?? 0) + i.ml;
  const sumA = Object.values(after).reduce((a, b) => a + b, 0);
  let err = 0;
  for (const f of allowed) err = Math.max(err, Math.abs((after[f] ?? 0) / sumA - target[f] / sumT));
  if (err > 0.13) problems.push(`${card.id} ${drink.name}: proportion error ${err.toFixed(2)}`);
  const shares = Object.fromEntries([...allowed].map(f => [f, Math.round(100 * (after[f] ?? 0) / sumA)]));
  return { ings, shares, adapted: maxChange > 0.25 };
}

const theme = {};
const seen = new Set(), names = new Set();
if (DRINKS.length !== 90) problems.push('drink count ' + DRINKS.length);
for (const d of DRINKS) {
  const card = cards.find(c => c.id === d.id);
  if (!card) { problems.push('unknown id ' + d.id); continue; }
  const { ings, shares, adapted } = fit(d, card);
  const svg = drinkSvg(d.id, d.spec);
  if (seen.has(svg)) problems.push('duplicate art ' + d.id);
  seen.add(svg);
  if (names.has(d.name)) problems.push('duplicate name ' + d.name);
  names.add(d.name);
  out(`art/cards/${d.id}.svg`, svg);
  const house = d.kind === 'house' || adapted;
  theme[d.id] = {
    name: d.name, kind: house ? 'house' : d.kind, basedOn: d.kind !== 'house' && adapted ? d.name : null,
    subject: `${d.name}, served in a ${d.glass.toLowerCase()}`, art: `art/cards/${d.id}.svg`, glass: d.glass, method: d.method, shares,
    ingredients: ings.map(i => ({ amount: i.ml ? `${i.ml} ml` : i.text, ml: i.ml, name: i.name, spirits: i.tags })),
  };
}
const missing = cards.filter(c => !theme[c.id]).map(c => c.id);
if (missing.length) problems.push('missing ' + missing.join(','));
out('cards.theme.json', JSON.stringify(theme, null, 1));

const spirits = {};
for (const [k, s] of Object.entries(SPIRITS)) { out(`art/spirits/${k}.svg`, spiritSvg(k)); spirits[k] = { ...s, icon: `art/spirits/${k}.svg` }; }
const patrons = {};
for (const [id, p] of Object.entries(PATRONS)) { out(`art/patrons/${id}.svg`, portraitSvg(p.p)); patrons[id] = { name: p.name, title: p.title, art: `art/patrons/${id}.svg` }; }
out('theme.json', JSON.stringify({ name: 'Gilded Bar', spirits, patrons }, null, 1));

const houses = Object.values(theme).filter(t => t.kind === 'house').length;
console.log(`built ${Object.keys(theme).length} drinks, ${houses} house variations, ${problems.length} problems`);
for (const p of problems) console.log(' - ' + p);
