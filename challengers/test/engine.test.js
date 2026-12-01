import test from 'node:test';
import assert from 'node:assert/strict';
import { TRAINERS } from '../public/mechanics-trainers.js';
import { createGame, act, view, waitingOn, cardPower, DEFS, SIX_SETS, result } from '../src/engine.js';
import { createRoom, join, act as roomAct, result as roomResult } from '../src/room.js';

// One simple, legal deck-phase move for a seat.
function deckStep(s, id, step = 0) {
  const v = view(s, id), d = v.dp;
  if (d.prompt) {
    const p = d.prompt;
    const ans = p.k === 'extraFrom' ? p.from[0].u : p.k === 'mustRemove' ? v.deck.find((c) => DEFS[c.id].pow >= p.min).u : null;
    act(s, id, { t: 'answer', v: ans });
  } else if (d.stage === 'trainer') act(s, id, { t: 'trainer', id: v.offer[step % v.offer.length] });
  else if (d.stage === 'option') act(s, id, { t: 'option', i: step % v.plan[s.round - 1].length });
  else if (d.stage === 'pick') {
    const need = Math.min(v.plan[s.round - 1][d.opt].n, d.drawn.length);
    if (d.picked.length < need) act(s, id, { t: 'pick', u: d.drawn.find((c) => !d.picked.includes(c.u)).u });
    else act(s, id, { t: 'confirm' });
  } else if (d.stage === 'remove') act(s, id, { t: 'remove', us: [] });
}
// A simple, legal answer to a match prompt.
function promptAnswer(p) {
  if (p.k === 'topOrBottom') return 'top';
  if (p.k === 'pickCards') return p.legal.slice(0, Math.max(p.min, 0));
  if (p.k === 'pickSeat') return p.legal[0];
  if (p.k === 'split2') return p.us[0].u;
  if (p.k === 'split3') return p.us.length > 1 ? { top: p.us[0].u, bottom: p.us[1].u } : {};
  if (p.k === 'order') return p.us.map((c) => c.u);
}
// Plays a whole tournament with simple, legal choices for every seat. Trainers are flipped on every other chance.
function autoplay(n, opts = {}, seed = 1, stats = { flips: 0 }) {
  const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
  const s = createGame({ players, opts, seed });
  for (let step = 0; step < 20000 && s.phase !== 'over'; step++) {
    const ids = waitingOn(s);
    assert.ok(ids.length, `stuck in ${s.phase} round ${s.round}`);
    const id = ids[step % ids.length], v = view(s, id), me = v.me;
    if (s.phase === 'deck' || s.phase === 'finalprep') { deckStep(s, id, step); continue; }
    const m = v.matches.find((x) => !x.over && x.sides.some((y) => y.pi === me));
    const si = m.sides.findIndex((y) => y.pi === me);
    if (m.prompt && m.prompt.side === si) act(s, id, { t: 'answer', v: promptAnswer(m.prompt) });
    else if (m.canFlip && step % 2 === 0) { act(s, id, { t: 'flip' }); stats.flips++; }
    else act(s, id, { t: 'reveal' });
  }
  return s;
}

test('every card set has the printed card count', () => {
  const count = (set) => Object.values(DEFS).filter((d) => d.set === set).reduce((t, d) => t + d.copies, 0);
  for (const k of [...SIX_SETS.beach, ...SIX_SETS.base]) assert.equal(count(k), 40, k);
  assert.equal(count('R'), 20); assert.equal(count('Y'), 20);
});

test('every player starts with 3 newbies, 2 amateurs, a pup that peeks the top card, and a champion', () => {
  const players = Array.from({ length: 8 }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
  const s = createGame({ players, seed: 3 });
  for (const p of s.players.filter((x) => !x.robot)) {
    const cards = p.deck.map((u) => DEFS[s.inst[u]]);
    assert.deepEqual(cards.map((d) => `${d.id}:${d.pow}`).sort(), ['S-1:1', 'S-1:1', 'S-1:1', 'S-2:2', 'S-2:2', 'S-3:3', 'S-4:4']);
  }
  assert.equal(DEFS['S-3'].fx.k, 'peekTopKeepOrBottom');
  for (const id of ['S-1', 'S-2', 'S-4']) assert.equal(DEFS[id].fx, null);
});

test('8 player schedule is a fresh full round robin every game', () => {
  const players = Array.from({ length: 8 }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
  const seen = new Set();
  for (let seed = 1; seed <= 100; seed++) {
    const s = createGame({ players, seed });
    const met = new Map();
    s.schedule.forEach((round) => {
      assert.equal(new Set(round.flat()).size, 8);
      round.forEach(([a, b]) => { const k = [a, b].sort().join(); met.set(k, (met.get(k) || 0) + 1); });
    });
    assert.equal(met.size, 28);
    assert.ok([...met.values()].every((v) => v === 1));
    seen.add(JSON.stringify(s.schedule));
  }
  assert.ok(seen.size > 50, 'schedules vary with the seed');
});

for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
  test(`${n} player tournament reaches a winner`, () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = autoplay(n, {}, seed);
      assert.equal(s.phase, 'over');
      assert.ok(s.winner != null);
    }
  });
}

