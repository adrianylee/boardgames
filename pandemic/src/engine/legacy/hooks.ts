// Lifecycle effects of the legacy rules: setup, turn start and end, epidemics, draws, outbreaks (panic, scars, falls),
// the 8-outbreak panic cap, moves and discards after each input, and the end of the game. Every hook is a no-op in base games.
import type { CityId, Disease } from '../../data/map.ts';
import { cityName, colorOf, getPlayer, MAX_OUTBREAKS, say } from '../board.ts';
import { registerCubePlacer, registerHooks, registerPending } from '../extensions.ts';
import { prioritizeOutbreaks, queuedOutbreakCities } from '../flow.ts';
import type { Action, Card, GameState, LegacyOverlay, PlayerId } from '../types.ts';
import { availableScars, giveScar, loseCharacter, scarRoom } from './characters.ts';
import { restorePilotCard, moveOf, settleMove } from './moves.ts';
import { choose, chooseArgs, closeTableObligation, openNext } from './obligations.ts';
import { cardKey, characters, hasRule, initRuntime, isCharacter, isLegacy, owe, partners, rt, snapshot } from './state.ts';
import type { LegacyOverlayExt } from './state.ts';
import { addFadedFigure, charactersIn, placesFigures, raisePanic } from './world.ts';

const ORDER_CHOSEN = 'lg:order';

const cardName = (c: Card): string => (c.kind === 'city' ? cityName(c.city) : c.kind === 'event' ? c.event : c.kind === 'equipment' ? c.equipment : 'Epidemic');

/** Ends a hook: open whatever the rules now owe, and remember the state the next input is compared with. */
function settle(g: GameState): void {
  openNext(g);
  snapshot(g);
}

// ---------- setup ----------

/** COdA-403c/d place Faded figures instead of cubes, at setup too. Cities in infection order, so City Zero is the first. */
function fadeStartingCubes(g: GameState): void {
  for (const city of g.infectionDiscard) {
    for (const d of Object.keys(g.cures) as Disease[]) {
      const n = g.cities[city].cubes[d];
      if (n === 0 || !placesFigures(g, d)) continue;
      g.cities[city].cubes[d] = 0;
      g.cubeSupply[d] += n;
      for (let i = 0; i < n; i++) addFadedFigure(g, city, 'COdA setup infection');
    }
  }
}

/** Their Network Is Expanding (card P6-5): a military base on the first city infected at setup without a starting or sabotaged base sticker. */
function theirNetworkIsExpanding(g: GameState): void {
  if (!hasRule(g, 'theirNetworkIsExpanding')) return;
  if (rt(g).militaryBasesLeft === 0) {
    say(g, 'Their Network Is Expanding: no starting military base stickers are left.', 'setup');
    return;
  }
  const city = g.infectionDiscard.find((c) => !g.cities[c].structures.militaryBase.permanent && !g.cities[c].structures.militaryBase.present);
  if (!city) return;
  g.cities[city].structures.militaryBase.present = true;
  say(g, `Their Network Is Expanding: a military base, and a starting military base sticker, go to ${cityName(city)}.`, 'setup', { city });
}

// ---------- turns ----------

function turnStart(g: GameState, pid: PlayerId): void {
  const p = getPlayer(g, pid);
  if (!p || !isCharacter(p)) return;
  if (p.scars.includes('ptsd')) {
    owe(g, {
      k: 'table', ruleId: 'ptsd',
      prompt: `PTSD: ${p.name} loses an action if this turn starts in the region where the scar was gained. The board's regions are not in the supplied files: if it applies, ${p.name} ends actions one action early.`,
    });
  }
  if (p.upgrades.includes('forecaster')) {
    say(g, `Forecaster: ${p.name} looks at the top infection cards: ${g.infectionDeck.slice(0, 2).map(cityName).join(', ')}.`, 'peek', { player: p.id, cards: g.infectionDeck.slice(0, 2) });
  }
  if (partners(g, p, 'friends').some((q) => q.city === p.city)) {
    say(g, `Friends: ${p.name} looks at the top player cards: ${g.playerDeck.slice(0, 2).map(cardName).join(', ')}.`, 'peek', { player: p.id, cards: g.playerDeck.slice(0, 2) });
  }
}

