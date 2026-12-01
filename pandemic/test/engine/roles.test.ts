import test from 'node:test';
import assert from 'node:assert/strict';
import { act, calm, city, endTurnWith, ev, has, refuse, who } from './helpers.ts';

test('Scientist cures with four cards', () => {
  const g = calm(['scientist', 'medic']);
  const four = ['sanFrancisco', 'chicago', 'montreal', 'newYork'] as const;
  who(g, 'p1').hand = four.map((c) => city(c));
  g.cities.tokyo.cubes.blue = 1;
  assert.equal(act(g, 'p1', { t: 'cure', disease: 'blue', cards: [...four] }).cures.blue, 'cured');
  refuse(g, 'p1', { t: 'cure', disease: 'blue', cards: [...four, 'washington'] }, 'exactly 4');
});

test('Researcher can hand over any city card, and any player may take any city card from the Researcher', () => {
  const g = calm(['researcher', 'scientist']);
  who(g, 'p1').hand = [city('tokyo')];
  const ask = act(g, 'p1', { t: 'share', city: 'tokyo', direction: 'give', other: 'p2' });
  const done = act(ask, 'p2', { t: 'respond', accept: true });
  assert.equal(who(done, 'p2').hand.length, 1);

  const g2 = calm(['scientist', 'researcher']);
  who(g2, 'p2').hand = [city('tokyo')];
  const taken = act(act(g2, 'p1', { t: 'share', city: 'tokyo', direction: 'take', other: 'p2' }), 'p2', { t: 'respond', accept: true });
  assert.equal(who(taken, 'p1').hand.length, 1, 'the Cairo example in the rulebook: a non-matching card taken from the Researcher');
});

test('without the Researcher only the card of the shared city moves, in either direction', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p1').hand = [city('tokyo')];
  refuse(g, 'p1', { t: 'share', city: 'tokyo', direction: 'give', other: 'p2' }, 'only the');
  who(g, 'p2').hand = [city('tokyo')];
  refuse(g, 'p1', { t: 'share', city: 'tokyo', direction: 'take', other: 'p2' }, 'only the');
});

test('Medic treat removes every cube of the colour in one action', () => {
  const g = calm(['medic', 'scientist']);
  g.cities.atlanta.cubes.blue = 3;
  g.cubeSupply.blue = 21;
  const after = act(g, 'p1', { t: 'treat', disease: 'blue' });
  assert.equal(after.cities.atlanta.cubes.blue, 0);
  assert.equal(after.cubeSupply.blue, 24);
  assert.equal(after.turn.actionsLeft, 3);
});

test('Medic clears cured diseases for free on arrival and when a cure is found beneath him', () => {
  const g = calm(['medic', 'scientist']);
  g.cures.blue = 'cured';
  g.cities.chicago.cubes.blue = 2;
  g.cubeSupply.blue = 22;
  const after = act(g, 'p1', { t: 'drive', to: 'chicago' });
  assert.equal(after.cities.chicago.cubes.blue, 0);
  assert.equal(after.cubeSupply.blue, 24);
  assert.equal(after.cures.blue, 'eradicated');
  assert.equal(after.turn.actionsLeft, 3, 'only the drive was charged');

  const h = calm(['medic', 'scientist']);
  h.cities.atlanta.cubes.red = 2;
  h.cubeSupply.red = 22;
  const reds = ['tokyo', 'seoul', 'beijing', 'shanghai', 'osaka'] as const;
  who(h, 'p1').hand = reds.map((c) => city(c));
  const cured = act(h, 'p1', { t: 'cure', disease: 'red', cards: [...reds] });
  assert.equal(cured.cities.atlanta.cubes.red, 0);
  assert.equal(cured.cures.red, 'eradicated');
});

test('Medic prevents cubes of a cured disease in his city but not of an uncured one', () => {
  const g = calm(['medic', 'scientist']);
  g.cures.blue = 'cured';
  const after = endTurnWith(g, ['atlanta', 'atlanta']);
  assert.equal(after.cities.atlanta.cubes.blue, 0);
  const g2 = calm(['medic', 'scientist']);
  assert.equal(endTurnWith(g2, ['atlanta', 'tokyo']).cities.atlanta.cubes.blue, 1);
});

test('Operations Expert builds a station without a card', () => {
  const g = calm(['operationsExpert', 'scientist']);
  who(g, 'p1').city = 'paris';
  const after = act(g, 'p1', { t: 'buildStation' });
  assert.equal(after.cities.paris.structures.researchStation.present, true);
  assert.equal(after.playerDiscard.length, 0);
});

test('Operations Expert moves from a station to any city by discarding any card, once a turn', () => {
  const g = calm(['operationsExpert', 'scientist']);
  who(g, 'p1').hand = [city('london'), city('paris')];
  refuse(g, 'p1', { t: 'opsMove', to: 'sydney', discard: 'tokyo' }, 'do not hold');
  const after = act(g, 'p1', { t: 'opsMove', to: 'sydney', discard: 'london' });
  assert.equal(who(after, 'p1').city, 'sydney');
  assert.deepEqual(after.playerDiscard.at(-1), city('london'));
  who(after, 'p1').city = 'atlanta';
  refuse(after, 'p1', { t: 'opsMove', to: 'tokyo', discard: 'paris' }, 'already used');
  const g2 = calm(['operationsExpert', 'scientist']);
  who(g2, 'p1').hand = [city('london')];
  who(g2, 'p1').city = 'chicago';
  refuse(g2, 'p1', { t: 'opsMove', to: 'tokyo', discard: 'london' }, 'station');
});

test('opsMove is unavailable to roles without the ability', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p1').hand = [city('london')];
  refuse(g, 'p1', { t: 'opsMove', to: 'tokyo', discard: 'london' }, 'cannot');
  assert.equal(has(g, 'p1', (a) => a.t === 'opsMove'), false);
});

