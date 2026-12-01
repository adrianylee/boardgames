// The GameEvent tags a base game emits, with the data keys each one always carries.
// docs/engine-events.md documents the same table and test/engine/eventTags.test.ts keeps the two in sync.
export const BASE_EVENT_TAGS = {
  setup: ['first', 'epidemics', 'players'],
  turn: ['player'],
  move: ['player', 'from', 'to', 'via', 'by'],
  infect: ['city', 'disease', 'source', 'index', 'of'],
  cubes: ['city', 'disease', 'n', 'total', 'source'],
  cubesPrevented: ['city', 'disease', 'source', 'reason'],
  outbreak: ['city', 'disease', 'count', 'chain', 'cause'],
  epidemic: ['step', 'ordinal', 'of', 'rate', 'rateIndex', 'city', 'disease', 'cards'],
  draw: ['player', 'card'],
  discard: ['player', 'card'],
  station: ['city', 'removed', 'by'],
  treat: ['player', 'city', 'disease', 'n', 'remaining', 'auto'],
  share: ['from', 'to', 'city', 'players', 'by'],
  cure: ['player', 'disease', 'cards'],
  eradicate: ['disease'],
  event: ['event', 'player'],
  store: ['player', 'event'],
  forecast: ['player', 'cards'],
  forecastOrdered: ['player'],
  removeInfectionCard: ['city'],
  quietNight: ['player'],
  infectSkipped: ['player'],
  consent: ['player', 'accept'],
  win: ['reason'],
  lose: ['reason'],
} as const satisfies Record<string, readonly string[]>;

export type BaseEventTag = keyof typeof BASE_EVENT_TAGS;
export type CubeSource = 'setup' | 'infect' | 'epidemic' | 'outbreak';
export type MoveVia = 'drive' | 'directFlight' | 'charterFlight' | 'shuttleFlight' | 'dispatch' | 'opsMove' | 'airlift';
