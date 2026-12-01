// Base turn actions as a table keyed by action tag. Role-specific actions (opsMove, dispatcherMove,
// contingencyTake) are gated by `hasAbility`, which reads the role rows, never by a role id.
import { DISEASES, NEIGHBORS, isAdjacent } from '../data/map.ts';
import type { CityId, Disease } from '../data/map.ts';
import { ALL_CITIES, cityName, colorOf, discardFromHand, getPlayer, hasStation, holdsCity, isCityCard, mustPlayer, say, stationCities } from './board.ts';
import { buildNeedsCard, canGiveAnyCard, cardsToCure, edgeBlocked, hasAbility, treatCount } from './extensions.ts';
import type { ActionDef, Of } from './extensions.ts';
import type { ActionTag } from './extensions.ts';
import type { MoveVia } from './eventTags.ts';
import type { Card, GameState, PlayerId, PlayerState } from './types.ts';

type Defs = { [K in ActionTag]?: ActionDef<Of<K>> };

const spendCity = (g: GameState, p: PlayerState, city: CityId): void => {
  discardFromHand(g, p, { kind: 'city', city });
};

const handCities = (p: PlayerState): CityId[] => p.hand.flatMap((c) => (isCityCard(c) ? [c.city] : []));
const others = (g: GameState, actor: PlayerId): PlayerState[] => g.players.filter((p) => p.id !== actor && !p.lost);
const nameOf = (g: GameState, id: PlayerId): string => getPlayer(g, id)?.name ?? id;

function placeStation(g: GameState, city: CityId, remove: CityId | undefined, by: PlayerId | null = null): void {
  const removed = g.stationsInSupply === 0 && remove ? remove : null;
  if (removed) {
    g.cities[removed].structures.researchStation.present = false;
    g.stationsInSupply++;
  }
  g.cities[city].structures.researchStation.present = true;
  g.stationsInSupply--;
  say(g, removed ? `The research station in ${cityName(removed)} was moved to ${cityName(city)}.` : `A research station was built in ${cityName(city)}.`, 'station', { city, removed, by });
}

/** Shared by Build Station and the Government Grant event. */
export function checkStationPlacement(g: GameState, city: CityId, remove: CityId | undefined): string | null {
  if (!ALL_CITIES.includes(city)) return 'unknown city';
  if (hasStation(g, city)) return 'that city already has a research station';
  if (g.stationsInSupply > 0) return remove ? 'a station may only be removed when none are left in supply' : null;
  if (!remove) return 'all six stations are built: choose one to move';
  return hasStation(g, remove) ? null : 'there is no station to remove there';
}
export { placeStation };

export function checkCureCards(g: GameState, actor: PlayerId, disease: Disease, cards: CityId[]): string | null {
  const p = mustPlayer(g, actor);
  if (new Set(cards).size !== cards.length) return 'cards must be distinct';
  if (cards.length !== cardsToCure(g, actor, disease)) return `a cure needs exactly ${cardsToCure(g, actor, disease)} cards`;
  for (const c of cards) {
    if (colorOf(c) !== disease) return `${cityName(c)} is not a ${disease} card`;
    if (!holdsCity(p, c)) return `you do not hold ${cityName(c)}`;
  }
  return null;
}

/** Subsets of size k of the player's cards of one colour, capped so the UI list stays small. */
function cureCandidates(g: GameState, actor: PlayerId, disease: Disease, cap = 12): CityId[][] {
  const need = cardsToCure(g, actor, disease);
  const pool = handCities(mustPlayer(g, actor)).filter((c) => colorOf(c) === disease);
  const out: CityId[][] = [];
  const rec = (start: number, cur: CityId[]): void => {
    if (out.length >= cap) return;
    if (cur.length === need) {
      out.push([...cur]);
      return;
    }
    for (let i = start; i < pool.length; i++) rec(i + 1, [...cur, pool[i]!]);
  };
  if (pool.length >= need) rec(0, []);
  return out;
}

/** Every pawn move in the base game goes through here, so each one emits a `move` event. */
export function movePawn(g: GameState, pid: PlayerId, to: CityId, via: MoveVia, by: PlayerId, text: string): void {
  const p = mustPlayer(g, pid);
  const from = p.city;
  p.city = to;
  say(g, text, 'move', { player: pid, from, to, via, by });
}