test('Dispatcher moves another pawn with its owner consent, using her own cards', () => {
  const g = calm(['dispatcher', 'scientist']);
  who(g, 'p1').hand = [city('tokyo')];
  const ask = act(g, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'tokyo', mode: 'direct' });
  assert.equal(ask.pending?.t, 'consent');
  assert.equal(who(ask, 'p2').city, 'atlanta');
  const done = act(ask, 'p2', { t: 'respond', accept: true });
  assert.equal(who(done, 'p2').city, 'tokyo');
  assert.equal(who(done, 'p1').hand.length, 0);
  assert.equal(done.turn.actionsLeft, 3);
  const declined = act(ask, 'p2', { t: 'respond', accept: false });
  assert.equal(who(declined, 'p2').city, 'atlanta');
  assert.equal(who(declined, 'p1').hand.length, 1);
});

test('Dispatcher modes: drive, charter, shuttle, join; her own pawn needs no consent', () => {
  const g = calm(['dispatcher', 'scientist']);
  refuse(g, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'tokyo', mode: 'drive' }, 'not a legal drive');
  const driven = act(act(g, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'chicago', mode: 'drive' }), 'p2', { t: 'respond', accept: true });
  assert.equal(who(driven, 'p2').city, 'chicago');
  who(driven, 'p1').hand = [city('chicago')];
  const chartered = act(act(driven, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'sydney', mode: 'charter' }), 'p2', { t: 'respond', accept: true });
  assert.equal(who(chartered, 'p2').city, 'sydney');
  assert.equal(who(chartered, 'p1').hand.length, 0, 'the dispatcher paid the card of the pawn city');
  const joined = act(chartered, 'p1', { t: 'dispatcherMove', pawn: 'p1', to: 'sydney', mode: 'join' });
  assert.equal(who(joined, 'p1').city, 'sydney');
  assert.equal(joined.pending, null);
  refuse(g, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'london', mode: 'join' }, 'no other pawn');
  const s = calm(['dispatcher', 'scientist']);
  who(s, 'p2').city = 'paris';
  s.cities.paris.structures.researchStation.present = true;
  s.stationsInSupply = 4;
  const shuttled = act(act(s, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'atlanta', mode: 'shuttle' }), 'p2', { t: 'respond', accept: true });
  assert.equal(who(shuttled, 'p2').city, 'atlanta');
});

test('only the Dispatcher can dispatch', () => {
  refuse(calm(['scientist', 'medic']), 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'chicago', mode: 'drive' }, 'cannot');
});

test('Contingency Planner stores an event from the discard outside her hand and plays it once, removing it', () => {
  const g = calm(['contingencyPlanner', 'scientist']);
  g.playerDiscard = [ev('airlift'), city('paris')];
  refuse(g, 'p1', { t: 'contingencyTake', event: 'forecast' }, 'not in the discard');
  const stored = act(g, 'p1', { t: 'contingencyTake', event: 'airlift' });
  assert.deepEqual(who(stored, 'p1').stored, ev('airlift'));
  assert.equal(who(stored, 'p1').hand.length, 0);
  assert.equal(stored.playerDiscard.length, 1);
  assert.equal(stored.turn.actionsLeft, 3);
  stored.playerDiscard.push(ev('forecast'));
  refuse(stored, 'p1', { t: 'contingencyTake', event: 'forecast' }, 'already hold');
  const played = act(stored, 'p1', { t: 'playEvent', event: 'airlift', owner: 'p1', args: { pawn: 'p1', to: 'tokyo' } });
  assert.equal(who(played, 'p1').city, 'tokyo');
  assert.equal(who(played, 'p1').stored, null);
  assert.deepEqual(played.removedFromGame, [ev('airlift')]);
  assert.equal(played.playerDiscard.some((c) => c.kind === 'event' && c.event === 'airlift'), false);
  assert.equal(played.turn.actionsLeft, 3, 'events are free');
});

test('Quarantine Specialist blocks cubes in her city and its neighbours, and so blocks outbreaks there', () => {
  const g = calm(['quarantineSpecialist', 'scientist']);
  const after = endTurnWith(g, ['atlanta', 'chicago']);
  assert.equal(after.cities.atlanta.cubes.blue, 0);
  assert.equal(after.cities.chicago.cubes.blue, 0);
  const far = endTurnWith(g, ['paris', 'london']);
  assert.equal(far.cities.paris.cubes.blue, 1);

  const o = calm(['quarantineSpecialist', 'scientist']);
  o.cities.chicago.cubes.blue = 3;
  o.cubeSupply.blue = 21;
  const quiet = endTurnWith(o, ['chicago', 'chicago']);
  assert.equal(quiet.outbreaks, 0, 'a protected city cannot outbreak');
  assert.equal(quiet.cities.chicago.cubes.blue, 3);

  const w = calm(['quarantineSpecialist', 'scientist']);
  who(w, 'p1').city = 'chicago';
  w.cities.montreal.cubes.blue = 3;
  w.cubeSupply.blue = 21;
  const spreading = endTurnWith(w, ['montreal', 'tokyo']);
  assert.equal(spreading.outbreaks, 0, 'montreal borders the specialist city, so it is protected too');
  const outside = calm(['quarantineSpecialist', 'scientist']);
  outside.cities.newYork.cubes.blue = 3;
  outside.cubeSupply.blue = 21;
  const out = endTurnWith(outside, ['newYork', 'tokyo']);
  assert.equal(out.outbreaks, 1);
  assert.equal(out.cities.montreal.cubes.blue, 1);
  assert.equal(out.cities.washington.cubes.blue, 0, 'washington borders the specialist');
});
