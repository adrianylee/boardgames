import { DISEASES, EDGES, NEIGHBORS } from '../../src/data/map.ts';
import type { CityId } from '../../src/data/map.ts';
import { createGame, legalActions, reduce, viewFor } from '../../src/engine/api.ts';
import type { LegacyOverlayExt, LegacyRuntime } from '../../src/engine/legacy/index.ts';
import { LEGACY_ROLES } from '../../src/engine/types.ts';
import type { Action, ActionOption, GameState, SeatSpec, StructureSlot } from '../../src/engine/types.ts';
import { EVENT_IDS, MUTATION_IDS, RELATIONSHIP_KINDS, RULE_IDS, SCAR_IDS, UPGRADE_IDS } from '../../src/legacy/ids.ts';
import type { EventId } from '../../src/legacy/ids.ts';
import { botRng } from '../engine/bot.ts';
import { ALL, invariants } from '../engine/helpers.ts';

type Rnd = () => number;
const pick = <T>(rnd: Rnd, xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
const some = <T>(rnd: Rnd, xs: readonly T[], max: number): T[] => {
  const pool = [...xs];
  const out: T[] = [];
  const n = Math.floor(rnd() * (max + 1));
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]!);
  return out;
};
const slot = (present: boolean, permanent = present): StructureSlot => ({ present, permanent, destroyedSticker: false });
const UNFUNDED: EventId[] = ['grassrootsProgram', 'trendingDataExperimentalProgram', 'airStrike', 'tacticalCentersNowOnline', 'nuclearOption'];
const FUNDED = EVENT_IDS.filter((e) => !UNFUNDED.includes(e));

/** A random but rules-shaped overlay: 2-4 characters with scars, upgrades and relationships, panic, stickers and rules. */
export function randomOverlay(rnd: Rnd, players: number): LegacyOverlayExt {
  const roles = some(rnd, LEGACY_ROLES, LEGACY_ROLES.length).slice(0, players);
  while (roles.length < players) roles.push(...LEGACY_ROLES.filter((r) => !roles.includes(r)).slice(0, players - roles.length));
  const seats: SeatSpec[] = roles.map((role, i) => ({
    playerId: `p${i + 1}`, name: `P${i + 1}`, role,
    scars: some(rnd, SCAR_IDS, 2),
    upgrades: some(rnd, UPGRADE_IDS, role === 'generalist' ? 4 : 2),
    relationships: [],
  }));
  for (let i = 0; i < seats.length; i++) {
    for (let j = i + 1; j < seats.length; j++) {
      if (rnd() < 0.35) {
        const kind = pick(rnd, RELATIONSHIP_KINDS);
        seats[i]!.relationships.push({ kind, with: seats[j]!.playerId });
        seats[j]!.relationships.push({ kind, with: seats[i]!.playerId });
      }
    }
  }
  const cities: LegacyOverlayExt['cities'] = {};
  const stations = ['atlanta', ...some(rnd, ALL.filter((c) => c !== 'atlanta'), 2)] as CityId[];
  for (const c of some(rnd, ALL, 14)) cities[c] = { panic: (1 + Math.floor(rnd() * 5)) as 1 | 2 | 3 | 4 | 5 };
  for (const c of ALL) {
    const rioting = (cities[c]?.panic ?? 0) >= 2;
    const station = stations.includes(c) && !rioting;
    const base = rnd() < 0.04;
    const factory = rnd() < 0.02;
    if (c === 'atlanta' || station || base || factory) {
      cities[c] = { ...cities[c], structures: { researchStation: slot(station), militaryBase: slot(base), vaccineFactory: slot(factory) } };
    }
  }
  const diseases = Object.fromEntries(DISEASES.map((d) => [d, { mutations: some(rnd, MUTATION_IDS, 1), coda: null }])) as LegacyOverlayExt['diseases'];
  if (rnd() < 0.3) diseases[pick(rnd, DISEASES)].coda = pick(rnd, ['coda403a', 'coda403b', 'coda403c', 'coda403d'] as const);
  const funding = Math.floor(rnd() * 7);
  const unfundedEvents: LegacyOverlayExt['unfundedEvents'] = {};
  for (const c of some(rnd, ALL, 3)) unfundedEvents[c] = pick(rnd, UNFUNDED);
  return {
    rules: ['panicLevels', 'scars', ...some(rnd, RULE_IDS.filter((r) => r !== 'panicLevels' && r !== 'scars'), 6)],
    funding,
    seats,
    cities,
    diseases,
    fundedEvents: some(rnd, FUNDED, funding).slice(0, funding),
    unfundedEvents,
    equipment: {},
    permanentRoadblocks: some(rnd, EDGES, 3).map(([a, b]) => [a, b] as [CityId, CityId]),
    timeTicksOn: rnd() < 0.2 ? Math.floor(rnd() * 6) : 0,
    ...(rnd() < 0.5 ? { month: 1 + Math.floor(rnd() * 12) } : {}),
    ...(rnd() < 0.5 ? { scarPool: Object.fromEntries(SCAR_IDS.map((s) => [s, Math.floor(rnd() * 2)])) } : {}),
  };
}

