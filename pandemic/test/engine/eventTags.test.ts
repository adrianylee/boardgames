import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DISEASES } from '../../src/data/map.ts';
import { BASE_EVENT_TAGS } from '../../src/engine/eventTags.ts';
import type { GameEvent, GameState } from '../../src/engine/types.ts';
import { playBotGame } from './bot.ts';
import { ALL, act, calm, city, endTurnWith, ev, pass, who } from './helpers.ts';

const TAGS = BASE_EVENT_TAGS as Record<string, readonly string[]>;
const doc = readFileSync(new URL('../../docs/engine-events.md', import.meta.url), 'utf8').split(/\r?\n## Tags\r?\n/)[1]!.split(/\r?\n## /)[0]!;

function checkShape(log: GameEvent[], label: string): void {
  for (const e of log) {
    assert.ok(e.tag, `${label}: event ${e.n} "${e.text}" has no tag`);
    const keys = TAGS[e.tag!];
    assert.ok(keys, `${label}: tag ${e.tag} is not in BASE_EVENT_TAGS`);
    for (const k of keys) assert.ok(e.data && k in e.data, `${label}: ${e.tag} event ${e.n} lacks data.${k}`);
  }
}

/** Rebuilds cubes, pawns and stations from the log alone. A UI that animates events ends where the engine ends. */
function replayFromLog(g: GameState) {
  const cubes = new Map<string, number>();
  const at = new Map<string, string>(g.players.map((p) => [p.id, 'atlanta']));
  const stations = new Set<string>(['atlanta']);
  const bump = (c: string, d: string, n: number) => cubes.set(`${c}:${d}`, (cubes.get(`${c}:${d}`) ?? 0) + n);
  for (const e of g.log) {
    const d = e.data ?? {};
    if (e.tag === 'cubes') bump(d.city as string, d.disease as string, d.n as number);
    if (e.tag === 'treat') bump(d.city as string, d.disease as string, -(d.n as number));
    if (e.tag === 'cubes' || e.tag === 'treat') assert.equal(cubes.get(`${d.city}:${d.disease}`), e.tag === 'cubes' ? d.total : d.remaining, `running total in event ${e.n}`);
    if (e.tag === 'move') {
      assert.equal(at.get(d.player as string), d.from, `move ${e.n} starts where the pawn was`);
      at.set(d.player as string, d.to as string);
    }
    if (e.tag === 'station') {
      if (d.removed) stations.delete(d.removed as string);
      stations.add(d.city as string);
    }
  }
  return { cubes, at, stations };
}

test('every base-game event carries a catalogued tag and its data keys, and the log alone rebuilds the board', { timeout: 300_000 }, () => {
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const { state } = playBotGame(700 + i, 2 + (i % 3), 4 + (i % 3), { check: false });
    checkShape(state.log, `seed ${700 + i}`);
    for (const e of state.log) seen.add(e.tag!);
    const { cubes, at, stations } = replayFromLog(state);
    for (const c of ALL) for (const d of DISEASES) assert.equal(cubes.get(`${c}:${d}`) ?? 0, state.cities[c].cubes[d], `seed ${700 + i}: ${c} ${d} from events`);
    for (const p of state.players) assert.equal(at.get(p.id), p.city, `seed ${700 + i}: pawn ${p.id} from events`);
    assert.deepEqual([...stations].sort(), ALL.filter((c) => state.cities[c].structures.researchStation.present).sort());
  }
  for (const tag of ['setup', 'turn', 'move', 'infect', 'cubes', 'outbreak', 'epidemic', 'draw', 'station', 'treat', 'lose']) assert.ok(seen.has(tag), `bot games produced ${tag}`);
});

test('docs/engine-events.md documents exactly the catalogued tags and their data keys', () => {
  const documented = new Set([...doc.matchAll(/^\| `([a-zA-Z]+)` \|/gm)].map((m) => m[1]!));
  assert.deepEqual([...documented].sort(), Object.keys(TAGS).sort());
  for (const [tag, keys] of Object.entries(TAGS)) {
    const row = doc.split('\n').find((l) => l.startsWith(`| \`${tag}\` |`))!;
    for (const k of keys) assert.ok(row.includes(`\`${k}\``), `doc row for ${tag} names ${k}`);
  }
});

