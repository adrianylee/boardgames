import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, act, view, waitingOn, DEFS, SIX_SETS, result } from '../src/engine.js';
import { createRoom, join, act as roomAct, result as roomResult } from '../src/room.js';

// Plays a whole tournament with simple, legal choices for every seat.
function autoplay(n, opts = {}, seed = 1) {
  const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
  const s = createGame({ players, opts, seed });
  for (let step = 0; step < 20000 && s.phase !== 'over'; step++) {
    const ids = waitingOn(s);
    assert.ok(ids.length, `stuck in ${s.phase} round ${s.round}`);
    const id = ids[step % ids.length], v = view(s, id), me = v.me;
    if (s.phase === 'deck' || s.phase === 'finalprep') {
      const d = v.dp;
      if (d.prompt) {
        const p = d.prompt;
        const ans = p.k === 'extraFrom' ? p.from[0].u : p.k === 'mustRemove' ? v.deck.find((c) => DEFS[c.id].pow >= p.min).u : null;
        act(s, id, { t: 'answer', v: ans });
      } else if (d.stage === 'option') act(s, id, { t: 'option', i: step % v.plan[s.round - 1].length });
      else if (d.stage === 'pick') {
        const need = Math.min(v.plan[s.round - 1][d.opt].n, d.drawn.length);
        if (d.picked.length < need) act(s, id, { t: 'pick', u: d.drawn.find((c) => !d.picked.includes(c.u)).u });
        else act(s, id, { t: 'confirm' });
      } else if (d.stage === 'remove') act(s, id, { t: 'remove', us: [] });
      continue;
    }
    const m = v.matches.find((x) => !x.over && x.sides.some((y) => y.pi === me));
    const si = m.sides.findIndex((y) => y.pi === me);
    if (m.prompt && m.prompt.side === si) {
      const p = m.prompt;
      let ans;
      if (p.k === 'topOrBottom') ans = 'top';
      else if (p.k === 'pickCards') ans = p.legal.slice(0, Math.max(p.min, 0));
      else if (p.k === 'pickSeat') ans = 0;
      else if (p.k === 'split2') ans = p.us[0].u;
      else if (p.k === 'split3') ans = p.us.length > 1 ? { top: p.us[0].u, bottom: p.us[1].u } : {};
      else if (p.k === 'order') ans = p.us.map((c) => c.u);
      act(s, id, { t: 'answer', v: ans });
    } else act(s, id, { t: 'reveal' });
  }
  return s;
}

test('every card set has the printed card count', () => {
  const count = (set) => Object.values(DEFS).filter((d) => d.set === set).reduce((t, d) => t + d.copies, 0);
  for (const k of [...SIX_SETS.beach, ...SIX_SETS.base]) assert.equal(count(k), 40, k);
  assert.equal(count('R'), 20); assert.equal(count('Y'), 20);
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

test('result is null until the tournament ends, then places every seat', () => {
  assert.equal(result(createGame({ players: [{ id: 'p0', name: 'P0' }, { id: 'p1', name: 'P1' }], seed: 3 })), null);
  for (const n of [1, 2, 3, 4, 5]) {
    const s = autoplay(n, {}, 11 + n), r = result(s);
    assert.equal(r.kind, 'versus');
    assert.equal(r.mode, null);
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
