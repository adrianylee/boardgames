// The obligation queue. Rules that owe a choice (a scar, a card to discard, where to put a pawn) push an Obligation; the
// head becomes the pending decision once nothing else is pending. A forced choice settles without asking.
// Every kind is one row of OBLIGATIONS. Answers are `{t:'legacy', id:'choose', args}` (or `respond false` to decline a
// rival pickup) against a `chooseCard` pending; `table` rows become a `tableRule` the base engine already handles.
import type { CityId } from '../../data/map.ts';
import type { ScarId } from '../../legacy/ids.ts';
import { cityName, colorOf, discardFromHand, getPlayer, sameCard, say } from '../board.ts';
import { registerLegacyAction, registerPending } from '../extensions.ts';
import type { Action, Card, GameState, Pending, PlayerId, PlayerState } from '../types.ts';
import { availableScars, giveScar, loseCharacter, place, scarRoom, stationsOrAtlanta } from './characters.ts';
import { cardKey, isCharacter, rt } from './state.ts';
import type { Obligation } from './state.ts';

export type ChooseArgs = { card?: Card; scar?: ScarId; city?: CityId; cities?: CityId[]; pay?: Card[] };
export const choose = (args: ChooseArgs): Action => ({ t: 'legacy', id: 'choose', args: args as Record<string, unknown> });
export const chooseArgs = (a: Action): ChooseArgs | null => (a.t === 'legacy' && a.id === 'choose' ? ((a.args ?? {}) as ChooseArgs) : null);
const THEN: Action = { t: 'legacy', id: 'choose' };

type Of<K extends Obligation['k']> = Extract<Obligation, { k: K }>;

interface ObligationDef<O extends Obligation> {
  /** Resolves it without a question when nothing is left to choose. Returns true when it is done. */
  settle(g: GameState, o: O): boolean;
  pending(g: GameState, o: O): Pending;
  enumerate(g: GameState, o: O): Action[];
  check(g: GameState, o: O, a: Action): string | null;
  apply(g: GameState, o: O, a: Action): void;
}

const player = (g: GameState, id: PlayerId): PlayerState | undefined => getPlayer(g, id);
const cityCard = (city: CityId): Card => ({ kind: 'city', city });
const holds = (p: PlayerState, c: Card | undefined): boolean => !!c && p.hand.some((h) => sameCard(h, c));

function payOptions(g: GameState, o: Of<'pay'>): Card[] {
  const p = player(g, o.player);
  if (!p) return [];
  return p.hand.filter((c) => o.colour === null || (c.kind === 'city' && colorOf(c.city) === o.colour));
}

function cityChoice(prompt: string, who: PlayerId, cities: CityId[]): Pending {
  return { t: 'chooseCard', player: who, prompt, options: cities.map(cityCard), then: THEN };
}

const pickCity = (cities: () => CityId[]) => ({
  enumerate: (): Action[] => cities().map((city) => choose({ city })),
  check: (a: Action): string | null => {
    const city = chooseArgs(a)?.city;
    return city && cities().includes(city) ? null : `choose one of: ${cities().map(cityName).join(', ')}`;
  },
});

const equipmentIn = (p: PlayerState): Card[] => p.hand.filter((c) => c.kind === 'equipment');

