import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { FONT_DISPLAY, FONT_TEXT } from '../../src/client/fonts.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const ALLOWED = new Set(['oswald', 'inter', 'sans-serif', 'inherit', 'initial', 'unset']);
const SAFE_REFS = new Set(['${FONT_DISPLAY}', '${FONT_TEXT}', 'var(--font-display)', 'var(--font-text)']);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const rel = (p: string): string => relative(ROOT, p).replaceAll('\\', '/');
const clientFiles = walk(join(ROOT, 'src/client')).filter((p) => /\.(ts|css|html)$/.test(p));
const publicFiles = readdirSync(join(ROOT, 'public')).filter((n) => /\.(css|html)$/.test(n)).map((n) => join(ROOT, 'public', n));

/** the font-family list of every declaration in `text`, with where it was found */
function familyLists(source: string): string[] {
  const text = source.replaceAll('${FONT_DISPLAY}', 'var(--font-display)').replaceAll('${FONT_TEXT}', 'var(--font-text)');
  const out: string[] = [];
  for (const m of text.matchAll(/font-family\s*:\s*([^;}`\n]*)/g)) out.push(m[1] ?? '');
  for (const m of text.matchAll(/font-family\s*=\s*"([^"]*)"/g)) out.push(m[1] ?? '');
  for (const m of text.matchAll(/px\s+((?:'[^']*'|[\w-]+)(?:\s*,\s*(?:'[^']*'|[\w-]+))*)\s*`/g)) out.push(m[1] ?? '');
  for (const m of text.matchAll(/(?<![-\w])font\s*(?::|=\s*[`'"])\s*([^;}`\n"]*)/g)) {
    const tokens = (m[1] ?? '')
      .replace(/(clamp|calc|min|max)\([^)]*\)/g, '0')
      .replace(/var\(--font-[a-z]+\)/g, (v) => ` ${v}`)
      .trim()
      .split(/\s+/);
    const isPrefix = (t: string) => /^(normal|italic|oblique|bold|bolder|lighter|small-caps)$/.test(t) || /^[\d.]+(px|em|rem|%|vw|vh|pt)?(\/[\d.]+(px|em|rem|%)?)?$/.test(t);
    let i = 0;
    while (i < tokens.length - 1 && isPrefix(tokens[i]!)) i++;
    out.push(tokens.slice(i).join(' '));
  }
  return out;
}

function offenders(files: string[]): string[] {
  const bad: string[] = [];
  for (const file of files) {
    for (const list of familyLists(readFileSync(file, 'utf8'))) {
      if (SAFE_REFS.has(list.trim())) continue;
      for (const raw of list.split(',')) {
        const name = raw.trim().replace(/^['"]|['"]$/g, '').toLowerCase();
        if (name && !ALLOWED.has(name) && !SAFE_REFS.has(raw.trim())) bad.push(`${rel(file)}: ${raw.trim()}`);
      }
    }
    if (/monospace/i.test(readFileSync(file, 'utf8'))) bad.push(`${rel(file)}: monospace`);
  }
  return bad;
}

const notGlobe = (p: string): boolean => !rel(p).startsWith('src/client/globe/');

test('exports exactly Oswald and Inter, each with a sans-serif fallback', () => {
  assert.match(FONT_DISPLAY, /^Oswald, sans-serif$/);
  assert.match(FONT_TEXT, /^Inter, sans-serif$/);
});

test('src/client (outside globe), public css and html name only Oswald and Inter', () => {
  const bad = offenders([...clientFiles.filter(notGlobe), ...publicFiles]);
  assert.deepEqual(bad, []);
});

test('public/index.html loads both families once and style.css defines the variables once', () => {
  const html = readFileSync(join(ROOT, 'public/index.html'), 'utf8');
  assert.equal([...html.matchAll(/fonts\.googleapis\.com\/css2/g)].length, 1);
  assert.match(html, /family=Oswald/);
  assert.match(html, /family=Inter/);
  const css = readFileSync(join(ROOT, 'public/style.css'), 'utf8');
  assert.equal([...css.matchAll(/--font-display\s*:/g)].length, 1);
  assert.equal([...css.matchAll(/--font-text\s*:/g)].length, 1);
});

test('globe fonts are reported, not enforced', (t) => {
  const globe = clientFiles.filter((p) => !notGlobe(p));
  const bad = offenders(globe);
  if (bad.length) t.diagnostic(`globe still names other fonts (owned by the globe worker):\n  ${bad.join('\n  ')}`);
});

test('the scanner catches foreign families', () => {
  assert.deepEqual(familyLists(`.a{font-family:'Segoe UI',sans-serif}`), [`'Segoe UI',sans-serif`]);
  assert.deepEqual([...new Set(familyLists(`g.font = \`700 12px Arial, sans-serif\``).map((s) => s.trim()))], ['Arial, sans-serif']);
  assert.deepEqual(familyLists(`.a{font:700 clamp(1px,2vw,3px)/1 var(--font-display);}`), ['var(--font-display)']);
});
