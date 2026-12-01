import test from 'node:test';
import assert from 'node:assert/strict';
import { legalActions } from '../../src/engine/api.ts';
import type { CityId } from '../../src/data/map.ts';
import { act, calm, city, endTurnWith, ev, invariants, mk, pass, refuse, who } from './helpers.ts';

const epidemic = (n: number) => ({ kind: 'epidemic', n }) as const;
const logTexts = (g: { log: { text: string }[] }) => g.log.map((l) => l.text);

test('an epidemic raises the rate, infects the bottom card with 3 cubes, and puts the shuffled discard on top', () => {
  const g = calm(['scientist', 'medic']);
  g.oneQuietNight = true;
  g.infectionDiscard = ['paris', 'london', 'madrid'];
  g.infectionDeck = g.infectionDeck.filter((c) => !['paris', 'london', 'madrid', 'tokyo'].includes(c));
  g.infectionDeck.push('tokyo');
  g.cubeSupply.red = 21;
  const after = endTurnWith(g, [], [epidemic(1), city('moscow')]);
  assert.equal(after.infectionRateIndex, 1);
  assert.equal(after.cities.tokyo.cubes.red, 3);
  assert.equal(after.cubeSupply.red, 21 - 3, 'cubes came out of the supply');
  assert.deepEqual(after.infectionDeck.slice(0, 4).sort(), ['london', 'madrid', 'paris', 'tokyo']);
  assert.equal(after.infectionDiscard.length, 0);
  assert.equal(after.playerDiscard.filter((c) => c.kind === 'epidemic').length, 0, 'p6: resolved epidemics leave the game');
  assert.deepEqual(after.removedFromGame, [epidemic(1)]);
  assert.equal(who(after, 'p1').hand.length, 1, 'the epidemic is not kept in hand');
  const order = logTexts(after).filter((t) => /^Epidemic|^Intensify/.test(t));
  assert.match(order[0]!, /infection rate/);
  assert.match(order[1]!, /infects Tokyo/);
  assert.match(order[2]!, /Intensify/);
  assert.equal(after.outbreaks, 0);
  assert.equal(after.turn.player, 'p2');
});

test('an epidemic in a city that already has cubes fills it to 3 and then breaks out once', () => {
  const g = calm(['scientist', 'medic']);
  g.oneQuietNight = true;
  g.cities.tokyo.cubes.red = 2;
  g.cubeSupply.red = 22;
  g.infectionDeck = g.infectionDeck.filter((c) => c !== 'tokyo');
  g.infectionDeck.push('tokyo');
  const after = endTurnWith(g, [], [epidemic(1), city('moscow')]);
  assert.equal(after.cities.tokyo.cubes.red, 3);
  assert.equal(after.outbreaks, 1);
  for (const n of ['sanFrancisco', 'shanghai', 'seoul', 'osaka'] as CityId[]) assert.equal(after.cities[n].cubes.red, 1, n);
  assert.equal(after.cubeSupply.red, 24 - 3 - 4);
});

test('a double epidemic resolves both in turn, raising the rate twice and infecting two bottom cards', () => {
  const g = calm(['scientist', 'medic']);
  g.oneQuietNight = true;
  g.infectionDeck = g.infectionDeck.filter((c) => c !== 'tokyo' && c !== 'milan');
  g.infectionDiscard = g.infectionDiscard.filter((c) => c !== 'tokyo' && c !== 'milan');
  g.infectionDeck.push('milan', 'tokyo');
  const after = endTurnWith(g, [], [epidemic(1), epidemic(2)]);
  assert.equal(after.infectionRateIndex, 2);
  assert.equal(after.cities.tokyo.cubes.red, 3);
  assert.equal(after.cities.milan.cubes.blue, 3);
  assert.deepEqual(after.removedFromGame, [epidemic(1), epidemic(2)]);
  assert.equal(after.infectionDeck.length + after.infectionDiscard.length, 48);
  assert.equal(after.turn.epidemicsQueued, 0);
});

test('the infection rate follows 2 2 2 3 3 4 4 and stops at the end of the track', () => {
  const g = calm(['scientist', 'medic']);
  g.oneQuietNight = true;
  g.infectionRateIndex = 6;
  const after = endTurnWith(g, [], [epidemic(1), city('moscow')]);
  assert.equal(after.infectionRateIndex, 6);
  const h = calm(['scientist', 'medic']);
  h.infectionRateIndex = 3;
  const flipped = endTurnWith(h, ['tokyo', 'seoul', 'osaka']);
  assert.equal(flipped.infectionDiscard.length, 9 + 3, 'rate index 3 flips three cards');
});

