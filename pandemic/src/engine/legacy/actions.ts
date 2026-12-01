// Legacy actions. Two tables:
//  - RULE_ACTIONS: actions a rule card unlocks whose rules text is not in the supplied files. Each costs one action and
//    opens a table rule naming it. Scars that restrict them are rows in rows.ts.
//  - the upgrade, relationship, mutation and sticker actions the kit text does define, gated on `legacy`.
import { DISEASES, NEIGHBORS, isAdjacent } from '../../data/map.ts';
import type { CityId, Disease } from '../../data/map.ts';
import type { RuleId } from '../../legacy/ids.ts';
import { ALL_CITIES, cityName, colorOf, discardFromHand, getPlayer, hasStation, holdsCity, isCityCard, mustPlayer, say, stationCities } from '../board.ts';
import { checkCureCards, checkStationPlacement, placeStation } from '../actions.ts';
import { cardsToCure, registerLegacyAction, treatCount } from '../extensions.ts';
import type { LegacyActionDef, Of } from '../extensions.ts';
import type { Card, GameState, PlayerId, PlayerState, StructureKind } from '../types.ts';
import { mutated } from './rows.ts';
import { hasRule, owe, partners, rt } from './state.ts';

type LegacyAction = Of<'legacy'>;
const args = <T>(a: LegacyAction): Partial<T> => (a.args ?? {}) as Partial<T>;
const act = (id: string, a?: Record<string, unknown>): LegacyAction => (a ? { t: 'legacy', id, args: a } : { t: 'legacy', id });
const cityCards = (p: PlayerState): CityId[] => p.hand.flatMap((c) => (isCityCard(c) ? [c.city] : []));
const isCity = (c: unknown): c is CityId => typeof c === 'string' && (ALL_CITIES as readonly string[]).includes(c);
const isDisease = (d: unknown): d is Disease => typeof d === 'string' && (DISEASES as readonly string[]).includes(d);
const STRUCTURES: readonly StructureKind[] = ['researchStation', 'militaryBase', 'vaccineFactory'];
const hasStructure = (g: GameState, c: CityId, k?: StructureKind): boolean => (k ? [k] : STRUCTURES).some((s) => g.cities[c].structures[s].present);
const withStructure = (g: GameState, k?: StructureKind): CityId[] => ALL_CITIES.filter((c) => hasStructure(g, c, k));

function tableRule(g: GameState, ruleId: string, prompt: string): void {
  owe(g, { k: 'table', ruleId, prompt });
}

// ---------- actions named by rule cards, text not supplied ----------

interface RuleAction {
  rule: RuleId;
  id: string;
  name: string;
}

const RULE_ACTIONS: readonly RuleAction[] = [
  { rule: 'quarantine', id: 'quarantine', name: 'Quarantine' },
  { rule: 'buildRoadblocks', id: 'buildRoadblocks', name: 'Build Roadblocks' },
  { rule: 'equip', id: 'equip', name: 'Equip' },
  { rule: 'search', id: 'search', name: 'Search' },
  { rule: 'selfSacrifice', id: 'selfSacrifice', name: 'Self Sacrifice' },
  { rule: 'sabotage', id: 'sabotage', name: 'Sabotage' },
  { rule: 'vaccinate', id: 'vaccinate', name: 'Vaccinate' },
];

/** Quarantine targets: your city, or (Local Pressure, standing in a military base) an adjacent city. */
function quarantineTargets(g: GameState, p: PlayerState): CityId[] {
  const out = [p.city];
  if (p.upgrades.includes('localPressure') && hasStructure(g, p.city, 'militaryBase')) out.push(...NEIGHBORS[p.city]);
  return out;
}

const hero = (g: GameState, actor: PlayerId) => !!getPlayer(g, actor)?.upgrades.includes('hero');

