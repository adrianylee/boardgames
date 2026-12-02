import { END_SPACE, GOLD_COLORS_VP, ROUNDS, TRACK, costOf } from './data.ts';
import type { Color, WitchTier } from './data.ts';
import type { Decision, Placed, Rng, Token } from './engine.ts';
import { pullStats } from './stats.ts';
import type { BagEntry } from './stats.ts';
import type { GameView, PrivateState, PublicPlayer } from './view.ts';

export type BotLevel = 'normal' | 'hard';
export type BotCommand = { type: string } & Record<string, unknown>;

/** Share of decisions where a bot deliberately takes a legal option other than its best one. */
export const ERROR_RATE: Record<BotLevel, number> = { normal: 0.22, hard: 0.03 };

interface Option { command: BotCommand; score: number }
interface Seat { view: GameView; me: PublicPlayer; priv: PrivateState; bag: BagEntry[] }

const EXTRA: Record<Color, number> = { orange: 0, white: 0, green: 0.8, blue: 1, red: 1, yellow: 1.5, purple: 1.5, black: 1, loco: 1 };
/** Rough long-term value of owning a token, in VP. */
const worth = (color: Color, value: number) => color === 'white' ? -value : value + EXTRA[color];
const tokenWorth = (t: Token) => worth(t.color, t.value);
const WITCH_PENNY = 2;
const TIERS: WitchTier[] = ['bronze', 'silver', 'gold'];

const lastPos = (me: PublicPlayer) => me.cauldron.length ? Math.max(...me.cauldron.map(entry => entry.pos)) : me.start;
const printed = (entry: Placed) => entry.as ? entry.as.value : entry.token.color === 'loco' ? 1 : entry.token.value;
const effColor = (entry: Placed) => entry.as?.color ?? entry.token.color;
const space = (pos: number) => TRACK[Math.max(0, Math.min(pos, END_SPACE))];

function moneyWeight(round: number) {
  return round >= ROUNDS ? 0.2 : round >= 7 ? 0.3 : 0.4;
}

/** What finishing on the space after `pos` is worth, as if the brewer keeps both money and VP. */
function finishValue(view: GameView, pos: number) {
  const [money, vp, ruby] = space(pos + 1);
  return vp + money * moneyWeight(view.round) + ruby * 0.8;
}

function exploded(view: GameView, pos: number) {
  const [money, vp] = space(pos + 1);
  return Math.max(vp, money * moneyWeight(view.round));
}

/**
 * Every move this brewer could make now, best first. Reads only `view` (what the player sees) and the
 * player's own bag counts, which a real brewer knows from what they bought.
 */
export function rankMoves(view: GameView, id: string, bag: BagEntry[]): BotCommand[] {
  const me = view.players.find(entry => entry.id === id);
  const priv = view.me;
  if (!me || !priv || view.phase === 'finished') return [];
  const seat: Seat = { view, me, priv, bag };
  let options: Option[] = [];
  if (view.shopTurn === id) options = shopOptions(seat);
  else if (priv.queue[0]) options = decisionOptions(seat, priv.queue[0]);
  else if (view.phase === 'brew' && me.status === 'brewing') options = brewOptions(seat);
  return options.map((option, index) => ({ option, index }))
    .sort((a, b) => b.option.score - a.option.score || a.index - b.index)
    .map(({ option }) => option.command);
}

/** Best move most of the time; otherwise the runner-up or another random legal move. */
export function chooseMove(ranked: BotCommand[], level: BotLevel, rng: Rng): BotCommand | null {
  if (ranked.length > 1 && rng() < ERROR_RATE[level]) {
    return rng() < 0.5 ? ranked[1] : ranked[1 + Math.floor(rng() * (ranked.length - 1))];
  }
  return ranked[0] ?? null;
}

// ---------------------------------------------------------------- brewing

