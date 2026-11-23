import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, getPlayerView, scoreLocation, assertInvariants } from '../src/engine.js';
import { createScenarioPack, validatePack } from '../src/content.js';

const ids = ['a', 'b', 'c', 'd'];
const start = (count = 4, options = {}) => createGame(ids.slice(0, count), { pack: createScenarioPack(), seed: 42, ...options });
const command = (s, id, c) => applyAction(s, id, c);
function bid(s, values = [9, 8, 7, 6]) {
  const first = s.firstPlayer;
  for (let i = 0; i < s.players.length; i++) s = command(s, s.players[(first + i) % s.players.length].id, { type: 'play-power', value: values[i] });
  return s;
}
const current = s => s.players[s.turnOrder[s.turnIndex]].id;
function turn(s, options = {}) {
  const id = current(s);
  s = command(s, id, { type: 'recruit', count: options.recruit ?? 0 });
  const chosen = options.cardId ? s.openCards.find(c => c.id === options.cardId) : s.openCards.find(c => c.effect.kind !== 'king');
  s = command(s, id, { type: 'choose-action', cardId: chosen.id, order: options.order ?? 'place-first' });
  if (s.phase === 'place') s = command(s, id, { type: 'place', placements: options.placements ?? [] });
  s = command(s, id, { type: 'special', ...(options.special ?? { skip: true }) });
  if (s.phase === 'place') s = command(s, id, { type: 'place', placements: options.placements ?? [] });
  return s;
}
function withEffect(kind, extra = {}) {
  const pack = createScenarioPack();
  for (const stack of pack.stacks.slice(0, 4)) for (const c of stack) c.effect = { kind, ...extra };
  return pack;
}
function selectSpecial(s, kind, extra = {}) {
  s = bid(s);
  const id = current(s);
  s = command(s, id, { type: 'recruit', count: 0 });
  s = command(s, id, { type: 'choose-action', cardId: s.openCards.find(c => c.effect.kind === kind).id, order: 'special-first' });
  return [s, id];
}
function setPieces(s, location, counts) {
  for (const p of s.players) {
    const old = s.regions.find(r => r.id === location).pieces[p.id];
    s.regions.find(r => r.id === location).pieces[p.id] = counts[p.id] ?? 0;
    p.province += old - (counts[p.id] ?? 0);
  }
}

test('missing and malformed production content cannot silently start', () => {
  assert.throws(() => createGame(ids), /Missing content pack/);
  assert.throws(() => createGame(ids.slice(0, 2), { pack: createScenarioPack() }), /two-player dummy/);
  assert.throws(() => start(4, { expansions: ['new-regency'] }), /Expansion/);
  const pack = createScenarioPack(); pack.stacks[0][0].effect = { kind: 'infiltration' };
  assert.throws(() => validatePack(pack), /Unsupported card effect/);
});

test('setup conserves 30 pieces, separates starting regions, and returns serializable state', () => {
  const s = start();
  assert.equal(s.players[0].court, 7); assert.equal(s.players[0].province, 21);
  assert.equal(new Set([s.king, ...s.players.map(p => p.grande)]).size, 5);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s); assertInvariants(s);
});

test('power bids are clockwise and unique, then turns descend', () => {
  const s = start();
  assert.throws(() => command(s, 'b', { type: 'play-power', value: 9 }), /turn/);
  const t = command(s, 'a', { type: 'play-power', value: 9 });
  assert.throws(() => command(t, 'b', { type: 'play-power', value: 9 }), /already played/);
  let u = command(t, 'b', { type: 'play-power', value: 3 });
  u = command(u, 'c', { type: 'play-power', value: 5 });
  u = command(u, 'd', { type: 'play-power', value: 8 });
  assert.deepEqual(u.turnOrder.map(i => u.players[i].id), ['a', 'd', 'c', 'b']);
  assert.equal(s.players[0].powers.length, 13);
});

test('power 9 recruits 2, 12 and 13 recruit none; rejection is atomic', () => {
  let s = bid(start()); const before = structuredClone(s);
  assert.throws(() => command(s, 'a', { type: 'recruit', count: 3 }), /limit/);
  assert.deepEqual(s, before);
  s = command(s, 'a', { type: 'recruit', count: 2 });
  assert.equal(s.players[0].court, 9); assert.equal(s.players[0].province, 19);
  const t = bid(start(), [13, 12, 11, 10]);
  assert.throws(() => command(t, 'a', { type: 'recruit', count: 1 }), /limit/);
});

