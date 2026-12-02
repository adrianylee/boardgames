import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, getLegalActions, getPlayerView, projectScores, assertInvariants, removePlayer, result } from '../src/engine.js';
import { scoreTown, feeding } from '../src/scoring.js';
import { orientations, findMatches } from '../src/patterns.js';
import { BUILDINGS, MONUMENTS, CARDS, LETTERS, RESOURCES } from '../src/content.js';

const IDS = ['a', 'b', 'c', 'd', 'e', 'f'];
const SUPPLY = ['farm', 'well', 'chapel', 'tavern', 'theater', 'factory'];
const start = (n = 3, extra = {}) => createGame({ players: IDS.slice(0, n), seed: 11, buildings: SUPPLY, ...extra });
const code = fn => { try { fn(); } catch (e) { return e.code; } return null; };

function board(spec) {
  const grid = Array.from({ length: 4 }, () => Array(4).fill(null));
  for (const [id, r, c, extra] of spec) grid[r][c] = { building: id, ...(extra ?? {}) };
  return grid;
}
const score = (spec, ctx) => scoreTown(board(spec), ctx);
const bldg = (spec, ctx) => { const s = score(spec, ctx); return s.total - s.emptyPenalty - s.coinVp; };
const vpOf = (spec, id, ctx) => score(spec, ctx).rows.filter(r => r.id === id).map(r => r.vp);

function cubes(state, id, rows) {
  const grid = state.players[id].grid;
  rows.forEach((row, r) => [...row].forEach((ch, c) => { grid[r][c] = ch === '.' ? null : { cube: LETTERS[ch] }; }));
}
function ready(s, id) { s.phase = 'turns'; s.named = 'wood'; s.players[id].step = 'build'; return s; }
const name = (s, resource) => applyAction(s, s.masterBuilder, { type: 'name', resource });
const place = (s, id, cell, extra = {}) => applyAction(s, id, { type: 'place', cell, ...extra });
const done = (s, id) => applyAction(s, id, { type: 'done' });
const firstEmpty = (s, id) => { for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (!s.players[id].grid[r][c]) return [r, c]; };
function buildAction(s, id, building, cells, at, extra = {}) { return applyAction(s, id, { type: 'build', building, cells, at, ...extra }); }

function simulate(options, policySeed = 1) {
  let s = createGame(options);
  let n = policySeed >>> 0;
  const rnd = () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 4294967296; };
  const pick = list => list[Math.floor(rnd() * list.length)];
  let steps = 0;
  while (s.phase !== 'ended') {
    assert.ok(++steps < 6000, 'game did not terminate');
    let moved = false;
    for (const id of s.order) {
      const legal = getLegalActions(s, id);
      if (!legal.length) continue;
      const builds = legal.filter(a => a.type === 'build');
      const plain = legal.filter(a => a.type === 'place' && !a.via);
      const placing = legal.filter(a => a.type === 'place');
      let action;
      if (legal.some(a => a.type === 'keepMonument' || a.type === 'name')) action = pick(legal);
      else if (legal.some(a => a.type === 'guildSkip')) action = rnd() < 0.5 ? legal.find(a => a.type === 'guildSkip') : pick(legal);
      else if (placing.length) action = rnd() < 0.75 && plain.length ? pick(plain) : pick(placing);
      else if (builds.length && rnd() < 0.75) action = pick(builds);
      else if (legal.some(a => a.type === 'finishTown') && rnd() < 0.5) action = legal.find(a => a.type === 'finishTown');
      else action = legal.find(a => a.type === 'done');
      s = applyAction(s, id, action);
      assertInvariants(s);
      moved = true;
      break;
    }
    assert.ok(moved, 'no player had a legal action');
  }
  return s;
}

test('orientations cover rotations and mirror images', () => {
  assert.equal(orientations(CARDS.well).length, 4);
  assert.equal(orientations(CARDS.farm).length, 4);
  assert.equal(orientations(CARDS.chapel).length, 8);
  assert.equal(orientations(CARDS.warehouse).length, 4);
});

test('every card pattern matches in each of its orientations at the board origin', () => {
  for (const card of [...BUILDINGS, ...MONUMENTS]) {
    for (const cells of orientations(card)) {
      const grid = Array.from({ length: 4 }, () => Array(4).fill(null));
      for (const { r, c, res } of cells) grid[r][c] = { cube: res };
      assert.ok(findMatches(grid, card).length >= 1, `${card.id} orientation`);
    }
  }
});

test('the Chapel matches as printed, mirrored and rotated, but not when the shape is wrong', () => {
  const probe = rows => {
    const s = start(2);
    cubes(s, 'a', rows);
    return findMatches(s.players.a.grid, CARDS.chapel).length;
  };
  assert.equal(probe(['..G.', 'SGS.', '....', '....']), 1);
  assert.equal(probe(['G...', 'SGS.', '....', '....']), 1, 'mirrored');
  assert.equal(probe(['S...', 'G...', 'SG..', '....']), 1, 'rotated');
  assert.equal(probe(['S...', 'G.S.', '..G.', '....']), 0, 'rulebook page 4 counterexample');
  assert.equal(probe(['..S.', 'SGS.', '....', '....']), 0, 'wrong resource');
});

test('a matched layout can appear anywhere on the grid and also overlap others', () => {
  const s = start(2);
  cubes(s, 'a', ['....', '....', '..WS', '..WS']);
  assert.equal(findMatches(s.players.a.grid, CARDS.well).length, 2, 'one in each row, and no vertical pair');
});

test('Trading Post counts as any resource, stays on the board, and cannot stand alone', () => {
  const s = start(2);
  s.players.a.grid = board([['trading_post', 0, 0]]);
  s.players.a.grid[0][1] = { cube: 'wood' };
  assert.equal(findMatches(s.players.a.grid, CARDS.well).length, 1);
  s.players.a.grid[0][1] = null;
  assert.equal(findMatches(s.players.a.grid, CARDS.well).length, 0, 'needs a real cube');
  s.players.a.grid[0][1] = { cube: 'wood' };
  ready(s, 'a');
  const next = buildAction(s, 'a', 'well', [[0, 0], [0, 1]], [0, 1]);
  assert.equal(next.players.a.grid[0][0].building, 'trading_post');
  assert.equal(next.players.a.grid[0][1].building, 'well');
});

test('rejects a stale pattern, an unavailable card, and a building square outside the removed cubes', () => {
  let s = start(2);
  ready(s, 'a');
  cubes(s, 'a', ['WS..', '....', '....', '....']);
  assert.equal(code(() => buildAction(s, 'a', 'well', [[0, 1], [0, 0]], [0, 0])), null, 'cell order does not matter');
  assert.equal(code(() => buildAction(s, 'a', 'abbey', [[0, 0], [0, 1]], [0, 0])), 'NOT_AVAILABLE');
  assert.equal(code(() => buildAction(s, 'a', 'well', [[0, 0], [1, 0]], [0, 0])), 'PATTERN_MISMATCH');
  assert.equal(code(() => buildAction(s, 'a', 'well', [[0, 0], [0, 1]], [3, 3])), 'INVALID_CELL');
  s.players.a.step = 'place';
  assert.equal(code(() => buildAction(s, 'a', 'well', [[0, 0], [0, 1]], [0, 0])), 'WRONG_STEP');
});

