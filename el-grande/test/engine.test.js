import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, getPlayerView, scoreLocation, assertInvariants, legalCommands, awaitingPlayers, result } from '../src/engine.js';
import { createScenarioPack, validatePack } from '../src/content.js';
import { createBasePack } from '../src/base-pack.js';
import { chooseCommand, playBot } from '../src/bots.js';
import { IDS, STANDARD, act, arrange, at, bid, game, playOut, ready, rng, skipTurn, who } from './helpers.js';

const first = s => s.regions.map(r => [r.id, r.scores[0]]);

test('the base pack is the real Spain board and the 45-card deck', () => {
  const pack = createBasePack();
  assert.equal(pack.mode, 'base');
  assert.deepEqual(pack.regions.map(r => r.name), ['Galicia', 'Pais Vasco', 'Aragon', 'Cataluna', 'Castilla la Vieja', 'Castilla la Nueva', 'Valencia', 'Sevilla', 'Granada']);
  assert.deepEqual(first(pack), [['galicia', 4], ['pais-vasco', 5], ['aragon', 5], ['cataluna', 4], ['castilla-vieja', 6], ['castilla-nueva', 7], ['valencia', 5], ['sevilla', 4], ['granada', 6]]);
  assert.deepEqual(pack.regions.find(r => r.id === 'castilla-vieja').neighbors.sort(), ['aragon', 'castilla-nueva', 'galicia', 'pais-vasco']);
  assert.deepEqual(pack.castilloScores, [5, 3, 1]);
  assert.deepEqual(pack.scoringTiles, [[8, 4, 0], [4, 0, 0]]);
  assert.deepEqual(pack.stacks.map(s => s.length), [11, 11, 11, 11, 1]);
  assert.deepEqual(pack.stacks.map(s => [...new Set(s.map(c => c.placements))]), [[1], [2], [3], [4], [5]]);
  assert.deepEqual(Object.values(pack.recruitment), [5, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1, 0, 0]);
});

test('validatePack accepts 10 or 11 cards per stack and rejects malformed content', () => {
  const ten = createBasePack(); ten.stacks = ten.stacks.map((s, i) => i < 4 ? s.slice(0, 10) : s);
  assert.equal(validatePack(ten), ten);
  const twelve = createBasePack(); twelve.stacks[0].push({ ...twelve.stacks[0][0], id: 'extra' });
  assert.throws(() => validatePack(twelve), /10 or 11/);
  const unknown = createBasePack(); unknown.stacks[0][0].effect = { kind: 'infiltration' };
  assert.throws(() => validatePack(unknown), /Unsupported/);
  const lopsided = createBasePack(); lopsided.regions[0].neighbors = ['granada'];
  assert.throws(() => validatePack(lopsided), /symmetric/);
  assert.throws(() => createGame(IDS.slice(0, 2)), /3-5 players/);
  assert.throws(() => createGame(IDS.slice(0, 4), { expansions: ['new-regency'] }), /Unsupported game option/);
  assert.throws(() => createGame(IDS.slice(0, 4), { mergeStacks: true }), /three-player/);
});

test('setup: Grande and 2 Caballeros per player in distinct drawn regions, King apart, 7 Court and 21 Province', () => {
  for (const n of [3, 4, 5]) {
    const s = game(n);
    assert.equal(new Set([s.king, ...s.players.map(p => p.grande)]).size, n + 1);
    for (const p of s.players) {
      assert.equal(p.court, 7); assert.equal(p.province, 21); assert.equal(at(s, p.grande).pieces[p.id], 2);
    }
    assert.equal(s.openCards.length, 5); assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
  }
  assert.equal(createGame(IDS.slice(0, 4), { seed: 9 }).king, createGame(IDS.slice(0, 4), { seed: 9 }).king);
});

test('Power cards are played clockwise from the first player with unique values; turns run high to low', () => {
  const s = game();
  assert.throws(() => act(s, 'b', { type: 'play-power', value: 9 }), /turn/);
  let t = act(s, 'a', { type: 'play-power', value: 8 });
  assert.throws(() => act(t, 'b', { type: 'play-power', value: 8 }), /already played/);
  for (const [id, value] of [['b', 3], ['c', 5], ['d', 9]]) t = act(t, id, { type: 'play-power', value });
  assert.deepEqual(t.turnOrder.map(i => t.players[i].id), ['d', 'a', 'c', 'b']);
  assert.equal(t.phase, 'recruit'); assert.deepEqual(awaitingPlayers(t), ['d']);
});