// ---------- after each input ----------

/** The action that took effect: a consent answer carries the requester's action. */
function effective(g: GameState, actor: PlayerId, a: Action): { actor: PlayerId; action: Action } {
  const before = rt(g).seen.pending;
  if (a.t === 'respond' && a.accept && before?.t === 'consent') return { actor: before.requester, action: before.action };
  return { actor, action: a };
}

/** Rivals: cards a player discarded (or played) since the last input may be picked up by their rivals. */
function offerToRivals(g: GameState): void {
  const seen = rt(g).seen.hands;
  for (const p of g.players) {
    const now = p.hand.map(cardKey);
    const gone = (seen[p.id] ?? []).filter((c) => {
      const i = now.indexOf(cardKey(c));
      if (i < 0) return true;
      now.splice(i, 1);
      return false;
    });
    const discarded = gone.filter((c) => g.playerDiscard.some((d) => cardKey(d) === cardKey(c)));
    if (discarded.length === 0) continue;
    for (const q of partners(g, p, 'rivals')) owe(g, { k: 'rival', player: q.id, from: p.id, cards: discarded });
  }
}

function weakened(g: GameState): void {
  for (const p of characters(g)) {
    if (!p.scars.includes('weakened') || p.hand.filter((c) => c.kind === 'equipment').length <= 2) continue;
    if (!rt(g).obligations.some((o) => o.k === 'equipment' && o.player === p.id)) owe(g, { k: 'equipment', player: p.id });
  }
}

// ---------- the 8-outbreak cap ----------

function combos<T>(xs: T[], k: number, cap: number): T[][] {
  const out: T[][] = [];
  const rec = (start: number, cur: T[]): void => {
    if (out.length >= cap) return;
    if (cur.length === k) return void out.push([...cur]);
    for (let i = start; i < xs.length; i++) rec(i + 1, [...cur, xs[i]!]);
  };
  rec(0, []);
  return out;
}

registerPending('chooseOutbreakOrder', {
  allowEvents: false,
  enumerate: (_g, _actor, p) => combos(p.cities, p.limit, 30).map((cities) => choose({ cities })),
  check: (_g, _actor, a, p) => {
    const cities = chooseArgs(a)?.cities;
    if (!Array.isArray(cities) || cities.length !== p.limit || new Set(cities).size !== cities.length || !cities.every((c) => p.cities.includes(c))) {
      return `choose exactly ${p.limit} of: ${p.cities.map(cityName).join(', ')}`;
    }
    return null;
  },
  apply: (g, _actor, a) => {
    const cities = chooseArgs(a)!.cities!;
    prioritizeOutbreaks(g, cities);
    say(g, `The group chooses which cities outbreak before the outbreak track runs out: ${cities.map(cityName).join(', ')}.`, 'outbreak');
  },
});

// ---------- hooks ----------