test('construction removes cubes, places the building on a chosen freed square, and leaves the input state alone', () => {
  const s = start(2);
  ready(s, 'a');
  cubes(s, 'a', ['WS..', '....', '....', '....']);
  const before = JSON.stringify(s);
  const next = buildAction(s, 'a', 'well', [[0, 0], [0, 1]], [0, 1]);
  assert.equal(JSON.stringify(s), before);
  assert.equal(next.players.a.grid[0][0], null);
  assert.deepEqual(next.players.a.grid[0][1], { building: 'well' });
});

test('setup, naming and turn order follow the rulebook', () => {
  let s = start(3);
  assert.equal(s.phase, 'name');
  assert.equal(code(() => place(s, 'a', [0, 0])), 'WRONG_PHASE');
  assert.equal(code(() => applyAction(s, 'b', { type: 'name', resource: 'wood' })), 'NOT_MASTER_BUILDER');
  s = name(s, 'brick');
  assert.equal(s.named, 'brick');
  assert.equal(code(() => place(s, 'b', [0, 0], { resource: 'wood' })), 'WRONG_RESOURCE');
  s = place(s, 'c', [1, 1]);
  assert.deepEqual(s.players.c.grid[1][1], { cube: 'brick' }, 'players act in any order');
  assert.equal(code(() => place(s, 'c', [2, 2])), 'WRONG_STEP');
  assert.equal(code(() => place(s, 'b', [1, 9])), 'INVALID_CELL');
  s = place(s, 'b', [0, 0]);
  assert.equal(code(() => place(s, 'a', [0, 0])), null);
  s = place(s, 'a', [0, 0]);
  assert.equal(code(() => place(s, 'a', [0, 0])), 'WRONG_STEP');
  const crowded = name(start(2), 'wood');
  cubes(crowded, 'b', ['W...', '....', '....', '....']);
  assert.equal(code(() => place(crowded, 'b', [0, 0])), 'CELL_OCCUPIED');
  for (const id of ['a', 'b', 'c']) s = done(s, id);
  assert.equal(s.round, 2);
  assert.equal(s.masterBuilder, 'b', 'the hammer passes to the left');
  assert.equal(s.players.a.mbTurns, 1);
  assert.equal(s.players.b.mbTurns, 1);
  assert.equal(s.phase, 'name');
});

test('every player must place before ending the round, and the round waits for all players', () => {
  let s = name(start(2), 'wood');
  assert.equal(code(() => done(s, 'a')), 'WRONG_STEP');
  s = place(s, 'a', [0, 0]);
  s = done(s, 'a');
  assert.equal(s.round, 1);
  s = place(s, 'b', [0, 0]);
  s = done(s, 'b');
  assert.equal(s.round, 2);
});

test('Master Builder cannot use the Factory, Cavern, Warehouse or coins on their own naming', () => {
  let s = start(2, { fortune: true, cavern: true });
  s.players.a.coins = 2;
  s = name(s, 'wood');
  assert.equal(code(() => place(s, 'a', [0, 0], { via: 'coin', resource: 'stone' })), 'NOT_ALLOWED');
  assert.equal(code(() => applyAction(s, 'a', { type: 'place', via: 'cavern' })), 'NOT_ALLOWED');
});

test('Cavern rule holds at most 2 named resources aside', () => {
  let s = name(start(2, { cavern: true }), 'wood');
  s = applyAction(s, 'b', { type: 'place', via: 'cavern' });
  assert.deepEqual(s.players.b.cavern, ['wood']);
  assert.equal(s.players.b.step, 'build', 'the cavern counts as placing');
  assert.ok(s.players.b.grid.flat().every(cell => cell === null), 'the cube does not enter the grid');
  s = place(s, 'a', [0, 0]);
  s = done(s, 'a'); s = done(s, 'b');
  s = name(s, 'stone');
  assert.equal(s.masterBuilder, 'b');
  s = applyAction(s, 'a', { type: 'place', via: 'cavern' });
  assert.equal(s.players.a.cavern.length, 1);
  const off = start(2);
  assert.equal(code(() => applyAction(name(off, 'wood'), 'b', { type: 'place', via: 'cavern' })), 'NO_CAVERN');
  const full = name(start(2, { cavern: true }), 'wood');
  full.players.b.cavern = ['brick', 'glass'];
  assert.equal(code(() => applyAction(full, 'b', { type: 'place', via: 'cavern' })), 'CAVERN_FULL');
});

test('Factory lets its owner place a different resource when another player names the held resource', () => {
  let s = start(2);
  s.players.b.grid = board([['factory', 3, 3, { res: 'wood' }]]);
  s = name(s, 'wood');
  s.masterBuilder = 'b';
  assert.equal(code(() => place(s, 'b', [0, 0], { via: 'factory', resource: 'stone' })), 'NOT_ALLOWED');
  s.masterBuilder = 'a';
  assert.equal(code(() => place(s, 'a', [0, 0], { via: 'factory', resource: 'stone' })), 'NOT_ALLOWED');
  assert.equal(code(() => place(s, 'b', [0, 0], { via: 'factory', resource: 'wood' })), 'WRONG_RESOURCE');
  s = place(s, 'b', [0, 0], { via: 'factory', resource: 'stone' });
  assert.deepEqual(s.players.b.grid[0][0], { cube: 'stone' });
  const other = name(start(2), 'brick');
  other.players.b.grid = board([['factory', 3, 3, { res: 'wood' }]]);
  assert.equal(code(() => place(other, 'b', [0, 0], { via: 'factory', resource: 'stone' })), 'NO_FACTORY');
});

test('Factory construction needs the owner to choose a resource', () => {
  const s = start(2);
  ready(s, 'a');
  cubes(s, 'a', ['W...', 'BSSB', '....', '....']);
  assert.equal(code(() => buildAction(s, 'a', 'factory', [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3]], [0, 0])), 'INVALID_RESOURCE');
  const next = buildAction(s, 'a', 'factory', [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3]], [1, 3], { choose: 'glass' });
  assert.deepEqual(next.players.a.grid[1][3], { building: 'factory', res: 'glass' });
});

test('Warehouse takes another player\'s named resource, holds 3, and swaps one out onto the board', () => {
  let s = start(2);
  s.players.b.grid = board([['warehouse', 0, 0, { stored: [] }]]);
  s = name(s, 'wood');
  s = applyAction(s, 'b', { type: 'place', via: 'warehouse', warehouse: [0, 0] });
  assert.deepEqual(s.players.b.grid[0][0].stored, ['wood']);
  s = place(s, 'a', [0, 0]);
  s = done(s, 'a'); s = done(s, 'b');
  s.masterBuilder = 'a';
  s = name(s, 'stone');
  s.players.b.grid[0][0].stored = ['wood', 'wood', 'brick'];
  assert.equal(code(() => applyAction(s, 'b', { type: 'place', via: 'warehouse', warehouse: [0, 0] })), 'WAREHOUSE_FULL');
  const swapped = applyAction(s, 'b', { type: 'place', via: 'warehouse', warehouse: [0, 0], swap: { resource: 'brick', cell: [2, 2] } });
  assert.deepEqual(swapped.players.b.grid[2][2], { cube: 'brick' });
  assert.deepEqual(swapped.players.b.grid[0][0].stored.sort(), ['stone', 'wood', 'wood']);
  assert.equal(code(() => applyAction(s, 'b', { type: 'place', via: 'warehouse', warehouse: [0, 0], swap: { resource: 'glass', cell: [2, 2] } })), 'NOT_STORED');
});

