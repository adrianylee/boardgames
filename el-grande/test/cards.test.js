import test from 'node:test';
import assert from 'node:assert/strict';
import { getPlayerView, scoreLocation } from '../src/engine.js';
import { DECK, STANDARD, act, at, bid, ready, skipTurn, special, who } from './helpers.js';

const covered = new Set();
const cards = (...ids) => { ids.forEach(id => covered.add(id)); return ids; };
const move = (player, from, to, count) => ({ player, from, to, count });

test('move 3 and move 4 Intrigues move any owner up to the printed number, never touching the King or leaving the Castillo', () => {
  for (const [id, max] of [[cards('intrigue-move-3')[0], 3], [cards('intrigue-move-4')[0], 4]]) {
    const s = ready(id);
    const t = special(s, { moves: [move('b', 'galicia', 'sevilla', 2), move('a', 'aragon', 'castillo', max - 2)] });
    assert.equal(at(t, 'galicia').pieces.b, 1); assert.equal(at(t, 'sevilla').pieces.b, 2);
    assert.equal(t.castillo.a, max - 2); assert.equal(t.phase, 'place');
    assert.throws(() => special(s, { moves: [move('b', 'galicia', 'sevilla', 3), move('a', 'aragon', 'castillo', max - 2)] }), /Too many/);
    assert.throws(() => special(s, { moves: [move('a', 'castilla-vieja', 'sevilla', 1)] }), /King's region/);
    assert.throws(() => special(s, { moves: [move('a', 'aragon', 'castilla-vieja', 1)] }), /King's region/);
    assert.throws(() => special(s, { moves: [move('a', 'castillo', 'aragon', 1)] }), /Castillo/);
    assert.throws(() => special(s, { moves: [move('c', 'galicia', 'aragon', 1)] }), /Not enough/);
  }
});

test('own-only Intrigue moves 4 of your own and rejects opponents', () => {
  const s = ready(cards('intrigue-own-4')[0]);
  const t = special(s, { moves: [move('a', 'aragon', 'valencia', 4)] });
  assert.equal(at(t, 'valencia').pieces.a, 4);
  assert.throws(() => special(s, { moves: [move('b', 'galicia', 'valencia', 1)] }), /own/);
});

test('foreign-only Intrigue moves 3 opposing Caballeros and rejects your own', () => {
  const s = ready(cards('intrigue-foreign-3')[0]);
  const t = special(s, { moves: [move('b', 'galicia', 'castillo', 2), move('c', 'aragon', 'cataluna', 1)] });
  assert.equal(t.castillo.b, 2); assert.equal(at(t, 'cataluna').pieces.c, 1);
  assert.throws(() => special(s, { moves: [move('a', 'aragon', 'valencia', 1)] }), /opposing/);
  assert.throws(() => special(s, { moves: [move('b', 'galicia', 'castillo', 3), move('c', 'aragon', 'cataluna', 1)] }), /Too many/);
});

test('2+2 Intrigue moves at most 2 own and 2 opposing', () => {
  for (const id of cards('intrigue-2-2-a', 'intrigue-2-2-b')) {
    const s = ready(id);
    const t = special(s, { moves: [move('a', 'aragon', 'galicia', 2), move('b', 'galicia', 'pais-vasco', 1), move('d', 'sevilla', 'granada', 1)] });
    assert.equal(at(t, 'galicia').pieces.a, 4); assert.equal(at(t, 'pais-vasco').pieces.b, 1);
    assert.throws(() => special(s, { moves: [move('b', 'galicia', 'castillo', 3)] }), /opposing/);
    assert.throws(() => special(s, { moves: [move('a', 'aragon', 'castillo', 3)] }), /own/);
  }
});

test('one-region Intrigue moves up to 5 of any owner out of a single region to several destinations', () => {
  for (const id of cards('intrigue-one-region-a', 'intrigue-one-region-b')) {
    const s = ready(id);
    const t = special(s, { moves: [move('b', 'valencia', 'castillo', 2), move('c', 'valencia', 'granada', 2), move('d', 'valencia', 'cataluna', 1)] });
    assert.deepEqual(at(t, 'valencia').pieces, { a: 0, b: 0, c: 0, d: 0 });
    assert.throws(() => special(s, { moves: [move('b', 'valencia', 'castillo', 1), move('a', 'aragon', 'castillo', 1)] }), /one region/);
  }
});

test('own-region Intrigue moves any number of your own away from one region and may leave some behind', () => {
  const s = ready(cards('intrigue-own-region')[0]);
  const t = special(s, { moves: [move('a', 'aragon', 'galicia', 2), move('a', 'aragon', 'castillo', 1)] });
  assert.equal(at(t, 'aragon').pieces.a, 1); assert.equal(at(t, 'galicia').pieces.a, 4); assert.equal(t.castillo.a, 1);
  assert.throws(() => special(s, { moves: [move('c', 'aragon', 'galicia', 1)] }), /own/);
  assert.throws(() => special(s, { moves: [move('a', 'aragon', 'galicia', 1), move('a', 'sevilla', 'galicia', 1)] }), /one region/);
});

test('reinforcement Intrigue places 2 more from Court anywhere except the King region and the Castillo', () => {
  let s = ready(cards('intrigue-reinforce')[0], STANDARD, { order: 'place-first' });
  s = act(s, 'a', { type: 'place', placements: [{ to: 'galicia', count: 1 }] });
  assert.throws(() => special(s, { placements: [{ to: 'castillo', count: 1 }] }), /not the Castillo/);
  assert.throws(() => special(s, { placements: [{ to: 'castilla-vieja', count: 1 }] }), /King's region/);
  assert.throws(() => special(s, { placements: [{ to: 'sevilla', count: 3 }] }), /card limit/);
  s = special(s, { placements: [{ to: 'sevilla', count: 1 }, { to: 'aragon', count: 1 }] });
  assert.equal(who(s, 'a').court, 4); assert.equal(at(s, 'sevilla').pieces.a, 2); assert.equal(at(s, 'aragon').pieces.a, 5);
});

test('either-or Intrigue requires choosing one option: move own from one region, or place 2', () => {
  const s = ready(cards('intrigue-either')[0]);
  const moved = special(s, { option: 0, moves: [move('a', 'aragon', 'cataluna', 4)] });
  assert.equal(at(moved, 'cataluna').pieces.a, 4);
  const placed = special(s, { option: 1, placements: [{ to: 'cataluna', count: 2 }] });
  assert.equal(at(placed, 'cataluna').pieces.a, 2); assert.equal(who(placed, 'a').court, 5);
  assert.throws(() => special(s, { moves: [move('a', 'aragon', 'cataluna', 1)] }), /option/);
  assert.throws(() => special(s, { option: 0, moves: [move('a', 'aragon', 'cataluna', 1), move('a', 'sevilla', 'cataluna', 1)] }), /one region/);
});

test('Veto is held face up, sees the announced action, and can stop it partway', () => {
  const [vetoId] = cards('veto-a');
  let s = ready(vetoId, STANDARD, { also: ['intrigue-move-4'] });
  s = special(s, {});
  s = act(s, 'a', { type: 'place', placements: [] });
  assert.deepEqual(s.vetoes.map(v => [v.player, v.cardId]), [['a', vetoId]]);
  assert.equal(s.actionDiscard.includes(vetoId), false);
  s = act(s, 'b', { type: 'recruit', count: 0 });
  s = act(s, 'b', { type: 'choose-action', cardId: 'intrigue-move-4', order: 'special-first' });
  assert.throws(() => special(s, { moves: [move('b', 'galicia', 'castilla-vieja', 1)] }, 'b'), /King's region/);
  s = special(s, { moves: [move('b', 'galicia', 'pais-vasco', 2), move('b', 'valencia', 'pais-vasco', 2)] }, 'b');
  assert.equal(s.phase, 'veto'); assert.deepEqual(getPlayerView(s, 'a').awaiting, ['a']);
  assert.equal(getPlayerView(s, 'a').pending.command.moves.length, 2);
  assert.throws(() => act(s, 'b', { type: 'veto', prevent: true }), /turn/);
  assert.throws(() => act(s, 'a', { type: 'veto', prevent: true, after: 2 }), /partial/);
  s = act(s, 'a', { type: 'veto', prevent: true, after: 1 });
  assert.equal(at(s, 'pais-vasco').pieces.b, 2); assert.equal(at(s, 'valencia').pieces.b, 2);
  assert.equal(s.vetoes.length, 0); assert.equal(s.actionDiscard.includes(vetoId), true);
  assert.equal(s.phase, 'place');
});

test('An unused Veto lasts through the next round, can let actions pass, then is discarded', () => {
  const [vetoId] = cards('veto-b');
  let s = ready(vetoId);
  s = special(s, {});
  s = act(s, 'a', { type: 'place', placements: [] });
  for (let i = 0; i < 3; i++) s = skipTurn(s);
  assert.equal(s.round, 2); assert.equal(s.vetoes[0].cardId, vetoId);
  s = bid(s);
  while (s.turn.player !== 'b') s = skipTurn(s);
  s = act(s, 'b', { type: 'recruit', count: 0 });
  s = act(s, 'b', { type: 'choose-action', cardId: 'kings-card', order: 'special-first' });
  s = special(s, { region: 'sevilla' }, 'b');
  assert.equal(s.phase, 'veto');
  s = act(s, 'a', { type: 'veto', prevent: false });
  assert.equal(s.king, 'sevilla'); assert.equal(s.vetoes.length, 1);
  s = act(s, 'b', { type: 'place', placements: [] });
  while (s.phase !== 'power') s = skipTurn(s);
  assert.equal(s.round, 3); assert.equal(s.vetoes.length, 0); assert.equal(s.actionDiscard.includes(vetoId), true);
});

test('Decay of Authority (all) empties every opponent Court into the Province', () => {
  const t = special(ready(cards('decay-all')[0]), {});
  for (const id of ['b', 'c', 'd']) assert.equal(who(t, id).court, 0);
  assert.equal(who(t, 'a').court, 7);
  assert.equal(who(t, 'b').province, 30 - 7);
});

test('Decay of Authority (3) returns up to 3 from each opponent Court', () => {
  const t = special(ready(cards('decay-3')[0], { ...STANDARD, court: { b: 2 } }), {});
  assert.deepEqual(t.players.map(p => p.court), [7, 0, 4, 4]);
});

test('Return one each removes one chosen Caballero of every opponent from regions, never the King region', () => {
  const s = ready(cards('return-one-each')[0]);
  const t = special(s, { removals: [{ player: 'b', region: 'galicia' }, { player: 'c', region: 'aragon' }, { player: 'd', region: 'sevilla' }] });
  assert.equal(at(t, 'galicia').pieces.b, 2); assert.equal(at(t, 'aragon').pieces.c, 0); assert.equal(at(t, 'sevilla').pieces.d, 2);
  assert.throws(() => special(s, { removals: [{ player: 'b', region: 'castilla-vieja' }, { player: 'c', region: 'aragon' }, { player: 'd', region: 'sevilla' }] }), /removable/);
  assert.throws(() => special(s, { removals: [{ player: 'b', region: 'galicia' }, { player: 'c', region: 'aragon' }] }), /exactly one/);
  const onlyKing = ready('return-one-each', { king: 'castilla-vieja', pieces: { galicia: { b: 1 }, aragon: { c: 1 }, 'castilla-vieja': { d: 2 } } });
  const u = special(onlyKing, { removals: [{ player: 'b', region: 'galicia' }, { player: 'c', region: 'aragon' }] });
  assert.equal(at(u, 'castilla-vieja').pieces.d, 2);
});

test('Angry King: opponents clockwise each return 3 from Court and/or regions; small holdings return automatically', () => {
  const setup = { ...STANDARD, court: { d: 0 }, pieces: { ...STANDARD.pieces, sevilla: { a: 1 } } };
  let s = special(ready(cards('angry-king')[0], setup), {});
  assert.equal(s.phase, 'response'); assert.deepEqual(s.pending.players, ['b', 'c']);
  assert.equal(at(s, 'valencia').pieces.d, 0);
  assert.throws(() => act(s, 'c', { type: 'respond', removals: [{ from: 'court', count: 3 }] }), /turn/);
  assert.throws(() => act(s, 'b', { type: 'respond', removals: [{ from: 'court', count: 2 }] }), /exactly 3/);
  assert.throws(() => act(s, 'b', { type: 'respond', removals: [{ from: 'castilla-vieja', count: 2 }, { from: 'court', count: 1 }] }), /King's region/);
  s = act(s, 'b', { type: 'respond', removals: [{ from: 'court', count: 1 }, { from: 'galicia', count: 2 }] });
  s = act(s, 'c', { type: 'respond', removals: [{ from: 'court', count: 3 }] });
  assert.equal(s.phase, 'place'); assert.equal(who(s, 'b').court, 6); assert.equal(at(s, 'galicia').pieces.b, 1); assert.equal(who(s, 'c').court, 4);
});

test('Secret withdrawal (all) hides choices until every eligible opponent commits, then empties each chosen region', () => {
  let s = special(ready(cards('secret-withdrawal-all')[0]), {});
  assert.equal(s.phase, 'secret'); assert.deepEqual(s.pending.players, ['b', 'c', 'd']);
  assert.throws(() => act(s, 'a', { type: 'secret', region: 'galicia' }), /turn/);
  s = act(s, 'b', { type: 'secret', region: 'galicia' });
  assert.deepEqual(getPlayerView(s, 'c').pending.choices, {}); assert.deepEqual(getPlayerView(s, 'c').pending.submitted, ['b']);
  assert.deepEqual(getPlayerView(s, 'b').pending.choices, { b: 'galicia' });
  assert.throws(() => act(s, 'b', { type: 'secret', region: 'valencia' }), /locked/);
  assert.throws(() => act(s, 'd', { type: 'secret', region: 'galicia' }), /Invalid region/);
  s = act(s, 'd', { type: 'secret', region: 'sevilla' });
  s = act(s, 'c', { type: 'secret', region: 'castilla-nueva' });
  assert.equal(at(s, 'galicia').pieces.b, 0); assert.equal(at(s, 'sevilla').pieces.d, 0); assert.equal(at(s, 'castilla-nueva').pieces.c, 0);
  assert.equal(s.lastReveal.choices.c, 'castilla-nueva'); assert.equal(s.phase, 'place');
});

test('Secret withdrawal (2) only accepts regions with 2+ of your Caballeros and returns exactly 2', () => {
  let s = special(ready(cards('secret-withdrawal-2')[0]), {});
  assert.throws(() => act(s, 'c', { type: 'secret', region: 'aragon' }), /Invalid region/);
  assert.throws(() => act(s, 'b', { type: 'secret', region: 'castilla-vieja' }), /Invalid region/);
  s = act(s, 'b', { type: 'secret', region: 'galicia' });
  s = act(s, 'c', { type: 'secret', region: 'castilla-nueva' });
  s = act(s, 'd', { type: 'secret', region: 'sevilla' });
  assert.equal(at(s, 'galicia').pieces.b, 1); assert.equal(at(s, 'castilla-nueva').pieces.c, 1); assert.equal(at(s, 'sevilla').pieces.d, 1);
});

test('Single-region special scorings score a chosen region, including the King region, never the Castillo', () => {
  for (const id of cards('special-scoring-a', 'special-scoring-b', 'special-scoring-c', 'score-chosen')) {
    const setup = { ...STANDARD, pieces: { ...STANDARD.pieces, 'castilla-vieja': { a: 3, b: 2 } } };
    const s = ready(id, setup);
    const t = special(s, { region: 'castilla-vieja' });
    assert.deepEqual(t.players.map(p => p.score), [6 + 2, 4, 0, 0]);
    assert.throws(() => special(s, { region: 'castillo' }), /not the Castillo/);
  }
});

test('Tier scorings score regions whose current first-place value matches, honouring mobile scoreboards', () => {
  for (const id of cards('score-4-a', 'score-4-b')) {
    const t = special(ready(id), {});
    assert.deepEqual(t.lastScoring.map(x => x.location), ['galicia', 'cataluna', 'sevilla']);
    assert.deepEqual(t.players.map(p => p.score), [2 + 3, 4, 0, 4]);
    const s = ready(id); s.tiles[0].location = 'galicia'; s.tiles[1].location = 'castilla-nueva';
    assert.deepEqual(special(s, {}).lastScoring.map(x => x.location), ['cataluna', 'castilla-nueva', 'sevilla']);
  }
  for (const id of cards('score-5-a', 'score-5-b')) {
    const t = special(ready(id), {});
    assert.deepEqual(t.lastScoring.map(x => x.location), ['pais-vasco', 'aragon', 'valencia']);
    assert.deepEqual(t.players.map(p => p.score), [5, 3, 4 + 3, 1]);
  }
  const big = special(ready(cards('score-6-7')[0]), { order: ['granada', 'castilla-nueva', 'castilla-vieja'] });
  assert.deepEqual(big.lastScoring.map(x => x.location), ['granada', 'castilla-nueva', 'castilla-vieja']);
  assert.deepEqual(big.players.map(p => p.score), [4, 4, 7, 0]);
  assert.throws(() => special(ready('score-6-7'), { order: ['granada'] }), /order/);
});

test('Castillo scoring pays 5/3/1 and leaves the Caballeros hidden inside', () => {
  for (const id of cards('score-castillo-a', 'score-castillo-b')) {
    const t = special(ready(id, { ...STANDARD, castillo: { a: 3, b: 1 } }), {});
    assert.deepEqual(t.players.map(p => p.score), [5, 3, 0, 0]);
    assert.deepEqual(t.castillo, { a: 3, b: 1, c: 0, d: 0 });
    assert.deepEqual(getPlayerView(t, 'b').castillo, { b: 1 });
  }
});

test('First-place-only scoring pays sole leaders their first value plus bonuses; ties void the region', () => {
  const t = special(ready(cards('score-first-only')[0], { ...STANDARD, grandes: { a: 'aragon' } }), {});
  assert.deepEqual(t.players.map(p => p.score), [5 + 2, 4, 7, 4]);
  assert.equal(t.lastScoring.find(x => x.location === 'valencia').points.b, 0);
});

test('Most and least Caballeros scorings pick the extreme regions by total count, ignoring empty regions', () => {
  const most = special(ready(cards('score-most')[0]), {});
  assert.deepEqual(most.lastScoring.map(x => x.location), ['galicia', 'aragon', 'valencia']);
  const least = special(ready(cards('score-least')[0]), {});
  assert.deepEqual(least.lastScoring.map(x => x.location), ['castilla-nueva']);
  assert.equal(who(least, 'c').score, 7);
});

test('Mobile scoreboards replace printed values, one per location, never in or out of the King region', () => {
  const [first, second, third] = cards('mobile-scoreboard-a', 'mobile-scoreboard-b', 'mobile-scoreboard-c');
  const t = special(ready(first), { tileId: 'tile-1', region: 'galicia' });
  assert.deepEqual(scoreLocation(t, 'galicia'), { a: 4, b: 8, c: 0, d: 0 });
  const s = ready(second); s.tiles[0].location = 'galicia';
  const castillo = special(s, { tileId: 'tile-1', region: 'castillo' });
  assert.equal(castillo.tiles[0].location, 'castillo');
  assert.throws(() => special(s, { tileId: 'tile-2', region: 'galicia' }), /already has/);
  assert.throws(() => special(s, { tileId: 'tile-2', region: 'castilla-vieja' }), /King's region/);
  const u = ready(third); u.tiles[0].location = 'castilla-vieja';
  assert.throws(() => special(u, { tileId: 'tile-1', region: 'sevilla' }), /cannot move/);
});

test('Power of the Cards returns the card just played or a discarded one to hand', () => {
  const [now, later] = cards('power-of-the-cards-a', 'power-of-the-cards-b');
  const t = special(ready(now), { value: 13 });
  assert.equal(who(t, 'a').powers.includes(13), true);
  const s = ready(later); const a = who(s, 'a'); a.powers = a.powers.filter(v => v !== 5); a.discardedPowers = [5];
  const u = special(s, { value: 5 });
  assert.equal(who(u, 'a').powers.includes(5), true); assert.deepEqual(who(u, 'a').discardedPowers, []);
  assert.throws(() => special(s, { value: 7 }), /not recoverable/);
});

test('The Court takes 2 from the Province, falling back to your regions when the Province runs short', () => {
  const [id] = cards('the-court');
  assert.equal(who(special(ready(id), {}), 'a').court, 9);
  const short = ready(id, { ...STANDARD, pieces: { ...STANDARD.pieces, cataluna: { a: 13 } } });
  assert.equal(who(short, 'a').province, 1);
  assert.equal(who(special(short, {}), 'a').court, 8);
  const both = special(short, { count: 2, fallback: [{ region: 'cataluna', count: 1 }] });
  assert.equal(who(both, 'a').court, 9); assert.equal(at(both, 'cataluna').pieces.a, 12);
  assert.throws(() => special(short, { count: 2, fallback: [{ region: 'castilla-vieja', count: 1 }] }), /King's region/);
  assert.throws(() => special(short, { count: 0 }), /every available/);
});

test('Grande moves to another region, never into or out of the King region or into the Castillo', () => {
  for (const id of cards('grande-a', 'grande-b')) {
    const s = ready(id);
    assert.equal(who(special(s, { region: 'sevilla' }), 'a').grande, 'sevilla');
    assert.throws(() => special(s, { region: 'castilla-vieja' }), /King's region/);
    assert.throws(() => special(s, { region: 'castillo' }), /King's region|Castillo/);
    const stuck = ready(id, { ...STANDARD, grandes: { a: 'castilla-vieja' } });
    assert.throws(() => special(stuck, { region: 'sevilla' }), /cannot leave/);
  }
});

test('Secret-disc special scoring scores each region chosen by exactly one player', () => {
  let s = special(ready(cards('secret-scoring')[0]), {});
  for (const [id, r] of [['a', 'galicia'], ['b', 'galicia'], ['c', 'aragon'], ['d', 'sevilla']]) s = act(s, id, { type: 'secret', region: r });
  assert.deepEqual(s.lastScoring.map(x => x.location), ['aragon', 'sevilla']);
  assert.deepEqual(s.players.map(p => p.score), [5 + 3, 0, 4, 4]);
});

test('Eviction moves each opponent out of the chosen region to a secret destination; the King region sends them to Court', () => {
  const setup = { ...STANDARD, pieces: { ...STANDARD.pieces, valencia: { a: 1, b: 2, c: 2, d: 1 } } };
  const s = ready(cards('eviction')[0], setup);
  assert.throws(() => special(s, { region: 'castilla-vieja' }), /outside the King's region/);
  let t = special(s, { region: 'valencia' });
  assert.deepEqual(t.pending.players, ['b', 'c', 'd']);
  assert.throws(() => act(t, 'd', { type: 'secret', region: 'valencia' }), /Invalid region/);
  t = act(t, 'b', { type: 'secret', region: 'castilla-vieja' });
  t = act(t, 'c', { type: 'secret', region: 'granada' });
  t = act(t, 'd', { type: 'secret', region: 'aragon' });
  assert.deepEqual(at(t, 'valencia').pieces, { a: 1, b: 0, c: 0, d: 0 });
  assert.equal(who(t, 'b').court, 9); assert.equal(at(t, 'castilla-vieja').pieces.b, 2);
  assert.equal(at(t, 'granada').pieces.c, 2); assert.equal(at(t, 'aragon').pieces.d, 1);
});

test('Royal Advisor moves the King to an adjacent region only and is discarded after use', () => {
  const s = ready(cards('royal-advisor')[0]);
  assert.throws(() => special(s, { region: 'sevilla' }), /adjacent/);
  let t = special(s, { region: 'aragon' });
  assert.equal(t.king, 'aragon');
  t = act(t, 'a', { type: 'place', placements: [{ to: 'cataluna', count: 4 }] });
  assert.equal(t.actionDiscard.includes('royal-advisor'), true);
});

test("King's Card moves the King anywhere, placement follows the new King, and the card returns to stack 5", () => {
  const s = ready(cards('kings-card')[0]);
  assert.throws(() => special(s, { region: 'castillo' }), /another region/);
  let t = special(s, { region: 'sevilla' });
  assert.throws(() => act(t, 'a', { type: 'place', placements: [{ to: 'galicia', count: 1 }] }), /neighbor/);
  t = act(t, 'a', { type: 'place', placements: [{ to: 'granada', count: 3 }, { to: 'castilla-nueva', count: 2 }] });
  assert.equal(at(t, 'granada').pieces.a, 3); assert.deepEqual(t.decks[4].map(c => c.id), ['kings-card']);
});

test('every one of the 45 action cards has a behaviour test', () => {
  assert.equal(DECK.length, 45);
  assert.deepEqual(DECK.map(c => c.id).filter(id => !covered.has(id)), []);
});