test('base sets and mixed sets play through', () => {
  for (let seed = 1; seed <= 10; seed++) {
    autoplay(4, { basic: 'Y', sets: SIX_SETS.base.slice(0, 5) }, seed);
    autoplay(3, { basic: 'R', sets: ['F', 'T', 'K', 'O', 'W'] }, seed);
    autoplay(6, { basic: 'Y', sets: ['M', 'C', 'H', 'P', 'V'], robotLevel: 5 }, seed);
  }
});

test('cards are conserved across a tournament', () => {
  const s = autoplay(4, { sets: ['U', 'B', 'C', 'T', 'F'] }, 7);
  const seen = new Set();
  const add = (u) => { assert.ok(!seen.has(u), 'card ' + u + ' in two places'); seen.add(u); };
  s.players.forEach((p) => p.deck.forEach(add));
  Object.values(s.piles).forEach((p) => [...p.draw, ...p.discard].forEach(add));
  assert.ok(seen.size <= Object.keys(s.inst).length);
});

test('every card has a name, art and rules text when it has an effect', async () => {
  const { cardName, cardText, cardArt } = await import('../public/theme.js');
  for (const d of Object.values(DEFS)) {
    assert.notEqual(cardName(d.id), d.id, 'name for ' + d.id);
    assert.ok(cardArt(d.id).species);
    if (d.fx) assert.ok(cardText(d), 'text for ' + d.id + ' ' + d.fx.k);
  }
});

// ---------- Trainers Expansion ----------
const seats8 = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));

test('with the expansion off nobody has a trainer and the game plays as it did', () => {
  for (const n of [1, 3, 4]) {
    const s = createGame({ players: seats8(n), seed: 4 });
    const v = view(s, 'p0');
    assert.equal(v.opts.trainers, false);
    assert.equal(v.offer, null);
    assert.ok(v.players.every((p) => p.trainer === null));
    assert.equal(v.dp.stage, 'option');
    assert.throws(() => act(s, 'p0', { t: 'trainer', id: 'fighter' }));
    if (n % 2) assert.equal(s.players.at(-1).deck.length, 8, 'the robot keeps its 8 cards');
  }
  for (const n of [1, 2, 5, 8]) assert.deepEqual(autoplay(n, { trainers: false }, 9), autoplay(n, {}, 9));
  const s = autoplay(2, {}, 2);
  assert.ok(s.players.every((p) => !p.trainer));
});

test('trainers are dealt 3 each up to 5 players, 2 each from 6, and all 16 solo', () => {
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const s = createGame({ players: seats8(n), opts: { trainers: true }, seed: n });
    const offers = seats8(n).map((p) => view(s, p.id).offer);
    for (const o of offers) assert.equal(o.length, n === 1 ? 16 : n <= 5 ? 3 : 2);
    const all = offers.flat();
    assert.equal(new Set(all).size, all.length, 'no trainer is dealt twice');
    assert.ok(all.every((id) => TRAINERS.some((t) => t.id === id)));
    assert.equal(view(s, 'p0').dp.stage, 'trainer');
    assert.throws(() => act(s, 'p0', { t: 'option', i: 0 }), 'a trainer is kept before drawing');
    assert.throws(() => act(s, 'p0', { t: 'trainer', id: 'no-such-trainer' }));
    act(s, 'p0', { t: 'trainer', id: offers[0][0] });
    for (const p of seats8(n)) assert.deepEqual(view(s, p.id).players[0].trainer, { id: offers[0][0], used: false }, 'everyone sees the kept trainer');
    assert.equal(view(s, 'p0').offer, null);
  }
});

