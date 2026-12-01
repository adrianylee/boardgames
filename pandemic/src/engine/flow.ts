// The turn state machine: actions -> draw -> infect -> next player.
//
// `advance` is the only place that decides what happens next, and it derives that from state alone:
//   1. outbreak queue, then the epidemic stage, then queued epidemics    (job flags in turn.used)
//   2. a player over their hand limit                                    (discardForLimit)
//   3. the phase: draw, then infect cards one by one, then the next player's turn
// Each windowed job (an outbreak, the epidemic infect, an infection card) first opens an eventWindow when
// some player holds a playable event. Because the next step is always re-derived, any decision that
// replaces `pending` (Forecast, consent) restores the interrupted step by calling `advance` again.
import { DISEASES, NEIGHBORS } from '../data/map.ts';
import type { CityId, Disease } from '../data/map.ts';
import { CUBES_PER_CITY, INFECTION_RATES, MAX_OUTBREAKS, colorOf, cityName, cubesOnBoard, epidemicCounts, lose, mustPlayer, say } from './board.ts';
import { actionsPerTurn, cubesBlocked, autoTreats, eventDef, handLimit, placedInstead, runHooks } from './extensions.ts';
import type { CubeSource } from './eventTags.ts';
import { shuffle } from './rng.ts';
import type { EventId } from '../legacy/ids.ts';
import type { GameState, Pending, PlayerId } from './types.ts';

const QUEUE = 'q:';
const STAGE_INFECT = 'ep:infect';
const STAGE_INTENSIFY = 'ep:intensify';
const DREW = 'drew';
const EPIDEMIC_DONE = 'ep:done';

type Job = { k: 'outbreak' } | { k: 'epInfect' } | { k: 'intensify' } | { k: 'increase' } | { k: 'infectCard' };

const queuedOutbreaks = (g: GameState): Array<{ city: CityId; disease: Disease; cause: CityId | null }> =>
  g.turn.used.filter((u) => u.startsWith(QUEUE)).map((u) => {
    const [, city, disease, cause] = u.split(':');
    return { city: city as CityId, disease: disease as Disease, cause: (cause || null) as CityId | null };
  });

/** Cities waiting to outbreak in the current chain, in the order they will resolve. */
export const queuedOutbreakCities = (g: GameState): CityId[] => queuedOutbreaks(g).map((o) => o.city);

/** Moves the queued outbreaks of `first` to the front of the queue, in that order (the 8-outbreak cap choice). */
export function prioritizeOutbreaks(g: GameState, first: CityId[]): void {
  const entries = g.turn.used.filter((u) => u.startsWith(QUEUE));
  const rank = (u: string) => {
    const i = first.indexOf(u.split(':')[1] as CityId);
    return i < 0 ? first.length : i;
  };
  const sorted = [...entries].sort((a, b) => rank(a) - rank(b));
  g.turn.used = [...g.turn.used.filter((u) => !u.startsWith(QUEUE)), ...sorted];
}

// ---------- cubes and outbreaks ----------

/** `cause` is the city whose outbreak spilled into `city`, for the outbreak event's data. */
export function placeCubes(g: GameState, city: CityId, disease: Disease, n: number, source: CubeSource = 'infect', cause: CityId | null = null): void {
  const here = g.cities[city].cubes;
  let placed = 0;
  const report = () => {
    if (placed > 0) say(g, `${placed} ${disease} cube${placed === 1 ? '' : 's'} placed in ${cityName(city)}.`, 'cubes', { city, disease, n: placed, total: here[disease], source });
    placed = 0;
  };
  for (let i = 0; i < n && g.status === 'playing'; i++) {
    const eradicated = g.cures[disease] === 'eradicated';
    if (eradicated || cubesBlocked(g, city, disease)) {
      report();
      say(g, `No ${disease} cube is placed in ${cityName(city)}.`, 'cubesPrevented', { city, disease, source, reason: eradicated ? 'eradicated' : 'protected' });
      return;
    }
    if (placedInstead(g, city, disease)) continue;
    if (here[disease] >= CUBES_PER_CITY) {
      report();
      queueOutbreak(g, city, disease, cause);
      return;
    }
    if (g.cubeSupply[disease] <= 0) {
      report();
      lose(g, 'cubes', `No ${disease} cubes left to place in ${cityName(city)}. The disease has overrun the world.`);
      return;
    }
    here[disease]++;
    g.cubeSupply[disease]--;
    placed++;
  }
  report();
}

