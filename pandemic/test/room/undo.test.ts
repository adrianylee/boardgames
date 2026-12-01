import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../src/room/room.ts';
import { DISEASES } from '../../src/data/map.ts';
import type { CityId } from '../../src/data/map.ts';
import type { Action, Card } from '../../src/engine/types.ts';

function leaks(v: unknown, path = ''): string[] {
  if (!v || typeof v !== 'object') return [];
  return Object.entries(v).flatMap(([k, x]) => {
    const bad = k === 'rng' || k === 'seed' || ((k === 'playerDeck' || k === 'infectionDeck') && typeof x !== 'number');
    return bad ? [`${path}.${k}`] : leaks(x, `${path}.${k}`);
  });
}
const city = (c: CityId): Card => ({ kind: 'city', city: c });
const ev = (event: Extract<Card, { kind: 'event' }>['event']): Card => ({ kind: 'event', event });
const throws = (fn: () => void, re: RegExp) => assert.throws(fn, (e: unknown) => e instanceof R.RoomError && re.test(e.message));

/** Ann (p0, medic) to move with 4 actions, Bo (p1, scientist) beside her in Atlanta, no cubes, empty hands. */
function table(opts: { touchMove?: boolean } = {}) {
  const r = R.createRoom('ABCD', 'Ann', 'ann');
  R.join(r, 'Bo', 'bo');
  R.setOpts(r, 'ann', { roleMode: 'choose', ...opts });
  R.pickRole(r, 'ann', 'medic');
  R.pickRole(r, 'bo', 'scientist');
  R.start(r, 'ann', 5);
  const g = r.game!;
  for (const c of Object.keys(g.cities) as CityId[]) for (const d of DISEASES) g.cities[c].cubes[d] = 0;
  for (const d of DISEASES) g.cubeSupply[d] = 24;
  for (const p of g.players) {
    p.hand = [];
    p.city = 'atlanta';
  }
  g.turn = { player: 'p0', actionsLeft: 4, phase: 'actions', used: [], infectRemaining: 0, epidemicsQueued: 0 };
  return r;
}
const drive = (to: CityId): Action => ({ t: 'drive', to });
const ann = (r: R.Room) => r.game!.players[0]!;
const bo = (r: R.Room) => r.game!.players[1]!;

test('undo restores the board, the log and the action, and tells the table', () => {
  const r = table();
  const before = JSON.stringify(r.game);
  assert.equal(R.view(r, 'ann').canUndo, false);
  R.act(r, 'ann', drive('chicago'));
  assert.equal(ann(r).city, 'chicago');
  assert.equal(r.game!.turn.actionsLeft, 3);

  const mine = R.view(r, 'ann');
  assert.equal(mine.canUndo, true);
  assert.equal(mine.undoLabel, 'Drive to Chicago');
  const theirs = R.view(r, 'bo');
  assert.equal(theirs.canUndo, false);
  assert.equal(theirs.undoLabel, null);
  throws(() => R.undo(r, 'bo'), /whose turn/);

  const seq = r.seq;
  R.undo(r, 'ann');
  assert.equal(JSON.stringify(r.game), before, 'board, actions left and log are as before the drive');
  assert.equal(r.seq, seq, 'undo is not a game action');
  assert.equal(r.msgs.at(-1)!.text, 'Ann undid Drive to Chicago.');
  assert.deepEqual(R.view(r, 'bo').undone, { id: 1, from: 0, label: 'Drive to Chicago' });
  throws(() => R.undo(r, 'ann'), /Nothing to undo/);
});

test('undo walks back several actions in order and stops at the start of the turn', () => {
  const r = table();
  R.act(r, 'ann', drive('chicago'));
  R.act(r, 'ann', drive('montreal'));
  R.act(r, 'ann', drive('newYork'));
  assert.equal(R.view(r, 'ann').undoLabel, 'Drive to New York');
  R.undo(r, 'ann');
  assert.equal(ann(r).city, 'montreal');
  R.undo(r, 'ann');
  R.undo(r, 'ann');
  assert.equal(ann(r).city, 'atlanta');
  assert.equal(r.game!.turn.actionsLeft, 4);
  assert.equal(R.view(r, 'ann').canUndo, false);
});

test('the stack keeps the last 8 actions', () => {
  const r = table();
  r.game!.turn.actionsLeft = 12;
  for (let i = 0; i < 12; i++) R.act(r, 'ann', drive(i % 2 ? 'atlanta' : 'chicago'));
  assert.equal(r.undo.length, R.UNDO_KEEP);
  for (let i = 0; i < R.UNDO_KEEP; i++) R.undo(r, 'ann');
  assert.equal(r.game!.turn.actionsLeft, 12 - 12 + R.UNDO_KEEP);
  throws(() => R.undo(r, 'ann'), /Nothing to undo/);
});

