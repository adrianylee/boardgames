import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, getLegalActions, getPlayerView, projectScores, assertInvariants } from '../src/engine.js';
import { scoreTown, feeding } from '../src/scoring.js';
import { CARDS, LETTERS, MONUMENTS } from '../src/content.js';

const SUPPLY = ['farm', 'well', 'chapel', 'tavern', 'theater', 'factory'];
const code = fn => { try { fn(); } catch (e) { return e.code; } return null; };
function board(spec) {
  const grid = Array.from({ length: 4 }, () => Array(4).fill(null));
  for (const [id, r, c, extra] of spec) grid[r][c] = { building: id, ...(extra ?? {}) };
  return grid;
}
const vpOf = (spec, id, ctx) => scoreTown(board(spec), ctx).rows.filter(r => r.id === id).map(r => r.vp);
function cubes(s, id, rows) {
  rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') s.players[id].grid[r][c] = { cube: LETTERS[ch] }; }));
}
const name = (s, resource) => applyAction(s, s.masterBuilder, { type: 'name', resource });
const place = (s, id, cell) => applyAction(s, id, { type: 'place', cell });
const build = (s, id, building, cells, at, extra = {}) => applyAction(s, id, { type: 'build', building, cells, at, ...extra });

// Each player keeps a monument. Player a keeps `monument`.
function withMonument(monument, options = {}) {
  let s = createGame({ players: ['a', 'b', 'c'], seed: 3, buildings: SUPPLY, monuments: true, ...options });
  s.players.a.monumentChoices = [monument, s.players.a.monumentChoices.find(m => m !== monument)];
  for (const id of s.order) s = applyAction(s, id, { type: 'keepMonument', monument: s.players[id].monumentChoices[0] });
  return s;
}
// Name wood, have b and c place, and leave a ready to build after placing at `aCell`.
function readyToBuild(s, aCell = [3, 3]) {
  s = name(s, 'wood');
  s = place(s, 'a', aCell);
  return s;
}

test('monument dealing: 2 each from the full pool for 1 to 6 players, base plus Fortune with the toggle', () => {
  const base = MONUMENTS.filter(m => m.pack === 'base').map(m => m.id);
  assert.equal(base.length, 14, 'the 14 known base monuments');
  assert.equal(MONUMENTS.length, 24);
  assert.ok(MONUMENTS.every(m => m.status === 'complete'));
  for (let n = 2; n <= 6; n++) {
    for (let seed = 1; seed <= 20; seed++) {
      const ids = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n);
      const fortune = seed % 2 === 0;
      const s = createGame({ players: ids, seed, monuments: true, fortune });
      assert.deepEqual(s.monumentDeal, { perPlayer: 2, pool: fortune ? 24 : 14 });
      const dealt = ids.flatMap(id => s.players[id].monumentChoices);
      assert.equal(dealt.length, n * 2);
      assert.equal(new Set(dealt).size, dealt.length, 'no card is dealt twice');
      if (!fortune) for (const m of dealt) assert.ok(base.includes(m), `${m} is a base monument`);
      assert.equal(s.phase, 'setup');
    }
  }
  for (let seed = 1; seed <= 30; seed++) {
    const solo = createGame({ players: ['solo'], seed, monuments: true });
    assert.equal(solo.monumentDeal.pool, 12, "Solo removes Fort Ironweed and Opaleye's Watch");
    assert.ok(!solo.players.solo.monumentChoices.some(m => ['fort_ironweed', 'opaleyes_watch'].includes(m)));
    assert.equal(createGame({ players: ['solo'], seed, monuments: true, fortune: true }).monumentDeal.pool, 21, 'Solo with Fortune also removes Southern Semaphore');
  }
});

