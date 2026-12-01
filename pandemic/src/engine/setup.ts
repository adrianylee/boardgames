// Deterministic setup. Every random choice draws from GameState.rng in a fixed order.
import { DISEASES, START_CITY } from '../data/map.ts';
import type { CityId, Disease } from '../data/map.ts';
import type { EventId } from '../legacy/ids.ts';
import { ALL_CITIES, STATIONS_TOTAL, CUBES_PER_DISEASE, cityName, colorOf, emptyCubes, say } from './board.ts';
import { actionsPerTurn, runHooks } from './extensions.ts';
import { mostPopulousHand } from './population.ts';
import { shuffle } from './rng.ts';
import { BASE_ROLES } from './types.ts';
import type { Card, CityLegacy, CityState, Difficulty, GameConfig, GameState, LegacyOverlay, PlayerState, RoleId, StructureKind, StructureSlot } from './types.ts';

export const BASE_EVENTS: readonly EventId[] = ['airlift', 'forecast', 'governmentGrant', 'oneQuietNight', 'resilientPopulation'];
const STARTING_HAND = { 2: 4, 3: 3, 4: 2 } as const;
const STRUCTURES: readonly StructureKind[] = ['researchStation', 'militaryBase', 'vaccineFactory'];

/**
 * Options the frozen GameConfig has no field for. Pass them as extra properties of the config object.
 * `firstPlayer`: 'population' (rulebook p3: the player holding the most populous City card starts) or 'seat' (the first seat starts).
 * Base games default to 'population', legacy games to 'seat'.
 */
export interface SetupOptions {
  firstPlayer?: 'population' | 'seat';
}

/** Legacy overlay data the frozen GameState has no field for. Stored beside `GameState.legacy` so a later phase can read it. */
export interface LegacyExtras {
  unfundedEvents: LegacyOverlay['unfundedEvents'];
  equipment: LegacyOverlay['equipment'];
  timeTicksOn: number;
}

const slot = (): StructureSlot => ({ present: false, permanent: false, destroyedSticker: false });
const structures = (): Record<StructureKind, StructureSlot> => ({ researchStation: slot(), militaryBase: slot(), vaccineFactory: slot() });

function legacyCity(partial: Partial<CityLegacy> | undefined): CityLegacy {
  const s = structures();
  for (const k of STRUCTURES) if (partial?.structures?.[k]) s[k] = { ...partial.structures[k] };
  return { panic: 1, fadedFigures: 0, faded: false, cityZero: false, quarantined: false, vaccinated: false, ...partial, structures: s };
}

const EPIDEMICS: Record<Difficulty, number> = { introductory: 4, standard: 5, heroic: 6 };

/** Rulebook p3 step 5: Introductory 4, Standard 5, Heroic 6 Epidemic cards. */
export function epidemicsFor(difficulty: Difficulty): number {
  const n = EPIDEMICS[difficulty];
  if (n === undefined) throw new Error(`unknown difficulty ${String(difficulty)}`);
  return n;
}

function randomSeed(): number {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0]! | 0;
}

function validate(config: GameConfig, epidemics: number, overlay: LegacyOverlay | undefined): void {
  const n = config.players.length;
  if (n < 2 || n > 4) throw new Error('Pandemic needs 2 to 4 players');
  if (new Set(config.players.map((p) => p.id)).size !== n) throw new Error('player ids must be unique');
  if (config.mode === 'legacy' && !overlay) throw new Error('legacy games need a LegacyOverlay');
  if (config.mode === 'base' && overlay) throw new Error('base games take no LegacyOverlay');
  if (config.seed !== undefined && !Number.isInteger(config.seed)) throw new Error('seed must be an integer');
  if (config.difficulty !== undefined && config.epidemics !== undefined && epidemicsFor(config.difficulty) !== config.epidemics) {
    throw new Error(`${config.difficulty} uses ${epidemicsFor(config.difficulty)} epidemics, not ${config.epidemics}`);
  }
  if (!Number.isInteger(epidemics) || epidemics < 1 || epidemics > 6) throw new Error('epidemics must be 1 to 6');
  if (config.mode === 'base' && epidemics < 4) throw new Error('base games use 4, 5 or 6 epidemics');
  for (const e of config.events ?? []) if (!BASE_EVENTS.includes(e)) throw new Error(`${e} is not a base event`);
  const firstPlayer = (config as GameConfig & SetupOptions).firstPlayer;
  if (firstPlayer !== undefined && firstPlayer !== 'population' && firstPlayer !== 'seat') throw new Error('firstPlayer must be population or seat');
  const roles = config.players.flatMap((p) => (p.role ? [p.role] : []));
  if (config.mode === 'base' && (new Set(roles).size !== roles.length || roles.some((r) => !(BASE_ROLES as readonly string[]).includes(r)))) {
    throw new Error('base roles must be distinct base roles');
  }
}

