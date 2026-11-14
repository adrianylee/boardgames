import assert from 'node:assert/strict';
import { connectSeat, inspect } from './smoke-room.mjs';

const target = new URL(process.argv[2] ?? 'http://127.0.0.1:8792');
const seats = [];
try {
  const host = await inspect(target, '/api/rooms', { name: 'Capacity host', color: 0 }, 201);
  const join = '/api/rooms/' + host.code + '/join';
  seats.push(connectSeat(target, host));

  // Competing claims for the same chip must result in one success and one conflict.
  const race = await Promise.all([1, 2].map(async (name) => {
    const r = await fetch(new URL(join, target), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Capacity rival ' + name, color: 1 }),
    });
    return { status: r.status, body: await r.json() };
  }));
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
  seats.push(connectSeat(target, race.find((r) => r.status === 201).body));

  const joins = await Promise.all(Array.from({ length: 18 }, async (_, i) =>
    inspect(target, join, { name: 'Capacity ' + (i + 2), color: i + 2 }, 201)));
  seats.push(...joins.map((entry) => connectSeat(target, entry)));
  await inspect(target, join, { name: 'Seat 21', color: 0 }, 409);
  const [leader] = seats;
  const ready = await leader.state((s) => s.players.filter((p) => p.online).length === 20);
  assert.equal(new Set(ready.players.map((p) => p.color)).size, 20);
  await leader.act({ type: 'settings', settings: { rounds: 1, guessSeconds: 15, betSeconds: 15 } });
  await leader.act({ type: 'start' });
  await leader.act({ type: 'choose', round: 1, index: 0 });
  await Promise.all(seats.map((seat, value) => seat.act({ type: 'guess', round: 1, value })));
  const board = await leader.state((s) => s.phase === 'bet');
  assert.deepEqual(board.board.slice(1).map((slot) => slot.value), Array.from({ length: 20 }, (_, i) => i));
  await Promise.all(seats.map((seat, i) => seat.act({
    type: 'wagers', round: 1, chips: [{ slotId: 'guess-' + i, extra: 0 }, { slotId: 'guess-' + i, extra: 0 }], lock: true,
  })));
  const reveal = await leader.state((s) => s.phase === 'reveal');
  assert.equal(reveal.result.results.length, 20);
  assert.equal(reveal.result.results.filter((p) => p.profit > 0).length, reveal.result.winningSlotId === 'all-too-high' ? 0 : 1);
  await Promise.all(seats.slice(1).map((seat) => seat.act({ type: 'leave' })));
  await leader.act({ type: 'leave' });
  console.log('20-seat game and competing color claims verified at ' + target.origin);
} finally {
  for (const seat of seats) seat.socket.close();
}
