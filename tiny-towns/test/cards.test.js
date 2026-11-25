// Behaviour of every card added or corrected from the card photos, and of the rules around them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, getLegalActions, getPlayerView, projectScores, assertInvariants, randomCharter, charterChoices, BASE_CHARTER } from '../src/engine.js';
import { scoreTown, feeding } from '../src/scoring.js';
import { CARDS, LETTERS, BUILDINGS } from '../src/content.js';

const IDS = ['a', 'b', 'c', 'd', 'e', 'f'];
const BASE = ['farm', 'well', 'chapel', 'tavern', 'theater', 'factory'];
const FORTUNE_A = ['root_cellar', 'mine', 'parsonage', 'schoolhouse', 'teahouse', 'museum'];
const FORTUNE_B = ['tithe_barn', 'statue', 'cathedral', 'gamblers_den', 'jeweler', 'oddity_shop'];
const code = fn => { try { fn(); } catch (e) { return e.code; } return null; };
const eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
const play = (s, id, a) => { const next = applyAction(s, id, a); assertInvariants(next); return next; };
const pending = (s, id) => getPlayerView(s, id).pending;
const legal = (s, id, type) => getLegalActions(s, id).filter(a => a.type === type);

function board(spec) {
  const grid = Array.from({ length: 4 }, () => Array(4).fill(null));
  for (const [id, r, c, extra] of spec) grid[r][c] = { building: id, ...(extra ?? {}) };
  return grid;
}
const vpOf = (spec, id, ctx) => scoreTown(board(spec), ctx).rows.filter(r => r.id === id).map(r => r.vp);
// Writes cubes onto a town. Letters are resources, '.' leaves the square as it is.
function cubes(s, id, rows) {
  rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') s.players[id].grid[r][c] = { cube: LETTERS[ch] }; }));
}
const put = (s, id, spec) => { for (const [b, r, c, extra] of spec) s.players[id].grid[r][c] = { building: b, ...(extra ?? {}) }; };
// Gives a player a monument that already stands on their town.
const own = (s, id, monument, [r, c]) => { Object.assign(s.players[id], { monument, monumentBuilt: true }); s.players[id].grid[r][c] = { building: monument }; };

// A game where player a keeps `monument` (if given), the charter is `charter`, and Fortune is on unless turned off.
function game({ charter = BASE, players = 3, monument = null, fortune = true, ...rest } = {}) {
  let s = createGame({ players: IDS.slice(0, players), seed: 5, buildings: charter, fortune, monuments: !!monument, ...rest });
  if (monument) {
    s.players.a.monumentChoices = [monument, s.players.a.monumentChoices.find(m => m !== monument)];
    for (const id of s.order) s = play(s, id, { type: 'keepMonument', monument: s.players[id].monumentChoices[0] });
  }
  return s;
}
// The Master Builder (a) names `res`, and a places it on `cell`, ready to build.
const ready = (s, cell = [3, 3], res = 'wood') => play(play(s, s.masterBuilder, { type: 'name', resource: res }), 'a', { type: 'place', cell });
function build(s, id, building, at, extra = {}) {
  const a = legal(s, id, 'build').find(x => x.building === building && (!at || eq(x.at, at)) && Object.entries(extra).every(([k, v]) => eq(x[k], v)));
  assert.ok(a, `${id} can build ${building}${at ? ` at ${at}` : ''}`);
  return play(s, id, a);
}
// Everyone still placing puts the named resource on their first empty square, then everyone ends the round.
function finishRound(s) {
  for (const id of s.order) {
    if (s.phase !== 'turns') break;
    const p = s.players[id];
    if (p.status === 'active' && p.step === 'place') s = play(s, id, legal(s, id, 'place').find(a => !a.via));
  }
  for (const id of s.order) if (s.players[id].status === 'active' && s.players[id].step === 'build' && !s.players[id].tasks.length) s = play(s, id, { type: 'done' });
  return s;
}

// ---------- Fortune buildings ----------
test('Mine and Root Cellar each give 1 coin when constructed, and neither scores VP', () => {
  let s = ready(game({ charter: FORTUNE_A }));
  cubes(s, 'a', ['WS..', 'HW..', 'SB..', '....']);
  s = build(s, 'a', 'mine', [0, 0]);
  assert.equal(s.players.a.coins, 1);
  s = build(s, 'a', 'root_cellar', [1, 0]);
  assert.equal(s.players.a.coins, 2);
  assert.deepEqual(vpOf([['mine', 0, 0], ['root_cellar', 0, 1]], 'mine'), [0]);
  assert.deepEqual(vpOf([['mine', 0, 0], ['root_cellar', 0, 1]], 'root_cellar'), [0]);
});