test('with an odd player count the robot gets a fifth drone and never a trainer', () => {
  for (const n of [1, 3, 5, 7]) {
    const fresh = createGame({ players: seats8(n), opts: { trainers: true }, seed: n }), deck = fresh.players.find((p) => p.robot).deck;
    assert.equal(deck.filter((u) => fresh.inst[u] === 'X-5').length, 5);
    assert.equal(deck.length, 9);
    const s = autoplay(n, { trainers: true }, n), robot = s.players.find((p) => p.robot);
    assert.ok(!robot.trainer && !robot.offer);
    assert.ok(s.players.filter((p) => !p.robot).every((p) => p.trainer));
  }
  const even = createGame({ players: seats8(4), opts: { trainers: true }, seed: 1 });
  assert.ok(even.players.every((p) => !p.robot));
});

// A duel where 'me' keeps the given trainer. The rival keeps one with no always-on rule.
function duel(trainer, seed = 5) {
  const s = createGame({ players: [{ id: 'me', name: 'Me' }, { id: 'rival', name: 'Rival' }], opts: { trainers: true }, seed });
  const rival = trainer === 'earlybird' ? 'clearer' : 'earlybird';
  s.players[0].offer = [trainer]; s.players[1].offer = [rival];
  act(s, 'me', { t: 'trainer', id: trainer }); act(s, 'rival', { t: 'trainer', id: rival });
  return s;
}
function finishDeck(s, id) { for (let i = 0; i < 40 && view(s, id).dp.stage !== 'ready'; i++) deckStep(s, id); }
// Both players build their decks and the round 1 match begins.
function toMatch(s) { finishDeck(s, 'rival'); finishDeck(s, 'me'); assert.equal(s.phase, 'match'); return s; }
// Lays out the match: cards by id for each side (tote top first, stack bottom first, one bench card per chair).
function arrange(s, layout, holder) {
  const m = s.matches[0];
  m.prompt = null; m.cont = null;
  for (const id of ['me', 'rival']) {
    const pi = s.players.findIndex((p) => p.id === id), si = m.sides.findIndex((x) => x.pi === pi), S = m.sides[si], L = layout[id] || {};
    const mint = (c) => { const u = s.next++; s.inst[u] = c; s.players[pi].deck.push(u); return u; };
    Object.assign(S, { deck: (L.deck || []).map(mint), stack: (L.stack || []).map(mint), bench: (L.bench || []).map((c) => ({ cards: [mint(c)] })), exhaust: (L.exhaust || []).map(mint), imm: {}, atk: {}, next: [] });
    if (id === holder) { m.holder = si; m.attacker = 1 - si; }
  }
  return s;
}
// What 'me' can see of the match.
function look(s) {
  const v = view(s, 'me'), m = v.matches[0], si = m.sides.findIndex((x) => x.pi === v.me);
  return { v, m, si, mine: m.sides[si], theirs: m.sides[1 - si], holding: m.holder === si, prompt: m.prompt?.side === si ? m.prompt : null };
}
const ids = (cards) => cards.map((c) => c.id);
const chairs = (side) => side.bench.map((seat) => ids(seat.cards));
const reveal = (s, id = 'me') => act(s, id, { t: 'reveal' });
// Flips the trainer and answers its prompt by picking the card with this id.
function flipPick(s, cardId) {
  act(s, 'me', { t: 'flip' });
  const p = look(s).prompt, u = p.legal.find((x) => s.inst[x] === cardId);
  assert.ok(u != null, `${cardId} can be picked`);
  act(s, 'me', { t: 'answer', v: [u] });
  return p.legal.map((x) => s.inst[x]);
}
const NO_RULES = 'clearer';