test('at 0 actions the turn waits for endActions, undo stays open, and endActions clears it', () => {
  const r = table();
  for (const c of ['chicago', 'atlanta', 'chicago', 'atlanta'] as CityId[]) R.act(r, 'ann', drive(c));
  assert.equal(r.game!.turn.actionsLeft, 0);
  assert.equal(r.game!.turn.phase, 'actions');
  assert.equal(r.game!.turn.player, 'p0');
  assert.equal(R.view(r, 'ann').canUndo, true);
  R.undo(r, 'ann');
  assert.equal(r.game!.turn.actionsLeft, 1);
  assert.equal(ann(r).city, 'chicago');
  R.act(r, 'ann', drive('atlanta'));
  R.act(r, 'ann', { t: 'endActions' });
  assert.notEqual(r.game!.turn.phase === 'actions' && r.game!.turn.player === 'p0', true, 'the turn moved on');
  assert.deepEqual(r.undo, []);
  throws(() => R.undo(r, 'ann'), /whose turn|Nothing|decision/);
});

test('ending the turn early clears the stack', () => {
  const r = table();
  R.act(r, 'ann', drive('chicago'));
  R.act(r, 'ann', { t: 'endActions' });
  assert.deepEqual(r.undo, []);
});

test('any event card, by anyone, clears the stack', () => {
  const r = table();
  bo(r).hand = [ev('governmentGrant')];
  R.act(r, 'ann', drive('chicago'));
  R.act(r, 'bo', { t: 'playEvent', event: 'governmentGrant', owner: 'p1', args: { city: 'miami' } });
  assert.deepEqual(r.undo, []);
  assert.equal(R.view(r, 'ann').canUndo, false);

  const q = table();
  ann(q).hand = [ev('governmentGrant')];
  R.act(q, 'ann', drive('chicago'));
  R.act(q, 'ann', { t: 'playEvent', event: 'governmentGrant', owner: 'p0', args: { city: 'miami' } });
  assert.deepEqual(q.undo, []);
});

test('a Forecast peek clears the stack', () => {
  const r = table();
  ann(r).hand = [ev('forecast')];
  R.act(r, 'ann', drive('chicago'));
  R.act(r, 'ann', { t: 'playEvent', event: 'forecast', owner: 'p0' });
  assert.equal(r.game!.pending?.t, 'forecast');
  assert.deepEqual(r.undo, []);
});

test('the turn player\'s own consent flow keeps the stack; a decline drops only the request', () => {
  const r = table();
  ann(r).hand = [city('atlanta')];
  R.act(r, 'ann', drive('chicago'));
  R.act(r, 'ann', drive('atlanta'));
  R.act(r, 'ann', { t: 'share', city: 'atlanta', direction: 'give', other: 'p1' });
  assert.equal(r.game!.pending?.t, 'consent');
  assert.equal(r.undo.length, 3);
  throws(() => R.undo(r, 'ann'), /decision/);
  assert.equal(R.view(r, 'ann').canUndo, false);

  R.act(r, 'bo', { t: 'respond', accept: false });
  assert.equal(r.undo.length, 2, 'the declined request is not undoable');
  assert.equal(R.view(r, 'ann').undoLabel, 'Drive to Atlanta');

  R.act(r, 'ann', { t: 'share', city: 'atlanta', direction: 'give', other: 'p1' });
  R.act(r, 'bo', { t: 'respond', accept: true });
  assert.deepEqual(bo(r).hand, [city('atlanta')]);
  assert.equal(R.view(r, 'ann').undoLabel, 'Give Atlanta to Bo');
  R.undo(r, 'ann');
  assert.deepEqual(ann(r).hand, [city('atlanta')]);
  assert.deepEqual(bo(r).hand, []);
  assert.equal(r.game!.turn.actionsLeft, 2);
});

test('an event that needs consent clears the stack', () => {
  const r = table();
  ann(r).hand = [ev('airlift')];
  R.act(r, 'ann', drive('chicago'));
  R.act(r, 'ann', { t: 'playEvent', event: 'airlift', owner: 'p0', args: { pawn: 'p1', to: 'miami' } });
  assert.deepEqual(r.undo, []);
  R.act(r, 'bo', { t: 'respond', accept: true });
  assert.deepEqual(r.undo, []);
});