test('an outbreak chain emits outbreaks in resolution order with their chain position and cause', () => {
  let g = calm(['scientist', 'researcher']);
  g.cities.baghdad.cubes.black = 3;
  g.cities.tehran.cubes.black = 3;
  const start = g.log.length;
  g = pass(endTurnWith(g, ['baghdad', 'london', 'paris']));
  const outs = g.log.slice(start).filter((e) => e.tag === 'outbreak').map((e) => e.data);
  assert.deepEqual(outs.slice(0, 2), [
    { city: 'baghdad', disease: 'black', count: 1, chain: 1, cause: null },
    { city: 'tehran', disease: 'black', count: 2, chain: 2, cause: 'baghdad' },
  ]);
  const spill = g.log.slice(start).find((e) => e.tag === 'cubes' && e.data!.city === 'istanbul');
  assert.deepEqual(spill?.data, { city: 'istanbul', disease: 'black', n: 1, total: 1, source: 'outbreak' });
});

test('an epidemic emits increase, infect (with its cubes) and intensify in that order', () => {
  let g = calm(['scientist', 'researcher']);
  g.infectionDeck = [...g.infectionDeck.filter((c) => c !== 'lima'), 'lima'];
  const start = g.log.length;
  g = pass(endTurnWith(g, ['london', 'paris'], [{ kind: 'epidemic', n: 9 }, city('moscow')]));
  const ep = g.log.slice(start).filter((e) => e.tag === 'epidemic' || (e.tag === 'cubes' && e.data!.source === 'epidemic'));
  assert.deepEqual(ep.map((e) => e.tag === 'epidemic' ? e.data!.step : `cubes:${e.data!.city}:${e.data!.n}`), ['increase', 'infect', 'cubes:lima:3', 'intensify']);
  assert.equal(g.log.slice(start).find((e) => e.tag === 'draw')?.data?.card && (g.log.slice(start).find((e) => e.tag === 'draw')!.data!.card as { kind: string }).kind, 'epidemic');
});

test('moves, stations, treats, cures and events carry who did what', () => {
  let g = calm(['dispatcher', 'operationsExpert']);
  g.players[0]!.hand = [city('chicago'), ev('airlift'), ev('governmentGrant')];
  g.cities.chicago.cubes.blue = 2;
  g = act(g, 'p1', { t: 'drive', to: 'chicago' });
  assert.deepEqual(g.log.at(-1)!.data, { player: 'p1', from: 'atlanta', to: 'chicago', via: 'drive', by: 'p1' });
  g = act(g, 'p1', { t: 'treat', disease: 'blue' });
  assert.deepEqual(g.log.at(-1)!.data, { player: 'p1', city: 'chicago', disease: 'blue', n: 1, remaining: 1, auto: false });
  g = act(g, 'p1', { t: 'playEvent', event: 'governmentGrant', owner: 'p1', args: { city: 'lima' } });
  assert.deepEqual(g.log.slice(-2).map((e) => [e.tag, e.data]), [['event', { event: 'governmentGrant', player: 'p1' }], ['station', { city: 'lima', removed: null, by: 'p1' }]]);
  g = act(g, 'p1', { t: 'playEvent', event: 'airlift', owner: 'p1', args: { pawn: 'p1', to: 'tokyo' } });
  assert.deepEqual(g.log.at(-1)!.data, { player: 'p1', from: 'chicago', to: 'tokyo', via: 'airlift', by: 'p1' });
  g = act(g, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'tokyo', mode: 'join' });
  g = act(g, 'p2', { t: 'respond', accept: true });
  assert.deepEqual(g.log.at(-1)!.data, { player: 'p2', from: 'atlanta', to: 'tokyo', via: 'dispatch', by: 'p1' });
  assert.equal(who(g, 'p2').city, 'tokyo');
});

test('a cure on a clean board emits cure then eradicate', () => {
  let g = calm(['scientist', 'researcher']);
  g.players[0]!.hand = ['chicago', 'london', 'paris', 'madrid'].map((c) => city(c as never));
  g = act(g, 'p1', { t: 'cure', disease: 'blue', cards: ['chicago', 'london', 'paris', 'madrid'] });
  assert.deepEqual(g.log.slice(-2).map((e) => [e.tag, e.data]), [
    ['cure', { player: 'p1', disease: 'blue', cards: ['chicago', 'london', 'paris', 'madrid'] }],
    ['eradicate', { disease: 'blue' }],
  ]);
});
