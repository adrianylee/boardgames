// Rules from the base rulebook (zm7101, 2015 printing) that no other test pins. Page numbers are the PDF's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NEIGHBORS } from '../../src/data/map.ts';
import { createGame } from '../../src/engine/api.ts';
import { POPULATION, mostPopulousHand } from '../../src/engine/population.ts';
import type { GameConfig, GameState, RoleId } from '../../src/engine/types.ts';
import { act, calm, city, endTurnWith, ev, refuse, who } from './helpers.ts';

const base = (seed: number, n: number, extra: object = {}): GameState =>
  createGame({ mode: 'base', seed, epidemics: 4, players: Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}` })), ...extra } as GameConfig);
const top = (g: GameState, id: string) => Math.max(0, ...who(g, id).hand.map((c) => (c.kind === 'city' ? POPULATION[c.city] : 0)));

test('p3 step 6: the player holding the most populous City card goes first', () => {
  const firsts = new Set<string>();
  for (let seed = 1; seed <= 40; seed++) {
    const g = base(seed, 2 + (seed % 3));
    const best = Math.max(...g.players.map((p) => top(g, p.id)));
    assert.equal(top(g, g.turn.player), best, `seed ${seed}`);
    assert.equal(g.log[0]!.data!.first, g.turn.player);
    firsts.add(g.turn.player);
  }
  assert.ok(firsts.size > 1, 'the first seat does not always start');
});

test('first player: a tie goes to the earlier seat, and firstPlayer: seat keeps seat order', () => {
  const p = (id: string, c: 'chicago' | 'lima') => ({ id, name: id, role: 'medic' as RoleId, city: 'atlanta' as const, hand: [city(c)], stored: null, lost: false, upgrades: [], scars: [], relationships: [] });
  assert.equal(POPULATION.chicago, POPULATION.lima);
  assert.equal(mostPopulousHand([p('a', 'lima'), p('b', 'chicago')]).id, 'a');
  for (let seed = 1; seed <= 10; seed++) assert.equal(base(seed, 3, { firstPlayer: 'seat' }).turn.player, 'p1');
  assert.throws(() => base(1, 2, { firstPlayer: 'youngest' }), /firstPlayer/);
});

test('p3 step 5: smaller piles go on the bottom of the player deck', () => {
  const g = base(3, 4);
  const sizes = [13, 12, 12, 12];
  let at = 0;
  for (const size of sizes) {
    assert.equal(g.playerDeck.slice(at, at + size).filter((c) => c.kind === 'epidemic').length, 1);
    at += size;
  }
  assert.equal(at, g.playerDeck.length, '45 cards after a 4-player deal: piles of 12, 11, 11, 11 plus one epidemic each, largest on top');
});

test('p8: the Quarantine Specialist does not affect cubes placed during setup', () => {
  let found = false;
  for (let seed = 1; seed <= 200 && !found; seed++) {
    const g = createGame({ mode: 'base', seed, epidemics: 4, players: [{ id: 'q', name: 'Q', role: 'quarantineSpecialist' }, { id: 'm', name: 'M', role: 'medic' }] });
    const guarded = ['atlanta', ...NEIGHBORS.atlanta] as const;
    const hit = g.infectionDiscard.find((c) => (guarded as readonly string[]).includes(c));
    if (!hit) continue;
    found = true;
    assert.ok(Object.values(g.cities[hit].cubes).some((n) => n > 0), `${hit} is next to the Quarantine Specialist and still got its setup cubes`);
  }
  assert.ok(found, 'some seed infects Atlanta or a neighbour at setup');
});

test('p8: the Dispatcher cannot use the Operations Expert move on her pawn', () => {
  const g = calm(['dispatcher', 'operationsExpert']);
  who(g, 'p1').hand = [city('paris')];
  refuse(g, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'tokyo', mode: 'ops' as never });
  refuse(g, 'p1', { t: 'opsMove', to: 'tokyo', discard: 'paris' }, 'cannot');
});

test('p8: the Contingency Planner stored event does not count against her hand limit; event cards in hand do', () => {
  const g = calm(['contingencyPlanner', 'scientist']);
  who(g, 'p1').stored = ev('airlift');
  who(g, 'p1').hand = ['paris', 'london', 'madrid', 'essen', 'milan'].map((c) => city(c as never));
  const ok = endTurnWith(g, ['osaka', 'sydney']);
  assert.equal(who(ok, 'p1').hand.length, 7);
  assert.notEqual(ok.pending?.t, 'discardForLimit', 'seven in hand plus one stored is within the limit');
  const h = calm(['scientist', 'medic']);
  who(h, 'p1').hand = [ev('forecast'), ...['paris', 'london', 'madrid', 'essen', 'milan'].map((c) => city(c as never))];
  assert.equal(endTurnWith(h, ['osaka', 'sydney']).pending?.t, 'discardForLimit', 'an event in hand is a player card');
});

test('p4: cubes of several cured diseases in one city take one Treat per colour', () => {
  const g = calm(['scientist', 'researcher']);
  g.cures.blue = 'cured';
  g.cures.red = 'cured';
  g.cities.atlanta.cubes.blue = 2;
  g.cities.atlanta.cubes.red = 3;
  const once = act(g, 'p1', { t: 'treat', disease: 'blue' });
  assert.deepEqual([once.cities.atlanta.cubes.blue, once.cities.atlanta.cubes.red], [0, 3]);
  const twice = act(once, 'p1', { t: 'treat', disease: 'red' });
  assert.equal(twice.cities.atlanta.cubes.red, 0);
  assert.equal(twice.turn.actionsLeft, 2);
});

test('p8: a cure may be discovered at any research station, whatever its colour', () => {
  const g = calm(['scientist', 'medic']);
  const reds = ['tokyo', 'seoul', 'beijing', 'shanghai'] as const;
  who(g, 'p1').hand = reds.map((c) => city(c));
  assert.equal(act(g, 'p1', { t: 'cure', disease: 'red', cards: [...reds] }).cures.red, 'eradicated');
});

test('p8: the Medic clears a cured disease when Airlifted on another player\'s turn', () => {
  const g = calm(['scientist', 'medic']);
  g.cures.yellow = 'cured';
  g.cities.lima.cubes.yellow = 2;
  who(g, 'p1').hand = [ev('airlift')];
  const ask = act(g, 'p1', { t: 'playEvent', event: 'airlift', owner: 'p1', args: { pawn: 'p2', to: 'lima' } });
  const done = act(ask, 'p2', { t: 'respond', accept: true });
  assert.equal(who(done, 'p2').city, 'lima');
  assert.equal(done.cities.lima.cubes.yellow, 0);
});

test('One Quiet Night played between infection cards skips the next Infect Cities step, not the rest of this one', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p2').hand = [ev('oneQuietNight')];
  const w = endTurnWith(g, ['osaka', 'sydney']);
  assert.deepEqual(w.pending, { t: 'eventWindow', reason: 'infectCard' });
  const flipped = act(w, 'p1', { t: 'proceed' });
  const played = act(flipped, 'p2', { t: 'playEvent', event: 'oneQuietNight', owner: 'p2' });
  assert.equal(played.cities.sydney.cubes.red, 1, 'the current step finishes');
  assert.equal(played.turn.player, 'p2');
  const skipped = endTurnWith(played, ['tokyo', 'seoul']);
  assert.equal(skipped.cities.tokyo.cubes.red, 0, "the next player's step is skipped");
});

test('p6: no replacement card is drawn for an Epidemic', () => {
  const g = calm(['scientist', 'medic']);
  g.oneQuietNight = true;
  const after = endTurnWith(g, [], [{ kind: 'epidemic', n: 9 }, city('moscow')]);
  assert.deepEqual(who(after, 'p1').hand, [city('moscow')]);
});
