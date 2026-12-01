import test from 'node:test';
import assert from 'node:assert/strict';
import { legalActions } from '../../src/engine/api.ts';
import { act, calm, city, endTurnWith, ev, has, refuse, topInfection, who } from './helpers.ts';

const play = (event: Parameters<typeof ev>[0], owner: string, args?: object) => ({ t: 'playEvent', event, owner, args }) as never;

test('events are free and can be played by any holder at any time outside a blocking decision', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [ev('airlift')];
  const after = act(g, 'p2', play('airlift', 'p2', { pawn: 'p2', to: 'tokyo' }));
  assert.equal(who(after, 'p2').city, 'tokyo');
  assert.equal(after.turn.actionsLeft, 4);
  assert.equal(after.turn.player, 'p1', 'the turn does not move');
  assert.deepEqual(after.playerDiscard.at(-1), ev('airlift'));
  assert.equal(who(after, 'p2').hand.length, 0);
});

test('an event can only be played by the player who holds it', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [ev('airlift')];
  refuse(g, 'p1', play('airlift', 'p2', { pawn: 'p1', to: 'tokyo' }), 'your own');
  refuse(g, 'p1', play('airlift', 'p1', { pawn: 'p1', to: 'tokyo' }), 'do not hold');
});

test('Airlift moves any pawn; another player\'s pawn needs that player to agree', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p1').hand = [ev('airlift')];
  const own = act(g, 'p1', play('airlift', 'p1', { pawn: 'p1', to: 'sydney' }));
  assert.equal(who(own, 'p1').city, 'sydney');
  const ask = act(g, 'p1', play('airlift', 'p1', { pawn: 'p2', to: 'sydney' }));
  assert.equal(ask.pending?.t, 'consent');
  assert.equal(who(ask, 'p1').hand.length, 1, 'the card stays until agreed');
  const yes = act(ask, 'p2', { t: 'respond', accept: true });
  assert.equal(who(yes, 'p2').city, 'sydney');
  assert.equal(who(yes, 'p1').hand.length, 0);
  const no = act(ask, 'p2', { t: 'respond', accept: false });
  assert.equal(who(no, 'p2').city, 'atlanta');
  assert.equal(who(no, 'p1').hand.length, 1);
  refuse(g, 'p1', play('airlift', 'p1', { pawn: 'p1', to: 'atlanta' }), 'different');
});

test('events cannot be played while a consent request is open', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p1').hand = [city('atlanta')];
  who(g, 'p2').hand = [ev('oneQuietNight')];
  const ask = act(g, 'p1', { t: 'share', city: 'atlanta', direction: 'give', other: 'p2' });
  refuse(ask, 'p2', play('oneQuietNight', 'p2'), 'cannot be played');
  assert.equal(has(ask, 'p2', (a) => a.t === 'playEvent'), false);
});

test('Forecast lets the player reorder the top six infection cards and nothing else', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p1').hand = [ev('forecast')];
  topInfection(g, ['paris', 'london', 'madrid', 'essen', 'milan', 'tokyo']);
  const deckBefore = g.infectionDeck.slice();
  const s1 = act(g, 'p1', play('forecast', 'p1'));
  assert.deepEqual(s1.pending, { t: 'forecast', player: 'p1', cards: ['paris', 'london', 'madrid', 'essen', 'milan', 'tokyo'] });
  refuse(s1, 'p1', { t: 'drive', to: 'chicago' });
  refuse(s1, 'p2', { t: 'forecastOrder', order: ['paris', 'london', 'madrid', 'essen', 'milan', 'tokyo'] }, 'only the player');
  refuse(s1, 'p1', { t: 'forecastOrder', order: ['paris', 'london'] }, 'exactly');
  refuse(s1, 'p1', { t: 'forecastOrder', order: ['paris', 'london', 'madrid', 'essen', 'milan', 'sydney'] }, 'exactly');
  const order = ['tokyo', 'milan', 'essen', 'madrid', 'london', 'paris'] as const;
  const s2 = act(s1, 'p1', { t: 'forecastOrder', order: [...order] });
  assert.equal(s2.pending, null);
  assert.deepEqual(s2.infectionDeck.slice(0, 6), [...order]);
  assert.deepEqual(s2.infectionDeck.slice(6), deckBefore.slice(6));
  assert.deepEqual(s2.playerDiscard.at(-1), ev('forecast'));
});

