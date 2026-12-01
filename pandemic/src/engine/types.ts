// FROZEN CONTRACT. Only the engine worker edits this file; other workers import from it.
// If a type is missing, extend it in your own module and report the gap.
import type { CityId, Disease } from '../data/map.ts';
import type { ScarId, UpgradeId, MutationId, CodaId, RelationshipKind, RuleId, EquipmentId, EventId } from '../legacy/ids.ts';

export type { CityId, Disease };
export type PlayerId = string;

export const BASE_ROLES = ['contingencyPlanner', 'dispatcher', 'medic', 'operationsExpert', 'quarantineSpecialist', 'researcher', 'scientist'] as const;
export const LEGACY_ROLES = ['generalist', 'dispatcher', 'medic', 'scientist', 'researcher'] as const;
export type RoleId = (typeof BASE_ROLES)[number] | 'generalist';

// ---------- cards ----------
export type Card =
  | { readonly kind: 'city'; readonly city: CityId }
  | { readonly kind: 'event'; readonly event: EventId }
  | { readonly kind: 'epidemic'; readonly n: number }
  | { readonly kind: 'equipment'; readonly equipment: EquipmentId };

// ---------- legacy overlay: what a campaign hands the engine at game start ----------
export type StructureKind = 'researchStation' | 'militaryBase' | 'vaccineFactory';

export interface StructureSlot {
  present: boolean;
  /** printed on the board by a sticker; survives between games */
  permanent: boolean;
  /** a destroyed-structure sticker covers a permanent one */
  destroyedSticker: boolean;
}

export interface CityLegacy {
  /** 1 unstable, 2 and 3 rioting, 4 collapsing, 5 fallen (rulebook p4 and Reset Kit sticker colours). Persistent across games. */
  panic: 1 | 2 | 3 | 4 | 5;
  fadedFigures: number;
  /** faded-city sticker (persistent) */
  faded: boolean;
  cityZero: boolean;
  quarantined: boolean;
  vaccinated: boolean;
  structures: Record<StructureKind, StructureSlot>;
}

export interface SeatSpec {
  playerId: PlayerId;
  name: string;
  role: RoleId;
  upgrades: UpgradeId[];
  scars: ScarId[];
  relationships: { kind: RelationshipKind; with: PlayerId }[];
}

export interface DiseaseLegacy {
  name?: string;
  mutations: MutationId[];
  coda: CodaId | null;
}

export interface LegacyOverlay {
  rules: RuleId[];
  funding: number;
  seats: SeatSpec[];
  cities: Partial<Record<CityId, Partial<CityLegacy>>>;
  diseases: Record<Disease, DiseaseLegacy>;
  fundedEvents: EventId[];
  /** City cards that carry an unfunded-event sticker */
  unfundedEvents: Partial<Record<CityId, EventId>>;
  equipment: Partial<Record<CityId, EquipmentId>>;
  permanentRoadblocks: Array<[CityId, CityId]>;
  /** Number of "Time Ticks On" epidemic sleeves applied */
  timeTicksOn: number;
}

// ---------- config ----------
/** Rulebook p3 step 5: 4, 5 or 6 Epidemic cards. See `epidemicsFor`. */
export type Difficulty = 'introductory' | 'standard' | 'heroic';

export interface GameConfig {
  mode: 'base' | 'legacy';
  /** Omit for a random game (crypto-seeded). Tests pass one to replay a game exactly. */
  seed?: number;
  /** base: 4, 5 or 6. legacy: 5 epidemic cards fixed by the rules. Omit to derive it from `difficulty`. */
  epidemics?: number;
  /** Base games: sets `epidemics` when that is omitted. Defaults to 'standard' (5). */
  difficulty?: Difficulty;
  players: Array<{ id: PlayerId; name: string; role?: RoleId }>;
  /** base game: which of the 5 event cards to include (default all) */
  events?: EventId[];
}

// ---------- state ----------
export interface PlayerState {
  id: PlayerId;
  name: string;
  role: RoleId;
  city: CityId;
  hand: Card[];
  /** Contingency Planner's stored event, outside the hand */
  stored: Card | null;
  lost: boolean;
  upgrades: UpgradeId[];
  scars: ScarId[];
  relationships: { kind: RelationshipKind; with: PlayerId }[];
}

export interface CityState {
  cubes: Record<Disease, number>;
  /** present only for legacy games */
  legacy?: CityLegacy;
  /** base game research stations live here too: structures.researchStation.present */
  structures: Record<StructureKind, StructureSlot>;
}

export type CureStatus = 'uncured' | 'cured' | 'eradicated';
export type LossReason = 'outbreaks' | 'cubes' | 'playerDeck' | 'lostAllCharacters' | 'objective';
export type Phase = 'actions' | 'draw' | 'infect' | 'ended';

export interface Turn {
  player: PlayerId;
  actionsLeft: number;
  phase: Phase;
  /** per-turn flags for once-per-turn abilities (Operations Expert move, Local Connections, ...) */
  used: string[];
  /** infection cards still to flip this turn (infect phase) */
  infectRemaining: number;
  /** epidemic resolution queued behind a pause */
  epidemicsQueued: number;
}