export const ACTIONS: Defs = {
  drive: {
    cost: () => 1,
    check: (g, actor, a) => {
      const from = mustPlayer(g, actor).city;
      if (!isAdjacent(from, a.to)) return `${cityName(a.to)} is not connected to ${cityName(from)}`;
      return edgeBlocked(g, actor, from, a.to) ? 'that route is blocked' : null;
    },
    apply: (g, actor, a) => {
      movePawn(g, actor, a.to, 'drive', actor, `${nameOf(g, actor)} drives to ${cityName(a.to)}.`);
    },
    enumerate: (g, actor) => NEIGHBORS[mustPlayer(g, actor).city].map((to) => ({ t: 'drive', to })),
    label: (_g, a) => `Drive to ${cityName(a.to)}`,
  },
  directFlight: {
    cost: () => 1,
    check: (g, actor, a) => {
      const p = mustPlayer(g, actor);
      if (p.city === a.to) return 'you are already there';
      return holdsCity(p, a.to) ? null : `you do not hold ${cityName(a.to)}`;
    },
    apply: (g, actor, a) => {
      spendCity(g, mustPlayer(g, actor), a.to);
      movePawn(g, actor, a.to, 'directFlight', actor, `${nameOf(g, actor)} flies directly to ${cityName(a.to)}.`);
    },
    enumerate: (g, actor) => handCities(mustPlayer(g, actor)).map((to) => ({ t: 'directFlight', to })),
    label: (_g, a) => `Direct flight to ${cityName(a.to)}`,
  },
  charterFlight: {
    cost: () => 1,
    check: (g, actor, a) => {
      const p = mustPlayer(g, actor);
      if (!ALL_CITIES.includes(a.to) || p.city === a.to) return 'choose a different destination';
      return holdsCity(p, p.city) ? null : `you do not hold ${cityName(p.city)}`;
    },
    apply: (g, actor, a) => {
      const p = mustPlayer(g, actor);
      spendCity(g, p, p.city);
      movePawn(g, actor, a.to, 'charterFlight', actor, `${p.name} charters a flight to ${cityName(a.to)}.`);
    },
    enumerate: (g, actor) => {
      const p = mustPlayer(g, actor);
      return holdsCity(p, p.city) ? ALL_CITIES.filter((c) => c !== p.city).map((to) => ({ t: 'charterFlight', to })) : [];
    },
    label: (_g, a) => `Charter flight to ${cityName(a.to)}`,
  },
  shuttleFlight: {
    cost: () => 1,
    check: (g, actor, a) => {
      const from = mustPlayer(g, actor).city;
      if (from === a.to) return 'you are already there';
      return hasStation(g, from) && hasStation(g, a.to) ? null : 'both cities need a research station';
    },
    apply: (g, actor, a) => {
      movePawn(g, actor, a.to, 'shuttleFlight', actor, `${nameOf(g, actor)} takes a shuttle flight to ${cityName(a.to)}.`);
    },
    enumerate: (g, actor) => {
      const from = mustPlayer(g, actor).city;
      return hasStation(g, from) ? stationCities(g).filter((c) => c !== from).map((to) => ({ t: 'shuttleFlight', to })) : [];
    },
    label: (_g, a) => `Shuttle flight to ${cityName(a.to)}`,
  },
  buildStation: {
    cost: () => 1,
    check: (g, actor, a) => {
      const p = mustPlayer(g, actor);
      if (buildNeedsCard(g, actor) && !holdsCity(p, p.city)) return `you need the ${cityName(p.city)} card`;
      return checkStationPlacement(g, p.city, a.remove);
    },
    apply: (g, actor, a) => {
      const p = mustPlayer(g, actor);
      if (buildNeedsCard(g, actor)) spendCity(g, p, p.city);
      placeStation(g, p.city, a.remove, actor);
    },
    enumerate: (g) => (g.stationsInSupply > 0 ? [{ t: 'buildStation' }] : stationCities(g).map((remove) => ({ t: 'buildStation', remove }))),
    label: (_g, a) => (a.remove ? `Build a station here, moving the one in ${cityName(a.remove)}` : 'Build a research station'),
  },
  treat: {
    cost: () => 1,
    check: (g, actor, a) => {
      const p = mustPlayer(g, actor);
      return DISEASES.includes(a.disease) && g.cities[p.city].cubes[a.disease] > 0 ? null : 'there is nothing of that colour to treat here';
    },
    apply: (g, actor, a) => {
      const p = mustPlayer(g, actor);
      const here = g.cities[p.city].cubes;
      const n = Math.min(here[a.disease], treatCount(g, actor, p.city, a.disease));
      here[a.disease] -= n;
      g.cubeSupply[a.disease] += n;
      say(g, `${p.name} treats ${a.disease} in ${cityName(p.city)} (${n} cube${n === 1 ? '' : 's'}).`, 'treat', { player: actor, city: p.city, disease: a.disease, n, remaining: here[a.disease], auto: false });
    },
    enumerate: (g, actor) => DISEASES.map((disease) => ({ t: 'treat', disease }) as const).filter((a) => g.cities[mustPlayer(g, actor).city].cubes[a.disease] > 0),
    label: (_g, a) => `Treat ${a.disease}`,
  },
  share: {
    cost: () => 1,
    check: (g, actor, a) => {
      const me = mustPlayer(g, actor);
      const other = getPlayer(g, a.other);
      if (!other || other.id === actor || other.lost) return 'choose another player';
      if (other.city !== me.city) return 'you must be in the same city';
      const giver = a.direction === 'give' ? me : other;
      if (!holdsCity(giver, a.city)) return `${giver.name} does not hold ${cityName(a.city)}`;
      const anyCard = canGiveAnyCard(g, giver.id);
      return anyCard || a.city === me.city ? null : `only the ${cityName(me.city)} card can be shared here`;
    },
    consent: (_g, _actor, a) => a.other,
    apply: (g, actor, a) => {
      const me = mustPlayer(g, actor);
      const other = mustPlayer(g, a.other);
      const [from, to] = a.direction === 'give' ? [me, other] : [other, me];
      const i = from.hand.findIndex((c) => isCityCard(c, a.city));
      to.hand.push(from.hand.splice(i, 1)[0] as Card);
      say(g, `${from.name} gives ${cityName(a.city)} to ${to.name}.`, 'share', { from: from.id, to: to.id, city: a.city, players: [from.id, to.id], by: actor });
    },
    enumerate: (g, actor) => {
      const me = mustPlayer(g, actor);
      return others(g, actor)
        .filter((o) => o.city === me.city)
        .flatMap((o) => [
          ...handCities(me).map((city) => ({ t: 'share', city, direction: 'give', other: o.id }) as const),
          ...handCities(o).map((city) => ({ t: 'share', city, direction: 'take', other: o.id }) as const),
        ]);
    },
    label: (g, a) => `${a.direction === 'give' ? 'Give' : 'Take'} ${cityName(a.city)} ${a.direction === 'give' ? 'to' : 'from'} ${nameOf(g, a.other)}`,
  },
  cure: {
    cost: () => 1,
    check: (g, actor, a) => {
      if (!DISEASES.includes(a.disease)) return 'unknown disease';
      if (!hasStation(g, mustPlayer(g, actor).city)) return 'you must be at a research station';
      if (g.cures[a.disease] !== 'uncured') return `${a.disease} is already cured`;
      return checkCureCards(g, actor, a.disease, a.cards);
    },
    apply: (g, actor, a) => {
      const p = mustPlayer(g, actor);
      for (const c of a.cards) spendCity(g, p, c);
      g.cures[a.disease] = 'cured';
      say(g, `${p.name} discovers a cure for ${a.disease}.`, 'cure', { player: actor, disease: a.disease, cards: [...a.cards] });
    },
    enumerate: (g, actor) => (hasStation(g, mustPlayer(g, actor).city) ? DISEASES.flatMap((disease) => (g.cures[disease] === 'uncured' ? cureCandidates(g, actor, disease).map((cards) => ({ t: 'cure', disease, cards }) as const) : [])) : []),
    label: (_g, a) => `Discover the ${a.disease} cure`,
  },
  dispatcherMove: {
    cost: () => 1,
    check: (g, actor, a) => {
      if (!hasAbility(g, actor, 'dispatcherMove')) return 'you cannot dispatch pawns';
      const pawn = getPlayer(g, a.pawn);
      const me = mustPlayer(g, actor);
      if (!pawn || pawn.lost) return 'unknown pawn';
      if (!ALL_CITIES.includes(a.to) || a.to === pawn.city) return 'choose a different destination';
      switch (a.mode) {
        case 'drive': return isAdjacent(pawn.city, a.to) && !edgeBlocked(g, a.pawn, pawn.city, a.to) ? null : 'not a legal drive';
        case 'direct': return holdsCity(me, a.to) ? null : `you do not hold ${cityName(a.to)}`;
        case 'charter': return holdsCity(me, pawn.city) ? null : `you do not hold ${cityName(pawn.city)}`;
        case 'shuttle': return hasStation(g, pawn.city) && hasStation(g, a.to) ? null : 'both cities need a research station';
        case 'join': return g.players.some((o) => o.id !== a.pawn && !o.lost && o.city === a.to) ? null : 'no other pawn is there';
        default: return 'unknown move mode';
      }
    },
    consent: (_g, actor, a) => (a.pawn === actor ? null : a.pawn),
    apply: (g, actor, a) => {
      const pawn = mustPlayer(g, a.pawn);
      const me = mustPlayer(g, actor);
      if (a.mode === 'direct') spendCity(g, me, a.to);
      if (a.mode === 'charter') spendCity(g, me, pawn.city);
      movePawn(g, a.pawn, a.to, 'dispatch', actor, `${me.name} dispatches ${pawn.name} to ${cityName(a.to)}.`);
    },
    enumerate: (g, actor) => {
      if (!hasAbility(g, actor, 'dispatcherMove')) return [];
      const me = mustPlayer(g, actor);
      const out: Of<'dispatcherMove'>[] = [];
      for (const pawn of g.players) {
        if (pawn.lost) continue;
        for (const o of g.players) if (o.id !== pawn.id && !o.lost) out.push({ t: 'dispatcherMove', pawn: pawn.id, to: o.city, mode: 'join' });
        if (pawn.id === actor) continue;
        for (const to of NEIGHBORS[pawn.city]) out.push({ t: 'dispatcherMove', pawn: pawn.id, to, mode: 'drive' });
        for (const to of handCities(me)) out.push({ t: 'dispatcherMove', pawn: pawn.id, to, mode: 'direct' });
        if (holdsCity(me, pawn.city)) for (const to of ALL_CITIES) out.push({ t: 'dispatcherMove', pawn: pawn.id, to, mode: 'charter' });
        if (hasStation(g, pawn.city)) for (const to of stationCities(g)) out.push({ t: 'dispatcherMove', pawn: pawn.id, to, mode: 'shuttle' });
      }
      return out;
    },
    label: (g, a) => `Dispatch ${nameOf(g, a.pawn)} to ${cityName(a.to)} (${a.mode})`,
  },
  opsMove: {
    cost: () => 1,
    check: (g, actor, a) => {
      const p = mustPlayer(g, actor);
      if (!hasAbility(g, actor, 'opsMove')) return 'you cannot make operations moves';
      if (g.turn.used.includes('opsMove')) return 'already used this turn';
      if (!hasStation(g, p.city)) return 'you must start at a research station';
      if (!holdsCity(p, a.discard)) return `you do not hold ${cityName(a.discard)}`;
      return ALL_CITIES.includes(a.to) && a.to !== p.city ? null : 'choose a different destination';
    },
    apply: (g, actor, a) => {
      const p = mustPlayer(g, actor);
      spendCity(g, p, a.discard);
      g.turn.used.push('opsMove');
      movePawn(g, actor, a.to, 'opsMove', actor, `${p.name} moves from the station to ${cityName(a.to)}.`);
    },
    enumerate: (g, actor) => {
      const p = mustPlayer(g, actor);
      if (!hasAbility(g, actor, 'opsMove') || !hasStation(g, p.city) || g.turn.used.includes('opsMove')) return [];
      return handCities(p).flatMap((discard) => ALL_CITIES.filter((c) => c !== p.city).map((to) => ({ t: 'opsMove', to, discard }) as const));
    },
    label: (_g, a) => `Operations move to ${cityName(a.to)}, discarding ${cityName(a.discard)}`,
  },
  contingencyTake: {
    cost: () => 1,
    check: (g, actor, a) => {
      if (!hasAbility(g, actor, 'contingencyTake')) return 'you have no contingency plan';
      if (mustPlayer(g, actor).stored) return 'you already hold a stored event';
      return g.playerDiscard.some((c) => c.kind === 'event' && c.event === a.event) ? null : 'that event is not in the discard pile';
    },
    apply: (g, actor, a) => {
      const i = g.playerDiscard.findIndex((c) => c.kind === 'event' && c.event === a.event);
      mustPlayer(g, actor).stored = g.playerDiscard.splice(i, 1)[0] as Card;
      say(g, `${nameOf(g, actor)} stores ${a.event}.`, 'store', { player: actor, event: a.event });
    },
    enumerate: (g, actor) => {
      if (!hasAbility(g, actor, 'contingencyTake') || mustPlayer(g, actor).stored) return [];
      const seen = new Set<string>();
      return g.playerDiscard.flatMap((c) => (c.kind === 'event' && !seen.has(c.event) && seen.add(c.event) ? [{ t: 'contingencyTake', event: c.event } as const] : []));
    },
    label: (_g, a) => `Store ${a.event}`,
  },
  endActions: {
    cost: () => 0,
    check: () => null,
    apply: (g) => {
      g.turn.phase = 'draw';
      g.turn.actionsLeft = 0;
    },
    enumerate: () => [{ t: 'endActions' }],
    label: () => 'End actions',
  },
};