test('exhaustion fallback uses unlocked regions and cannot draw from Castillo', () => {
  let s = bid(start()); const p = s.players[0];
  const r = s.regions.find(r => r.id !== s.king && r.id !== p.grande);
  r.pieces.a += p.province; p.province = 0;
  const t = command(s, 'a', { type: 'recruit', count: 2, fallback: [{ region: r.id, count: 2 }] });
  assert.equal(t.players[0].court, 9); assertInvariants(t);
  assert.throws(() => command(s, 'a', { type: 'recruit', count: 2, fallback: [{ region: 'castillo', count: 2 }] }), /cannot take/);
});

test('regular placement is adjacent, limited by card and Court, and cannot touch the King', () => {
  let s = bid(start()); s = command(s, 'a', { type: 'recruit', count: 0 });
  s = command(s, 'a', { type: 'choose-action', cardId: s.openCards[0].id, order: 'place-first' });
  const neighbor = s.regions.find(r => r.id === s.king).neighbors[0];
  assert.throws(() => command(s, 'a', { type: 'place', placements: [{ to: s.king, count: 1 }] }), /King/);
  assert.throws(() => command(s, 'a', { type: 'place', placements: [{ to: neighbor, count: 2 }] }), /limit/);
  const t = command(s, 'a', { type: 'place', placements: [{ to: 'castillo', count: 1 }] });
  assert.equal(t.castillo.a, 1); assert.equal(t.players[0].court, 6);
});

test('moving the King before placement changes adjacency and steps cannot interleave', () => {
  let s = bid(start()); const newKing = s.regions.find(r => r.id !== s.king).id;
  const neighbor = s.regions.find(r => r.id === newKing).neighbors[0];
  s = turn(s, { cardId: 'your-majesty', order: 'special-first', special: { region: newKing }, placements: [{ to: neighbor, count: 5 }] });
  assert.equal(s.king, newKing); assert.equal(s.regions.find(r => r.id === neighbor).pieces.a >= 5, true);
  assert.equal(s.decks.at(-1).length, 1);
  assert.throws(() => command(s, current(s), { type: 'special', skip: true }), /recruit/i);
});

test('movement observes ownership, one-source constraint, and never exits Castillo', () => {
  let s = start(4, { pack: withEffect('move', { max: 5, owner: 'any', source: 'one' }) });
  let owner; [s, owner] = selectSpecial(s, 'move');
  const source = s.players[1].grande;
  const t = command(s, owner, { type: 'special', moves: [{ player: 'b', from: source, to: 'castillo', count: 2 }] });
  assert.equal(t.castillo.b, 2);
  assert.throws(() => command(s, owner, { type: 'special', moves: [{ player: 'b', from: 'castillo', to: source, count: 1 }] }), /Movement cannot/);
});

test('score ties demote one position regardless tie size; zero pieces receive none', () => {
  const s = start(); const r = s.regions.find(r => r.id !== s.king && !s.players.some(p => p.grande === r.id)).id;
  setPieces(s, r, { a: 2, b: 2, c: 2, d: 1 });
  assert.deepEqual(scoreLocation(s, r), { a: 3, b: 3, c: 3, d: 1 });
  setPieces(s, r, { a: 3, b: 2, c: 2, d: 1 });
  assert.deepEqual(scoreLocation(s, r), { a: 5, b: 1, c: 1, d: 0 });
  setPieces(s, r, { a: 1 }); assert.deepEqual(scoreLocation(s, r), { a: 5, b: 0, c: 0, d: 0 });
});

test('bonuses apply only to an untied first place and Grande never adds majority', () => {
  const s = start(); const r = s.king; s.players[0].grande = r;
  setPieces(s, r, { a: 3, b: 2 }); assert.equal(scoreLocation(s, r).a, 9);
  setPieces(s, r, { a: 2, b: 2 }); assert.deepEqual(scoreLocation(s, r), { a: 3, b: 3, c: 0, d: 0 });
});

test('three-player game awards only two scoring positions', () => {
  const s = start(3); const r = s.regions.find(r => r.id !== s.king && !s.players.some(p => p.grande === r.id)).id;
  setPieces(s, r, { a: 3, b: 2, c: 1 }); assert.deepEqual(scoreLocation(s, r), { a: 5, b: 3, c: 0 });
});

