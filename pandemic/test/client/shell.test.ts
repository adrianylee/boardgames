import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  backoffMs, cleanName, draftHeadline, draftStatus, inviteUrl, lobbyGate, nameError, parseRoom, pickMessage, planBoot,
  returnLinks, roleSlots, savedRooms, seatKey, TOUCH_MOVE, touchMoveMessage,
} from '../../src/client/shell/model.ts';
import type { RoomState } from '../../src/client/shell/model.ts';

function room(patch: Partial<RoomState> & { names?: string[] } = {}): RoomState {
  const { names = ['Ada', 'Ben', 'Cy'], ...rest } = patch;
  return {
    code: 'ABCD', phase: 'lobby', you: 0, host: 0,
    players: names.map((name, seat) => ({ name, online: true, seat, role: null })),
    opts: { difficulty: 'standard', roleMode: 'random', touchMove: false },
    draft: { turn: null, taken: [] }, limits: { min: 2, max: 4 }, canStart: null, waiting: null,
    game: null, log: [], nudge: null, seq: 0, canUndo: false, undoLabel: null, undone: null, ...rest,
  };
}

describe('room codes and invites', () => {
  it('normalises typed codes', () => {
    assert.equal(parseRoom('abcd'), 'ABCD');
    assert.equal(parseRoom(' a b-c d9 '), 'ABCD');
    assert.equal(parseRoom('abcdef'), 'ABCD');
    assert.equal(parseRoom(undefined), '');
  });
  it('pulls the code out of a pasted invite link', () => {
    assert.equal(parseRoom('https://pandemic.example.com/?room=wxyz'), 'WXYZ');
    assert.equal(parseRoom('https://x.test/?mock&room=QRST&as=guest'), 'QRST');
    assert.equal(parseRoom('?room=abcd'), 'ABCD');
  });
  it('builds the invite url in one place', () => {
    assert.equal(inviteUrl('ABCD', 'https://games.example.com'), 'https://games.example.com/?room=ABCD');
  });
  it('validates names', () => {
    assert.equal(cleanName('  Dr   Rivera '), 'Dr Rivera');
    assert.equal(nameError(''), 'Enter your name.');
    assert.equal(nameError('x'.repeat(21)), 'Names are 1 to 20 characters.');
    assert.equal(nameError('Ada'), null);
  });
});

describe('boot and resume', () => {
  const tokens: Record<string, string> = { ABCD: 't1' };
  const tokenFor = (c: string) => tokens[c] ?? null;
  it('resumes a saved seat for the invited room', () => {
    assert.deepEqual(planBoot('?room=abcd', tokenFor), { kind: 'resume', code: 'ABCD', token: 't1' });
  });
  it('shows the invite card when there is no saved seat', () => {
    assert.deepEqual(planBoot('?room=WXYZ', tokenFor), { kind: 'invite', code: 'WXYZ' });
  });
  it('treats a malformed or missing room as a fresh visit', () => {
    assert.deepEqual(planBoot('', tokenFor), { kind: 'fresh' });
    assert.deepEqual(planBoot('?room=ab', tokenFor), { kind: 'fresh' });
  });
  it('lists saved rooms from storage keys and hides others in invite mode', () => {
    const keys = [seatKey('WXYZ'), seatKey('ABCD'), 'pandemic-name', 'pandemic-seat-bad1', 'other-seat-QQQQ'];
    const saved = savedRooms(keys);
    assert.deepEqual(saved, ['ABCD', 'WXYZ']);
    assert.deepEqual(returnLinks(saved, null), ['ABCD', 'WXYZ']);
    assert.deepEqual(returnLinks(saved, 'WXYZ'), ['WXYZ']);
    assert.deepEqual(returnLinks(saved, 'MMMM'), []);
  });
  it('backs off to a ten second ceiling', () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6, 20].map(backoffMs), [800, 1600, 3200, 6400, 10000, 10000, 10000]);
  });
});

