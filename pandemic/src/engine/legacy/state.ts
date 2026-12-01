// Legacy runtime state. The frozen GameState.legacy has four fields; everything else the legacy rules need lives beside
// them on the same object (as setup.ts already does for LegacyExtras). It is plain JSON, so saves and replays keep it.
import type { CityId, Disease } from '../../data/map.ts';
import type { ScarId } from '../../legacy/ids.ts';
import { ALL_CITIES } from '../board.ts';
import type { LegacyExtras } from '../setup.ts';
import type { Card, GameState, LegacyOverlay, Pending, PlayerId, PlayerState, RoleId } from '../types.ts';

/** 0 means no panic sticker. The frozen CityLegacy.panic is 1..5, so the true level is kept in `panicLevels`. */
export type PanicLevel = 0 | 1 | 2 | 3 | 4 | 5;
export const RIOTING = 2;
export const COLLAPSING = 4;
export const FALLEN = 5;

/** What the server may hand the engine beyond the frozen LegacyOverlay. Every field is optional. */
export interface LegacyOverlayExt extends LegacyOverlay {
  /** campaign month (1 = January). Unknown months disable declareObjectives. */
  month?: number;
  /** scar stickers the group can stick right now (legacy availability). Absent: any scar. */
  scarPool?: Partial<Record<ScarId, number>>;
  /** starting military base stickers left, for Their Network Is Expanding. Absent: assume some are left. */
  militaryBasesLeft?: number;
}

/** A decision or chore the rules owe, resolved first in, first out. Each kind is a row in obligations.ts. */
export type Obligation =
  | { k: 'startAt' }
  | { k: 'scar'; player: PlayerId }
  | { k: 'pay'; player: PlayerId; colour: Disease | null; reason: string }
  | { k: 'relocate'; player: PlayerId }
  | { k: 'equipment'; player: PlayerId }
  | { k: 'rival'; player: PlayerId; from: PlayerId; cards: Card[] }
  | { k: 'table'; ruleId: string; prompt: string };

/** State after the last accepted input, so the next input's moves and discards can be told apart. */
export interface Seen {
  pos: Record<PlayerId, CityId>;
  hands: Record<PlayerId, Card[]>;
  /** only a consent request is kept: an accepted `respond` performs its action. Never a Forecast, whose cards are hidden. */
  pending: Extract<Pending, { t: 'consent' }> | null;
}

export interface LegacyRuntime extends LegacyExtras {
  panicLevels: Partial<Record<CityId, PanicLevel>>;
  month: number | null;
  scarPool: Partial<Record<ScarId, number>> | null;
  militaryBasesLeft: number | null;
  obligations: Obligation[];
  /** true while the head obligation is the open pending decision */
  obligationOpen: boolean;
  seen: Seen;
  /** permanent research stations destroyed this game */
  destroyedStations: CityId[];
  /** cities that became Faded this game */
  fadedCities: CityId[];
  cityZero: CityId | null;
}

export type LegacyState = NonNullable<GameState['legacy']> & LegacyRuntime;

/** The Civilian card a lost character's player continues with. RoleId has no such member; no row exists for it. */
export const CIVILIAN = 'civilian' as RoleId;

export const isLegacy = (g: GameState): boolean => g.mode === 'legacy' && !!g.legacy;
export const rt = (g: GameState): LegacyState => g.legacy as LegacyState;
export const hasRule = (g: GameState, r: GameState['rules'][number]): boolean => g.rules.includes(r);

export const isCharacter = (p: PlayerState): boolean => !p.lost && p.role !== CIVILIAN;
export const characters = (g: GameState): PlayerState[] => g.players.filter(isCharacter);

export function panicOf(g: GameState, city: CityId): PanicLevel {
  return isLegacy(g) ? (rt(g).panicLevels[city] ?? 0) : 0;
}

export function setPanic(g: GameState, city: CityId, level: PanicLevel): void {
  rt(g).panicLevels[city] = level;
  const lc = g.cities[city].legacy;
  if (lc && level > 0) lc.panic = level as 1 | 2 | 3 | 4 | 5;
}

export const fadedFigures = (g: GameState, city: CityId): number => g.cities[city].legacy?.fadedFigures ?? 0;

export const partners = (g: GameState, p: PlayerState, kind: PlayerState['relationships'][number]['kind']): PlayerState[] =>
  p.relationships.flatMap((r) => {
    const q = g.players.find((x) => x.id === r.with);
    return r.kind === kind && q && isCharacter(q) ? [q] : [];
  });

export const related = (p: PlayerState, other: PlayerId): boolean => p.relationships.some((r) => r.with === other);

export function cardKey(c: Card): string {
  switch (c.kind) {
    case 'city': return `c:${c.city}`;
    case 'event': return `e:${c.event}`;
    case 'epidemic': return `x:${c.n}`;
    case 'equipment': return `q:${c.equipment}`;
  }
}

export function snapshot(g: GameState): void {
  const s = rt(g);
  s.seen = {
    pos: Object.fromEntries(g.players.map((p) => [p.id, p.city])),
    hands: Object.fromEntries(g.players.map((p) => [p.id, structuredClone(p.hand)])),
    pending: g.pending?.t === 'consent' ? structuredClone(g.pending) : null,
  };
}

export function owe(g: GameState, o: Obligation): void {
  rt(g).obligations.push(o);
}

export function initRuntime(g: GameState, ov: LegacyOverlayExt | undefined): void {
  const panicLevels: Partial<Record<CityId, PanicLevel>> = {};
  for (const c of ALL_CITIES) {
    const lvl = ov?.cities[c]?.panic;
    if (lvl) panicLevels[c] = lvl;
  }
  const runtime: Omit<LegacyRuntime, keyof LegacyExtras> = {
    panicLevels,
    month: typeof ov?.month === 'number' ? ov.month : null,
    scarPool: ov?.scarPool ? structuredClone(ov.scarPool) : null,
    militaryBasesLeft: typeof ov?.militaryBasesLeft === 'number' ? ov.militaryBasesLeft : null,
    obligations: [],
    obligationOpen: false,
    seen: { pos: {}, hands: {}, pending: null },
    destroyedStations: [],
    fadedCities: [],
    cityZero: null,
  };
  Object.assign(g.legacy!, runtime);
}