test('hidden information excludes Castillo counts, deck order, opposing hands, and secret choices', () => {
  let s = start(); s.castillo.a = 2; s.players[0].court -= 2;
  const view = getPlayerView(s, 'b');
  assert.equal(view.castillo, undefined); assert.equal(view.decks, undefined); assert.equal(view.pack.stacks, undefined);
  assert.equal(view.players[0].powers, undefined); assert.equal(view.players[1].powers.length, 13);
  assert.equal(JSON.stringify(view).includes('castillo":{"a"'), false);
});

test('nine rounds finish with three scorings and retain the reusable King card', () => {
  let s = start(); let scorings = 0;
  while (s.phase !== 'finished') {
    if (s.phase === 'power') {
      const vals = s.players.map(p => p.powers.find(v => !Object.values(s.bids).includes(v)));
      const taken = [];
      const first = s.firstPlayer;
      for (let i = 0; i < s.players.length; i++) {
        const p = s.players[(first + i) % s.players.length];
        const value = p.powers.find(v => !taken.includes(v)); taken.push(value);
        s = command(s, p.id, { type: 'play-power', value });
      }
    } else if (s.phase === 'recruit') s = turn(s);
    else if (s.phase === 'secret') {
      scorings++;
      const king = s.king;
      const first = s.players[0].id;
      s = command(s, first, { type: 'secret', region: king });
      const view = getPlayerView(s, s.players[1].id);
      assert.deepEqual(view.pending.choices, {});
      for (const p of s.players.slice(1)) s = command(s, p.id, { type: 'secret', region: null });
    } else assert.fail(s.phase);
    assertInvariants(s);
  }
  assert.equal(scorings, 3); assert.equal(s.round, 9); assert.equal(s.phase, 'finished');
  assert.equal(s.players.every(p => p.powers.length === 4), true);
  assert.throws(() => command(s, 'a', { type: 'play-power', value: 10 }), /finished/);
});

test('Castillo scores before redistribution, invalid discs return to Court', () => {
  let s = start(4, { shortGame: true });
  for (let r = 0; r < 2; r++) {
    const values = r === 0 ? [9, 8, 7, 6] : [5, 4, 3, 2];
    s = bid(s, values);
    for (let i = 0; i < 4; i++) s = turn(s, { placements: current(s) === 'a' ? [{ to: 'castillo', count: 1 }] : [] });
  }
  assert.equal(s.phase, 'secret'); const king = s.king;
  const courtBefore = s.players[0].court;
  for (const p of s.players) s = command(s, p.id, { type: 'secret', region: king });
  assert.equal(s.players[0].court, courtBefore + 2);
  assert.equal(s.lastScoring[0].location, 'castillo'); assert.equal(s.lastScoring[0].points.a, 5);
  assert.equal(Object.values(s.castillo).reduce((a, b) => a + b), 0);
  assert.equal(s.round, 5);
});

test('Empowerment recovers the current card but lowest bid still gets first-player marker', () => {
  let s = start(4, { pack: withEffect('recover-power') }); s = bid(s);
  for (let i = 0; i < 4; i++) {
    const id = current(s); const value = s.bids[id];
    s = turn(s, { special: { value } });
  }
  assert.equal(s.firstPlayer, 3); assert.equal(s.players[3].powers.includes(6), true);
  assert.equal(s.players[3].discardedPowers.includes(6), false);
});

test('withdrawal opponents choose in clockwise order and must return as many as possible', () => {
  let s = start(4, { pack: withEffect('withdrawal', { max: 3 }) }); let owner;
  [s, owner] = selectSpecial(s, 'withdrawal'); s = command(s, owner, { type: 'special' });
  assert.equal(s.phase, 'response');
  assert.throws(() => command(s, 'c', { type: 'respond', removals: [{ from: 'court', count: 3 }] }), /turn/);
  assert.throws(() => command(s, 'b', { type: 'respond', removals: [] }), /as many/);
  for (const id of ['b', 'c', 'd']) s = command(s, id, { type: 'respond', removals: [{ from: 'court', count: 3 }] });
  assert.equal(s.phase, 'place'); assert.equal(s.players[1].court, 4); assert.equal(s.players[1].province, 24);
});

