import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { MountTable } from '../../src/client/shell/table.ts';
import type { mountTable } from '../../src/client/table/index.ts';

// tsc --noEmit fails here if the table's mountTable stops fitting the shell's seam.
type Fits = typeof mountTable extends MountTable ? true : false;
const fits: Fits = true;

test('mountTable fits the shell MountTable seam (checked by tsc)', () => {
  assert.equal(fits, true);
});
