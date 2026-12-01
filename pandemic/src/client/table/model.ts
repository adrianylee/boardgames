// Pure view model of the table HUD: no DOM. Everything here runs under node --test.
import { CITY_BY_ID, DISEASES, isAdjacent } from '../../data/map.ts';
import type { CityId, Disease } from '../../data/map.ts';
import type { Action, ActionOption, Card, GameView, Pending, PlayerId, PlayerState, RoleId } from '../../engine/types.ts';
import type { EventId } from '../../legacy/ids.ts';

export const INFECTION_RATES = [2, 2, 2, 3, 3, 4, 4] as const;
export const MAX_OUTBREAKS = 8;
export const HAND_LIMIT = 7;

export const humanize = (id: string): string => id.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
export const cityName = (id: CityId): string => CITY_BY_ID[id]?.name ?? humanize(id);
export const cityColour = (id: CityId): Disease => CITY_BY_ID[id].color;
export const sameCard = (a: Card, b: Card): boolean => JSON.stringify(a) === JSON.stringify(b);

export const EVENT_NAMES: Record<string, string> = {
  airlift: 'Airlift',
  forecast: 'Forecast',
  governmentGrant: 'Government Grant',
  oneQuietNight: 'One Quiet Night',
  resilientPopulation: 'Resilient Population',
};
export const eventName = (e: string): string => EVENT_NAMES[e] ?? humanize(e);

export function cardName(c: Card): string {
  switch (c.kind) {
    case 'city': return cityName(c.city);
    case 'event': return eventName(c.event);
    case 'epidemic': return 'Epidemic';
    case 'equipment': return humanize(c.equipment);
  }
}

/** Hand order shown in the tray: city cards by disease then name, then events. */
export function sortHand(hand: readonly Card[]): Card[] {
  const rank = (c: Card): number => (c.kind === 'city' ? DISEASES.indexOf(cityColour(c.city)) : c.kind === 'event' ? 10 : 11);
  return [...hand].sort((a, b) => rank(a) - rank(b) || cardName(a).localeCompare(cardName(b)));
}

// ---------- who acts ----------

/** The player a pending decision waits on, else the turn player. `null` when anyone at the table may answer. */
export function waitingOn(v: Pick<GameView, 'pending' | 'turn' | 'status'>): PlayerId | null {
  if (v.status !== 'playing') return null;
  const p = v.pending;
  if (!p) return v.turn.player;
  switch (p.t) {
    case 'consent': return p.responder;
    case 'discardForLimit': case 'forecast': case 'chooseCard': return p.player;
    default: return v.turn.player;
  }
}

export interface PendingView {
  title: string;
  detail: string;
  /** null when anyone may resolve it */
  waitingOn: PlayerId | null;
  mine: boolean;
}

export function describePending(v: GameView): PendingView | null {
  const p = v.pending;
  if (!p) return null;
  const name = (id: PlayerId): string => v.players.find((x) => x.id === id)?.name ?? id;
  const who = waitingOn(v);
  const anyone = p.t === 'eventWindow' || p.t === 'tableRule' || p.t === 'chooseOutbreakOrder';
  const mine = v.viewer !== null && (anyone || who === v.viewer);
  const waiting = anyone ? null : who;
  switch (p.t) {
    case 'consent': return { title: 'Request', detail: p.prompt, waitingOn: waiting, mine };
    case 'discardForLimit': return { title: 'Hand limit', detail: `${name(p.player)} holds more than ${HAND_LIMIT} cards and must discard or play an event.`, waitingOn: waiting, mine };
    case 'forecast': return { title: 'Forecast', detail: `${name(p.player)} puts the top infection cards back in any order.`, waitingOn: waiting, mine };
    case 'eventWindow': {
      const why = p.reason === 'infectCard' ? 'before the next infection card is flipped' : p.reason === 'epidemicInfect' ? 'between epidemic steps' : `before the outbreak${p.city ? ` in ${cityName(p.city)}` : ''}`;
      return { title: 'Event window', detail: `Anyone may play an event card ${why}, or continue.`, waitingOn: null, mine };
    }
    case 'chooseOutbreakOrder': return { title: 'Outbreak order', detail: `Choose which of ${p.cities.map(cityName).join(', ')} breaks out next.`, waitingOn: null, mine };
    case 'chooseCard': return { title: 'Choose a card', detail: p.prompt, waitingOn: waiting, mine };
    case 'tableRule': return { title: 'Table rule', detail: p.prompt, waitingOn: null, mine };
  }
}

