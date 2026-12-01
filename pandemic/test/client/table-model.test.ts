import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, reduce, viewFor } from '../../src/engine/base.ts';
import type { Card, GameState } from '../../src/engine/types.ts';
import { actionWindow, deckSummary, pileTopFirst, resolveClick, supplyState, targetsOf, waitingOn } from '../../src/client/table/model.ts';

const game = (): GameState => {
  const g = createGame({ mode: 'base', seed: 11, epidemics: 5, firstPlayer: 'seat', players: [{ id: 'p0', name: 'Ana', role: 'medic' }, { id: 'p1', name: 'Ben', role: 'dispatcher' }] } as never);
  g.turn.player = 'p0';
  return g;
};
const rows = (w: ReturnType<typeof actionWindow>) => w.groups.flatMap((g) => g.rows);

test('every base action is listed in its group; illegal ones carry a reason', () => {
  const g = game();
  g.players[0]!.hand = [{ kind: 'city', city: 'tokyo' }];
  const w = actionWindow(viewFor(g, 'p0'));
  assert.deepEqual(w.groups.map((x) => x.title), ['Move', 'Treat', 'Share', 'Cure', 'Build', 'Role abilities', 'Events']);
  const byKey = Object.fromEntries(rows(w).map((r) => [r.key, r]));
  for (const k of ['drive', 'direct', 'charter', 'shuttle', 'treat', 'give', 'take', 'cure', 'build']) assert.ok(byKey[k], `${k} is listed`);
  assert.ok(byKey.drive!.options.length > 0 && byKey.drive!.reason === null);
  assert.ok(byKey.direct!.options.length === 1);
  assert.equal(byKey.charter!.reason, 'Needs the Atlanta card.');
  assert.equal(byKey.build!.reason, 'This city already has a research station.');
  assert.equal(byKey.cure!.reason, 'Needs 5 cards of one uncured colour.');
  assert.equal(w.actionsLeft, 4);
  assert.ok(w.endTurn);
});

test('off turn, every turn action is greyed with whose turn it is, but held events stay playable', () => {
  const g = game();
  g.players[1]!.hand = [{ kind: 'event', event: 'oneQuietNight' }];
  const w = actionWindow(viewFor(g, 'p1'));
  const turnRows = rows(w).filter((r) => r.kind !== 'event');
  assert.ok(turnRows.every((r) => r.options.length === 0 && r.reason === "It is Ana's turn."));
  const ev = rows(w).find((r) => r.key === 'event:oneQuietNight')!;
  assert.ok(ev.options.length > 0 && ev.reason === null);
  assert.equal(w.endTurn, null);
});

test("another player's event is listed greyed with its holder", () => {
  const g = game();
  g.players[1]!.hand = [{ kind: 'event', event: 'airlift' }];
  const ev = rows(actionWindow(viewFor(g, 'p0'))).find((r) => r.key === 'event:airlift')!;
  assert.equal(ev.reason, 'Held by Ben.');
});

test('role rows follow the viewer role', () => {
  const g = game();
  assert.deepEqual(rows(actionWindow(viewFor(g, 'p1'))).filter((r) => r.group === 'role').map((r) => r.key), ['dispatch']);
  assert.deepEqual(rows(actionWindow(viewFor(g, 'p0'))).filter((r) => r.group === 'role').map((r) => r.key), []);
});

test('globe picks: unarmed targets are every basic move; a city with two ways asks which', () => {
  const g = game();
  g.players[0]!.hand = [{ kind: 'city', city: 'chicago' }];
  const w = actionWindow(viewFor(g, 'p0'));
  const t = targetsOf(w, null);
  assert.ok(t.has('chicago') && t.has('miami'));
  const click = resolveClick(w, null, 'chicago');
  assert.equal(click.kind, 'choose');
  assert.ok(click.kind === 'choose' && click.options.map((o) => o.action.t).sort().join() === 'directFlight,drive');
  assert.deepEqual(resolveClick(w, null, 'tokyo'), { kind: 'none' });
});

test('airlift needs a pawn before the globe lights up', () => {
  const g = game();
  g.players[0]!.hand = [{ kind: 'event', event: 'airlift' }];
  const w = actionWindow(viewFor(g, 'p0'));
  assert.equal(targetsOf(w, { key: 'event:airlift' }).size, 0);
  const t = targetsOf(w, { key: 'event:airlift', pawn: 'p1' });
  assert.equal(t.size, 47);
  const r = resolveClick(w, { key: 'event:airlift', pawn: 'p1' }, 'lima');
  assert.ok(r.kind === 'act' && r.option.action.t === 'playEvent' && r.option.action.args?.pawn === 'p1');
});

test('hand limit: the discarding player is the one waited on and gets discard decisions', () => {
  const g = game();
  const extra: Card[] = (['tokyo', 'lima', 'paris', 'cairo', 'delhi', 'lagos', 'osaka', 'milan'] as const).map((city) => ({ kind: 'city', city }));
  g.players[1]!.hand = extra;
  g.pending = { t: 'discardForLimit', player: 'p1' };
  const v = viewFor(g, 'p1');
  assert.equal(waitingOn(v), 'p1');
  const w = actionWindow(v);
  assert.equal(w.decisions.length, 8);
  assert.ok(w.decisions.every((d) => d.action.t === 'discard'));
  assert.ok(rows(w).filter((r) => r.kind !== 'event').every((r) => r.reason?.startsWith('Waiting on a decision')));
});

test('a legal turn action applied through the engine changes the window', () => {
  const g = game();
  const w = actionWindow(viewFor(g, 'p0'));
  const drive = rows(w).find((r) => r.key === 'drive')!.options[0]!;
  const r = reduce(g, 'p0', drive.action);
  assert.ok(r.ok);
  assert.equal(actionWindow(viewFor(r.state, 'p0')).actionsLeft, 3);
});

test('supply warns at 3 or fewer and is fatal at 0', () => {
  assert.deepEqual([24, 4, 3, 1, 0].map(supplyState), ['ok', 'ok', 'warn', 'warn', 'dead']);
});

test('piles list top first with the top labelled', () => {
  const list = pileTopFirst(['a', 'b', 'c']);
  assert.deepEqual(list.map((e) => [e.item, e.position, e.top]), [['c', 1, true], ['b', 2, false], ['a', 3, false]]);
});

test('deck summary exposes epidemics left and the deck-out danger', () => {
  const g = game();
  const d = deckSummary(viewFor(g, 'p0'));
  assert.equal(d.epidemicsTotal, 5);
  assert.equal(d.epidemicsLeft, 5);
  assert.equal(d.deckDoomed, false);
  g.playerDeck = g.playerDeck.slice(0, 1);
  assert.equal(deckSummary(viewFor(g, 'p0')).deckDoomed, true);
});