test('another player\'s hand-limit discard clears the stack; the turn player\'s own keeps it', () => {
  const r = table();
  const seven = ['chicago', 'miami', 'washington', 'montreal', 'newYork', 'london', 'madrid'] as CityId[];
  ann(r).hand = [city('atlanta')];
  bo(r).hand = seven.map(city);
  R.act(r, 'ann', { t: 'share', city: 'atlanta', direction: 'give', other: 'p1' });
  R.act(r, 'bo', { t: 'respond', accept: true });
  assert.equal(r.game!.pending?.t, 'discardForLimit');
  assert.equal(r.undo.length, 1);
  R.act(r, 'bo', { t: 'discard', card: city('madrid') });
  assert.deepEqual(r.undo, [], 'Bo chose what to discard');

  const q = table();
  ann(q).hand = seven.map(city);
  bo(q).hand = [city('atlanta')];
  R.act(q, 'ann', { t: 'share', city: 'atlanta', direction: 'take', other: 'p1' });
  R.act(q, 'bo', { t: 'respond', accept: true });
  assert.equal(q.game!.pending?.t, 'discardForLimit');
  R.act(q, 'ann', { t: 'discard', card: city('madrid') });
  assert.equal(q.undo.length, 1);
  R.undo(q, 'ann');
  assert.equal(ann(q).hand.length, 7);
  assert.ok(ann(q).hand.some((c) => c.kind === 'city' && c.city === 'madrid'));
  assert.deepEqual(bo(q).hand, [city('atlanta')]);
});

test('touch move: host-only lobby setting, no undo, and the last action ends the actions phase', () => {
  const lobby = R.createRoom('ABCD', 'Ann', 'ann');
  R.join(lobby, 'Bo', 'bo');
  assert.equal(lobby.opts.touchMove, false);
  throws(() => R.setOpts(lobby, 'bo', { touchMove: true }), /host/);
  throws(() => R.setOpts(lobby, 'ann', { touchMove: 'yes' }), /Touch move/);
  R.setOpts(lobby, 'ann', { touchMove: true });
  assert.equal(R.view(lobby, 'bo').opts.touchMove, true);

  const r = table({ touchMove: true });
  throws(() => R.setOpts(r, 'ann', { touchMove: false }), /started/);
  R.act(r, 'ann', drive('chicago'));
  assert.deepEqual(r.undo, []);
  assert.equal(R.view(r, 'ann').canUndo, false);
  throws(() => R.undo(r, 'ann'), /Touch move/);
  R.act(r, 'ann', drive('atlanta'));
  R.act(r, 'ann', drive('chicago'));
  const seq = r.seq;
  const events = R.act(r, 'ann', drive('atlanta'));
  assert.ok(!(r.game!.turn.player === 'p0' && r.game!.turn.phase === 'actions'), 'no confirmation needed');
  assert.equal(r.seq, seq + 2, 'the drive and the automatic endActions');
  assert.ok(events.some((e) => e.tag === 'move'), 'events carry the drive');
  assert.ok(events.length > 1, 'and what the end of the actions phase revealed');
});

test('touch move auto-confirms when an accepted consent spends the last action', () => {
  const r = table({ touchMove: true });
  ann(r).hand = [city('atlanta')];
  r.game!.turn.actionsLeft = 1;
  R.act(r, 'ann', { t: 'share', city: 'atlanta', direction: 'give', other: 'p1' });
  assert.equal(r.game!.turn.phase, 'actions');
  R.act(r, 'bo', { t: 'respond', accept: true });
  assert.ok(!(r.game!.turn.player === 'p0' && r.game!.turn.phase === 'actions'));
});

test('the stack survives a JSON round trip (Durable Object storage) and old rooms upgrade', () => {
  const r = table();
  R.act(r, 'ann', drive('chicago'));
  R.act(r, 'ann', drive('montreal'));
  const stored = JSON.parse(JSON.stringify(r)) as R.Room;
  assert.equal(R.view(stored, 'ann').undoLabel, 'Drive to Montreal');
  R.undo(stored, 'ann');
  assert.equal(stored.game!.players[0]!.city, 'chicago');
  assert.equal(stored.game!.log.length, r.undo[1]!.logLength);
  assert.ok(JSON.stringify(r).length < 200_000, `room record stays small (${JSON.stringify(r).length} bytes)`);

  const { undo: _u, undone: _d, ...rest } = JSON.parse(JSON.stringify(r)) as R.Room;
  const old = { ...rest, opts: { difficulty: rest.opts.difficulty, roleMode: rest.opts.roleMode } };
  const up = R.upgrade(old as unknown as R.Room);
  assert.equal(up.opts.touchMove, false);
  assert.deepEqual(up.undo, []);
  assert.equal(R.view(up, 'ann').canUndo, false);
});

test('a state frame never carries the snapshots (no deck or rng leak)', () => {
  const r = table();
  R.act(r, 'ann', drive('chicago'));
  assert.deepEqual(leaks(R.view(r, 'ann')), []);
  assert.ok(!('undo' in R.view(r, 'ann')));
});

test('starting a new game or returning to the lobby clears the stack', () => {
  const r = table();
  R.act(r, 'ann', drive('chicago'));
  r.game!.status = 'lost';
  R.toLobby(r, 'ann');
  assert.deepEqual(r.undo, []);
  assert.equal(r.undone, null);
});