test('Changer: a pile A card starts every match in your chairs, and the flip returns a small chair card to the tote', () => {
  const start = (trainer) => {
    const s = duel(trainer);
    finishDeck(s, 'rival');
    for (let i = 0; i < 40 && view(s, 'me').dp.stage !== 'remove'; i++) deckStep(s, 'me');
    const before = view(s, 'me').piles.A;
    deckStep(s, 'me');
    const { v, mine } = look(s), placed = [...mine.bench.flatMap((seat) => seat.cards), ...mine.exhaust];
    return { drawn: before - v.piles.A, placed };
  };
  const got = start('changer');
  assert.equal(got.drawn, 1);
  assert.equal(got.placed.length, 1);
  assert.equal(DEFS[got.placed[0].id].lvl, 'A');
  assert.deepEqual(start(NO_RULES), { drawn: 0, placed: [] });

  const s = arrange(toMatch(duel('changer')), { me: { deck: ['S-1'], bench: ['X-4', 'S-4'] }, rival: { stack: ['X-R6'] } }, 'rival');
  assert.deepEqual(flipPick(s, 'S-4'), ['S-4'], 'only base power 4 or less');
  reveal(s);
  assert.deepEqual(ids(look(s).mine.stack), ['S-4']);
  assert.deepEqual(chairs(look(s).mine), [['X-4']]);
});

test('Chiller: the closest chair stacks different cards up to power 5 and they stop counting', () => {
  const run = (trainer) => {
    const s = arrange(toMatch(duel(trainer)), { me: { stack: ['X-R3', 'X-4', 'X-1', 'S-2', 'S-1'], deck: ['U-C1', 'S-1'] }, rival: { deck: ['X-R6'] } }, 'me');
    reveal(s, 'rival');
    const bench = look(s).mine.bench;
    reveal(s);
    return { bench, counted: look(s).mine.stack[0].p - DEFS['U-C1'].pow };
  };
  const chill = run('chiller');
  assert.deepEqual(chill.bench.map((seat) => [seat.kind, ...ids(seat.cards)]), [['chill', 'S-1', 'S-2', 'X-1'], [null, 'X-4'], [null, 'X-R3']]);
  assert.equal(chill.counted, 0, 'cards on the chill chair are ignored by effects');
  const plain = run(NO_RULES);
  assert.equal(plain.bench.length, 5);
  assert.equal(plain.counted, 3);
});

test('Clearer: the flip moves a chair card of power 3 or less to the cooler, once per match', () => {
  const s = arrange(toMatch(duel('clearer')), { me: { deck: ['S-1', 'S-1'], bench: ['X-4', 'S-1'] }, rival: { stack: ['X-R6'] } }, 'rival');
  assert.equal(look(s).m.canFlip, true);
  assert.deepEqual(flipPick(s, 'S-1'), ['S-1']);
  const { mine, m, v } = look(s);
  assert.deepEqual(chairs(mine), [['X-4']]);
  assert.deepEqual(ids(mine.exhaust), ['S-1']);
  assert.deepEqual(v.players[v.me].trainer, { id: 'clearer', used: true });
  assert.equal(m.canFlip, false);
  assert.throws(() => act(s, 'me', { t: 'flip' }));
});

test('Collector: the closest chair keeps one card that is not Boardwalk or Sunburst, and its set gets +1', () => {
  const run = (trainer) => {
    const s = arrange(toMatch(duel(trainer)), { me: { stack: ['B-A3', 'U-A4', 'U-A4', 'Y-A2'], deck: ['B-B4', 'U-B4'] }, rival: { deck: ['X-R6', 'X-5'] } }, 'me');
    reveal(s, 'rival');
    const bench = look(s).mine.bench;
    reveal(s); reveal(s);
    return { bench: bench.map((seat) => [seat.kind, ...ids(seat.cards)]), powers: look(s).mine.stack.map((c) => [c.id, c.p]) };
  };
  const got = run('collector');
  assert.deepEqual(got.bench, [['collect', 'U-A4'], [null, 'Y-A2'], [null, 'U-A4'], [null, 'B-A3']]);
  assert.deepEqual(got.powers, [['B-B4', 5], ['U-B4', 6]]);
  const plain = run(NO_RULES);
  assert.deepEqual(plain.bench, [[null, 'Y-A2'], [null, 'U-A4', 'U-A4'], [null, 'B-A3']]);
  assert.deepEqual(plain.powers, [['B-B4', 5], ['U-B4', 5]]);
});

test('Defender: a base power 4 card holds the pennant at 5', () => {
  const run = (trainer) => {
    const s = arrange(toMatch(duel(trainer)), { me: { stack: ['S-4'], deck: ['S-1'] }, rival: { deck: ['X-3', 'X-5'] } }, 'me');
    const total = look(s).mine.total;
    reveal(s, 'rival');
    return { total, holding: look(s).holding };
  };
  assert.deepEqual(run('defender'), { total: 5, holding: true });
  assert.deepEqual(run(NO_RULES), { total: 4, holding: false });
});