// ---------- action window ----------

export type GroupId = 'move' | 'treat' | 'share' | 'cure' | 'build' | 'role' | 'event';
export type RowKind = 'drive' | 'direct' | 'charter' | 'shuttle' | 'treat' | 'give' | 'take' | 'cure' | 'build' | 'dispatch' | 'ops' | 'store' | 'event';
/** How a row's option is chosen: on the globe, from a list, a pawn then the globe, or a hand card then the globe. */
export type PickMode = 'map' | 'list' | 'pawnMap' | 'cardMap';

interface RowDef {
  group: GroupId;
  title: string;
  hint: string;
  pick: PickMode;
  matches: (a: Action) => boolean;
}

const ROWS: Record<Exclude<RowKind, 'event'>, RowDef> = {
  drive: { group: 'move', title: 'Drive / Ferry', hint: 'Move to a connected city.', pick: 'map', matches: (a) => a.t === 'drive' },
  direct: { group: 'move', title: 'Direct Flight', hint: 'Discard a city card to fly to that city.', pick: 'map', matches: (a) => a.t === 'directFlight' },
  charter: { group: 'move', title: 'Charter Flight', hint: 'Discard the card of your city to fly anywhere.', pick: 'map', matches: (a) => a.t === 'charterFlight' },
  shuttle: { group: 'move', title: 'Shuttle Flight', hint: 'Fly between research stations.', pick: 'map', matches: (a) => a.t === 'shuttleFlight' },
  treat: { group: 'treat', title: 'Treat Disease', hint: 'Remove a cube here (all of a cured colour).', pick: 'list', matches: (a) => a.t === 'treat' },
  give: { group: 'share', title: 'Give Knowledge', hint: 'Give the card of this city to a player here.', pick: 'list', matches: (a) => a.t === 'share' && a.direction === 'give' },
  take: { group: 'share', title: 'Take Knowledge', hint: 'Take the card of this city from a player here.', pick: 'list', matches: (a) => a.t === 'share' && a.direction === 'take' },
  cure: { group: 'cure', title: 'Discover a Cure', hint: 'At a research station, discard 5 cards of one colour.', pick: 'list', matches: (a) => a.t === 'cure' },
  build: { group: 'build', title: 'Build Research Station', hint: 'Discard the card of your city to build here.', pick: 'list', matches: (a) => a.t === 'buildStation' },
  dispatch: { group: 'role', title: 'Dispatch a pawn', hint: 'Move any pawn as if it were yours, or to another pawn.', pick: 'pawnMap', matches: (a) => a.t === 'dispatcherMove' },
  ops: { group: 'role', title: 'Operations move', hint: 'Once per turn, from a station to any city by discarding any city card.', pick: 'cardMap', matches: (a) => a.t === 'opsMove' },
  store: { group: 'role', title: 'Store an event', hint: 'Take an event card from the player discard onto this role card.', pick: 'list', matches: (a) => a.t === 'contingencyTake' },
};

const EVENT_PICK: Record<string, PickMode> = { airlift: 'pawnMap', governmentGrant: 'map', resilientPopulation: 'list', forecast: 'list', oneQuietNight: 'list' };
const EVENT_HINT: Record<string, string> = {
  airlift: 'Move any pawn to any city.',
  governmentGrant: 'Build a research station in any city.',
  resilientPopulation: 'Remove a card from the infection discard.',
  forecast: 'Look at and reorder the top 6 infection cards.',
  oneQuietNight: 'Skip the next Infect Cities step.',
};

