import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../src/room/room.ts';
import { seatRoom, seatLate, trackResult } from '../../../shared/party/server.js';

// The same calls the Worker's /party route and persist() make, against the real room rules.
const ticket = (r: Array<{ p: string; n: string }>, you: string) => ({ m: 'm1', g: 'pandemic', c: 'ABCD', r, a: false, you, exp: Date.now() + 60_000 });
function table() {
  const r = [{ p: 'ann', n: 'Ann' }, { p: 'bo', n: 'Bo' }];
  const record = { state: seatRoom(ticket(r, 'ann'), { createRoom: R.createRoom, join: R.join }) as R.Room, party: { m: 'm1', g: 'pandemic', auto: false, seq: 0, reported: false, outbox: [] as Array<{ table?: string }> } };
  return { r, record };
}

test('the table opens on its own setup screen and seats lobby latecomers there', () => {
  const { r, record } = table();
  assert.equal(record.state.phase, 'lobby');
  trackResult(record, R.result, { join: R.join });
  assert.deepEqual(record.party.outbox.map((x) => x.table), ['open']);
  r.push({ p: 'cy', n: 'Cy' });
  assert.equal(seatLate(record, ticket(r, 'cy'), { join: R.join }), null);
  assert.deepEqual(record.state.seats.map((s) => s.id), ['ann', 'bo', 'cy']);
});

test('a full table of four says so and turns the next latecomer away', () => {
  const { r, record } = table();
  for (const late of [{ p: 'cy', n: 'Cy' }, { p: 'di', n: 'Di' }]) { r.push(late); assert.equal(seatLate(record, ticket(r, late.p), { join: R.join }), null); }
  trackResult(record, R.result, { join: R.join });
  assert.equal(record.party.outbox.at(-1)?.table, 'full');
  r.push({ p: 'ed', n: 'Ed' });
  assert.match(seatLate(record, ticket(r, 'ed'), { join: R.join }) ?? '', /full/);
});

test('once the host starts, the table reports it began and latecomers wait for the next game', () => {
  const { r, record } = table();
  assert.throws(() => R.setOpts(record.state, 'bo', { difficulty: 'heroic' }), 'only the host changes settings');
  R.setOpts(record.state, 'ann', { difficulty: 'heroic' });
  R.start(record.state, 'ann', 7);
  trackResult(record, R.result, { join: R.join });
  trackResult(record, R.result, { join: R.join });
  assert.equal(record.party.outbox.filter((x) => x.table === 'begun').length, 1);
  r.push({ p: 'cy', n: 'Cy' });
  assert.match(seatLate(record, ticket(r, 'cy'), { join: R.join }) ?? '', /already started/);
});