registerHooks({
  onSetup(g: GameState, overlay: LegacyOverlay | undefined) {
    if (!isLegacy(g)) return;
    initRuntime(g, overlay as LegacyOverlayExt | undefined);
    fadeStartingCubes(g);
    theirNetworkIsExpanding(g);
    owe(g, { k: 'startAt' });
    turnStart(g, g.turn.player);
    settle(g);
  },

  onTurnStart(g, pid) {
    if (!isLegacy(g)) return;
    turnStart(g, pid);
    settle(g);
  },

  onTurnEnd(g, pid) {
    if (!isLegacy(g)) return;
    const p = getPlayer(g, pid);
    if (p && isCharacter(p) && p.scars.includes('obsessed') && p.hand.length > 0 && p.hand.length % 2 === 0) {
      owe(g, { k: 'pay', player: p.id, colour: null, reason: 'Obsessed: an even number of cards at the end of the turn' });
    }
    settle(g);
  },

  onEpidemic(g) {
    if (!isLegacy(g)) return;
    for (const p of characters(g)) {
      if (p.scars.includes('demoralized') && p.hand.length > 0) owe(g, { k: 'pay', player: p.id, colour: null, reason: 'Demoralized: an Epidemic was revealed' });
    }
    if (hasRule(g, 'acceleratedIncubation')) {
      owe(g, { k: 'table', ruleId: 'acceleratedIncubation', prompt: 'Accelerated Incubation is in effect (rulebook page 11). Its text is not in the supplied files: resolve it at the table for this epidemic.' });
    }
    settle(g);
  },

  onDraw(g, _pid, card: Card) {
    if (!isLegacy(g)) return;
    if (card.kind === 'epidemic' && rt(g).timeTicksOn >= card.n) {
      owe(g, { k: 'table', ruleId: 'timeTicksOn', prompt: `This Epidemic card carries a Time Ticks On sleeve. The sleeve text is not in the supplied files: resolve it at the table.` });
    }
    if (card.kind === 'city' && g.diseaseLegacy?.[colorOf(card.city)]?.coda === 'coda403d' && (g.cities[card.city].legacy?.fadedFigures ?? 0) < 3) {
      addFadedFigure(g, card.city, 'COdA-403d player card drawn');
    }
    settle(g);
  },

  beforeOutbreak(g) {
    if (!isLegacy(g) || !hasRule(g, 'panicLevels') || g.turn.used.includes(ORDER_CHOSEN)) return;
    const queued = queuedOutbreakCities(g);
    const limit = MAX_OUTBREAKS - g.outbreaks;
    if (queued.length <= limit) return;
    g.turn.used.push(ORDER_CHOSEN);
    g.pending = { t: 'chooseOutbreakOrder', cities: queued, limit };
  },

  onOutbreak(g, city: CityId) {
    if (!isLegacy(g)) return;
    const fell = hasRule(g, 'panicLevels') && raisePanic(g, city);
    for (const p of charactersIn(g, city)) {
      if (g.status !== 'playing') break;
      if (fell) loseCharacter(g, p, `${cityName(city)} fell`);
      else if (hasRule(g, 'scars') && !p.upgrades.includes('grizzled')) owe(g, { k: 'scar', player: p.id });
    }
    settle(g);
  },

  afterAction(g, actor, action) {
    if (!isLegacy(g)) return;
    if (action.t === 'tableRuleDone') closeTableObligation(g);
    const eff = effective(g, actor, action);
    restorePilotCard(g, eff.actor, eff.action);
    const m = moveOf(g, eff.actor, eff.action);
    if (m) settleMove(g, m);
    offerToRivals(g);
    weakened(g);
    settle(g);
  },

  /** Scars still owed when the game ends are given at once (first available in sheet order): nobody can answer any more. */
  onGameEnd(g) {
    if (!isLegacy(g)) return;
    const owed = rt(g).obligations.filter((o) => o.k === 'scar');
    rt(g).obligations = [];
    rt(g).obligationOpen = false;
    for (const o of owed) {
      const p = getPlayer(g, o.player);
      if (!p || !isCharacter(p)) continue;
      if (!scarRoom(p)) loseCharacter(g, p, 'no room for another scar');
      else if (availableScars(g, p)[0]) giveScar(g, p, availableScars(g, p)[0]!);
    }
    rt(g).obligations = [];
  },
});

registerCubePlacer((g, city, disease) => {
  if (!isLegacy(g) || !placesFigures(g, disease)) return false;
  addFadedFigure(g, city, 'COdA infection');
  openNext(g);
  return true;
});