test('Fortune coins are gained for 2 or more removals in a round, only once, and capped at 4', () => {
  let s = start(2, { fortune: true });
  s = name(s, 'wood');
  cubes(s, 'a', ['WS..', '....', 'WS..', '....']);
  s = place(s, 'a', [3, 3]);
  s = buildAction(s, 'a', 'well', [[0, 0], [0, 1]], [0, 0]);
  s = buildAction(s, 'a', 'well', [[2, 0], [2, 1]], [2, 0]);
  s = done(s, 'a');
  s = place(s, 'b', [0, 0]);
  s = done(s, 'b');
  assert.equal(s.players.a.coins, 1);
  assert.equal(s.players.b.coins, 0);

  let t = start(2, { fortune: true });
  t = name(t, 'wood');
  cubes(t, 'a', ['WS..', '....', '....', '....']);
  t = place(t, 'a', [3, 3]);
  t = buildAction(t, 'a', 'well', [[0, 0], [0, 1]], [0, 0]);
  t = done(t, 'a'); t = place(t, 'b', [0, 0]); t = done(t, 'b');
  assert.equal(t.players.a.coins, 0, 'one building is not enough');

  let u = start(2, { fortune: true });
  u.players.a.coins = 4;
  u = name(u, 'wood');
  cubes(u, 'a', ['WS..', '....', 'WS..', '....']);
  u = place(u, 'a', [3, 3]);
  u = buildAction(u, 'a', 'well', [[0, 0], [0, 1]], [0, 0]);
  u = buildAction(u, 'a', 'well', [[2, 0], [2, 1]], [2, 0]);
  u = done(u, 'a'); u = place(u, 'b', [0, 0]); u = done(u, 'b');
  assert.equal(u.players.a.coins, 4, 'chest holds 4');
});

test('Fortune: a coin lets a non-Master-Builder place a different resource', () => {
  let s = start(2, { fortune: true });
  s.players.b.coins = 1;
  s = name(s, 'wood');
  assert.equal(code(() => place(s, 'b', [0, 0], { via: 'coin', resource: 'wood' })), 'WRONG_RESOURCE');
  assert.equal(code(() => place(s, 'a', [0, 0], { via: 'coin', resource: 'stone' })), 'NOT_ALLOWED');
  const noCoin = start(2, { fortune: true });
  assert.equal(code(() => place(name(noCoin, 'wood'), 'b', [0, 0], { via: 'coin', resource: 'stone' })), 'NO_COIN');
  assert.equal(code(() => place(name(start(2), 'wood'), 'b', [0, 0], { via: 'coin', resource: 'stone' })), 'NO_FORTUNE');
  s = place(s, 'b', [0, 0], { via: 'coin', resource: 'stone' });
  assert.deepEqual(s.players.b.grid[0][0], { cube: 'stone' });
  assert.equal(s.players.b.coins, 0);
});

test('Fortune: each leftover coin scores 1 VP at game end', () => {
  const grid = board([['shed', 0, 0]]);
  assert.equal(scoreTown(grid, { coins: 3, fortune: true }).total, scoreTown(grid, { coins: 0, fortune: true }).total + 3);
  assert.equal(scoreTown(grid, { coins: 3, fortune: false }).total, scoreTown(grid, { coins: 0 }).total);
});

test('Fortune: Root Cellar feeds a line for 1 coin and Tithe Barn feeds 2 Cottages per coin', () => {
  const cellar = board([['root_cellar', 3, 3], ['cottage', 0, 0], ['cottage', 0, 1], ['cottage', 0, 2]]);
  assert.equal(feeding(cellar, 0, true).fed.size, 0);
  const one = feeding(cellar, 1, true);
  assert.equal(one.fed.size, 3);
  assert.equal(one.coinsSpent, 1);
  const barn = board([['tithe_barn', 3, 3], ['cottage', 0, 0], ['cottage', 1, 2], ['cottage', 2, 1]]);
  assert.equal(feeding(barn, 1, true).fed.size, 2);
  const two = feeding(barn, 2, true);
  assert.equal(two.fed.size, 3);
  assert.equal(two.coinsSpent, 2);
  assert.equal(feeding(barn, 5, false).fed.size, 0, 'no coins spent without Fortune');
});

test('feeding: Farm 4 anywhere, Granary 8 around, Greenhouse one group, Orchard its row and column', () => {
  const cot = cells => cells.map(([r, c]) => ['cottage', r, c]);
  const five = cot([[0, 0], [0, 3], [3, 0], [3, 3], [1, 1]]);
  assert.equal(feeding(board([['farm', 2, 2], ...five]), 0).fed.size, 4);
  assert.equal(feeding(board([['granary', 1, 2], ...cot([[0, 1], [0, 2], [0, 3], [1, 1], [1, 3], [2, 1], [2, 2], [2, 3]])]), 0).fed.size, 8);
  assert.equal(feeding(board([['granary', 0, 0], ...cot([[3, 3], [1, 1], [0, 1]])]), 0).fed.size, 2);
  const group = cot([[0, 0], [0, 1], [0, 2], [3, 3]]);
  assert.equal(feeding(board([['greenhouse', 2, 0], ...group]), 0).fed.size, 3);
  assert.equal(feeding(board([['orchard', 2, 2], ...cot([[2, 0], [2, 3], [0, 2], [3, 2], [1, 1]])]), 0).fed.size, 4);
});

test('Cottage scores 3 only when fed', () => {
  assert.equal(bldg([['cottage', 0, 0]]), 0);
  assert.equal(bldg([['cottage', 0, 0], ['farm', 3, 3]]), 3);
});

test('rulebook scoring example totals 28', () => {
  const wh = ['warehouse', 3, 2, { stored: ['wood', 'glass', 'stone'] }];
  const spec = [
    ['well', 0, 0], ['cottage', 0, 1], ['tavern', 0, 2], ['tavern', 0, 3],
    ['cottage', 1, 0], ['well', 1, 1], ['cottage', 1, 2], ['tavern', 1, 3],
    ['cottage', 2, 0], ['farm', 2, 2], ['bakery', 2, 3],
    ['cottage', 3, 0], ['chapel', 3, 1], wh,
  ];
  const s = score(spec);
  assert.equal(vpOf(spec, 'well').reduce((a, b) => a + b, 0), 5);
  assert.equal(s.rows.filter(r => r.id === 'cottage').reduce((a, r) => a + r.vp, 0), 12);
  assert.equal(vpOf(spec, 'chapel')[0], 4);
  assert.equal(vpOf(spec, 'tavern').reduce((a, b) => a + b, 0), 9);
  assert.equal(vpOf(spec, 'bakery')[0], 3);
  assert.equal(vpOf(spec, 'warehouse')[0], -3);
  assert.equal(s.empty, 2);
  assert.equal(s.total, 28);
});

