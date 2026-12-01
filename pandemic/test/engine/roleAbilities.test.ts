// One test per role ability, each named after the role page of the base rulebook (p8).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, legalActions } from '../../src/engine/api.ts';
import { NEIGHBORS } from '../../src/data/map.ts';
import type { CityId, GameConfig } from '../../src/engine/types.ts';
import { act, calm, city, endTurnWith, ev, has, pass, refuse, who } from './helpers.ts';

// ---------- Contingency Planner ----------

test('Contingency Planner: as an action, takes an Event card from anywhere in the Player Discard Pile', () => {
  const g = calm(['contingencyPlanner', 'scientist']);
  g.playerDiscard = [ev('forecast'), city('paris'), city('lima')];
  assert.ok(has(g, 'p1', (a) => a.t === 'contingencyTake' && a.event === 'forecast'), 'the event is offered though it is not on top');
  const s = act(g, 'p1', { t: 'contingencyTake', event: 'forecast' });
  assert.deepEqual(who(s, 'p1').stored, ev('forecast'));
  assert.deepEqual(s.playerDiscard, [city('paris'), city('lima')]);
  assert.equal(s.turn.actionsLeft, 3, 'it is an action');
});

test('Contingency Planner: only 1 Event card can be on the role card at a time', () => {
  const g = calm(['contingencyPlanner', 'scientist']);
  g.playerDiscard = [ev('forecast'), ev('airlift')];
  const s = act(g, 'p1', { t: 'contingencyTake', event: 'forecast' });
  refuse(s, 'p1', { t: 'contingencyTake', event: 'airlift' }, 'already hold');
  assert.equal(has(s, 'p1', (a) => a.t === 'contingencyTake'), false);
});

test('Contingency Planner: the stored event does not count against the hand limit', () => {
  const g = calm(['contingencyPlanner', 'scientist']);
  who(g, 'p1').hand = ['london', 'paris', 'madrid', 'essen', 'milan'].map((c) => city(c as never));
  who(g, 'p1').stored = ev('airlift');
  const s = endTurnWith(g, ['lima', 'bogota']);
  assert.equal(who(s, 'p1').hand.length, 7);
  assert.notEqual(s.pending?.t, 'discardForLimit', '7 in hand plus the stored card is within the limit');
});

test('Contingency Planner: the stored event is removed from the game when played', () => {
  const g = calm(['contingencyPlanner', 'scientist']);
  who(g, 'p1').stored = ev('oneQuietNight');
  const s = act(g, 'p1', { t: 'playEvent', event: 'oneQuietNight', owner: 'p1' });
  assert.equal(who(s, 'p1').stored, null);
  assert.deepEqual(s.removedFromGame, [ev('oneQuietNight')]);
  assert.equal(s.playerDiscard.length, 0, 'not discarded');
});

// ---------- Dispatcher ----------

test('Dispatcher: moves any pawn, if its owner agrees, to any city containing another pawn', () => {
  const g = calm(['dispatcher', 'scientist', 'medic']);
  who(g, 'p3').city = 'tokyo';
  const ask = act(g, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'tokyo', mode: 'join' });
  assert.deepEqual(ask.pending && ask.pending.t === 'consent' && ask.pending.responder, 'p2');
  const s = act(ask, 'p2', { t: 'respond', accept: true });
  assert.equal(who(s, 'p2').city, 'tokyo');
  assert.equal(s.turn.actionsLeft, 3);
  const own = act(g, 'p1', { t: 'dispatcherMove', pawn: 'p1', to: 'tokyo', mode: 'join' });
  assert.equal(who(own, 'p1').city, 'tokyo', 'his own pawn counts as any pawn, with no consent');
  assert.equal(own.pending, null);
  refuse(g, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'paris', mode: 'join' }, 'no other pawn');
});