test('Early Bird: the flip puts any tote card on top', () => {
  const s = arrange(toMatch(duel('earlybird')), { me: { deck: ['S-1', 'S-2', 'U-C3'] }, rival: { stack: ['X-R6'] } }, 'rival');
  assert.deepEqual(flipPick(s, 'U-C3').sort(), ['S-1', 'S-2', 'U-C3']);
  reveal(s);
  assert.deepEqual(ids(look(s).mine.stack), ['U-C3']);
});

test('Fighter: base power 2 cards attack at 3 and hold the pennant at 2', () => {
  const run = (trainer) => {
    const s = arrange(toMatch(duel(trainer)), { me: { deck: ['S-2', 'S-1'] }, rival: { stack: ['X-2'], deck: ['X-5'] } }, 'rival');
    reveal(s);
    return { holding: look(s).holding, total: look(s).mine.total };
  };
  assert.deepEqual(run('fighter'), { holding: true, total: 2 });
  assert.deepEqual(run(NO_RULES), { holding: false, total: 2 });
});

test('Logistician: a seventh chair, and two cards at most per chair', () => {
  const run = (trainer, stack) => {
    const s = arrange(toMatch(duel(trainer)), { me: { stack, deck: ['S-1'] }, rival: { deck: ['X-R6', 'X-5'] } }, 'me');
    reveal(s, 'rival');
    if (s.players[1].wins) return { lost: true };
    const { mine } = look(s);
    return { lost: false, seats: mine.seats, chairs: chairs(mine) };
  };
  const seven = ['X-R6', 'X-R3', 'X-4', 'X-3', 'X-2', 'X-1', 'X-5'];
  const wide = run('logistician', seven);
  assert.equal(wide.lost, false);
  assert.equal(wide.seats, 7);
  assert.equal(wide.chairs.length, 7);
  assert.equal(run(NO_RULES, seven).lost, true, 'seven different cards overflow six chairs');
  assert.equal(run('logistician', [...seven, 'X-R4']).lost, true, 'an eighth chair is too many');
  assert.deepEqual(run('logistician', ['S-1', 'S-1', 'S-1']).chairs, [['S-1', 'S-1'], ['S-1']]);
  assert.deepEqual(run(NO_RULES, ['S-1', 'S-1', 'S-1']).chairs, [['S-1', 'S-1', 'S-1']]);
});

test('Motivator: the champion leaves for good in round 1, and the flip returns a level A chair card to the tote', () => {
  const starters = (trainer) => ids(view(toMatch(duel(trainer)), 'me').deck).filter((id) => id.startsWith('S-')).sort();
  assert.deepEqual(starters('motivator'), ['S-1', 'S-1', 'S-1', 'S-2', 'S-2', 'S-3']);
  assert.deepEqual(starters(NO_RULES), ['S-1', 'S-1', 'S-1', 'S-2', 'S-2', 'S-3', 'S-4']);

  const s = arrange(toMatch(duel('motivator')), { me: { deck: ['S-1'], bench: ['U-B4', 'U-A4', 'S-2'] }, rival: { stack: ['X-R6'] } }, 'rival');
  assert.deepEqual(flipPick(s, 'U-A4'), ['U-A4'], 'only level A cards');
  reveal(s);
  assert.deepEqual(ids(look(s).mine.stack), ['U-A4']);
});

test('Planner: 2 fans in round 1, and the flip sends any tote card to the bottom', () => {
  const fans = (trainer) => { const v = view(duel(trainer), 'me'); return v.players[v.me].fans; };
  assert.equal(fans('planner'), 2);
  assert.equal(fans(NO_RULES), 0);

  const s = arrange(toMatch(duel('planner')), { me: { deck: ['U-C3', 'S-1', 'S-2'] }, rival: { stack: ['X-R6'], deck: ['X-5'] } }, 'rival');
  flipPick(s, 'U-C3');
  reveal(s); reveal(s); reveal(s);
  assert.deepEqual(ids(look(s).mine.stack), ['S-1', 'S-2', 'U-C3']);
});