test('Root Cellar feeds whole rows or columns at game end for 1 coin each, and must spend while it can feed', () => {
  const grid = board([['root_cellar', 3, 3], ['cottage', 0, 0], ['cottage', 0, 1], ['cottage', 2, 0], ['eraflage_vineyard', 1, 3]]);
  const one = feeding(grid, 1, true);
  assert.equal(one.fed.length ?? one.fed.size, 2, 'the best line, row 0');
  const all = feeding(grid, 4, true);
  assert.equal(all.fed.size, 4);
  assert.equal(all.coinsSpent, 3, 'row 0, then one line each for the other two');
  assert.equal(all.coinsLeft, 1);
});

test('Tithe Barn feeds adjacent buildings free and others at 1 coin per 2, rounded up', () => {
  const grid = board([['tithe_barn', 1, 1], ['cottage', 0, 1], ['cottage', 1, 2], ['cottage', 3, 0], ['cottage', 3, 2], ['cottage', 3, 3]]);
  const free = feeding(grid, 0, true);
  assert.equal(free.fed.size, 2, 'the two adjacent Cottages cost nothing');
  const paid = feeding(grid, 4, true);
  assert.equal(paid.fed.size, 5);
  assert.equal(paid.coinsSpent, 2, '3 more Cottages cost 2 coins');
  assert.equal(scoreTown(grid, { coins: 4, fortune: true }).coinVp, 2);
});

test('Statue gives 1 coin per building type held 3 or more times, counting itself', () => {
  let s = ready(game({ charter: FORTUNE_B }));
  put(s, 'a', [['cottage', 3, 0], ['cottage', 3, 1], ['statue', 2, 2], ['statue', 2, 3]]);
  own(s, 'a', 'barrett_castle', [3, 2]);
  cubes(s, 'a', ['WS..', '....', '....', '....']);
  s = build(s, 'a', 'statue', [0, 0]);
  assert.equal(s.players.a.coins, 2, 'Cottages (Barrett Castle is 2) and the third Statue');
  assert.deepEqual(vpOf([['statue', 0, 0]], 'statue'), [0]);
});

test('Parsonage: keep coins equal to Cottages or lose them all, and 4 VP beside a fed Cottage', () => {
  const run = (coins, spec) => {
    let s = ready(game({ charter: FORTUNE_A }));
    s.players.a.coins = coins;
    put(s, 'a', spec);
    cubes(s, 'a', ['..G.', 'SHS.', '....', '....']);
    return build(s, 'a', 'parsonage', [1, 1]).players.a.coins;
  };
  assert.equal(run(2, [['cottage', 3, 0], ['cottage', 3, 1]]), 2, 'exactly 1 coin per Cottage');
  assert.equal(run(3, [['cottage', 3, 0], ['cottage', 3, 1]]), 0, 'more coins than Cottages loses them all');
  assert.equal(run(1, [['cottage', 3, 0], ['cottage', 3, 1]]), 0, 'fewer coins than Cottages loses them all');
  assert.equal(run(3, []), 3, 'no Cottages, no check');
  assert.deepEqual(vpOf([['parsonage', 0, 0], ['cottage', 0, 1], ['farm', 3, 3]], 'parsonage'), [4]);
  assert.deepEqual(vpOf([['parsonage', 0, 0], ['cottage', 0, 1]], 'parsonage'), [0], 'unfed');
});

test('Cathedral: pay 3 coins or become the charter civic building with its benefit, and 7 VP unless beside another Cathedral', () => {
  let s = ready(game({ charter: ['tithe_barn', 'mine', 'cathedral', 'tavern', 'theater', 'factory'] }));
  s.players.a.coins = 3;
  cubes(s, 'a', ['..G.', 'SGB.', '....', '....']);
  s = build(s, 'a', 'cathedral', [1, 1]);
  assert.deepEqual(pending(s, 'a'), { kind: 'cathedral', cell: [1, 1], canPay: true, civic: 'mine' });
  const paid = play(s, 'a', { type: 'cathedralPay' });
  assert.equal(paid.players.a.coins, 0);
  assert.equal(paid.players.a.grid[1][1].building, 'cathedral');
  const swapped = play(s, 'a', { type: 'cathedralSwap', cell: [1, 1] });
  assert.equal(swapped.players.a.grid[1][1].building, 'mine');
  assert.equal(swapped.players.a.coins, 4, 'the Mine still pays its coin');
  assert.equal(code(() => play(s, 'a', { type: 'cathedralSwap', cell: [3, 0] })), 'INVALID_CELL');

  let poor = ready(game({ charter: ['tithe_barn', 'shed', 'cathedral', 'tavern', 'theater', 'factory'] }));
  cubes(poor, 'a', ['..G.', 'SGB.', '....', '....']);
  poor = build(poor, 'a', 'cathedral', [1, 1]);
  assert.equal(pending(poor, 'a').canPay, false);
  assert.ok(!legal(poor, 'a', 'cathedralPay').length);
  assert.ok(legal(poor, 'a', 'cathedralSwap').some(a => eq(a.cell, [3, 0])), 'a Shed may go on any open square');
  poor = play(poor, 'a', { type: 'cathedralSwap', cell: [3, 0] });
  assert.equal(poor.players.a.grid[1][1], null);
  assert.equal(poor.players.a.grid[3][0].building, 'shed');

  assert.deepEqual(vpOf([['cathedral', 0, 0]], 'cathedral'), [7]);
  assert.deepEqual(vpOf([['cathedral', 0, 0], ['cathedral', 0, 1]], 'cathedral'), [0, 0]);
  assert.deepEqual(vpOf([['cathedral', 0, 0], ['chapel', 0, 1]], 'cathedral'), [7], 'another chapel-type building is fine');
});

