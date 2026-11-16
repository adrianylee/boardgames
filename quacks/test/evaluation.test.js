import test from 'node:test';
import assert from 'node:assert/strict';
import { drawToken, resolveDecision, stopBrewing } from '../src/game/engine.ts';
import { matchView } from '../src/game/view.ts';
import { pullStats } from '../src/game/stats.ts';
import { cleanBrew, newGame, playOut, seededRandom, setBag, toBrew, zero } from './helpers.js';

const brewing = (n, overrides) => cleanBrew(n, overrides);
function brewAll(game, bags) {
  game.players.forEach((p, i) => {
    setBag(game, p, bags[i]);
    for (let k = 0; k < bags[i].length && p.status === 'brewing' && !p.exploded && !p.stopped; k++) drawToken(game, p, zero);
    if (p.status === 'brewing' && !p.exploded && !p.stopped) stopBrewing(game, p, zero);
  });
}

test('ghost set 1 rewards by ghost count', () => {
  const game = brewing(2, { books: { purple: 1 } });
  const [a] = game.players;
  brewAll(game, [[['purple', 1], ['purple', 1]], [['orange', 1]]]);
  // two ghosts: 1 VP + 1 ruby (plus space score)
  assert.ok(a.rubies >= 2);
});

test('ghost set 3 scores by the money value under each ghost', () => {
  const game = brewing(2, { books: { purple: 3 } });
  const [a, b] = game.players;
  a.droplet = 9;
  b.droplet = 30;
  brewAll(game, [[['purple', 1], ['purple', 1]], [['orange', 1]]]);
  // ghosts on spaces 10 and 11 → money 10 and 11 → 1 VP each; final space 12 → 2 VP
  assert.equal(a.vp, 2 + 2);
});

test('spider set 1 gives rubies for spiders among the final two', () => {
  const game = brewing(2, { books: { green: 1 } });
  const [a] = game.players;
  brewAll(game, [[['green', 1], ['orange', 1], ['green', 1]], [['orange', 1]]]);
  // only the last green is in the final two; space 4 is not a ruby space
  assert.equal(a.rubies, 1 + 1);
});

test('moths (2 players): equal count moves the droplet, more also gives a ruby', () => {
  const game = brewing(2, { books: { black: 0 } });
  const [a, b] = game.players;
  brewAll(game, [[['black', 1], ['black', 1]], [['black', 1]]]);
  assert.equal(a.droplet, 1);
  assert.equal(b.droplet, 0);
  assert.equal(a.rubies, 2);
});

test('moths (3+ players) compare against both neighbours', () => {
  const game = brewing(3, { books: { black: 0 } });
  const [a, b, c] = game.players;
  brewAll(game, [[['black', 1], ['black', 1]], [['black', 1]], [['orange', 1]]]);
  assert.equal(a.droplet, 1);
  assert.equal(a.rubies, 2);
  assert.equal(b.droplet, 1);
  assert.equal(b.rubies, 1);
  assert.equal(c.droplet, 0);
});

test('view hides other bags and private choices', () => {
  const game = brewing(2, { books: { blue: 1 } });
  const [a] = game.players;
  setBag(game, a, [['blue', 1], ['orange', 1]]);
  drawToken(game, a, zero);
  const theirs = matchView(game, 'p2');
  assert.equal(theirs.me.queue.length, 0);
  assert.equal(theirs.players[0].bagCount, 0);
  assert.equal(JSON.stringify(theirs.players[0]).includes('"tokens"'), false);
  const mine = matchView(game, 'p1');
  assert.equal(mine.me.queue[0].kind, 'skull1');
});

test('pull odds are exact for a simple bag', () => {
  const stats = pullStats([{ color: 'white', value: 3, count: 1 }, { color: 'white', value: 1, count: 1 }, { color: 'orange', value: 1, count: 2 }], 5, 7, 4);
  assert.equal(stats.explodeNext, 1 / 4);
  // safe first draws: w1, o, o. after w1 (room 1) w3 explodes; after an orange w3 explodes.
  // P(safe twice) = (1/4)(2/3) + (2/4)(2/3) = 1/2 → within two = 1/2
  assert.equal(Number(stats.explodeWithinTwo.toFixed(6)), 0.5);
  assert.equal(stats.whiteNext, 0.5);
});

test('fortune choice cards wait for each brewer', () => {
  const game = newGame(2, { alchemists: true });
  game.deck = ['choices'];
  for (const p of game.players) resolveDecision(game, p, p.queue[0].id, game.patients[0], zero);
  assert.equal(game.phase, 'fortune');
  assert.equal(game.players[0].queue[0].card, 'choices');
  resolveDecision(game, game.players[0], game.players[0].queue[0].id, 'rubies', zero);
  assert.equal(game.phase, 'fortune');
  resolveDecision(game, game.players[1], game.players[1].queue[0].id, 'black:1', zero);
  assert.equal(game.phase, 'brew');
  assert.ok(game.players[1].bag.some(t => t.color === 'black'));
});