test('Well, Chapel, Fountain, Millstone and Shed scoring', () => {
  assert.deepEqual(vpOf([['well', 1, 1], ['cottage', 0, 1], ['cottage', 1, 0], ['cottage', 2, 2]], 'well'), [2], 'diagonals do not count and unfed counts');
  assert.deepEqual(vpOf([['chapel', 0, 0], ['cottage', 0, 1], ['cottage', 1, 1], ['farm', 3, 3]], 'chapel'), [2]);
  assert.deepEqual(vpOf([['chapel', 0, 0], ['cottage', 0, 1]], 'chapel'), [0], 'unfed Cottages are 0 for Chapels');
  assert.deepEqual(vpOf([['fountain', 1, 1], ['well', 0, 1], ['shed', 1, 0], ['millstone', 1, 2], ['well', 2, 1]], 'fountain'), [2], 'a flat 2, not 1 per neighbour');
  assert.deepEqual(vpOf([['fountain', 1, 1], ['well', 0, 1]], 'fountain'), [2], 'one civic neighbour is enough');
  assert.deepEqual(vpOf([['fountain', 1, 1], ['farm', 0, 1], ['well', 2, 2]], 'fountain'), [0], 'only orthogonal civic neighbours');
  assert.deepEqual(vpOf([['millstone', 1, 1], ['farm', 0, 1], ['bakery', 1, 0], ['farm', 1, 2]], 'millstone'), [2], 'a flat 2');
  assert.deepEqual(vpOf([['millstone', 1, 1], ['farm', 0, 1]], 'millstone'), [2], 'a feeder alone');
  for (const id of ['market', 'tailor', 'theater', 'bakery']) assert.deepEqual(vpOf([['millstone', 1, 1], [id, 1, 2]], 'millstone'), [2], id + ' is shop type');
  assert.deepEqual(vpOf([['millstone', 1, 1], ['well', 1, 2], ['bank', 0, 1]], 'millstone'), [0], 'civic and bank types do not count');
  assert.deepEqual(vpOf([['millstone', 1, 1]], 'millstone'), [0]);
  assert.deepEqual(vpOf([['shed', 0, 0]], 'shed'), [1]);
});

test('Abbey is isolated from tavern, shop and bank buildings only', () => {
  assert.deepEqual(vpOf([['abbey', 0, 0]], 'abbey'), [3]);
  assert.deepEqual(vpOf([['abbey', 0, 0], ['tavern', 0, 1]], 'abbey'), [0]);
  assert.deepEqual(vpOf([['abbey', 0, 0], ['bakery', 1, 0]], 'abbey'), [0]);
  assert.deepEqual(vpOf([['abbey', 0, 0], ['factory', 1, 0, { res: 'wood' }]], 'abbey'), [0]);
  assert.deepEqual(vpOf([['abbey', 0, 0], ['well', 1, 0], ['chapel', 0, 1], ['farm', 1, 1]], 'abbey'), [3], 'other types and diagonals are fine');
  assert.deepEqual(vpOf([['abbey', 0, 0], ['inn', 1, 1]], 'abbey'), [3], 'diagonal');
});

test('Cloister scores 1 for each Cloister in a corner, counting itself, up to 4', () => {
  const corners = [['cloister', 0, 0], ['cloister', 0, 3], ['cloister', 3, 0], ['cloister', 3, 3]];
  assert.deepEqual(vpOf(corners, 'cloister'), [4, 4, 4, 4], 'a corner Cloister counts itself');
  assert.deepEqual(vpOf([...corners, ['cloister', 1, 1]], 'cloister').sort(), [4, 4, 4, 4, 4]);
  assert.deepEqual(vpOf([['cloister', 1, 1]], 'cloister'), [0]);
  assert.deepEqual(vpOf([['cloister', 0, 0]], 'cloister'), [1]);
  assert.deepEqual(vpOf([['cloister', 0, 0], ['cloister', 1, 1], ['cloister', 3, 3]], 'cloister').sort(), [2, 2, 2]);
});

test('Temple needs 2 adjacent fed Cottages', () => {
  assert.deepEqual(vpOf([['temple', 1, 1], ['cottage', 0, 1]], 'temple'), [0]);
  assert.deepEqual(vpOf([['temple', 1, 1], ['cottage', 0, 1], ['cottage', 1, 0]], 'temple'), [0], 'unfed Cottages do not count');
  assert.deepEqual(vpOf([['temple', 1, 1], ['cottage', 0, 1], ['cottage', 1, 0], ['farm', 3, 3]], 'temple'), [4]);
  assert.deepEqual(vpOf([['temple', 1, 1], ['barrett_castle', 0, 1], ['farm', 3, 3]], 'temple'), [4], 'a fed Castle is 2 Cottages');
  assert.deepEqual(vpOf([['temple', 1, 1], ['barrett_castle', 0, 1]], 'temple'), [0], 'an unfed Castle is not fed');
});

test('Almshouse total follows the count table and stays 26 beyond 6', () => {
  const alms = n => Array.from({ length: n }, (_, i) => ['almshouse', Math.floor(i / 4), i % 4]);
  const totalFor = n => vpOf(alms(n), 'almshouse').reduce((a, b) => a + b, 0);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(totalFor), [-1, 5, -3, 15, -5, 26, 26, 26]);
});

test('Feast Hall is 3 each with more halls than the right neighbour, 2 otherwise', () => {
  const halls = [['feast_hall', 0, 0], ['feast_hall', 0, 1]];
  assert.deepEqual(vpOf(halls, 'feast_hall', { rightFeastHalls: 1 }), [3, 3]);
  assert.deepEqual(vpOf(halls, 'feast_hall', { rightFeastHalls: 2 }), [2, 2], 'a tie is only 2');
  assert.deepEqual(vpOf(halls, 'feast_hall', { rightFeastHalls: 3 }), [2, 2]);
  assert.deepEqual(vpOf(halls, 'feast_hall', { rightFeastHalls: null }), [2, 2]);
});

test('Feast Hall compares with the player to the right in the final scoring', () => {
  const s = start(3);
  s.players.a.grid = board([['feast_hall', 0, 0]]);
  s.players.b.grid = board([['feast_hall', 0, 0], ['feast_hall', 0, 1]]);
  s.players.c.grid = board([['feast_hall', 0, 0], ['feast_hall', 0, 1]]);
  const { scores } = projectScores(s);
  assert.equal(scores.b.rows[0].vp, 3, 'b has 2 and the player to its right, a, has 1');
  assert.equal(scores.a.rows[0].vp, 2, 'a has 1 and the player to its right, c, has 2');
  assert.equal(scores.c.rows[0].vp, 2, 'c ties with b');
  const two = start(2);
  two.players.a.grid = board([['feast_hall', 0, 0]]);
  two.players.b.grid = board([]);
  assert.equal(projectScores(two).scores.a.rows[0].vp, 3);
  assert.equal(projectScores(two).scores.b.rows.length, 0);
});

