import { COLOR_NAMES, FORTUNES, WITCHES, costOf, shopKinds } from '../game/data.ts';
import type { Color } from '../game/data.ts';
import type { GameView } from '../game/view.ts';

/** One kind of token in the current game: every value it comes in and what it does. */
export interface TokenKind {
  color: Color;
  name: string;
  values: number[];
  rule: string;
  /** Where the token comes from, shown under its name. */
  source: string;
}

const WHITE_RULE = 'Moves its printed value. If your boomberries add up to more than the limit (7 unless something raises it) your cauldron explodes. A full flask returns the last one you placed.';

const SOURCE: Partial<Record<Color, string>> = {
  white: 'Starting bag (extra white 1 in round 6)',
  yellow: 'Shop from round 2',
  purple: 'Shop from round 3',
};

export const tokenName = (color: Color, value?: number) => color === 'loco' || value === undefined ? COLOR_NAMES[color] : `${COLOR_NAMES[color]} ${value}`;

/** The token key: derived from the room's book selection, so it is always the tokens this game really uses. */
export function tokenKinds(game: GameView): TokenKind[] {
  const rules = new Map<Color, string>(game.books);
  const shopValues = new Map<Color, number[]>();
  for (const kind of shopKinds(game.settings.books)) shopValues.set(kind.color, [...(shopValues.get(kind.color) ?? []), kind.value]);
  const kinds: TokenKind[] = [{ color: 'white', name: COLOR_NAMES.white, values: [1, 2, 3], rule: WHITE_RULE, source: SOURCE.white! }];
  for (const [color, values] of shopValues) {
    kinds.push({ color, name: COLOR_NAMES[color], values, rule: rules.get(color) ?? '', source: SOURCE[color] ?? (color === 'orange' ? 'Starting bag and shop' : color === 'green' ? 'Starting bag and shop' : 'Shop') });
  }
  const order: Color[] = ['white', 'orange', 'green', 'blue', 'red', 'yellow', 'purple', 'black', 'loco'];
  return kinds.sort((a, b) => order.indexOf(a.color) - order.indexOf(b.color));
}

export interface TokenFacts {
  title: string;
  rule: string;
  move: string;
  price: { now: number; base: number; reason: string } | null;
  stock: number | null;
  owned: number | null;
  source: string;
}

/** Everything the hover popup says about one token, drawn from the same data the shop and key use. */
export function describeToken(game: GameView, color: Color, value: number): TokenFacts {
  const kind = tokenKinds(game).find(entry => entry.color === color);
  const item = game.me?.shop.find(entry => entry.color === color && entry.value === value);
  const base = costOf(game.settings.books, color, value);
  const owned = game.me?.owned.find(entry => entry.color === color && entry.value === value);
  const stockKey = `${color}:${value}`;
  return {
    title: tokenName(color, value),
    rule: kind?.rule ?? '',
    move: color === 'loco' ? 'Movement depends on the locoweed book' : `Moves ${value} space${value === 1 ? '' : 's'}`,
    price: item && base !== null ? { now: item.cost, base, reason: priceReason(game, color, item.cost - base) } : null,
    stock: stockKey in game.supply ? game.supply[stockKey] : null,
    owned: game.me && game.phase !== 'brew' ? (owned?.count ?? 0) : null,
    source: kind?.source ?? '',
  };
}

function priceReason(game: GameView, color: Color, diff: number) {
  if (!diff) return '';
  const card = FORTUNES.find(entry => entry.id === game.fortune);
  if (card?.id === 'bargain' || (card?.id === 'moon' && color === 'yellow')) return card.name;
  return 'price change';
}

export interface PriceModifier { id: string; label: string; text: string }

/** Everything this round that changes what the shop costs or how much a brewer can spend. */
export function priceModifiers(game: GameView): PriceModifier[] {
  const mods: PriceModifier[] = [];
  const card = FORTUNES.find(entry => entry.id === game.fortune);
  if (card && ['bargain', 'moon', 'pumpkin-season'].includes(card.id)) mods.push({ id: card.id, label: card.name, text: card.text });
  if (game.round === 9) mods.push({ id: 'final', label: 'Final round', text: 'Nothing is bought. Every 5 money you have buys 1 victory point.' });
  if (game.me?.cheapRubies) mods.push({ id: 'g-cheap', label: 'Thrifty Alchemy', text: 'Refilling your flask and moving your droplet cost 1 ruby this round.' });
  for (const witch of game.me?.witches ?? []) {
    if (!witch.available || !witch.id.startsWith('b-')) continue;
    const info = WITCHES.find(entry => entry.id === witch.id);
    if (info) mods.push({ id: info.id, label: `${info.name} (yours)`, text: info.text });
  }
  return mods;
}
