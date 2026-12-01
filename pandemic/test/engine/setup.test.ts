import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../../src/engine/api.ts';
import type { LegacyOverlay } from '../../src/engine/types.ts';
import { ALL, invariants, mk, total } from './helpers.ts';

test('setup conserves cards and cubes for every player count and epidemic count', () => {
  for (const players of [2, 3, 4]) {
    for (const epidemics of [4, 5, 6]) {
      for (const seed of [1, 2, 3]) {
        const roles = ['medic', 'scientist', 'dispatcher', 'researcher'].slice(0, players) as never[];
        const g = mk(roles, seed, epidemics);
        assert.deepEqual(invariants(g), []);
        const handSize = { 2: 4, 3: 3, 4: 2 }[players]!;
        for (const p of g.players) assert.equal(p.hand.length, handSize);
        const cards = g.playerDeck.length + players * handSize;
        assert.equal(cards, 48 + 5 + epidemics);
        assert.equal(g.playerDeck.filter((c) => c.kind === 'epidemic').length, epidemics);
      }
    }
  }
});

test('starting infection places 18 cubes: three cities each with 3, 2 and 1', () => {
  const g = mk(['medic', 'scientist'], 7);
  const counts = ALL.map((c) => Object.values(g.cities[c].cubes).reduce((a, b) => a + b, 0)).filter((n) => n > 0).sort();
  assert.deepEqual(counts, [1, 1, 1, 2, 2, 2, 3, 3, 3]);
  assert.equal(g.infectionDiscard.length, 9);
  assert.equal(g.infectionDeck.length, 39);
  assert.equal((['blue', 'yellow', 'black', 'red'] as const).reduce((n, d) => n + total(g, d), 0), 18);
});

test('every pawn starts in Atlanta, which holds the only research station; 5 stations remain', () => {
  const g = mk(['medic', 'scientist', 'dispatcher']);
  assert.ok(g.players.every((p) => p.city === 'atlanta'));
  assert.deepEqual(ALL.filter((c) => g.cities[c].structures.researchStation.present), ['atlanta']);
  assert.equal(g.stationsInSupply, 5);
  assert.equal(g.infectionRateIndex, 0);
  assert.equal(g.outbreaks, 0);
  assert.equal(g.turn.actionsLeft, 4);
  assert.equal(g.turn.phase, 'actions');
});

test('each epidemic pile holds exactly one epidemic and piles differ in size by at most one', () => {
  for (const epidemics of [4, 5, 6]) {
    const g = mk(['medic', 'scientist', 'dispatcher'], 11, epidemics);
    const L = g.playerDeck.length;
    const base = Math.floor((L - epidemics) / epidemics);
    const extra = (L - epidemics) % epidemics;
    let at = 0;
    for (let i = 0; i < epidemics; i++) {
      const size = base + (i < extra ? 1 : 0) + 1;
      const pile = g.playerDeck.slice(at, at + size);
      assert.equal(pile.filter((c) => c.kind === 'epidemic').length, 1, `pile ${i}`);
      at += size;
    }
    assert.equal(at, L);
  }
});

test('roles are distinct and drawn from the base roles when not requested', () => {
  const g = createGame({ mode: 'base', seed: 5, epidemics: 4, players: [1, 2, 3, 4].map((i) => ({ id: `p${i}`, name: `P${i}` })) });
  assert.equal(new Set(g.players.map((p) => p.role)).size, 4);
});

test('same seed gives the same game and a different seed gives a different one', () => {
  assert.deepEqual(mk(['medic', 'scientist'], 42), mk(['medic', 'scientist'], 42));
  assert.notDeepEqual(mk(['medic', 'scientist'], 42).infectionDeck, mk(['medic', 'scientist'], 43).infectionDeck);
});

test('the events option limits which event cards enter the deck', () => {
  const g = mk(['medic', 'scientist'], 3, 4, { events: ['airlift', 'forecast'] });
  const all = [...g.playerDeck, ...g.players.flatMap((p) => p.hand)];
  assert.deepEqual(all.filter((c) => c.kind === 'event').map((c) => (c as { event: string }).event).sort(), ['airlift', 'forecast']);
});

test('invalid configs throw at the boundary', () => {
  const p = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
  assert.throws(() => createGame({ mode: 'base', seed: 1, epidemics: 4, players: p(1) }));
  assert.throws(() => createGame({ mode: 'base', seed: 1, epidemics: 4, players: p(5) }));
  assert.throws(() => createGame({ mode: 'base', seed: 1, epidemics: 3, players: p(2) }));
  assert.throws(() => createGame({ mode: 'base', seed: 1, epidemics: 7, players: p(2) }));
  assert.throws(() => createGame({ mode: 'base', seed: 1, epidemics: 4, players: [{ id: 'a', name: 'A', role: 'medic' }, { id: 'b', name: 'B', role: 'medic' }] }));
  assert.throws(() => createGame({ mode: 'legacy', seed: 1, epidemics: 5, players: p(2) }));
});

test('legacy mode places the overlay into state without changing base behaviour', () => {
  const overlay: LegacyOverlay = {
    rules: ['panicLevels', 'quarantine'],
    funding: 6,
    seats: [{ playerId: 'p0', name: 'A', role: 'generalist', upgrades: ['grizzled'], scars: ['ptsd'], relationships: [{ kind: 'friends', with: 'p1' }] }],
    cities: { paris: { panic: 3, faded: true } },
    diseases: { blue: { mutations: [], coda: null }, yellow: { name: 'Yellow Fever', mutations: ['suppressed'], coda: null }, black: { mutations: [], coda: null }, red: { mutations: [], coda: null } },
    fundedEvents: ['remoteTreatment', 'airlift'],
    unfundedEvents: { london: 'airStrike' },
    equipment: { madrid: 'medKit' },
    permanentRoadblocks: [['paris', 'london']],
    timeTicksOn: 2,
  };
  const g = createGame({ mode: 'legacy', seed: 9, epidemics: 5, players: [{ id: 'p0', name: 'A' }, { id: 'p1', name: 'B', role: 'medic' }] }, overlay);
  assert.equal(g.mode, 'legacy');
  assert.deepEqual(g.rules, ['panicLevels', 'quarantine']);
  assert.equal(g.legacy?.funding, 6);
  assert.equal(g.cities.paris.legacy?.panic, 3);
  assert.equal(g.cities.paris.legacy?.faded, true);
  assert.equal(g.cities.madrid.legacy?.panic, 1);
  assert.equal(g.players[0]!.role, 'generalist');
  assert.deepEqual(g.players[0]!.scars, ['ptsd']);
  assert.equal(g.players[1]!.role, 'medic');
  assert.equal(g.diseaseLegacy?.yellow.name, 'Yellow Fever');
  assert.deepEqual(g.roadblocks, [{ a: 'paris', b: 'london', permanent: true }]);
  assert.equal((g.legacy as unknown as { timeTicksOn: number }).timeTicksOn, 2);
  assert.equal(g.cities.atlanta.structures.researchStation.present, true);
  assert.equal(g.stationsInSupply, 5);
  const events = [...g.playerDeck, ...g.players.flatMap((p) => p.hand)].filter((c) => c.kind === 'event');
  assert.equal(events.length, 2);
  assert.deepEqual(g.playerDeck.filter((c) => c.kind === 'epidemic').length, 5);
});