test('Schoolhouse: 2 VP beside a fed Cottage, +2 with at least as many coins as the player on the right', () => {
  const s = game({ charter: FORTUNE_A, players: 2 });
  s.players.a.grid = board([['schoolhouse', 0, 0], ['cottage', 0, 1], ['farm', 3, 3]]);
  const vp = (mine, theirs) => {
    s.players.a.coins = mine; s.players.b.coins = theirs;
    return projectScores(s).scores.a.rows.find(r => r.id === 'schoolhouse').vp;
  };
  assert.equal(vp(0, 0), 4, 'both at 0 coins scores the bonus');
  assert.equal(vp(2, 2), 4);
  assert.equal(vp(1, 2), 2);
  s.players.a.grid = board([['schoolhouse', 0, 0], ['cottage', 3, 0], ['farm', 3, 3]]);
  assert.equal(vp(4, 0), 0, 'no fed Cottage beside it, no bonus either');
});

test("Gamblers' Den gives 2 coins only to a builder holding exactly 1, without spending it", () => {
  for (const [coins, after] of [[1, 3], [0, 0], [2, 2]]) {
    let s = ready(game({ charter: FORTUNE_B }));
    s.players.a.coins = coins;
    cubes(s, 'a', ['BWG.', '....', '....', '....']);
    s = build(s, 'a', 'gamblers_den', [0, 0]);
    assert.equal(s.players.a.coins, after, `${coins} coin${coins === 1 ? '' : 's'}`);
  }
  assert.deepEqual(vpOf([['gamblers_den', 0, 0]], 'gamblers_den'), [2]);
});

test('Teahouse gives 1 coin per other unique type in its row or its column, whichever is more', () => {
  let s = ready(game({ charter: FORTUNE_A }));
  put(s, 'a', [['cottage', 1, 3], ['mine', 2, 1], ['cottage', 3, 1]]);
  cubes(s, 'a', ['.H..', 'WGW.', '....', '....']);
  s = build(s, 'a', 'teahouse', [1, 1]);
  assert.equal(s.players.a.coins, 2, 'column: Mine and Cottage; row: only a Cottage');
  assert.deepEqual(vpOf([['teahouse', 0, 0]], 'teahouse'), [1]);
});

test('Jeweler: spend 1 coin, or every other player gains 1 at round end, completed towns included', () => {
  let s = ready(game({ charter: FORTUNE_B }));
  s.players.a.coins = 2;
  cubes(s, 'a', ['.S..', 'BGB.', '....', '....']);
  assert.equal(build(s, 'a', 'jeweler', [1, 1]).players.a.coins, 1);

  let broke = ready(game({ charter: FORTUNE_B }));
  Object.assign(broke.players.c, { status: 'complete', step: 'complete', completedRound: 1 });
  cubes(broke, 'a', ['.S..', 'BGB.', '....', '....']);
  broke = build(broke, 'a', 'jeweler', [1, 1]);
  assert.equal(broke.players.b.coins, 0, 'paid at the end of the round, not before');
  broke = finishRound(broke);
  assert.equal(broke.round, 2);
  assert.deepEqual(['a', 'b', 'c'].map(id => broke.players[id].coins), [0, 1, 1]);
  assert.deepEqual(vpOf([['jeweler', 0, 0]], 'jeweler'), [4]);

  let solo = createGame({ players: ['solo'], seed: 3, fortune: true, buildings: FORTUNE_B.map(id => (id === 'oddity_shop' ? 'factory' : id)) });
  solo = play(solo, 'solo', { type: 'place', card: solo.deck.revealed[0], cell: [3, 3] });
  cubes(solo, 'solo', ['.S..', 'BGB.', '....', '....']);
  assert.ok(!legal(solo, 'solo', 'build').some(a => a.building === 'jeweler'), 'in Solo it needs a coin to construct');
  solo.players.solo.coins = 1;
  assert.ok(legal(solo, 'solo', 'build').some(a => a.building === 'jeweler'));
});

