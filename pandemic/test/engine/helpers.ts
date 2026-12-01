import assert from 'node:assert/strict';
import { CITIES, DISEASES } from '../../src/data/map.ts';
import type { CityId, Disease } from '../../src/data/map.ts';
import { createGame, legalActions, reduce } from '../../src/engine/api.ts';
import type { Action, Card, GameConfig, GameState, PlayerId, RoleId } from '../../src/engine/types.ts';

export const ALL: CityId[] = CITIES.map((c) => c.id);
export const city = (c: CityId): Card => ({ kind: 'city', city: c });
export const ev = (event: Extract<Card, { kind: 'event' }>['event']): Card => ({ kind: 'event', event });

export function mk(roles: RoleId[] = ['medic', 'scientist'], seed = 1, epidemics = 4, extra: Partial<GameConfig> = {}): GameState {
  return createGame({
    mode: 'base',
    seed,
    epidemics,
    players: roles.map((role, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, role })),
    // Scenario tests script p1's turn. The population rule itself is pinned in setup.test.ts.
    firstPlayer: 'seat',
    ...extra,
  } as GameConfig);
}

/** A scenario board: no cubes anywhere, empty hands, everyone in Atlanta, a long player deck of city cards and no epidemic near the top. */
export function calm(roles: RoleId[] = ['medic', 'scientist'], seed = 1): GameState {
  const g = mk(roles, seed);
  for (const c of ALL) for (const d of DISEASES) g.cities[c].cubes[d] = 0;
  for (const d of DISEASES) g.cubeSupply[d] = 24;
  for (const p of g.players) p.hand = [];
  g.playerDeck = g.playerDeck.filter((c) => c.kind !== 'epidemic');
  g.playerDeck.push({ kind: 'epidemic', n: 1 });
  return g;
}

export function must(res: ReturnType<typeof reduce>): GameState {
  assert.ok(res.ok, res.ok ? '' : `expected ok, got: ${res.error}`);
  return res.state;
}

export function act(g: GameState, actor: PlayerId, action: Action): GameState {
  return must(reduce(g, actor, action));
}

export function refuse(g: GameState, actor: PlayerId, action: Action, fragment?: string): string {
  const res = reduce(g, actor, action);
  assert.ok(!res.ok, 'expected the action to be refused');
  if (fragment) assert.match(res.error, new RegExp(fragment, 'i'));
  return res.error;
}

export const cur = (g: GameState) => g.players.find((p) => p.id === g.turn.player)!;
export const who = (g: GameState, id: PlayerId) => g.players.find((p) => p.id === id)!;
export const total = (g: GameState, d: Disease) => ALL.reduce((n, c) => n + g.cities[c].cubes[d], 0);
export const has = (g: GameState, actor: PlayerId, pred: (a: Action) => boolean) => legalActions(g, actor).some((o) => pred(o.action));
export const colorCities = (d: Disease): CityId[] => CITIES.filter((c) => c.color === d).map((c) => c.id);

/** Every structural invariant of a base game. Returns the problems found. */
export function invariants(g: GameState): string[] {
  const bad: string[] = [];
  for (const d of DISEASES) {
    if (total(g, d) + g.cubeSupply[d] !== 24) bad.push(`cubes ${d}: board ${total(g, d)} + supply ${g.cubeSupply[d]} != 24`);
    for (const c of ALL) if (g.cities[c].cubes[d] < 0 || g.cities[c].cubes[d] > 3) bad.push(`${c} has ${g.cities[c].cubes[d]} ${d}`);
    if (g.cures[d] === 'eradicated' && total(g, d) !== 0) bad.push(`${d} eradicated but cubes remain`);
  }
  const stations = ALL.filter((c) => g.cities[c].structures.researchStation.present).length;
  if (stations + g.stationsInSupply !== 6) bad.push(`stations ${stations} + supply ${g.stationsInSupply} != 6`);

  const playerCards: Card[] = [...g.playerDeck, ...g.playerDiscard, ...g.players.flatMap((p) => [...p.hand, ...(p.stored ? [p.stored] : [])]), ...g.removedFromGame.filter((c) => c.kind !== 'city')];
  const seen = new Set<string>();
  const key = (c: Card) => (c.kind === 'city' ? `c:${c.city}` : c.kind === 'event' ? `e:${c.event}` : c.kind === 'epidemic' ? `x:${c.n}` : `q:${c.equipment}`);
  for (const c of playerCards) {
    if (seen.has(key(c))) bad.push(`duplicate player card ${key(c)}`);
    seen.add(key(c));
  }
  for (const c of ALL) if (!seen.has(`c:${c}`)) bad.push(`player card for ${c} is missing`);
  const infection = [...g.infectionDeck, ...g.infectionDiscard, ...g.removedFromGame.flatMap((c) => (c.kind === 'city' ? [c.city] : []))];
  if (infection.length !== 48 || new Set(infection).size !== 48) bad.push(`infection cards: ${infection.length} (${new Set(infection).size} distinct)`);
  if (g.outbreaks < 0 || g.outbreaks > 8) bad.push(`outbreaks ${g.outbreaks}`);
  if (g.status === 'playing' && g.pending === null && g.turn.phase !== 'actions') bad.push(`idle in phase ${g.turn.phase}`);
  if (g.status !== 'playing' && g.pending) bad.push('pending after game end');
  return bad;
}

/** Puts these cities on top of the infection deck, in order. */
export function topInfection(g: GameState, cities: CityId[]): void {
  g.infectionDeck = [...cities, ...g.infectionDeck.filter((c) => !cities.includes(c))];
}

/** Puts these cards on top of the player deck, in order. */
export function topPlayer(g: GameState, cards: Card[]): void {
  g.playerDeck = [...cards, ...g.playerDeck];
}

const FILLER: Card[] = [city('moscow'), city('baghdad')];

/** The active player ends actions. The next draw is two harmless city cards unless `draw` says otherwise. The top infection cards are `infect`. */
export function endTurnWith(g: GameState, infect: CityId[], draw: Card[] = FILLER): GameState {
  const s = structuredClone(g);
  topPlayer(s, draw);
  topInfection(s, infect);
  return act(s, s.turn.player, { t: 'endActions' });
}

/** Continues through event windows and forced discards until the next player has a free turn or the game ends. */
export function pass(g: GameState): GameState {
  let s = g;
  for (let i = 0; i < 200 && s.status === 'playing' && s.pending; i++) {
    const pend = s.pending;
    if (pend.t === 'eventWindow') s = act(s, s.players[0]!.id, { t: 'proceed' });
    else if (pend.t === 'discardForLimit') s = act(s, pend.player, { t: 'discard', card: who(s, pend.player).hand[0]! });
    else break;
  }
  return s;
}