const ROLE_ROWS: Partial<Record<RoleId, RowKind[]>> = {
  dispatcher: ['dispatch'],
  operationsExpert: ['ops'],
  contingencyPlanner: ['store'],
};

export const GROUP_TITLES: Record<GroupId, string> = { move: 'Move', treat: 'Treat', share: 'Share', cure: 'Cure', build: 'Build', role: 'Role abilities', event: 'Events' };
const GROUP_ORDER: GroupId[] = ['move', 'treat', 'share', 'cure', 'build', 'role', 'event'];

export interface ActionRow {
  /** unique key: the row kind, or `event:<id>` */
  key: string;
  kind: RowKind;
  group: GroupId;
  title: string;
  hint: string;
  pick: PickMode;
  event: EventId | null;
  options: ActionOption[];
  /** why the row is greyed; null when it has options */
  reason: string | null;
}

export interface ActionGroup {
  id: GroupId;
  title: string;
  rows: ActionRow[];
}

export interface ActionWindow {
  me: PlayerState | null;
  myTurn: boolean;
  actionsLeft: number;
  /** the reason every turn action is unavailable right now, or null */
  gate: string | null;
  groups: ActionGroup[];
  /** options answering the pending decision (not events) */
  decisions: ActionOption[];
  endTurn: ActionOption | null;
}

const stationAt = (v: GameView, c: CityId): boolean => v.cities[c]?.structures.researchStation.present ?? false;
const holds = (p: PlayerState, c: CityId): boolean => p.hand.some((x) => x.kind === 'city' && x.city === c);
const handCities = (p: PlayerState): CityId[] => p.hand.flatMap((c) => (c.kind === 'city' ? [c.city] : []));

export function turnGate(v: GameView, me: PlayerState | null): string | null {
  if (v.status !== 'playing') return 'The game is over.';
  if (!me) return 'You are watching this game.';
  if (v.pending) return `Waiting on a decision: ${describePending(v)?.title ?? v.pending.t}.`;
  if (v.turn.player !== me.id) return `It is ${v.players.find((p) => p.id === v.turn.player)?.name ?? 'another player'}'s turn.`;
  if (v.turn.phase !== 'actions') return `The turn is in the ${v.turn.phase} phase.`;
  if (v.turn.actionsLeft <= 0) return 'No actions left this turn.';
  return null;
}

/** Why a turn-action row has no legal option, given the turn itself is open to the viewer. */
function rowReason(kind: RowKind, v: GameView, me: PlayerState): string {
  const here = me.city;
  const others = v.players.filter((p) => p.id !== me.id && !p.lost && p.city === here);
  switch (kind) {
    case 'drive': return 'Every route from here is blocked.';
    case 'direct': return 'You hold no city card to fly to.';
    case 'charter': return `Needs the ${cityName(here)} card.`;
    case 'shuttle': return stationAt(v, here) ? 'No other research station to fly to.' : 'No research station in this city.';
    case 'treat': return 'No disease cubes in this city.';
    case 'give':
      if (!others.length) return 'No other player is in this city.';
      return me.role === 'researcher' ? 'You hold no city card to give.' : `You do not hold the ${cityName(here)} card.`;
    case 'take':
      if (!others.length) return 'No other player is in this city.';
      return `Nobody here can give you a card (${cityName(here)} card needed).`;
    case 'cure': {
      if (!stationAt(v, here)) return 'You must be at a research station.';
      const need = me.role === 'scientist' ? 4 : 5;
      if (DISEASES.every((d) => v.cures[d] !== 'uncured')) return 'Every disease is cured.';
      return `Needs ${need} cards of one uncured colour.`;
    }
    case 'build':
      if (stationAt(v, here)) return 'This city already has a research station.';
      return `Needs the ${cityName(here)} card.`;
    case 'dispatch': return 'No pawn can be dispatched right now.';
    case 'ops':
      if (v.turn.used.includes('opsMove')) return 'Already used this turn.';
      if (!stationAt(v, here)) return 'Start at a research station.';
      return 'Needs a city card to discard.';
    case 'store':
      if (me.stored) return 'An event is already stored.';
      return 'No event card in the player discard.';
    case 'event': return 'Not playable right now.';
  }
}