test('Museum holds 2 chosen resources and trades another player\'s named one for a coin, instead of placing it', () => {
  let s = ready(game({ charter: FORTUNE_A }));
  cubes(s, 'a', ['SHW.', 'B.B.', '....', '....']);
  const choices = legal(s, 'a', 'build').filter(a => a.building === 'museum' && eq(a.at, [0, 0]));
  assert.equal(choices.length, 15, 'every pair of resources, same or different');
  s = build(s, 'a', 'museum', [0, 0], { choose: ['wood', 'glass'] });
  assert.deepEqual(s.players.a.grid[0][0], { building: 'museum', stored: ['wood', 'glass'] });
  assert.deepEqual(vpOf([['museum', 0, 0, { stored: ['wood', 'wood'] }]], 'museum'), [0]);

  let t = game({ charter: FORTUNE_A });
  put(t, 'b', [['museum', 0, 0, { stored: ['wood', 'glass'] }]]);
  t = play(t, 'a', { type: 'name', resource: 'wood' });
  assert.equal(code(() => play(t, 'a', { type: 'place', via: 'museum' })), 'NOT_ALLOWED', 'not for the Master Builder');
  t = play(t, 'b', { type: 'place', via: 'museum' });
  assert.equal(t.players.b.coins, 1);
  assert.equal(t.players.b.grid.flat().filter(c => c?.cube).length, 0, 'nothing placed');
  assert.equal(pending(t, 'b').kind, 'build');
  let u = play(game({ charter: FORTUNE_A }), 'a', { type: 'name', resource: 'brick' });
  put(u, 'b', [['museum', 0, 0, { stored: ['wood', 'glass'] }]]);
  assert.ok(!getLegalActions(u, 'b').some(a => a.via === 'museum'));
  assert.equal(code(() => play(u, 'b', { type: 'place', via: 'museum' })), 'NO_MUSEUM');
});

test('Oddity Shop stores 1 named resource, and the next Master Builder may take it for a coin before naming', () => {
  let s = game({ charter: FORTUNE_B });
  put(s, 'b', [['oddity_shop', 0, 0, { stored: [] }]]);
  s = play(s, 'a', { type: 'name', resource: 'glass' });
  s = play(s, 'b', { type: 'place', via: 'oddity', shop: [0, 0] });
  assert.deepEqual(s.players.b.grid[0][0].stored, ['glass']);
  assert.equal(code(() => play(s, 'c', { type: 'place', via: 'oddity', shop: [0, 0] })), 'NO_ODDITY_SHOP');
  assert.deepEqual(vpOf([['oddity_shop', 0, 0, { stored: [] }]], 'oddity_shop'), [2]);

  let t = createGame({ players: ['a', 'b', 'c'], seed: 5, buildings: FORTUNE_B, fortune: true, firstPlayer: 'c' });
  put(t, 'b', [['oddity_shop', 2, 2, { stored: ['glass'] }]]);
  assert.deepEqual(pending(t, 'c').oddity, [{ from: 'b', shop: [2, 2], resource: 'glass' }]);
  assert.ok(!pending(t, 'a'), 'only the Master Builder');
  t = play(t, 'c', { type: 'oddityTake', from: 'b', shop: [2, 2], cell: [1, 1] });
  assert.deepEqual(t.players.c.grid[1][1], { cube: 'glass' });
  assert.equal(t.players.c.coins, 1);
  assert.deepEqual(t.players.b.grid[2][2].stored, []);
  assert.equal(t.phase, 'name', 'still names this round');
  assert.ok(!legal(t, 'c', 'oddityTake').length, 'once per Master Builder turn');

  let full = createGame({ players: ['a', 'b', 'c'], seed: 5, buildings: FORTUNE_B, fortune: true, firstPlayer: 'c' });
  put(full, 'b', [['oddity_shop', 2, 2, { stored: ['glass'] }]]);
  cubes(full, 'c', ['WWWW', 'WWWW', 'WWWW', 'WWW.']);
  full = play(full, 'c', { type: 'oddityTake', from: 'b', shop: [2, 2], cell: [3, 3] });
  assert.equal(full.players.c.status, 'complete', 'a resource that fills the board completes the town');
  assert.equal(full.masterBuilder, 'a', 'and the hammer moves on');
  assert.equal(full.players.a.mbTurns, 1);

  assert.equal(code(() => createGame({ players: ['a', 'b'], variant: 'townHall', fortune: true, buildings: FORTUNE_B })), 'INVALID_SUPPLY', 'not used in Town Hall');
  assert.ok(!charterChoices({ players: 2, variant: 'townHall', fortune: true }).bank.includes('oddity_shop'));
});

