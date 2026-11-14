import assert from 'node:assert/strict';
import { appendFile, readFile } from 'node:fs/promises';
import { inspect, smokeRoom } from './smoke-room.mjs';
import { deckSummary } from '../src/worker/game-data.mjs';

const entries = (await readFile(process.argv[2], 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
const deployment = entries.findLast((entry) => entry.type === 'deploy' && entry.worker_name === 'wits-and-wagers');
assert.ok(deployment, 'Wrangler did not report a deployment.');
const target = deployment.targets.find((value) => typeof value === 'string' && value.startsWith('https://'));
assert.ok(target, 'Wrangler did not report an HTTPS deployment URL.');
const base = new URL(target);
let error;
for (let attempt = 0; attempt < 6; attempt += 1) {
  try {
    const home = await fetch(base, { signal: AbortSignal.timeout(10_000) });
    assert.equal(home.status, 200);
    assert.match(await home.text(), /<title>Wits (?:&amp;|&) Wagers<\/title>/);
    assert.deepEqual(await inspect(base, '/api/deck'), deckSummary);
    error = null;
    break;
  } catch (reason) {
    error = reason;
    if (attempt < 5) await new Promise((resolve) => setTimeout(resolve, 4000));
  }
}
if (error) throw error;
await smokeRoom(base);
const result = 'Verified deployed multiplayer game at ' + base.href;
console.log(result);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, result + '\n');