function eventReason(event: EventId, v: GameView, me: PlayerState | null, holder: PlayerState | undefined): string {
  if (v.status !== 'playing') return 'The game is over.';
  if (!me || holder?.id !== me.id) return holder ? `Held by ${holder.name}.` : 'Not in a hand.';
  if (v.pending && v.pending.t !== 'eventWindow' && v.pending.t !== 'discardForLimit') return 'Events cannot be played during this decision.';
  if (event === 'forecast' && v.infectionDeckCount === 0) return 'The infection deck is empty.';
  if (event === 'resilientPopulation' && v.infectionDiscard.length === 0) return 'The infection discard is empty.';
  if (v.pending?.t === 'eventWindow') return 'Only Resilient Population may be played now.';
  return 'Not playable right now.';
}

export function actionWindow(v: GameView): ActionWindow {
  const me = v.players.find((p) => p.id === v.viewer) ?? null;
  const gate = turnGate(v, me);
  const turnOptions = v.pending ? [] : v.options.filter((o) => o.action.t !== 'playEvent');
  const rowsFor = (kinds: Array<Exclude<RowKind, 'event'>>): ActionRow[] =>
    kinds.map((kind) => {
      const def = ROWS[kind];
      const options = turnOptions.filter((o) => def.matches(o.action));
      const reason = options.length ? null : gate ?? (me ? rowReason(kind, v, me) : 'You are watching this game.');
      return { key: kind, kind, group: def.group, title: def.title, hint: def.hint, pick: def.pick, event: null, options, reason };
    });

  const base: Array<Exclude<RowKind, 'event'>> = ['drive', 'direct', 'charter', 'shuttle', 'treat', 'give', 'take', 'cure', 'build'];
  const roleKinds = (me ? ROLE_ROWS[me.role] ?? [] : []) as Array<Exclude<RowKind, 'event'>>;
  const rows = [...rowsFor(base), ...rowsFor(roleKinds), ...eventRows(v, me)];

  const groups = GROUP_ORDER.map((id) => ({ id, title: GROUP_TITLES[id], rows: rows.filter((r) => r.group === id) }));
  const decisions = v.pending ? v.options.filter((o) => o.action.t !== 'playEvent') : [];
  return {
    me,
    myTurn: !!me && v.turn.player === me.id && v.status === 'playing',
    actionsLeft: v.turn.actionsLeft,
    gate,
    groups,
    decisions,
    endTurn: v.pending ? null : v.options.find((o) => o.action.t === 'endActions') ?? null,
  };
}

/** One row per event card in play anywhere (hands and stored), the viewer's first. */
function eventRows(v: GameView, me: PlayerState | null): ActionRow[] {
  const held: Array<{ event: EventId; holder: PlayerState }> = [];
  const seen = new Set<string>();
  const order = me ? [me, ...v.players.filter((p) => p.id !== me.id)] : v.players;
  for (const p of order) {
    for (const c of [...p.hand, ...(p.stored ? [p.stored] : [])]) {
      if (c.kind !== 'event' || seen.has(c.event)) continue;
      seen.add(c.event);
      held.push({ event: c.event, holder: p });
    }
  }
  return held.map(({ event, holder }) => {
    const options = v.options.filter((o) => o.action.t === 'playEvent' && o.action.event === event);
    return {
      key: `event:${event}`,
      kind: 'event' as const,
      group: 'event' as const,
      title: eventName(event),
      hint: EVENT_HINT[event] ?? '',
      pick: EVENT_PICK[event] ?? 'list',
      event,
      options,
      reason: options.length ? null : eventReason(event, v, me, holder),
    };
  });
}

// ---------- undo and confirm turn ----------

export const ACTIONS_PER_TURN = 4;

/** The room fields that steer Undo and Confirm turn (see docs/PROTOCOL.md). Optional so older frames still render. */
export interface UndoRoom {
  canUndo?: boolean;
  undoLabel?: string | null;
  opts?: { touchMove?: boolean };
}

