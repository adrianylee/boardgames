import test from 'node:test';
import assert from 'node:assert/strict';
import { cardsToCure, handLimit, treatCount } from '../../src/engine/extensions.ts';
import type { LegacyOverlayExt } from '../../src/engine/legacy/index.ts';
import { act, calmLegacy, city, costOf, endTurn, hand, legacy, options, pl, refuse, resync, setPanicLevel } from './helpers.ts';

const diseases = (patch: Partial<LegacyOverlayExt['diseases']>): LegacyOverlayExt['diseases'] => ({
  blue: { mutations: [], coda: null }, yellow: { mutations: [], coda: null }, black: { mutations: [], coda: null }, red: { mutations: [], coda: null }, ...patch,
});

test('hand size: Insomniac -1, Archive Access +1, Hacker +1', () => {
  const g = calmLegacy([{ role: 'medic', scars: ['insomniac'] }, { role: 'scientist', upgrades: ['archiveAccess', 'hacker'] }]);
  assert.equal(handLimit(g, 'p1'), 6);
  assert.equal(handLimit(g, 'p2'), 9);
});

test('cure card counts: Overcautious +1, Easier Agents -1 for its disease, Scientist -1', () => {
  const g = calmLegacy([{ role: 'medic', scars: ['overcautious'] }, { role: 'scientist' }], { diseases: diseases({ red: { mutations: ['easierAgents'], coda: null } }) });
  assert.equal(cardsToCure(g, 'p1', 'blue'), 6);
  assert.equal(cardsToCure(g, 'p1', 'red'), 5);
  assert.equal(cardsToCure(g, 'p2', 'red'), 3);
});

test('Suppressed: Treat Disease removes all cubes of that disease', () => {
  const g = calmLegacy([{ role: 'scientist' }, { role: 'medic' }], { diseases: diseases({ blue: { mutations: ['suppressed'], coda: null } }) });
  assert.equal(treatCount(g, 'p1', 'atlanta', 'blue'), Infinity);
  assert.equal(treatCount(g, 'p1', 'atlanta', 'red'), 1);
});

test('COdA-403a: Treat costs 2 actions and the disease cannot be cured; 403b cannot be treated', () => {
  const g = calmLegacy([{ role: 'scientist' }, { role: 'medic' }], { diseases: diseases({ blue: { mutations: [], coda: 'coda403a' }, red: { mutations: [], coda: 'coda403b' } }) });
  g.cities.atlanta.cubes.blue = 2;
  g.cities.atlanta.cubes.red = 2;
  hand(g, 'p1', ['paris', 'london', 'madrid', 'essen']);
  resync(g);
  assert.equal(costOf(g, 'p1', (a) => a.t === 'treat' && a.disease === 'blue'), 2);
  const after = act(g, 'p1', { t: 'treat', disease: 'blue' });
  assert.equal(after.turn.actionsLeft, 2);
  refuse(g, 'p1', { t: 'treat', disease: 'red' }, 'cannot be treated');
  refuse(g, 'p1', { t: 'cure', disease: 'blue', cards: ['paris', 'london', 'madrid', 'essen'] }, 'cannot be cured');
});

test('Intimidated: Treat costs one more action in a rioting city', () => {
  const g = calmLegacy([{ role: 'scientist', scars: ['intimidated'] }, { role: 'medic' }]);
  g.cities.atlanta.cubes.blue = 2;
  assert.equal(costOf(g, 'p1', (a) => a.t === 'treat'), 1);
  setPanicLevel(g, 'atlanta', 2);
  assert.equal(costOf(g, 'p1', (a) => a.t === 'treat'), 2);
});

test('Terrified: Drive/Ferry to a city with Faded figures costs one more action', () => {
  const g = calmLegacy([{ role: 'scientist', scars: ['terrified'] }, { role: 'medic' }]);
  g.cities.chicago.legacy!.fadedFigures = 1;
  assert.equal(costOf(g, 'p1', (a) => a.t === 'drive' && a.to === 'chicago'), 2);
  assert.equal(costOf(g, 'p1', (a) => a.t === 'drive' && a.to === 'miami'), 1);
});

