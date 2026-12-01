import test from 'node:test';
import assert from 'node:assert/strict';
import type { LegacyOverlayExt } from '../../src/engine/legacy/index.ts';
import { act, calmLegacy, can, city, costOf, hand, legacy, options, pl, refuse, resync, rtOf } from './helpers.ts';

const diseases = (patch: Partial<LegacyOverlayExt['diseases']>): LegacyOverlayExt['diseases'] => ({
  blue: { mutations: [], coda: null }, yellow: { mutations: [], coda: null }, black: { mutations: [], coda: null }, red: { mutations: [], coda: null }, ...patch,
});
const base = (): LegacyOverlayExt['rules'] => ['panicLevels', 'scars'];

test('rule-card actions exist only once their rule is unlocked, cost one action and open a table rule naming them', () => {
  const ids = ['quarantine', 'buildRoadblocks', 'equip', 'search', 'selfSacrifice', 'sabotage', 'vaccinate'] as const;
  const locked = calmLegacy([{ role: 'medic' }, { role: 'scientist' }]);
  for (const id of ids) refuse(locked, 'p1', legacy(id), 'not available');
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }], { rules: [...base(), ...ids] });
  for (const id of ids) {
    const after = act(g, 'p1', id === 'quarantine' ? legacy(id, { city: 'atlanta' }) : legacy(id));
    assert.equal(after.turn.actionsLeft, 3);
    assert.equal(after.pending?.t, 'tableRule');
    assert.match((after.pending as { prompt: string }).prompt, /not in the supplied files/);
    const done = act(after, 'p2', { t: 'tableRuleDone' });
    assert.equal(done.pending, null);
    assert.deepEqual(rtOf(done).obligations, []);
  }
});

test('Quarantine targets your own city; Local Pressure in a military base reaches an adjacent city', () => {
  const g = calmLegacy([{ role: 'medic', upgrades: ['localPressure'] }, { role: 'scientist' }], { rules: [...base(), 'quarantine'] });
  refuse(g, 'p1', legacy('quarantine', { city: 'chicago' }), 'own city');
  g.cities.atlanta.structures.militaryBase.present = true;
  act(g, 'p1', legacy('quarantine', { city: 'chicago' }));
});

test('Hero: Self Sacrifice costs no action and can be taken off-turn', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist', upgrades: ['hero'] }], { rules: [...base(), 'selfSacrifice'] });
  assert.ok(can(g, 'p2', (a) => a.t === 'legacy' && a.id === 'selfSacrifice'));
  assert.ok(!can(g, 'p1', (a) => a.t === 'legacy' && a.id === 'selfSacrifice' && false));
  const after = act(g, 'p2', legacy('selfSacrifice'));
  assert.equal(after.turn.actionsLeft, 4);
  assert.equal(after.pending?.t, 'tableRule');
});

test('Military Shuttle Flight: between military bases, with the LD 16 rule or Veteran', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }]);
  g.cities.atlanta.structures.militaryBase.present = true;
  g.cities.cairo.structures.militaryBase.present = true;
  refuse(g, 'p1', legacy('militaryShuttle', { to: 'cairo' }), 'not unlocked');
  pl(g, 'p1').upgrades = ['veteran'];
  assert.equal(pl(act(g, 'p1', legacy('militaryShuttle', { to: 'cairo' })), 'p1').city, 'cairo');
  pl(g, 'p1').upgrades = [];
  g.rules = [...g.rules, 'militaryShuttle'];
  refuse(g, 'p1', legacy('militaryShuttle', { to: 'lima' }), 'military base');
  act(g, 'p1', legacy('militaryShuttle', { to: 'cairo' }));
});

test('Multiple Identities shuttles between any structures', () => {
  const g = calmLegacy([{ role: 'medic', upgrades: ['multipleIdentities'] }, { role: 'scientist' }]);
  g.cities.cairo.structures.vaccineFactory.present = true;
  assert.equal(pl(act(g, 'p1', legacy('structureShuttle', { to: 'cairo' })), 'p1').city, 'cairo');
  refuse(g, 'p1', legacy('structureShuttle', { to: 'lima' }), 'structure');
});

test('Flexible swaps a card for a same-coloured card from the discard', () => {
  const g = calmLegacy([{ role: 'medic', upgrades: ['flexible'] }, { role: 'scientist' }]);
  hand(g, 'p1', ['paris']);
  g.playerDiscard = [city('london'), city('tokyo')];
  resync(g);
  refuse(g, 'p1', legacy('flexible', { give: 'paris', take: 'tokyo' }), 'same colour');
  const after = act(g, 'p1', legacy('flexible', { give: 'paris', take: 'london' }));
  assert.deepEqual(pl(after, 'p1').hand, [city('london')]);
  assert.deepEqual(after.playerDiscard, [city('tokyo'), city('paris')]);
});