const WEIGHT: Record<string, number> = {
  cure: 60, treat: 12, share: 4, buildStation: 3, drive: 7, directFlight: 4, charterFlight: 1, shuttleFlight: 4,
  dispatcherMove: 2, endActions: 1.5, playEvent: 1, discard: 1, proceed: 1, tableRuleDone: 1, respond: 4,
};
const LEGACY_WEIGHT: Record<string, number> = { choose: 4, cureMutated: 60, treatAdjacent: 10, declareObjectives: 0.02, selfSacrifice: 0.3, playUnfunded: 0.5 };

function weightOf(o: ActionOption): number {
  const a = o.action;
  return a.t === 'legacy' ? (LEGACY_WEIGHT[a.id] ?? 1) : (WEIGHT[a.t] ?? 1);
}

function choosePick(options: ActionOption[], rnd: Rnd): ActionOption {
  const groups = new Map<string, ActionOption[]>();
  for (const o of options) {
    const a = o.action;
    const key = a.t === 'legacy' ? `legacy:${a.id}` : a.t === 'playEvent' ? `playEvent:${a.event}` : a.t;
    groups.set(key, [...(groups.get(key) ?? []), o]);
  }
  const weighted = [...groups.values()].map((list) => ({ list, w: weightOf(list[0]!) }));
  let r = rnd() * weighted.reduce((n, x) => n + x.w, 0);
  for (const x of weighted) {
    r -= x.w;
    if (r <= 0) return pick(rnd, x.list);
  }
  return pick(rnd, weighted.at(-1)!.list);
}

/** Cure or treat when possible, otherwise drive one step toward the nearest cubes. Undefined leaves it to the weighted pick. */
function heuristic(g: GameState, all: Array<{ actor: string; o: ActionOption }>, rnd: Rnd): ActionOption | undefined {
  if (g.pending) return undefined;
  const mine = all.filter((x) => x.actor === g.turn.player).map((x) => x.o);
  const of = (pred: (a: Action) => boolean) => mine.filter((o) => pred(o.action));
  const cures = of((a) => a.t === 'cure' || (a.t === 'legacy' && a.id === 'cureMutated'));
  if (cures.length) return pick(rnd, cures);
  const treats = of((a) => a.t === 'treat' || (a.t === 'legacy' && a.id === 'treatAdjacent'));
  if (treats.length && rnd() < 0.9) return pick(rnd, treats);
  const p = g.players.find((q) => q.id === g.turn.player)!;
  const dist = new Map<CityId, number>([[p.city, 0]]);
  const queue: CityId[] = [p.city];
  let target: CityId | undefined;
  for (let i = 0; i < queue.length && !target; i++) {
    for (const n of NEIGHBORS[queue[i]!]) {
      if (dist.has(n)) continue;
      dist.set(n, dist.get(queue[i]!)! + 1);
      queue.push(n);
      if (DISEASES.some((d) => g.cities[n].cubes[d] > 0)) {
        target = n;
        break;
      }
    }
  }
  if (!target || rnd() > 0.8) return undefined;
  let step: CityId = target;
  while (dist.get(step)! > 1) step = NEIGHBORS[step].find((n) => dist.get(n) === dist.get(step)! - 1)!;
  return mine.find((o) => o.action.t === 'drive' && o.action.to === step);
}

export const rtOf = (g: GameState) => g.legacy as unknown as NonNullable<GameState['legacy']> & LegacyRuntime;