test('Paranoid: Share Knowledge only with someone you have a relationship with', () => {
  const g = calmLegacy([{ role: 'scientist', scars: ['paranoid'] }, { role: 'medic' }, { role: 'researcher', relationships: [] }]);
  hand(g, 'p1', ['atlanta']);
  resync(g);
  refuse(g, 'p1', { t: 'share', city: 'atlanta', direction: 'give', other: 'p2' }, 'Paranoid');
  pl(g, 'p1').relationships = [{ kind: 'friends', with: 'p2' }];
  act(g, 'p1', { t: 'share', city: 'atlanta', direction: 'give', other: 'p2' });
});

test('Family: start the turn in the same city as a family member to gain an action; Generalist +1', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'generalist', relationships: [{ kind: 'family', with: 'p1' }] }]);
  const after = endTurn(g, ['sydney', 'lima']);
  assert.equal(after.turn.player, 'p2');
  assert.equal(after.turn.actionsLeft, 6);
  pl(g, 'p1').city = 'chicago';
  resync(g);
  assert.equal(endTurn(g, ['sydney', 'lima']).turn.actionsLeft, 5);
});

test('scars that forbid rule actions: Indecisive, Fear of Needles, Pyrophobic, Monophobic; Feeble quarantines for 2', () => {
  const rules = ['panicLevels', 'scars', 'buildRoadblocks', 'vaccinate', 'sabotage', 'search', 'quarantine'] as const;
  const g = calmLegacy([{ role: 'medic', scars: ['indecisive', 'fearOfNeedles'] }, { role: 'scientist' }], { rules: [...rules] });
  refuse(g, 'p1', legacy('buildRoadblocks'), 'Indecisive');
  refuse(g, 'p1', legacy('vaccinate'), 'Fear of Needles');
  pl(g, 'p1').scars = ['pyrophobic', 'monophobic'];
  refuse(g, 'p1', legacy('sabotage'), 'Pyrophobic');
  pl(g, 'p2').city = 'chicago';
  refuse(g, 'p1', legacy('search'), 'Monophobic');
  pl(g, 'p2').city = 'atlanta';
  act(g, 'p1', legacy('search'));
  pl(g, 'p1').scars = ['feeble'];
  assert.equal(costOf(g, 'p1', (a) => a.t === 'legacy' && a.id === 'quarantine'), 2);
});

test('Exhausted: at most two Drive/Ferry actions per turn', () => {
  const g = calmLegacy([{ role: 'generalist', scars: ['exhausted'] }, { role: 'medic' }]);
  const a = act(g, 'p1', { t: 'drive', to: 'chicago' });
  const b = act(a, 'p1', { t: 'drive', to: 'montreal' });
  refuse(b, 'p1', { t: 'drive', to: 'newYork' }, 'Exhausted');
  assert.ok(!options(b, 'p1').some((o) => o.action.t === 'drive'));
});

test('Panicky never enters a collapsing or fallen city; Hobbled never a fallen one; Hopeless never a vaccine factory city', () => {
  const g = calmLegacy([{ role: 'medic', scars: ['panicky'] }, { role: 'scientist' }]);
  hand(g, 'p1', ['paris', 'london']);
  setPanicLevel(g, 'chicago', 4);
  resync(g);
  refuse(g, 'p1', { t: 'drive', to: 'chicago' }, 'Panicky');
  pl(g, 'p1').scars = ['hobbled'];
  act(g, 'p1', { t: 'drive', to: 'chicago' });
  setPanicLevel(g, 'chicago', 5);
  refuse(g, 'p1', { t: 'drive', to: 'chicago' }, 'Hobbled');
  pl(g, 'p1').scars = ['hopeless'];
  g.cities.miami.structures.vaccineFactory.present = true;
  refuse(g, 'p1', { t: 'drive', to: 'miami' }, 'Hopeless');
});

