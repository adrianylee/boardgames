import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, join, act, addBot, configure, view, waitingOn, robotDue, robotTick, result, COLORS, MAX_PLAYERS } from '../src/room.js';
import { view as gameView, DEFS } from '../src/engine.js';
import { seatRoom, seatLate, autoStart, trackResult } from '../../shared/party/server.js';

const ticket = (o, c, b) => ({ m: 'm1', g: 'challengers', c: 'ABCD', r: [{ p: 'h', n: 'Host', c }], b, o, a: false });
const seat = (o, c = {}, b = 0) => seatRoom(ticket(o, c, b), { createRoom, join, addBot, configure });
const started = (o, c, b) => { const s = seat(o, c, b); act(s, 'h', { type: 'start' }); return s; };

// The one human answers every deck-phase and match prompt with simple legal choices; the table plays the bots.
function playOut(room) {
  const g = room.game, id = 'h', acted = new Set();
  for (let step = 0; step < 20000 && g.phase !== 'over'; step++) {
    if (robotDue(room)) {
      for (const m of g.matches) if (!m.over && m.attacker != null) acted.add(g.players[m.sides[m.prompt ? m.prompt.side : m.attacker].pi].id);
      robotTick(room); continue;
    }
    const humanDue = waitingOn(room).includes(id);
    assert.ok(humanDue, `stuck in ${g.phase} round ${g.round}`);
    const v = gameView(g, id), me = v.me;
    if (g.phase === 'deck' || g.phase === 'finalprep') {
      const d = v.dp;
      if (d.prompt) {
        const p = d.prompt;
        act(room, id, { t: 'answer', v: p.k === 'extraFrom' ? p.from[0].u : p.k === 'mustRemove' ? v.deck.find((c) => DEFS[c.id].pow >= p.min).u : null });
      } else if (d.stage === 'trainer') act(room, id, { t: 'trainer', id: v.offer[0] });
      else if (d.stage === 'option') act(room, id, { t: 'option', i: 0 });
      else if (d.stage === 'pick') {
        const need = Math.min(v.plan[g.round - 1][d.opt].n, d.drawn.length);
        if (d.picked.length < need) act(room, id, { t: 'pick', u: d.drawn.find((c) => !d.picked.includes(c.u)).u });
        else act(room, id, { t: 'confirm' });
      } else if (d.stage === 'remove') act(room, id, { t: 'remove', us: [] });
      continue;
    }
    const m = v.matches.find((x) => !x.over && x.sides.some((y) => y.pi === me)), si = m.sides.findIndex((y) => y.pi === me);
    if (m.prompt && m.prompt.side === si) {
      const p = m.prompt;
      const ans = p.k === 'topOrBottom' ? 'top' : p.k === 'pickCards' ? p.legal.slice(0, Math.max(p.min, 0)) : p.k === 'pickSeat' ? 0 : p.k === 'split2' ? p.us[0].u
        : p.k === 'split3' ? (p.us.length > 1 ? { top: p.us[0].u, bottom: p.us[1].u } : {}) : p.us.map((c) => c.u);
      act(room, id, { t: 'answer', v: ans });
    } else act(room, id, { t: 'reveal' });
  }
  return acted;
}

test('lobby bots become real seats that play their matches to the end of the tournament', () => {
  const room = started({ base: false, robotLevel: 3 }, {}, 2);
  assert.equal(room.phase, 'game', "the host's own Start began the tournament");
  const g = room.game;
  assert.deepEqual(g.players.map((p) => p.id.startsWith('bot-') ? 'bot' : p.id), ['h', 'bot', 'bot', 'robot'], '1 person + 2 bots; Robo-Crab only fills the odd seat');
  assert.equal(g.players.filter((p) => p.bot).length, 2);
  assert.ok(g.players.every((p) => p.deck.length > 0), 'every seat has a deck');
  assert.equal(g.mode, 'tournament');
  const acted = playOut(room);
  assert.equal(g.phase, 'over');
  for (const p of g.players.filter((x) => x.bot)) assert.ok(acted.has(p.id), `${p.name} took its turns`);
});

test('with an even table no filler seat is added, and a lone bot makes a duel', () => {
  const g = started({}, {}, 1).game;
  assert.equal(g.players.length, 2);
  assert.equal(g.mode, 'duel');
  assert.equal(g.players[1].bot, true);
});