function queueOutbreak(g: GameState, city: CityId, disease: Disease, cause: CityId | null): void {
  if (g.outbreakChain.includes(city)) return;
  g.outbreakChain.push(city);
  g.turn.used.push(`${QUEUE}${city}:${disease}:${cause ?? ''}`);
}

function outbreakStep(g: GameState): void {
  const head = queuedOutbreaks(g)[0];
  if (!head) return;
  g.turn.used.splice(g.turn.used.indexOf(`${QUEUE}${head.city}:${head.disease}:${head.cause ?? ''}`), 1);
  g.outbreaks++;
  const chain = g.outbreakChain.length - queuedOutbreaks(g).length;
  say(g, `Outbreak of ${head.disease} in ${cityName(head.city)} (${g.outbreaks}).`, 'outbreak', { city: head.city, disease: head.disease, count: g.outbreaks, chain, cause: head.cause });
  runHooks('onOutbreak', g, head.city, head.disease);
  if (g.outbreaks >= MAX_OUTBREAKS) {
    lose(g, 'outbreaks', 'Eight outbreaks have occurred. The world is in panic.');
    return;
  }
  for (const next of NEIGHBORS[head.city]) {
    if (g.status !== 'playing') return;
    if (g.outbreakChain.includes(next)) continue;
    placeCubes(g, next, head.disease, 1, 'outbreak', head.city);
  }
}

// ---------- infection and epidemics ----------

function drawInfectionCard(g: GameState): CityId | undefined {
  if (g.infectionDeck.length === 0) {
    g.infectionDeck = shuffle(g, g.infectionDiscard);
    g.infectionDiscard = [];
  }
  const city = g.infectionDeck.shift();
  if (city) g.infectionDiscard.push(city);
  return city;
}

function flipInfection(g: GameState): void {
  const city = drawInfectionCard(g);
  if (!city) return;
  const of = INFECTION_RATES[g.infectionRateIndex] ?? 4;
  say(g, `Infection: ${cityName(city)}.`, 'infect', { city, disease: colorOf(city), source: 'infect', index: of - g.turn.infectRemaining, of });
  placeCubes(g, city, colorOf(city), 1);
}

function increaseStep(g: GameState): void {
  g.infectionRateIndex = Math.min(INFECTION_RATES.length - 1, g.infectionRateIndex + 1);
  g.turn.used.push(STAGE_INFECT);
  say(g, `Epidemic: infection rate is now ${INFECTION_RATES[g.infectionRateIndex]}.`, 'epidemic', epidemicData(g, 'increase'));
  runHooks('onEpidemic', g);
}

function epidemicInfectStep(g: GameState): void {
  g.turn.used.splice(g.turn.used.indexOf(STAGE_INFECT), 1);
  g.turn.used.push(STAGE_INTENSIFY);
  const city = g.infectionDeck.pop() ?? g.infectionDiscard.pop();
  if (!city) return;
  g.infectionDiscard.push(city);
  const disease = colorOf(city);
  say(g, `Epidemic infects ${cityName(city)}.`, 'epidemic', epidemicData(g, 'infect', { city, disease }));
  placeCubes(g, city, disease, 3, 'epidemic');
}

function intensifyStep(g: GameState): void {
  g.turn.used.splice(g.turn.used.indexOf(STAGE_INTENSIFY), 1);
  const data = epidemicData(g, 'intensify', { cards: g.infectionDiscard.length });
  g.infectionDeck = [...shuffle(g, g.infectionDiscard), ...g.infectionDeck];
  g.infectionDiscard = [];
  g.turn.epidemicsQueued--;
  g.turn.used.push(EPIDEMIC_DONE);
  say(g, 'Intensify: the infection discard was shuffled onto the infection deck.', 'epidemic', data);
}

/**
 * Every epidemic event carries the same keys so the UI can group the three steps. `ordinal` is which epidemic
 * of the game this is (1-based); it is computed while this epidemic still counts in `epidemicsQueued`.
 */
function epidemicData(g: GameState, step: 'increase' | 'infect' | 'intensify', extra: { city?: CityId; disease?: Disease; cards?: number } = {}): Record<string, unknown> {
  const { total, left } = epidemicCounts(g);
  return {
    step,
    ordinal: total - left - g.turn.epidemicsQueued + 1,
    of: total,
    rate: INFECTION_RATES[g.infectionRateIndex],
    rateIndex: g.infectionRateIndex,
    city: extra.city ?? null,
    disease: extra.disease ?? null,
    cards: extra.cards ?? null,
  };
}