test('monument choice is a pending decision that hides the other card from opponents', () => {
  const s = createGame({ players: ['a', 'b'], seed: 8, monuments: true });
  const view = getPlayerView(s, 'a');
  assert.deepEqual(view.pending, { kind: 'keepMonument', monuments: s.players.a.monumentChoices });
  assert.equal(view.players.b.monumentChoices, 2);
  assert.deepEqual(getLegalActions(s, 'a').map(a => a.monument), s.players.a.monumentChoices);
  const kept = applyAction(s, 'a', { type: 'keepMonument', monument: s.players.a.monumentChoices[1] });
  assert.equal(getPlayerView(kept, 'a').pending, null, 'waiting for the other player');
  assert.equal(kept.players.a.monumentChoices, null, 'the other card is discarded');
});

test('only the kept monument can be built, and only once', () => {
  let s = withMonument('mandras_palace');
  s = readyToBuild(s);
  cubes(s, 'a', ['HG..', 'BW..', '....', '....']);
  assert.ok(getLegalActions(s, 'a').filter(a => a.building && CARDS[a.building].monument).every(a => a.building === 'mandras_palace'));
  s = build(s, 'a', 'mandras_palace', [[0, 0], [0, 1], [1, 0], [1, 1]], [0, 0]);
  cubes(s, 'a', ['..HG', '..BW', '....', '....']);
  assert.equal(code(() => build(s, 'a', 'mandras_palace', [[0, 2], [0, 3], [1, 2], [1, 3]], [0, 2])), 'NOT_AVAILABLE');
  assert.equal(code(() => build(s, 'a', 'archive_second_age', [[0, 2], [0, 3], [1, 2], [1, 3]], [0, 2])), 'NOT_AVAILABLE');
});

test('Archive of the Second Age: 1 VP per unique building type in town, wherever it is', () => {
  const spec = [['archive_second_age', 3, 3], ['cottage', 0, 0], ['cottage', 2, 2], ['well', 0, 3], ['farm', 1, 1]];
  assert.deepEqual(vpOf(spec, 'archive_second_age'), [3]);
  assert.deepEqual(vpOf([['archive_second_age', 0, 0]], 'archive_second_age'), [0]);
  assert.deepEqual(vpOf([['archive_second_age', 0, 0], ['barrett_castle', 3, 3], ['cottage', 3, 0]], 'archive_second_age'), [1], 'the Castle is a Cottage type');
});

test('Barrett Castle: 5 VP when fed with 1 feeding, and counts as 2 Cottages for other buildings', () => {
  assert.deepEqual(vpOf([['barrett_castle', 0, 0]], 'barrett_castle'), [0]);
  assert.deepEqual(vpOf([['barrett_castle', 0, 0], ['farm', 3, 3]], 'barrett_castle'), [5]);
  const farm = board([['farm', 3, 3], ['barrett_castle', 0, 0], ['cottage', 0, 1], ['cottage', 0, 2], ['cottage', 0, 3], ['cottage', 1, 0]]);
  assert.equal(feeding(farm).fed.size, 4, 'one Farm feeds the Castle and 3 Cottages');
  assert.deepEqual(vpOf([['well', 1, 0], ['barrett_castle', 0, 0]], 'well'), [2]);
  assert.deepEqual(vpOf([['temple', 1, 0], ['barrett_castle', 0, 0], ['farm', 3, 3]], 'temple'), [4], 'a fed Castle is 2 fed Cottages');
  assert.deepEqual(vpOf([['chapel', 2, 2], ['barrett_castle', 0, 0], ['farm', 3, 3]], 'chapel'), [2]);
  assert.deepEqual(vpOf([['theater', 0, 0], ['barrett_castle', 0, 1], ['cottage', 1, 0]], 'theater'), [1], 'Theater sees one Cottage type');
  assert.equal(feeding(board([['greenhouse', 3, 3], ['cottage', 0, 0], ['barrett_castle', 0, 1], ['cottage', 0, 2]])).fed.size, 3, 'the Castle joins a Cottage group');
  assert.equal(feeding(board([['root_cellar', 3, 3], ['barrett_castle', 0, 1], ['cottage', 0, 2]]), 1, true).fed.size, 2);
});

