// Pawn movement under legacy rules: which pawn moves, whose scars and cards count (the Dispatcher's, rulebook p5), what
// forbids it, and what it costs after it happened. One `Move` model feeds both the legality check and the payment.
import { DISEASES } from '../../data/map.ts';
import type { CityId, Disease } from '../../data/map.ts';
import type { ScarId } from '../../legacy/ids.ts';
import { cityName, colorOf, getPlayer, hasStation, say } from '../board.ts';
import type { Action, Card, GameState, PlayerId, PlayerState } from '../types.ts';
import { COLLAPSING, FALLEN, RIOTING, fadedFigures, owe, panicOf, rt } from './state.ts';

export type MoveMode = 'drive' | 'direct' | 'charter' | 'shuttle' | 'military' | 'other';

export interface Move {
  pawn: PlayerId;
  /** whose scars, upgrades and cards apply */
  payer: PlayerId;
  to: CityId;
  mode: MoveMode;
  /** the card the action itself discards, if any */
  spends: CityId | null;
}

const pilot = (g: GameState, pid: PlayerId) => !!getPlayer(g, pid)?.upgrades.includes('pilot');

export function moveOf(g: GameState, actor: PlayerId, a: Action): Move | null {
  const self = (to: CityId, mode: MoveMode, spends: CityId | null): Move => ({ pawn: actor, payer: actor, to, mode, spends });
  switch (a.t) {
    case 'drive': return self(a.to, 'drive', null);
    case 'directFlight': return self(a.to, 'direct', pilot(g, actor) ? null : a.to);
    case 'charterFlight': return self(a.to, 'charter', getPlayer(g, actor)?.city ?? null);
    case 'shuttleFlight': return self(a.to, 'shuttle', null);
    case 'opsMove': return self(a.to, 'other', a.discard);
    case 'dispatcherMove': {
      const mode: MoveMode = a.mode === 'join' ? 'other' : a.mode === 'drive' ? 'drive' : a.mode;
      const spends = a.mode === 'direct' ? (pilot(g, actor) ? null : a.to) : a.mode === 'charter' ? (getPlayer(g, a.pawn)?.city ?? null) : null;
      return { pawn: a.pawn, payer: actor, to: a.to, mode, spends };
    }
    case 'playEvent':
      return a.event === 'airlift' && a.args?.pawn && a.args.to ? { pawn: a.args.pawn, payer: a.args.pawn, to: a.args.to, mode: 'other', spends: null } : null;
    case 'legacy': {
      const to = (a.args as { to?: CityId } | undefined)?.to;
      if (!to) return null;
      if (a.id === 'militaryShuttle') return self(to, 'military', null);
      if (a.id === 'structureShuttle') return self(to, 'shuttle', null);
      return null;
    }
    default: return null;
  }
}

/** Scars that forbid entering a city, whoever's action moves the pawn they apply to. */
const ENTRY_BANS: Partial<Record<ScarId, (g: GameState, city: CityId) => string | null>> = {
  panicky: (g, c) => (panicOf(g, c) >= COLLAPSING ? 'Panicky: you may never enter a fallen or collapsing city' : null),
  hobbled: (g, c) => (panicOf(g, c) >= FALLEN ? 'Hobbled: you may never enter a fallen city' : null),
  hopeless: (g, c) => (g.cities[c].structures.vaccineFactory.present ? 'Hopeless: you cannot enter a city with a vaccine factory' : null),
};

interface Payment {
  colour: Disease | null;
  reason: string;
  /** "if you have one": no card, no cost, and it never forbids the move */
  optional: boolean;
}

/** Scars that cost a card when moving. */
const MOVE_COSTS: Partial<Record<ScarId, (g: GameState, m: Move, from: CityId) => Payment | null>> = {
  fearOfSmallPlanes: (_g, m) => (m.mode === 'shuttle' ? { colour: null, reason: 'Fear of Small Planes', optional: false } : null),
  germaphobic: (g, m) => (hasStation(g, m.to) ? { colour: null, reason: 'Germaphobic', optional: true } : null),
  regretful: (g, _m, from) => (DISEASES.some((d) => g.cities[from].cubes[d] >= 3) ? { colour: null, reason: 'Regretful', optional: true } : null),
};