test('Revitalizer: the top tote card starts every match in the cooler, and the flip returns a cooler card to the tote', () => {
  const start = (trainer) => {
    const s = toMatch(duel(trainer)), { v, mine } = look(s);
    return { cooler: mine.exhaust.length, inPlay: mine.deck + mine.stack.length + mine.exhaust.length - v.players[v.me].deckSize };
  };
  assert.deepEqual(start('revitalizer'), { cooler: 1, inPlay: 0 });
  assert.deepEqual(start(NO_RULES), { cooler: 0, inPlay: 0 });

  const s = arrange(toMatch(duel('revitalizer')), { me: { deck: ['S-1'], exhaust: ['U-C3', 'S-2'] }, rival: { stack: ['X-R6'] } }, 'rival');
  flipPick(s, 'U-C3');
  reveal(s);
  assert.deepEqual(ids(look(s).mine.stack), ['U-C3']);
  assert.deepEqual(ids(look(s).mine.exhaust), ['S-2']);
});

test('Strategist: draws 6, and takes a fan at the next round after a lost match', () => {
  const run = (trainer) => {
    const s = duel(trainer);
    act(s, 'me', { t: 'option', i: 0 });
    const drawn = view(s, 'me').dp.drawn.length;
    arrange(toMatch(s), { me: { deck: ['S-1'] }, rival: { stack: ['X-R6'], deck: ['X-5'] } }, 'rival');
    const fans = () => view(s, 'me').players[0].fans, before = fans();
    reveal(s);
    assert.equal(s.round, 2, 'the lost match ends round 1');
    return { drawn, consolation: fans() - before };
  };
  assert.deepEqual(run('strategist'), { drawn: 6, consolation: 1 });
  assert.deepEqual(run(NO_RULES), { drawn: 5, consolation: 0 });
});

test('Tactician: orders the top 3 cards before the first reveal, and again with the flip', () => {
  const s = toMatch(duel('tactician'));
  const first = look(s);
  assert.equal(first.prompt?.k, 'order');
  assert.equal(first.prompt.us.length, 3);
  assert.ok(first.m.sides.every((side) => side.stack.length === 0), 'nothing is revealed before the trainer has ordered');
  const order = first.prompt.us.map((c) => c.u).reverse();
  act(s, 'me', { t: 'answer', v: order });
  for (let i = 0; i < 6 && !look(s).mine.stack.length; i++) {
    const rivalPrompt = view(s, 'rival').matches[0].prompt;
    if (rivalPrompt) act(s, 'rival', { t: 'answer', v: promptAnswer(rivalPrompt) }); else reveal(s);
  }
  assert.equal(look(s).mine.stack[0].u, order[0]);
  assert.equal(toMatch(duel(NO_RULES)).matches[0].prompt?.k === 'order', false);

  const f = arrange(toMatch(duel('tactician')), { me: { deck: ['U-C3', 'S-1', 'S-2', 'X-5'] }, rival: { stack: ['X-R6'], deck: ['X-5'] } }, 'rival');
  act(f, 'me', { t: 'flip' });
  const p = look(f).prompt, pick = (id) => p.us.find((c) => c.id === id).u;
  assert.deepEqual(ids(p.us), ['U-C3', 'S-1', 'S-2']);
  act(f, 'me', { t: 'answer', v: [pick('S-2'), pick('S-1'), pick('U-C3')] });
  reveal(f); reveal(f); reveal(f);
  assert.deepEqual(ids(look(f).mine.stack), ['S-2', 'S-1', 'U-C3']);
});

test('Transformer: the flip trades a chair card of power 4 or more for the top pile B card in the cooler', () => {
  const s = arrange(toMatch(duel('transformer')), { me: { deck: ['S-1'], bench: ['X-3', 'S-1'] }, rival: { stack: ['X-R6'] } }, 'rival');
  const before = look(s), held = (x) => x.mine.exhaust.length + x.mine.deck;
  assert.deepEqual(flipPick(s, 'X-3'), ['X-3'], 'only base power 4 or more');
  const after = look(s);
  assert.deepEqual(chairs(after.mine), [['S-1']]);
  assert.equal(before.v.piles.B - after.v.piles.B, 1);
  assert.equal(held(after) - held(before), 1, 'the pile B card joins the match');
  assert.ok(ids(before.v.deck).includes('X-3'));
  assert.ok(!ids(after.v.deck).includes('X-3'), 'the removed card has left the deck for good');
});