for (const r of RULE_ACTIONS) {
  const def: LegacyActionDef = {
    id: r.id,
    cost: (g, actor) => (r.id === 'selfSacrifice' && hero(g, actor) ? 0 : 1),
    ...(r.id === 'selfSacrifice' ? { anyTime: (g: GameState, actor: PlayerId) => hero(g, actor) } : {}),
    check: (g, actor, a) => {
      if (r.id !== 'quarantine') return null;
      const city = args<{ city: CityId }>(a).city ?? mustPlayer(g, actor).city;
      return quarantineTargets(g, mustPlayer(g, actor)).includes(city) ? null : 'you can only quarantine your own city';
    },
    apply: (g, actor, a) => {
      const p = mustPlayer(g, actor);
      const target = r.id === 'quarantine' ? ` on ${cityName(args<{ city: CityId }>(a).city ?? p.city)}` : '';
      const shady = r.id === 'sabotage' && p.upgrades.includes('shadyBackground') ? ' Shady Background: you may play any card matching the colour of the city you are in to Sabotage.' : '';
      say(g, `${p.name} takes the ${r.name} action${target}.`, 'legacy', { action: r.id });
      tableRule(g, r.id, `${p.name} takes the ${r.name} action${target}. Its rules text is not in the supplied files: resolve it at the table.${shady}`);
    },
    enumerate: (g, actor) => (r.id === 'quarantine' ? quarantineTargets(g, mustPlayer(g, actor)).map((city) => act(r.id, { city })) : [act(r.id)]),
    label: (_g, a) => `${r.name}${a.args?.city ? ` ${cityName(a.args.city as CityId)}` : ''}`,
  };
  registerLegacyAction(r.rule, def);
}

// ---------- legacy-wide actions with known text ----------

/** Military Shuttle Flight (LD 16, Veteran): read as a Shuttle Flight between two military bases. */
registerLegacyAction('legacy', {
  id: 'militaryShuttle',
  cost: () => 1,
  check: (g, actor, a) => {
    const p = mustPlayer(g, actor);
    if (!hasRule(g, 'militaryShuttle') && !p.upgrades.includes('veteran')) return 'the Military Shuttle Flight is not unlocked';
    const to = args<{ to: CityId }>(a).to;
    if (!isCity(to) || to === p.city) return 'choose a different destination';
    return hasStructure(g, p.city, 'militaryBase') && hasStructure(g, to, 'militaryBase') ? null : 'both cities need a military base';
  },
  apply: (g, actor, a) => {
    const p = mustPlayer(g, actor);
    p.city = args<{ to: CityId }>(a).to!;
    say(g, `${p.name} takes a military shuttle flight to ${cityName(p.city)}.`, 'move');
  },
  enumerate: (g, actor) => withStructure(g, 'militaryBase').filter((c) => c !== mustPlayer(g, actor).city).map((to) => act('militaryShuttle', { to })),
  label: (_g, a) => `Military shuttle flight to ${cityName(a.args?.to as CityId)}`,
});

/** Multiple Identities: Shuttle Flight between any structures. */
registerLegacyAction('legacy', {
  id: 'structureShuttle',
  cost: () => 1,
  check: (g, actor, a) => {
    const p = mustPlayer(g, actor);
    if (!p.upgrades.includes('multipleIdentities')) return 'only Multiple Identities can shuttle between any structures';
    const to = args<{ to: CityId }>(a).to;
    if (!isCity(to) || to === p.city) return 'choose a different destination';
    return hasStructure(g, p.city) && hasStructure(g, to) ? null : 'both cities need a structure';
  },
  apply: (g, actor, a) => {
    const p = mustPlayer(g, actor);
    p.city = args<{ to: CityId }>(a).to!;
    say(g, `${p.name} takes a shuttle flight to ${cityName(p.city)}.`, 'move');
  },
  enumerate: (g, actor) => {
    const p = mustPlayer(g, actor);
    if (!p.upgrades.includes('multipleIdentities')) return [];
    // plain station-to-station shuttles are the base action
    return withStructure(g).filter((c) => c !== p.city && !(hasStation(g, c) && hasStation(g, p.city))).map((to) => act('structureShuttle', { to }));
  },
  label: (_g, a) => `Shuttle flight (any structure) to ${cityName(a.args?.to as CityId)}`,
});

