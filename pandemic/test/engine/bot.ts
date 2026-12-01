import { createGame, legalActions, reduce, viewFor } from '../../src/engine/api.ts';
import type { Action, ActionOption, GameState } from '../../src/engine/types.ts';
import type { CityId } from '../../src/data/map.ts';
import { CITY_BY_ID, DISEASES, NEIGHBORS } from '../../src/data/map.ts';
import { ALL, invariants } from './helpers.ts';

export function botRng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WEIGHT: Record<string, number> = {
  cure: 60, treat: 12, share: 4, buildStation: 3, drive: 7, directFlight: 5, charterFlight: 2, shuttleFlight: 4,
  dispatcherMove: 3, opsMove: 3, contingencyTake: 4, endActions: 1.5, playEvent: 1.2, discard: 1, proceed: 1, tableRuleDone: 1,
};

function pickGroup(options: ActionOption[], rnd: () => number): ActionOption | undefined {
  const groups = new Map<string, ActionOption[]>();
  for (const o of options) {
    const a = o.action;
    const key = a.t === 'playEvent' ? `playEvent:${a.event}` : a.t === 'respond' ? `respond:${a.accept}` : a.t;
    groups.set(key, [...(groups.get(key) ?? []), o]);
  }
  let total = 0;
  const weighted = [...groups].map(([key, list]) => {
    const base = key.startsWith('respond') ? (key.endsWith('true') ? 7 : 3) : (WEIGHT[key.split(':')[0]!] ?? 1);
    total += base;
    return { list, w: base };
  });
  let r = rnd() * total;
  for (const g of weighted) {
    r -= g.w;
    if (r <= 0) return g.list[Math.floor(rnd() * g.list.length)];
  }
  return weighted.at(-1)?.list[0];
}

/** Drive one step toward the nearest city that still has cubes, preferring heavier cities. */
function seekCubes(g: GameState, mine: ActionOption[]): ActionOption | undefined {
  const p = g.players.find((q) => q.id === g.turn.player)!;
  const dist = new Map<CityId, number>([[p.city, 0]]);
  const queue: CityId[] = [p.city];
  let target: CityId | undefined;
  for (let i = 0; i < queue.length && !target; i++) {
    const c = queue[i]!;
    for (const n of NEIGHBORS[c]) {
      if (dist.has(n)) continue;
      dist.set(n, dist.get(c)! + 1);
      queue.push(n);
      if (Object.values(g.cities[n].cubes).some((x) => x > 0)) {
        target = n;
        break;
      }
    }
  }
  if (!target) return undefined;
  let step: CityId = target;
  while (dist.get(step)! > 1) step = NEIGHBORS[step].find((n) => dist.get(n) === dist.get(step)! - 1)!;
  return mine.find((o) => o.action.t === 'drive' && o.action.to === step);
}

/** A competent-but-random heuristic: cure when able, treat when cubes are present, otherwise fall through to the weighted random pick. */
function heuristic(g: GameState, all: Array<{ actor: string; o: ActionOption }>, rnd: () => number): ActionOption | undefined {
  if (g.pending) return undefined;
  const mine = all.filter((x) => x.actor === g.turn.player).map((x) => x.o);
  const firstOf = (t: string) => mine.filter((o) => o.action.t === t);
  const cures = firstOf('cure');
  if (cures.length) return cures[Math.floor(rnd() * cures.length)];
  const treats = firstOf('treat');
  if (treats.length && rnd() < 0.95) return treats[Math.floor(rnd() * treats.length)];
  const seek = seekCubes(g, mine);
  if (seek && rnd() < 0.8) return seek;
  const station = (c: CityId) => g.cities[c].structures.researchStation.present;
  const p = g.players.find((q) => q.id === g.turn.player)!;
  const colour: Record<string, number> = {};
  for (const c of p.hand) if (c.kind === 'city') colour[CITY_BY_ID[c.city].color] = (colour[CITY_BY_ID[c.city].color] ?? 0) + 1;
  if (Object.values(colour).some((n) => n >= 4) && rnd() < 0.7) {
    const toStation = mine.filter((o) => (o.action.t === 'shuttleFlight' || o.action.t === 'directFlight' || o.action.t === 'charterFlight' || o.action.t === 'drive') && station((o.action as { to: CityId }).to));
    if (toStation.length) return toStation[Math.floor(rnd() * toStation.length)];
  }
  const builds = firstOf('buildStation');
  if (builds.length && rnd() < 0.15) return builds[0];
  return undefined;
}

export interface BotResult {
  state: GameState;
  steps: number;
  actions: Array<{ actor: string; action: Action }>;
}

export function playBotGame(seed: number, players: number, epidemics: number, opts: { check?: boolean; maxSteps?: number; easy?: boolean } = {}): BotResult {
  const check = opts.check ?? true;
  const smart = seed % 3 !== 0;
  const rnd = botRng(seed * 7919 + 13);
  const g0 = createGame({
    mode: 'base',
    seed,
    epidemics,
    players: Array.from({ length: players }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}` })),
  });
  let g = g0;
  if (opts.easy) {
    for (const c of ALL) for (const d of DISEASES) { g.cubeSupply[d] += g.cities[c].cubes[d]; g.cities[c].cubes[d] = 0; }
    g.cures.blue = 'cured';
    g.cures.yellow = 'cured';
    g.cures.black = 'cured';
  }
  const actions: BotResult['actions'] = [];
  let steps = 0;
  for (; steps < (opts.maxSteps ?? 6000) && g.status === 'playing'; steps++) {
    const all = g.players.flatMap((p) => legalActions(g, p.id).map((o) => ({ actor: p.id, o })));
    if (all.length === 0) throw new Error(`seed ${seed}: playing but nobody can act (pending ${JSON.stringify(g.pending)} phase ${g.turn.phase})`);
    let chosen: { actor: string; action: Action };
    const picked = (smart ? heuristic(g, all, rnd) : undefined) ?? pickGroup(all.map((x) => x.o), rnd)!;
    const owner = all.find((x) => x.o === picked)!.actor;
    chosen = { actor: owner, action: picked.action };
    if (picked.action.t === 'forecastOrder' && g.pending?.t === 'forecast') {
      const order = [...g.pending.cards].sort(() => rnd() - 0.5);
      chosen = { actor: owner, action: { t: 'forecastOrder', order } };
    }
    const snapshot = check && steps % 20 === 0 ? JSON.stringify(g) : null;
    const res = reduce(g, chosen.actor, chosen.action);
    if (!res.ok) throw new Error(`seed ${seed} step ${steps}: legal action refused (${res.error}): ${JSON.stringify(chosen)}`);
    if (snapshot !== null && JSON.stringify(g) !== snapshot) throw new Error(`seed ${seed} step ${steps}: reduce mutated its input`);
    actions.push(chosen);
    g = res.state;
    if (check) {
      const bad = invariants(g);
      if (bad.length) throw new Error(`seed ${seed} step ${steps}: ${bad.join('; ')} after ${JSON.stringify(chosen)}`);
      if (steps % 15 === 0) {
        const v = viewFor(g, chosen.actor) as unknown as Record<string, unknown>;
        if ('playerDeck' in v || 'infectionDeck' in v || 'rng' in v) throw new Error('view leaks hidden deck state');
      }
    }
  }
  return { state: g, steps, actions };
}
