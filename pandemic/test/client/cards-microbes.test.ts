import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DISEASES } from '../../src/data/map.ts';
import { diseaseGlyph } from '../../src/client/cards/glyphs.ts';
import { cureMarkerMarkup, diseaseIcon, microbeIcon } from '../../src/client/cards/icons.ts';
import { CURE_STATUSES, DISC_FILL, MICROBE_TONE, cureMarkerInner, microbeMarkup } from '../../src/client/cards/microbes.ts';
import { contrast } from '../../src/client/cards/palette.ts';

const DARK_BANNER = '#0d141d';
const LIGHT_SURFACES = ['#ffffff', '#f4eedb'];

const elements = (markup: string): string => (markup.match(/<(path|circle|rect|line)\b/g) ?? []).join(',');
const silhouetteSig = (markup: string): string => {
  const rim = markup.slice(markup.indexOf('stroke="'));
  return `${(markup.match(/<circle/g) ?? []).length}c/${(markup.match(/<line/g) ?? []).length}l/${(markup.match(/<rect/g) ?? []).length}r/${(markup.match(/<path/g) ?? []).length}p/${rim.length > 0}`;
};

test('the four microbes are structurally distinct and carry their disease colour', () => {
  const marks = DISEASES.map((d) => microbeMarkup(d));
  assert.equal(new Set(marks).size, 4);
  assert.equal(new Set(DISEASES.map((d) => silhouetteSig(microbeMarkup(d)))).size, 4);
  assert.equal(new Set(DISEASES.map((d) => elements(microbeMarkup(d)))).size, 4);
  for (const d of DISEASES) assert.ok(microbeMarkup(d).includes(MICROBE_TONE[d].base), `${d} carries its colour`);
});

test('each microbe has its signature feature', () => {
  assert.equal((microbeMarkup('blue').match(/<line/g) ?? []).length, 12 * 3, 'blue: 12 spike stalks in 3 layers');
  assert.match(microbeMarkup('yellow'), /<rect[^>]*rx="15"/, 'yellow: capsule rod');
  assert.match(microbeMarkup('black'), /Q18 22 24 52T36 52/, 'black: corkscrew path');
  assert.doesNotMatch(microbeMarkup('black'), /<line/);
  assert.match(microbeMarkup('red'), /<path d="M[\d. ]+C/, 'red: bezier amoeba body');
  assert.doesNotMatch(microbeMarkup('red'), /<rect/);
});

test('rim reads on light surfaces and halo reads on the dark banner', () => {
  for (const d of DISEASES) {
    const t = MICROBE_TONE[d];
    for (const bg of LIGHT_SURFACES) assert.ok(contrast(t.rim, bg) >= 4.5, `${d} rim on ${bg}`);
    assert.ok(contrast(t.halo, DARK_BANNER) >= 4.5, `${d} halo on dark banner`);
    assert.ok(contrast(t.halo, DISC_FILL) >= 4.5, `${d} halo on disc`);
    assert.ok(contrast(t.base, t.rim) >= 1.2 || contrast(t.base, t.halo) >= 1.5, `${d} fill separates from its outlines`);
  }
});

test('diseaseIcon is microbeIcon and card faces use the microbe glyph', () => {
  assert.equal(diseaseIcon, microbeIcon);
  for (const d of DISEASES) assert.equal(diseaseGlyph(d), microbeMarkup(d));
});

test('cureMarker structure per status', () => {
  for (const d of DISEASES) {
    const uncured = cureMarkerInner(d, 'uncured');
    const cured = cureMarkerInner(d, 'cured');
    const eradicated = cureMarkerInner(d, 'eradicated');
    assert.ok(uncured.includes('data-part="microbe"') && uncured.includes(`data-microbe="${d}"`));
    for (const flat of [cured, eradicated]) {
      assert.ok(!flat.includes('data-microbe') && !flat.includes('data-part="microbe"'), `${d} flat circle has no microbe`);
      assert.ok(flat.includes(MICROBE_TONE[d].base));
    }
    assert.ok(!uncured.includes('data-part="prohibition"') && !cured.includes('data-part="prohibition"'));
    assert.equal((eradicated.match(/data-part="prohibition"/g) ?? []).length, 1);
    assert.ok(eradicated.startsWith(cured), 'eradicated is the cured circle plus the sign');
    const sign = eradicated.slice(cured.length);
    assert.equal((sign.match(/stroke="#ffffff"/g) ?? []).length, 2, 'white ring and slash');
    assert.match(sign, /stroke="#0d0d12"/, 'thin dark outline');
  }
  assert.ok(contrast(MICROBE_TONE.black.halo, DARK_BANNER) >= 4.5, 'black circle has a light rim on the dark banner');
});

test('cureMarker svg root carries status and scales with a fixed viewBox', () => {
  for (const status of CURE_STATUSES) {
    for (const size of [28, 40, 120]) {
      const svg = cureMarkerMarkup('red', status, size);
      assert.match(svg, new RegExp(`^<svg [^>]*viewBox="0 0 100 100" width="${size}" height="${size}"`));
      assert.match(svg, new RegExp(`data-status="${status}"`));
      assert.match(svg, /data-disease="red"/);
    }
  }
  assert.match(cureMarkerMarkup('blue', 'cured'), /width="40"/);
  assert.equal(new Set(CURE_STATUSES.map((s) => cureMarkerMarkup('blue', s))).size, 3);
});
