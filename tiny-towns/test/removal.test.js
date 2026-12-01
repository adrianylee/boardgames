import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, removePlayer, getLegalActions, getPlayerView, assertInvariants, result } from '../src/engine.js';

const SUPPLY = ['farm', 'well', 'chapel', 'tavern', 'theater', 'factory'];
const start = (players, extra = {}) => createGame({ players, seed: 11, buildings: SUPPLY, ...extra });
const code = fn => { try { fn(); } catch (e) { return e.code; } return null; };
const name = (s, resource = 'wood') => applyAction(s, s.masterBuilder, { type: 'name', resource });
const firstEmpty = (s, id) => { for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (!s.players[id].grid[r][c]) return [r, c]; };
const place = (s, id) => applyAction(s, id, { type: 'place', cell: firstEmpty(s, id) });
const done = (s, id) => applyAction(s, id, { type: 'done' });
const turn = (s, id) => done(place(s, id), id);

// Plays every remaining player with cheap legal moves until the game ends.
function playOut(s, limit = 4000) {
  for (let i = 0; s.phase !== 'ended'; i++) {
    assert.ok(i < limit, 'game did not terminate');
    const id = s.order.find(o => getLegalActions(s, o).length);
    assert.ok(id, 'someone can act');
    const legal = getLegalActions(s, id);
    const action = legal.find(a => a.type === 'name') ?? legal.find(a => a.type === 'keepMonument') ?? legal.find(a => a.type === 'place')
      ?? legal.find(a => a.type === 'grovePlace') ?? legal.find(a => a.type === 'guildSkip') ?? legal.find(a => a.type === 'finishTown') ?? legal.find(a => a.type === 'done');
    s = applyAction(s, id, action);
    assertInvariants(s);
  }
  return s;
}

test('removing a player mid-placement stops them blocking the round and keeps their board', () => {
  let s = name(start(['a', 'b', 'c']));
  s = place(s, 'c');
  const board = JSON.stringify(s.players.c.grid);
  s = turn(s, 'a');
  s = turn(s, 'b');
  assert.equal(s.round, 1, 'the round waits for c');
  const after = removePlayer(s, 'c');
  assert.equal(after.round, 2, 'removing the last blocker ends the round');
  assert.equal(after.players.c.status, 'left');
  assert.equal(JSON.stringify(after.players.c.grid), board, 'their board stays as it was');
  assert.equal(after.masterBuilder, 'b');
  assert.deepEqual(getLegalActions(after, 'c'), []);
  assert.equal(getPlayerView(after, 'a').pending?.kind, undefined);
  assert.equal(code(() => applyAction(after, 'c', { type: 'done' })), 'PLAYER_LEFT');
  assert.equal(code(() => removePlayer(after, 'c')), 'PLAYER_LEFT');
  assert.equal(code(() => removePlayer(after, 'zed')), 'UNKNOWN_PLAYER');
  assertInvariants(after);
});

test('a left player is skipped as Master Builder for the rest of the game', () => {
  let s = removePlayer(start(['a', 'b', 'c']), 'b');
  const masters = [];
  for (let i = 0; i < 6 && s.phase !== 'ended'; i++) {
    masters.push(s.masterBuilder);
    s = name(s);
    for (const id of ['a', 'c']) s = turn(s, id);
  }
  assert.ok(masters.length >= 4);
  assert.ok(masters.every(m => m !== 'b'), masters.join());
  assert.deepEqual([...new Set(masters)].sort(), ['a', 'c']);
});

test('removing the Master Builder before they name hands the hammer on and gives them no turn', () => {
  const s = start(['a', 'b', 'c']);
  assert.equal(s.phase, 'name');
  const after = removePlayer(s, 'a');
  assert.equal(after.phase, 'name');
  assert.equal(after.masterBuilder, 'b');
  assert.equal(after.players.a.mbTurns, 0);
  assert.equal(after.players.b.mbTurns, 1);
  assert.deepEqual(getLegalActions(after, 'b').map(a => a.type), ['name', 'name', 'name', 'name', 'name']);
  assert.deepEqual(getLegalActions(after, 'a'), []);
  const end = playOut(after);
  assert.deepEqual(end.result.left, ['a']);
  assert.ok(!end.result.winners.includes('a'));
});

test('removing the Master Builder after they named keeps the named resource', () => {
  const s = name(start(['a', 'b', 'c']), 'brick');
  const after = removePlayer(s, 'a');
  assert.equal(after.phase, 'turns');
  assert.equal(after.named, 'brick');
  assert.equal(after.masterBuilder, 'a', 'the hammer moves at round end');
  let next = turn(turn(after, 'b'), 'c');
  assert.equal(next.round, 2);
  assert.equal(next.masterBuilder, 'b');
});

test('removing a player during a pending monument pick lets setup finish without them', () => {
  let s = start(['a', 'b', 'c'], { monuments: true });
  assert.equal(s.phase, 'setup');
  s = applyAction(s, 'a', { type: 'keepMonument', monument: s.players.a.monumentChoices[0] });
  s = applyAction(s, 'b', { type: 'keepMonument', monument: s.players.b.monumentChoices[0] });
  assert.equal(s.phase, 'setup');
  const after = removePlayer(s, 'c');
  assert.equal(after.phase, 'name', 'the others are no longer waiting on c');
  assert.equal(after.players.c.monumentChoices, null);
  assert.equal(after.players.c.monument, null);
  assert.deepEqual(getLegalActions(after, 'c'), []);
  const end = playOut(after);
  assert.ok(Number.isInteger(end.result.scores.c.total));
  assert.deepEqual(end.result.left, ['c']);
});

