import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../src/net/room.js';
import { mulberry32 } from '../src/model/rules.js';
import { seatRoster, seatLateTicket, track, configure, autoStart } from '../src/party.js';

const IDLE = { now: () => 1_000_000, setTimeout: () => 0, clearTimeout: () => {} };
const ROSTER = [{ p: 'h', n: 'Hostess' }, { p: 'g', n: 'Guest' }];
const DEFAULTS = { mode: 'deck', variant_deck: 'basic', variant_dice: 'basic', players: 4, turnSeconds: 30 };

/** What TableRoom.seatParty does: roster, lobby bots, then the hub's settings. */
function seat(o, bots = 0, auto = true) {
  const room = new Room({ code: 'TEST', rng: mulberry32(3), send: () => {}, clock: IDLE });
  const party = { m: 'm1', g: 'last-call', auto: auto, seq: 0, reported: false, outbox: [], ids: seatRoster(room, ROSTER) };
  for (let i = 0; i < bots; i++) room.addBot();
  configure(room, { ...DEFAULTS, ...o });
  return { room, party };
}
const connect = (room, who) => room.receive(`c-${who}`, { type: 'hello', name: 'x', resumeToken: room.seats.find((x) => x.name === who).resumeToken });

test('the hub settings and lobby bots reach the table, which deals once everyone is in', () => {
  const { room, party } = seat({ mode: 'dice', variant_dice: 'traditional', players: 3, turnSeconds: 60 }, 1);
  assert.deepEqual([room.options.mode, room.options.variant, room.options.players, room.options.turnSeconds], ['dice', 'traditional', 3, 60]);
  connect(room, 'Hostess');
  assert.equal(autoStart(room, party), false, 'waits for the guest');
  assert.equal(room.phase, 'lobby');
  connect(room, 'Guest');
  assert.equal(autoStart(room, party), true);
  assert.equal(room.phase, 'playing', 'no second setup page: the game dealt');
  assert.equal(room.seats.filter((x) => x.kind === 'bot').length, 1, 'the lobby bot plays; the table of 3 needs no filler');
  assert.equal(room.options.variant, 'traditional');
});

test('Devil rules, and a table size that fills the empty chairs with bots', () => {
  const { room, party } = seat({ variant_deck: 'devil', turnSeconds: 15 });
  assert.deepEqual([room.options.mode, room.options.variant, room.options.turnSeconds], ['deck', 'devil', 15]);
  connect(room, 'Hostess'); connect(room, 'Guest');
  autoStart(room, party);
  assert.equal(room.phase, 'playing');
  assert.equal(room.seats.filter((x) => x.kind === 'bot').length, 2, 'table of 4 with 2 people');
});

test('the Gilded Bid needs three and takes the smallest table that fits', () => {
  const { room } = seat({ mode: 'auction', players: 2 });
  assert.equal(room.options.mode, 'auction');
  assert.equal(room.options.variant, 'classic');
  assert.equal(room.options.players, 3);
});

const ticket = (you) => ({ m: 'm1', you, r: [{ p: 'h', n: 'Hostess' }, { p: 'g', n: 'Guest' }, { p: you, n: 'Late ' + you }] });
const reports = (party) => party.outbox.filter((x) => x.table);

test('a latecomer takes an empty seat while the table is in setup; the table does not deal for them', () => {
  const { room, party } = seat({}, 0, false);
  assert.equal(seatLateTicket(room, party, ticket('late')), null);
  assert.equal(party.ids.includes('late'), true);
  assert.equal(room.seats[party.ids.indexOf('late')].kind, 'human');
  connect(room, 'Hostess'); connect(room, 'Guest');
  assert.equal(autoStart(room, party), false, 'a setup table waits for its own Start');
  assert.equal(room.phase, 'lobby');
  track(party, room.toJSON());
  assert.equal(reports(party).at(-1).table, 'open');
});

test('lobby bots keep their seats when a latecomer arrives', () => {
  const { room, party } = seat({}, 1, false);
  assert.equal(room.seats.filter((x) => x.kind === 'bot').length, 1);
  assert.equal(seatLateTicket(room, party, ticket('late')), null);
  assert.equal(room.seats.filter((x) => x.kind === 'bot').length, 1);
  assert.equal(room.seats.filter((x) => x.kind !== 'empty').length, 4);
});

test('the host own Start deals, the hub hears it once, and later tickets are refused', () => {
  const { room, party } = seat({}, 1, false);
  seatLateTicket(room, party, ticket('late'));
  connect(room, 'Hostess');
  room.receive('c-Hostess', { type: 'start' });
  assert.equal(room.phase, 'playing');
  track(party, room.toJSON()); track(party, room.toJSON());
  assert.equal(reports(party).filter((x) => x.table === 'begun').length, 1);
  assert.match(seatLateTicket(room, party, ticket('later')), /already started/);
});

test('a full table refuses the next ticket and reports full', () => {
  const { room, party } = seat({}, 1, false);
  assert.equal(seatLateTicket(room, party, ticket('late')), null);
  assert.equal(room.seats.filter((x) => x.kind === 'empty').length, 0);
  track(party, room.toJSON());
  assert.equal(reports(party).at(-1).table, 'full');
  assert.match(seatLateTicket(room, party, ticket('later')), /full/);
});
