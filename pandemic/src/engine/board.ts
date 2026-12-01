import { CITIES, CITY_BY_ID, DISEASES } from '../data/map.ts';
import type { CityId, Disease } from '../data/map.ts';
import type { Card, GameState, LossReason, PlayerId, PlayerState } from './types.ts';

export const ALL_CITIES: readonly CityId[] = CITIES.map((c) => c.id);
export const colorOf = (c: CityId): Disease => CITY_BY_ID[c].color;
export const cityName = (c: CityId): string => CITY_BY_ID[c].name;

export const INFECTION_RATES = [2, 2, 2, 3, 3, 4, 4] as const;
export const MAX_OUTBREAKS = 8;
export const CUBES_PER_DISEASE = 24;
export const STATIONS_TOTAL = 6;
export const CUBES_PER_CITY = 3;

export const getPlayer = (g: GameState, id: PlayerId): PlayerState | undefined => g.players.find((p) => p.id === id);

export function mustPlayer(g: GameState, id: PlayerId): PlayerState {
  const p = getPlayer(g, id);
  if (!p) throw new Error(`engine invariant: no player ${id}`);
  return p;
}

export function say(g: GameState, text: string, tag?: string, data?: Record<string, unknown>): void {
  g.log.push({ n: g.log.length, text, ...(tag ? { tag } : {}), ...(data ? { data } : {}) });
}

export const hasStation = (g: GameState, c: CityId): boolean => g.cities[c].structures.researchStation.present;
export const stationCities = (g: GameState): CityId[] => ALL_CITIES.filter((c) => hasStation(g, c));

export const isCityCard = (c: Card, city?: CityId): c is Extract<Card, { kind: 'city' }> => c.kind === 'city' && (city === undefined || c.city === city);
export const holdsCity = (p: PlayerState, city: CityId): boolean => p.hand.some((c) => isCityCard(c, city));

export function sameCard(a: Card, b: Card): boolean {
  if (a.kind !== b.kind) return false;
  switch (a.kind) {
    case 'city': return a.city === (b as typeof a).city;
    case 'event': return a.event === (b as typeof a).event;
    case 'epidemic': return a.n === (b as typeof a).n;
    case 'equipment': return a.equipment === (b as typeof a).equipment;
  }
}

/** Moves a card from a hand to the player discard. Returns false when the hand lacks it. */
export function discardFromHand(g: GameState, p: PlayerState, card: Card): boolean {
  const i = p.hand.findIndex((c) => sameCard(c, card));
  if (i < 0) return false;
  g.playerDiscard.push(p.hand.splice(i, 1)[0] as Card);
  return true;
}

const epidemicsIn = (cards: readonly Card[]): number => cards.reduce((n, c) => n + (c.kind === 'epidemic' ? 1 : 0), 0);

/** Epidemic cards only ever sit in the player deck, the removed pile (base) or the player discard (legacy). */
export function epidemicCounts(g: GameState): { total: number; left: number } {
  const left = epidemicsIn(g.playerDeck);
  return { total: left + epidemicsIn(g.removedFromGame) + epidemicsIn(g.playerDiscard), left };
}

export const cubesOnBoard =(g: GameState, d: Disease): number => ALL_CITIES.reduce((n, c) => n + g.cities[c].cubes[d], 0);

export function lose(g: GameState, reason: LossReason, text: string): void {
  if (g.status !== 'playing') return;
  g.status = 'lost';
  g.endReason = reason;
  g.pending = null;
  g.turn.phase = 'ended';
  say(g, text, 'lose', { reason });
}

export function emptyCubes(): Record<Disease, number> {
  return { blue: 0, yellow: 0, black: 0, red: 0 };
}

export { DISEASES };