test('removing the last undecided player during setup also works when others have not chosen yet', () => {
  let s = start(['a', 'b'], { monuments: true });
  const after = removePlayer(s, 'a');
  assert.equal(after.phase, 'setup');
  const kept = applyAction(after, 'b', { type: 'keepMonument', monument: after.players.b.monumentChoices[0] });
  assert.equal(kept.phase, 'name');
});

test('removing a player in the middle of a Guild or Grove step discards it', () => {
  for (const step of ['guild', 'grove']) {
    let s = name(start(['a', 'b']));
    s.players.b.step = 'build'; s.players.b.tasks = [step === 'guild' ? { kind: 'guild', left: 2 } : { kind: 'grove' }];
    s = turn(s, 'a');
    assert.equal(s.round, 1);
    const after = removePlayer(s, 'b');
    assert.equal(after.round, 2, `${step} no longer blocks the round`);
    assert.equal(after.players.b.step, 'complete');
    assert.deepEqual(after.players.b.tasks, []);
    assert.equal(getPlayerView(after, 'b').pending, null);
  }
});

test('when one player is left the game carries on for them and ends correctly', () => {
  let s = name(start(['a', 'b', 'c']));
  s = place(s, 'b');
  s = removePlayer(removePlayer(s, 'b'), 'c');
  assert.equal(s.phase, 'turns');
  assert.deepEqual(getLegalActions(s, 'b'), []);
  assert.ok(getLegalActions(s, 'a').length > 0, 'a can still act');
  const end = playOut(s);
  assert.equal(end.phase, 'ended');
  assert.deepEqual(end.result.winners, ['a'], 'the player who stayed wins');
  assert.deepEqual(end.result.left, ['b', 'c']);
  assert.deepEqual(end.result.ranking.slice(1).sort(), ['b', 'c'], 'left players stay in the standings, after the player who stayed');
  assert.ok(Number.isInteger(end.result.scores.b.total));
});

test('a left player keeps the score their board has, and cannot win over a player who stayed', () => {
  let s = name(start(['a', 'b']));
  s.players.b.grid[0][0] = { building: 'farm' };
  s = removePlayer(s, 'b');
  const before = getPlayerView(s, 'a').projected.scores.b.total;
  const end = playOut(s);
  assert.equal(end.result.scores.b.total, before);
  assert.deepEqual(end.result.winners, ['a']);
  assert.deepEqual(end.result.ranking, ['a', 'b'], 'the seat that left ranks last');
});

test('removing the only active player ends the game at once', () => {
  let s = start(['a', 'b']);
  s.players.b.status = 'complete'; s.players.b.step = 'complete';
  const after = removePlayer(s, 'a');
  assert.equal(after.phase, 'ended');
  assert.deepEqual(after.result.left, ['a']);
  assert.deepEqual(after.result.winners, ['b']);
});

test('removal never mutates its input, and works in Town Hall and Solo', () => {
  const s = name(start(['a', 'b', 'c']));
  const snapshot = JSON.stringify(s);
  removePlayer(s, 'b');
  assert.equal(JSON.stringify(s), snapshot);
  const hall = removePlayer(createGame({ players: ['a', 'b'], variant: 'townHall', seed: 5 }), 'b');
  assert.equal(hall.players.b.status, 'left');
  assert.ok(getLegalActions(hall, 'a').length > 0);
  const solo = removePlayer(createGame({ players: ['a'], seed: 5 }), 'a');
  assert.equal(solo.phase, 'ended');
});

test('removal at every point of random games keeps the game finishable', () => {
  let seed = 7;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  for (let game = 0; game < 30; game++) {
    const ids = ['a', 'b', 'c', 'd'].slice(0, 2 + (game % 3));
    let s = start(ids, { monuments: game % 2 === 0, fortune: game % 3 === 0 });
    for (let step = 0; s.phase !== 'ended'; step++) {
      assert.ok(step < 4000, 'terminates');
      if (rnd() < 0.03) {
        const targets = s.order.filter(id => s.players[id].status !== 'left');
        s = removePlayer(s, targets[Math.floor(rnd() * targets.length)]);
        assertInvariants(s);
        continue;
      }
      const id = s.order.find(o => getLegalActions(s, o).length);
      if (!id) break;
      const legal = getLegalActions(s, id);
      s = applyAction(s, id, legal[Math.floor(rnd() * legal.length)]);
      assertInvariants(s);
    }
    assert.ok(s.phase === 'ended' || s.order.every(id => s.players[id].status !== 'active'), `game ${game} ended or no one is active`);
  }
});

test('result is null mid-game, then follows the final ranking with a seat that left placed last', () => {
  let s = name(start(['a', 'b', 'c']));
  s = place(s, 'c');
  assert.equal(result(s), null);
  s = removePlayer(s, 'c');
  assert.equal(result(s), null);
  const end = playOut(s);
  const r = result(end);
  assert.equal(r.kind, 'versus');
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.map(x => x.players[0]), end.result.ranking);
  assert.deepEqual(r.sides.at(-1), { players: ['c'], place: 3 });
  assert.deepEqual(r.scores, Object.fromEntries(end.result.ranking.map(id => [id, end.result.scores[id].total])));
  for (const side of r.sides) assert.equal(side.place === 1, end.result.winners.includes(side.players[0]));
  const tied = structuredClone(end);
  tied.result.winners = ['a', 'b'];
  assert.deepEqual(result(tied).sides.map(x => x.place), [1, 1, 3]);
});