// ---------- draw ----------

function drawStep(g: GameState): void {
  const p = mustPlayer(g, g.turn.player);
  if (g.playerDeck.length < 2) {
    lose(g, 'playerDeck', 'The player deck cannot supply two cards. Time has run out.');
    return;
  }
  for (let i = 0; i < 2; i++) {
    const card = g.playerDeck.shift()!;
    if (card.kind === 'epidemic') {
      g.turn.epidemicsQueued++;
      // Base rulebook p6: resolved Epidemic cards are removed from the game. Legacy discards them.
      (g.mode === 'base' ? g.removedFromGame : g.playerDiscard).push(card);
      say(g, `${p.name} drew an Epidemic.`, 'draw', { player: p.id, card });
    } else {
      p.hand.push(card);
      say(g, `${p.name} drew ${card.kind === 'city' ? cityName(card.city) : card.kind === 'event' ? card.event : card.kind}.`, 'draw', { player: p.id, card });
    }
    runHooks('onDraw', g, p.id, card);
  }
  g.turn.used.push(DREW);
}

function startInfect(g: GameState): void {
  g.turn.phase = 'infect';
  if (g.oneQuietNight) {
    g.oneQuietNight = false;
    g.turn.infectRemaining = 0;
    say(g, 'One Quiet Night: no infection cards this turn.', 'infectSkipped', { player: g.turn.player });
  } else {
    g.turn.infectRemaining = INFECTION_RATES[g.infectionRateIndex] ?? 4;
  }
}

function endTurn(g: GameState): void {
  runHooks('onTurnEnd', g, g.turn.player);
  const i = g.players.findIndex((p) => p.id === g.turn.player);
  for (let step = 1; step <= g.players.length; step++) {
    const next = g.players[(i + step) % g.players.length]!;
    if (next.lost) continue;
    g.turn = { player: next.id, actionsLeft: actionsPerTurn(g, next.id), phase: 'actions', used: [], infectRemaining: 0, epidemicsQueued: 0 };
    say(g, `${next.name}'s turn.`, 'turn', { player: next.id });
    runHooks('onTurnStart', g, next.id);
    return;
  }
}

// ---------- jobs ----------

function nextEpidemicJob(g: GameState): Job | null {
  if (queuedOutbreaks(g).length > 0) return { k: 'outbreak' };
  if (g.turn.used.includes(STAGE_INFECT)) return { k: 'epInfect' };
  if (g.turn.used.includes(STAGE_INTENSIFY)) return { k: 'intensify' };
  if (g.turn.epidemicsQueued > 0) return { k: 'increase' };
  return null;
}

type Window = Extract<Pending, { t: 'eventWindow' }>;
type AllEvents = (e: EventId) => boolean;
const ANY: AllEvents = () => true;
const RESILIENT_ONLY: AllEvents = (e) => e === 'resilientPopulation';

/**
 * Where the engine pauses for event cards during the draw and infect steps, per mode.
 * Base follows rulebook p7: events may not be played between drawing a card and resolving it, so there is no
 * window inside an epidemic or before an outbreak. They may be played between infection cards, between two
 * epidemics drawn together, and (Resilient Population only, by its card text) between an epidemic's Infect and
 * Intensify steps. Legacy keeps the windows its rules were built on: before each infection card, before the
 * epidemic Infect step, and before each outbreak.
 */
const WINDOWS: Record<GameState['mode'], (g: GameState, job: Job) => { pending: Window; events: AllEvents } | null> = {
  base: (g, job) => {
    switch (job.k) {
      case 'infectCard': return { pending: { t: 'eventWindow', reason: 'infectCard' }, events: ANY };
      case 'intensify': return { pending: { t: 'eventWindow', reason: 'epidemicInfect' }, events: RESILIENT_ONLY };
      case 'increase': return g.turn.used.includes(EPIDEMIC_DONE) ? { pending: { t: 'eventWindow', reason: 'epidemicInfect' }, events: ANY } : null;
      default: return null;
    }
  },
  legacy: (g, job) => {
    switch (job.k) {
      case 'outbreak': return { pending: { t: 'eventWindow', reason: 'outbreak', city: queuedOutbreaks(g)[0]?.city }, events: ANY };
      case 'epInfect': return { pending: { t: 'eventWindow', reason: 'epidemicInfect' }, events: ANY };
      case 'infectCard': return { pending: { t: 'eventWindow', reason: 'infectCard' }, events: ANY };
      default: return null;
    }
  },
};