/** Every invariant a legacy game must keep, on top of the base ones. */
export function legacyInvariants(g: GameState, start: GameState): string[] {
  const bad = invariants(g);
  const rt = rtOf(g);
  for (const c of ALL) {
    const lvl = rt.panicLevels[c] ?? 0;
    if (!Number.isInteger(lvl) || lvl < 0 || lvl > 5) bad.push(`${c} panic ${lvl}`);
    const before = rtOf(start).panicLevels[c] ?? 0;
    const rises = g.legacy!.panickedThisGame.filter((x) => x === c).length;
    if (before + rises !== lvl) bad.push(`${c} panic ${before} + ${rises} rises != ${lvl}`);
    const figures = g.cities[c].legacy!.fadedFigures;
    if (figures < 0 || figures > 3) bad.push(`${c} faded figures ${figures}`);
    if (lvl >= 2 && g.cities[c].structures.researchStation.present) bad.push(`station standing in rioting ${c}`);
  }
  const lost = g.legacy!.lostCharacters;
  if (new Set(lost).size !== lost.length) bad.push('a character was lost twice');
  for (const p of g.players) {
    const isLost = lost.includes(p.id);
    if (isLost !== (p.role === ('civilian' as never))) bad.push(`${p.id} lost=${isLost} role=${p.role}`);
    if (isLost && (p.scars.length || p.upgrades.length || p.relationships.length)) bad.push(`civilian ${p.id} kept character stickers`);
    if (p.scars.length > 3) bad.push(`${p.id} has ${p.scars.length} scars`);
  }
  if ((g.status === 'lost' && g.endReason === 'lostAllCharacters') !== (lost.length === g.players.length)) bad.push('all-lost and lostAllCharacters disagree');
  if (g.status === 'playing') {
    if (rt.obligationOpen && g.pending?.t !== 'chooseCard' && g.pending?.t !== 'tableRule') bad.push(`obligation open under ${g.pending?.t}`);
    if (!g.pending && rt.obligations.length > 0) bad.push(`obligations waiting with nothing pending: ${JSON.stringify(rt.obligations)}`);
  } else if (rt.obligations.length > 0) bad.push('obligations left after the game');
  return bad;
}

export interface LegacyBotResult {
  state: GameState;
  start: GameState;
  steps: number;
  actions: Array<{ actor: string; action: Action }>;
}

export function playLegacyBotGame(seed: number, players: number, opts: { check?: boolean; maxSteps?: number } = {}): LegacyBotResult {
  const check = opts.check ?? true;
  const rnd = botRng(seed * 104729 + 7);
  const ov = randomOverlay(rnd, players);
  const start = createGame({ mode: 'legacy', seed, epidemics: 5, players: ov.seats.map((s) => ({ id: s.playerId, name: s.name })) }, ov);
  let g = start;
  const actions: LegacyBotResult['actions'] = [];
  let steps = 0;
  for (; steps < (opts.maxSteps ?? 8000) && g.status === 'playing'; steps++) {
    const all = g.players.flatMap((p) => legalActions(g, p.id).map((o) => ({ actor: p.id, o })));
    if (all.length === 0) throw new Error(`seed ${seed}: playing but nobody can act (pending ${JSON.stringify(g.pending)} phase ${g.turn.phase})`);
    const picked = (seed % 3 !== 0 ? heuristic(g, all, rnd) : undefined) ?? choosePick(all.map((x) => x.o), rnd);
    const actor = all.find((x) => x.o === picked)!.actor;
    let action = picked.action;
    if (action.t === 'forecastOrder' && g.pending?.t === 'forecast') action = { t: 'forecastOrder', order: [...g.pending.cards].sort(() => rnd() - 0.5) };
    const snapshot = check && steps % 25 === 0 ? JSON.stringify(g) : null;
    const res = reduce(g, actor, action);
    if (!res.ok) throw new Error(`seed ${seed} step ${steps}: legal action refused (${res.error}): ${JSON.stringify({ actor, action })}`);
    if (snapshot !== null && JSON.stringify(g) !== snapshot) throw new Error(`seed ${seed} step ${steps}: reduce mutated its input`);
    actions.push({ actor, action });
    g = res.state;
    if (check) {
      const bad = legacyInvariants(g, start);
      if (bad.length) throw new Error(`seed ${seed} step ${steps}: ${bad.join('; ')} after ${JSON.stringify({ actor, action })}`);
      if (steps % 30 === 0) {
        const v = viewFor(g, actor) as unknown as Record<string, unknown>;
        if ('playerDeck' in v || 'infectionDeck' in v || 'rng' in v) throw new Error('view leaks hidden deck state');
      }
    }
  }
  return { state: g, start, steps, actions };
}
