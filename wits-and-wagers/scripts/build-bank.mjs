// Builds data/questions.json from the hand-written question files in data/bank/*.tsv.
//
//   node scripts/build-bank.mjs            rebuild the deck
//   node scripts/build-bank.mjs --retire   first move every current card into questions-retired.json
//                                           (so rooms already in progress can still resolve their cards)
//
// Each line: category|difficulty|subject|answer|unit|prompt|source
// "source" is a Wikipedia article name or any full https URL (fan wikis, official sites…).
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const root = new URL('../data/', import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, root), 'utf8'));
const write = (name, value) => writeFileSync(new URL(name, root), JSON.stringify(value, null, 0) + '\n');

const PUBLISHERS = {
  'en.wikipedia.org': 'Wikipedia', 'minecraft.wiki': 'Minecraft Wiki', 'www.mariowiki.com': 'Super Mario Wiki',
  'bulbapedia.bulbagarden.net': 'Bulbapedia', 'stardewvalleywiki.com': 'Stardew Valley Wiki', 'www.starbucks.com': 'Starbucks',
  'www.redbull.com': 'Red Bull', 'www.jellybelly.com': 'Jelly Belly',
};
function publisher(url) {
  const host = new URL(url).hostname;
  if (PUBLISHERS[host]) return PUBLISHERS[host];
  const fandom = /^([a-z0-9-]+)\.fandom\.com$/.exec(host);
  if (fandom) return fandom[1].replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) + ' Wiki (Fandom)';
  return host.replace(/^www\./, '');
}

if (process.argv.includes('--retire')) {
  const current = read('questions.json'), retired = read('questions-retired.json');
  const ids = new Set(retired.map((q) => q.id));
  for (const q of current) if (!ids.has(q.id)) retired.push(q);
  write('questions-retired.json', retired);
  console.log(`Retired ${current.length} cards (${retired.length} retired in total).`);
}

const cards = [], seenPrompt = new Set(), seenFact = new Set(), dropped = [];
const dir = new URL('bank/', root);
for (const file of readdirSync(dir).filter((f) => f.endsWith('.tsv')).sort()) {
  readFileSync(new URL(file, dir), 'utf8').split(/\r?\n/).forEach((line, n) => {
    if (!line.trim() || line.startsWith('#')) return;
    const parts = line.split('|');
    if (parts.length !== 7) throw new Error(`${file}:${n + 1}: expected 7 fields, got ${parts.length}`);
    const [category, difficulty, subject, answerText, unit, prompt, src] = parts.map((s) => s.trim());
    const answer = Number(answerText);
    if (!Number.isFinite(answer) || answer < 0) throw new Error(`${file}:${n + 1}: bad answer ${answerText}`);
    if (!/^(easy|medium|hard)$/.test(difficulty)) throw new Error(`${file}:${n + 1}: bad difficulty ${difficulty}`);
    if (!prompt.includes('?')) throw new Error(`${file}:${n + 1}: prompt must be a question`);
    if (/(^|[^"])\.\.\.|\bEnter (how|the|about|roughly)\b/.test(prompt)) throw new Error(`${file}:${n + 1}: unfinished prompt`);
    // The prompt must not give the answer away: no answer value, no run time in brackets.
    const nums = (prompt.match(/\d[\d,.]*/g) ?? []).map((x) => Number(x.replace(/,/g, '').replace(/\.$/, '')));
    if (nums.includes(answer)) throw new Error(`${file}:${n + 1}: the prompt contains the answer (${answer})`);
    if (/\(\d+:\d\d|\d+ min \d+ s|\bminute version\b/i.test(prompt)) throw new Error(`${file}:${n + 1}: the prompt gives a duration away`);
    const key = prompt.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
    const fact = `${subject}|${answer}|${unit}`;
    if (seenPrompt.has(key) || seenFact.has(fact)) { dropped.push(`${file}:${n + 1} ${prompt}`); return; }
    seenPrompt.add(key); seenFact.add(fact);
    const url = src.startsWith('https://') ? src : `https://en.wikipedia.org/wiki/${encodeURI(src)}`;
    cards.push({
      id: createHash('sha256').update(prompt).digest('hex').slice(0, 16),
      category, family: category + (unit === 'year' ? ' · dates' : ' · numbers'), subject, prompt, answer, unit,
      source: { publisher: publisher(url), url, evidence: url },
      difficulty, casual: difficulty !== 'hard',
    });
  });
}
write('questions.json', cards);
const years = cards.filter((c) => c.unit === 'year').length;
const recent = cards.filter((c) => /20(1[6-9]|2\d)/.test(c.prompt) || (c.unit === 'year' && c.answer >= 2016)).length;
const by = (k) => Object.entries(cards.reduce((m, c) => ((m[c[k]] = (m[c[k]] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]).map(([a, b]) => `${a} ${b}`).join(', ');
console.log(`${cards.length} cards · ${years} "what year" (${Math.round(100 * years / cards.length)}%) · ${recent} about 2016 or later (${Math.round(100 * recent / cards.length)}%)`);
console.log('categories:', by('category'));
console.log('difficulty:', by('difficulty'));
console.log('publishers:', new Set(cards.map((c) => c.source.publisher)).size);
if (dropped.length) console.log(`Dropped ${dropped.length} duplicates:\n  ` + dropped.join('\n  '));