function brewOptions({ view, me, priv, bag }: Seat): Option[] {
  const options: Option[] = [];
  const pos = lastPos(me);
  const room = me.limit - me.whiteTotal;
  const stats = pullStats(bag, me.whiteTotal, me.limit, pos);
  const stop = finishValue(view, pos);
  const safe = finishValue(view, pos + Math.max(1, Math.round(stats.averageMove)));
  const draw = (1 - stats.explodeNext) * (safe + 0.3) + stats.explodeNext * exploded(view, pos);
  const best = Math.max(stop, draw);
  for (const t of me.laidOut) options.push({ command: { type: 'place-laid', tokenId: t.id }, score: best + 2 + t.value });
  for (const t of me.held) {
    const fits = t.color !== 'white' || t.value <= room;
    options.push({ command: { type: 'place-held', tokenId: t.id }, score: fits ? best + 1 + tokenWorth(t) : stop - 5 });
  }
  const last = me.cauldron.at(-1);
  if (priv.canFlask && last) {
    options.push({ command: { type: 'flask' }, score: last.token.value >= 2 && room <= 3 ? best + 1 : Math.min(stop, draw) - 1 });
  }
  if (priv.canDraw) options.push({ command: { type: 'draw' }, score: draw });
  // Stopping before a draw can explode is never right, so it is not offered as a possible mistake.
  if (priv.canStop && (!priv.canDraw || stats.explodeNext > 0)) options.push({ command: { type: 'stop' }, score: stop });
  const witch = (id: string) => priv.witches.some(entry => entry.id === id && entry.available);
  const whites = me.cauldron.filter(entry => effColor(entry) === 'white');
  if (witch('s-whites') && whites.length && priv.canDraw) {
    options.push({ command: { type: 'witch', witch: 's-whites' }, score: stats.explodeNext >= 0.35 && me.whiteTotal >= 5 ? stop + 1 : -5 });
  }
  if (witch('s-six') && priv.canDraw) {
    options.push({ command: { type: 'witch', witch: 's-six' }, score: stats.explodeNext >= 0.3 && room >= 1 ? stop + 0.5 : -5 });
  }
  return options;
}

// ---------------------------------------------------------------- shopping

interface Item { color: Color; value: number; cost: number }

function forSale(priv: PrivateState): Item[] {
  return priv.shop.filter(kind => kind.available && kind.stock > 0).map(({ color, value, cost }) => ({ color, value, cost }));
}

/** Purchases of up to two tokens of different colors within budget, best first. */
function baskets(items: Item[], budget: number) {
  const result: { items: Item[]; score: number }[] = [{ items: [], score: 0 }];
  const affordable = items.filter(item => item.cost <= budget);
  for (const [i, a] of affordable.entries()) {
    result.push({ items: [a], score: worth(a.color, a.value) + a.cost * 0.01 });
    for (const b of affordable.slice(i + 1)) {
      if (a.color !== b.color && a.cost + b.cost <= budget) {
        result.push({ items: [a, b], score: worth(a.color, a.value) + worth(b.color, b.value) + (a.cost + b.cost) * 0.01 });
      }
    }
  }
  return result.sort((x, y) => y.score - x.score);
}

const payloadItems = (items: Item[]) => items.map(({ color, value }) => ({ color, value }));

function shopOptions({ view, me, priv }: Seat): Option[] {
  const canShop = me.scoreChoice === 'both' || me.scoreChoice === 'shop';
  const none: Option = { command: { type: 'buy', payload: { items: [] } }, score: 0 };
  if (!canShop) return [none];
  const witches = (['b-double', 'b-ruby', 'b-copy'] as const).filter(id => priv.witches.some(entry => entry.id === id && entry.available));
  const budgetWith = (witch?: string) => witch === 'b-double' ? me.money * 2 : witch === 'b-ruby' ? me.money + 2 * me.rubies : me.money;
  if (view.round >= ROUNDS) {
    return [undefined, ...witches].map(witch => ({
      command: { type: 'buy', payload: { items: [], ...(witch ? { witch } : {}) } },
      score: Math.floor(budgetWith(witch) / 5) - (witch ? WITCH_PENNY : 0),
    }));
  }
  const items = forSale(priv);
  const options: Option[] = baskets(items, me.money).slice(0, 6)
    .map(basket => ({ command: { type: 'buy', payload: { items: payloadItems(basket.items) } }, score: basket.score }));
  for (const witch of witches) {
    const best = baskets(items, budgetWith(witch))[0];
    if (!best.items.length) continue;
    const copy = witch === 'b-copy' ? Math.max(...best.items.map(item => worth(item.color, item.value))) : 0;
    const copyIndex = best.items.findIndex(item => worth(item.color, item.value) === copy);
    options.push({
      command: { type: 'buy', payload: { items: payloadItems(best.items), witch, ...(witch === 'b-copy' ? { copy: copyIndex } : {}) } },
      score: best.score + copy - WITCH_PENNY,
    });
  }
  return options.length ? options : [none];
}

