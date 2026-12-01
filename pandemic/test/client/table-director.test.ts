import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, legalActions, reduce } from '../../src/engine/base.ts';
import type { GameEvent, GameState } from '../../src/engine/types.ts';
import { EPIDEMIC_STEP_MS, createRunner, heldBack, planTimeline, totalMs } from '../../src/client/table/director.ts';
import type { TimelineItem } from '../../src/client/table/director.ts';

let n = 0;
const ev = (tag: string, data: Record<string, unknown>): GameEvent => ({ n: n++, text: tag, tag, data });

const epidemic = (city: string, rateIndex: number, cubes: number): GameEvent[] => [
  ev('draw', { player: 'p0', card: { kind: 'epidemic', n: 1 } }),
  ev('epidemic', { step: 'increase', rate: 3, rateIndex }),
  ev('epidemic', { step: 'infect', city, disease: 'red' }),
  ev('cubes', { city, disease: 'red', n: cubes, total: cubes, source: 'epidemic' }),
  ev('epidemic', { step: 'intensify', cards: 9 }),
];

test('each epidemic step is its own 5 second stage, in Increase, Infect, Intensify order', () => {
  const items = planTimeline(epidemic('hongKong', 3, 3));
  const steps = items.filter((i) => i.k === 'epidemic');
  assert.deepEqual(steps.map((s) => (s.k === 'epidemic' ? s.step : '')), ['increase', 'infect', 'intensify']);
  assert.ok(steps.every((s) => s.ms === EPIDEMIC_STEP_MS));
  assert.equal(EPIDEMIC_STEP_MS, 5000);
});

test('the epidemic infect stage lands its three cubes, so they stay hidden until it plays', () => {
  const items = planTimeline(epidemic('hongKong', 3, 3));
  const infect = items.find((i) => i.k === 'epidemic' && i.step === 'infect')!;
  assert.deepEqual(infect.cubes, [{ city: 'hongKong', disease: 'red', n: 3 }]);
  const start = items.indexOf(infect);
  assert.deepEqual(heldBack(items.slice(start)).cubes.get('hongKong'), { red: 3 });
  assert.equal(heldBack(items.slice(start + 1)).cubes.has('hongKong'), false);
});

test('two epidemics in one draw play twice, numbered 1 of 2 and 2 of 2', () => {
  const items = planTimeline([...epidemic('hongKong', 3, 3), ...epidemic('lima', 4, 3)]);
  const steps = items.filter((i): i is Extract<TimelineItem, { k: 'epidemic' }> => i.k === 'epidemic');
  assert.equal(steps.length, 6);
  assert.deepEqual(steps.map((s) => `${s.ordinal}/${s.of}`), ['1/2', '1/2', '1/2', '2/2', '2/2', '2/2']);
  assert.ok(totalMs(items) >= 6 * 5000);
});

test('the infection rate marker shows the old rate until the Increase stage starts', () => {
  const items = planTimeline(epidemic('hongKong', 3, 3));
  const inc = items.findIndex((i) => i.k === 'epidemic' && i.step === 'increase');
  assert.equal(heldBack(items.slice(inc)).rateIndex, 2);
  assert.equal(heldBack(items.slice(inc + 1)).rateIndex, null);
});

test('an outbreak chain plays in resolution order and each spread cube lands on its own beat', () => {
  const items = planTimeline([
    ev('infect', { city: 'bangkok', disease: 'red', source: 'infect' }),
    ev('outbreak', { city: 'bangkok', disease: 'red', count: 3, chain: 1, cause: null }),
    ev('cubes', { city: 'hongKong', disease: 'red', n: 1, total: 3, source: 'outbreak' }),
    ev('outbreak', { city: 'hongKong', disease: 'red', count: 4, chain: 2, cause: 'bangkok' }),
    ev('cubes', { city: 'shanghai', disease: 'red', n: 1, total: 1, source: 'outbreak' }),
  ]);
  assert.deepEqual(items.map((i) => i.k), ['infect', 'outbreak', 'spread', 'outbreak', 'spread']);
  const outbreaks = items.filter((i): i is Extract<TimelineItem, { k: 'outbreak' }> => i.k === 'outbreak');
  assert.deepEqual(outbreaks.map((o) => [o.city, o.count, o.cause]), [['bangkok', 3, null], ['hongKong', 4, 'bangkok']]);
  const spreads = items.filter((i): i is Extract<TimelineItem, { k: 'spread' }> => i.k === 'spread');
  assert.deepEqual(spreads.map((s) => s.from), ['bangkok', 'hongKong']);
  assert.equal(heldBack(items).outbreaks, 2);
  assert.equal(heldBack(items.slice(2)).outbreaks, 1);
});