/** Flexible: discard a card to draw a card of the same colour from the discard. */
registerLegacyAction('legacy', {
  id: 'flexible',
  cost: () => 1,
  check: (g, actor, a) => {
    const p = mustPlayer(g, actor);
    if (!p.upgrades.includes('flexible')) return 'only Flexible can do that';
    const { give, take } = args<{ give: CityId; take: CityId }>(a);
    if (!isCity(give) || !holdsCity(p, give)) return 'discard a city card you hold';
    if (!isCity(take) || !g.playerDiscard.some((c) => isCityCard(c, take))) return 'take a city card from the discard pile';
    return colorOf(give) === colorOf(take) ? null : 'the cards must be the same colour';
  },
  apply: (g, actor, a) => {
    const p = mustPlayer(g, actor);
    const { give, take } = args<{ give: CityId; take: CityId }>(a) as { give: CityId; take: CityId };
    const i = g.playerDiscard.findIndex((c) => isCityCard(c, take));
    p.hand.push(g.playerDiscard.splice(i, 1)[0] as Card);
    discardFromHand(g, p, { kind: 'city', city: give });
    say(g, `${p.name} discards ${cityName(give)} and takes ${cityName(take)} from the discard.`, 'legacy');
  },
  enumerate: (g, actor) => {
    const p = mustPlayer(g, actor);
    if (!p.upgrades.includes('flexible')) return [];
    const pile = g.playerDiscard.flatMap((c) => (isCityCard(c) ? [c.city] : []));
    return cityCards(p).flatMap((give) => pile.filter((take) => colorOf(take) === colorOf(give)).map((take) => act('flexible', { give, take })));
  },
  label: (_g, a) => `Flexible: discard ${cityName(a.args?.give as CityId)}, take ${cityName(a.args?.take as CityId)}`,
});

const LOCAL_CONNECTIONS = 'lg:localConnections';

/** Local Connections: once per turn, Treat Disease in an adjacent city. */
registerLegacyAction('legacy', {
  id: 'treatAdjacent',
  cost: () => 1,
  check: (g, actor, a) => {
    const p = mustPlayer(g, actor);
    if (!p.upgrades.includes('localConnections')) return 'only Local Connections can treat an adjacent city';
    if (g.turn.used.includes(LOCAL_CONNECTIONS)) return 'Local Connections was already used this turn';
    const { city, disease } = args<{ city: CityId; disease: Disease }>(a);
    if (!isCity(city) || !isAdjacent(p.city, city)) return 'choose an adjacent city';
    return isDisease(disease) && g.cities[city].cubes[disease] > 0 ? null : 'there is nothing of that colour to treat there';
  },
  apply: (g, actor, a) => {
    const p = mustPlayer(g, actor);
    const { city, disease } = args<{ city: CityId; disease: Disease }>(a) as { city: CityId; disease: Disease };
    const here = g.cities[city].cubes;
    const n = Math.min(here[disease], treatCount(g, actor, city, disease));
    here[disease] -= n;
    g.cubeSupply[disease] += n;
    g.turn.used.push(LOCAL_CONNECTIONS);
    say(g, `${p.name} treats ${disease} in ${cityName(city)} through local connections (${n}).`, 'treat', { disease, n });
  },
  enumerate: (g, actor) => {
    const p = mustPlayer(g, actor);
    if (!p.upgrades.includes('localConnections')) return [];
    return NEIGHBORS[p.city].flatMap((city) => DISEASES.filter((d) => g.cities[city].cubes[d] > 0).map((disease) => act('treatAdjacent', { city, disease })));
  },
  label: (_g, a) => `Treat ${a.args?.disease as string} in ${cityName(a.args?.city as CityId)} (Local Connections)`,
});