test('an outbreak chain spreads once per city and never re-triggers a city already in the chain', () => {
  const g = calm(['scientist', 'medic']);
  for (const c of ['paris', 'london', 'essen'] as const) g.cities[c].cubes.blue = 3;
  g.cubeSupply.blue = 15;
  const after = endTurnWith(g, ['paris', 'sydney']);
  assert.equal(after.outbreaks, 3);
  assert.deepEqual(
    Object.fromEntries((['paris', 'london', 'essen', 'madrid', 'milan', 'algiers', 'newYork', 'stPetersburg'] as const).map((c) => [c, after.cities[c].cubes.blue])),
    { paris: 3, london: 3, essen: 3, madrid: 2, milan: 2, algiers: 1, newYork: 1, stPetersburg: 1 },
  );
  assert.equal(after.cubeSupply.blue, 15 - 7);
  assert.deepEqual(after.outbreakChain, []);
});

test('each outbreak cube is the outbreaking colour even when it lands in a city of another colour', () => {
  const g = calm(['scientist', 'medic']);
  g.cities.madrid.cubes.blue = 3;
  g.cubeSupply.blue = 21;
  const after = endTurnWith(g, ['madrid', 'sydney']);
  assert.equal(after.cities.saoPaulo.cubes.blue, 1);
  assert.equal(after.cities.saoPaulo.cubes.yellow, 0);
  assert.equal(after.cities.algiers.cubes.blue, 1);
});

test('the eighth outbreak loses the game', () => {
  const g = calm(['scientist', 'medic']);
  g.outbreaks = 7;
  g.cities.paris.cubes.blue = 3;
  g.cubeSupply.blue = 21;
  const after = endTurnWith(g, ['paris', 'sydney']);
  assert.equal(after.status, 'lost');
  assert.equal(after.endReason, 'outbreaks');
  assert.equal(after.outbreaks, 8);
  assert.deepEqual(legalActions(after, 'p1'), []);
  refuse(after, 'p1', { t: 'drive', to: 'chicago' }, 'over');
});

test('running out of cubes of a colour loses the game', () => {
  const g = calm(['scientist', 'medic']);
  g.cubeSupply.red = 0;
  for (const c of ['seoul', 'beijing'] as const) g.cities[c].cubes.red = 0;
  const after = endTurnWith(g, ['seoul', 'sydney']);
  assert.equal(after.status, 'lost');
  assert.equal(after.endReason, 'cubes');
});

test('an outbreak that needs a cube from an empty supply loses', () => {
  const g = calm(['scientist', 'medic']);
  g.cities.paris.cubes.blue = 3;
  g.cubeSupply.blue = 1;
  const after = endTurnWith(g, ['paris', 'sydney']);
  assert.equal(after.status, 'lost');
  assert.equal(after.endReason, 'cubes');
});

test('fewer than two player cards at the draw step loses the game', () => {
  for (const left of [0, 1]) {
    const g = calm(['scientist', 'medic']);
    g.playerDeck = g.playerDeck.slice(0, left);
    const after = act(g, 'p1', { t: 'endActions' });
    assert.equal(after.status, 'lost');
    assert.equal(after.endReason, 'playerDeck');
  }
  const exact = calm(['scientist', 'medic']);
  exact.playerDeck = [city('moscow'), city('baghdad')];
  const after = act(exact, 'p1', { t: 'endActions' });
  assert.equal(after.status, 'playing', 'exactly two cards is still a legal draw');
  assert.equal(after.playerDeck.length, 0);
  assert.equal(act(after, 'p2', { t: 'endActions' }).endReason, 'playerDeck');
});

test('curing the fourth disease wins immediately, mid-turn', () => {
  const g = calm(['researcher', 'medic']);
  g.cures.yellow = 'cured';
  g.cures.black = 'cured';
  g.cures.red = 'eradicated';
  const hand = ['sanFrancisco', 'chicago', 'montreal', 'newYork', 'washington'] as const;
  who(g, 'p1').hand = hand.map((c) => city(c));
  g.cities.paris.cubes.blue = 1;
  const after = act(g, 'p1', { t: 'cure', disease: 'blue', cards: [...hand] });
  assert.equal(after.status, 'won');
  assert.equal(after.turn.phase, 'ended');
  assert.deepEqual(legalActions(after, 'p1'), []);
});