test('Fort Ironweed: 7 VP, and its owner is skipped as Master Builder unless only Fort owners remain', () => {
  assert.deepEqual(vpOf([['fort_ironweed', 0, 0]], 'fort_ironweed'), [7]);
  let s = withMonument('fort_ironweed');
  s = readyToBuild(s);
  cubes(s, 'a', ['H.B.', 'SWS.', '....', '....']);
  s = build(s, 'a', 'fort_ironweed', [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]], [1, 1]);
  for (const id of ['b', 'c']) s = place(s, id, [0, 0]);
  for (const id of s.order) s = applyAction(s, id, { type: 'done' });
  assert.equal(s.masterBuilder, 'b');
  const playRound = (finish = []) => {
    s = name(s, 'wood');
    for (const id of s.order) s = place(s, id, getLegalActions(s, id).find(a => a.type === 'place' && !a.via).cell);
    for (const id of finish) Object.assign(s.players[id], { status: 'complete', step: 'complete', completedRound: s.round });
    for (const id of s.order) if (s.players[id].status === 'active') s = applyAction(s, id, { type: 'done' });
  };
  playRound();
  playRound();
  assert.equal(s.masterBuilder, 'b', 'c passes the hammer past a back to b');
  assert.equal(s.players.a.mbTurns, 1);
  playRound(['b', 'c']);
  assert.equal(s.masterBuilder, 'a', 'the last player names even with Fort Ironweed');
  assertInvariants(s);
});

test('Grove University: 3 VP and one free charter building on any empty square, with its effects', () => {
  assert.deepEqual(vpOf([['grove_university', 0, 0]], 'grove_university'), [3]);
  let s = withMonument('grove_university', { fortune: true });
  s = readyToBuild(s);
  cubes(s, 'a', ['.B..', 'SGS.', '....', '....']);
  s = build(s, 'a', 'grove_university', [[0, 1], [1, 0], [1, 1], [1, 2]], [1, 1]);
  assert.deepEqual(getPlayerView(s, 'a').pending, { kind: 'grove', empty: 14 });
  const legal = getLegalActions(s, 'a');
  assert.ok(legal.every(a => a.type === 'grovePlace'), 'the placement is mandatory');
  assert.ok(!legal.some(a => CARDS[a.building].monument), 'no monuments');
  assert.ok(legal.some(a => a.building === 'factory' && a.choose));
  assert.equal(code(() => applyAction(s, 'a', { type: 'done' })), 'WRONG_STEP');
  assert.equal(code(() => applyAction(s, 'a', { type: 'grovePlace', building: 'farm', cell: [1, 1] })), 'CELL_OCCUPIED');
  assert.equal(code(() => applyAction(s, 'a', { type: 'grovePlace', building: 'mandras_palace', cell: [2, 2] })), 'NOT_AVAILABLE');
  assert.equal(code(() => applyAction(s, 'a', { type: 'grovePlace', building: 'factory', cell: [2, 2] })), 'INVALID_RESOURCE');
  s = applyAction(s, 'a', { type: 'grovePlace', building: 'factory', cell: [2, 2], choose: 'stone' });
  assert.deepEqual(s.players.a.grid[2][2], { building: 'factory', res: 'stone' });
  assert.equal(getPlayerView(s, 'a').pending.kind, 'build');
  assert.equal(s.players.a.built, 1, 'the free building is not a construction for coins');
  const full = withMonument('grove_university');
  let f = readyToBuild(full, [3, 3]);
  cubes(f, 'a', ['WBWW', 'SGSW', 'WWWW', 'WWW.']);
  f = build(f, 'a', 'grove_university', [[0, 1], [1, 0], [1, 1], [1, 2]], [1, 1]);
  assert.deepEqual(getPlayerView(f, 'a').pending, { kind: 'grove', empty: 3 }, 'from a full town the freed squares take the free building');
});

