import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../src/room/room.ts';
import { BASE_ROLES } from '../../src/engine/types.ts';

const NOW = 1_000_000;

function lobby(n = 2, names = ['Ann', 'Bo', 'Cy', 'Di']) {
  const r = R.createRoom('ABCD', names[0]!, 'id0');
  for (let i = 1; i < n; i++) R.join(r, names[i]!, `id${i}`);
  return r;
}
const epidemicCards = (r: R.Room) =>
  [...r.game!.playerDeck, ...r.game!.players.flatMap((p) => p.hand)].filter((c) => c.kind === 'epidemic').length;
/** Paths where a hidden-deck, rng or seed key holds anything but a bare count. */
export function leaks(v: unknown, path = ''): string[] {
  if (!v || typeof v !== 'object') return [];
  return Object.entries(v).flatMap(([k, x]) => {
    const here = `${path}.${k}`;
    const bad = (k === 'rng' || k === 'seed') || ((k === 'playerDeck' || k === 'infectionDeck') && typeof x !== 'number');
    return bad ? [here] : leaks(x, here);
  });
}
const throws = (fn: () => void, re: RegExp) => assert.throws(fn, (e: unknown) => e instanceof R.RoomError && re.test(e.message));

test('lobby defaults, seat limits and unique names', () => {
  const r = lobby(1);
  assert.deepEqual(r.opts, { difficulty: 'standard', roleMode: 'random', touchMove: false });
  assert.equal(r.phase, 'lobby');
  R.join(r, 'Bo', 'id1');
  throws(() => R.join(r, ' bo ', 'idx'), /taken/);
  throws(() => R.join(r, '', 'idx'), /name/);
  R.join(r, 'Cy', 'id2');
  R.join(r, 'Di', 'id3');
  throws(() => R.join(r, 'Ed', 'id4'), /full/);
});

test('start needs 2 to 4 seats and the host', () => {
  const r = lobby(1);
  throws(() => R.start(r, 'id0', 1), /needs 2 to 4/);
  R.join(r, 'Bo', 'id1');
  throws(() => R.start(r, 'id1', 1), /host/);
  R.start(r, 'id0', 7);
  assert.equal(r.phase, 'game');
  throws(() => R.join(r, 'Cy', 'id2'), /started/);
});

test('random mode deals unique roles and ignores picks', () => {
  const r = lobby(4);
  throws(() => R.pickRole(r, 'id0', 'medic'), /random/);
  R.start(r, 'id0', 42);
  const roles = r.game!.players.map((p) => p.role);
  assert.equal(new Set(roles).size, 4);
  for (const role of roles) assert.ok((BASE_ROLES as readonly string[]).includes(role));
  assert.deepEqual(r.seats.map((s) => s.role), roles);
  assert.deepEqual(r.seats.map((s) => s.pid), ['p0', 'p1', 'p2', 'p3']);
});

test('difficulty sets the epidemic count and rejects junk', () => {
  for (const [difficulty, n] of [['introductory', 4], ['standard', 5], ['heroic', 6]] as const) {
    const r = lobby(2);
    R.setOpts(r, 'id0', { difficulty });
    R.start(r, 'id0', 3);
    assert.equal(epidemicCards(r), n, difficulty);
  }
  const r = lobby(2);
  throws(() => R.setOpts(r, 'id0', { difficulty: 'nightmare' }), /difficulty/);
  throws(() => R.setOpts(r, 'id0', { roleMode: 'auction' }), /role mode/);
  throws(() => R.setOpts(r, 'id1', { difficulty: 'heroic' }), /host/);
  assert.equal(r.opts.difficulty, 'standard');
});