test('an Airlift checks the moved pawn\'s own entry scars', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist', scars: ['hobbled'] }], { fundedEvents: ['airlift'] });
  pl(g, 'p1').hand = [{ kind: 'event', event: 'airlift' }];
  setPanicLevel(g, 'lima', 5);
  resync(g);
  refuse(g, 'p1', { t: 'playEvent', event: 'airlift', owner: 'p1', args: { pawn: 'p2', to: 'lima' } }, 'Hobbled');
  act(g, 'p1', { t: 'playEvent', event: 'airlift', owner: 'p1', args: { pawn: 'p1', to: 'lima' } });
});

test('Fear of Small Planes: a Shuttle Flight costs a card, and needs one', () => {
  const g = calmLegacy([{ role: 'medic', scars: ['fearOfSmallPlanes'] }, { role: 'scientist' }]);
  g.cities.lima.structures.researchStation.present = true;
  refuse(g, 'p1', { t: 'shuttleFlight', to: 'lima' }, 'card');
  hand(g, 'p1', ['tokyo']);
  resync(g);
  const after = act(g, 'p1', { t: 'shuttleFlight', to: 'lima' });
  assert.deepEqual(pl(after, 'p1').hand, []);
});

test('Germaphobic pays a card to enter a station city if one is held; Regretful when leaving three same-coloured cubes', () => {
  const g = calmLegacy([{ role: 'medic', scars: ['germaphobic', 'regretful'] }, { role: 'scientist' }]);
  g.cities.chicago.cubes.blue = 3;
  pl(g, 'p1').city = 'chicago';
  resync(g);
  const empty = act(g, 'p1', { t: 'drive', to: 'atlanta' });
  assert.equal(pl(empty, 'p1').city, 'atlanta', 'no card, no cost, still allowed');
  hand(g, 'p1', ['tokyo', 'lima']);
  resync(g);
  const after = act(g, 'p1', { t: 'drive', to: 'atlanta' });
  assert.equal(after.pending?.t, 'chooseCard');
  const one = act(after, 'p1', { t: 'legacy', id: 'choose', args: { card: city('lima') } });
  assert.deepEqual(pl(one, 'p1').hand, [], 'the second payment had only one card left');
});

test('a roadblock costs a card to cross by Drive/Ferry; Chopper Pilot crosses free', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }], { permanentRoadblocks: [['atlanta', 'chicago']] });
  refuse(g, 'p1', { t: 'drive', to: 'chicago' }, 'card');
  hand(g, 'p1', ['tokyo']);
  resync(g);
  assert.deepEqual(pl(act(g, 'p1', { t: 'drive', to: 'chicago' }), 'p1').hand, []);
  pl(g, 'p1').upgrades = ['chopperPilot'];
  pl(g, 'p1').hand = [];
  resync(g);
  assert.equal(pl(act(g, 'p1', { t: 'drive', to: 'chicago' }), 'p1').city, 'chicago');
});

test('Pilot keeps the Direct Flight card; Paramilitary Escort removes a Faded figure when leaving', () => {
  const g = calmLegacy([{ role: 'medic', upgrades: ['pilot', 'paramilitaryEscort'] }, { role: 'scientist' }]);
  g.cities.atlanta.legacy!.fadedFigures = 2;
  hand(g, 'p1', ['tokyo']);
  resync(g);
  const after = act(g, 'p1', { t: 'directFlight', to: 'tokyo' });
  assert.equal(pl(after, 'p1').city, 'tokyo');
  assert.deepEqual(pl(after, 'p1').hand, [city('tokyo')]);
  assert.equal(after.cities.atlanta.legacy!.fadedFigures, 1);
});
