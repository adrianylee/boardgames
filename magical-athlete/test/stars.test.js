// Bonus stars: random +1 squares, as many a race as each board calls for (BOARDS[id].stars).
import test from 'node:test';
import assert from 'node:assert/strict';
import { view, createRoom, join, act, perRace } from '../src/engine.js';
import { layout, mulberry32, FIN, MARKERS, BOARD_IDS } from '../src/boards.js';

// How many stars a race may have on each board.
const STARS = { mildMile: [0], wildWilds: [2, 3], twistyTwirl: [2, 3], whirlyWorld: [2, 3], bouncyBoulevard: [0], muddyMadness: [2], crumblingCanyon: [2], diceyDunes: [2], griefingGauntlet: [1], magneticMeadows: [2, 3] };
import { game, reply, rig } from './helpers.js';

test('Mild Mile and Bouncy Boulevard never have stars; every other board gets its own count on plain squares, never side by side', () => {
  for (const board of BOARD_IDS) {
    const counts = new Set();
    for (let seed = 1; seed <= 400; seed++) {
      const { specials, stars } = layout(board, mulberry32(seed)), cells = stars.map((s) => s.i);
      counts.add(cells.length);

      for (const i of cells) {
        assert.ok(i > 0 && i < FIN, `${board} seed ${seed}: star ${i} off the start and finish`);
        assert.ok(!MARKERS.includes(i), `${board} seed ${seed}: star ${i} not on a marker or the twist square`);
        assert.ok(!specials.some((s) => s.i === i), `${board} seed ${seed}: star ${i} not on a special square`);
      }
      assert.ok(cells.every((c, k) => k === 0 || c - cells[k - 1] >= 2), `${board} seed ${seed}: stars apart ${cells}`);
      assert.ok(stars.every((s) => s.by === null), 'stars start untaken');
    }
    assert.deepEqual([...counts].sort(), STARS[board], board);
  }
});

test('the race lays out the same stars the map preview showed before the picks', () => {
  const s = createRoom('STAR', 'P0', 'p0', 11); join(s, 'P1', 'p1');
  act(s, 'p0', { type: 'opts', boards: ['wildWilds', 'twistyTwirl', 'whirlyWorld', 'mildMile'] }); act(s, 'p0', { type: 'start' });
  while (s.phase === 'draft') act(s, s.players[s.draft.order[s.draft.at]].id, { type: 'draft', card: s.draft.line[0] });
  const preview = view(s, 'p1').upcoming;
  assert.ok(preview.stars.length >= 2);
  s.players.forEach((p) => act(s, p.id, { type: 'pick', ids: p.hand.slice(0, perRace(s)) }));
  assert.deepEqual(s.race.stars, preview.stars); assert.deepEqual(s.race.specials, preview.specials);
});

test('the first racer to stop on a star scores 1 point, once, and every seat sees it go', () => {
  const s = game(['rerunner', 'rerunner'], { board: 'wildWilds' });
  s.race.specials = []; s.race.stars = [{ i: 3, by: null }, { i: 7, by: null }];
  rig(s, 3); reply(s, { o: 'roll' });
  assert.deepEqual(s.players.map((p) => p.points), [1, 0], 'r0 stopped on the star');
  assert.ok(s.log.some((l) => l.includes('grabs the star on space 3')), 'logged');
  rig(s, 3); reply(s, { o: 'roll' });
  assert.deepEqual(s.players.map((p) => p.points), [1, 0], 'the star is used up');
  rig(s, 5); reply(s, { o: 'roll' });
  assert.equal(s.race.racers.r0.pos, 8);
  assert.deepEqual(s.players.map((p) => p.points), [1, 0], 'passing over a star scores nothing');
  for (const p of s.players) assert.deepEqual(view(s, p.id).race.stars, [{ i: 3, by: 'r0' }, { i: 7, by: null }]);
});