test('recruitment follows the power table and rejected commands leave the state untouched', () => {
  const limits = { 1: 5, 2: 5, 3: 4, 4: 4, 5: 3, 6: 3, 7: 2, 8: 2, 9: 2, 10: 1, 11: 1, 12: 0, 13: 0 };
  const seen = [];
  for (const values of [[13, 12, 11], [10, 9, 8], [7, 6, 5], [4, 3, 2], [1, 13, 12]]) {
    let s = game(3);
    for (const [i, id] of ['a', 'b', 'c'].entries()) s = act(s, id, { type: 'play-power', value: values[i] });
    while (s.phase === 'recruit') {
      const id = s.turn.player; const limit = limits[s.bids[id]]; const before = structuredClone(s);
      assert.throws(() => act(s, id, { type: 'recruit', count: limit + 1 }), /limit/);
      assert.deepEqual(s, before);
      const t = act(s, id, { type: 'recruit', count: limit });
      assert.equal(who(t, id).court, 7 + limit); seen.push(s.bids[id]);
      s = skipTurn(s, undefined, limit);
    }
  }
  assert.deepEqual([...new Set(seen)].sort((a, b) => a - b), Array.from({ length: 13 }, (_, i) => i + 1));
});

test('an exhausted Province lets you recruit from your own regions, never the Castillo or King region', () => {
  let s = arrange(game(), { pieces: { cataluna: { a: 21 }, 'castilla-vieja': { a: 2 } } });
  for (const [id, value] of [['a', 9], ['b', 8], ['c', 7], ['d', 6]]) s = act(s, id, { type: 'play-power', value });
  assert.equal(who(s, 'a').province, 0);
  const t = act(s, 'a', { type: 'recruit', count: 1, fallback: [{ region: 'cataluna', count: 1 }] });
  assert.equal(who(t, 'a').court, 8);
  assert.throws(() => act(s, 'a', { type: 'recruit', count: 1, fallback: [{ region: 'castillo', count: 1 }] }), /cannot take/);
  assert.throws(() => act(s, 'a', { type: 'recruit', count: 1, fallback: [{ region: 'castilla-vieja', count: 1 }] }), /cannot take/);
});

