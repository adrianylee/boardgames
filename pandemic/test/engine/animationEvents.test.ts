// The event data the animation director groups by: epidemic steps, infection flips, moves, shares, cures, game end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, reduce } from '../../src/engine/api.ts';
import type { GameConfig, GameEvent } from '../../src/engine/types.ts';
import { act, calm, city, endTurnWith, pass, who } from './helpers.ts';

const tagged = (events: GameEvent[], tag: string) => events.filter((e) => e.tag === tag).map((e) => e.data!);

test('two epidemics drawn together are two groups of increase, infect, intensify, numbered by ordinal', () => {
  const g = createGame({ mode: 'base', seed: 3, difficulty: 'standard', players: [{ id: 'p1', name: 'A', role: 'scientist' }, { id: 'p2', name: 'B', role: 'medic' }], firstPlayer: 'seat' } as GameConfig);
  const eps = g.playerDeck.filter((c) => c.kind === 'epidemic');
  g.playerDeck = [eps[0]!, eps[1]!, ...g.playerDeck.filter((c) => c !== eps[0] && c !== eps[1])];
  const [nextBottom, bottom] = g.infectionDeck.slice(-2);
  const res = reduce(g, 'p1', { t: 'endActions' });
  assert.ok(res.ok);
  const s = pass(res.state);
  const ep = tagged(s.log.slice(g.log.length), 'epidemic');
  assert.deepEqual(ep.map((d) => [d.ordinal, d.step]), [[1, 'increase'], [1, 'infect'], [1, 'intensify'], [2, 'increase'], [2, 'infect'], [2, 'intensify']]);
  assert.ok(ep.every((d) => d.of === 5));
  assert.equal(ep[1]!.city, bottom, 'the first Infect step names the bottom infection card');
  assert.equal(ep[4]!.city, nextBottom, 'Intensify put the first card on top, so the second epidemic draws the next bottom card');
  assert.deepEqual([ep[0]!.rate, ep[0]!.rateIndex, ep[3]!.rate, ep[3]!.rateIndex], [2, 1, 2, 2]);
  assert.deepEqual([ep[0]!.city, ep[0]!.cards, ep[1]!.cards, ep[2]!.city], [null, null, null, null]);
  assert.equal(ep[2]!.cards, 10, '9 setup cards plus the epidemic card');
  assert.equal(ep[5]!.cards, 1, 'only the second epidemic card is reshuffled');
});

test('each infection flip says where it falls in its Infect Cities step', () => {
  const g = calm(['scientist', 'medic']);
  const start = g.log.length;
  const s = endTurnWith(g, ['lima', 'bogota']);
  assert.deepEqual(tagged(s.log.slice(start), 'infect').map((d) => [d.city, d.index, d.of, d.source]), [['lima', 1, 2, 'infect'], ['bogota', 2, 2, 'infect']]);
  assert.deepEqual(tagged(g.log, 'infect').map((d) => [d.index, d.of]), [1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => [i, 9]), 'setup flips are 1 to 9 of 9');
});

test('a share names both players and who asked', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [city('atlanta')];
  const s = act(act(g, 'p1', { t: 'share', city: 'atlanta', direction: 'take', other: 'p2' }), 'p2', { t: 'respond', accept: true });
  assert.deepEqual(tagged(s.log, 'share').at(-1), { from: 'p2', to: 'p1', city: 'atlanta', players: ['p2', 'p1'], by: 'p1' });
});

test('the fourth cure ends the game with a win reason', () => {
  const g = calm(['scientist', 'medic']);
  g.cures = { blue: 'cured', yellow: 'cured', black: 'cured', red: 'uncured' };
  who(g, 'p1').hand = ['tokyo', 'seoul', 'beijing', 'shanghai'].map((c) => city(c as never));
  const res = reduce(g, 'p1', { t: 'cure', disease: 'red', cards: ['tokyo', 'seoul', 'beijing', 'shanghai'] });
  assert.ok(res.ok);
  assert.deepEqual(res.events.map((e) => [e.tag, e.data]).filter(([t]) => t === 'cure' || t === 'win'), [
    ['cure', { player: 'p1', disease: 'red', cards: ['tokyo', 'seoul', 'beijing', 'shanghai'] }],
    ['win', { reason: 'cures' }],
  ]);
});

test('a loss names its reason', () => {
  const g = calm(['scientist', 'medic']);
  g.playerDeck = [city('lima')];
  const res = reduce(g, 'p1', { t: 'endActions' });
  assert.ok(res.ok);
  assert.deepEqual(tagged(res.events, 'lose'), [{ reason: 'playerDeck' }]);
});
