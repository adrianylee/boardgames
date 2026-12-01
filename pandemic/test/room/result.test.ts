import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../src/room/room.ts';
import { CITIES, DISEASES } from '../../src/data/map.ts';
import { city, topInfection, topPlayer } from '../engine/helpers.ts';

function playing(): R.Room {
  const r = R.createRoom('ABCD', 'Ann', 'hub-ann');
  R.join(r, 'Bo', 'hub-bo');
  R.join(r, 'Cy', 'hub-cy');
  R.start(r, 'hub-ann', 7);
  const g = r.game!;
  for (const p of g.players) p.hand = [];
  g.playerDeck = g.playerDeck.filter((c) => c.kind !== 'epidemic');
  return r;
}
const mover = (r: R.Room) => R.waitingOn(r)!;

test('no result in the lobby or while the game is being played', () => {
  const r = R.createRoom('ABCD', 'Ann', 'a');
  R.join(r, 'Bo', 'b');
  assert.equal(R.result(r), null);
  R.start(r, 'a', 1);
  assert.equal(R.result(r), null);
  R.act(r, mover(r), { t: 'endActions' });
  assert.equal(r.game!.status, 'playing');
  assert.equal(R.result(r), null);
});

test('running out of player cards reports a failed co-op game with seat ids', () => {
  const r = playing();
  r.game!.cures.blue = 'cured';
  r.game!.playerDeck = r.game!.playerDeck.slice(0, 1);
  R.act(r, mover(r), { t: 'endActions' });
  assert.equal(r.game!.endReason, 'playerDeck');
  assert.deepEqual(R.result(r), { kind: 'coop', mode: null, players: ['hub-ann', 'hub-bo', 'hub-cy'], success: false, reached: 1, unit: 'cures', goal: 4, of: 4 });
});

test('the eighth outbreak reports a failed game', () => {
  const r = playing();
  const g = r.game!;
  g.outbreaks = 7;
  g.cities.paris.cubes.blue = 3;
  g.cubeSupply.blue = 24 - CITIES.reduce((n, c) => n + g.cities[c.id].cubes.blue, 0);
  topPlayer(g, [city('moscow'), city('baghdad')]);
  topInfection(g, ['paris', 'sydney']);
  R.act(r, mover(r), { t: 'endActions' });
  assert.equal(r.game!.endReason, 'outbreaks');
  assert.equal(R.result(r)!.success, false);
  assert.equal(R.result(r)!.reached, 0);
});

test('an empty cube supply reports a failed game', () => {
  const r = playing();
  const g = r.game!;
  g.cubeSupply.red = 0;
  for (const c of ['seoul', 'beijing'] as const) g.cities[c].cubes.red = 0;
  topPlayer(g, [city('moscow'), city('baghdad')]);
  topInfection(g, ['seoul', 'sydney']);
  R.act(r, mover(r), { t: 'endActions' });
  assert.equal(r.game!.endReason, 'cubes');
  assert.equal(R.result(r)!.success, false);
});

test('discovering the fourth cure reports success with all four reached', () => {
  const r = playing();
  const g = r.game!;
  for (const d of DISEASES) if (d !== 'black') g.cures[d] = d === 'yellow' ? 'eradicated' : 'cured';
  const me = g.players.find((p) => p.id === g.turn.player)!;
  const black = CITIES.filter((c) => c.color === 'black').slice(0, 5).map((c) => city(c.id));
  me.hand = black;
  g.playerDeck = g.playerDeck.filter((c) => !black.some((b) => b.kind === 'city' && c.kind === 'city' && b.city === c.city));
  const cure = R.options(r, mover(r)).find((o) => o.action.t === 'cure');
  assert.ok(cure, 'the current player can cure black in Atlanta');
  R.act(r, mover(r), cure.action);
  assert.equal(r.game!.status, 'won');
  assert.deepEqual(R.result(r), { kind: 'coop', mode: null, players: ['hub-ann', 'hub-bo', 'hub-cy'], success: true, reached: 4, unit: 'cures', goal: 4, of: 4 });
});

test('back in the lobby after a finished game there is no result again', () => {
  const r = playing();
  r.game!.playerDeck = [];
  R.act(r, mover(r), { t: 'endActions' });
  assert.ok(R.result(r));
  R.toLobby(r, 'hub-ann');
  assert.equal(R.result(r), null);
});