test('Mandras Palace: 2 VP per unique adjacent building type, never diagonal', () => {
  const spec = [['mandras_palace', 1, 1], ['cottage', 0, 1], ['cottage', 1, 0], ['well', 1, 2], ['farm', 2, 1], ['tavern', 0, 0]];
  assert.deepEqual(vpOf(spec, 'mandras_palace'), [6]);
  assert.deepEqual(vpOf([['mandras_palace', 0, 0]], 'mandras_palace'), [0]);
});

test('Shrine of the Elder Tree: VP fixed at construction from the buildings already in town', () => {
  const table = [0, 1, 2, 3, 4, 5, 8, 8, 8];
  for (const [n, vp] of table.entries()) {
    let s = withMonument('shrine_elder_tree');
    s = readyToBuild(s);
    cubes(s, 'a', ['BHS.', 'WGW.', '....', '....']);
    const spots = [[2, 0], [2, 1], [2, 2], [2, 3], [3, 0], [3, 1], [3, 2], [0, 3], [1, 3]];
    for (const [r, c] of spots.slice(0, n)) s.players.a.grid[r][c] = { building: 'well' };
    s = build(s, 'a', 'shrine_elder_tree', [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]], [0, 0]);
    assert.equal(s.players.a.grid[0][0].vp, vp, `${n} buildings before`);
  }
  assert.deepEqual(vpOf([['shrine_elder_tree', 0, 0, { vp: 4 }], ['well', 3, 3]], 'shrine_elder_tree'), [4], 'later buildings do not change it');
});

test('Silva Forum: 1 VP plus the size of the largest contiguous same-type group', () => {
  const spec = [['silva_forum', 3, 3], ['cottage', 0, 0], ['cottage', 0, 1], ['cottage', 1, 1], ['well', 2, 0], ['well', 3, 0], ['cottage', 3, 1]];
  assert.deepEqual(vpOf(spec, 'silva_forum'), [4]);
  assert.deepEqual(vpOf([['silva_forum', 0, 0]], 'silva_forum'), [1]);
  assert.deepEqual(vpOf([['silva_forum', 0, 0], ['cottage', 1, 0], ['barrett_castle', 1, 1]], 'silva_forum'), [4], 'the Castle is 2 Cottages');
  assert.deepEqual(vpOf([['silva_forum', 0, 1], ['well', 0, 0], ['well', 0, 2]], 'silva_forum'), [2], 'the Forum does not join groups');
});

test('The Starloom: 6, 3 or 2 VP by completion order, with same-round ties sharing the higher value', () => {
  for (const [rank, vp] of [[1, 6], [2, 3], [3, 2], [4, 0]]) assert.deepEqual(vpOf([['the_starloom', 0, 0]], 'the_starloom', { completionRank: rank }), [vp]);
  const s = createGame({ players: ['a', 'b', 'c', 'd'], seed: 1, buildings: SUPPLY });
  for (const id of s.order) s.players[id].grid = board([['the_starloom', 0, 0]]);
  Object.assign(s.players.a, { status: 'complete', completedRound: 4 });
  Object.assign(s.players.b, { status: 'complete', completedRound: 4 });
  Object.assign(s.players.c, { status: 'complete', completedRound: 6 });
  Object.assign(s.players.d, { status: 'complete', completedRound: 9 });
  s.round = 9;
  const { scores } = projectScores(s);
  assert.deepEqual(['a', 'b', 'c', 'd'].map(id => scores[id].rows[0].vp), [6, 6, 2, 0]);
});

test("every base monument is dealt, Opaleye's Watch and Statue of the Bondmaker included", () => {
  const seen = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const s = createGame({ players: ['a', 'b', 'c', 'd', 'e', 'f'], seed, monuments: true });
    for (const id of s.order) s.players[id].monumentChoices.forEach(m => seen.add(m));
  }
  assert.deepEqual([...seen].sort(), MONUMENTS.filter(m => m.pack === 'base').map(m => m.id).sort());
});