test('Dispatcher: moves another player\'s pawn as if it were his own, discarding from his own hand, with consent', () => {
  const g = calm(['dispatcher', 'scientist']);
  who(g, 'p2').city = 'paris';
  who(g, 'p1').hand = [city('lima'), city('paris')];
  who(g, 'p2').hand = [city('tokyo')];
  refuse(g, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'tokyo', mode: 'direct' }, 'do not hold');
  const direct = act(act(g, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'lima', mode: 'direct' }), 'p2', { t: 'respond', accept: true });
  assert.equal(who(direct, 'p2').city, 'lima');
  assert.deepEqual(who(direct, 'p1').hand, [city('paris')], 'the Dispatcher paid');
  assert.deepEqual(who(direct, 'p2').hand, [city('tokyo')]);
  who(g, 'p1').hand = [city('lima')];
  refuse(g, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'sydney', mode: 'charter' }, 'paris');
  who(g, 'p1').hand = [city('paris')];
  const charter = act(act(g, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'sydney', mode: 'charter' }), 'p2', { t: 'respond', accept: true });
  assert.equal(who(charter, 'p2').city, 'sydney', 'charter discards the card of the city the pawn moves from');
  const drive = act(act(g, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'london', mode: 'drive' }), 'p2', { t: 'respond', accept: true });
  assert.equal(who(drive, 'p2').city, 'london');
  const declined = act(act(g, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'london', mode: 'drive' }), 'p2', { t: 'respond', accept: false });
  assert.equal(who(declined, 'p2').city, 'paris', 'no consent, no move');
  assert.equal(declined.turn.actionsLeft, 4, 'and no action spent');
});

test('Dispatcher: may not use the Operations Expert\'s special move on the Operations Expert\'s pawn', () => {
  const g = calm(['dispatcher', 'operationsExpert']);
  who(g, 'p1').hand = [city('lima')];
  const moves = legalActions(g, 'p1').filter((o) => o.action.t === 'dispatcherMove' && o.action.pawn === 'p2');
  assert.ok(moves.length > 0);
  assert.ok(moves.every((o) => o.action.t === 'dispatcherMove' && ['drive', 'direct', 'charter', 'shuttle', 'join'].includes(o.action.mode)));
  assert.equal(moves.some((o) => o.action.t === 'dispatcherMove' && o.action.to === 'sydney'), false, 'no station-to-anywhere move for the Ops Expert pawn');
  refuse(g, 'p1', { t: 'opsMove', to: 'sydney', discard: 'lima' }, 'cannot');
});

// ---------- Medic ----------

test('Medic: Treat Disease removes all cubes of one colour', () => {
  const g = calm(['medic', 'scientist']);
  g.cities.atlanta.cubes.blue = 3;
  g.cities.atlanta.cubes.yellow = 2;
  g.cubeSupply.blue = 21;
  g.cubeSupply.yellow = 22;
  const s = act(g, 'p1', { t: 'treat', disease: 'blue' });
  assert.equal(s.cities.atlanta.cubes.blue, 0);
  assert.equal(s.cities.atlanta.cubes.yellow, 2, 'only the chosen colour');
  assert.equal(s.turn.actionsLeft, 3);
});

test('Medic: removes cured cubes for free on entering a city, even when moved on another player\'s turn', () => {
  const g = calm(['dispatcher', 'medic']);
  g.cures.blue = 'cured';
  g.cities.chicago.cubes.blue = 2;
  g.cities.chicago.cubes.yellow = 1;
  g.cubeSupply.blue = 22;
  g.cubeSupply.yellow = 23;
  const s = act(act(g, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'chicago', mode: 'drive' }), 'p2', { t: 'respond', accept: true });
  assert.equal(s.cities.chicago.cubes.blue, 0);
  assert.equal(s.cities.chicago.cubes.yellow, 1, 'an uncured colour stays');
  assert.equal(s.turn.actionsLeft, 3, 'only the Dispatcher action was spent');
  assert.ok(s.log.some((e) => e.tag === 'treat' && e.data!.auto === true && e.data!.player === 'p2'));
});