export type Pending =
  | { t: 'discardForLimit'; player: PlayerId }
  | { t: 'consent'; requester: PlayerId; responder: PlayerId; action: Action; prompt: string }
  | { t: 'forecast'; player: PlayerId; cards: CityId[] }
  | { t: 'eventWindow'; reason: 'infectCard' | 'epidemicInfect' | 'outbreak'; city?: CityId }
  | { t: 'chooseOutbreakOrder'; cities: CityId[]; limit: number }
  | { t: 'chooseCard'; player: PlayerId; prompt: string; options: Card[]; then: Action }
  /** Escape hatch for legacy text the engine does not model. Any player confirms after the table resolves it. */
  | { t: 'tableRule'; ruleId: string; prompt: string };

export interface GameState {
  version: 1;
  mode: 'base' | 'legacy';
  /** mulberry32 state; every shuffle advances it so games replay deterministically */
  rng: number;
  rules: RuleId[];
  players: PlayerState[];
  turn: Turn;
  cities: Record<CityId, CityState>;
  cubeSupply: Record<Disease, number>;
  cures: Record<Disease, CureStatus>;
  diseaseLegacy?: Record<Disease, DiseaseLegacy>;
  outbreaks: number;
  infectionRateIndex: number;
  playerDeck: Card[];
  playerDiscard: Card[];
  infectionDeck: CityId[];
  infectionDiscard: CityId[];
  removedFromGame: Card[];
  stationsInSupply: number;
  roadblocks: Array<{ a: CityId; b: CityId; permanent: boolean }>;
  pending: Pending | null;
  /** cities that already outbroke during the outbreak chain being resolved */
  outbreakChain: CityId[];
  oneQuietNight: boolean;
  status: 'playing' | 'won' | 'lost';
  endReason?: LossReason;
  legacy?: { funding: number; panickedThisGame: CityId[]; scarredThisGame: Array<{ player: PlayerId; scar: ScarId }>; lostCharacters: PlayerId[] };
  log: GameEvent[];
}

export type GameEvent = { n: number; text: string; tag?: string; data?: Record<string, unknown> };

// ---------- actions ----------
export type Action =
  | { t: 'drive'; to: CityId }
  | { t: 'directFlight'; to: CityId }
  | { t: 'charterFlight'; to: CityId }
  | { t: 'shuttleFlight'; to: CityId }
  | { t: 'buildStation'; remove?: CityId }
  | { t: 'treat'; disease: Disease }
  | { t: 'share'; city: CityId; direction: 'give' | 'take'; other: PlayerId }
  | { t: 'cure'; disease: Disease; cards: CityId[] }
  | { t: 'dispatcherMove'; pawn: PlayerId; to: CityId; mode: 'drive' | 'direct' | 'charter' | 'shuttle' | 'join' }
  | { t: 'opsMove'; to: CityId; discard: CityId }
  | { t: 'contingencyTake'; event: EventId }
  | { t: 'playEvent'; event: EventId; owner: PlayerId; args?: EventArgs }
  | { t: 'discard'; card: Card }
  | { t: 'respond'; accept: boolean }
  | { t: 'forecastOrder'; order: CityId[] }
  | { t: 'proceed' }
  | { t: 'endActions' }
  | { t: 'tableRuleDone' }
  /** Registry-dispatched legacy actions: quarantine, militaryShuttle, buildRoadblock, equip, search, selfSacrifice, sabotage, vaccinate, ... */
  | { t: 'legacy'; id: string; args?: Record<string, unknown> };

export interface EventArgs {
  city?: CityId;
  to?: CityId;
  pawn?: PlayerId;
  order?: CityId[];
  remove?: CityId;
  cubes?: Array<{ city: CityId; disease: Disease; n: number }>;
}

// ---------- results ----------
export type ReduceResult = { ok: true; state: GameState; events: GameEvent[] } | { ok: false; error: string };

export interface ActionOption {
  action: Action;
  label: string;
  /** actions consumed, 0 for free actions and events */
  cost: number;
}

/** Public pile sizes. Epidemic counts are public: everyone sees which epidemics were drawn. */
export interface DeckCounts {
  playerDeck: number;
  playerDiscard: number;
  infectionDeck: number;
  infectionDiscard: number;
  /** Epidemic cards this game started with (4, 5 or 6 in base) */
  epidemicsTotal: number;
  /** Epidemic cards still in the player deck */
  epidemicsLeft: number;
}

/**
 * Redacted per-viewer snapshot. Deck contents are hidden; counts and discards are public.
 * `playerDiscard` and `infectionDiscard` (inherited from GameState) are in pile order: oldest first, top of the pile last.
 */
export interface GameView extends Omit<GameState, 'playerDeck' | 'infectionDeck' | 'rng'> {
  playerDeckCount: number;
  infectionDeckCount: number;
  deck: DeckCounts;
  /** Cubes per colour in the box at the start (24). `cubeSupply` is what is left. */
  supplyLimit: Record<Disease, number>;
  /** only the Forecast-resolving player sees these */
  forecastPeek: CityId[] | null;
  viewer: PlayerId | null;
  options: ActionOption[];
}