test('Bank: holds a chosen resource, each Bank a different one, and blocks its owner from naming it', () => {
  let s = createGame({ players: ['a', 'b'], seed: 2, buildings: ['farm', 'well', 'chapel', 'tavern', 'theater', 'bank'] });
  s = name(s, 'wood');
  s = place(s, 'a', [3, 3]);
  cubes(s, 'a', ['HH..', 'WGB.', '....', '....']);
  const cells = [[0, 0], [0, 1], [1, 0], [1, 1], [1, 2]];
  assert.equal(code(() => build(s, 'a', 'bank', cells, [0, 0])), 'INVALID_RESOURCE');
  s = build(s, 'a', 'bank', cells, [0, 0], { choose: 'brick' });
  assert.deepEqual(s.players.a.grid[0][0], { building: 'bank', res: 'brick' });
  cubes(s, 'a', ['....', '....', 'HH..', 'WGB.']);
  const second = [[2, 0], [2, 1], [3, 0], [3, 1], [3, 2]];
  assert.equal(code(() => build(s, 'a', 'bank', second, [2, 0], { choose: 'brick' })), 'BANK_RESOURCE_USED');
  assert.ok(!getLegalActions(s, 'a').some(a => a.building === 'bank' && a.choose === 'brick'));
  s = place(s, 'b', [0, 0]);
  for (const id of ['a', 'b']) s = applyAction(s, id, { type: 'done' });
  s = name(s, 'brick');
  s = place(s, 'a', [1, 3]); s = place(s, 'b', [0, 1]);
  for (const id of ['a', 'b']) s = applyAction(s, id, { type: 'done' });
  assert.equal(s.masterBuilder, 'a');
  assert.equal(code(() => name(s, 'brick')), 'BANK_BLOCKED');
  assert.deepEqual(getLegalActions(s, 'a').map(a => a.resource), ['wood', 'wheat', 'glass', 'stone']);
  assert.deepEqual(getPlayerView(s, 'a').pending, { kind: 'name', resources: ['wood', 'wheat', 'glass', 'stone'] });
});

test('Bank: with 5 Banks every resource is blocked, so that player is skipped as Master Builder', () => {
  const five = grid => { grid.splice(0, 4, ...board(['wood', 'wheat', 'brick', 'glass', 'stone'].map((res, i) => ['bank', Math.floor(i / 4), i % 4, { res }]))); };
  let s = createGame({ players: ['a', 'b', 'c'], seed: 2, buildings: ['farm', 'well', 'chapel', 'tavern', 'theater', 'bank'] });
  assert.equal(s.masterBuilder, 'a');
  five(s.players.b.grid);
  s = name(s, 'wood');
  for (const id of ['a', 'b', 'c']) s = place(s, id, [3, 3]);
  for (const id of ['a', 'b', 'c']) s = applyAction(s, id, { type: 'done' });
  assert.equal(s.masterBuilder, 'c', 'b would be next but its 5 Banks block every resource');
  assert.equal(s.players.b.mbTurns, 0);
  assert.ok(getLegalActions(s, 'c').some(a => a.type === 'name'));
  assert.deepEqual(getLegalActions(s, 'b'), [], 'b waits while c names');
  s = name(s, 'stone');
  for (const id of ['a', 'b', 'c']) { if (s.players[id].grid.flat().every(Boolean)) continue; const at = [0, 1, 2, 3].flatMap(r => [0, 1, 2, 3].map(c => [r, c])).find(([r, c]) => !s.players[id].grid[r][c]); s = place(s, id, at); }
  for (const id of ['a', 'b', 'c']) s = applyAction(s, id, { type: 'done' });
  assert.equal(s.masterBuilder, 'a', 'the hammer goes round again without b');
});

test('Bank is dealt in random setups now that its effect is implemented', () => {
  let seen = false;
  for (let seed = 1; seed <= 60 && !seen; seed++) seen = createGame({ players: ['a', 'b'], seed }).supply.includes('bank');
  assert.ok(seen);
});