// ---------------------------------------------------------------- decisions

function decisionOptions(seat: Seat, d: Decision): Option[] {
  const { view, me, priv, bag } = seat;
  const decide = (choice: string, score: number, payload?: unknown): Option =>
    ({ command: { type: 'decide', decisionId: d.id, choice, ...(payload === undefined ? {} : { payload }) }, score });
  const room = me.limit - me.whiteTotal;
  const pick = (tokens: Token[]) => [
    ...tokens.map(t => decide(String(t.id), t.color === 'white' ? -t.value - 1 : tokenWorth(t))),
    decide('none', 0),
  ];
  const available = (color: Color) => priv.shop.some(kind => kind.color === color && kind.available);
  const witchFree = (id: string) => priv.witches.some(entry => entry.id === id && entry.available);
  const late = view.round >= ROUNDS - 2;
  switch (d.kind) {
    case 'skull1': case 'six': return pick(d.tokens);
    case 'mandrake1': return [decide('yes', 1), decide('no', 0)];
    case 'yellow6': return [decide('yes', 1.5), decide('no', 1)];
    case 'devil': {
      const options = [decide('none', 0)];
      if (me.essence >= 2) options.push(decide('double', d.token.value * 0.6));
      if (me.essence >= 3) options.push(decide('return', room - d.token.value <= 2 ? 2.5 : 0.3));
      return options;
    }
    case 'goiter': {
      let next = lastPos(me) + 1;
      while (next < END_SPACE && !TRACK[next][2]) next++;
      return [decide('ruby', next - lastPos(me) - d.token.value), decide('normal', 0)];
    }
    case 'newt': return [decide('yes', 1), decide('no', 0)];
    case 'locoE': {
      const top = lastPos(me);
      return [decide('none', 0), ...me.cauldron.filter(entry => effColor(entry) !== 'white')
        .map(entry => decide(String(entry.token.id), entry.pos >= top ? -5 : tokenWorth(entry.token) * 0.5))];
    }
    case 'red2': return [decide('place', 2), decide('save', 1), decide('bag', 0)];
    case 'exploded': return [decide('flask', 3), decide('accept', 0)];
    case 'patient': return d.options.map((option, index) => decide(option, -index));
    case 'fortune': return fortuneOptions(seat, d.card, decide, available);
    case 'essence': return Array.from({ length: d.max + 1 }, (_, level) => decide(String(level), level));
    case 'gas': {
      const books = view.settings.books;
      return [decide('skip', 0), ...forSale(priv).filter(item => (costOf(books, item.color, item.value) ?? Infinity) <= d.budget)
        .map(item => decide(`${item.color}:${item.value}`, worth(item.color, item.value)))];
    }
    case 'blast': {
      const [money, vp] = space(me.finalSpace);
      return [decide('yes', Math.min(vp, money * moneyWeight(view.round)) + 0.5 - WITCH_PENNY), decide('no', 0)];
    }
    case 'green2': {
      const choices = d.value === 1 ? ['orange:1'] : d.value === 2 ? ['blue:1', 'red:1'] : ['yellow:1', 'purple:1'];
      return [...choices.map(choice => {
        const [color, value] = choice.split(':');
        return decide(choice, worth(color as Color, Number(value)));
      }), decide('skip', -1)];
    }
    case 'green4': return Array.from({ length: Math.min(d.count, me.rubies) + 1 }, (_, n) => decide(String(n), n * 0.4));
    case 'green5': return [decide('none', 0), ...me.cauldron
      .filter(entry => effColor(entry) !== 'white' && printed(entry) <= d.maxValue)
      .map(entry => decide(String(entry.token.id), tokenWorth(entry.token)))];
    case 'purple2': {
      const left = ROUNDS - view.round;
      const rewards = [0, 3.8, 9, 14.7];
      return Array.from({ length: Math.min(d.count, 3) + 1 }, (_, n) => decide(String(n), rewards[n] - n * 0.6 * left));
    }
    case 'purple4': {
      const pairs = d.count >= 3 ? [[1, 2], [2, 4], [1, 4]] : d.count === 2 ? [[1, 2], [2, 4]] : [[1, 2]];
      const options = [decide('skip', 0)];
      for (const entry of me.cauldron) {
        const { color, value } = entry.token;
        if (!['green', 'blue', 'red', 'yellow'].includes(color)) continue;
        for (const [from, to] of pairs) {
          if (value === from && (view.supply[`${color}:${to}`] ?? 0) > 0) options.push(decide(`${entry.token.id}>${to}`, to - from));
        }
      }
      return options;
    }
    case 'bonus-shop': {
      if (view.round >= ROUNDS) return [decide('buy', Math.floor(d.budget / 5), { items: [] }), decide('skip', 0)];
      return [...baskets(forSale(priv), d.budget).slice(0, 4).map(basket => decide('buy', basket.score, { items: payloadItems(basket.items) })),
        decide('skip', -0.1)];
    }
    case 'score': {
      const options: Option[] = [];
      const [money, vp, ruby] = space(me.finalSpace);
      if (me.scoreChoice === 'both') options.push(decide('continue', 0));
      else {
        options.push(decide('vp', vp));
        options.push(decide('shop', view.round >= ROUNDS ? Math.floor(money / 5) : money * moneyWeight(view.round)));
      }
      const base = me.scoreChoice === 'both' ? 0 : Math.max(vp, money * moneyWeight(view.round));
      const colors = new Set(me.cauldron.map(effColor).filter(color => color !== 'white')).size;
      const dump = bag.filter(entry => (entry.color !== 'white' && [2, 4, 6].includes(entry.value)) || entry.color === 'purple' || entry.color === 'loco')
        .reduce((sum, entry) => sum + entry.count, 0);
      const gold: [string, number][] = [
        ['g-colors', GOLD_COLORS_VP(colors)],
        ['g-rubies', Math.max(0, vp - ruby) * 0.8],
        ['g-dump', dump * 2],
        ['g-cheap', late ? 0 : Math.floor(me.rubies / 2)],
      ];
      for (const [id, value] of gold) if (witchFree(id)) options.push(decide(id, base + value - WITCH_PENNY - 0.5));
      return options;
    }
    case 'rubies': {
      const price = priv.cheapRubies ? 1 : 2;
      if (view.round >= ROUNDS) return me.rubies >= 2 ? [decide('vp', 1), decide('done', 0)] : [decide('done', 0)];
      const options = [decide('done', 0)];
      if (me.rubies >= price && !me.flask) options.push(decide('flask', 2));
      if (me.rubies >= price) options.push(decide('droplet', 1.5));
      return options;
    }
    case 'shop': return [];
  }
}

