import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../src/net/room.js';
import { ROOM_CODE_RE } from '../src/net/protocol.js';
import { mulberry32 } from '../src/model/rules.js';
import { seatRoster, result, isStranger, tableCode, MODE_SLUGS } from '../src/party.js';

class FakeClock {
  t = 1_000_000; seq = 0; q = new Map();
  now() { return this.t; }
  setTimeout(fn, ms) { const id = ++this.seq; this.q.set(id, { at: this.t + ms, fn }); return id; }
  clearTimeout(id) { this.q.delete(id); }
  next() {
    let best = null;
    for (const [id, x] of this.q) if (!best || x.at < best[1].at || (x.at === best[1].at && id < best[0])) best = [id, x];
    if (!best) return false;
    this.q.delete(best[0]);
    this.t = Math.max(this.t, best[1].at);
    best[1].fn();
    return true;
  }
}

const ROSTER = [{ p: 'host-pid', n: 'Hostess' }, { p: 'guest-pid', n: 'Guest' }];

/** A lobby table: the roster seated before anyone connects, the host sits down and deals; nobody else ever acts. */
function partyTable(mode, seed) {
  const clock = new FakeClock(), sent = [];
  const room = new Room({ code: 'TEST', clock, rng: mulberry32(seed), send: (id, msg) => sent.push(msg) });
  const ids = seatRoster(room, ROSTER);
  const host = room.seats[room.host];
  room.receive('c-host', { type: 'hello', name: 'whoever', resumeToken: host.resumeToken });
  room.receive('c-host', { type: 'setOptions', options: { mode } });
  room.receive('c-host', { type: 'start' });
  const state = () => ({ ...room.toJSON(), ids });
  return { room, clock, ids, state, sent };
}

test('the roster is seated offline, roster[0] hosts, and each seat is reclaimed by its token', () => {
  const { room, ids } = partyTable('deck', 1);
  assert.equal(ids[room.host], 'host-pid');
  assert.equal(room.seats.filter((x) => x.kind === 'human').length, 2);
  assert.equal(room.seats[room.host].name, 'Hostess');
  assert.equal(room.seatOf('c-host'), room.host);
  assert.equal(room.phase, 'playing');
});

test('strangers are refused at a lobby table; a roster seat is not', () => {
  const room = new Room({ code: 'TEST', send: () => {} });
  const ids = seatRoster(room, ROSTER);
  const guest = room.seats[ids.indexOf('guest-pid')];
  assert.equal(isStranger(room, 'x', JSON.stringify({ type: 'hello', name: 'Crasher' })), true);
  assert.equal(isStranger(room, 'x', JSON.stringify({ type: 'hello', name: 'Guest', resumeToken: guest.resumeToken })), false);
  assert.throws(() => seatRoster(new Room({ send: () => {} }), Array.from({ length: 5 }, (_, i) => ({ p: `p${i}`, n: `P${i}` }))));
});

test('every hub match maps to a valid, stable Last Call code', async () => {
  const a = await tableCode('match-1', 0);
  assert.match(a, ROOM_CODE_RE);
  assert.equal(await tableCode('match-1', 0), a);
  assert.notEqual(await tableCode('match-1', 1), a);
});

for (const mode of ['deck', 'dice', 'auction']) {
  test(`${mode}: no result until the game ends, then one versus result over the roster and bots`, () => {
    const { room, clock, ids, state } = partyTable(mode, 7);
    assert.equal(result(state()), null, 'nothing right after the start');
    for (let i = 0; i < 12; i++) clock.next();
    assert.equal(room.phase, 'playing');
    assert.equal(result(state()), null, 'nothing mid-game');
    for (let i = 0; i < 400_000 && room.phase === 'playing'; i++) if (!clock.next()) break;
    assert.equal(room.phase, 'finished');

    const r = result(state());
    assert.equal(r.kind, 'versus');
    assert.equal(r.mode, MODE_SLUGS[mode]);
    const players = r.sides.flatMap((s) => s.players);
    assert.deepEqual(players.filter((p) => !p.startsWith('bot:')).sort(), ['guest-pid', 'host-pid']);
    assert.equal(players.length, room.result.seats.filter((x) => x.kind !== 'empty').length, 'one side per seat in the game');
    const placeOf = (s) => r.sides.find((x) => x.players[0] === (ids[s] ?? `bot:${s}`)).place;
    if (mode === 'auction') {
      room.result.seats.forEach((x, s) => { if (x.kind !== 'empty') assert.equal(placeOf(s), x.castOut ? players.length : x.place); });
    } else {
      assert.deepEqual(r.sides.filter((s) => s.place === 1).length, 1);
      assert.equal(placeOf(room.result.winner), 1);
    }

    room.receive('c-host', { type: 'start' });
    assert.equal(result(state()), null, 'a rematch clears it');
  });
}

test('lobby bots from the hub ticket take seats after the roster', () => {
  const room = new Room({ code: 'BOTS', clock: new FakeClock(), rng: mulberry32(3), send: () => {} });
  seatRoster(room, [{ p: 'host-pid', n: 'Host' }]);
  for (let i = 0; i < 2; i++) room.addBot();
  assert.deepEqual(room.seats.map((s) => s.kind).filter((k) => k !== 'empty'), ['human', 'bot', 'bot']);
});