test('Militia can ignore adjacency but cannot enter Castillo or the King region', () => {
  let s = start(4, { pack: withEffect('place-own', { max: 2 }) }); let owner;
  [s, owner] = selectSpecial(s, 'place-own');
  assert.throws(() => command(s, owner, { type: 'special', placements: [{ to: 'castillo', count: 1 }] }), /Militia/);
  const destination = s.regions.find(r => r.id !== s.king && !s.regions.find(x => x.id === s.king).neighbors.includes(r.id)).id;
  const t = command(s, owner, { type: 'special', placements: [{ to: destination, count: 2 }] });
  assert.equal(t.regions.find(r => r.id === destination).pieces[owner] >= 2, true);
});


test('Intrigue movement quotas prevent replacing two own moves with extra opposing moves', () => {
  let s = start(4, { pack: withEffect('move', { max: 4, owner: 'any', maxOwn: 2, maxOpposing: 2 }) }); let owner;
  [s, owner] = selectSpecial(s, 'move');
  const a = s.players[1].grande, b = s.players[2].grande;
  assert.throws(() => command(s, owner, { type: 'special', moves: [{ player: 'b', from: a, to: 'castillo', count: 2 }, { player: 'c', from: b, to: 'castillo', count: 1 }] }), /Too many opposing/);
});

test('Coup locks each opponent secret choice and moves only that opponent’s pieces', () => {
  let s = start(4, { pack: withEffect('coup') }); let owner;
  [s, owner] = selectSpecial(s, 'coup'); const from = s.players[1].grande;
  const to = s.regions.find(r => r.id !== s.king && r.id !== from).id;
  s = command(s, owner, { type: 'special', region: from });
  s = command(s, 'b', { type: 'secret', region: to });
  assert.throws(() => command(s, 'b', { type: 'secret', region: to }), /already locked/);
  assert.deepEqual(getPlayerView(s, 'c').pending.choices, {});
  for (const id of ['c', 'd']) s = command(s, id, { type: 'secret', region: to });
  assert.equal(s.regions.find(r => r.id === from).pieces.b, 0);
  assert.equal(s.regions.find(r => r.id === to).pieces.b, 2); assert.equal(s.phase, 'place');
});

test('Enactment changes score values, cannot stack or remove a tile in the King’s region', () => {
  let s = start(4, { pack: withEffect('scoring-tile') }); let owner;
  [s, owner] = selectSpecial(s, 'scoring-tile');
  const r = s.regions.find(r => r.id !== s.king && !s.players.some(p => p.grande === r.id)).id;
  setPieces(s, r, { a: 3, b: 2 });
  const t = command(s, owner, { type: 'special', tileId: 'tile-1', region: r });
  assert.deepEqual(scoreLocation(t, r), { a: 4, b: 0, c: 0, d: 0 });
  const u = structuredClone(s); u.tiles[0].location = s.king;
  assert.throws(() => command(u, owner, { type: 'special', tileId: 'tile-1', region: r }), /remove tile/);
  assert.throws(() => command(s, owner, { type: 'special', tileId: 'tile-1', region: s.king }), /Invalid scoring/);
});

test('Revelation scores Castillo without redistributing its pieces', () => {
  let s = start(4, { pack: withEffect('revelation') }); let owner;
  s.castillo.a = 2; s.players[0].court -= 2; s.castillo.b = 1; s.players[1].court -= 1;
  [s, owner] = selectSpecial(s, 'revelation');
  const t = command(s, owner, { type: 'special' });
  assert.deepEqual(t.castillo, { a: 2, b: 1, c: 0, d: 0 });
  assert.equal(t.players[0].score, 5); assert.equal(t.players[1].score, 3);
});

test('Veto pauses an announced special and prevents the whole special without blocking placement', () => {
  const pack = createScenarioPack();
  for (const c of pack.stacks[0]) c.effect = { kind: 'veto' };
  for (const c of pack.stacks[1]) c.effect = { kind: 'revelation' };
  let s = bid(start(4, { pack }));
  const vetoId = s.openCards[0].id;
  s = turn(s, { cardId: vetoId, special: {} });
  assert.equal(s.vetoes.length, 1); assert.equal(s.actionDiscard.includes(vetoId), false);
  const p = current(s); s = command(s, p, { type: 'recruit', count: 0 });
  s = command(s, p, { type: 'choose-action', cardId: s.openCards.find(c => c.effect.kind === 'revelation').id, order: 'special-first' });
  s = command(s, p, { type: 'special' }); assert.equal(s.phase, 'veto');
  assert.equal(getPlayerView(s, 'a').pending.command.type, 'special');
  assert.throws(() => command(s, p, { type: 'veto', prevent: true }), /turn/);
  s = command(s, 'a', { type: 'veto', prevent: true });
  assert.equal(s.phase, 'place'); assert.equal(s.vetoes.length, 0); assert.equal(s.actionDiscard.includes(vetoId), true);
  s = command(s, p, { type: 'place', placements: [] }); assert.equal(s.phase, 'recruit');
});