// ---------- base monuments from the photos ----------
test("Opaleye's Watch: keep 3 charter buildings, and take one when the player on the left or right constructs it", () => {
  let s = game({ players: 4, monument: 'opaleyes_watch' });
  s = ready(s);
  cubes(s, 'a', ['W...', 'BGHH', 'S...', '....']);
  s = build(s, 'a', 'opaleyes_watch', [1, 1]);
  assert.deepEqual(pending(s, 'a'), { kind: 'opaleyePick', remaining: 3, chosen: [] });
  assert.ok(legal(s, 'a', 'opaleyePick').every(a => !CARDS[a.building].monument));
  for (const b of ['well', 'farm', 'chapel']) s = play(s, 'a', { type: 'opaleyePick', building: b });
  assert.equal(code(() => play(s, 'a', { type: 'opaleyePick', building: 'tavern' })), 'WRONG_STEP', 'only 3');
  assert.deepEqual(s.players.a.opaleye, ['well', 'farm', 'chapel']);
  s = play(s, 'c', { type: 'place', cell: [3, 3] });
  cubes(s, 'c', ['WS..', '....', '....', '....']);
  s = build(s, 'c', 'well', [0, 0]);
  assert.equal(pending(s, 'a').kind, 'build', 'c sits across the table, not beside a');
  s = play(s, 'd', { type: 'place', cell: [3, 3] });
  cubes(s, 'd', ['WS..', '....', '....', '....']);
  s = build(s, 'd', 'well', [0, 0]);
  assert.deepEqual(pending(s, 'a'), { kind: 'opaleyePlace', building: 'well' });
  assert.deepEqual(s.players.a.opaleye, ['farm', 'chapel']);
  s = play(s, 'a', { type: 'opaleyePlace', cell: [3, 0] });
  assert.equal(s.players.a.grid[3][0].building, 'well');
  assert.deepEqual(vpOf([['opaleyes_watch', 0, 0]], 'opaleyes_watch'), [0]);
});

test('Statue of the Bondmaker: another player\'s named resource may sit on a Cottage, 1 each, and never builds', () => {
  let s = game({ players: 2 });
  own(s, 'b', 'statue_bondmaker', [3, 3]);
  put(s, 'b', [['cottage', 0, 0], ['cottage', 2, 2]]);
  s = play(s, 'a', { type: 'name', resource: 'wood' });
  assert.deepEqual(legal(s, 'b', 'place').filter(a => a.via === 'bondmaker').map(a => a.cell), [[0, 0], [2, 2]]);
  s = play(s, 'b', { type: 'place', via: 'bondmaker', cell: [0, 0] });
  assert.deepEqual(s.players.b.grid[0][0], { building: 'cottage', held: 'wood' });
  cubes(s, 'b', ['.S..', '....', '....', '....']);
  assert.ok(!legal(s, 'b', 'build').some(a => a.building === 'well'), 'the held Wood cannot be used to construct');
  s = finishRound(s);
  s = play(s, s.masterBuilder, { type: 'name', resource: 'stone' });
  assert.deepEqual(legal(s, 'a', 'place').filter(a => a.via === 'bondmaker'), [], 'the Master Builder cannot');
  assert.ok(!legal(s, 'b', 'place').some(a => a.via === 'bondmaker'), 'b is the Master Builder now');
  assert.deepEqual(vpOf([['statue_bondmaker', 0, 0]], 'statue_bondmaker'), [0]);
});

test('The Sky Baths: 2 VP for each of the 7 building types the town is missing', () => {
  assert.deepEqual(vpOf([['sky_baths', 0, 0]], 'sky_baths'), [14]);
  assert.deepEqual(vpOf([['sky_baths', 0, 0], ['cottage', 0, 1], ['farm', 0, 2], ['granary', 0, 3]], 'sky_baths'), [10]);
  assert.deepEqual(vpOf([['sky_baths', 0, 0], ['barrett_castle', 0, 1]], 'sky_baths'), [12], 'Barrett Castle counts as a Cottage');
});

test('Obelisk of the Crescent: every later building may go on any empty square', () => {
  let s = ready(game({ players: 2 }));
  cubes(s, 'a', ['WS..', '....', '....', '....']);
  assert.ok(!legal(s, 'a', 'build').some(a => a.building === 'well' && eq(a.at, [2, 2])));
  own(s, 'a', 'obelisk_crescent', [1, 3]);
  assert.ok(legal(s, 'a', 'build').some(a => a.building === 'well' && eq(a.at, [2, 2])));
  s = build(s, 'a', 'well', [2, 2]);
  assert.equal(s.players.a.grid[0][0], null);
  assert.equal(s.players.a.grid[2][2].building, 'well');
  assert.deepEqual(vpOf([['obelisk_crescent', 0, 0]], 'obelisk_crescent'), [0]);
});

// ---------- Fortune monuments ----------
test("Masons' Guild: spend coins first, then construct that many different charter buildings one at a time", () => {
  let s = ready(game({ charter: ['farm', 'mine', 'chapel', 'tavern', 'theater', 'factory'], monument: 'masons_guild' }));
  s.players.a.coins = 3;
  cubes(s, 'a', ['GB..', 'BS..', '....', '....']);
  s = build(s, 'a', 'masons_guild', [0, 0]);
  assert.deepEqual(pending(s, 'a'), { kind: 'masonsSpend', max: 3 });
  s = play(s, 'a', { type: 'masonsSpend', coins: 2 });
  assert.equal(s.players.a.coins, 1);
  assert.deepEqual(pending(s, 'a'), { kind: 'masons', remaining: 2, used: [] });
  s = play(s, 'a', { type: 'masonsPlace', building: 'mine', cell: [2, 0] });
  assert.equal(s.players.a.coins, 2, 'the Mine pays out as it is constructed');
  assert.equal(code(() => play(s, 'a', { type: 'masonsPlace', building: 'mine', cell: [2, 1] })), 'NOT_AVAILABLE', 'different buildings');
  s = play(s, 'a', { type: 'masonsPlace', building: 'factory', cell: [2, 1], choose: 'glass' });
  assert.deepEqual(s.players.a.grid[2][1], { building: 'factory', res: 'glass' });
  assert.equal(pending(s, 'a').kind, 'build');
  assert.equal(s.players.a.built, 1, 'free buildings are not constructions for the round coin');
  assert.deepEqual(vpOf([['masons_guild', 0, 0]], 'masons_guild'), [3]);
});