test('draft: seat order, uniqueness, gating, restart on leave', () => {
  const r = lobby(3);
  R.setOpts(r, 'id0', { roleMode: 'draft' });
  assert.equal(R.draftTurn(r), 0);
  throws(() => R.pickRole(r, 'id1', 'medic'), /Ann's turn/);
  R.pickRole(r, 'id0', 'medic');
  assert.equal(R.draftTurn(r), 1);
  throws(() => R.pickRole(r, 'id1', 'medic'), /taken/);
  throws(() => R.pickRole(r, 'id1', 'wizard'), /Unknown role/);
  throws(() => R.pickRole(r, 'id1', null), /taken back/);
  throws(() => R.start(r, 'id0', 1), /draft/);
  R.pickRole(r, 'id1', 'scientist');
  assert.equal(R.canStart(r), 'Everyone must draft a role first.');
  R.pickRole(r, 'id2', 'dispatcher');
  assert.equal(R.draftTurn(r), null);
  throws(() => R.pickRole(r, 'id0', 'researcher'), /over|taken/);
  assert.equal(R.canStart(r), null);

  R.leave(r, 'id1');
  assert.ok(r.seats.every((s) => s.role === null), 'leaving restarts the draft');
  assert.equal(R.draftTurn(r), 0);

  R.pickRole(r, 'id0', 'medic');
  R.pickRole(r, 'id2', 'scientist');
  R.start(r, 'id0', 9);
  assert.deepEqual(r.game!.players.map((p) => p.role), ['medic', 'scientist']);
});

test('choose: free unique picks, change of mind, start when all picked', () => {
  const r = lobby(3);
  R.setOpts(r, 'id0', { roleMode: 'choose' });
  assert.equal(R.draftTurn(r), null);
  R.pickRole(r, 'id2', 'researcher');
  R.pickRole(r, 'id0', 'medic');
  throws(() => R.pickRole(r, 'id1', 'medic'), /taken/);
  throws(() => R.start(r, 'id0', 1), /choose a role/);
  R.pickRole(r, 'id0', 'scientist');
  R.pickRole(r, 'id1', 'medic');
  assert.equal(R.canStart(r), null);
  R.pickRole(r, 'id1', null);
  assert.ok(R.canStart(r));
  R.pickRole(r, 'id1', 'medic');
  R.start(r, 'id0', 5);
  assert.deepEqual(r.game!.players.map((p) => p.role), ['scientist', 'medic', 'researcher']);
  throws(() => R.pickRole(r, 'id0', 'medic'), /started/);
});

test('switching role mode clears picks', () => {
  const r = lobby(2);
  R.setOpts(r, 'id0', { roleMode: 'choose' });
  R.pickRole(r, 'id0', 'medic');
  R.setOpts(r, 'id0', { roleMode: 'draft' });
  assert.equal(r.seats[0]!.role, null);
});

test('host leaves: handoff; host removes a seat; others cannot', () => {
  const r = lobby(3);
  throws(() => R.remove(r, 'id1', 2), /host/);
  throws(() => R.remove(r, 'id0', 0), /leave/);
  R.remove(r, 'id0', 2);
  assert.deepEqual(r.seats.map((s) => s.name), ['Ann', 'Bo']);
  R.leave(r, 'id0');
  assert.equal(r.host, 'id1');
  throws(() => R.leave(r, 'id0'), /not seated/);
  R.join(r, 'Cy', 'id2');
  R.makeHost(r, 'id1', 1);
  assert.equal(r.host, 'id2');
  throws(() => R.makeHost(r, 'id1', 0), /host/);
});

test('host handoff prefers an online seat and promotes after the grace period', () => {
  const r = lobby(3);
  R.syncOnline(r, ['id0', 'id2'], NOW);
  R.leave(r, 'id0');
  assert.equal(r.host, 'id2');

  const q = lobby(3);
  R.syncOnline(q, ['id1', 'id2'], NOW);
  assert.equal(q.hostGoneAt, NOW);
  assert.equal(R.promoteHost(q, NOW + R.HOST_GRACE_MS - 1), false);
  assert.equal(R.promoteHost(q, NOW + R.HOST_GRACE_MS), true);
  assert.equal(q.host, 'id1');
  R.syncOnline(q, ['id1'], NOW + 10);
  assert.equal(q.hostGoneAt, null);
});

test('act: only legal moves by the actor are accepted, events are returned', () => {
  const r = lobby(2);
  throws(() => R.act(r, 'id0', { t: 'endActions' }), /not started/);
  R.start(r, 'id0', 11);
  const turn = r.game!.turn.player;
  const mover = r.seats.find((s) => s.pid === turn)!.id;
  const other = r.seats.find((s) => s.pid !== turn)!.id;
  const move = R.options(r, mover).find((o) => o.cost > 0)!;
  assert.ok(move, 'turn player has a costed action');
  throws(() => R.act(r, other, move.action), /turn|not/i);
  throws(() => R.act(r, mover, { nonsense: true }), /Malformed/);
  const before = r.game!.turn.actionsLeft;
  const events = R.act(r, mover, move.action);
  assert.ok(Array.isArray(events));
  assert.equal(r.seq, 1);
  assert.equal(r.game!.turn.actionsLeft, before - move.cost);
});

test('nudge targets the player the game waits on, counts repeats, rate limits', () => {
  const r = lobby(2);
  throws(() => R.nudge(r, 'id0', NOW), /Nobody/);
  R.start(r, 'id0', 21);
  const turnSeat = r.seats.find((s) => s.pid === r.game!.turn.player)!;
  const waiter = r.seats.find((s) => s !== turnSeat)!;
  assert.equal(R.waitingOn(r), turnSeat.id);
  throws(() => R.nudge(r, turnSeat.id, NOW), /your move/);
  R.nudge(r, waiter.id, NOW);
  assert.deepEqual([r.nudge!.id, r.nudge!.count, r.nudge!.to], [1, 1, turnSeat.id]);
  throws(() => R.nudge(r, waiter.id, NOW + 100), /Easy/);
  R.nudge(r, waiter.id, NOW + 600);
  assert.deepEqual([r.nudge!.id, r.nudge!.count], [2, 2]);
  R.nudge(r, waiter.id, NOW + 600 + R.NUDGE_STREAK_MS + 1);
  assert.deepEqual([r.nudge!.id, r.nudge!.count], [3, 1]);
  const v = R.view(r, waiter.id);
  assert.equal(v.nudge!.to, r.seats.indexOf(turnSeat));
  assert.equal(v.waiting, r.seats.indexOf(turnSeat));
});

test('nudge follows pending decisions (a discard waits on the discarder)', () => {
  const r = lobby(2);
  R.start(r, 'id0', 21);
  const other = r.seats.find((s) => s.pid !== r.game!.turn.player)!;
  r.game!.pending = { t: 'discardForLimit', player: other.pid! };
  assert.equal(R.waitingOn(r), other.id);
  r.game!.status = 'won';
  assert.equal(R.waitingOn(r), null);
});

test('cheer counts a shared streak and rate limits each sender', () => {
  const r = lobby(2);
  throws(() => R.cheer(r, 'id0', NOW), /yet/);
  R.start(r, 'id0', 2);
  R.cheer(r, 'id0', NOW);
  assert.equal(r.cheer!.count, 1);
  throws(() => R.cheer(r, 'id0', NOW + 50), /Easy/);
  R.cheer(r, 'id1', NOW + 50);
  assert.deepEqual([r.cheer!.id, r.cheer!.count], [2, 2]);
  R.cheer(r, 'id0', NOW + 400);
  assert.equal(r.cheer!.count, 3);
  R.cheer(r, 'id0', NOW + 400 + R.CHEER_STREAK_MS + 1);
  assert.equal(r.cheer!.count, 1);
  assert.equal(R.view(r, 'id1').cheer!.from, 0);
});

test('toLobby only after the game ends and only by the host', () => {
  const r = lobby(2);
  R.start(r, 'id0', 4);
  throws(() => R.toLobby(r, 'id0'), /in progress/);
  r.game!.status = 'lost';
  throws(() => R.toLobby(r, 'id1'), /host/);
  R.toLobby(r, 'id0');
  assert.equal(r.phase, 'lobby');
  assert.equal(r.game, null);
  assert.ok(r.seats.every((s) => s.role === null && s.pid === null));
});

test('view hides deck contents and the rng, and is per-viewer', () => {
  const r = lobby(2);
  R.start(r, 'id0', 8);
  const v = R.view(r, 'id1');
  assert.deepEqual(leaks(v), []);
  assert.equal(v.you, 1);
  assert.equal(v.game!.viewer, 'p1');
  assert.ok(v.game!.playerDeckCount > 0 && v.game!.infectionDeckCount > 0);
  assert.equal(R.view(r, null).you, -1);
});