test('Rivalries scores exactly-once selections after simultaneous commitments', () => {
  let s = start(4, { pack: withEffect('rivalries') }); let owner;
  [s, owner] = selectSpecial(s, 'rivalries'); s = command(s, owner, { type: 'special' });
  const [r1, r2, r3] = s.regions.map(r => r.id);
  for (const [id, r] of [['a', r1], ['b', r1], ['c', r2], ['d', r3]]) s = command(s, id, { type: 'secret', region: r });
  assert.deepEqual(s.lastScoring.map(v => v.location), [r2, r3]); assert.equal(s.phase, 'place');
});

test('short schedule plays six rounds and three general scorings; tied winners share victory', () => {
  let s = start(4, { shortGame: true });
  // Equal empty boards make each of four opponents score zero, demonstrating a shared finish.
  for (const r of s.regions) for (const p of s.players) { p.province += r.pieces[p.id]; r.pieces[p.id] = 0; }
  const rounds = [];
  while (s.phase !== 'finished') {
    if (s.phase === 'power') {
      rounds.push(s.round); const used = []; const first = s.firstPlayer;
      for (let i = 0; i < 4; i++) { const p = s.players[(first + i) % 4]; const value = p.powers.find(v => !used.includes(v)); used.push(value); s = command(s, p.id, { type: 'play-power', value }); }
    } else if (s.phase === 'recruit') s = turn(s);
    else if (s.phase === 'secret') for (const p of s.players) s = command(s, p.id, { type: 'secret', region: null });
    else assert.fail(s.phase);
  }
  assert.deepEqual(rounds, [2, 3, 5, 6, 8, 9]); assert.deepEqual(s.winners, ids);
});

test('five-player setup and merged three-player stacks remain executable', () => {
  let five = createGame(['a', 'b', 'c', 'd', 'e'], { pack: createScenarioPack() });
  for (const [i, id] of ['a', 'b', 'c', 'd', 'e'].entries()) five = command(five, id, { type: 'play-power', value: 13 - i });
  assert.equal(five.players.length, 5); assert.equal(five.phase, 'recruit'); assertInvariants(five);
  let three = start(3, { mergeStacks: true }); assert.equal(three.openCards.length, 4);
  three = bid(three, [9, 8, 7]); for (let i = 0; i < 3; i++) three = turn(three);
  assert.equal(three.round, 2); assert.equal(three.openCards.length, 4); assertInvariants(three);
});

test('Veto redaction does not reveal a private recovered Power-card choice', () => {
  const pack = createScenarioPack();
  for (const c of pack.stacks[0]) c.effect = { kind: 'veto' };
  for (const c of pack.stacks[1]) c.effect = { kind: 'recover-power' };
  let s = bid(start(4, { pack })); s = turn(s, { cardId: s.openCards[0].id, special: {} });
  const id = current(s); s = command(s, id, { type: 'recruit', count: 0 });
  s = command(s, id, { type: 'choose-action', cardId: s.openCards.find(c => c.effect.kind === 'recover-power').id, order: 'special-first' });
  s = command(s, id, { type: 'special', value: s.bids[id] });
  assert.equal(getPlayerView(s, 'a').pending.command.value, undefined);
  assert.equal(getPlayerView(s, id).pending.command.value, s.bids[id]);
});


test('Veto holder sees announced public choices before deciding', () => {
  const pack = createScenarioPack(); for (const c of pack.stacks[0]) c.effect = { kind: 'veto' };
  let s = bid(start(4, { pack })); s = turn(s, { cardId: s.openCards[0].id, special: {} });
  const id = current(s); const destination = s.regions.find(r => r.id !== s.king).id;
  s = command(s, id, { type: 'recruit', count: 0 });
  s = command(s, id, { type: 'choose-action', cardId: 'your-majesty', order: 'special-first' });
  s = command(s, id, { type: 'special', region: destination });
  assert.equal(getPlayerView(s, 'a').pending.command.region, destination);
  s = command(s, 'a', { type: 'veto', prevent: false });
  assert.equal(s.king, destination); assert.equal(s.phase, 'place');
});