test('Uplifter: the flip gives the last revealed card +3 for the attack and can win the pennant at once', () => {
  const s = arrange(toMatch(duel('uplifter')), { me: { deck: ['X-4', 'S-1'] }, rival: { stack: ['X-R6'], deck: ['X-5'] } }, 'rival');
  assert.equal(look(s).m.canFlip, false, 'no card revealed yet');
  reveal(s);
  assert.equal(look(s).holding, false);
  act(s, 'me', { t: 'flip' });
  const { holding, mine } = look(s);
  assert.equal(holding, true, '5 + 3 reaches 8');
  assert.equal(mine.deck, 1, 'no further card was revealed');
  assert.equal(mine.total, 5, 'the bonus ends with the attack');
});

test('Urbanist: Boardwalk cards attack with +1', () => {
  const run = (trainer) => {
    const s = arrange(toMatch(duel(trainer)), { me: { deck: ['Y-A2', 'U-A4', 'S-1'] }, rival: { stack: ['X-R6'] } }, 'rival');
    reveal(s); reveal(s);
    return look(s).mine.stack.map((c) => c.p);
  };
  assert.deepEqual(run('urbanist'), [3, 3]);
  assert.deepEqual(run(NO_RULES), [2, 3]);
});

test('a flipped trainer is face up again in the next round and cannot be flipped while defending', () => {
  const s = arrange(toMatch(duel('uplifter')), { me: { deck: ['X-5', 'S-1'] }, rival: { stack: ['X-R6'], deck: ['X-5'] } }, 'rival');
  reveal(s);
  act(s, 'me', { t: 'flip' });
  assert.equal(view(s, 'me').players[0].trainer.used, true);
  assert.equal(look(s).holding, false, '1 + 3 does not reach 8');
  reveal(s);
  assert.equal(s.round, 2);
  assert.equal(view(s, 'me').players[0].trainer.used, false);
  toMatch(s);
  arrange(s, { me: { deck: ['X-4', 'S-1', 'S-1'] }, rival: { stack: ['X-3'], deck: ['X-R6', 'X-5'] } }, 'rival');
  reveal(s);
  assert.equal(look(s).holding, true);
  assert.equal(look(s).m.canFlip, false);
  assert.throws(() => act(s, 'me', { t: 'flip' }));
  reveal(s, 'rival');
  assert.equal(look(s).m.canFlip, false, 'no card in this attack yet');
  reveal(s);
  act(s, 'me', { t: 'flip' });
  assert.equal(view(s, 'me').players[0].trainer.used, true);
});

for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
  test(`${n} player tournament with trainers reaches a winner`, () => {
    const stats = { flips: 0 };
    for (let seed = 1; seed <= 8; seed++) {
      const s = autoplay(n, { trainers: true, ...(seed % 2 ? {} : { basic: 'Y', sets: ['M', 'C', 'H', 'P', 'V'], robotLevel: 4 }) }, seed, stats);
      assert.equal(s.phase, 'over');
      assert.ok(s.winner != null);
    }
    assert.ok(stats.flips > 0, 'trainers were flipped');
  });
}

test('cards are conserved across tournaments with trainers, and every trainer gets played', () => {
  const kept = new Set();
  for (const n of [1, 2, 3, 4, 6, 8]) for (let seed = 1; seed <= 4; seed++) {
    const s = autoplay(n, { trainers: true }, seed * 11);
    s.players.forEach((p) => p.trainer && kept.add(p.trainer.id));
    const seen = new Set();
    const add = (u) => { assert.ok(!seen.has(u), 'card ' + u + ' in two places'); seen.add(u); };
    s.players.forEach((p) => p.deck.forEach(add));
    Object.values(s.piles).forEach((p) => [...p.draw, ...p.discard].forEach(add));
    assert.ok(seen.size <= Object.keys(s.inst).length);
  }
  assert.equal(kept.size, 16);
});

test('every trainer has a name, a face and rules text that follows its definition', async () => {
  const { trainerName, trainerArt, trainerText } = await import('../public/theme.js');
  assert.equal(TRAINERS.length, 16);
  assert.equal(new Set(TRAINERS.map((t) => trainerName(t.id))).size, 16);
  for (const t of TRAINERS) {
    assert.notEqual(trainerName(t.id), t.id);
    assert.ok(trainerArt(t.id).species !== 'blob');
    const text = trainerText(t);
    assert.equal(text.always.length, t.rules.length);
    assert.equal(text.flip != null, t.flip != null);
    assert.ok(text.always.length || text.flip, 'text for ' + t.id);
    for (const line of [...text.always, text.flip ?? '']) assert.ok(!/undefined|NaN/.test(line), line);
  }
});

