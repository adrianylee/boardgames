import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3 } from 'three';
import { CARDS } from '../src/game/catalog.ts';
import { FOOTPRINT } from '../src/client/city3d/layout.ts';
import { MODELS, MODEL_SCALE } from '../src/client/city3d/models.ts';

test('city models: every card in the catalog has a model that fits its lot', () => {
  assert.deepEqual(Object.keys(MODELS).sort(), Object.keys(CARDS).sort());
  for (const card of Object.values(CARDS)) {
    const box = new Box3().setFromObject(MODELS[card.id](1));
    const kind = card.row === 'landmarks' ? 'landmark' : 'establishment';
    const reach = FOOTPRINT[kind];
    const widest = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) * MODEL_SCALE[kind];
    assert.ok(widest <= reach, `${card.id} reaches ${widest.toFixed(2)}, past its ${reach} lot`);
    assert.ok(box.min.y >= -.001 && box.max.y > .2, `${card.id} stands on the ground`);
  }
});