test('Hollow Hill: 7 VP, -2 for each coin spent to change a resource after it stands', () => {
  let s = game({ players: 2 });
  s.players.b.coins = 3;
  s = play(s, 'a', { type: 'name', resource: 'wood' });
  const before = play(s, 'b', { type: 'place', via: 'coin', resource: 'stone', cell: [0, 0] });
  assert.equal(before.players.b.hollowSpent, 0, 'not built yet');
  own(s, 'b', 'hollow_hill', [3, 3]);
  s = play(s, 'b', { type: 'place', via: 'coin', resource: 'stone', cell: [0, 0] });
  assert.equal(s.players.b.hollowSpent, 1);
  assert.equal(projectScores(s).scores.b.rows.find(r => r.id === 'hollow_hill').vp, 5);
  assert.deepEqual(vpOf([['hollow_hill', 0, 0]], 'hollow_hill', { hollowSpent: 2 }), [3]);
});

test('Southern Semaphore: a second resource of the named type on an empty square for a coin, but not after changing with a coin', () => {
  let s = game({ players: 2 });
  own(s, 'b', 'southern_semaphore', [3, 3]);
  put(s, 'b', [['factory', 3, 2, { res: 'wood' }]]);
  s = play(s, 'a', { type: 'name', resource: 'wood' });
  const plain = play(s, 'b', { type: 'place', cell: [0, 0] });
  assert.deepEqual(pending(plain, 'b'), { kind: 'semaphore', resource: 'wood' });
  assert.ok(!legal(plain, 'b', 'semaphorePlace').some(a => eq(a.cell, [3, 2])), 'never onto a building');
  const extra = play(plain, 'b', { type: 'semaphorePlace', cell: [0, 1] });
  assert.deepEqual(extra.players.b.grid[0][1], { cube: 'wood' });
  assert.equal(extra.players.b.coins, 1);
  assert.equal(pending(extra, 'b').kind, 'build');
  assert.equal(play(plain, 'b', { type: 'semaphoreSkip' }).players.b.coins, 0);
  const viaFactory = play(s, 'b', { type: 'place', via: 'factory', resource: 'glass', cell: [0, 0] });
  assert.deepEqual(pending(viaFactory, 'b'), { kind: 'semaphore', resource: 'wood' }, 'the extra one is the named type');
  s.players.b.coins = 1;
  assert.equal(pending(play(s, 'b', { type: 'place', via: 'coin', resource: 'glass', cell: [0, 0] }), 'b').kind, 'build', 'coins cannot change either resource');
  own(s, 'a', 'southern_semaphore', [3, 3]);
  assert.equal(pending(play(s, 'a', { type: 'place', cell: [0, 0] }), 'a').kind, 'build', 'not for the Master Builder');
  assert.deepEqual(vpOf([['southern_semaphore', 0, 0]], 'southern_semaphore'), [1]);
});

test("Caterina's Grotto: a coin on each center square, gained once a building stands there, and a fifth coin slot", () => {
  let s = ready(game({ monument: 'caterinas_grotto' }));
  put(s, 'a', [['well', 2, 2]]);
  cubes(s, 'a', ['....', 'SGWS', 'B..H', '....']);
  s = build(s, 'a', 'caterinas_grotto', [1, 1]);
  assert.equal(s.players.a.coins, 2, 'the Grotto itself and the Well');
  assert.deepEqual(s.players.a.boardCoins.map(b => b.cell), [[1, 2], [2, 1]]);
  assert.equal(getPlayerView(s, 'a').players.a.coinCap, 5);
  s.players.a.coins = 4;
  cubes(s, 'a', ['....', '....', '.W..', '.S..']);
  s = build(s, 'a', 'well', [2, 1]);
  assert.equal(s.players.a.coins, 5, 'the slot holds a fifth coin');
  assert.deepEqual(vpOf([['caterinas_grotto', 0, 0]], 'caterinas_grotto'), [2]);
  assert.equal(scoreTown(board([['caterinas_grotto', 0, 0]]), { coins: 0, fortune: true }).coinVp, 0, 'coins left on squares are not VP');
});