test('Shed may be placed on any empty square, not only a freed one', () => {
  let s = createGame({ players: ['a', 'b'], seed: 2, buildings: ['farm', 'shed', 'chapel', 'tavern', 'theater', 'factory'] });
  s = name(s, 'wood');
  s = place(s, 'a', [0, 0]);
  cubes(s, 'a', ['WS..', '....', '....', '...B']);
  const legal = getLegalActions(s, 'a').filter(a => a.building === 'shed');
  assert.equal(legal.length, 2 + 13, 'two freed squares and thirteen empty ones');
  assert.equal(code(() => build(s, 'a', 'shed', [[0, 0], [0, 1]], [3, 3])), 'INVALID_CELL');
  s = build(s, 'a', 'shed', [[0, 0], [0, 1]], [2, 2]);
  assert.deepEqual(s.players.a.grid[2][2], { building: 'shed' });
  assert.equal(s.players.a.grid[0][0], null);
});

test('Architect\'s Guild into a Bank respects the different-resource rule', () => {
  let s = createGame({ players: ['a', 'b'], seed: 2, buildings: ['farm', 'well', 'chapel', 'tavern', 'theater', 'bank'], monuments: true });
  s.players.a.monumentChoices = ['architects_guild', 'mandras_palace'];
  for (const id of s.order) s = applyAction(s, id, { type: 'keepMonument', monument: s.players[id].monumentChoices[0] });
  s = name(s, 'wood');
  s = place(s, 'a', [3, 3]);
  cubes(s, 'a', ['..G.', '.HS.', 'WB..', '....']);
  s.players.a.grid[3][0] = { building: 'bank', res: 'wood' };
  s.players.a.grid[3][1] = { building: 'well' };
  s = build(s, 'a', 'architects_guild', [[0, 2], [1, 1], [1, 2], [2, 0], [2, 1]], [2, 1]);
  assert.equal(code(() => applyAction(s, 'a', { type: 'guildReplace', cell: [3, 1], building: 'bank', choose: 'wood' })), 'BANK_RESOURCE_USED');
  assert.ok(!getLegalActions(s, 'a').some(a => a.building === 'bank' && a.choose === 'wood'));
  assert.deepEqual(getPlayerView(s, 'a').pending, { kind: 'guild', remaining: 2 });
  s = applyAction(s, 'a', { type: 'guildReplace', cell: [3, 1], building: 'bank', choose: 'glass' });
  assert.deepEqual(s.players.a.grid[3][1], { building: 'bank', res: 'glass' });
});

test('a Fortune game deals a full legal charter that can include the implemented Fortune feeders', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    const s = createGame({ players: ['a', 'b', 'c'], seed, fortune: true });
    assert.equal(s.supply[0], 'cottage');
    assert.equal(s.supply.length, 7);
    assert.equal(new Set(s.supply.slice(1).map(id => CARDS[id].type)).size, 6);
    for (const id of s.supply) { assert.equal(CARDS[id].status, 'complete'); seen.add(id); }
  }
  assert.ok(seen.has('root_cellar') && seen.has('tithe_barn'));
  for (let seed = 1; seed <= 50; seed++) {
    const s = createGame({ players: ['a', 'b'], seed });
    assert.ok(s.supply.every(id => CARDS[id].pack === 'base'), 'no Fortune cards without the toggle');
  }
});

test('the player view names every pending decision kind', () => {
  let s = createGame({ players: ['a', 'b'], seed: 4, buildings: SUPPLY });
  assert.deepEqual(getPlayerView(s, 'a').pending, { kind: 'name', resources: ['wood', 'wheat', 'brick', 'glass', 'stone'] });
  assert.equal(getPlayerView(s, 'b').pending, null);
  s = name(s, 'glass');
  assert.deepEqual(getPlayerView(s, 'b').pending, { kind: 'place', resource: 'glass' });
  s = place(s, 'b', [0, 0]);
  assert.deepEqual(getPlayerView(s, 'b').pending, { kind: 'build', canFinish: false });
  const solo = createGame({ players: ['solo'], seed: 4, buildings: SUPPLY });
  assert.deepEqual(getPlayerView(solo, 'solo').pending, { kind: 'place', resource: null, cards: solo.deck.revealed });
});
