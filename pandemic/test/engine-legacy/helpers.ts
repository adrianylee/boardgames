import assert from 'node:assert/strict';
import { DISEASES } from '../../src/data/map.ts';
import type { CityId } from '../../src/data/map.ts';
import { createGame, legalActions, reduce } from '../../src/engine/api.ts';
import type { LegacyOverlayExt, LegacyRuntime } from '../../src/engine/legacy/index.ts';
import type { Action, Card, GameState, PlayerId, RoleId, SeatSpec } from '../../src/engine/types.ts';
import { ALL, act, city } from '../engine/helpers.ts';

export { act, city, ALL };
export const rtOf = (g: GameState) => g.legacy as unknown as NonNullable<GameState['legacy']> & LegacyRuntime;

export type Seat = Partial<SeatSpec> & { role: RoleId };

export function overlay(seats: Seat[], extra: Partial<LegacyOverlayExt> = {}): LegacyOverlayExt {
  return {
    rules: ['panicLevels', 'scars'],
    funding: 4,
    seats: seats.map((s, i) => ({ playerId: `p${i + 1}`, name: `P${i + 1}`, upgrades: [], scars: [], relationships: [], ...s })),
    cities: {},
    diseases: { blue: { mutations: [], coda: null }, yellow: { mutations: [], coda: null }, black: { mutations: [], coda: null }, red: { mutations: [], coda: null } },
    fundedEvents: [],
    unfundedEvents: {},
    equipment: {},
    permanentRoadblocks: [],
    timeTicksOn: 0,
    ...extra,
  };
}

export function legacyGame(seats: Seat[], extra: Partial<LegacyOverlayExt> = {}, seed = 1): GameState {
  const ov = overlay(seats, extra);
  return createGame({ mode: 'legacy', seed, epidemics: 5, players: ov.seats.map((s) => ({ id: s.playerId, name: s.name })) }, ov);
}

/** A quiet legacy board: no cubes, empty hands, nothing pending, no epidemic near the top of the deck. */
export function calmLegacy(seats: Seat[], extra: Partial<LegacyOverlayExt> = {}, seed = 1): GameState {
  const g = legacyGame(seats, extra, seed);
  for (const c of ALL) for (const d of DISEASES) g.cities[c].cubes[d] = 0;
  for (const d of DISEASES) g.cubeSupply[d] = 24;
  for (const p of g.players) p.hand = [];
  g.playerDeck = g.playerDeck.filter((c) => c.kind !== 'epidemic');
  g.playerDeck.push({ kind: 'epidemic', n: 1 });
  g.pending = null;
  rtOf(g).obligations = [];
  rtOf(g).obligationOpen = false;
  resync(g);
  return g;
}

/** After a test edits state by hand, make the legacy runtime's "last seen" snapshot match it. */
export function resync(g: GameState): void {
  rtOf(g).seen = {
    pos: Object.fromEntries(g.players.map((p) => [p.id, p.city])),
    hands: Object.fromEntries(g.players.map((p) => [p.id, structuredClone(p.hand)])),
    pending: g.pending?.t === 'consent' ? structuredClone(g.pending) : null,
  };
}

export const pl = (g: GameState, id: PlayerId) => g.players.find((p) => p.id === id)!;
export const hand = (g: GameState, id: PlayerId, cities: CityId[]): void => {
  pl(g, id).hand = cities.map(city);
};
export const options = (g: GameState, actor: PlayerId) => legalActions(g, actor);
export const can = (g: GameState, actor: PlayerId, pred: (a: Action) => boolean) => options(g, actor).some((o) => pred(o.action));
export const costOf = (g: GameState, actor: PlayerId, pred: (a: Action) => boolean) => options(g, actor).find((o) => pred(o.action))?.cost;

export function refuse(g: GameState, actor: PlayerId, action: Action, fragment?: string): string {
  const res = reduce(g, actor, action);
  assert.ok(!res.ok, `expected ${JSON.stringify(action)} to be refused`);
  if (fragment) assert.match(res.error, new RegExp(fragment, 'i'));
  return res.error;
}

export const choose = (args: Record<string, unknown>): Action => ({ t: 'legacy', id: 'choose', args });
export const legacy = (id: string, args?: Record<string, unknown>): Action => (args ? { t: 'legacy', id, args } : { t: 'legacy', id });
export const panic = (g: GameState, c: CityId) => rtOf(g).panicLevels[c] ?? 0;
export const setPanicLevel = (g: GameState, c: CityId, lvl: 0 | 1 | 2 | 3 | 4 | 5) => {
  rtOf(g).panicLevels[c] = lvl;
};
export const cards = (...xs: Card[]) => xs;

/** Puts these cities on top of the infection deck, in order. */
export function topInfection(g: GameState, cities: CityId[]): void {
  g.infectionDeck = [...cities, ...g.infectionDeck.filter((c) => !cities.includes(c))];
}

/** End the active player's actions with a harmless draw and the given infection cards on top. */
export function endTurn(g: GameState, infect: CityId[], draw: Card[] = [city('moscow'), city('baghdad')]): GameState {
  const s = structuredClone(g);
  s.playerDeck = [...draw, ...s.playerDeck.filter((c) => !draw.some((d) => JSON.stringify(d) === JSON.stringify(c)))];
  topInfection(s, infect);
  return act(s, s.turn.player, { t: 'endActions' });
}
