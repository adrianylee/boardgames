import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, join, act, addBot, configure, view, waitingOn, robotDue, robotTick, COLORS } from '../src/room.js';
import { view as gameView, DEFS } from '../src/engine.js';
import { seatRoom, autoStart } from '../../shared/party/server.js';

const ticket = (o, c, b) => ({ m: 'm1', g: 'challengers', c: 'ABCD', r: [{ p: 'h', n: 'Host', c }], b, o, a: true });
const seat = (o, c = {}, b = 0) => seatRoom(ticket(o, c, b), { createRoom, join, addBot, configure });
const started = (o, c, b) => { const record = { state: seat(o, c, b), party: { auto: true } }; autoStart(record, ['h'], act); return record.state; };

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
  assert.equal(room.phase, 'game', 'no setup page: the tournament started');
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