export interface TurnControls {
  /** the viewer is the turn player, in the actions phase, with no decision open */
  mine: boolean;
  touchMove: boolean;
  actionsLeft: number;
  /** "Undo: Drive to Chicago", or null when there is nothing the viewer may undo */
  undo: string | null;
  /** every action is spent and the turn waits on Confirm turn */
  awaitingConfirm: boolean;
  /** the line on the floating confirm bar */
  status: string | null;
  /** "End turn early" is offered (actions remain) */
  endEarly: boolean;
  /** text of the confirm dialog for ending early; null when it ends at once (touch move) */
  endEarlyPrompt: string | null;
}

export function turnControls(v: GameView, room: UndoRoom): TurnControls {
  const touchMove = room.opts?.touchMove ?? false;
  const left = v.turn.actionsLeft;
  const mine = v.status === 'playing' && v.viewer !== null && v.turn.player === v.viewer && v.turn.phase === 'actions' && !v.pending;
  const canEnd = mine && v.options.some((o) => o.action.t === 'endActions');
  const undo = mine && !touchMove && room.canUndo && room.undoLabel ? `Undo: ${room.undoLabel}` : null;
  const awaitingConfirm = canEnd && left <= 0;
  const total = Math.max(ACTIONS_PER_TURN, left);
  return {
    mine,
    touchMove,
    actionsLeft: left,
    undo,
    awaitingConfirm,
    status: awaitingConfirm ? `${total} of ${total} actions used. ${undo ? 'Undo or Confirm turn.' : 'Confirm turn.'}` : null,
    endEarly: canEnd && left > 0,
    endEarlyPrompt: canEnd && left > 0 && !touchMove ? `You have ${left} action${left === 1 ? '' : 's'} left. End your turn?` : null,
  };
}

// ---------- picking on the globe ----------

/** What the viewer has armed: a row, plus the pawn or hand card a two-step pick has chosen. */
export interface Armed {
  key: string;
  pawn?: PlayerId;
  discard?: CityId;
}

export function destinationOf(a: Action): CityId | null {
  switch (a.t) {
    case 'drive': case 'directFlight': case 'charterFlight': case 'shuttleFlight': case 'dispatcherMove': case 'opsMove':
      return a.to;
    case 'playEvent':
      return a.event === 'resilientPopulation' ? null : a.args?.to ?? a.args?.city ?? null;
    default:
      return null;
  }
}

const pawnOf = (a: Action): PlayerId | null => (a.t === 'dispatcherMove' ? a.pawn : a.t === 'playEvent' ? a.args?.pawn ?? null : null);

/** Pawns a two-step row may move. */
export const pawnsOf = (row: ActionRow): PlayerId[] => [...new Set(row.options.flatMap((o) => (pawnOf(o.action) ? [pawnOf(o.action)!] : [])))];
/** Hand cards an Operations move may discard. */
export const discardsOf = (row: ActionRow): CityId[] => [...new Set(row.options.flatMap((o) => (o.action.t === 'opsMove' ? [o.action.discard] : [])))];

const BASIC_MOVES: RowKind[] = ['drive', 'direct', 'charter', 'shuttle'];

/** The options a globe click chooses among: the armed row's (after its pawn or card is chosen), else every basic move. */
export function candidates(w: ActionWindow, armed: Armed | null): ActionOption[] {
  const rows = w.groups.flatMap((g) => g.rows);
  if (!armed) return rows.filter((r) => BASIC_MOVES.includes(r.kind)).flatMap((r) => r.options);
  const row = rows.find((r) => r.key === armed.key);
  if (!row || (row.pick !== 'map' && row.pick !== 'pawnMap' && row.pick !== 'cardMap')) return [];
  if (row.pick === 'pawnMap' && !armed.pawn) return [];
  if (row.pick === 'cardMap' && !armed.discard) return [];
  return row.options.filter((o) => (!armed.pawn || pawnOf(o.action) === armed.pawn) && (!armed.discard || (o.action.t === 'opsMove' && o.action.discard === armed.discard)));
}