test('three cures is not a win', () => {
  const g = calm(['researcher', 'medic']);
  g.cures.yellow = 'cured';
  g.cures.black = 'cured';
  const hand = ['sanFrancisco', 'chicago', 'montreal', 'newYork', 'washington'] as const;
  who(g, 'p1').hand = hand.map((c) => city(c));
  assert.equal(act(g, 'p1', { t: 'cure', disease: 'blue', cards: [...hand] }).status, 'playing');
});

test('drawing past the hand limit forces a discard after epidemics and before infection', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p1').hand = ['paris', 'london', 'madrid', 'essen', 'milan', 'tokyo', 'seoul'].map((c) => city(c as CityId));
  g.oneQuietNight = false;
  const s1 = endTurnWith(g, ['osaka', 'sydney'], [epidemic(1), city('moscow')]);
  assert.deepEqual(s1.pending, { t: 'discardForLimit', player: 'p1' });
  assert.equal(s1.infectionRateIndex, 1, 'the epidemic already resolved');
  assert.equal(who(s1, 'p1').hand.length, 8);
  assert.equal(s1.turn.phase, 'draw', 'infection waits for the discard');
  const s2 = act(s1, 'p1', { t: 'discard', card: city('seoul') });
  assert.equal(s2.pending, null);
  assert.equal(s2.turn.player, 'p2');
  assert.equal(who(s2, 'p1').hand.length, 7);
  refuse(s1, 'p2', { t: 'discard', card: city('paris') });
  refuse(s1, 'p1', { t: 'discard', card: city('sydney') }, 'do not hold');
});

test('two cards over the limit take two discards', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p1').hand = ['paris', 'london', 'madrid', 'essen', 'milan', 'tokyo', 'seoul'].map((c) => city(c as CityId));
  const s1 = endTurnWith(g, ['osaka', 'sydney']);
  assert.equal(who(s1, 'p1').hand.length, 9);
  const s2 = act(s1, 'p1', { t: 'discard', card: city('paris') });
  assert.equal(s2.pending?.t, 'discardForLimit');
  const s3 = act(s2, 'p1', { t: 'discard', card: city('london') });
  assert.equal(s3.pending, null);
  assert.equal(s3.turn.player, 'p2');
});

test('an event card can be played instead of discarding', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p1').hand = ['paris', 'london', 'madrid', 'essen', 'milan', 'tokyo'].map((c) => city(c as CityId));
  who(g, 'p1').hand.push(ev('oneQuietNight'));
  const s1 = endTurnWith(g, ['osaka', 'sydney']);
  assert.equal(s1.pending?.t, 'discardForLimit');
  const s2 = act(s1, 'p1', { t: 'playEvent', event: 'oneQuietNight', owner: 'p1' });
  assert.equal(who(s2, 'p1').hand.length, 8, 'still over: playing one event fixes only one card');
  assert.equal(s2.pending?.t, 'discardForLimit');
  const s3 = act(s2, 'p1', { t: 'discard', card: city('paris') });
  assert.equal(s3.pending, null);
});

test('an event window opens before each infection card only when someone holds a playable event', () => {
  const quiet = calm(['scientist', 'medic']);
  assert.equal(endTurnWith(quiet, ['osaka', 'sydney']).pending, null, 'no events held, no window');
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [ev('airlift')];
  const w1 = endTurnWith(g, ['osaka', 'sydney']);
  assert.deepEqual(w1.pending, { t: 'eventWindow', reason: 'infectCard' });
  assert.equal(w1.cities.osaka.cubes.red, 0, 'nothing flipped yet');
  const w2 = act(w1, 'p1', { t: 'proceed' });
  assert.deepEqual(w2.pending, { t: 'eventWindow', reason: 'infectCard' });
  assert.equal(w2.cities.osaka.cubes.red, 1);
  assert.equal(w2.cities.sydney.cubes.red, 0);
  const done = act(w2, 'p2', { t: 'proceed' });
  assert.equal(done.pending, null);
  assert.equal(done.cities.sydney.cubes.red, 1);
  assert.equal(done.turn.player, 'p2');
});