test('placement goes to regions neighbouring the King or the Castillo, within the card and Court limits', () => {
  let s = bid(arrange(game(), STANDARD));
  s = act(s, 'a', { type: 'recruit', count: 0 });
  const card = s.openCards.find(c => c.placements === 2);
  s = act(s, 'a', { type: 'choose-action', cardId: card.id, order: 'place-first' });
  assert.throws(() => act(s, 'a', { type: 'place', placements: [{ to: 'castilla-vieja', count: 1 }] }), /King's region/);
  assert.throws(() => act(s, 'a', { type: 'place', placements: [{ to: 'sevilla', count: 1 }] }), /neighbor/);
  assert.throws(() => act(s, 'a', { type: 'place', placements: [{ to: 'galicia', count: 3 }] }), /card limit/);
  assert.throws(() => act(s, 'a', { type: 'special', skip: true }), /place command/);
  const t = act(s, 'a', { type: 'place', placements: [{ to: 'castillo', count: 1 }, { to: 'aragon', count: 1 }] });
  assert.equal(t.castillo.a, 1); assert.equal(at(t, 'aragon').pieces.a, 5); assert.equal(who(t, 'a').court, 5);
});

test('ties score the next lower position; empty players score nothing; 3 players use two positions', () => {
  const s = arrange(game(), { pieces: { aragon: { a: 2, b: 2, c: 2, d: 1 } } });
  assert.deepEqual(scoreLocation(s, 'aragon'), { a: 4, b: 4, c: 4, d: 1 });
  at(s, 'aragon').pieces = { a: 3, b: 2, c: 2, d: 0 };
  assert.deepEqual(scoreLocation(s, 'aragon'), { a: 5, b: 1, c: 1, d: 0 });
  const three = arrange(game(3), { pieces: { valencia: { a: 3, b: 2, c: 1 } } });
  assert.deepEqual(scoreLocation(three, 'valencia'), { a: 5, b: 3, c: 0 });
});

test('King and Grande bonuses go only to a sole first place', () => {
  const s = arrange(game(), { king: 'granada', grandes: { a: 'granada' }, pieces: { granada: { a: 3, b: 2, c: 1 } } });
  assert.deepEqual(scoreLocation(s, 'granada'), { a: 6 + 2 + 2, b: 3, c: 1, d: 0 });
  at(s, 'granada').pieces.b = 3;
  assert.deepEqual(scoreLocation(s, 'granada'), { a: 3, b: 3, c: 1, d: 0 });
});

test('general scoring: secret discs, Castillo scored first, its Caballeros move, the King region sends them to Court', () => {
  let s = arrange(game(4, { shortGame: true }), { ...STANDARD, castillo: { a: 3, b: 1 } });
  while (s.phase !== 'secret') s = s.phase === 'power' ? bid(s) : skipTurn(s);
  assert.equal(s.round, 3);
  s = act(s, 'a', { type: 'secret', region: 'cataluna' });
  assert.deepEqual(getPlayerView(s, 'b').pending.choices, {});
  s = act(s, 'b', { type: 'secret', region: 'castilla-vieja' });
  s = act(s, 'c', { type: 'secret', region: null });
  s = act(s, 'd', { type: 'secret', region: 'sevilla' });
  assert.equal(s.lastScoring[0].location, 'castillo'); assert.deepEqual(s.lastScoring[0].points, { a: 5, b: 3, c: 0, d: 0 });
  assert.deepEqual(s.lastScoring.slice(1).map(x => x.location), s.regions.map(r => r.id));
  assert.equal(at(s, 'cataluna').pieces.a, 3); assert.equal(who(s, 'b').court, 7);
  assert.equal(s.lastScoring.find(x => x.location === 'cataluna').points.a, 4);
  assert.deepEqual(s.lastReveal.choices, { a: 'cataluna', b: 'castilla-vieja', c: null, d: 'sevilla' });
  assert.equal(s.phase, 'power'); assert.equal(s.round, 5);
});

test('a general-scoring disc that names no region is revealed as unclear and returns the Caballeros to Court', () => {
  let s = arrange(game(4, { shortGame: true }), { ...STANDARD, castillo: { a: 3, b: 1 } });
  while (s.phase !== 'secret') s = s.phase === 'power' ? bid(s) : skipTurn(s);
  s = act(s, 'a', { type: 'secret', region: 'portugal' });
  s = act(s, 'b', { type: 'secret', region: 'castillo' });
  s = act(s, 'c', { type: 'secret', region: 'france' });
  s = act(s, 'd', { type: 'secret' });
  assert.deepEqual(s.lastReveal.choices, { a: null, b: null, c: null, d: null });
  assert.equal(who(s, 'a').court, 7); assert.equal(who(s, 'b').court, 7);
  assert.deepEqual(s.castillo, { a: 0, b: 0, c: 0, d: 0 });
});

test('player views hide the Castillo split, deck order, opposing hands and pending secret choices', () => {
  const s = arrange(game(), { castillo: { a: 2, c: 1 } });
  const view = getPlayerView(s, 'b');
  assert.deepEqual(view.castillo, { b: 0 }); assert.equal(view.decks, undefined);
  assert.deepEqual(view.deckCounts, [10, 10, 10, 10, 0]);
  assert.equal(view.players[0].powers, undefined); assert.equal(view.players[0].powerCount, 13);
  assert.equal(view.players[1].powers.length, 13); assert.deepEqual(view.players[1].discardedPowers, []);
  assert.equal(view.viewer, 'b'); assert.deepEqual(view.awaiting, ['a']);
  assert.equal(JSON.stringify(view).includes('"stacks"'), false);
});

test('commands are rejected for the wrong player, phase, or a finished game', () => {
  const s = game();
  assert.throws(() => act(s, 'z', { type: 'play-power', value: 1 }), /Unknown player/);
  assert.throws(() => act(s, 'a', { type: 'recruit', count: 1 }), /play-power/);
  assert.throws(() => act(s, 'a', { type: 'play-power', value: 14 }), /not in hand/);
  assert.throws(() => act(s, 'a', null), /Command type/);
  let t = bid(s);
  t = act(t, 'a', { type: 'recruit', count: 0 });
  assert.throws(() => act(t, 'a', { type: 'choose-action', cardId: 'nope', order: 'place-first' }), /unavailable/);
  assert.throws(() => act(t, 'a', { type: 'choose-action', cardId: t.openCards[0].id, order: 'both' }), /place-first/);
  const done = playOut(game(3, { shortGame: true }), (state, id, commands) => commands[0]);
  assert.equal(done.phase, 'finished'); assert.ok(done.winners.length >= 1);
  assert.throws(() => act(done, 'a', { type: 'play-power', value: 1 }), /finished/);
});

test('short game plays rounds 2,3,5,6,8,9 with three general scorings; merged three-player stacks show four cards', () => {
  const rounds = []; let scorings = 0;
  playOut(game(4, { shortGame: true }), (s, id, commands) => {
    if (s.phase === 'power' && !Object.keys(s.bids).length) rounds.push(s.round);
    if (s.phase === 'secret' && !Object.keys(s.pending.choices).length && s.pending.kind === 'general') scorings++;
    return commands.find(c => c.skip) ?? commands[0];
  });
  assert.deepEqual(rounds, [2, 3, 5, 6, 8, 9]); assert.equal(scorings, 3);
  let three = game(3, { mergeStacks: true });
  assert.equal(three.openCards.length, 4); assert.equal(three.decks[1].length, 21);
  three = bid(three); while (three.phase !== 'power') three = skipTurn(three);
  assert.equal(three.openCards.length, 4); assertInvariants(three);
});

test('every command legalCommands offers is accepted, across a whole seeded game', () => {
  let s = game(4, { seed: 21 }); const random = rng(21); let checked = 0;
  while (s.phase !== 'finished') {
    const waiting = awaitingPlayers(s);
    for (const id of IDS.slice(0, 4).filter(id => !waiting.includes(id))) assert.deepEqual(legalCommands(s, id), []);
    const id = waiting[Math.floor(random() * waiting.length)];
    const commands = legalCommands(s, id);
    assert.ok(commands.length, `no legal command in ${s.phase}`);
    for (const c of commands) { applyAction(s, id, c); checked++; }
    s = applyAction(s, id, commands[Math.floor(random() * commands.length)]);
  }
  assert.ok(checked > 1000);
});

for (const n of [3, 4, 5]) {
  test(`a full 9-round ${n}-player game of seeded random legal play ends with invariants and private views intact`, () => {
    for (const seed of [1, 2]) {
      let s = game(n, { seed }); const random = rng(seed * 7 + n); let generalScorings = 0;
      while (s.phase !== 'finished') {
        const waiting = awaitingPlayers(s);
        const id = waiting[Math.floor(random() * waiting.length)];
        const commands = legalCommands(s, id);
        const before = s.phase === 'secret' && s.pending.kind === 'general' && !Object.keys(s.pending.choices).length;
        s = applyAction(s, id, commands[Math.floor(random() * commands.length)]);
        if (before) generalScorings++;
        assertInvariants(s);
        const view = getPlayerView(s, id);
        assert.deepEqual(Object.keys(view.castillo), [id]);
        assert.ok(view.players.every(p => p.id === id || p.powers === undefined));
        if (view.pending?.choices) assert.ok(Object.keys(view.pending.choices).every(k => k === id));
      }
      assert.equal(s.round, 9); assert.equal(generalScorings, 3);
      assert.ok(s.players.every(p => p.powers.length + p.discardedPowers.length === 13));
      assert.ok(s.winners.every(id => who(s, id).score === Math.max(...s.players.map(p => p.score))));
    }
  });
}

for (const n of [3, 4, 5]) {
  test(`${n} bots finish a full game using only their player views`, () => {
    const random = rng(n);
    const s = playOut(game(n, { seed: 40 + n }), (state, id) => playBot(state, id, { random }));
    assert.equal(s.phase, 'finished'); assertInvariants(s);
    assert.ok(s.players.some(p => p.score > 0));
  });
}

test('the bot picks a legal command from a view and prefers scoring well', () => {
  const s = ready('score-chosen', { ...STANDARD, pieces: { ...STANDARD.pieces, cataluna: { a: 3 } } });
  const commands = legalCommands(s, 'a');
  const choice = chooseCommand(getPlayerView(s, 'a'), commands, { random: rng(1) });
  assert.ok(commands.some(c => JSON.stringify(c) === JSON.stringify(choice)));
  assert.ok(scoreLocation(s, choice.region).a >= 4, `bot scored ${choice.region}`);
  assert.throws(() => chooseCommand(getPlayerView(s, 'b'), []), /no legal command/);
});

test('the scenario pack still runs for synthetic tests', () => {
  const s = createGame(IDS.slice(0, 3), { pack: createScenarioPack(), seed: 4 });
  assert.equal(s.contentMode, 'scenario');
  const done = playOut(s, (state, id, commands) => commands[commands.length - 1]);
  assert.equal(done.phase, 'finished');
});

test('result is null until the game ends, then the winners share 1st and the rest place by score', () => {
  const random = rng(5);
  let s = game(4, { seed: 5 });
  assert.equal(result(s), null);
  let checkedMid = false;
  while (s.phase !== 'finished') {
    const id = awaitingPlayers(s)[0];
    s = applyAction(s, id, playBot(s, id, { random }));
    if (!checkedMid && s.round > 4) { assert.equal(result(s), null); checkedMid = true; }
  }
  const r = result(s);
  assert.equal(r.kind, 'versus');
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.map(x => x.players[0]), IDS.slice(0, 4));
  for (const side of r.sides) {
    const p = who(s, side.players[0]);
    assert.equal(side.place, 1 + s.players.filter(q => q.score > p.score).length);
    assert.equal(side.place === 1, s.winners.includes(p.id));
    assert.equal(r.scores[p.id], p.score);
  }
  const tied = structuredClone(s);
  tied.players[0].score = tied.players[1].score = 999;
  tied.winners = [tied.players[0].id, tied.players[1].id];
  const places = result(tied).sides.map(x => x.place);
  assert.deepEqual(places.slice(0, 2), [1, 1]);
  assert.ok(places.slice(2).every(n => n >= 3), "a shared 1st pushes the next Grande to 3rd");
});