export function targetsOf(w: ActionWindow, armed: Armed | null): Set<CityId> {
  const out = new Set<CityId>();
  for (const o of candidates(w, armed)) {
    const d = destinationOf(o.action);
    if (d) out.add(d);
  }
  return out;
}

export type ClickOutcome = { kind: 'none' } | { kind: 'act'; option: ActionOption } | { kind: 'choose'; options: ActionOption[] };

export function resolveClick(w: ActionWindow, armed: Armed | null, city: CityId): ClickOutcome {
  const hits = candidates(w, armed).filter((o) => destinationOf(o.action) === city);
  if (hits.length === 0) return { kind: 'none' };
  if (hits.length === 1) return { kind: 'act', option: hits[0]! };
  return { kind: 'choose', options: hits };
}

// ---------- trackers, supply, piles ----------

export const infectionRate = (index: number): number => INFECTION_RATES[Math.min(Math.max(index, 0), INFECTION_RATES.length - 1)]!;

export type SupplyState = 'ok' | 'warn' | 'dead';
/** 0 cubes left loses the game the next time one is needed; 3 or fewer is one bad infection away. */
export const supplyState = (left: number): SupplyState => (left <= 0 ? 'dead' : left <= 3 ? 'warn' : 'ok');

export interface PileEntry<T> {
  item: T;
  /** 1 is the top of the pile */
  position: number;
  top: boolean;
}

/** Piles arrive oldest first (top last); the popup lists them top first. */
export function pileTopFirst<T>(pile: readonly T[]): PileEntry<T>[] {
  return [...pile].reverse().map((item, i) => ({ item, position: i + 1, top: i === 0 }));
}

export interface DeckSummary {
  playerDeck: number;
  playerDiscard: number;
  infectionDeck: number;
  infectionDiscard: number;
  removed: number;
  epidemicsLeft: number;
  epidemicsTotal: number;
  /** the next draw step loses the game */
  deckDoomed: boolean;
}

export function deckSummary(v: GameView): DeckSummary {
  const d = (v as Partial<GameView>).deck;
  const playerDeck = d?.playerDeck ?? v.playerDeckCount;
  return {
    playerDeck,
    playerDiscard: v.playerDiscard.length,
    infectionDeck: d?.infectionDeck ?? v.infectionDeckCount,
    infectionDiscard: v.infectionDiscard.length,
    removed: v.removedFromGame.length,
    epidemicsLeft: d?.epidemicsLeft ?? 0,
    epidemicsTotal: d?.epidemicsTotal ?? 0,
    deckDoomed: playerDeck < 2,
  };
}

export const supplyLimit = (v: GameView, d: Disease): number => (v as Partial<GameView>).supplyLimit?.[d] ?? 24;

export function outcomeText(v: Pick<GameView, 'status' | 'endReason'>): string {
  if (v.status === 'won') return 'All four cures discovered. Humanity is saved.';
  const why: Record<string, string> = {
    outbreaks: 'Eight outbreaks. Panic has overrun the world.',
    cubes: 'A disease ran out of cubes and spread beyond control.',
    playerDeck: 'The player deck ran out. Time is up.',
  };
  return why[v.endReason ?? ''] ?? 'The game is lost.';
}

// ---------- players ----------

export interface SeatInfo {
  name: string;
  online: boolean;
  seat: number;
}

/** Engine player ids are `p<seat>`; fall back to matching names for games created elsewhere. */
export function seatOf(p: PlayerState, index: number, seats: readonly SeatInfo[]): SeatInfo | null {
  const m = /^p(\d+)$/.exec(p.id);
  const bySeat = m ? seats.find((s) => s.seat === Number(m[1])) : undefined;
  return bySeat ?? seats.find((s) => s.name === p.name) ?? seats[index] ?? null;
}

export const isAdjacentMove = (from: CityId, to: CityId): boolean => isAdjacent(from, to);
export type { Pending };