test('The Treasury at Okaver: 1 VP per adjacent Cottage, and a free Cottage whenever the chest fills to 4', () => {
  let s = ready(game({ charter: FORTUNE_A }));
  own(s, 'a', 'treasury_okaver', [2, 2]);
  s.players.a.coins = 3;
  cubes(s, 'a', ['WS..', '....', '....', '....']);
  s = build(s, 'a', 'mine', [0, 0]);
  assert.deepEqual(pending(s, 'a'), { kind: 'treasury' });
  const skipped = play(s, 'a', { type: 'treasurySkip' });
  assert.equal(pending(skipped, 'a').kind, 'build');
  s = play(s, 'a', { type: 'treasuryBuild', cell: [2, 1] });
  assert.equal(s.players.a.grid[2][1].building, 'cottage');
  assert.equal(s.players.a.built, 1, 'not a construction for the round coin');
  assert.deepEqual(vpOf([['treasury_okaver', 1, 1], ['cottage', 0, 1], ['barrett_castle', 1, 2], ['cottage', 3, 3]], 'treasury_okaver'), [3]);
});

test('The Prism Forge: once a round, a second, different building from a layout that overlapped the first', () => {
  let s = ready(game({ players: 2 }));
  own(s, 'a', 'prism_forge', [3, 0]);
  cubes(s, 'a', ['..G.', 'SGS.', 'W...', '....']);
  s = build(s, 'a', 'chapel', [1, 1]);
  assert.deepEqual(pending(s, 'a'), { kind: 'prism', built: 'chapel', buildings: ['well'] });
  const ats = legal(s, 'a', 'prismBuild').map(a => a.at);
  assert.deepEqual(ats.sort(), [[1, 0], [2, 0]], 'its own squares, freed or still holding cubes');
  s = play(s, 'a', { type: 'prismBuild', building: 'well', cells: [[1, 0], [2, 0]], at: [2, 0] });
  assert.equal(s.players.a.grid[2][0].building, 'well');
  assert.equal(s.players.a.grid[1][1].building, 'chapel');
  assert.equal(s.players.a.built, 2, 'both remove resources, so both count for the round coin');
  cubes(s, 'a', ['....', '....', '.WS.', '..G.']);
  cubes(s, 'a', ['G...', 'S...', '....', '....']);
  s = build(s, 'a', 'well', [2, 1]);
  assert.equal(pending(s, 'a').kind, 'build', 'only once a round');
  assert.deepEqual(vpOf([['prism_forge', 0, 0]], 'prism_forge'), [1]);
});

test('Eraflage Vineyard: 9 VP if fed like a Cottage, -2 per unique type in its row and column', () => {
  assert.deepEqual(vpOf([['eraflage_vineyard', 0, 0], ['farm', 3, 3]], 'eraflage_vineyard'), [9]);
  assert.deepEqual(vpOf([['eraflage_vineyard', 0, 0], ['farm', 0, 3], ['well', 2, 0], ['well', 0, 2]], 'eraflage_vineyard'), [5], 'farm and well, the well counted once');
  assert.deepEqual(vpOf([['eraflage_vineyard', 0, 0], ['well', 0, 1]], 'eraflage_vineyard'), [-2], 'unfed');
  const crowded = board([['farm', 3, 3], ['cottage', 1, 0], ['cottage', 1, 1], ['cottage', 1, 2], ['cottage', 1, 3], ['eraflage_vineyard', 2, 0]]);
  assert.ok(feeding(crowded).fed.has('2,0'), 'a Farm feeds the most valuable needs-food building first');
  assert.ok(feeding(board([['greenhouse', 3, 3], ['cottage', 0, 0], ['eraflage_vineyard', 0, 1]])).fed.has('0,1'), 'it joins a Greenhouse group');
});

test('Estival Festival: needs and spends 2 coins, and leftover coins score 2 VP each', () => {
  let s = ready(game({ monument: 'estival_festival' }));
  s.players.a.coins = 1;
  cubes(s, 'a', ['BGH.', 'HBG.', '....', '....']);
  assert.ok(!legal(s, 'a', 'build').some(a => a.building === 'estival_festival'));
  s.players.a.coins = 3;
  s = build(s, 'a', 'estival_festival', [0, 0]);
  assert.equal(s.players.a.coins, 1);
  assert.equal(scoreTown(board([['estival_festival', 0, 0]]), { coins: 3, fortune: true }).coinVp, 6);
  assert.deepEqual(vpOf([['estival_festival', 0, 0]], 'estival_festival'), [4]);
});

