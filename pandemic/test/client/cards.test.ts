import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CITIES, DISEASES } from '../../src/data/map.ts';
import { BASE_ROLES } from '../../src/engine/types.ts';
import { biohazardGlyph, diseaseGlyph, eventGlyph, roleGlyph, skullGlyph } from '../../src/client/cards/glyphs.ts';
import { fitSize } from '../../src/client/cards/faces.ts';
import { EVENT_INFO, ROLE_INFO } from '../../src/client/cards/info.ts';
import { DISEASE_STYLE, ROLE_COLOUR, contrast, inkOn } from '../../src/client/cards/palette.ts';
import { LAND_PATH, MAP_H, MAP_W, project } from '../../src/client/cards/project.ts';

test('every disease band keeps its ink readable', () => {
  for (const d of DISEASES) assert.ok(contrast(DISEASE_STYLE[d].base, DISEASE_STYLE[d].ink) >= 4.5, d);
});

test('ROLE_INFO covers all 7 base roles with unique colours and content', () => {
  const colours = new Set<string>();
  for (const r of BASE_ROLES) {
    const info = ROLE_INFO[r];
    assert.ok(info, r);
    assert.ok(info.name.length > 2 && info.summary.length > 5 && info.abilities.length >= 1, r);
    assert.equal(info.colour, ROLE_COLOUR[r]);
    colours.add(info.colour);
  }
  assert.equal(colours.size, BASE_ROLES.length);
  assert.deepEqual(BASE_ROLES.map((r) => ROLE_INFO[r].name), ['Contingency Planner', 'Dispatcher', 'Medic', 'Operations Expert', 'Quarantine Specialist', 'Researcher', 'Scientist']);
});

test('ROLE_INFO keeps the rulebook numbers and rules', () => {
  assert.match(ROLE_INFO.scientist.abilities.join(' '), /only 4 \(not 5\)/);
  assert.match(ROLE_INFO.medic.abilities.join(' '), /all cubes of one colour/);
  assert.match(ROLE_INFO.quarantineSpecialist.abilities.join(' '), /does not affect cubes placed during setup/);
  assert.match(ROLE_INFO.operationsExpert.abilities.join(' '), /Once per turn/);
  assert.match(ROLE_INFO.dispatcher.abilities.join(' '), /Charter Flight must match/);
  assert.match(ROLE_INFO.researcher.abilities.join(' '), /Researcher \(only\)/);
  assert.match(ROLE_INFO.contingencyPlanner.abilities.join(' '), /removed? it from the game|remove it from the game/);
});

test('every role glyph is distinct and role ink is readable on its colour', () => {
  const marks = BASE_ROLES.map((r) => roleGlyph(r));
  assert.equal(new Set(marks).size, 7);
  for (const r of BASE_ROLES) assert.ok(contrast(ROLE_COLOUR[r], inkOn(ROLE_COLOUR[r])) >= 4.5, r);
});

test('EVENT_INFO has the five base events as printed', () => {
  assert.deepEqual(Object.keys(EVENT_INFO).sort(), ['airlift', 'forecast', 'governmentGrant', 'oneQuietNight', 'resilientPopulation']);
  assert.equal(EVENT_INFO.governmentGrant?.text, 'Add 1 research station to any city (no City card needed).');
  assert.equal(EVENT_INFO.oneQuietNight?.text, 'Skip the next Infect Cities step.');
  assert.match(EVENT_INFO.forecast?.text ?? '', /top 6 cards of the Infection Deck/);
  assert.match(EVENT_INFO.airlift?.text ?? '', /Get permission before moving another player/);
  assert.match(EVENT_INFO.resilientPopulation?.text ?? '', /between the Infect and Intensify steps of an epidemic/);
  for (const e of Object.keys(EVENT_INFO) as Array<keyof typeof EVENT_INFO>) assert.ok(eventGlyph(e).length > 50);
});

test('mini map projection is equirectangular and stays on the map for all 48 cities', () => {
  assert.equal(CITIES.length, 48);
  assert.deepEqual(project(-180, 84), { x: 0, y: 0 });
  assert.deepEqual(project(180, -56), { x: MAP_W, y: MAP_H });
  assert.equal(project(0, 0).x, MAP_W / 2);
  for (const c of CITIES) {
    const { x, y } = project(c.lon, c.lat);
    assert.ok(x > 4 && x < MAP_W - 4 && y > 4 && y < MAP_H - 4, c.id);
  }
  assert.ok(project(-74, 40.7).x < project(2.4, 48.9).x, 'New York sits west of Paris');
  assert.ok(project(0, 50).y < project(0, -30).y, 'north is up');
});

test('land path has one closed ring per continent', () => {
  assert.ok((LAND_PATH.match(/M/g) ?? []).length >= 15);
  assert.equal((LAND_PATH.match(/Z/g) ?? []).length, (LAND_PATH.match(/M/g) ?? []).length);
});

test('skull and biohazard glyphs render markup', () => {
  assert.match(skullGlyph(), /fill-rule="evenodd"/);
  assert.match(biohazardGlyph('#0f0', '#000'), /stroke="#0f0"/);
});

test('name fitting shrinks long city names', () => {
  assert.equal(fitSize('SYDNEY', 214, 38), 38);
  assert.ok(fitSize('HO CHI MINH CITY', 214, 38) < 26);
  assert.ok(fitSize('ST. PETERSBURG', 214, 38) * 14 * 0.56 <= 214);
});
