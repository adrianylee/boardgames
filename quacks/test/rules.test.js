import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buy, drawToken, explosionLimit, resolveDecision, stopBrewing, useFlask, whiteTotal,
} from '../src/game/engine.ts';
import { END_SPACE, LAST_SPACE, TRACK, ratTailsBetween, supplyFor } from '../src/game/data.ts';
import { cleanBrew, newGame, setBag, toBrew, zero } from './helpers.js';

const brewing = (n = 2, overrides = {}) => cleanBrew(n, overrides);
const positions = p => p.cauldron.map(entry => entry.pos);

test('setup gives every brewer the starting bag, a ruby and a full flask', () => {
  const game = newGame(4);
  for (const p of game.players) {
    assert.ok(p.bag.length >= 9);
    assert.equal(p.bag.filter(t => t.color === 'white').reduce((s, t) => s + t.value, 0), 4 + 4 + 3);
  }
  const fresh = cleanBrew(3);
  for (const p of fresh.players) assert.equal(p.rubies, 1);
});

test('supply scales above five players', () => {
  assert.equal(supplyFor(5)['orange:1'], 20);
  assert.equal(supplyFor(6)['orange:1'], 24);
  assert.equal(supplyFor(8)['orange:1'], 32);
  assert.equal(supplyFor(8)['black:1'], Math.ceil(18 * 8 / 5));
  assert.equal(supplyFor(3)['orange:1'], 20);
});

test('tokens move by their value from the previous token', () => {
  const game = brewing();
  const [p] = game.players;
  setBag(game, p, [['orange', 1], ['white', 2], ['green', 4]]);
  drawToken(game, p, zero); drawToken(game, p, zero); drawToken(game, p, zero);
  assert.deepEqual(positions(p), [1, 3, 7]);
});

test('the first token starts from droplet plus rat bonus', () => {
  const game = brewing();
  const [p] = game.players;
  p.droplet = 2; p.ratBonus = 3;
  setBag(game, p, [['orange', 1]]);
  drawToken(game, p, zero);
  assert.deepEqual(positions(p), [6]);
});

test('whites above 7 explode; exactly 7 is safe', () => {
  const game = brewing();
  const [p] = game.players;
  setBag(game, p, [['white', 3], ['white', 2], ['white', 2], ['white', 1], ['orange', 1]]);
  drawToken(game, p, zero); drawToken(game, p, zero); drawToken(game, p, zero);
  assert.equal(whiteTotal(p), 7);
  assert.equal(p.exploded, false);
  drawToken(game, p, zero);
  assert.equal(p.exploded, true);
  assert.throws(() => drawToken(game, p, zero));
});

test('flask returns the boomberry just placed but not one that exploded you', () => {
  const game = brewing();
  const [p] = game.players;
  setBag(game, p, [['white', 3], ['white', 3], ['white', 3]]);
  drawToken(game, p, zero);
  useFlask(game, p);
  assert.equal(p.flask, false);
  assert.equal(p.cauldron.length, 0);
  assert.equal(p.bag.length, 3);
  p.flask = true;
  drawToken(game, p, zero); drawToken(game, p, zero); drawToken(game, p, zero);
  assert.equal(p.exploded, true);
  assert.throws(() => useFlask(game, p));
});

test('flask is unavailable after another draw', () => {
  const game = brewing();
  const [p] = game.players;
  setBag(game, p, [['white', 1], ['orange', 1]]);
  drawToken(game, p, zero); drawToken(game, p, zero);
  assert.throws(() => useFlask(game, p));
});

test('mandrake set 3 raises the explosion limit to 8 then 9', () => {
  const game = brewing(2, { books: { yellow: 3 } });
  const [p] = game.players;
  assert.equal(explosionLimit(game, p), 7);
  setBag(game, p, [['yellow', 1], ['yellow', 1], ['yellow', 1]]);
  drawToken(game, p, zero);
  assert.equal(explosionLimit(game, p), 8);
  drawToken(game, p, zero);
  assert.equal(explosionLimit(game, p), 8);
  drawToken(game, p, zero);
  assert.equal(explosionLimit(game, p), 9);
});

test('toadstool set 1 moves extra for pumpkins already in the cauldron', () => {
  const game = brewing(2, { books: { red: 1 } });
  const [p] = game.players;
  setBag(game, p, [['red', 1], ['orange', 1], ['red', 1], ['orange', 1], ['orange', 1], ['red', 1]]);
  for (let i = 0; i < 6; i++) drawToken(game, p, zero);
  // red alone: 1; orange: +1 → 2; red with 1 orange: 1+1 → 4; oranges → 5, 6; red with 3 oranges: 1+2 → 9
  assert.deepEqual(positions(p), [1, 2, 4, 5, 6, 9]);
});

test('toadstool set 3 adds the previous white value', () => {
  const game = brewing(2, { books: { red: 3 } });
  const [p] = game.players;
  setBag(game, p, [['white', 2], ['red', 1]]);
  drawToken(game, p, zero); drawToken(game, p, zero);
  assert.deepEqual(positions(p), [2, 5]);
});