/** Formidable: build with a City card from an adjacent city. Research stations are the only buildable structure here. */
registerLegacyAction('legacy', {
  id: 'formidableBuild',
  cost: () => 1,
  check: (g, actor, a) => {
    const p = mustPlayer(g, actor);
    if (!p.upgrades.includes('formidable')) return 'only Formidable can build with an adjacent city card';
    const { card, remove } = args<{ card: CityId; remove: CityId }>(a);
    if (!isCity(card) || !isAdjacent(p.city, card) || !holdsCity(p, card)) return 'discard a city card of an adjacent city';
    return checkStationPlacement(g, p.city, remove);
  },
  apply: (g, actor, a) => {
    const p = mustPlayer(g, actor);
    const { card, remove } = args<{ card: CityId; remove: CityId }>(a);
    discardFromHand(g, p, { kind: 'city', city: card! });
    placeStation(g, p.city, remove);
  },
  enumerate: (g, actor) => {
    const p = mustPlayer(g, actor);
    if (!p.upgrades.includes('formidable')) return [];
    const removes: Array<CityId | undefined> = g.stationsInSupply > 0 ? [undefined] : stationCities(g);
    return cityCards(p).filter((c) => isAdjacent(p.city, c)).flatMap((card) => removes.map((remove) => act('formidableBuild', remove ? { card, remove } : { card })));
  },
  label: (_g, a) => `Build a research station with ${cityName(a.args?.card as CityId)} (Formidable)`,
});

type ShareArgs = { city: CityId; direction: 'give' | 'take'; other: PlayerId };

/** Co-workers: Share Knowledge as long as one of you is in the city of the card being passed. */
registerLegacyAction('legacy', {
  id: 'coworkerShare',
  cost: () => 1,
  check: (g, actor, a) => {
    const me = mustPlayer(g, actor);
    const { city, direction, other } = args<ShareArgs>(a);
    const them = other ? getPlayer(g, other) : undefined;
    if (!them || !partners(g, me, 'coworkers').some((q) => q.id === them.id)) return 'you can only do this with a co-worker';
    if (direction !== 'give' && direction !== 'take') return 'give or take';
    const giver = direction === 'give' ? me : them;
    if (!isCity(city) || !holdsCity(giver, city)) return `${giver.name} does not hold that card`;
    return me.city === city || them.city === city ? null : 'one of you must be in the city of the card';
  },
  consent: (_g, _actor, a) => args<ShareArgs>(a).other ?? null,
  apply: (g, actor, a) => {
    const me = mustPlayer(g, actor);
    const { city, direction, other } = args<ShareArgs>(a) as ShareArgs;
    const them = mustPlayer(g, other);
    const [from, to] = direction === 'give' ? [me, them] : [them, me];
    const i = from.hand.findIndex((c) => isCityCard(c, city));
    to.hand.push(from.hand.splice(i, 1)[0] as Card);
    say(g, `${from.name} gives ${cityName(city)} to co-worker ${to.name}.`, 'share', { city });
  },
  enumerate: (g, actor) => {
    const me = mustPlayer(g, actor);
    return partners(g, me, 'coworkers').flatMap((o) => {
      const plain = (city: CityId) => o.city === me.city && city === me.city;
      return [
        ...cityCards(me).filter((city) => !plain(city)).map((city) => act('coworkerShare', { city, direction: 'give', other: o.id })),
        ...cityCards(o).filter((city) => !plain(city)).map((city) => act('coworkerShare', { city, direction: 'take', other: o.id })),
      ];
    });
  },
  label: (g, a) => {
    const { city, direction, other } = args<ShareArgs>(a);
    return `${direction === 'give' ? 'Give' : 'Take'} ${cityName(city!)} ${direction === 'give' ? 'to' : 'from'} co-worker ${getPlayer(g, other!)?.name ?? other}`;
  },
});

/**
 * Discover a Cure for a mutated disease. Common Structure: at any city. Efficient Sequencing: no action, and any player
 * may do it at any time (rulebook p9, p14). Plain cures stay the base `cure` action.
 */
const freeCure = (g: GameState, d: Disease | undefined) => !!d && mutated(g, d, 'efficientSequencing');
const anywhereCure = (g: GameState, d: Disease) => mutated(g, d, 'commonStructure');

function cureSets(g: GameState, actor: PlayerId, d: Disease, cap = 12): CityId[][] {
  const need = cardsToCure(g, actor, d);
  const pool = cityCards(mustPlayer(g, actor)).filter((c) => colorOf(c) === d);
  const out: CityId[][] = [];
  const rec = (start: number, cur: CityId[]): void => {
    if (out.length >= cap) return;
    if (cur.length === need) return void out.push([...cur]);
    for (let i = start; i < pool.length; i++) rec(i + 1, [...cur, pool[i]!]);
  };
  if (need > 0 && pool.length >= need) rec(0, []);
  return out;
}