test('moves split into drives and teleports; flights and airlifts teleport', () => {
  const items = planTimeline([
    ev('move', { player: 'p0', from: 'atlanta', to: 'chicago', via: 'drive', by: 'p0' }),
    ev('move', { player: 'p0', from: 'chicago', to: 'tokyo', via: 'charterFlight', by: 'p0' }),
    ev('event', { event: 'airlift', player: 'p1' }),
    ev('move', { player: 'p0', from: 'tokyo', to: 'lima', via: 'airlift', by: 'p1' }),
  ]);
  const moves = items.filter((i): i is Extract<TimelineItem, { k: 'move' }> => i.k === 'move');
  assert.deepEqual(moves.map((m) => [m.teleport, m.arc]), [[false, 'drive'], [true, 'charter'], [true, 'airlift']]);
  assert.ok(moves[1]!.ms > moves[0]!.ms);
});

test('cure and eradicate markers stay at their old state until their stage starts', () => {
  const items = planTimeline([ev('cure', { player: 'p0', disease: 'blue', cards: [] }), ev('eradicate', { disease: 'blue' })]);
  assert.deepEqual(heldBack(items).cures, { blue: 'uncured' });
  assert.deepEqual(heldBack(items.slice(1)).cures, { blue: 'cured' });
  assert.ok(items[1]!.ms > items[0]!.ms, 'eradicate is the bigger burst');
});

test('a loss ends the timeline with the reason', () => {
  const items = planTimeline([ev('outbreak', { city: 'lima', disease: 'yellow', count: 8, chain: 1, cause: null }), ev('lose', { reason: 'outbreaks' })]);
  const end = items.at(-1)!;
  assert.equal(end.k, 'end');
  assert.ok(end.k === 'end' && end.result === 'lost' && end.reason === 'outbreaks');
  assert.equal(heldBack(items).ending, true, 'the game reads as in progress until the end stage plays');
  assert.equal(heldBack(items.slice(-1)).ending, true);
  assert.equal(heldBack([]).ending, false);
});

test('cubes still to land are counted back into the supply', () => {
  const items = planTimeline(epidemic('hongKong', 3, 3));
  assert.deepEqual(heldBack(items).supply, { red: 3 });
  assert.deepEqual(heldBack(items.slice(-1)).supply, {});
});

test('setup infections are not replayed', () => {
  const items = planTimeline([
    ev('infect', { city: 'lima', disease: 'yellow', source: 'setup' }),
    ev('cubes', { city: 'lima', disease: 'yellow', n: 3, total: 3, source: 'setup' }),
  ]);
  assert.deepEqual(items, []);
});

test('real engine events: every epidemic a bot hits plans to three 5 s stages that land the epidemic cubes', () => {
  let g: GameState = createGame({ mode: 'base', seed: 7, epidemics: 6, players: [{ id: 'p0', name: 'A' }, { id: 'p1', name: 'B' }] });
  let seen = 0;
  const steps: string[] = [];
  for (let step = 0; step < 3000 && g.status === 'playing' && seen < 3; step++) {
    const actor = g.pending && 'player' in g.pending ? g.pending.player : g.pending?.t === 'consent' ? g.pending.responder : g.turn.player;
    const opts = legalActions(g, actor).filter((o) => o.action.t !== 'playEvent');
    const pick = opts.find((o) => o.action.t === 'endActions') ?? opts[0];
    if (!pick) break;
    const r = reduce(g, actor, pick.action);
    assert.ok(r.ok);
    g = r.state;
    const items = planTimeline(r.events);
    const eps = items.filter((i) => i.k === 'epidemic');
    if (!eps.length) continue;
    seen++;
    for (const i of eps) if (i.k === 'epidemic') steps.push(i.step);
    assert.ok(eps.every((i) => i.ms === 5000));
    const placed = r.events.filter((e) => e.tag === 'cubes' && e.data?.source === 'epidemic').reduce((s, e) => s + Number(e.data?.n), 0);
    const landed = items.filter((i) => i.k === 'epidemic').flatMap((i) => i.cubes).reduce((s, c) => s + c.n, 0);
    assert.equal(landed, placed);
  }
  assert.ok(seen > 0, 'the bot reached an epidemic');
  const order = ['increase', 'infect', 'intensify'];
  assert.deepEqual(steps, steps.map((_, i) => order[i % 3]), 'epidemic stages play in order even when an event window splits them');
});

test('runner: busy while playing, skip drops the rest and stops effects', async () => {
  const played: string[] = [];
  let stops = 0;
  const waits: Array<() => void> = [];
  const r = createRunner({
    play: (i) => played.push(i.k),
    stop: () => stops++,
    onChange: () => {},
    sleep: (_ms, signal) => new Promise<void>((res) => {
      waits.push(res);
      signal.addEventListener('abort', () => res(), { once: true });
    }),
  });
  r.enqueue(planTimeline(epidemic('hongKong', 3, 3)));
  assert.equal(r.busy, true);
  assert.deepEqual(played, ['draw']);
  waits.shift()!();
  await new Promise((res) => setTimeout(res, 0));
  assert.deepEqual(played, ['draw', 'epidemic']);
  r.skip();
  await new Promise((res) => setTimeout(res, 0));
  assert.equal(r.busy, false);
  assert.equal(stops, 1);
  assert.deepEqual(played, ['draw', 'epidemic']);
  assert.equal(r.remaining().length, 0);
});