test('toadstool set 4 makes white 1s move 2 without changing explosions', () => {
  const game = brewing(2, { books: { red: 4 } });
  const [p] = game.players;
  setBag(game, p, [['white', 1], ['red', 1], ['white', 1]]);
  for (let i = 0; i < 3; i++) drawToken(game, p, zero);
  assert.deepEqual(positions(p), [1, 2, 4]);
  assert.equal(whiteTotal(p), 2);
});

test('toadstool set 5 moves as the highest toadstool drawn this round', () => {
  const game = brewing(2, { books: { red: 5 } });
  const [p] = game.players;
  setBag(game, p, [['red', 4], ['red', 1]]);
  drawToken(game, p, zero); drawToken(game, p, zero);
  assert.deepEqual(positions(p), [4, 8]);
});

test('toadstool set 2 is set aside and may be placed as the final token after stopping', () => {
  const game = brewing(2, { books: { red: 2 } });
  const [p] = game.players;
  setBag(game, p, [['orange', 1], ['red', 2], ['orange', 1]]);
  drawToken(game, p, zero); drawToken(game, p, zero);
  assert.equal(p.cauldron.length, 1);
  assert.equal(p.redAside.length, 1);
  stopBrewing(game, p, zero);
  assert.equal(p.queue[0].kind, 'red2');
  resolveDecision(game, p, p.queue[0].id, 'place', zero);
  assert.deepEqual(positions(p), [1, 3]);
  assert.equal(p.status, 'done');
});

test('toadstool set 6 draws a held token that is forced in at the end', () => {
  const game = brewing(2, { books: { red: 6 } });
  const [p] = game.players;
  setBag(game, p, [['red', 1], ['orange', 1]]);
  drawToken(game, p, zero);
  assert.equal(p.held.length, 1);
  stopBrewing(game, p, zero);
  assert.deepEqual(positions(p), [1, 2]);
});

test('mandrake set 2 doubles the next token', () => {
  const game = brewing(2, { books: { yellow: 2 } });
  const [p] = game.players;
  setBag(game, p, [['yellow', 1], ['green', 2], ['orange', 1]]);
  for (let i = 0; i < 3; i++) drawToken(game, p, zero);
  assert.deepEqual(positions(p), [1, 5, 6]);
});

test('mandrake set 4 adds +1/+2/+3 for the first three mandrakes', () => {
  const game = brewing(2, { books: { yellow: 4 } });
  const [p] = game.players;
  setBag(game, p, [['yellow', 1], ['yellow', 1], ['yellow', 1], ['yellow', 1]]);
  for (let i = 0; i < 4; i++) drawToken(game, p, zero);
  assert.deepEqual(positions(p), [2, 5, 9, 10]);
});

test('mandrake set 1 can return the previous boomberry', () => {
  const game = brewing(2, { books: { yellow: 1 } });
  const [p] = game.players;
  setBag(game, p, [['white', 3], ['yellow', 1]]);
  drawToken(game, p, zero); drawToken(game, p, zero);
  assert.equal(p.queue[0].kind, 'mandrake1');
  resolveDecision(game, p, p.queue[0].id, 'yes', zero);
  assert.equal(whiteTotal(p), 0);
  assert.deepEqual(positions(p), [4]);
});

test('skull set 2 protects points and money but not the bonus die; windows do not stack', () => {
  const game = brewing(2, { books: { blue: 2 } });
  const [p] = game.players;
  setBag(game, p, [['blue', 4], ['blue', 2], ['white', 3], ['white', 3], ['white', 3]]);
  for (let i = 0; i < 5; i++) drawToken(game, p, zero);
  assert.equal(p.exploded, true);
  assert.equal(p.protectedExplosion, true);
  // blue 4 then blue 2 → window is max(3, 2) = 3, the third white is still covered
  const game2 = brewing(2, { books: { blue: 2 } });
  const [q] = game2.players;
  setBag(game2, q, [['blue', 1], ['white', 3], ['white', 3], ['white', 3]]);
  for (let i = 0; i < 4; i++) drawToken(game2, q, zero);
  assert.equal(q.exploded, true);
  assert.equal(q.protectedExplosion, false);
});

test('skull set 3 gives a ruby on a ruby space', () => {
  const game = brewing(2, { books: { blue: 3 } });
  const [p] = game.players;
  p.droplet = 4;
  setBag(game, p, [['blue', 1]]);
  const before = p.rubies;
  drawToken(game, p, zero);
  assert.equal(TRACK[5][2], 1);
  assert.equal(p.rubies, before + 1);
});

test('skull set 1 lets you place one of the drawn tokens', () => {
  const game = brewing(2, { books: { blue: 1 } });
  const [p] = game.players;
  setBag(game, p, [['blue', 2], ['orange', 1], ['white', 3]]);
  drawToken(game, p, zero);
  const decision = p.queue[0];
  assert.equal(decision.kind, 'skull1');
  assert.equal(decision.tokens.length, 2);
  resolveDecision(game, p, decision.id, String(decision.tokens.find(t => t.color === 'orange').id), zero);
  assert.deepEqual(positions(p), [2, 3]);
  assert.equal(p.bag.length, 1);
});

