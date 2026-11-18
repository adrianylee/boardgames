import assert from 'node:assert/strict';
import test from 'node:test';
import { finaleTimeline } from '../src/client/city3d/finale.ts';

test('finale: one missile per loser, each rising only after the previous one lands, then the pull back', () => {
  for (const losers of [1, 2, 3, 4]) {
    const { strikes, zoomAt, end } = finaleTimeline(losers);
    assert.equal(strikes.length, losers);
    strikes.forEach((strike, index) => {
      assert.ok(strike.spawnAt < strike.launchAt && strike.launchAt < strike.impactAt, `missile ${index + 1} spawns, fires, then lands`);
      if (index) assert.ok(strike.spawnAt > strikes[index - 1].impactAt, `missile ${index + 1} rises after missile ${index} lands`);
    });
    assert.ok(zoomAt > strikes.at(-1).impactAt && end > zoomAt, 'the camera pulls back after the last impact');
  }
});