test('Inn scores 0 when another Inn shares its row or column', () => {
  assert.deepEqual(vpOf([['inn', 0, 0]], 'inn'), [3]);
  assert.deepEqual(vpOf([['inn', 0, 0], ['inn', 0, 3]], 'inn'), [0, 0]);
  assert.deepEqual(vpOf([['inn', 0, 0], ['inn', 3, 0]], 'inn'), [0, 0]);
  assert.deepEqual(vpOf([['inn', 0, 0], ['inn', 1, 1]], 'inn'), [3, 3]);
});

test('Tavern group score: 2, 5, 9, 14, 20 and no more after the fifth', () => {
  const tav = n => Array.from({ length: n }, (_, i) => ['tavern', Math.floor(i / 4), i % 4]);
  const totalFor = n => vpOf(tav(n), 'tavern').reduce((a, b) => a + b, 0);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(totalFor), [2, 5, 9, 14, 20, 20, 20]);
});

test('Bakery needs an adjacent feeder-type or bank-type building', () => {
  for (const id of ['bank', 'factory', 'trading_post', 'warehouse']) assert.deepEqual(vpOf([['bakery', 1, 1], [id, 1, 2]], 'bakery'), [3], id);
  assert.deepEqual(vpOf([['bakery', 1, 1], ['market', 1, 2]], 'bakery'), [0], 'shops do not feed a Bakery');
  for (const id of ['farm', 'granary', 'greenhouse', 'orchard']) assert.deepEqual(vpOf([['bakery', 1, 1], [id, 1, 2]], 'bakery'), [3], id);
  assert.deepEqual(vpOf([['bakery', 1, 1], ['farm', 2, 2]], 'bakery'), [0], 'diagonal');
  assert.deepEqual(vpOf([['bakery', 1, 1], ['cottage', 1, 2]], 'bakery'), [0]);
});

test('Market scores itself plus others in one line, not both lines, up to 4', () => {
  assert.deepEqual(vpOf([['market', 0, 0]], 'market'), [1]);
  assert.deepEqual(vpOf([['market', 0, 0], ['market', 0, 1], ['market', 1, 0]], 'market').sort(), [2, 2, 2]);
  const row = [0, 1, 2, 3].map(c => ['market', 0, c]);
  assert.deepEqual(vpOf(row, 'market'), [4, 4, 4, 4]);
  assert.deepEqual(vpOf([...row, ['market', 1, 0], ['market', 2, 0]], 'market').sort(), [3, 3, 4, 4, 4, 4]);
});

test('Tailor scores 1 plus each Tailor in the 4 center squares, counting itself, up to 5', () => {
  assert.deepEqual(vpOf([['tailor', 0, 0]], 'tailor'), [1]);
  assert.deepEqual(vpOf([['tailor', 1, 1]], 'tailor'), [2], 'a center Tailor counts itself');
  assert.deepEqual(vpOf([['tailor', 0, 0], ['tailor', 1, 1]], 'tailor').sort(), [2, 2]);
  const centers = [[1, 1], [1, 2], [2, 1], [2, 2]].map(([r, c]) => ['tailor', r, c]);
  assert.deepEqual(vpOf(centers, 'tailor'), [5, 5, 5, 5]);
  assert.deepEqual(vpOf([...centers, ['tailor', 0, 0]], 'tailor').sort(), [5, 5, 5, 5, 5], 'the maximum is 5');
});

test('Theater counts unique other building types in its row and column, capped at 6', () => {
  assert.deepEqual(vpOf([['theater', 1, 1], ['well', 1, 0], ['farm', 0, 1]], 'theater'), [2]);
  assert.deepEqual(vpOf([['theater', 1, 1], ['well', 1, 0], ['well', 0, 1], ['well', 1, 3]], 'theater'), [1], 'same type in row and column counts once');
  assert.deepEqual(vpOf([['theater', 1, 1], ['theater', 1, 2], ['well', 0, 1]], 'theater'), [1, 0], 'other Theaters do not count');
  const full = [['theater', 0, 0], ['well', 0, 1], ['farm', 0, 2], ['tavern', 0, 3], ['chapel', 1, 0], ['bakery', 2, 0], ['abbey', 3, 0]];
  assert.deepEqual(vpOf(full, 'theater'), [6]);
  assert.deepEqual(vpOf([...full, ['inn', 1, 1]], 'theater'), [6], 'inn is diagonal');
  assert.deepEqual(vpOf([['theater', 0, 0], ['architects_guild', 0, 1]], 'theater'), [1], 'a monument is a unique type');
});

test('Bank, Factory, Trading Post, Warehouse and monuments score as documented', () => {
  assert.deepEqual(vpOf([['bank', 0, 0]], 'bank'), [4]);
  assert.deepEqual(vpOf([['factory', 0, 0, { res: 'wood' }]], 'factory'), [0]);
  assert.deepEqual(vpOf([['trading_post', 0, 0]], 'trading_post'), [1]);
  assert.deepEqual(vpOf([['warehouse', 0, 0, { stored: [] }]], 'warehouse'), [0]);
  assert.deepEqual(vpOf([['warehouse', 0, 0, { stored: ['wood', 'stone'] }]], 'warehouse'), [-2]);
  assert.deepEqual(vpOf([['architects_guild', 0, 0]], 'architects_guild'), [1]);
});

test('empty squares cost 1 VP each, and the Cathedral of Caterina removes that penalty', () => {
  assert.equal(score([]).total, -16);
  assert.equal(score([['shed', 0, 0]]).total, 1 - 15);
  assert.equal(score([['cathedral_of_caterina', 0, 0]], { hasCathedralOfCaterina: true }).total, 2);
});

test('a full town with no construction left is completed and the game ends when all towns are complete', () => {
  let s = start(2);
  cubes(s, 'a', ['SSSS', 'SSSS', 'SSSS', 'SSS.']);
  cubes(s, 'b', ['SSSS', 'SSSS', 'SSSS', 'SSS.']);
  s = name(s, 'stone');
  s = place(s, 'a', [3, 3]);
  assert.equal(s.players.a.status, 'complete');
  assert.equal(s.phase, 'turns');
  s = place(s, 'b', [3, 3]);
  assert.equal(s.phase, 'ended');
  assert.equal(s.result.scores.a.total, -16, 'remaining cubes are removed and every square is empty');
  assert.deepEqual(s.result.winners, ['b'], 'tie broken by fewest turns as Master Builder');
  assert.deepEqual(getLegalActions(s, 'a'), []);
  assert.equal(code(() => done(s, 'a')), 'GAME_OVER');
});