/** Without `config.seed` every call deals a fresh random game. */
export function createGame(config: GameConfig, overlay?: LegacyOverlay): GameState {
  const epidemics = config.epidemics ?? epidemicsFor(config.difficulty ?? 'standard');
  validate(config, epidemics, overlay);
  const legacy = config.mode === 'legacy' ? overlay : undefined;
  const g = { rng: config.seed ?? randomSeed() };

  // roles
  const taken = new Set(config.players.flatMap((p) => (p.role ? [p.role] : [])));
  const pool = shuffle(g, BASE_ROLES.filter((r) => !taken.has(r)));
  const players: PlayerState[] = config.players.map((cp) => {
    const seat = legacy?.seats.find((s) => s.playerId === cp.id);
    const role: RoleId = cp.role ?? seat?.role ?? (legacy ? 'generalist' : pool.pop()!);
    return {
      id: cp.id,
      name: cp.name,
      role,
      city: START_CITY,
      hand: [],
      stored: null,
      lost: false,
      upgrades: seat ? [...seat.upgrades] : [],
      scars: seat ? [...seat.scars] : [],
      relationships: seat ? seat.relationships.map((r) => ({ ...r })) : [],
    };
  });

  // board
  const cities = Object.fromEntries(ALL_CITIES.map((c) => [c, { cubes: emptyCubes(), structures: structures() } as CityState])) as Record<CityId, CityState>;
  if (legacy) {
    for (const c of ALL_CITIES) {
      const lc = legacyCity(legacy.cities[c]);
      cities[c].legacy = lc;
      cities[c].structures = structures();
      for (const k of STRUCTURES) cities[c].structures[k] = { ...lc.structures[k] };
    }
  }
  if (!legacy?.cities[START_CITY]?.structures) cities[START_CITY].structures.researchStation.present = true;
  const stations = ALL_CITIES.filter((c) => cities[c].structures.researchStation.present).length;
  const cubeSupply = Object.fromEntries(DISEASES.map((d) => [d, CUBES_PER_DISEASE])) as Record<Disease, number>;

  // infection deck and the nine starting infections
  const infectionDeck = shuffle(g, ALL_CITIES);
  const infectionDiscard: CityId[] = [];
  const initial: Array<{ city: CityId; cubes: number }> = [];
  for (const cubes of [3, 3, 3, 2, 2, 2, 1, 1, 1]) {
    const city = infectionDeck.shift()!;
    infectionDiscard.push(city);
    cities[city].cubes[colorOf(city)] += cubes;
    cubeSupply[colorOf(city)] -= cubes;
    initial.push({ city, cubes });
  }

  // player deck: deal, then split into equal piles with one epidemic shuffled into each
  const events = config.mode === 'legacy' ? legacy!.fundedEvents : (config.events ?? BASE_EVENTS);
  let deck: Card[] = shuffle(g, [...ALL_CITIES.map((city): Card => ({ kind: 'city', city })), ...events.map((event): Card => ({ kind: 'event', event }))]);
  const handSize = STARTING_HAND[players.length as 2 | 3 | 4];
  for (let i = 0; i < handSize; i++) for (const p of players) p.hand.push(deck.shift()!);
  const base = Math.floor(deck.length / epidemics);
  const extra = deck.length % epidemics;
  const piled: Card[] = [];
  for (let i = 0; i < epidemics; i++) {
    const size = base + (i < extra ? 1 : 0);
    piled.push(...shuffle(g, [...deck.splice(0, size), { kind: 'epidemic', n: i + 1 } as Card]));
  }
  deck = piled;

  const firstRule = (config as GameConfig & SetupOptions).firstPlayer ?? (config.mode === 'base' ? 'population' : 'seat');
  const first = firstRule === 'population' ? mostPopulousHand(players) : players[0]!;
  const state: GameState = {
    version: 1,
    mode: config.mode,
    rng: g.rng,
    rules: legacy ? [...legacy.rules] : [],
    players,
    turn: { player: first.id, actionsLeft: 4, phase: 'actions', used: [], infectRemaining: 0, epidemicsQueued: 0 },
    cities,
    cubeSupply,
    cures: { blue: 'uncured', yellow: 'uncured', black: 'uncured', red: 'uncured' },
    outbreaks: 0,
    infectionRateIndex: 0,
    playerDeck: deck,
    playerDiscard: [],
    infectionDeck,
    infectionDiscard,
    removedFromGame: [],
    stationsInSupply: STATIONS_TOTAL - stations,
    roadblocks: legacy ? legacy.permanentRoadblocks.map(([a, b]) => ({ a, b, permanent: true })) : [],
    pending: null,
    outbreakChain: [],
    oneQuietNight: false,
    status: 'playing',
    log: [],
  };
  if (legacy) {
    state.diseaseLegacy = structuredClone(legacy.diseases);
    const extras: LegacyExtras = { unfundedEvents: structuredClone(legacy.unfundedEvents), equipment: structuredClone(legacy.equipment), timeTicksOn: legacy.timeTicksOn };
    state.legacy = { funding: legacy.funding, panickedThisGame: [], scarredThisGame: [], lostCharacters: [], ...extras } as NonNullable<GameState['legacy']>;
  }
  say(state, `Game begins. ${first.name} goes first.`, 'setup', { first: first.id, epidemics, players: players.map((p) => ({ id: p.id, role: p.role })) });
  for (const [i, { city, cubes }] of initial.entries()) {
    const disease = colorOf(city);
    say(state, `Infection: ${cityName(city)}.`, 'infect', { city, disease, source: 'setup', index: i + 1, of: initial.length });
    say(state, `${cubes} ${disease} cube${cubes === 1 ? '' : 's'} placed in ${cityName(city)}.`, 'cubes', { city, disease, n: cubes, total: cubes, source: 'setup' });
  }
  runHooks('onSetup', state, legacy);
  state.turn.actionsLeft = actionsPerTurn(state, first.id);
  return state;
}