function fortuneOptions(
  { me }: Seat, card: string, decide: (choice: string, score: number) => Option, available: (color: Color) => boolean,
): Option[] {
  switch (card) {
    case 'choices': return [decide('rubies', 3), ...['black:1', 'green:2', 'blue:2', 'red:2', 'yellow:2']
      .filter(choice => available(choice.split(':')[0] as Color))
      .map(choice => decide(choice, worth(choice.split(':')[0] as Color, Number(choice.split(':')[1]))))];
    case 'sweep': return [decide('yes', 1), decide('skip', 0)];
    case 'market': return [decide('vp', 2), decide('ruby', me.flask ? 0.8 : 2.5)];
    case 'witch-market': {
      const options = [decide('skip', 0)];
      for (const tier of TIERS) if (!me.witchUsed[tier]) {
        for (const choice of ['yellow:2', 'blue:2', 'red:2', 'green:2', 'orange:1']) {
          const [color, value] = choice.split(':');
          if (available(color as Color)) options.push(decide(`${tier}:${choice}`, worth(color as Color, Number(value)) - WITCH_PENNY - 0.5));
        }
      }
      return options;
    }
    case 'hex-tax': return [decide('skip', 0), ...TIERS.filter(tier => !me.witchUsed[tier]).map((tier, index) => decide(tier, 1.5 - index * 0.3))];
    default: return [decide('skip', 0)];
  }
}
