import test from 'node:test';
import assert from 'node:assert/strict';
import { legalActions, reduce, viewFor } from '../../src/engine/api.ts';
import type { Action } from '../../src/engine/types.ts';
import { calm, city, endTurnWith, ev, mk, who } from './helpers.ts';

test('malformed input from the wire is refused as a value, never thrown', () => {
  const g = mk(['dispatcher', 'medic']);
  const junk: unknown[] = [
    null, undefined, 42, 'drive', {}, { t: 'nope' }, { t: 'drive' }, { t: 'drive', to: 'atlantis' }, { t: 'directFlight', to: null },
    { t: 'cure', disease: 'blue' }, { t: 'cure', disease: 'blue', cards: null }, { t: 'cure', disease: 'green', cards: [] },
    { t: 'share', city: 'paris', direction: 'sideways', other: 'p2' }, { t: 'share', city: 'paris', direction: 'give', other: 'ghost' },
    { t: 'dispatcherMove', pawn: 'ghost', to: 'paris', mode: 'drive' }, { t: 'dispatcherMove', pawn: 'p2', to: 'paris', mode: 'teleport' },
    { t: 'playEvent', event: 'airlift', owner: 'p1' }, { t: 'playEvent', event: 'bogus', owner: 'p1', args: {} },
    { t: 'respond', accept: true }, { t: 'forecastOrder', order: [] }, { t: 'proceed' }, { t: 'discard', card: null }, { t: 'legacy', id: 'sabotage' },
    { t: 'buildStation', remove: 'atlantis' }, { t: 'treat', disease: 'purple' }, { t: 'opsMove', to: 'paris' },
  ];
  for (const bad of junk) {
    for (const actor of ['p1', 'p2', 'ghost', undefined as unknown as string]) {
      const res = reduce(g, actor, bad as Action);
      assert.equal(res.ok, false, JSON.stringify(bad));
    }
  }
  assert.deepEqual(legalActions(g, 'ghost'), []);
});

test('reduce never mutates its input state', () => {
  const g = mk(['dispatcher', 'medic'], 12);
  const frozen = JSON.stringify(g);
  reduce(g, 'p1', { t: 'drive', to: 'chicago' });
  reduce(g, 'p1', { t: 'endActions' });
  reduce(g, 'p2', { t: 'drive', to: 'chicago' });
  assert.equal(JSON.stringify(g), frozen);
});

test('a stored Contingency Planner event counts as a playable event for opening windows', () => {
  const g = calm(['contingencyPlanner', 'scientist']);
  who(g, 'p1').stored = ev('oneQuietNight');
  const w = endTurnWith(g, ['osaka', 'sydney']);
  assert.deepEqual(w.pending, { t: 'eventWindow', reason: 'infectCard' });
  const armed = reduce(w, 'p1', { t: 'playEvent', event: 'oneQuietNight', owner: 'p1' });
  assert.ok(armed.ok);
  if (armed.ok) assert.deepEqual(armed.state.removedFromGame, [ev('oneQuietNight')]);
});

test('hands are public: every viewer sees every hand and the stored event', () => {
  const g = calm(['contingencyPlanner', 'scientist']);
  who(g, 'p2').hand = [city('paris')];
  who(g, 'p1').stored = ev('airlift');
  for (const viewer of ['p1', 'p2', null]) {
    const v = viewFor(g, viewer);
    assert.deepEqual(v.players[1]!.hand, [city('paris')]);
    assert.deepEqual(v.players[0]!.stored, ev('airlift'));
  }
});
