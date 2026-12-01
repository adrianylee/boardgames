import test from 'node:test';
import assert from 'node:assert/strict';
import { openRoom, post, Seat } from './harness.js';
import { choose } from './bot.js';
import { result } from '../src/room.js';
import { peek } from '../../shared/party/server.js';

async function table(n) {
  const room = await openRoom();
  const seats = [await Seat.create(room, 'Ana')];
  for (const name of ['Ben', 'Cai', 'Dee'].slice(0, n - 1)) seats.push(await Seat.join(room, 'BARS', name));
  return { room, seats };
}
const current = (seats) => seats.find((s) => s.S.game.current === s.S.you);
const secretsOf = (room) => [...room.s.players.map((p) => p.id), ...Object.keys(room.record.sessions)];

// Drives one game to the end through the room's socket handler. Every frame is checked for leaks.
async function playOut(room, seats, { blindRate = 0.15, seed = 7 } = {}) {
  let r = seed;
  const rng = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
  const blind = new Map();
  let checked = 0, moves = 0;
  while (room.s.phase === 'play') {
    assert.ok(++moves < 3000, 'the game ends');
    const seat = current(seats), before = room.s.seq;
    const action = choose(seat.S, rng, blindRate);
    assert.ok(action, 'the current seat has a legal move');
    await seat.move(action);
    assert.equal(room.s.seq, before + 1, `move accepted: ${JSON.stringify(action)} ${seat.errors.at(-1)}`);
    const last = room.s.last;
    if (last.type === 'reserve' && last.cardId === undefined) {
      const owner = room.s.game.players.find((p) => p.id === last.by);
      blind.set(owner.reserved[last.slot], last.by);
    }
    for (const [cardId, ownerId] of blind) {
      const owner = room.s.game.players.find((p) => p.id === ownerId);
      if (!owner.reserved.includes(cardId)) { blind.delete(cardId); continue; }
      for (const s of seats) {
        if (room.s.players[s.S.you].id === ownerId) { assert.ok(s.raw.at(-1).includes(cardId), 'the owner sees their reserved card'); continue; }
        assert.ok(!s.raw.at(-1).includes(cardId), `a blind reserve (${cardId}) reached another seat`);
        checked++;
      }
    }
  }
  return { moves, checked };
}

test('create, join, and host-only start', async () => {
  const { room, seats: [ana, ben] } = await table(2);
  assert.equal(ana.S.phase, 'lobby');
  assert.deepEqual(ana.S.players.map((p) => p.name), ['Ana', 'Ben']);
  assert.equal(ana.S.host, 0);
  assert.equal(ben.S.you, 1);
  assert.equal((await post(room, '/api/BARS/join', { name: 'ana' })).status, 400, 'duplicate names are refused');
  assert.equal((await post(room, '/api/BARS/join', { name: '' })).status, 400, 'blank names are refused');
  await ben.send({ type: 'start' });
  assert.match(ben.errors.at(-1), /Only the host/);
  assert.equal(room.s.phase, 'lobby');
  await ana.send({ type: 'start' });
  assert.equal(ana.S.phase, 'play');
  assert.equal(ben.S.game.nobles.length, 3, 'two players see three patrons');
  assert.equal(ben.S.game.bank.red, 4, 'two players use four of each spirit');
  assert.equal((await post(room, '/api/BARS/join', { name: 'Late' })).status, 400, 'no joining mid-game');
});

test('a lone host cannot start, and a fifth player cannot sit', async () => {
  const room = await openRoom();
  const ana = await Seat.create(room, 'Ana');
  await ana.send({ type: 'start' });
  assert.match(ana.errors.at(-1), /at least two/);
  for (const n of ['Ben', 'Cai', 'Dee']) await Seat.join(room, 'BARS', n);
  const fifth = await post(room, '/api/BARS/join', { name: 'Eve' });
  assert.equal(fifth.status, 400);
  assert.match(fifth.error, /four players/);
});

test('the host removes a guest in the lobby, and a guest can leave', async () => {
  const { room, seats: [ana, ben, cai] } = await table(3);
  await ben.send({ type: 'kick', seat: 2 });
  assert.match(ben.errors.at(-1), /Only the host/);
  await ana.send({ type: 'kick', seat: 2 });
  assert.deepEqual(ana.S.players.map((p) => p.name), ['Ana', 'Ben']);
  assert.equal(cai.client.closed, 4002, 'the removed guest is disconnected');
  await ben.send({ type: 'leave' });
  assert.deepEqual(ana.S.players.map((p) => p.name), ['Ana']);
  assert.equal(room.s.players.length, 1);
});

