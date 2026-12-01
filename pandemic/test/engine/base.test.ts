import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createGame, epidemicsFor, viewFor } from '../../src/engine/base.ts';
import type { GameConfig, GameState } from '../../src/engine/types.ts';
import { act, calm, city, ev, who } from './helpers.ts';

/** Imports `entry` in a fresh Node process and returns every module URL it resolved, plus its export names. */
function probe(entry: string): { urls: string[]; exports: string[] } {
  const url = new URL(`../../src/engine/${entry}`, import.meta.url).href;
  const code = `
    import { registerHooks } from 'node:module';
    const urls = [];
    registerHooks({ resolve(spec, ctx, next) { const r = next(spec, ctx); urls.push(r.url); return r; } });
    const m = await import(${JSON.stringify(url)});
    console.log(JSON.stringify({ urls, exports: Object.keys(m) }));
  `;
  const out = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', code], { encoding: 'utf8' });
  assert.equal(out.status, 0, out.stderr);
  return JSON.parse(out.stdout.trim().split('\n').at(-1)!);
}

const players = [
  { id: 'a', name: 'A' },
  { id: 'b', name: 'B' },
];

test('base.ts exports the engine surface without loading any Legacy module', () => {
  const base = probe('base.ts');
  for (const name of ['createGame', 'reduce', 'legalActions', 'viewFor', 'epidemicsFor', 'BASE_EVENT_TAGS']) assert.ok(base.exports.includes(name), `base.ts exports ${name}`);
  assert.ok(base.urls.some((u) => u.endsWith('/src/engine/events.ts')), 'the probe sees the engine modules it loads');
  assert.deepEqual(base.urls.filter((u) => /\/legacy\//.test(u)), [], 'no module under a legacy folder was loaded');

  const full = probe('index.ts');
  assert.ok(full.urls.some((u) => u.includes('/src/engine/legacy/')), 'the full entry does load Legacy, so the probe can tell them apart');
});

test('a game without a seed is dealt at random; a seed replays exactly', () => {
  const deals = new Set<string>();
  for (let i = 0; i < 5; i++) {
    const g = createGame({ mode: 'base', players });
    deals.add(JSON.stringify([g.infectionDiscard, g.players.map((p) => p.hand)]));
  }
  assert.equal(deals.size, 5, 'five unseeded games, five different deals');
  const seeded = (): GameState => createGame({ mode: 'base', seed: 42, players });
  assert.deepEqual(seeded(), seeded());
  assert.throws(() => createGame({ mode: 'base', seed: 1.5, players }), /integer/);
});

test('difficulty picks 4, 5 or 6 epidemics, standard by default', () => {
  assert.deepEqual((['introductory', 'standard', 'heroic'] as const).map(epidemicsFor), [4, 5, 6]);
  const epidemicsIn = (g: GameState) => g.playerDeck.filter((c) => c.kind === 'epidemic').length;
  for (const difficulty of ['introductory', 'standard', 'heroic'] as const) {
    const g = createGame({ mode: 'base', difficulty, players });
    assert.equal(epidemicsIn(g), epidemicsFor(difficulty), difficulty);
    assert.equal(g.log[0]!.data!.epidemics, epidemicsFor(difficulty));
  }
  assert.equal(epidemicsIn(createGame({ mode: 'base', players })), 5);
  assert.equal(epidemicsIn(createGame({ mode: 'base', epidemics: 6, players })), 6);
  assert.throws(() => createGame({ mode: 'base', difficulty: 'heroic', epidemics: 4, players }), /heroic uses 6/);
  assert.throws(() => createGame({ mode: 'base', difficulty: 'nightmare' as never, players }), /unknown difficulty/);
});

test('the view counts every pile and the epidemics left, and lists both discards oldest first', () => {
  const g = createGame({ mode: 'base', seed: 7, difficulty: 'heroic', players, firstPlayer: 'seat' } as GameConfig);
  const v = viewFor(g, 'a');
  assert.deepEqual(v.deck, { playerDeck: g.playerDeck.length, playerDiscard: 0, infectionDeck: 39, infectionDiscard: 9, epidemicsTotal: 6, epidemicsLeft: 6 });
  assert.deepEqual(v.supplyLimit, { blue: 24, yellow: 24, black: 24, red: 24 });
  assert.deepEqual(v.infectionDiscard, g.infectionDiscard, 'setup infections in flip order');

  const s = calm(['scientist', 'medic']);
  s.playerDeck = [{ kind: 'epidemic', n: 1 }, { kind: 'epidemic', n: 2 }, ...s.playerDeck];
  who(s, 'p1').hand = [city('chicago'), city('tokyo'), ev('oneQuietNight')];
  let t = act(s, 'p1', { t: 'directFlight', to: 'chicago' });
  t = act(t, 'p1', { t: 'playEvent', event: 'oneQuietNight', owner: 'p1' });
  t = act(t, 'p1', { t: 'directFlight', to: 'tokyo' });
  const tv = viewFor(t, null);
  assert.deepEqual(tv.playerDiscard, [city('chicago'), ev('oneQuietNight'), city('tokyo')], 'top of the pile is last');
  assert.deepEqual([tv.deck.epidemicsTotal, tv.deck.epidemicsLeft], [3, 3]);
  const drawn = act(t, 'p1', { t: 'endActions' });
  const dv = viewFor(drawn, null);
  assert.deepEqual([dv.deck.epidemicsTotal, dv.deck.epidemicsLeft], [3, 1], 'two epidemics drawn and removed');
  assert.equal(dv.deck.infectionDiscard, drawn.infectionDiscard.length);
});

test('the view never reveals deck order', () => {
  const g = calm(['scientist', 'medic']);
  const shuffled = structuredClone(g);
  shuffled.playerDeck.reverse();
  shuffled.infectionDeck.reverse();
  for (const viewer of ['p1', 'p2', null]) assert.deepEqual(viewFor(shuffled, viewer), viewFor(g, viewer));
  const v = viewFor(g, 'p1') as unknown as Record<string, unknown>;
  assert.equal('playerDeck' in v || 'infectionDeck' in v || 'rng' in v, false);
});