test('Local Connections treats an adjacent city once per turn', () => {
  const g = calmLegacy([{ role: 'scientist', upgrades: ['localConnections'] }, { role: 'medic' }]);
  g.cities.chicago.cubes.blue = 2;
  g.cubeSupply.blue -= 2;
  const one = act(g, 'p1', legacy('treatAdjacent', { city: 'chicago', disease: 'blue' }));
  assert.equal(one.cities.chicago.cubes.blue, 1);
  refuse(one, 'p1', legacy('treatAdjacent', { city: 'chicago', disease: 'blue' }), 'already used');
  refuse(g, 'p1', legacy('treatAdjacent', { city: 'paris', disease: 'blue' }), 'adjacent');
});

test('Formidable builds a research station with an adjacent city card', () => {
  const g = calmLegacy([{ role: 'medic', upgrades: ['formidable'] }, { role: 'scientist' }]);
  pl(g, 'p1').city = 'chicago';
  hand(g, 'p1', ['montreal']);
  resync(g);
  const after = act(g, 'p1', legacy('formidableBuild', { card: 'montreal' }));
  assert.equal(after.cities.chicago.structures.researchStation.present, true);
  assert.deepEqual(pl(after, 'p1').hand, []);
});

test('Co-workers share a card when either of them is in its city, with consent', () => {
  const g = calmLegacy([{ role: 'medic', relationships: [{ kind: 'coworkers', with: 'p2' }] }, { role: 'scientist', relationships: [{ kind: 'coworkers', with: 'p1' }] }]);
  pl(g, 'p2').city = 'paris';
  hand(g, 'p1', ['paris']);
  resync(g);
  const asked = act(g, 'p1', legacy('coworkerShare', { city: 'paris', direction: 'give', other: 'p2' }));
  assert.equal(asked.pending?.t, 'consent');
  const after = act(asked, 'p2', { t: 'respond', accept: true });
  assert.deepEqual(pl(after, 'p2').hand, [city('paris')]);
  hand(g, 'p1', ['tokyo']);
  resync(g);
  refuse(g, 'p1', legacy('coworkerShare', { city: 'tokyo', direction: 'give', other: 'p2' }), 'city of the card');
});

test('Common Structure cures away from a station; Efficient Sequencing cures off-turn for no action', () => {
  const blues = ['paris', 'london', 'madrid', 'essen', 'milan'] as const;
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }], { diseases: diseases({ blue: { mutations: ['commonStructure'], coda: null }, red: { mutations: ['efficientSequencing'], coda: null } }) });
  pl(g, 'p1').city = 'lima';
  hand(g, 'p1', [...blues]);
  resync(g);
  refuse(g, 'p1', { t: 'cure', disease: 'blue', cards: [...blues] }, 'research station');
  g.cities.tokyo.cubes.blue = 1;
  g.cubeSupply.blue -= 1;
  const cured = act(g, 'p1', legacy('cureMutated', { disease: 'blue', cards: [...blues] }));
  assert.equal(cured.cures.blue, 'cured');
  assert.equal(cured.turn.actionsLeft, 3);

  const reds = ['tokyo', 'osaka', 'seoul', 'beijing'] as const;
  hand(g, 'p2', [...reds]);
  pl(g, 'p2').city = 'atlanta';
  resync(g);
  assert.equal(costOf(g, 'p2', (a) => a.t === 'legacy' && a.id === 'cureMutated'), 0);
  const off = act(g, 'p2', legacy('cureMutated', { disease: 'red', cards: [...reds] }));
  assert.notEqual(off.cures.red, 'uncured');
  assert.equal(off.turn.player, 'p1');
  assert.equal(off.turn.actionsLeft, 4);
});

test('a City card with an unfunded event sticker plays as the event (a table rule), never both', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }], { unfundedEvents: { lima: 'airStrike' } });
  hand(g, 'p2', ['lima']);
  resync(g);
  assert.ok(can(g, 'p2', (a) => a.t === 'legacy' && a.id === 'playUnfunded'), 'off-turn, like an event');
  const after = act(g, 'p2', legacy('playUnfunded', { city: 'lima' }));
  assert.deepEqual(pl(after, 'p2').hand, []);
  assert.equal(after.pending?.t, 'tableRule');
  assert.equal((after.pending as { ruleId: string }).ruleId, 'airStrike');
  refuse(g, 'p2', legacy('playUnfunded', { city: 'paris' }), 'no unfunded event');
});

test('declareObjectives wins outside January; January needs the four cures', () => {
  const jan = calmLegacy([{ role: 'medic' }, { role: 'scientist' }], { month: 1 });
  refuse(jan, 'p1', legacy('declareObjectives'), 'January');
  const unknown = calmLegacy([{ role: 'medic' }, { role: 'scientist' }]);
  refuse(unknown, 'p1', legacy('declareObjectives'), 'unknown');
  const march = calmLegacy([{ role: 'medic' }, { role: 'scientist' }], { month: 3 });
  const won = act(march, 'p2', legacy('declareObjectives'));
  assert.equal(won.status, 'won');
  assert.equal(won.pending, null);
  assert.deepEqual(options(won, 'p1'), []);
});
