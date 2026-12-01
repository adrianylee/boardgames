// FROZEN CONTRACT between the campaign layer (src/legacy), the server and the client.
import type { CityId, Disease } from '../data/map.ts';
import type { RoleId, PlayerId, CityLegacy, DiseaseLegacy } from '../engine/types.ts';
import type { ScarId, UpgradeId, RelationshipKind, RuleId, EventId, EquipmentId, MutationId, CodaId } from './ids.ts';

export type Month = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
export type Half = 'early' | 'late';

export interface CalendarEntry {
  month: Month;
  half: Half;
  funding: number;
  /** ISO date the game was played */
  date: string;
  players: Array<{ playerId: PlayerId; name: string; role: RoleId }>;
  result: 'win' | 'lose';
  upgrades: string[];
}

export interface CharacterSheet {
  id: string;
  /** the owning member (remembered across sessions) */
  owner: PlayerId;
  name: string;
  role: RoleId;
  upgrades: UpgradeId[];
  scars: ScarId[];
  relationships: Array<{ kind: RelationshipKind; with: string }>;
  lost: boolean;
  dob?: string;
}

/** Finite stock of stickers the kit hands out (Packet counts). Spent when chosen as game end upgrades. */
export interface StickerStock {
  scars: Partial<Record<ScarId, number>>;
  upgrades: Partial<Record<UpgradeId, number>>;
  mutations: Partial<Record<MutationId, number>>;
  startingResearchStations: number;
  startingMilitaryBases: number;
  startingVaccineFactories: number;
  permanentRoadblocks: number;
  unfundedEvents: EventId[];
  equipment: Partial<Record<EquipmentId, number>>;
  panic: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface Campaign {
  version: 1;
  month: Month;
  half: Half;
  funding: number;
  calendar: CalendarEntry[];
  /** Legacy Deck cursor, 0..62. The deck is a one-way trip. */
  legacyDeckPos: number;
  openedDoors: number[];
  openedPackages: number[];
  unlockedRules: RuleId[];
  cities: Partial<Record<CityId, Partial<CityLegacy>>>;
  diseases: Record<Disease, DiseaseLegacy>;
  characters: CharacterSheet[];
  unfundedEvents: Partial<Record<CityId, EventId>>;
  equipment: Partial<Record<CityId, EquipmentId>>;
  permanentRoadblocks: Array<[CityId, CityId]>;
  timeTicksOn: number;
  stock: StickerStock;
  coda: CodaId | null;
  /** game end upgrades still owed after the last game (win or lose gives 2) */
  upgradesOwed: number;
  objectives: string[];
  notes: string;
  /** diseases eradicated in the last finished game; gates positive-mutation upgrades */
  lastEradicated?: Disease[];
  /** set while a game is running so the server knows a result is expected */
  inGame: boolean;
}

export type UpgradeChoice =
  | { kind: 'unfundedEvent'; event: EventId; city: CityId }
  | { kind: 'startingResearchStation'; city: CityId }
  | { kind: 'characterUpgrade'; character: string; upgrade: UpgradeId; slot: number }
  | { kind: 'positiveMutation'; disease: Disease; mutation: MutationId }
  | { kind: 'startingMilitaryBase'; city: CityId }
  | { kind: 'startingVaccineFactory'; city: CityId }
  | { kind: 'permanentRoadblocks'; edges: Array<[CityId, CityId]> }
  | { kind: 'equipment'; equipment: EquipmentId; city: CityId };

export type LegacyCommand =
  | { t: 'createCharacter'; owner: PlayerId; name: string; role: RoleId }
  | { t: 'revealLegacyCard'; n: number }
  /** `disease` is required for door 19 (packet I: sticker goes on the disease with the most cubes on the board) */
  | { t: 'openDoor'; door: number; disease?: Disease }
  | { t: 'openPackage'; pkg: number }
  | { t: 'applyScar'; character: string; scar: ScarId }
  | { t: 'addRelationship'; a: string; b: string; kind: RelationshipKind }
  | { t: 'nameDisease'; disease: Disease; name: string }
  | { t: 'chooseUpgrade'; choice: UpgradeChoice }
  | { t: 'setObjectives'; objectives: string[] }
  | { t: 'setNotes'; notes: string };

export interface GameOutcome {
  won: boolean;
  date: string;
  /** character ids lost during the game */
  lostCharacters: string[];
  scars: Array<{ character: string; scar: ScarId }>;
  /** per-city panic increases that happened this game */
  panic: Partial<Record<CityId, number>>;
  destroyedStations: CityId[];
  eradicated: Disease[];
  /** first city that gained a Faded figure (packet V sticker), if any */
  cityZero?: CityId;
  fadedCities?: CityId[];
}

export type LegacyResult<T> = { ok: true; value: T } | { ok: false; error: string };