test('The Petal Promenade: coins on 3 squares that take the next resources named by others', () => {
  let s = ready(game({ players: 2, monument: 'petal_promenade' }));
  cubes(s, 'a', ['HBWH', '....', '....', '....']);
  s = build(s, 'a', 'petal_promenade', [0, 0]);
  assert.deepEqual(pending(s, 'a'), { kind: 'petal', remaining: 3 });
  for (const cell of [[2, 0], [2, 1], [2, 2]]) s = play(s, 'a', { type: 'petalMark', cell });
  assert.equal(code(() => play(s, 'a', { type: 'petalMark', cell: [2, 3] })), 'WRONG_STEP');
  s = finishRound(s);
  assert.equal(s.masterBuilder, 'b');
  s = play(s, 'b', { type: 'name', resource: 'stone' });
  assert.deepEqual(legal(s, 'a', 'place').map(a => a.cell).sort(), [[2, 0], [2, 1], [2, 2]], 'named by another: coin squares only');
  s.players.a.coins = 1;
  assert.ok(legal(s, 'a', 'place').filter(a => a.via === 'coin').every(a => a.cell[0] === 2), 'a coin change still lands on a coin square');
  assert.equal(code(() => play(s, 'a', { type: 'place', cell: [1, 0] })), 'PETAL');
  s = play(s, 'a', { type: 'place', cell: [2, 1] });
  assert.equal(s.players.a.coins, 2);
  s = finishRound(s);
  s = play(s, 'a', { type: 'name', resource: 'stone' });
  assert.ok(legal(s, 'a', 'place').every(a => a.cell[0] !== 2 || a.cell[1] === 3), 'its own naming stays off the coin squares');
  assert.deepEqual(vpOf([['petal_promenade', 0, 0]], 'petal_promenade'), [3]);
});

test('Shrine of the Windseed: 1 coin for each building of the type the town holds most of', () => {
  let s = ready(game({ monument: 'shrine_windseed' }));
  put(s, 'a', [['cottage', 3, 0], ['cottage', 3, 1], ['cottage', 3, 2], ['well', 2, 3]]);
  cubes(s, 'a', ['G...', 'SW..', '....', '....']);
  s = build(s, 'a', 'shrine_windseed', [0, 0]);
  assert.equal(s.players.a.coins, 3, 'three Cottages');
  assert.deepEqual(vpOf([['shrine_windseed', 0, 0]], 'shrine_windseed'), [0]);
});

// ---------- setup and charter ----------
test('the charter names exactly one Cottage and one building of each other type', () => {
  const s = createGame({ players: ['a', 'b'], seed: 1, buildings: BASE_CHARTER });
  assert.deepEqual(s.supply, ['cottage', 'farm', 'well', 'chapel', 'tavern', 'theater', 'factory']);
  assert.deepEqual(BASE_CHARTER, ['cottage', 'farm', 'well', 'chapel', 'tavern', 'theater', 'factory'], 'base p2 and p3');
  assert.deepEqual(createGame({ players: ['a', 'b'], seed: 1, buildings: BASE }).supply, s.supply, 'the Cottage may be left out');
  assert.equal(code(() => createGame({ players: ['a', 'b'], buildings: ['cottage', 'cottage', ...BASE] })), 'INVALID_SUPPLY');
  assert.equal(code(() => createGame({ players: ['a', 'b'], buildings: ['cottage', ...BASE.slice(1)] })), 'INVALID_SUPPLY');
  assert.equal(code(() => createGame({ players: ['a', 'b'], buildings: ['granary', 'farm', 'chapel', 'tavern', 'theater', 'factory'] })), 'INVALID_SUPPLY', 'two feeders and no civic');
  assert.equal(code(() => createGame({ players: ['a', 'b'], buildings: ['mine', ...BASE.filter(b => b !== 'well')] })), 'INVALID_SUPPLY', 'Fortune needs the toggle');
});

test('randomCharter deals from every eligible card, Fortune included only with the toggle', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 300; seed++) {
    const charter = randomCharter({ players: 3, fortune: true }, seed);
    assert.equal(charter[0], 'cottage');
    assert.equal(new Set(charter.slice(1).map(id => CARDS[id].type)).size, 6);
    assert.ok(charter.filter(id => CARDS[id].pack === 'fortune').length <= 4);
    charter.forEach(id => seen.add(id));
    assert.ok(randomCharter({ players: 3 }, seed).every(id => CARDS[id].pack === 'base'));
  }
  assert.deepEqual([...seen].sort(), BUILDINGS.map(b => b.id).sort(), 'every building can be dealt');
  const groups = charterChoices({ players: 4, fortune: true });
  assert.deepEqual(Object.keys(groups), ['feeder', 'civic', 'chapel', 'tavern', 'shop', 'bank']);
  assert.ok(groups.civic.includes('mine') && groups.bank.includes('oddity_shop'));
  assert.ok(!charterChoices({ players: 1 }).tavern.includes('inn'), 'Solo removes the Inn');
});

test('the chest holds 4 coins, 5 with a coin-slot monument built', () => {
  let s = ready(game({ charter: FORTUNE_A }));
  s.players.a.coins = 4;
  cubes(s, 'a', ['WS..', '....', '....', '....']);
  assert.equal(build(s, 'a', 'mine', [0, 0]).players.a.coins, 4);
  own(s, 'a', 'estival_festival', [2, 2]);
  assert.equal(build(s, 'a', 'mine', [0, 0]).players.a.coins, 5);
  assert.deepEqual(['caterinas_grotto', 'estival_festival', 'petal_promenade', 'shrine_windseed'].filter(id => CARDS[id].coinSlot), ['caterinas_grotto', 'estival_festival', 'petal_promenade', 'shrine_windseed']);
});