registerLegacyAction('legacy', {
  id: 'cureMutated',
  cost: (g, _actor, a) => (freeCure(g, args<{ disease: Disease }>(a).disease) ? 0 : 1),
  anyTime: (g, _actor, a) => freeCure(g, args<{ disease: Disease }>(a).disease),
  check: (g, actor, a) => {
    const { disease, cards } = args<{ disease: Disease; cards: CityId[] }>(a);
    if (!isDisease(disease) || !(freeCure(g, disease) || anywhereCure(g, disease))) return 'this disease has no cure mutation';
    if (g.cures[disease] !== 'uncured') return `${disease} is already cured`;
    if (!anywhereCure(g, disease) && !hasStation(g, mustPlayer(g, actor).city)) return 'you must be at a research station';
    return Array.isArray(cards) ? checkCureCards(g, actor, disease, cards) : 'choose the cards';
  },
  apply: (g, actor, a) => {
    const p = mustPlayer(g, actor);
    const { disease, cards } = args<{ disease: Disease; cards: CityId[] }>(a) as { disease: Disease; cards: CityId[] };
    for (const c of cards) discardFromHand(g, p, { kind: 'city', city: c });
    g.cures[disease] = 'cured';
    say(g, `${p.name} discovers a cure for ${disease}.`, 'cure', { disease });
  },
  enumerate: (g, actor) =>
    DISEASES.filter((d) => g.cures[d] === 'uncured' && (freeCure(g, d) || anywhereCure(g, d))).flatMap((disease) =>
      cureSets(g, actor, disease).map((cards) => act('cureMutated', { disease, cards })),
    ),
  label: (_g, a) => `Discover the ${a.args?.disease as string} cure (mutation)`,
});

/** A City card carrying an unfunded event sticker, played as the event (rulebook p14, p15). The event text is not supplied. */
registerLegacyAction('legacy', {
  id: 'playUnfunded',
  cost: () => 0,
  anyTime: () => true,
  check: (g, actor, a) => {
    const city = args<{ city: CityId }>(a).city;
    if (!isCity(city) || !rt(g).unfundedEvents[city]) return 'that city card carries no unfunded event';
    return holdsCity(mustPlayer(g, actor), city) ? null : `you do not hold ${cityName(city)}`;
  },
  apply: (g, actor, a) => {
    const p = mustPlayer(g, actor);
    const city = args<{ city: CityId }>(a).city!;
    const event = rt(g).unfundedEvents[city]!;
    discardFromHand(g, p, { kind: 'city', city });
    say(g, `${p.name} plays ${event} from the ${cityName(city)} card.`, 'event', { event });
    tableRule(g, event, `${p.name} plays the unfunded event ${event} from the ${cityName(city)} card. Its text is not in the supplied files: resolve it at the table.`);
  },
  enumerate: (g, actor) => cityCards(mustPlayer(g, actor)).filter((c) => rt(g).unfundedEvents[c]).map((city) => act('playUnfunded', { city })),
  label: (g, a) => `Play ${rt(g).unfundedEvents[a.args?.city as CityId] ?? 'event'} (${cityName(a.args?.city as CityId)} card)`,
});

/** The table confirms this month's objectives are met (any month but January, whose objective is the four cures). */
registerLegacyAction('legacy', {
  id: 'declareObjectives',
  cost: () => 0,
  anyTime: () => true,
  check: (g) => {
    const month = rt(g).month;
    if (month === null) return 'the month is unknown';
    return month === 1 ? "January's objective is to cure all four diseases" : null;
  },
  apply: (g, actor) => {
    g.status = 'won';
    g.pending = null;
    g.turn.phase = 'ended';
    say(g, `${mustPlayer(g, actor).name} confirms the month's objectives are complete. The game is won.`, 'win');
  },
  enumerate: () => [act('declareObjectives')],
  label: () => "Confirm this month's objectives are complete (win)",
});