test('moves from the wrong seat are rejected', async () => {
  const { room, seats } = await table(3);
  await seats[0].send({ type: 'start' });
  const waiting = seats.find((s) => s.S.game.current !== s.S.you), seq = room.s.seq;
  await waiting.move({ type: 'take', colors: ['black', 'white', 'red'] });
  assert.match(waiting.errors.at(-1), /not your turn/);
  assert.equal(room.s.seq, seq, 'state unchanged');
  const turn = current(seats);
  assert.ok(turn.S.legal.length > 0, 'the current seat gets its legal moves');
  assert.ok(seats.filter((s) => s !== turn).every((s) => s.S.legal.length === 0), 'other seats get none');
  await turn.move({ type: 'take', colors: ['black', 'black', 'red'] });
  assert.match(turn.errors.at(-1), /distinct/);
  await turn.move({ type: 'take', colors: ['black', 'white', 'red'] });
  assert.equal(room.s.seq, seq + 1);
  assert.notEqual(current(seats), turn, 'the turn passes');
});

test('a blind reserve stays hidden from other seats, and ids and tokens never leave the server', async () => {
  const { room, seats } = await table(3);
  await seats[0].send({ type: 'start' });
  const turn = current(seats);
  await turn.move({ type: 'reserve', tier: 3 });
  const owner = room.s.game.players.find((p) => p.id === room.s.last.by), cardId = owner.reserved[0];
  const mine = turn.S.game.players.find((p) => p.seat === turn.S.you);
  assert.deepEqual(mine.reserved, [cardId], 'the owner sees the card id');
  assert.ok(turn.S.game.cards[cardId], 'and its definition');
  for (const s of seats.filter((x) => x !== turn)) {
    const theirs = s.S.game.players.find((p) => p.seat === turn.S.you);
    assert.deepEqual(theirs.reserved, [{ tier: 3 }], 'others see only the tier');
    assert.ok(!s.raw.at(-1).includes(cardId), 'the id is in no field of their frame');
    assert.deepEqual(s.S.last.tier, 3);
  }
  for (const s of seats) for (const secret of secretsOf(room)) for (const m of s.raw) assert.ok(!m.includes(secret), 'no player id or seat token in any frame');
  for (const s of seats) for (const m of s.raw) assert.ok(!m.includes('"decks":{"1":['), 'deck order never leaves the server');
});

test('reconnect resumes the same seat mid-game', async () => {
  const { room, seats: [ana, ben] } = await table(2);
  await ana.send({ type: 'start' });
  await current([ana, ben]).move({ type: 'take', colors: ['black', 'white', 'red'] });
  const bad = await post(room, '/api/BARS/resume', { token: 'nope' });
  assert.equal(bad.status, 403);
  const again = await post(room, '/api/BARS/resume', { token: ben.token });
  assert.equal(again.status, 200);
  assert.equal(again.code, 'BARS');
  const back = await new Seat(room, 'BARS', ben.token, 'Ben').connect();
  assert.equal(ben.client.closed, 4001, 'the old tab is closed');
  assert.equal(back.S.you, 1);
  assert.equal(back.S.phase, 'play');
  assert.equal(back.S.seq, room.s.seq);
  assert.deepEqual(back.S.game.players.map((p) => p.tokens), ana.S.game.players.map((p) => p.tokens), 'the resumed seat sees the same table');
  assert.equal(ana.S.players[1].online, true, 'the returning seat shows online');
});

for (const n of [2, 3, 4]) {
  test(`a ${n}-player game runs to a winner through the room`, async () => {
    const { room, seats } = await table(n);
    await seats[0].send({ type: 'start' });
    const { moves, checked } = await playOut(room, seats, { seed: n * 101 });
    for (const s of seats) {
      const S = s.S;
      assert.equal(S.phase, 'over');
      assert.equal(S.game.phase, 'finished');
      const top = Math.max(...S.game.players.map((p) => p.score));
      assert.ok(top >= 15, 'someone reached 15');
      assert.ok(S.game.result.winners.length >= 1);
      for (const w of S.game.result.winners) assert.equal(S.game.players.find((p) => p.seat === w).score, top, 'winners hold the top score');
      assert.equal(S.game.result.standings.length, n);
      assert.equal(S.legal.length, 0);
    }
    const errors = seats.flatMap((s) => s.errors);
    assert.deepEqual(errors, [], 'no rejected moves');
    assert.ok(moves > 20, `played ${moves} moves`);
    if (n >= 3) assert.ok(checked > 0, 'blind reserves were checked for leaks');
  });
}

