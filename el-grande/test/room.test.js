import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, joinRoom, partyRoom, handle, frame, botToMove, botMove, act } from '../src/room.js';
import { createGame, legalCommands, awaitingPlayers } from '../src/engine.js';
import { bid, force, skipTurn } from './helpers.js';

const seeded = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

function table(humans, seats, settings = {}) {
  const { room } = createRoom('ABCD', 'Host');
  handle(room, 'p1', { type: 'settings', seats, ...settings });
  for (let i = 1; i < humans; i++) joinRoom(room, `Guest${i}`);
  handle(room, 'p1', { type: 'fill-bots' });
  return room;
}

function assertPrivate(room, viewer) {
  const f = frame(room, viewer, new Set(['p1']));
  const raw = JSON.stringify(f);
  assert.ok(!raw.includes('"decks"'), 'deck order never leaves the server');
  if (!f.view) return;
  assert.deepEqual(Object.keys(f.view.castillo), [viewer], 'only your own Castillo count is sent');
  for (const p of f.view.players) {
    if (p.id === viewer) continue;
    assert.equal(p.powers, undefined, "another seat's Power hand stays hidden");
    assert.equal(p.discardedPowers, undefined);
  }
  if (f.view.pending?.choices) assert.ok(Object.keys(f.view.pending.choices).every((id) => id === viewer), 'secret discs stay hidden until revealed');
  for (const e of f.events) {
    assert.equal(e.secret, undefined, 'redaction markers are stripped');
    if (e.kind === 'recover-power' && e.player !== viewer) assert.equal(e.command, undefined, 'a recovered Power value is private');
  }
}

test('lobby: names, seats, host-only settings and start', () => {
  const { room } = createRoom('ABCD', '  Ana  ');
  assert.equal(room.seats[0].name, 'Ana');
  assert.throws(() => joinRoom(room, 'ana'), /already has that name/);
  assert.throws(() => joinRoom(room, ''), /1 to 20/);
  const ben = joinRoom(room, 'Ben');
  assert.throws(() => handle(room, ben, { type: 'settings', seats: 3 }), /Only the host/);
  assert.throws(() => handle(room, 'p1', { type: 'settings', seats: 6 }), /3 to 5/);
  handle(room, 'p1', { type: 'settings', seats: 3, mergeStacks: true, shortGame: true });
  assert.deepEqual(room.settings, { seats: 3, shortGame: true, mergeStacks: true });
  assert.throws(() => handle(room, 'p1', { type: 'start' }), /Fill all 3 seats/);
  handle(room, 'p1', { type: 'add-bot' });
  assert.throws(() => joinRoom(room, 'Cai'), /full/);
  assert.throws(() => handle(room, ben, { type: 'start' }), /Only the host/);
  handle(room, 'p1', { type: 'settings', seats: 3 });
  handle(room, 'p1', { type: 'start' }, { random: seeded(3) });
  assert.equal(room.phase, 'play');
  assert.deepEqual(room.game.roundSchedule, [2, 3, 5, 6, 8, 9], 'the short game setting reaches the engine');
  assert.equal(room.game.decks.length, 4, 'three players with merged stacks play from four stacks');
  assert.throws(() => joinRoom(room, 'Late'), /already started/);
  assert.throws(() => handle(room, 'p1', { type: 'settings', seats: 4 }), /Not while/);
});

test('host removes seats, guests leave, removed seats are reported', () => {
  const { room } = createRoom('ABCD', 'Ana');
  const ben = joinRoom(room, 'Ben');
  handle(room, 'p1', { type: 'add-bot' });
  assert.deepEqual(handle(room, 'p1', { type: 'remove', seat: 'p3' }), { removed: ['p3'] });
  assert.deepEqual(handle(room, ben, { type: 'leave' }), { removed: [ben] });
  assert.throws(() => handle(room, 'p1', { type: 'leave' }), /host stays/);
  assert.equal(joinRoom(room, 'Cai'), 'p2', 'a freed seat id is reused');
});

test('an offline player can be covered by a bot and takes the seat back', () => {
  const room = table(2, 3);
  handle(room, 'p1', { type: 'start' }, { random: seeded(5) });
  assert.throws(() => handle(room, 'p1', { type: 'cover', seat: 'p2', on: true }, { online: new Set(['p1', 'p2']) }), /is here/);
  handle(room, 'p1', { type: 'cover', seat: 'p2', on: true }, { online: new Set(['p1']) });
  assert.equal(room.seats[1].away, true);
  const who = awaitingPlayers(room.game)[0];
  assert.equal(botToMove(room) === who, who !== 'p1', 'the covered seat and the bot seat move by themselves');
});