test('an unplayable event does not open a window', () => {
  const g = calm(['scientist', 'medic']);
  g.infectionDiscard = [];
  who(g, 'p2').hand = [ev('resilientPopulation')];
  const w = endTurnWith(g, ['osaka', 'sydney']);
  assert.deepEqual(w.pending, { t: 'eventWindow', reason: 'infectCard' }, 'the second flip sees one card in the discard');
  assert.equal(w.cities.osaka.cubes.red, 1, 'the first flip went through unannounced');
});

test('p7: no event may be played inside an epidemic or before an outbreak; the base game pauses only between cards', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [ev('oneQuietNight')];
  g.oneQuietNight = true;
  g.cities.paris.cubes.blue = 3;
  g.cubeSupply.blue = 21;
  g.infectionDeck = g.infectionDeck.filter((c) => c !== 'paris');
  g.infectionDeck.push('paris');
  const after = endTurnWith(g, [], [epidemic(1), city('moscow')]);
  assert.equal(after.pending, null, 'the epidemic, its outbreak and Intensify resolved without a pause');
  assert.equal(after.outbreaks, 1);
  assert.equal(after.cities.london.cubes.blue, 1);
  assert.equal(after.turn.player, 'p2');
});

test('Resilient Population, and only it, may be played between an epidemic Infect and Intensify', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [ev('resilientPopulation'), ev('airlift')];
  g.oneQuietNight = true;
  g.infectionDeck = g.infectionDeck.filter((c) => c !== 'tokyo');
  g.infectionDiscard = g.infectionDiscard.filter((c) => c !== 'tokyo');
  g.infectionDeck.push('tokyo');
  const w = endTurnWith(g, [], [epidemic(1), city('moscow')]);
  assert.deepEqual(w.pending, { t: 'eventWindow', reason: 'epidemicInfect' });
  assert.equal(w.cities.tokyo.cubes.red, 3, 'Infect already happened');
  assert.equal(w.infectionDiscard.at(-1), 'tokyo', 'Intensify has not reshuffled the discard');
  refuse(w, 'p2', { t: 'playEvent', event: 'airlift', owner: 'p2', args: { pawn: 'p2', to: 'lima' } }, 'Resilient Population');
  assert.deepEqual([...new Set(legalActions(w, 'p2').map((o) => o.action.t === 'playEvent' ? o.action.event : o.action.t))].sort(), ['proceed', 'resilientPopulation']);
  const done = act(w, 'p2', { t: 'playEvent', event: 'resilientPopulation', owner: 'p2', args: { city: 'tokyo' } });
  assert.equal(done.pending, null);
  assert.equal(done.infectionDeck.includes('tokyo'), false, 'removed before Intensify reshuffled it');
  assert.deepEqual(done.removedFromGame.filter((c) => c.kind === 'city'), [city('tokyo')]);
});

test('with two epidemics drawn together, events may be played after the first resolves and not before', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [ev('airlift')];
  g.oneQuietNight = true;
  g.infectionDeck = g.infectionDeck.filter((c) => c !== 'tokyo' && c !== 'milan');
  g.infectionDeck.push('milan', 'tokyo');
  const w = endTurnWith(g, [], [epidemic(1), epidemic(2)]);
  assert.deepEqual(w.pending, { t: 'eventWindow', reason: 'epidemicInfect' });
  assert.equal(w.infectionRateIndex, 1, 'the first epidemic is fully resolved');
  assert.equal(w.cities.tokyo.cubes.red, 3);
  assert.equal(w.cities.milan.cubes.blue, 0, 'the second has not started');
  const done = act(w, 'p1', { t: 'proceed' });
  assert.equal(done.infectionRateIndex, 2);
  assert.equal(done.cities.milan.cubes.blue, 3);
});

test('during an open window or any pending decision only its responses are legal', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [ev('oneQuietNight')];
  const w = endTurnWith(g, ['osaka', 'sydney']);
  refuse(w, 'p1', { t: 'drive', to: 'chicago' });
  refuse(w, 'p1', { t: 'endActions' });
  const kinds = new Set(legalActions(w, 'p2').map((o) => o.action.t));
  assert.deepEqual([...kinds].sort(), ['playEvent', 'proceed']);
  assert.deepEqual([...new Set(legalActions(w, 'p1').map((o) => o.action.t))], ['proceed']);
});

test('conservation holds through whole turns of a real seeded game', () => {
  let g = mk(['scientist', 'medic'], 5);
  for (let i = 0; i < 6; i++) {
    g = pass(act(g, g.turn.player, { t: 'endActions' }));
    assert.deepEqual(invariants(g), []);
    if (g.status !== 'playing') break;
  }
});