test('base sets keep printed power caps and every set feeds itself without leaning on another set', () => {
  const cap = { A: 3, B: 5, C: 10 };
  for (const set of SIX_SETS.base) {
    const cards = Object.values(DEFS).filter((d) => d.set === set);
    assert.ok(cards.every((d) => d.pow <= cap[d.lvl]), `${set} power caps`);
    assert.ok(cards.every((d) => !d.fx?.set || d.fx.set === set), `${set} only names its own set`);
    assert.ok(cards.filter((d) => d.fx?.set === set).length >= 2, `${set} has cards that feed each other`);
    assert.ok(cards.filter((d) => !d.fx).length >= 3, `${set} keeps one plain rare per level`);
  }
});

test('Shell Knight is stronger while holding the pennant with more Sandcastle Keep cards in the chairs', () => {
  const holdingPower = (bench) => {
    const s = toMatch(duel('earlybird'));
    arrange(s, { me: { stack: ['K-B3'], bench }, rival: { stack: ['S-1'] } }, 'me');
    const m = s.matches[0], si = m.sides.findIndex((x) => s.players[x.pi].id === 'me');
    return cardPower(s, m, si, m.sides[si].stack.at(-1));
  };
  assert.equal(holdingPower([]), 3);
  assert.equal(holdingPower(['K-A3', 'K-A3']), 5);
  assert.equal(holdingPower(['K-A3', 'Y-A2']), 4);
});

test('Brass Submarine pays for its power by moving the top two tote cards to your cooler', () => {
  const s = toMatch(duel('earlybird'));
  arrange(s, { me: { deck: ['W-C2', 'S-1', 'S-1', 'S-1'] }, rival: { stack: ['V-C2'] } }, 'rival');
  reveal(s);
  const { mine } = look(s);
  assert.deepEqual(ids(mine.exhaust), ['S-1', 'S-1']);
  assert.equal(s.matches[0].sides.find((x) => s.players[x.pi].id === 'me').deck.length, 1);
});

test('result is null until the tournament ends, then places every seat', () => {
  assert.equal(result(createGame({ players: [{ id: 'p0', name: 'P0' }, { id: 'p1', name: 'P1' }], seed: 3 })), null);
  for (const n of [1, 2, 3, 4, 5]) {
    const s = autoplay(n, {}, 11 + n), r = result(s);
    assert.equal(r.kind, 'versus');
    assert.equal(r.mode, 'cup');
    assert.deepEqual(r.sides.map((x) => x.players[0]), s.players.map((p) => p.id));
    assert.equal(r.sides.filter((x) => x.place === 1).length, 1);
    assert.equal(r.sides[s.winner].place, 1);
    const humans = r.sides.filter((x) => x.players[0] !== 'robot').map((x) => x.place).sort();
    if (s.mode === 'tournament') assert.deepEqual(humans, humans.map((_, i) => i + 1));
    if (n % 2) assert.equal(r.sides.at(-1).players[0], 'robot');
  }
});

test('the room reports a result only once its game is over', () => {
  const room = createRoom('ABCD', 'Ana', 'a');
  join(room, 'Bo', 'b');
  assert.equal(roomResult(room), null);
  roomAct(room, 'a', { type: 'start' });
  assert.equal(roomResult(room), null);
  room.game.phase = 'over'; room.game.winner = 1;
  assert.deepEqual(roomResult(room).sides.map((x) => x.place), [2, 1]);
});

test('the reported mode names the variation so the hub can keep a board for each', () => {
  const play = (opts) => result(autoplay(2, opts, 4)).mode;
  assert.equal(play({}), 'cup');
  assert.equal(play({ basic: 'Y', sets: SIX_SETS.base.slice(0, 5) }), 'base');
  assert.equal(play({ sets: ['U', 'B', 'C', 'M', 'K'] }), 'base');
  assert.equal(play({ trainers: true }), 'trainers');
  assert.equal(play({ trainers: true, basic: 'Y', sets: SIX_SETS.base.slice(0, 5) }), 'trainers');
});