describe('host gating', () => {
  it('lets only the host edit setup and remove others', () => {
    const host = lobbyGate(room());
    assert.equal(host.canEditOpts, true);
    assert.equal(host.canRemove(1), true);
    assert.equal(host.canRemove(0), false);
    const guest = lobbyGate(room({ you: 1 }));
    assert.equal(guest.canEditOpts, false);
    assert.equal(guest.canRemove(2), false);
    assert.equal(guest.canStart, false);
    assert.equal(guest.note, 'Waiting for the host to start.');
  });
  it('locks setup once the game has started', () => {
    assert.equal(lobbyGate(room({ phase: 'game' })).canEditOpts, false);
  });
  it('needs 2 to 4 players', () => {
    const one = lobbyGate(room({ names: ['Ada'] }));
    assert.equal(one.canStart, false);
    assert.match(one.note, /2 to 4 players/);
    assert.equal(lobbyGate(room({ names: ['Ada', 'Ben'] })).canStart, true);
  });
  it('needs a role for everyone in draft and choose modes, and names who is missing', () => {
    const base = room({ opts: { difficulty: 'standard', roleMode: 'choose', touchMove: false } });
    base.players[0]!.role = 'medic';
    const g = lobbyGate(base);
    assert.equal(g.canStart, false);
    assert.equal(g.note, 'Ben and Cy still need to choose a role.');
    base.players[1]!.role = 'scientist';
    base.players[2]!.role = 'researcher';
    assert.equal(lobbyGate(base).canStart, true);
    const draft = room({ opts: { difficulty: 'standard', roleMode: 'draft', touchMove: false } });
    draft.players[0]!.role = 'medic';
    assert.equal(lobbyGate(draft).note, 'Waiting for Ben and Cy to draft a role.');
  });
  it('obeys the server when it says no', () => {
    const g = lobbyGate(room({ canStart: 'The game has already started.' }));
    assert.equal(g.canStart, false);
    assert.equal(g.note, 'The game has already started.');
  });
});

describe('draft display state', () => {
  const draft = (turn: number | null, you = 1): RoomState => {
    const s = room({ you, opts: { difficulty: 'standard', roleMode: 'draft', touchMove: false }, draft: { turn, taken: [] } });
    s.players[0]!.role = 'medic';
    s.draft.taken = ['medic'];
    return s;
  };
  it('says whose pick it is', () => {
    assert.deepEqual(draftStatus(draft(1)), { kind: 'yourPick', seat: 1 });
    assert.equal(draftHeadline(draftStatus(draft(1))), 'Your pick. Choose a role.');
    assert.equal(draftHeadline(draftStatus(draft(2))), 'Cy is picking a role.');
    assert.deepEqual(draftStatus(draft(null)), { kind: 'done' });
  });
  it('lets only the player on turn take a free role, and marks taken roles with their holder', () => {
    const mine = roleSlots(draft(1));
    assert.equal(mine.find((r) => r.role === 'scientist')!.pickable, true);
    const medic = mine.find((r) => r.role === 'medic')!;
    assert.equal(medic.pickable, false);
    assert.equal(medic.takenBy, 0);
    assert.equal(medic.reason, 'Taken by Ada');
    const waiting = roleSlots(draft(2));
    assert.equal(waiting.every((r) => !r.pickable), true);
    assert.equal(waiting.find((r) => r.role === 'scientist')!.reason, 'Waiting for Cy');
  });
  it('does not allow taking a drafted role back', () => {
    const s = draft(2, 0);
    const own = roleSlots(s).find((r) => r.role === 'medic')!;
    assert.equal(own.mine, true);
    assert.equal(own.clearable, false);
    assert.equal(pickMessage(own), null);
  });
  it('in choose mode, anyone may take a free role or clear their own', () => {
    const s = room({ you: 2, opts: { difficulty: 'standard', roleMode: 'choose', touchMove: false } });
    s.players[2]!.role = 'dispatcher';
    s.players[0]!.role = 'medic';
    const slots = roleSlots(s);
    assert.deepEqual(pickMessage(slots.find((r) => r.role === 'scientist')!), { type: 'pickRole', role: 'scientist' });
    assert.deepEqual(pickMessage(slots.find((r) => r.role === 'dispatcher')!), { type: 'pickRole', role: null });
    assert.equal(pickMessage(slots.find((r) => r.role === 'medic')!), null);
    assert.equal(draftHeadline(draftStatus(s)), '1 player has not chosen yet.');
  });
  it('offers no picks in random mode or after the game starts', () => {
    assert.equal(roleSlots(room()).every((r) => !r.pickable && !r.clearable), true);
    assert.equal(roleSlots(room({ phase: 'game', opts: { difficulty: 'standard', roleMode: 'choose', touchMove: false } })).every((r) => !r.pickable), true);
  });
});

describe('touch move setting', () => {
  it('is off by default; only the host flips it, and only in the lobby', () => {
    const s = room();
    assert.equal(s.opts.touchMove, false);
    assert.deepEqual(touchMoveMessage(s), { type: 'opts', touchMove: true });
    assert.deepEqual(touchMoveMessage(room({ opts: { difficulty: 'standard', roleMode: 'random', touchMove: true } })), { type: 'opts', touchMove: false });
    assert.equal(touchMoveMessage(room({ you: 1 })), null, 'guests see it locked');
    assert.equal(touchMoveMessage(room({ phase: 'game' })), null);
  });
  it('explains itself in the lobby', () => {
    assert.equal(TOUCH_MOVE.label, 'Touch move');
    assert.equal(TOUCH_MOVE.blurb, 'Once you play an action it stands: no undo and no end-of-turn confirmation.');
  });
});
