import test from 'node:test';
import assert from 'node:assert/strict';
import { legalActions } from '../../src/engine/api.ts';
import { actionsPerTurn, cardsToCure, handLimit, registerEvent, registerHooks, registerLegacyAction, registerRow, treatCount } from '../../src/engine/extensions.ts';
import type { LegacyActionDef } from '../../src/engine/extensions.ts';
import { act, calm, city, endTurnWith, ev, has, refuse, who } from './helpers.ts';

test('modifier queries fold rows contributed by upgrades, scars and relationships, then restore on dispose', () => {
  const g = calm(['scientist', 'medic']);
  assert.equal(handLimit(g, 'p1'), 7);
  assert.equal(actionsPerTurn(g, 'p1'), 4);
  assert.equal(cardsToCure(g, 'p1', 'blue'), 4);
  who(g, 'p1').scars = ['hobbled'];
  who(g, 'p1').upgrades = ['grizzled'];
  who(g, 'p1').relationships = [{ kind: 'friends', with: 'p2' }];
  const drop = [
    registerRow({ id: 'hobbled', handLimit: (v) => v - 1 }),
    registerRow({ id: 'grizzled', actionsPerTurn: (v) => v + 1, treatCount: (v) => v + 1 }),
    registerRow({ id: 'relationship:friends', cardsToCure: (v) => v - 1 }),
  ];
  assert.equal(handLimit(g, 'p1'), 6);
  assert.equal(handLimit(g, 'p2'), 7, 'rows apply only to the player who has the id');
  assert.equal(actionsPerTurn(g, 'p1'), 5);
  assert.equal(cardsToCure(g, 'p1', 'blue'), 3);
  assert.equal(treatCount(g, 'p1', 'atlanta', 'blue'), 2);
  drop.forEach((d) => d());
  assert.equal(handLimit(g, 'p1'), 7);
  assert.equal(actionsPerTurn(g, 'p1'), 4);
});

test('a modified hand limit drives the discard prompt with no engine change', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p1').scars = ['hobbled'];
  who(g, 'p1').hand = ['paris', 'london', 'madrid', 'essen', 'milan', 'tokyo'].map((c) => city(c as never));
  const drop = registerRow({ id: 'hobbled', handLimit: (v) => v - 1 });
  try {
    const after = endTurnWith(g, ['osaka', 'sydney']);
    assert.deepEqual(after.pending, { t: 'discardForLimit', player: 'p1' });
    assert.equal(who(after, 'p1').hand.length, 8);
  } finally {
    drop();
  }
});

test('a rule id unlocks its registered action; without the rule the action does not exist', () => {
  const def: LegacyActionDef = {
    id: 'quarantine',
    cost: () => 1,
    check: (g) => (g.cities.atlanta.cubes.blue === 0 ? null : 'not while cubes remain'),
    apply: (g) => {
      g.legacy = { funding: 9, panickedThisGame: [], scarredThisGame: [], lostCharacters: [] };
    },
    enumerate: () => [{ t: 'legacy', id: 'quarantine' }],
    label: () => 'Quarantine',
  };
  const drop = registerLegacyAction('quarantine', def);
  try {
    const plain = calm(['scientist', 'medic']);
    refuse(plain, 'p1', { t: 'legacy', id: 'quarantine' }, 'not available');
    assert.equal(has(plain, 'p1', (a) => a.t === 'legacy'), false);
    const unlocked = calm(['scientist', 'medic']);
    unlocked.rules = ['quarantine'];
    assert.ok(has(unlocked, 'p1', (a) => a.t === 'legacy'));
    const after = act(unlocked, 'p1', { t: 'legacy', id: 'quarantine' });
    assert.equal(after.legacy?.funding, 9);
    assert.equal(after.turn.actionsLeft, 3);
    unlocked.cities.atlanta.cubes.blue = 1;
    refuse(unlocked, 'p1', { t: 'legacy', id: 'quarantine' }, 'cubes remain');
  } finally {
    drop();
  }
});

test('hooks observe outbreaks, accepted actions and the end of the game', () => {
  const seen: string[] = [];
  const drop = registerHooks({
    onOutbreak: (_g, c, d) => void seen.push(`outbreak:${c}:${d}`),
    afterAction: (_g, actor, a) => void seen.push(`after:${actor}:${a.t}`),
    onGameEnd: (g) => void seen.push(`end:${g.endReason}`),
  });
  try {
    const g = calm(['scientist', 'medic']);
    g.outbreaks = 7;
    g.cities.paris.cubes.blue = 3;
    g.cubeSupply.blue = 21;
    endTurnWith(g, ['paris', 'sydney']);
  } finally {
    drop();
  }
  assert.deepEqual(seen, ['after:p1:endActions', 'outbreak:paris:blue', 'end:outbreaks']);
});

test('an unregistered event id is refused, and a registered one plugs in like a base event', () => {
  const g = calm(['scientist', 'medic']);
  who(g, 'p1').hand = [ev('remoteTreatment')];
  refuse(g, 'p1', { t: 'playEvent', event: 'remoteTreatment', owner: 'p1' }, 'not an event');
  const drop = registerEvent({
    id: 'remoteTreatment',
    label: 'Remote Treatment',
    playable: () => true,
    check: () => null,
    apply: (s) => void (s.cubeSupply.blue += 0),
    enumerate: () => [{}],
  });
  try {
    const after = act(g, 'p1', { t: 'playEvent', event: 'remoteTreatment', owner: 'p1' });
    assert.equal(who(after, 'p1').hand.length, 0);
    assert.deepEqual(after.playerDiscard.at(-1), ev('remoteTreatment'));
  } finally {
    drop();
  }
});

test('a tableRule pending blocks play until anyone confirms it', () => {
  const g = calm(['scientist', 'medic']);
  g.pending = { t: 'tableRule', ruleId: 'sabotage', prompt: 'Resolve sabotage at the table' };
  refuse(g, 'p1', { t: 'drive', to: 'chicago' });
  assert.deepEqual(legalActions(g, 'p2').map((o) => o.action.t), ['tableRuleDone']);
  const after = act(g, 'p2', { t: 'tableRuleDone' });
  assert.equal(after.pending, null);
});