test('Forecast played inside an infection window returns to that window and the new order is flipped', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [ev('forecast'), ev('oneQuietNight')];
  const w = endTurnWith(g, ['osaka', 'sydney', 'paris', 'london', 'madrid', 'essen']);
  assert.deepEqual(w.pending, { t: 'eventWindow', reason: 'infectCard' });
  const f = act(w, 'p2', play('forecast', 'p2'));
  assert.equal(f.pending?.t, 'forecast');
  const back = act(f, 'p2', { t: 'forecastOrder', order: ['essen', 'madrid', 'london', 'paris', 'sydney', 'osaka'] });
  assert.deepEqual(back.pending, { t: 'eventWindow', reason: 'infectCard' }, 'the interrupted window is restored');
  assert.equal(back.cities.osaka.cubes.red, 0);
  const next = act(back, 'p2', { t: 'proceed' });
  assert.equal(next.cities.essen.cubes.blue, 1, 'the reordered top card was flipped');

  const lone = calm(['scientist', 'medic']);
  who(lone, 'p2').hand = [ev('forecast')];
  const w2 = endTurnWith(lone, ['osaka', 'sydney', 'paris', 'london', 'madrid', 'essen']);
  const done = act(act(w2, 'p2', play('forecast', 'p2')), 'p2', { t: 'forecastOrder', order: ['essen', 'madrid', 'london', 'paris', 'sydney', 'osaka'] });
  assert.equal(done.pending, null, 'no playable event left, so the window is not reopened');
  assert.equal(done.cities.essen.cubes.blue, 1);
  assert.equal(done.cities.madrid.cubes.blue, 1);
  assert.equal(done.turn.player, 'p2');
});

test('Government Grant builds a station anywhere without a card, or moves one when all six stand', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [ev('governmentGrant')];
  const built = act(g, 'p2', play('governmentGrant', 'p2', { city: 'sydney' }));
  assert.equal(built.cities.sydney.structures.researchStation.present, true);
  assert.equal(built.stationsInSupply, 4);
  refuse(g, 'p2', play('governmentGrant', 'p2', { city: 'atlanta' }), 'already');
  for (const c of ['chicago', 'london', 'tokyo', 'cairo', 'lima'] as const) g.cities[c].structures.researchStation.present = true;
  g.stationsInSupply = 0;
  refuse(g, 'p2', play('governmentGrant', 'p2', { city: 'sydney' }), 'choose one to move');
  const moved = act(g, 'p2', play('governmentGrant', 'p2', { city: 'sydney', remove: 'lima' }));
  assert.equal(moved.cities.lima.structures.researchStation.present, false);
  assert.equal(moved.cities.sydney.structures.researchStation.present, true);
  assert.equal(moved.stationsInSupply, 0);
});

test('One Quiet Night skips the next infect step only, and never an epidemic infect', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p1').hand = [ev('oneQuietNight')];
  const armed = act(g, 'p1', play('oneQuietNight', 'p1'));
  assert.equal(armed.oneQuietNight, true);
  const skipped = endTurnWith(armed, ['osaka', 'sydney']);
  assert.equal(skipped.cities.osaka.cubes.red, 0);
  assert.equal(skipped.infectionDiscard.length, 9);
  assert.equal(skipped.oneQuietNight, false, 'used up');
  const next = endTurnWith(skipped, ['osaka', 'sydney']);
  assert.equal(next.cities.osaka.cubes.red, 1, 'the following turn infects again');

  const e = calm(['scientist', 'medic']);
  e.oneQuietNight = true;
  e.infectionDeck = e.infectionDeck.filter((c) => c !== 'tokyo');
  e.infectionDiscard = e.infectionDiscard.filter((c) => c !== 'tokyo');
  e.infectionDeck.push('tokyo');
  const epi = endTurnWith(e, [], [{ kind: 'epidemic', n: 1 }, city('moscow')]);
  assert.equal(epi.cities.tokyo.cubes.red, 3, 'the epidemic still infects');
});

test('Resilient Population removes a chosen card of the infection discard from the game', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p1').hand = [ev('resilientPopulation')];
  const [first] = g.infectionDiscard;
  const after = act(g, 'p1', play('resilientPopulation', 'p1', { city: first }));
  assert.equal(after.infectionDiscard.includes(first!), false);
  assert.deepEqual(after.removedFromGame, [city(first!)]);
  assert.equal(after.infectionDiscard.length, 8);
  refuse(g, 'p1', play('resilientPopulation', 'p1', { city: 'sydney' }), 'discard');
  const chosen = after.infectionDiscard.length + after.infectionDeck.length;
  assert.equal(chosen, 47, 'the infection deck is one card smaller for good');
  const empty = calm(['scientist', 'medic']);
  empty.infectionDiscard = [];
  who(empty, 'p1').hand = [ev('resilientPopulation')];
  assert.equal(has(empty, 'p1', (a) => a.t === 'playEvent'), false);
});

test('legalActions lists event plays for holders even off turn', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [ev('oneQuietNight'), ev('forecast')];
  const kinds = legalActions(g, 'p2').map((o) => o.action.t);
  assert.deepEqual([...new Set(kinds)], ['playEvent']);
  assert.equal(kinds.length, 2);
});