test('Medic: removes cured cubes from the city he is in when the cure is discovered', () => {
  const g = calm(['scientist', 'medic']);
  g.cities.atlanta.cubes.blue = 2;
  g.cities.chicago.cubes.blue = 1;
  g.cubeSupply.blue = 21;
  who(g, 'p1').hand = ['london', 'paris', 'madrid', 'essen'].map((c) => city(c as never));
  const s = act(g, 'p1', { t: 'cure', disease: 'blue', cards: ['london', 'paris', 'madrid', 'essen'] });
  assert.equal(s.cities.atlanta.cubes.blue, 0);
  assert.equal(s.cities.chicago.cubes.blue, 1);
});

test('Medic: prevents placing cubes and outbreaks of cured diseases in his location', () => {
  const g = calm(['scientist', 'medic']);
  g.cures.blue = 'cured';
  who(g, 'p2').city = 'chicago';
  g.cities.london.cubes.blue = 1;
  g.cubeSupply.blue = 23;
  const s = pass(endTurnWith(g, ['chicago', 'lima']));
  assert.equal(s.cities.chicago.cubes.blue, 0);
  assert.equal(s.cities.lima.cubes.yellow, 1, 'elsewhere infection continues');
  assert.ok(s.log.some((e) => e.tag === 'cubesPrevented' && e.data!.city === 'chicago' && e.data!.reason === 'protected'));
  const near = calm(['scientist', 'medic']);
  near.cures.blue = 'cured';
  who(near, 'p2').city = 'chicago';
  near.cities.montreal.cubes.blue = 3;
  near.cubeSupply.blue = 21;
  const o = pass(endTurnWith(near, ['montreal', 'lima']));
  assert.equal(o.outbreaks, 1, 'montreal is not his city, so it outbreaks');
  assert.equal(o.cities.chicago.cubes.blue, 0, 'but the spill into his city is prevented');
  assert.equal(o.cities.newYork.cubes.blue, 1);
});

// ---------- Operations Expert ----------

test('Operations Expert: builds a research station in his city without discarding a City card', () => {
  const g = calm(['operationsExpert', 'scientist']);
  who(g, 'p1').city = 'lima';
  who(g, 'p1').hand = [city('lima')];
  const s = act(g, 'p1', { t: 'buildStation' });
  assert.equal(s.cities.lima.structures.researchStation.present, true);
  assert.deepEqual(who(s, 'p1').hand, [city('lima')], 'the matching card is kept');
  assert.equal(s.turn.actionsLeft, 3);
});

test('Operations Expert: once per turn, moves from a research station to any city by discarding any City card', () => {
  const g = calm(['operationsExpert', 'scientist']);
  who(g, 'p1').hand = [city('lima'), city('tokyo')];
  const s = act(g, 'p1', { t: 'opsMove', to: 'cairo', discard: 'lima' });
  assert.equal(who(s, 'p1').city, 'cairo');
  assert.deepEqual(s.playerDiscard, [city('lima')]);
  s.cities.cairo.structures.researchStation.present = true;
  s.stationsInSupply--;
  refuse(s, 'p1', { t: 'opsMove', to: 'paris', discard: 'tokyo' }, 'already used');
  const away = calm(['operationsExpert', 'scientist']);
  who(away, 'p1').city = 'chicago';
  who(away, 'p1').hand = [city('lima')];
  refuse(away, 'p1', { t: 'opsMove', to: 'paris', discard: 'lima' }, 'research station');
  const nextTurn = endTurnWith(endTurnWith(s, ['lima', 'bogota']), ['santiago', 'miami']);
  assert.equal(nextTurn.turn.player, 'p1');
  assert.ok(has(nextTurn, 'p1', (a) => a.t === 'opsMove'), 'available again on his next turn');
});

// ---------- Quarantine Specialist ----------