test('the hub options and colour reach the game', () => {
  const sets = { setU: false, setB: false, setC: false, setM: false, setT: false, setF: true, setK: true, setV: true, setP: true, setH: true };
  const room = started({ base: true, basic: 'Y', robotLevel: 4, trainers: true, ...sets }, { color: COLORS[5] }, 1);
  assert.deepEqual(room.opts, { basic: 'Y', sets: ['F', 'K', 'V', 'P', 'H'], robotLevel: 4, base: true, trainers: true });
  assert.deepEqual(room.game.opts, { basic: 'Y', sets: ['F', 'K', 'V', 'P', 'H'], robotLevel: 4, trainers: true });
  assert.equal(room.players[0].color, COLORS[5]);
  assert.notEqual(room.players[1].color, COLORS[5], 'the bot takes a colour nobody chose');
  const d = seat({});
  assert.deepEqual(d.opts, { basic: 'R', sets: ['U', 'B', 'C', 'M', 'T'], robotLevel: 1, base: false, trainers: false });
});

test('with Trainers on, the person drafts a trainer while bots and the filler robot play on without one', () => {
  const room = started({ trainers: true }, {}, 2), g = room.game;
  assert.equal(g.players[0].offer.length, 3);
  assert.ok(g.players.slice(1).every((p) => !p.offer), 'bots and Robo-Crab are dealt no trainers');
  playOut(room);
  assert.equal(g.phase, 'over');
  assert.ok(g.players[0].trainer, 'the person kept a trainer');
});

const person = (i) => ({ p: i ? `u${i}` : 'h', n: `Player ${i + 1}`, c: {} });
const full = (r, you, o = {}, b = 0) => ({ m: 'm1', g: 'challengers', c: 'ABCD', r, b, o, a: false, you });
const table = (r, o, b) => ({ state: seatRoom(full(r, 'h', o, b), { createRoom, join, addBot, configure }), party: { m: 'm1', g: 'challengers', auto: false, seq: 0, outbox: [] } });

test('the table opens on its setup screen with the hub bots seated, and nothing starts until the host does', () => {
  const record = table([person(0)], { base: true, trainers: true }, 2);
  autoStart(record, ['h'], act);
  const s = record.state;
  assert.equal(s.phase, 'lobby');
  assert.equal(s.game, null);
  assert.deepEqual(s.players.map((p) => !!p.bot), [false, true, true]);
  assert.equal(view(s, 'h').players.filter((p) => p.bot).length, 2, 'every seat, bots included, is on the setup screen');
  assert.equal(robotDue(s), false, 'bots wait for the host');
  assert.deepEqual([s.opts.base, s.opts.trainers], [true, true], 'a player who is not the host sees the same settings');
  assert.deepEqual(view(s, 'h').opts, view(s, s.players[1].id).opts);
});

test('a latecomer takes a seat beside the bots, and the whole table plays after the host starts', () => {
  const r = [person(0)];
  const record = table(r, {}, 1);
  trackResult(record, result, { join });
  r.push(person(1));
  assert.equal(seatLate(record, full(r, 'u1'), { join }), null);
  assert.deepEqual(record.state.players.map((p) => p.id === 'h' || p.id === 'u1' ? p.id : 'bot'), ['h', 'bot', 'u1']);
  assert.throws(() => act(record.state, 'u1', { type: 'opts', opts: { base: true } }), /host/, 'only the host changes settings');
  act(record.state, 'h', { type: 'start' });
  const g = record.state.game;
  assert.equal(g.players.filter((p) => p.bot).length, 1);
  assert.deepEqual(g.players.map((p) => p.id.startsWith('bot-') ? 'bot' : p.id), ['h', 'bot', 'u1', 'robot'], 'the bot and the latecomer both hold real seats');
});

test('a full table refuses, and the table reports open, full and begun once each', () => {
  const r = [person(0)];
  const record = table(r, {}, 0);
  trackResult(record, result, { join });
  for (let i = 1; i < MAX_PLAYERS; i++) { r.push(person(i)); assert.equal(seatLate(record, full(r, `u${i}`), { join }), null); }
  trackResult(record, result, { join });
  r.push(person(MAX_PLAYERS));
  assert.match(seatLate(record, full(r, `u${MAX_PLAYERS}`), { join }), /full/);
  act(record.state, 'h', { type: 'start' });
  assert.match(seatLate(record, full(r, `u${MAX_PLAYERS}`), { join }), /already started/);
  trackResult(record, result, { join });
  trackResult(record, result, { join });
  assert.deepEqual(record.party.outbox.map((x) => x.table), ['open', 'full', 'begun']);
});