test('a completed player stops acting while others play on and the hammer skips them', () => {
  let s = start(3);
  cubes(s, 'a', ['SSSS', 'SSSS', 'SSSS', 'SSS.']);
  s = name(s, 'stone');
  s = place(s, 'a', [3, 3]);
  s = place(s, 'b', [0, 0]); s = place(s, 'c', [0, 0]);
  s = done(s, 'b'); s = done(s, 'c');
  assert.equal(s.round, 2);
  assert.equal(s.masterBuilder, 'b');
  assert.deepEqual(getLegalActions(s, 'a'), []);
  s = name(s, 'wood'); s = place(s, 'b', [1, 1]); s = place(s, 'c', [1, 1]);
  s = done(s, 'b'); s = done(s, 'c');
  assert.equal(s.masterBuilder, 'c');
  s = name(s, 'wood'); s = place(s, 'b', [2, 2]); s = place(s, 'c', [2, 2]);
  s = done(s, 'b'); s = done(s, 'c');
  assert.equal(s.masterBuilder, 'b', 'a is skipped');
  assert.ok(s.players.a.completedRound === 1);
});

test('a full town that still can build may be finished by choice', () => {
  const s = start(2);
  ready(s, 'a');
  cubes(s, 'a', ['WSSS', 'SSSS', 'SSSS', 'SSSS']);
  assert.ok(getLegalActions(s, 'a').some(a => a.type === 'finishTown'));
  assert.equal(code(() => applyAction(start(2), 'a', { type: 'finishTown' })), 'NOT_ALLOWED');
  const next = applyAction(s, 'a', { type: 'finishTown' });
  assert.equal(next.players.a.status, 'complete');
});

test('tie-breaks: fewest Master Builder turns, then fewest empty squares, then most Cottages, then shared', () => {
  const tied = (a, b, mb = [0, 0]) => {
    const s = start(2);
    s.players.a.grid = board(a); s.players.b.grid = board(b);
    s.players.a.mbTurns = mb[0]; s.players.b.mbTurns = mb[1];
    return projectScores(s);
  };
  const a = [['bank', 0, 0]];
  const b = [['shed', 0, 0], ['shed', 0, 1], ['well', 0, 2]];
  const r = tied(a, b);
  assert.equal(r.scores.a.total, r.scores.b.total);
  assert.deepEqual(r.winners, ['b'], 'fewer empty squares');
  assert.deepEqual(tied(a, b, [1, 2]).winners, ['a'], 'fewer Master Builder turns outranks empty squares');
  const withCottage = [['cottage', 3, 0], ['shed', 0, 0], ['shed', 0, 1], ['shed', 0, 2]];
  const noCottage = [['temple', 3, 0], ['shed', 0, 0], ['shed', 0, 1], ['shed', 0, 2]];
  assert.deepEqual(tied(withCottage, noCottage).winners, ['a'], 'most Cottages');
  assert.deepEqual(tied(withCottage, withCottage).winners, ['a', 'b'], 'shared victory');
});

test('Architect\'s Guild replaces up to 2 buildings and then stops', () => {
  let s = start(2, { monuments: true, allowUnimplemented: true });
  s.players.a.monumentChoices = ['architects_guild', 'cathedral_of_caterina'];
  s = applyAction(s, 'a', { type: 'keepMonument', monument: 'architects_guild' });
  s = applyAction(s, 'b', { type: 'keepMonument', monument: s.players.b.monumentChoices[0] });
  s = name(s, 'wood');
  s = place(s, 'a', [3, 3]);
  cubes(s, 'a', ['..G.', '.HS.', 'WB..', '....']);
  for (const c of [0, 1, 2]) s.players.a.grid[3][c] = { building: 'cottage' };
  s = buildAction(s, 'a', 'architects_guild', [[0, 2], [1, 1], [1, 2], [2, 0], [2, 1]], [2, 1]);
  assert.equal(getPlayerView(s, 'a').pending.kind, 'guild');
  assert.ok(s.players.a.monumentBuilt);
  assert.ok(getLegalActions(s, 'a').some(a => a.type === 'guildSkip'));
  assert.equal(code(() => applyAction(s, 'a', { type: 'guildReplace', cell: [3, 0], building: 'cottage' })), 'NOT_AVAILABLE');
  assert.equal(code(() => applyAction(s, 'a', { type: 'guildReplace', cell: [2, 1], building: 'well' })), 'INVALID_CELL', 'the Guild is a monument');
  s = applyAction(s, 'a', { type: 'guildReplace', cell: [3, 0], building: 'well' });
  assert.equal(s.players.a.grid[3][0].building, 'well');
  assert.equal(getPlayerView(s, 'a').pending.kind, 'guild');
  s = applyAction(s, 'a', { type: 'guildReplace', cell: [3, 1], building: 'farm' });
  assert.equal(getPlayerView(s, 'a').pending.kind, 'build');
  assert.equal(s.players.a.built, 1, 'replacements are not constructions for Fortune coins');
  assert.equal(code(() => applyAction(s, 'a', { type: 'guildReplace', cell: [3, 2], building: 'farm' })), 'WRONG_STEP');
  assert.ok(!getLegalActions(s, 'a').some(a => a.type === 'build' && a.building === 'architects_guild'), 'a monument is built only once');
});

test('Architect\'s Guild may be declined, and then cannot be used later', () => {
  let s = start(2, { monuments: true, allowUnimplemented: true });
  s.players.a.monumentChoices = ['architects_guild', 'cathedral_of_caterina'];
  s = applyAction(s, 'a', { type: 'keepMonument', monument: 'architects_guild' });
  s = applyAction(s, 'b', { type: 'keepMonument', monument: s.players.b.monumentChoices[0] });
  s = name(s, 'wood');
  s = place(s, 'a', [3, 3]);
  cubes(s, 'a', ['..G.', '.HS.', 'WB..', '....']);
  s = buildAction(s, 'a', 'architects_guild', [[0, 2], [1, 1], [1, 2], [2, 0], [2, 1]], [2, 1]);
  s = applyAction(s, 'a', { type: 'guildSkip' });
  assert.equal(getPlayerView(s, 'a').pending.kind, 'build');
  assert.equal(code(() => applyAction(s, 'a', { type: 'guildSkip' })), 'WRONG_STEP');
});
test('monuments are dealt in pairs, kept in secret, and the round starts after all choose', () => {
  let s = start(3, { monuments: true });
  assert.equal(s.phase, 'setup');
  assert.equal(s.players.a.monumentChoices.length, 2);
  const dealt = IDS.slice(0, 3).flatMap(id => s.players[id].monumentChoices);
  assert.equal(new Set(dealt).size, 6);
  assert.equal(code(() => name(s, 'wood')), 'WRONG_PHASE');
  assert.equal(code(() => applyAction(s, 'a', { type: 'keepMonument', monument: dealt[5] })), 'INVALID_MONUMENT');
  const view = getPlayerView(s, 'a');
  assert.equal(view.players.b.monumentChoices, 2);
  assert.ok(Array.isArray(view.players.a.monumentChoices));
  for (const id of ['a', 'b', 'c']) s = applyAction(s, id, { type: 'keepMonument', monument: s.players[id].monumentChoices[0] });
  assert.equal(s.phase, 'name');
  assert.equal(getPlayerView(s, 'a').players.b.monument, true);
  assert.equal(code(() => applyAction(s, 'a', { type: 'keepMonument', monument: 'x' })), 'WRONG_PHASE');
});