for (const seats of [3, 4, 5]) {
  test(`${seats} seats: a bot-played game ends with a chronicle and nothing private leaks`, () => {
    const room = table(1, seats);
    handle(room, 'p1', { type: 'start' }, { random: seeded(seats * 11) });
    room.seats[0].away = true;
    const kinds = new Set();
    let steps = 0;
    while (room.phase === 'play') {
      assert.ok(botMove(room, seeded(steps + seats)), 'some seat always moves');
      for (const s of room.seats) assertPrivate(room, s.id);
      assert.ok(++steps < 3000, 'the game finishes');
    }
    for (const e of room.events) { kinds.add(e.t); assert.ok(e.text && e.seq, 'every event has chronicle text'); }
    assert.equal(room.phase, 'over');
    assert.ok(kinds.has('end') && kinds.has('score'), 'the end and scorings are announced');
    const f = frame(room, 'p2');
    assert.equal(f.view.phase, 'finished');
    assert.deepEqual(f.legal, []);
    handle(room, 'p1', { type: 'start' }, { random: seeded(1) });
    assert.equal(room.games, 2, 'rematch starts a second game');
  });
}

test('events describe every phase with structured fields', () => {
  const room = table(3, 3);
  handle(room, 'p1', { type: 'start' }, { random: seeded(9) });
  const seen = new Set();
  let guard = 0;
  while (room.phase === 'play' && guard++ < 4000) {
    const id = awaitingPlayers(room.game)[0];
    const options = legalCommands(room.game, id);
    const pick = options.find((c) => c.type === 'special' && !c.skip) ?? options.find((c) => c.type === 'place' && c.placements.some((m) => m.to === 'castillo')) ?? options[options.length - 1];
    act(room, id, pick);
    for (const e of room.events) seen.add(e.t);
  }
  for (const t of ['start', 'round', 'bid', 'order', 'turn', 'recruit', 'choose', 'place', 'special', 'score', 'general', 'disc', 'reveal', 'end']) assert.ok(seen.has(t), `event ${t} was produced`);
});

test('general scoring is announced when a secret-disc action ends round 3', () => {
  const room = table(3, 3);
  handle(room, 'p1', { type: 'start' }, { random: seeded(4) });
  let g = createGame(['p1', 'p2', 'p3'], { seed: 3 });
  g.round = 3; g.roundIndex = 2;
  force(g, 'secret-scoring');
  room.game = bid(g);
  for (let i = 0; i < 2; i++) room.game = skipTurn(room.game, room.game.openCards.find((c) => c.id !== 'secret-scoring').id);
  const last = room.game.turn.player;
  act(room, last, { type: 'recruit', count: 0 });
  act(room, last, { type: 'choose-action', cardId: 'secret-scoring', order: 'place-first' });
  act(room, last, { type: 'place', placements: [] });
  act(room, last, { type: 'special' });
  for (const id of ['p1', 'p2', 'p3']) act(room, id, { type: 'secret', region: 'galicia' });
  assert.equal(room.game.pending.kind, 'general');
  const tail = room.events.slice(-4).map((e) => e.t);
  assert.ok(tail.includes('reveal'), 'the secret-scoring discs are revealed');
  assert.ok(tail.includes('general'), 'the general scoring is announced');
});

test('frames carry seat colours, host and only the viewer\'s legal commands', () => {
  const room = table(2, 3);
  handle(room, 'p1', { type: 'start' }, { random: seeded(2) });
  const now = awaitingPlayers(room.game)[0];
  for (const s of room.seats) {
    const f = frame(room, s.id, new Set(['p1', 'p2']));
    assert.equal(f.room.you, s.id);
    assert.equal(f.room.host, 'p1');
    assert.equal(f.room.seats.length, 3);
    assert.ok(f.room.seats.every((x) => /^#/.test(x.color)));
    assert.equal(f.legal.length > 0, s.id === now);
  }
});

test('a lobby party sits down with its own ids, its host at the head and a table sized to fit', () => {
  const room = partyRoom('WXYZ', [{ p: 'u-host', n: 'Ana' }, { p: 'u-ben', n: 'Ben' }]);
  assert.deepEqual(room.seats.map((s) => [s.id, s.name]), [['u-host', 'Ana'], ['u-ben', 'Ben']]);
  assert.equal(room.host, 'u-host');
  assert.equal(room.settings.seats, 3);
  assert.throws(() => handle(room, 'u-host', { type: 'start' }), /Fill all 3 seats/);
  handle(room, 'u-host', { type: 'fill-bots' });
  handle(room, 'u-host', { type: 'start' }, { random: seeded(4) });
  assert.equal(room.phase, 'play');
  assert.deepEqual(room.game.players.map((p) => p.id).slice(0, 2), ['u-host', 'u-ben']);
  assert.equal(partyRoom('WXYZ', Array.from({ length: 4 }, (_, i) => ({ p: 'u' + i, n: 'P' + i }))).settings.seats, 4);
  assert.throws(() => partyRoom('WXYZ', Array.from({ length: 6 }, (_, i) => ({ p: 'u' + i, n: 'P' + i }))), /3 to 5/);
});