test('rematch deals a new game for the same seats, host only', async () => {
  const { room, seats } = await table(3);
  await seats[0].send({ type: 'start' });
  await playOut(room, seats);
  await seats[1].send({ type: 'congrats' });
  assert.ok(seats.every((s) => s.frames.some((m) => m.type === 'congrats')), 'congratulations reach every seat');
  await seats[1].send({ type: 'start' });
  assert.match(seats[1].errors.at(-1), /Only the host/);
  await seats[0].send({ type: 'start' });
  for (const s of seats) {
    assert.equal(s.S.phase, 'play');
    assert.equal(s.S.games, 2);
    assert.deepEqual(s.S.log, []);
    assert.ok(s.S.game.players.every((p) => p.score === 0 && p.purchased.length === 0));
  }
});

test('result places seats by points, then fewer cards, and ties share a place', () => {
  const standings = [
    { id: 'a', points: 16, developments: 12 }, { id: 'b', points: 16, developments: 12 },
    { id: 'c', points: 16, developments: 14 }, { id: 'd', points: 9, developments: 8 },
  ];
  assert.equal(result({ game: { phase: 'turn', result: null } }), null);
  assert.equal(result({ game: null }), null);
  assert.deepEqual(result({ game: { phase: 'finished', result: { standings, winners: ['a', 'b'] } } }), {
    kind: 'versus', mode: null,
    sides: [{ players: ['a'], place: 1 }, { players: ['b'], place: 1 }, { players: ['c'], place: 3 }, { players: ['d'], place: 4 }],
    scores: { a: 16, b: 16, c: 16, d: 9 },
  });
});

test('a party ticket seats the roster, the last arrival starts the game, and the result reaches the platform once', async () => {
  const reports = [];
  const env = { PARTY_SECRET: 'test-key', PLATFORM: { fetch: async (url, init) => { reports.push(peek(JSON.parse(init.body).token)); return new Response('{}'); } } };
  const room = await openRoom(env);
  const r = [{ p: 'u-ana', n: 'Ana' }, { p: 'u-ben', n: 'Ben' }, { p: 'u-cai', n: 'Cai' }];
  const seats = [];
  for (const p of r) {
    const j = await post(room, '/api/PRTY/party', { c: 'PRTY', m: 'match-1', g: 'splendor', a: true, r, you: p.p });
    assert.equal(j.status, 200, j.error);
    seats.push(await new Seat(room, 'PRTY', j.token, p.n).connect());
    assert.equal(room.s.phase, seats.length < r.length ? 'lobby' : 'play', 'the game starts when the whole roster is at the table');
  }
  assert.equal(room.s.host, 'u-ana', 'the party host hosts the table');
  assert.equal((await post(room, '/api/PRTY/join', { name: 'Eve' })).status, 403, 'a lobby table refuses ordinary joins');
  assert.equal((await post(room, '/api/PRTY/party', { c: 'PRTY', m: 'match-2', r, you: 'u-ana' })).status, 409, 'another match cannot take the code');
  assert.equal(result(room.s), null, 'no result mid-game');
  await playOut(room, seats);
  assert.equal(reports.length, 1);
  const res = reports[0].result, standings = room.s.game.result.standings;
  assert.equal(reports[0].match, 'match-1');
  assert.equal(res.kind, 'versus');
  assert.deepEqual(res.sides.flatMap((s) => s.players).sort(), r.map((p) => p.p).sort());
  assert.deepEqual(res.sides.filter((s) => s.place === 1).flatMap((s) => s.players).sort(), [...room.s.game.result.winners].sort(), 'the engine winners take first place');
  assert.deepEqual(res.scores, Object.fromEntries(standings.map((x) => [x.id, x.points])));
  await seats[0].send({ type: 'chat', text: 'gg' });
  assert.equal(reports.length, 1, 'later changes do not report again');
  await seats[0].send({ type: 'start' });
  // Two whole games inside ten seconds is faster than any person plays, so the per-seat spam limit restarts between them.
  room.rate.clear();
  await playOut(room, seats, { seed: 3 });
  assert.deepEqual(reports.map((x) => x.seq), [0, 1], 'pouring another round reports the next game');
});

test('nudge reaches the waited-on seat, chat reaches everyone', async () => {
  const { seats } = await table(2);
  await seats[0].send({ type: 'start' });
  const turn = current(seats), other = seats.find((s) => s !== turn);
  await turn.send({ type: 'nudge' });
  assert.match(turn.errors.at(-1), /your move/);
  await other.send({ type: 'nudge' });
  await other.send({ type: 'nudge' });
  assert.deepEqual(turn.S.nudge, { id: 2, from: other.S.you, to: turn.S.you, count: 2 });
  await other.send({ type: 'chat', text: '  Cheers   all ' });
  for (const s of seats) assert.deepEqual(s.S.chat.at(-1), { id: 1, p: other.S.you, name: other.name, text: 'Cheers all' });
});
