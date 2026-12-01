import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, viewFor } from '../../src/engine/base.ts';
import type { GameState } from '../../src/engine/types.ts';
import { turnControls } from '../../src/client/table/model.ts';

const game = (): GameState => {
  const g = createGame({ mode: 'base', seed: 11, epidemics: 5, firstPlayer: 'seat', players: [{ id: 'p0', name: 'Ana', role: 'medic' }, { id: 'p1', name: 'Ben', role: 'dispatcher' }] } as never);
  g.turn.player = 'p0';
  return g;
};
const undoable = { canUndo: true, undoLabel: 'Drive to Chicago', opts: { touchMove: false } };

test('mid-turn: Undo with its label and End turn early behind a confirm', () => {
  const g = game();
  g.turn.actionsLeft = 2;
  const tc = turnControls(viewFor(g, 'p0'), undoable);
  assert.equal(tc.mine, true);
  assert.equal(tc.undo, 'Undo: Drive to Chicago');
  assert.equal(tc.awaitingConfirm, false);
  assert.equal(tc.status, null);
  assert.equal(tc.endEarly, true);
  assert.equal(tc.endEarlyPrompt, 'You have 2 actions left. End your turn?');
  g.turn.actionsLeft = 1;
  assert.equal(turnControls(viewFor(g, 'p0'), undoable).endEarlyPrompt, 'You have 1 action left. End your turn?');
});

test('at 0 actions: Confirm turn is awaited, with Undo beside it while the server allows it', () => {
  const g = game();
  g.turn.actionsLeft = 0;
  const tc = turnControls(viewFor(g, 'p0'), undoable);
  assert.equal(tc.awaitingConfirm, true);
  assert.equal(tc.endEarly, false);
  assert.equal(tc.status, '4 of 4 actions used. Undo or Confirm turn.');
  assert.equal(tc.undo, 'Undo: Drive to Chicago');

  const cleared = turnControls(viewFor(g, 'p0'), { canUndo: false, undoLabel: null, opts: { touchMove: false } });
  assert.equal(cleared.undo, null);
  assert.equal(cleared.status, '4 of 4 actions used. Confirm turn.');
});

test('other players and spectators get no turn controls', () => {
  const g = game();
  g.turn.actionsLeft = 0;
  for (const viewer of ['p1', null] as const) {
    const tc = turnControls(viewFor(g, viewer), undoable);
    assert.deepEqual([tc.mine, tc.undo, tc.awaitingConfirm, tc.endEarly], [false, null, false, false]);
  }
});

test('an open decision hides Undo and Confirm', () => {
  const g = game();
  g.turn.actionsLeft = 0;
  g.pending = { t: 'discardForLimit', player: 'p0' };
  const tc = turnControls(viewFor(g, 'p0'), undoable);
  assert.deepEqual([tc.mine, tc.undo, tc.awaitingConfirm], [false, null, false]);
});

test('touch move: no Undo, and End turn early ends at once', () => {
  const g = game();
  g.turn.actionsLeft = 3;
  const tc = turnControls(viewFor(g, 'p0'), { canUndo: true, undoLabel: 'Drive to Chicago', opts: { touchMove: true } });
  assert.equal(tc.touchMove, true);
  assert.equal(tc.undo, null);
  assert.equal(tc.endEarly, true);
  assert.equal(tc.endEarlyPrompt, null);
});

test('frames from an older server (no undo fields) still render the end-turn controls', () => {
  const g = game();
  g.turn.actionsLeft = 0;
  const tc = turnControls(viewFor(g, 'p0'), {});
  assert.deepEqual([tc.undo, tc.awaitingConfirm, tc.touchMove], [null, true, false]);
});