export const roadblocked = (g: GameState, a: CityId, b: CityId): boolean => g.roadblocks.some((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a));

function payments(g: GameState, payer: PlayerState, m: Move, from: CityId): Payment[] {
  const out: Payment[] = [];
  if (m.mode === 'drive') {
    const lvl = panicOf(g, m.to);
    if (lvl >= COLLAPSING) out.push({ colour: colorOf(m.to), reason: `entering collapsing ${cityName(m.to)}`, optional: false });
    if (lvl >= FALLEN) out.push({ colour: colorOf(m.to), reason: `entering fallen ${cityName(m.to)}`, optional: false });
    if (roadblocked(g, from, m.to) && !payer.upgrades.includes('chopperPilot')) out.push({ colour: null, reason: 'crossing a roadblock', optional: false });
  }
  for (const s of payer.scars) {
    const pay = MOVE_COSTS[s]?.(g, m, from);
    if (pay) out.push(pay);
  }
  return out.sort((x, y) => (x.colour ? 0 : 1) - (y.colour ? 0 : 1));
}

const driveKey = (pid: PlayerId) => `lg:drive:${pid}`;

/** Why this move may not be made, or null. `from` is the pawn's city before the move. */
export function moveForbidden(g: GameState, m: Move, from: CityId): string | null {
  const payer = getPlayer(g, m.payer);
  if (!payer) return null;
  for (const s of payer.scars) {
    const why = ENTRY_BANS[s]?.(g, m.to);
    if (why) return why;
  }
  if ((m.mode === 'direct' || m.mode === 'charter') && (panicOf(g, from) >= RIOTING || panicOf(g, m.to) >= RIOTING)) {
    return 'Direct and Charter Flights cannot go into or out of a rioting, collapsing or fallen city';
  }
  if (m.mode === 'drive' && payer.scars.includes('exhausted') && g.turn.used.filter((u) => u === driveKey(payer.id)).length >= 2) {
    return 'Exhausted: you may Drive/Ferry no more than 2 times on your turn';
  }
  const hand: Card[] = [...payer.hand];
  const spent = hand.findIndex((c) => c.kind === 'city' && c.city === m.spends);
  if (spent >= 0) hand.splice(spent, 1);
  const needed = payments(g, payer, m, from).filter((p) => !p.optional);
  if (needed.length > hand.length) return `this move costs ${needed.length} more card(s) than you can discard`;
  for (const d of DISEASES) {
    const want = needed.filter((p) => p.colour === d).length;
    if (want > hand.filter((c) => c.kind === 'city' && colorOf(c.city) === d).length) return `you need ${want} ${d} card(s) to enter ${cityName(m.to)} by Drive/Ferry`;
  }
  return null;
}

/** After an accepted input: charge the cards a move costs, record drives, and apply Paramilitary Escort. */
export function settleMove(g: GameState, m: Move): void {
  const from = rt(g).seen.pos[m.pawn];
  const pawn = getPlayer(g, m.pawn);
  const payer = getPlayer(g, m.payer);
  if (!from || !pawn || !payer || pawn.city === from || pawn.city !== m.to) return;
  if (m.mode === 'drive') g.turn.used.push(driveKey(payer.id));
  for (const p of payments(g, payer, m, from)) owe(g, { k: 'pay', player: payer.id, colour: p.colour, reason: p.reason });
  if (payer.upgrades.includes('paramilitaryEscort') && fadedFigures(g, from) > 0) {
    g.cities[from].legacy!.fadedFigures--;
    say(g, `Paramilitary Escort removes a Faded figure from ${cityName(from)}.`, 'faded', { city: from });
  }
}

/** Pilot: a direct flight only shows the card. The base action discarded it, so it goes back to the hand. */
export function restorePilotCard(g: GameState, actor: PlayerId, a: Action): void {
  const dest = a.t === 'directFlight' ? a.to : a.t === 'dispatcherMove' && a.mode === 'direct' ? a.to : null;
  if (!dest || !pilot(g, actor)) return;
  const i = g.playerDiscard.findLastIndex((c) => c.kind === 'city' && c.city === dest);
  if (i < 0) return;
  getPlayer(g, actor)!.hand.push(g.playerDiscard.splice(i, 1)[0]!);
  say(g, 'Pilot: the card is shown, not discarded.', 'move');
}