/** Which event cards the open eventWindow admits. Every event outside a window. */
export function windowAdmits(g: GameState, event: EventId): boolean {
  if (g.pending?.t !== 'eventWindow') return true;
  const job = windowJob(g, g.pending);
  return job ? (WINDOWS[g.mode](g, job)?.events ?? ANY)(event) : true;
}

/** The step an open window guards, re-derived from state. An `epidemicInfect` window guards whichever epidemic step is next. */
function windowJob(g: GameState, w: Window): Job | null {
  if (w.reason === 'outbreak') return { k: 'outbreak' };
  if (w.reason === 'infectCard') return { k: 'infectCard' };
  return nextEpidemicJob(g);
}

function runJob(g: GameState, job: Job): void {
  switch (job.k) {
    case 'outbreak': return outbreakStep(g);
    case 'epInfect': return epidemicInfectStep(g);
    case 'intensify': return intensifyStep(g);
    case 'increase': return increaseStep(g);
    case 'infectCard':
      g.turn.infectRemaining--;
      return flipInfection(g);
  }
}

/** The player passed on an open eventWindow: perform the step it was guarding. */
export function runWindowStep(g: GameState, w: Window): void {
  const job = windowJob(g, w);
  if (job) runJob(g, job);
}

function anyPlayableEvent(g: GameState, admits: AllEvents): boolean {
  for (const p of g.players) {
    if (p.lost) continue;
    const held = [...p.hand, ...(p.stored ? [p.stored] : [])];
    if (held.some((c) => c.kind === 'event' && admits(c.event) && eventDef(c.event)?.playable(g))) return true;
  }
  return false;
}

function overLimit(g: GameState): PlayerId | null {
  const start = Math.max(0, g.players.findIndex((p) => p.id === g.turn.player));
  for (let k = 0; k < g.players.length; k++) {
    const p = g.players[(start + k) % g.players.length]!;
    if (!p.lost && p.hand.length > handLimit(g, p.id)) return p.id;
  }
  return null;
}

export function advance(g: GameState): void {
  for (let guard = 0; g.status === 'playing' && !g.pending; guard++) {
    if (guard > 5000) throw new Error('engine invariant: advance did not settle');
    let job = nextEpidemicJob(g);
    if (!job) {
      if (g.outbreakChain.length > 0) g.outbreakChain = [];
      const over = overLimit(g);
      if (over) {
        g.pending = { t: 'discardForLimit', player: over };
        return;
      }
      const t = g.turn;
      if (t.phase === 'draw') {
        if (t.used.includes(DREW)) startInfect(g);
        else drawStep(g);
        continue;
      }
      if (t.phase !== 'infect') return;
      if (t.infectRemaining <= 0) {
        endTurn(g);
        return;
      }
      job = { k: 'infectCard' };
    }
    if (job.k === 'outbreak') {
      runHooks('beforeOutbreak', g);
      if (g.pending || g.status !== 'playing') continue;
    }
    const w = WINDOWS[g.mode](g, job);
    if (w && anyPlayableEvent(g, w.events)) {
      g.pending = w.pending;
      return;
    }
    runJob(g, job);
  }
  if (g.status !== 'playing') {
    g.pending = null;
    g.turn.phase = 'ended';
  }
}

/** Idempotent consistency pass: auto-treat, eradication, victory. Runs after every accepted input. */
export function normalize(g: GameState): void {
  for (const p of g.players) {
    for (const d of DISEASES) {
      const here = g.cities[p.city].cubes;
      if (here[d] > 0 && autoTreats(g, p.id, d)) {
        g.cubeSupply[d] += here[d];
        say(g, `${p.name} clears ${here[d]} ${d} cube(s) from ${cityName(p.city)}.`, 'treat', { player: p.id, city: p.city, disease: d, n: here[d], remaining: 0, auto: true });
        here[d] = 0;
      }
    }
  }
  for (const d of DISEASES) {
    if (g.cures[d] === 'cured' && cubesOnBoard(g, d) === 0) {
      g.cures[d] = 'eradicated';
      say(g, `${d} is eradicated.`, 'eradicate', { disease: d });
    }
  }
  if (g.status === 'playing' && DISEASES.every((d) => g.cures[d] !== 'uncured')) {
    g.status = 'won';
    g.pending = null;
    g.turn.phase = 'ended';
    say(g, 'All four diseases are cured. The world is saved.', 'win', { reason: 'cures' });
  }
}