test('Town Hall: the Mayor draws for 2 rounds, then players choose', () => {
  let s = createGame({ players: ['a', 'b'], variant: 'townHall', seed: 4, buildings: SUPPLY });
  assert.equal(s.deck.discard.length, 5);
  assert.equal(s.deck.draw.length, 9, 'one card is drawn for round 1');
  assert.equal(s.phase, 'turns');
  assert.ok(RESOURCES.includes(s.named));
  const first = s.named;
  s = place(s, 'a', [0, 0]);
  assert.deepEqual(s.players.a.grid[0][0], { cube: first });
  s = place(s, 'b', [0, 0]); s = done(s, 'a'); s = done(s, 'b');
  assert.equal(s.round, 2);
  assert.equal(s.deck.discard.length, 6);
  s = place(s, 'a', [0, 1]); s = place(s, 'b', [0, 1]); s = done(s, 'a'); s = done(s, 'b');
  assert.equal(s.round, 3);
  assert.equal(s.named, null);
  assert.equal(s.choosing, true);
  assert.equal(code(() => place(s, 'a', [1, 1])), 'INVALID_RESOURCE');
  s = place(s, 'a', [1, 1], { resource: 'glass' });
  s = place(s, 'b', [1, 1], { resource: 'wood' });
  assert.equal(s.players.a.grid[1][1].cube, 'glass');
  assert.equal(s.players.b.grid[1][1].cube, 'wood');
  s = done(s, 'a'); s = done(s, 'b');
  assert.equal(s.round, 4);
  assert.ok(RESOURCES.includes(s.named));
  assert.equal(s.masterBuilder, null);
});

test('Town Hall: an empty draw pile is rebuilt from the discards with the top 5 set aside face-down', () => {
  let s = createGame({ players: ['a', 'b'], variant: 'townHall', seed: 4, buildings: SUPPLY });
  s.deck.draw = [];
  s.deck.discard = ['wood', 'wood', 'wood', 'brick', 'brick', 'brick', 'glass', 'glass', 'glass', 'stone'];
  s.deck.shown = 'wheat';
  s = place(s, 'a', [0, 0]); s = place(s, 'b', [0, 0]);
  s = done(s, 'a'); s = done(s, 'b');
  assert.equal(s.round, 2);
  assert.equal(s.deck.discard.length, 5);
  assert.equal(s.deck.draw.length, 5);
  assert.ok(RESOURCES.includes(s.named));
  assert.equal(s.deck.shown, s.named);
});
function skillFor(total) {
  const levels = [[38, 'Master Architect'], [32, 'Town Planner'], [25, 'Engineer'], [18, 'Carpenter'], [10, "Builder's Apprentice"]];
  return (levels.find(([min]) => total >= min) ?? [0, 'Aspiring Architect'])[1];
}

test('Solo: choose 1 of 3 revealed cards and the used card goes to the bottom of the pile', () => {
  const s = createGame({ players: ['solo'], seed: 9, buildings: SUPPLY });
  assert.equal(s.config.variant, 'solo');
  assert.equal(s.masterBuilder, null);
  assert.equal(s.deck.revealed.length, 3);
  assert.equal(code(() => place(s, 'solo', [0, 0], { card: 'zzz' })), 'INVALID_CARD');
  assert.equal(code(() => place(s, 'solo', [0, 0])), 'INVALID_CARD');
  const card = s.deck.revealed[1];
  const next = place(s, 'solo', [0, 0], { card });
  assert.deepEqual(next.players.solo.grid[0][0], { cube: card });
  assert.equal(next.deck.revealed.length, 3);
  assert.equal(next.deck.draw[next.deck.draw.length - 1], card);
  assert.equal(next.deck.draw.length + next.deck.revealed.length, 15);
});

test('Solo: a finished game reports the skill level from the chart', () => {
  const s = simulate({ players: ['solo'], seed: 2 }, 5);
  assert.equal(s.phase, 'ended');
  assert.equal(skillFor(s.result.scores.solo.total), s.result.skill);
  for (const [total, skill] of [[38, 'Master Architect'], [37, 'Town Planner'], [32, 'Town Planner'], [31, 'Engineer'], [25, 'Engineer'], [24, 'Carpenter'], [18, 'Carpenter'], [17, "Builder's Apprentice"], [10, "Builder's Apprentice"], [9, 'Aspiring Architect']]) {
    assert.equal(skillFor(total), skill);
  }
});

test('Solo: reports the final score only when the player completes the game', () => {
  const inProgress = createGame({ players: ['solo'], seed: 2 });
  assert.equal(result(inProgress), null);
  assert.equal(result(removePlayer(inProgress, 'solo')), null);

  const finished = simulate({ players: ['solo'], seed: 2 }, 5);
  assert.deepEqual(result(finished), {
    kind: 'solo', mode: 'solo', players: ['solo'], score: finished.result.scores.solo.total,
  });
});

test('Solo: a coin changes the chosen card to another resource', () => {
  let s = createGame({ players: ['solo'], seed: 9, fortune: true, buildings: SUPPLY });
  s.players.solo.coins = 1;
  const card = s.deck.revealed[0];
  const other = RESOURCES.find(r => r !== card);
  s = place(s, 'solo', [0, 0], { card, via: 'coin', resource: other });
  assert.deepEqual(s.players.solo.grid[0][0], { cube: other });
  assert.equal(s.players.solo.coins, 0);
});


test('Solo removes the Inn, Bank, Fort Ironweed and Opaleye\'s Watch from the supply', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = createGame({ players: ['solo'], seed, allowPartial: true });
    assert.ok(!s.supply.includes('inn') && !s.supply.includes('bank'));
  }
  assert.equal(code(() => createGame({ players: ['solo'], variant: 'standard' })), 'INVALID_VARIANT');
  assert.equal(code(() => createGame({ players: ['a', 'b'], variant: 'solo' })), 'INVALID_VARIANT');
});

test('a random charter draws one building per type plus the Cottage, and at most 4 Fortune buildings as fortune p2 recommends', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const s = createGame({ players: ['a', 'b'], seed, fortune: true, allowPartial: true });
    assert.equal(s.supply.length, 7);
    assert.equal(s.supply[0], 'cottage');
    assert.equal(new Set(s.supply.slice(1).map(id => CARDS[id].type)).size, 6);
    assert.ok(s.supply.filter(id => CARDS[id].pack === 'fortune').length <= 4);
    for (const id of s.supply) assert.notEqual(CARDS[id].status, 'unimplemented');
  }
  assert.equal(code(() => createGame({ players: ['a', 'b'], buildings: ['farm', 'granary', 'well', 'chapel', 'tavern', 'theater'] })), 'INVALID_SUPPLY');
  assert.equal(code(() => createGame({ players: ['a', 'b'], buildings: ['root_cellar', ...SUPPLY.slice(1)] })), 'INVALID_SUPPLY', 'Fortune cards need the expansion');
  assert.equal(code(() => createGame({ players: ['a'].concat([]), variant: 'standard' })), 'INVALID_VARIANT');
  assert.equal(code(() => createGame({ players: ['a', 'a'] })), 'INVALID_PLAYERS');
  assert.equal(code(() => createGame({ players: Array.from({ length: 7 }, (_, i) => `p${i}`) })), 'INVALID_PLAYERS');
});