const OBLIGATIONS: { [K in Obligation['k']]: ObligationDef<Of<K>> } = {
  startAt: {
    settle: (g) => {
      const at = stationsOrAtlanta(g);
      if (at.length > 1) return false;
      for (const p of g.players) p.city = at[0]!;
      return true;
    },
    pending: (g) => cityChoice('Choose the research station where every character starts.', g.players[0]!.id, stationsOrAtlanta(g)),
    enumerate: (g) => pickCity(() => stationsOrAtlanta(g)).enumerate(),
    check: (g, _o, a) => pickCity(() => stationsOrAtlanta(g)).check(a),
    apply: (g, _o, a) => {
      const city = chooseArgs(a)!.city!;
      for (const p of g.players) p.city = city;
      say(g, `Every character starts in ${cityName(city)}.`, 'setup', { city });
    },
  },
  scar: {
    settle: (g, o) => {
      const p = player(g, o.player);
      if (!p || !isCharacter(p)) return true;
      if (!scarRoom(p)) {
        loseCharacter(g, p, 'no room for another scar');
        return true;
      }
      const options = availableScars(g, p);
      if (options.length === 0) {
        say(g, `No scar sticker is available for ${p.name}.`, 'scar', { player: p.id });
        return true;
      }
      if (options.length === 1) {
        giveScar(g, p, options[0]!);
        return true;
      }
      return false;
    },
    pending: (g, o) => ({ t: 'chooseCard', player: o.player, prompt: `${player(g, o.player)!.name} stood in an outbreaking city: choose a scar.`, options: [], then: THEN }),
    enumerate: (g, o) => availableScars(g, player(g, o.player)!).map((scar) => choose({ scar })),
    check: (g, o, a) => {
      const scar = chooseArgs(a)?.scar;
      return scar && availableScars(g, player(g, o.player)!).includes(scar) ? null : 'choose an available scar';
    },
    apply: (g, o, a) => giveScar(g, player(g, o.player)!, chooseArgs(a)!.scar!),
  },
  pay: {
    settle: (g, o) => {
      const p = player(g, o.player);
      if (!p || !isCharacter(p)) return true;
      const options = payOptions(g, o);
      if (options.length > 1) return false;
      if (options.length === 1) {
        discardFromHand(g, p, options[0]!);
        say(g, `${p.name} discards a card (${o.reason}).`, 'discard', { player: p.id });
      } else {
        say(g, `${p.name} has no card to discard (${o.reason}).`, 'discard', { player: p.id });
      }
      return true;
    },
    pending: (g, o) => ({
      t: 'chooseCard', player: o.player,
      prompt: `${o.reason}: discard ${o.colour ? `a ${o.colour} city card` : 'a card'}.`, options: payOptions(g, o), then: THEN,
    }),
    enumerate: (g, o) => payOptions(g, o).map((card) => choose({ card })),
    check: (g, o, a) => {
      const card = chooseArgs(a)?.card;
      return card && payOptions(g, o).some((c) => sameCard(c, card)) ? null : 'choose one of the offered cards';
    },
    apply: (g, o, a) => {
      const p = player(g, o.player)!;
      discardFromHand(g, p, chooseArgs(a)!.card!);
      say(g, `${p.name} discards a card (${o.reason}).`, 'discard', { player: p.id });
    },
  },
  relocate: {
    settle: (g, o) => {
      const p = player(g, o.player);
      const at = stationsOrAtlanta(g);
      if (!p || at.length > 1) return !p;
      place(g, p, at[0]!);
      return true;
    },
    pending: (g, o) => cityChoice(`${player(g, o.player)!.name} continues as a Civilian: choose a research station city.`, o.player, stationsOrAtlanta(g)),
    enumerate: (g) => pickCity(() => stationsOrAtlanta(g)).enumerate(),
    check: (g, _o, a) => pickCity(() => stationsOrAtlanta(g)).check(a),
    apply: (g, o, a) => place(g, player(g, o.player)!, chooseArgs(a)!.city!),
  },
  equipment: {
    settle: (g, o) => {
      const p = player(g, o.player);
      return !p || !isCharacter(p) || equipmentIn(p).length <= 2;
    },
    pending: (g, o) => ({ t: 'chooseCard', player: o.player, prompt: 'Weakened: discard equipment down to 2.', options: equipmentIn(player(g, o.player)!), then: THEN }),
    enumerate: (g, o) => equipmentIn(player(g, o.player)!).map((card) => choose({ card })),
    check: (g, o, a) => {
      const card = chooseArgs(a)?.card;
      return card?.kind === 'equipment' && holds(player(g, o.player)!, card) ? null : 'choose an equipment card';
    },
    apply: (g, o, a) => {
      discardFromHand(g, player(g, o.player)!, chooseArgs(a)!.card!);
      rt(g).obligations.splice(1, 0, { ...o });
    },
  },
  rival: {
    settle: (g, o) => {
      const p = player(g, o.player);
      return !p || !isCharacter(p) || p.hand.length < 2 || rivalCards(g, o).length === 0;
    },
    pending: (g, o) => ({
      t: 'chooseCard', player: o.player,
      prompt: `Rivals: ${player(g, o.from)?.name} discarded. You may discard any two cards to pick one up.`, options: rivalCards(g, o), then: THEN,
    }),
    enumerate: (g, o) => {
      const hand = player(g, o.player)!.hand;
      const out: Action[] = [{ t: 'respond', accept: false }];
      for (const card of rivalCards(g, o)) {
        for (let i = 0; i < hand.length; i++) for (let j = i + 1; j < hand.length; j++) out.push(choose({ card, pay: [hand[i]!, hand[j]!] }));
      }
      return out;
    },
    check: (g, o, a) => {
      if (a.t === 'respond') return a.accept ? 'pick a card and two cards to pay, or decline' : null;
      const args = chooseArgs(a);
      const p = player(g, o.player)!;
      if (!args?.card || !rivalCards(g, o).some((c) => sameCard(c, args.card!))) return 'choose one of the discarded cards';
      const pay = args.pay ?? [];
      if (pay.length !== 2 || cardKey(pay[0]!) === cardKey(pay[1]!) || !pay.every((c) => holds(p, c))) return 'pay with two different cards from your hand';
      return null;
    },
    apply: (g, o, a) => {
      const p = player(g, o.player)!;
      const args = chooseArgs(a);
      if (!args) {
        say(g, `${p.name} lets the card go.`, 'rival', { player: p.id });
        return;
      }
      for (const c of args.pay!) discardFromHand(g, p, c);
      const i = g.playerDiscard.findIndex((c) => sameCard(c, args.card!));
      p.hand.push(g.playerDiscard.splice(i, 1)[0]!);
      say(g, `${p.name} discards two cards to pick up a card their rival discarded.`, 'rival', { player: p.id });
    },
  },
  table: {
    settle: () => false,
    pending: (_g, o) => ({ t: 'tableRule', ruleId: o.ruleId, prompt: o.prompt }),
    enumerate: () => [],
    check: () => 'confirm once the table has resolved the rule',
    apply: () => {},
  },
};

