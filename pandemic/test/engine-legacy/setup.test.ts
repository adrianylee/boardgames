import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../../src/engine/api.ts';
import { ALL, act, choose, legacyGame, pl, rtOf } from './helpers.ts';
import type { Seat } from './helpers.ts';

const seats = (n: number): Seat[] => (['generalist', 'medic', 'scientist', 'researcher'] as const).slice(0, n).map((role) => ({ role }));
const permanentStation = { present: true, permanent: true, destroyedSticker: false };
const none = { present: false, permanent: false, destroyedSticker: false };

test('starting hands are 4/3/2 and the deck holds the funded events plus 5 epidemics', () => {
  for (const n of [2, 3, 4]) {
    const g = legacyGame(seats(n), { fundedEvents: ['airlift', 'remoteTreatment', 'forecast'] });
    for (const p of g.players) assert.equal(p.hand.length, { 2: 4, 3: 3, 4: 2 }[n]);
    const all = [...g.playerDeck, ...g.players.flatMap((p) => p.hand)];
    assert.equal(all.filter((c) => c.kind === 'event').length, 3);
    assert.equal(all.filter((c) => c.kind === 'epidemic').length, 5);
    assert.equal(all.filter((c) => c.kind === 'city').length, 48);
  }
});

test('the Generalist has 5 actions; other characters 4', () => {
  const g = legacyGame([{ role: 'generalist' }, { role: 'medic' }]);
  assert.equal(g.turn.actionsLeft, 5);
  const h = legacyGame([{ role: 'medic' }, { role: 'generalist' }]);
  assert.equal(h.turn.actionsLeft, 4);
});

test('characters start in Atlanta in game 1; with several stations the group picks one; with none, the ruins of Atlanta', () => {
  const first = legacyGame(seats(2));
  assert.equal(first.pending, null);
  assert.ok(first.players.every((p) => p.city === 'atlanta'));

  const many = legacyGame(seats(3), { cities: { atlanta: { structures: { researchStation: permanentStation, militaryBase: none, vaccineFactory: none } }, paris: { structures: { researchStation: permanentStation, militaryBase: none, vaccineFactory: none } } } });
  assert.equal(many.pending?.t, 'chooseCard');
  assert.equal(many.stationsInSupply, 4);
  const after = act(many, 'p1', choose({ city: 'paris' }));
  assert.ok(after.players.every((p) => p.city === 'paris'));
  assert.equal(after.pending, null);

  const ruins = legacyGame(seats(2), { cities: { atlanta: { structures: { researchStation: { present: false, permanent: true, destroyedSticker: true }, militaryBase: none, vaccineFactory: none } } } });
  assert.equal(ruins.stationsInSupply, 6);
  assert.ok(ruins.players.every((p) => p.city === 'atlanta'));
});

test('one starting station elsewhere puts everyone there', () => {
  const g = legacyGame(seats(2), { cities: { atlanta: { structures: { researchStation: { present: false, permanent: true, destroyedSticker: true }, militaryBase: none, vaccineFactory: none } }, lagos: { structures: { researchStation: permanentStation, militaryBase: none, vaccineFactory: none } } } });
  assert.ok(g.players.every((p) => p.city === 'lagos'));
});

test('panic levels come from the overlay; a city without a sticker is level 0', () => {
  const g = legacyGame(seats(2), { cities: { paris: { panic: 3 }, lima: { panic: 1 } } });
  assert.equal(rtOf(g).panicLevels.paris, 3);
  assert.equal(rtOf(g).panicLevels.lima, 1);
  assert.equal(rtOf(g).panicLevels.madrid, undefined);
  assert.equal(g.cities.madrid.legacy?.panic, 1, 'the frozen CityLegacy.panic floor stays 1');
});

test('Their Network Is Expanding puts a military base on the first city infected at setup without a base sticker', () => {
  const g = legacyGame(seats(2), { rules: ['panicLevels', 'scars', 'theirNetworkIsExpanding'] });
  const first = g.infectionDiscard[0]!;
  assert.equal(g.cities[first].structures.militaryBase.present, true);
  assert.equal(ALL.filter((c) => g.cities[c].structures.militaryBase.present).length, 1);

  const sticker = { present: true, permanent: true, destroyedSticker: false };
  const probe = legacyGame(seats(2), { rules: ['theirNetworkIsExpanding'] }, 1);
  const skip = legacyGame(seats(2), { rules: ['theirNetworkIsExpanding'], cities: { [probe.infectionDiscard[0]!]: { structures: { researchStation: none, militaryBase: sticker, vaccineFactory: none } } } }, 1);
  assert.equal(skip.cities[skip.infectionDiscard[1]!].structures.militaryBase.present, true, 'skips a city that already has a starting base sticker');

  const out = legacyGame(seats(2), { rules: ['theirNetworkIsExpanding'], militaryBasesLeft: 0 });
  assert.equal(ALL.filter((c) => out.cities[c].structures.militaryBase.present).length, 0, 'no stickers left: ignored');
});

test('COdA-403c turns the starting cubes of its disease into Faded figures and marks City Zero', () => {
  const probe = legacyGame(seats(2), {}, 4);
  const d = (['blue', 'yellow', 'black', 'red'] as const).find((x) => probe.infectionDiscard.some((c) => probe.cities[c].cubes[x] > 0))!;
  const g = legacyGame(seats(2), { diseases: { ...probe.diseaseLegacy!, [d]: { mutations: [], coda: 'coda403c' } } }, 4);
  assert.equal(ALL.reduce((n, c) => n + g.cities[c].cubes[d], 0), 0);
  assert.equal(g.cubeSupply[d], 24);
  const faded = ALL.filter((c) => g.cities[c].legacy!.fadedFigures > 0);
  assert.ok(faded.length > 0);
  assert.ok(faded.every((c) => g.cities[c].legacy!.faded));
  assert.equal(rtOf(g).cityZero, g.infectionDiscard.find((c) => faded.includes(c)));
});

test('base games carry no legacy runtime and keep their first player at 4 actions', () => {
  const g = createGame({ mode: 'base', seed: 3, epidemics: 4, players: [{ id: 'a', name: 'A', role: 'medic' }, { id: 'b', name: 'B', role: 'scientist' }] });
  assert.equal(g.legacy, undefined);
  assert.equal(g.turn.actionsLeft, 4);
  assert.equal(pl(g, 'a').city, 'atlanta');
});