test('Quarantine Specialist: prevents outbreaks and cube placement in her city and all connected cities', () => {
  const g = calm(['quarantineSpecialist', 'scientist']);
  who(g, 'p1').city = 'paris';
  const guarded = ['paris', ...NEIGHBORS.paris] as CityId[];
  for (const c of guarded) {
    const s = pass(endTurnWith(g, [c, 'lima']));
    assert.deepEqual(s.cities[c].cubes, { blue: 0, yellow: 0, black: 0, red: 0 }, `${c} is guarded`);
    assert.equal(s.cities.lima.cubes.yellow, 1, 'lima is not');
  }
  const full = calm(['quarantineSpecialist', 'scientist']);
  who(full, 'p1').city = 'paris';
  full.cities.essen.cubes.blue = 3;
  full.cubeSupply.blue = 21;
  assert.equal(pass(endTurnWith(full, ['essen', 'lima'])).outbreaks, 0, 'a neighbour holding 3 cubes does not outbreak');
});

test('Quarantine Specialist: does not affect cubes placed during setup', () => {
  for (let seed = 1; seed < 400; seed++) {
    const g = createGame({ mode: 'base', seed, players: [{ id: 'a', name: 'A', role: 'quarantineSpecialist' }, { id: 'b', name: 'B', role: 'scientist' }] } as GameConfig);
    const guarded = ['atlanta', ...NEIGHBORS.atlanta] as const;
    const hit = guarded.find((c) => g.infectionDiscard.includes(c));
    if (!hit) continue;
    assert.ok(Object.values(g.cities[hit].cubes).some((n) => n > 0), `${hit} keeps its setup cubes next to the Specialist (seed ${seed})`);
    return;
  }
  assert.fail('no seed infected Atlanta or a neighbour at setup');
});

// ---------- Researcher ----------

test('Researcher: gives any City card from her hand to a player in the same city', () => {
  const g = calm(['researcher', 'scientist']);
  who(g, 'p1').hand = [city('tokyo')];
  const s = act(act(g, 'p1', { t: 'share', city: 'tokyo', direction: 'give', other: 'p2' }), 'p2', { t: 'respond', accept: true });
  assert.deepEqual(who(s, 'p2').hand, [city('tokyo')]);
  assert.equal(s.turn.actionsLeft, 3);
  who(g, 'p2').city = 'paris';
  refuse(g, 'p1', { t: 'share', city: 'tokyo', direction: 'give', other: 'p2' }, 'same city');
});

test('Researcher: on another player\'s turn, that player may take any City card from her', () => {
  const g = calm(['scientist', 'researcher']);
  who(g, 'p2').hand = [city('tokyo')];
  const s = act(act(g, 'p1', { t: 'share', city: 'tokyo', direction: 'take', other: 'p2' }), 'p2', { t: 'respond', accept: true });
  assert.deepEqual(who(s, 'p1').hand, [city('tokyo')]);
});

test('Researcher: the free transfer is only from her hand, never into it', () => {
  const g = calm(['researcher', 'scientist']);
  who(g, 'p2').hand = [city('tokyo')];
  refuse(g, 'p1', { t: 'share', city: 'tokyo', direction: 'take', other: 'p2' }, 'only the');
});

// ---------- Scientist ----------

test('Scientist: needs only 4 City cards of one colour to Discover a Cure', () => {
  const g = calm(['scientist', 'medic']);
  const reds = ['tokyo', 'seoul', 'beijing', 'shanghai', 'osaka'] as const;
  who(g, 'p1').hand = reds.map((c) => city(c));
  refuse(g, 'p1', { t: 'cure', disease: 'red', cards: [...reds] }, 'exactly 4');
  const s = act(g, 'p1', { t: 'cure', disease: 'red', cards: reds.slice(0, 4) });
  assert.equal(s.cures.red !== 'uncured', true);
  assert.deepEqual(who(s, 'p1').hand, [city('osaka')]);
  const other = calm(['medic', 'scientist']);
  who(other, 'p1').hand = reds.slice(0, 4).map((c) => city(c));
  refuse(other, 'p1', { t: 'cure', disease: 'red', cards: reds.slice(0, 4) }, 'exactly 5');
});