const rivalCards = (g: GameState, o: Of<'rival'>): Card[] => o.cards.filter((c) => g.playerDiscard.some((d) => sameCard(d, c)));

const defOf = (o: Obligation) => OBLIGATIONS[o.k] as unknown as ObligationDef<Obligation>;

/** Opens the next owed decision when nothing else is pending. Settles forced ones on the way. */
export function openNext(g: GameState): void {
  const s = rt(g);
  while (g.status === 'playing' && !g.pending && !s.obligationOpen && s.obligations.length > 0) {
    const o = s.obligations[0]!;
    if (defOf(o).settle(g, o)) {
      s.obligations.shift();
      continue;
    }
    g.pending = defOf(o).pending(g, o);
    s.obligationOpen = true;
  }
}

/** The obligation currently shown as the pending decision. */
const head = (g: GameState): Obligation | undefined => (rt(g).obligationOpen ? rt(g).obligations[0] : undefined);

/** A `table` obligation was confirmed through the base tableRule handler. */
export function closeTableObligation(g: GameState): void {
  if (head(g)?.k !== 'table') return;
  rt(g).obligations.shift();
  rt(g).obligationOpen = false;
}

registerPending('chooseCard', {
  allowEvents: false,
  enumerate: (g, actor, p) => {
    const o = head(g);
    return o && actor === p.player ? defOf(o).enumerate(g, o) : [];
  },
  check: (g, actor, a, p) => {
    const o = head(g);
    if (!o) return 'nothing to choose';
    if (actor !== p.player) return `${getPlayer(g, p.player)?.name ?? p.player} must choose`;
    return defOf(o).check(g, o, a);
  },
  apply: (g, _actor, a) => {
    const o = head(g)!;
    defOf(o).apply(g, o, a);
    rt(g).obligations.shift();
    rt(g).obligationOpen = false;
  },
});

function describeChoice(a: Extract<Action, { t: 'legacy' }>): string {
  const args = (a.args ?? {}) as ChooseArgs;
  const card = (c: Card) => (c.kind === 'city' ? cityName(c.city) : c.kind === 'event' ? c.event : c.kind === 'equipment' ? c.equipment : 'epidemic');
  if (args.scar) return `Take the scar ${args.scar}`;
  if (args.cities) return `Outbreak first: ${args.cities.map(cityName).join(', ')}`;
  if (args.city) return `Choose ${cityName(args.city)}`;
  if (args.card && args.pay) return `Pick up ${card(args.card)}, paying ${args.pay.map(card).join(' and ')}`;
  if (args.card) return `Discard ${card(args.card)}`;
  return 'Choose';
}

/** Registered only so `legalActions` labels the answers; it is never a turn action. */
registerLegacyAction('legacy', {
  id: 'choose',
  cost: () => 0,
  check: () => 'there is nothing to choose right now',
  apply: () => {},
  enumerate: () => [],
  label: (_g, a) => describeChoice(a),
});
