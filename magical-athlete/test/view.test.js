// What every seat sees of a racer's acquired powers: Mush's absorbed cards, Egg/Twin/Understudy's adopted card, Copy Cat's copy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { view } from '../src/engine.js';
import { game, reply, rig, racer } from './helpers.js';

const seen = (s, id) => s.players.map((p) => view(s, p.id).race.racers.find((r) => r.id === id));
const roll = (s, n) => { rig(s, n); reply(s, { o: 'roll' }); };

test('every seat sees the racers Mush has absorbed, in order', () => {
  const s = game(['mush', 'rerunner'], { deck: ['gunk', 'coach', 'hare'] });
  roll(s, 2); roll(s, 3); roll(s, 1);
  assert.deepEqual(racer(s, 'mush').extra, ['gunk', 'coach']);
  for (const r of seen(s, 'mush')) assert.deepEqual(r.extra, ['gunk', 'coach']);
});

test('every seat sees the racer Egg hatched into, not only Egg\'s owner', () => {
  const s = game(['egg', 'rerunner'], { deck: ['banana', 'coach', 'gunk'] });
  reply(s, 'coach');
  for (const r of seen(s, 'egg')) assert.equal(r.as, 'coach');
});

test('every seat sees whose card Twin and Understudy race with', () => {
  const t = game(['twin', 'rerunner'], { winners: ['gunk'] });
  reply(t, 'gunk');
  for (const r of seen(t, 'twin')) assert.equal(r.as, 'gunk');
  const u = game(['understudy', 'banana']);
  reply(u, u.race.prompt.opts.find((k) => u.race.racers[k].id === 'banana'));
  for (const r of seen(u, 'understudy')) assert.equal(r.as, 'banana');
});

test('every seat sees which racer Copy Cat is copying', () => {
  const s = game(['rerunner', 'copycat', 'gunk']);
  s.race.racers.r2.pos = 10; roll(s, 3);
  for (const r of seen(s, 'copycat')) assert.equal(r.copy, 'r2');
});