test('player views hide the seed and other players\' unplayed monuments, and show the public boards', () => {
  const s = createGame({ players: ['a', 'b'], seed: 3, variant: 'townHall' });
  const v = getPlayerView(s, 'a');
  assert.equal(v.rng, undefined);
  assert.equal(v.deck.draw, undefined);
  assert.equal(typeof v.deck.drawCount, 'number');
  assert.ok(v.projected.scores.a);
  assert.equal(v.viewer, 'a');
  assert.deepEqual(v.players.b.grid, s.players.b.grid);
});

test('every legal action is accepted and keeps invariants', () => {
  let s = start(3, { fortune: true, cavern: true });
  let seen = 0;
  for (let i = 0; i < 40 && s.phase !== 'ended'; i++) {
    for (const id of s.order) {
      const legal = getLegalActions(s, id);
      for (const a of legal.slice(0, 40)) { assertInvariants(applyAction(s, id, a)); seen++; }
      if (legal.length) { s = applyAction(s, id, legal.find(a => a.type === 'done') ?? legal.find(a => a.type === 'name') ?? legal.find(a => a.type === 'place')); break; }
    }
  }
  assert.ok(seen > 100);
});

test('full simulated games finish for every player count and variant', () => {
  const configs = [
    { players: IDS.slice(0, 2) }, { players: IDS.slice(0, 3) }, { players: IDS.slice(0, 4) }, { players: IDS.slice(0, 6) },
    { players: IDS.slice(0, 3), fortune: true }, { players: IDS.slice(0, 3), cavern: true },
    { players: IDS.slice(0, 3), fortune: true, cavern: true, allowPartial: true },
    { players: IDS.slice(0, 3), monuments: true, allowUnimplemented: true },
    { players: IDS.slice(0, 2), variant: 'townHall' }, { players: IDS.slice(0, 2), variant: 'townHall', fortune: true },
    { players: ['solo'] }, { players: ['solo'], fortune: true }, { players: ['solo'], monuments: true },
  ];
  for (const [i, config] of configs.entries()) {
    for (let seed = 1; seed <= 6; seed++) {
      const s = simulate({ ...config, seed }, seed * 7 + i);
      assert.equal(s.phase, 'ended');
      assert.ok(s.result.winners.length >= 1);
      for (const id of s.order) {
        assert.ok(Number.isInteger(s.result.scores[id].total));
        assert.equal(s.players[id].status, 'complete');
      }
      assert.ok(s.result.winners.every(w => s.result.ranking.includes(w)));
    }
  }
});

test('simulated games are deterministic for one seed and policy', () => {
  const a = simulate({ players: ['a', 'b', 'c'], seed: 5 }, 3);
  const b = simulate({ players: ['a', 'b', 'c'], seed: 5 }, 3);
  assert.deepEqual(a.result, b.result);
});

test('a failed action leaves the stored state untouched', () => {
  const s = name(start(2), 'wood');
  const before = JSON.stringify(s);
  assert.throws(() => place(s, 'a', [9, 9]));
  assert.throws(() => applyAction(s, 'zzz', { type: 'done' }));
  assert.throws(() => applyAction(s, 'a', { type: 'bogus' }));
  assert.equal(JSON.stringify(s), before);
});

test('Feast Hall in a 2-player game: 3 to the player with the most, 2 to the least, 2 each when tied', () => {
  const run = (a, b) => {
    const s = start(2);
    s.players.a.grid = board(Array.from({ length: a }, (_, i) => ['feast_hall', 0, i]));
    s.players.b.grid = board(Array.from({ length: b }, (_, i) => ['feast_hall', 0, i]));
    const { scores } = projectScores(s);
    return [scores.a.rows[0]?.vp, scores.b.rows[0]?.vp];
  };
  assert.deepEqual(run(2, 1), [3, 2]);
  assert.deepEqual(run(1, 2), [2, 3]);
  assert.deepEqual(run(2, 2), [2, 2]);
  assert.deepEqual(run(1, 0), [3, undefined]);
});

test('Theater sees Barrett Castle as a Cottage, not as a monument', () => {
  assert.deepEqual(vpOf([['theater', 0, 0], ['barrett_castle', 0, 1]], 'theater'), [1]);
  assert.deepEqual(vpOf([['theater', 0, 0], ['barrett_castle', 0, 1], ['cottage', 0, 2], ['cottage', 1, 0]], 'theater'), [1], 'Castle and Cottages are one type');
  assert.deepEqual(vpOf([['theater', 0, 0], ['barrett_castle', 0, 1], ['archive_second_age', 1, 0]], 'theater'), [2], 'another monument is its own type');
});

test('Trading Posts: several can stand in one layout, and at least one real cube is required', () => {
  const s = start(2);
  s.players.a.grid = board([['trading_post', 0, 0], ['trading_post', 0, 1]]);
  assert.equal(findMatches(s.players.a.grid, CARDS.well).length, 0, 'two Posts alone cannot build a Well');
  s.players.a.grid = board([['trading_post', 0, 0], ['trading_post', 0, 1]]);
  s.players.a.grid[1][0] = { cube: 'wood' };
  assert.equal(findMatches(s.players.a.grid, CARDS.farm).length, 0, 'one cube is not enough for the bottom row');
  s.players.a.grid[1][1] = { cube: 'wood' };
  assert.ok(findMatches(s.players.a.grid, CARDS.farm).some(m => m.cells.length === 4 && m.consumed.length === 2), 'two Posts and two cubes build a Farm and stay');
});

test('Architect\'s Guild may place the same building type twice', () => {
  let s = start(2, { monuments: true, allowUnimplemented: true });
  s.players.a.monumentChoices = ['architects_guild', 'cathedral_of_caterina'];
  s = applyAction(s, 'a', { type: 'keepMonument', monument: 'architects_guild' });
  s = applyAction(s, 'b', { type: 'keepMonument', monument: s.players.b.monumentChoices[0] });
  s = name(s, 'wood');
  s = place(s, 'a', [3, 3]);
  cubes(s, 'a', ['..G.', '.HS.', 'WB..', '....']);
  for (const c of [0, 1]) s.players.a.grid[3][c] = { building: 'cottage' };
  s = buildAction(s, 'a', 'architects_guild', [[0, 2], [1, 1], [1, 2], [2, 0], [2, 1]], [2, 1]);
  s = applyAction(s, 'a', { type: 'guildReplace', cell: [3, 0], building: 'well' });
  s = applyAction(s, 'a', { type: 'guildReplace', cell: [3, 1], building: 'well' });
  assert.deepEqual([s.players.a.grid[3][0].building, s.players.a.grid[3][1].building], ['well', 'well']);
});