test('reaching the end of the cauldron stops brewing', () => {
  const game = brewing();
  const [p] = game.players;
  p.droplet = LAST_SPACE - 2;
  setBag(game, p, [['green', 4], ['orange', 1]]);
  drawToken(game, p, zero);
  assert.equal(p.cauldron[0].pos, LAST_SPACE);
  assert.equal(p.stopped, true);
});

test('overflow bowl collects extra tokens after the last space', () => {
  const game = brewing(2, { overflow: true });
  const [p] = game.players;
  p.droplet = LAST_SPACE - 2;
  setBag(game, p, [['green', 4], ['orange', 1], ['white', 3]]);
  drawToken(game, p, zero);
  assert.equal(p.stopped, false);
  drawToken(game, p, zero);
  assert.equal(p.overflow.length, 1);
});

function finishBrew(game, rng = zero) {
  for (const p of game.players) if (p.status === 'brewing' && !p.stopped && !p.exploded) {
    if (!p.cauldron.length) { setBag(game, p, [['orange', 1], ...p.bag.map(t => [t.color, t.value])]); drawToken(game, p, rng); }
    if (p.status === 'brewing' && !p.stopped && !p.exploded) stopBrewing(game, p, rng);
  }
}

test('bonus die goes to every tied furthest non-exploded brewer', () => {
  const game = brewing(3);
  const [a, b, c] = game.players;
  for (const p of [a, b, c]) setBag(game, p, [['orange', 1]]);
  c.droplet = 0; a.droplet = 3; b.droplet = 3;
  finishBrew(game);
  const rollers = game.rolls.map(roll => roll.playerId).sort();
  assert.deepEqual(rollers, ['p1', 'p2']);
});

test('exploded brewers choose points or shopping', () => {
  const game = brewing(2);
  const [a, b] = game.players;
  setBag(game, a, [['white', 3], ['white', 3], ['white', 3]]);
  for (let i = 0; i < 3; i++) drawToken(game, a, zero);
  assert.equal(a.exploded, true);
  setBag(game, b, [['orange', 1]]);
  drawToken(game, b, zero); if (b.status === 'brewing') stopBrewing(game, b, zero);
  assert.equal(game.phase, 'evaluate');
  assert.equal(game.stage, 'score');
  const vpBefore = a.vp;
  resolveDecision(game, a, a.queue[0].id, 'vp', zero);
  assert.equal(a.vp, vpBefore + TRACK[a.finalSpace][1]);
  assert.equal(a.money, 0);
});

test('scoring gives points and money for the space after the last token', () => {
  const game = brewing(2);
  const [a, b] = game.players;
  setBag(game, a, [['green', 4], ['green', 4], ['green', 4]]);
  for (let i = 0; i < 3; i++) drawToken(game, a, zero);
  if (a.status === 'brewing') stopBrewing(game, a, zero);
  setBag(game, b, [['orange', 1]]);
  drawToken(game, b, zero); if (b.status === 'brewing') stopBrewing(game, b, zero);
  assert.equal(a.finalSpace, 13);
  assert.equal(game.phase, 'shop');
  assert.equal(a.money, TRACK[13][0]);
});

test('shopping: up to two tokens of different colors within budget, no mandrakes in round 1', () => {
  const game = brewing(2);
  const [a, b] = game.players;
  for (const p of [a, b]) { setBag(game, p, [['green', 4], ['green', 4], ['green', 4]]); for (let i = 0; i < 3; i++) drawToken(game, p, zero); if (p.status === 'brewing') stopBrewing(game, p, zero); }
  const shopper = game.players.find(p => p.id === game.shopOrder[0]);
  assert.throws(() => buy(game, shopper, { items: [{ color: 'green', value: 1 }, { color: 'green', value: 2 }] }, zero), /different colors/);
  assert.throws(() => buy(game, shopper, { items: [{ color: 'yellow', value: 1 }] }, zero), /not for sale/);
  assert.throws(() => buy(game, shopper, { items: [{ color: 'blue', value: 4 }] }, zero), /afford/);
  const stock = game.supply['green:1'];
  buy(game, shopper, { items: [{ color: 'green', value: 1 }, { color: 'orange', value: 1 }] }, zero);
  assert.equal(game.supply['green:1'], stock - 1);
});

test('rat tails count spaces between a brewer and the leader', () => {
  assert.equal(ratTailsBetween(16, 21), 2);
  assert.equal(ratTailsBetween(0, 0), 0);
  assert.ok(ratTailsBetween(0, 20) > ratTailsBetween(10, 20));
});

test('end space values match the printed board', () => {
  assert.deepEqual(TRACK[END_SPACE], [35, 15, 0]);
  assert.deepEqual(TRACK[LAST_SPACE], [33, 14, 1]);
  assert.equal(TRACK.length, 54);
});

test('room settings default to hidden pull statistics', async () => {
  const { defaultRoomSettings, readSettings } = await import('../src/worker/game-commands.ts');
  assert.equal(defaultRoomSettings().stats, false);
  assert.equal(readSettings({}).stats, false);
  assert.equal(readSettings({ stats: true }).stats, true);
});
