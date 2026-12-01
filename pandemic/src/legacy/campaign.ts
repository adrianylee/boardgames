// Shared building blocks of the campaign layer: a fresh campaign, clone/result helpers, structure slots, scar placement.
import type { Campaign, CharacterSheet, LegacyResult } from './types.ts';
import type { CityId, Disease } from '../data/map.ts';
import { CITY_BY_ID, DISEASES } from '../data/map.ts';
import type { CityLegacy, StructureKind, StructureSlot } from '../engine/types.ts';
import type { RuleId, ScarId } from './ids.ts';
import { initialStock } from './catalog.ts';
import { STARTING_FUNDING } from './calendar.ts';

/**
 * Campaign as stored. `lastEradicated` is the one field beyond the frozen `Campaign` contract: the diseases eradicated in
 * the last game, which "positive mutation" needs and no other field can hold. Absent until a game is finished.
 */
export type StoredCampaign = Campaign & { lastEradicated?: Disease[] };

export const ok = <T>(value: T): LegacyResult<T> => ({ ok: true, value });
export const fail = <T = never>(error: string): LegacyResult<T> => ({ ok: false, error });

/** Rules in force from game 1: the rulebook's panic levels and scars (rulebook p3, p4, p5). */
export const STARTING_RULES: readonly RuleId[] = ['panicLevels', 'scars'];

export const SCAR_SLOTS = 2;
export const UPGRADE_SLOTS = 2;
export const GENERALIST_UPGRADE_SLOTS = 4;
export const upgradeSlots = (ch: Pick<CharacterSheet, 'role'>): number => (ch.role === 'generalist' ? GENERALIST_UPGRADE_SLOTS : UPGRADE_SLOTS);

export const isCity = (id: unknown): id is CityId => typeof id === 'string' && Object.hasOwn(CITY_BY_ID, id);
export const isDisease = (d: unknown): d is Disease => typeof d === 'string' && (DISEASES as readonly string[]).includes(d);

export const emptyStructures = (): Record<StructureKind, StructureSlot> => ({
  researchStation: { present: false, permanent: false, destroyedSticker: false },
  militaryBase: { present: false, permanent: false, destroyedSticker: false },
  vaccineFactory: { present: false, permanent: false, destroyedSticker: false },
});

/** The city's persistent entry, created on demand. Mutates `c`, so only call it on a clone. */
export function cityEntry(c: Campaign, id: CityId): Partial<CityLegacy> {
  return (c.cities[id] ??= {});
}

export function structuresOf(c: Campaign, id: CityId): Record<StructureKind, StructureSlot> {
  const entry = cityEntry(c, id);
  return (entry.structures ??= emptyStructures());
}

export function unlock(c: Campaign, rules: readonly RuleId[]): void {
  for (const r of rules) if (!c.unlockedRules.includes(r)) c.unlockedRules.push(r);
}

export function openPackageInto(c: Campaign, n: number, unlocks: readonly RuleId[]): void {
  if (!c.openedPackages.includes(n)) c.openedPackages.push(n);
  unlock(c, unlocks);
}

/** A fresh January campaign with the full Reset Kit stock. */
export function newCampaign(): StoredCampaign {
  const c: StoredCampaign = {
    version: 1,
    month: 1,
    half: 'early',
    funding: STARTING_FUNDING,
    calendar: [],
    legacyDeckPos: 0,
    openedDoors: [],
    openedPackages: [],
    unlockedRules: [...STARTING_RULES],
    cities: {},
    diseases: {
      blue: { mutations: [], coda: null },
      yellow: { mutations: [], coda: null },
      black: { mutations: [], coda: null },
      red: { mutations: [], coda: null },
    },
    characters: [],
    unfundedEvents: {},
    equipment: {},
    permanentRoadblocks: [],
    timeTicksOn: 0,
    stock: initialStock(),
    coda: null,
    upgradesOwed: 0,
    objectives: [],
    notes: '',
    inGame: false,
  };
  // Atlanta carries the printed starting research station. It is not a sticker, so no stock is spent.
  structuresOf(c, 'atlanta').researchStation = { present: true, permanent: true, destroyedSticker: false };
  return c;
}

export const findCharacter = (c: Campaign, id: unknown): CharacterSheet | undefined =>
  typeof id === 'string' ? c.characters.find((ch) => ch.id === id) : undefined;

export type ScarOutcome = 'placed' | 'coveredDetermined' | 'lost' | 'ignored';

/**
 * Put a scar on a character. Free slot first. A full character with Determined puts the scar on top of that upgrade
 * (the upgrade is covered and gone). Otherwise the character is lost and the scar is not placed. Mutates `c`.
 */
export function placeScar(c: Campaign, ch: CharacterSheet, scar: ScarId): ScarOutcome {
  if (ch.lost) return 'ignored';
  let outcome: ScarOutcome;
  if (ch.scars.length < SCAR_SLOTS) {
    outcome = 'placed';
  } else if (ch.upgrades.includes('determined')) {
    ch.upgrades.splice(ch.upgrades.indexOf('determined'), 1);
    outcome = 'coveredDetermined';
  } else {
    ch.lost = true;
    return 'lost';
  }
  ch.scars.push(scar);
  c.stock.scars[scar] = Math.max(0, (c.stock.scars[scar] ?? 0) - 1);
  return outcome;
}

/** Characters that sat in the last recorded game. Roles are unique across the campaign, so the role identifies the character. */
export function charactersInLastGame(c: Campaign): CharacterSheet[] {
  const last = c.calendar[c.calendar.length - 1];
  if (!last) return [];
  const roles = new Set(last.players.map((p) => p.role));
  return c.characters.filter((ch) => roles.has(ch.role));
}