for (const n of [2, 3, 4, 5, 6, 8]) {
  test(`random full games finish cleanly with ${n} players across settings`, () => {
    const variants = [
      {},
      { books: { blue: 2, red: 2, yellow: 3, green: 2, purple: 2, black: 0, loco: 'A' }, overflow: true },
      { books: { blue: 3, red: 3, yellow: 2, green: 3, purple: 3, black: 5, loco: 'B' }, witches: true, cauldronSide: 'tubes' },
      { books: { blue: 4, red: 4, yellow: 4, green: 4, purple: 4, black: 6, loco: 'D' }, alchemists: true },
      { books: { blue: 5, red: 5, yellow: 5, green: 5, purple: 5, black: 5, loco: 'E' }, witches: true, alchemists: true, overflow: true },
      { books: { blue: 6, red: 6, yellow: 6, green: 6, purple: 6, black: 6, loco: 'F' }, witches: true, overflow: true, cauldronSide: 'tubes' },
      { books: { blue: 1, red: 1, yellow: 1, green: 1, purple: 1, black: 0, loco: 'C' }, alchemists: true, witches: true },
    ];
    variants.forEach((variant, index) => {
      for (let seed = 1; seed <= 4; seed++) {
        const rng = seededRandom(seed * 101 + index * 7 + n);
        const game = newGame(n, variant, rng);
        playOut(game, rng);
        assert.equal(game.phase, 'finished');
        assert.ok(game.winners.length >= 1);
        for (const p of game.players) {
          assert.ok(p.vp >= 0 && Number.isFinite(p.vp));
          assert.ok(p.rubies >= 0);
          const tokens = p.bag.length + p.carry.length + p.redSaved.length + p.cauldron.length + p.overflow.length;
          assert.ok(tokens >= 5, `${p.id} kept a playable bag`);
          assert.equal(p.queue.length, 0);
        }
        for (const [k, v] of Object.entries(game.supply)) assert.ok(v >= 0, `supply ${k} non-negative`);
        matchView(game, 'p1');
      }
    });
  });
}

const effects = (game, effect) => game.events.filter(event => event.kind === 'effect' && event.fx.effect === effect);

test('spiders announce who triggered them and what they gave', () => {
  const game = brewing(2, { books: { green: 1 } });
  const [a, b] = game.players;
  brewAll(game, [[['green', 1], ['orange', 1], ['green', 1]], [['orange', 1]]]);
  const events = effects(game, 'spider');
  assert.equal(events.length, 1);
  assert.equal(events[0].playerId, a.id);
  assert.deepEqual(events[0].fx.tokens, [{ color: 'green', value: 1 }]);
  assert.equal(events[0].fx.reward.rubies, 1);
  assert.equal(events.some(event => event.playerId === b.id), false);
});

test('spider choices are announced once pending and again with the result', () => {
  const game = brewing(2, { books: { green: 2 } });
  const [a] = game.players;
  brewAll(game, [[['green', 1]], [['orange', 1]]]);
  assert.equal(effects(game, 'spider')[0].fx.reward, null);
  resolveDecision(game, a, a.queue[0].id, 'orange:1', zero);
  const events = effects(game, 'spider');
  assert.equal(events.length, 2);
  assert.deepEqual(events[1].fx.reward.tokens, [{ color: 'orange', value: 1 }]);
});

test('ghosts and moths are announced to the whole table with their neighbours', () => {
  const game = brewing(3, { books: { purple: 1, black: 0 } });
  const [a, b, c] = game.players;
  brewAll(game, [[['purple', 1], ['black', 1], ['black', 1]], [['black', 1]], [['orange', 1]]]);
  const ghost = effects(game, 'ghost');
  assert.equal(ghost.length, 1);
  assert.equal(ghost[0].fx.reward.vp, 1);
  const moths = effects(game, 'moth');
  assert.deepEqual(moths.map(event => event.playerId), [a.id, b.id]);
  const first = moths[0].fx;
  assert.deepEqual(first.versus, [{ playerId: b.id, count: 1, side: 'left' }, { playerId: c.id, count: 0, side: 'right' }]);
  assert.equal(first.reward.rubies, 1);
  assert.equal(first.reward.droplet, 1);
});

test('statistics are off unless the host turns them on', () => {
  const game = newGame(2);
  assert.equal(game.settings.stats, false);
  toBrew(game);
  assert.equal(matchView(game, game.players[0].id).me.stats, null);
  const on = newGame(2, { stats: true });
  toBrew(on);
  assert.notEqual(matchView(on, on.players[0].id).me.stats, null);
});
