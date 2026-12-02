import { CARDS, ESTABLISHMENTS } from './catalog.ts';
import type { Establishment, Icon, Landmark } from './catalog.ts';
import { buildOffer } from './match.ts';
import type { Match, MatchAction } from './match.ts';
import type { Player } from './opening.ts';

export type BotLevel = 'normal' | 'hard';
export const BOT_LEVELS: readonly BotLevel[] = ['normal', 'hard'];
const ERROR_RATE: Record<BotLevel, number> = { normal: 0.22, hard: 0.03 };
const HORIZON = 10;

export const isBotId = (id: string) => id.startsWith('bot-');

/** The seat a bot must act for right now, or null. Resolution animations are advanced by the room alarm, not by bots. */
export function botToMove(game: Match): number | null {
  if (game.phase === 'finished' || game.phase === 'resolve') return null;
  const level = game.bots?.[game.players[game.activeSeat].id];
  return level ? game.activeSeat : null;
}

interface Option { action: MatchAction; score: number }

const oneDie = (total: number) => total >= 1 && total <= 6 ? 1 / 6 : 0;
const twoDice = (total: number) => total >= 2 && total <= 12 ? (6 - Math.abs(total - 7)) / 36 : 0;
const totals = Array.from({ length: 12 }, (_, index) => index + 1);

type Cities = Record<string, number>;

function countIcon(establishments: Cities, icon: Icon) {
  return Object.entries(establishments).reduce(
    (sum, [id, copies]) => sum + (ESTABLISHMENTS[id].icon === icon ? copies : 0), 0);
}

const halfOf = (coins: number) => coins > 10 ? Math.floor(coins / 2) : 0;

/**
 * Expected coins per round for one city, from public information only: the card
 * counts and balances every player can see. Opponents are assumed to roll a mix of one and two dice.
 */
function income(game: Match, owner: Player, establishments: Cities, extraLandmark?: Landmark) {
  const opponents = game.players.filter(player => player !== owner);
  const landmarks = [...game.players.flatMap(player => player.landmarks.map(id => CARDS[id] as Landmark)), ...(extraLandmark ? [extraLandmark] : [])];
  const bonus = new Set<Icon>();
  for (const landmark of landmarks) if (landmark.effect.kind === 'income-bonus') bonus.add(landmark.effect.icon);
  const mine = (extraLandmark ? [...owner.landmarks.map(id => CARDS[id] as Landmark), extraLandmark] : owner.landmarks.map(id => CARDS[id] as Landmark));

  const perTotal = (total: number, onMyTurn: boolean) => {
    let sum = 0;
    for (const [id, copies] of Object.entries(establishments)) {
      const card: Establishment = ESTABLISHMENTS[id];
      if (!card.numbers.includes(total)) continue;
      const extra = bonus.has(card.icon) ? 1 : 0;
      const effect = card.effect;
      if (card.color === 'blue' || (card.color === 'green' && onMyTurn)) {
        if (effect.kind === 'bank') sum += copies * (effect.coins * (effect.per ? countIcon(establishments, effect.per) : 1) + extra);
      } else if (card.color === 'red' && !onMyTurn && effect.kind === 'restaurant') {
        sum += copies * (effect.coins + extra);
      } else if (card.color === 'purple' && onMyTurn) {
        if (effect.kind === 'collect') sum += copies * effect.coins * opponents.length;
        else if (effect.kind === 'take-half') sum += copies * opponents.reduce((total2, opponent) => total2 + halfOf(opponent.coins), 0);
        else if (effect.kind === 'exchange') sum += copies * 0.8;
      }
    }
    return sum;
  };

  const own = (probability: (total: number) => number, twoDiceRoll: boolean) => {
    let value = totals.reduce((sum, total) => sum + probability(total) * perTotal(total, true), 0);
    for (const landmark of landmarks) {
      const effect = landmark.effect;
      if (effect.kind === 'roll-income' && twoDiceRoll) value += probability(effect.total) * effect.coins;
    }
    if (twoDiceRoll) {
      for (const landmark of mine) {
        const effect = landmark.effect;
        if (effect.kind === 'doubles-collection') value += (1 / 6) * effect.coins * opponents.length;
        else if (effect.kind === 'doubles-turn') value += (1 / 6) * 3;
        else if (effect.kind === 'no-income') value += 0.3 * effect.coins;
      }
    }
    return value;
  };
  const ownTurn = Math.max(own(oneDie, false), own(twoDice, true));
  const blend = (total: number) => (oneDie(total) + twoDice(total)) / 2;
  const otherTurns = totals.reduce((sum, total) => sum + blend(total) * perTotal(total, false), 0) * opponents.length;
  return ownTurn + otherTurns;
}

function withCards(establishments: Cities, add?: string, remove?: string): Cities {
  const next = { ...establishments };
  if (add) next[add] = (next[add] ?? 0) + 1;
  if (remove && --next[remove] === 0) delete next[remove];
  return next;
}

function rollOptions(game: Match, owner: Player): Option[] {
  const mine = owner.landmarks.map(id => CARDS[id] as Landmark);
  const value = (dice: 1 | 2) => {
    const probability = dice === 1 ? oneDie : twoDice;
    let sum = 0;
    for (const total of totals) {
      sum += probability(total) * ownRollValue(game, owner, total);
    }
    if (dice === 2) {
      for (const landmark of mine) {
        const effect = landmark.effect;
        if (effect.kind === 'roll-income') sum += twoDice(effect.total) * effect.coins;
        else if (effect.kind === 'doubles-collection') sum += (1 / 6) * effect.coins * (game.players.length - 1);
        else if (effect.kind === 'doubles-turn') sum += (1 / 6) * 3;
        else if (effect.kind === 'no-income') sum += 0.3 * effect.coins;
        else if (effect.kind === 'doubles-transfer') sum -= (1 / 6) * 1.5;
      }
    }
    return sum;
  };
  return ([1, 2] as const).map(dice => ({ action: { type: 'roll', dice }, score: value(dice) }));
}

function ownRollValue(game: Match, owner: Player, total: number) {
  const bonus = new Set<Icon>();
  for (const player of game.players) {
    for (const id of player.landmarks) {
      const effect = (CARDS[id] as Landmark).effect;
      if (effect.kind === 'income-bonus') bonus.add(effect.icon);
    }
  }
  const opponents = game.players.filter(player => player !== owner);
  let sum = 0;
  for (const [id, copies] of Object.entries(owner.establishments)) {
    const card = ESTABLISHMENTS[id];
    if (!card.numbers.includes(total) || card.color === 'red') continue;
    const extra = bonus.has(card.icon) ? 1 : 0;
    const effect = card.effect;
    if (effect.kind === 'bank') sum += copies * (effect.coins * (effect.per ? countIcon(owner.establishments, effect.per) : 1) + extra);
    else if (effect.kind === 'collect') sum += copies * effect.coins * opponents.length;
    else if (effect.kind === 'take-half') sum += copies * opponents.reduce((total2, opponent) => total2 + halfOf(opponent.coins), 0);
    else if (effect.kind === 'exchange') sum += copies * 0.8;
  }
  return sum;
}

function landmarkValue(game: Match, owner: Player, card: Landmark, cost: number) {
  const opponents = game.players.filter(player => player !== owner);
  const owned = owner.landmarks.length;
  if (owned + 1 >= 3 || card.effect.kind === 'win') return 1e6;
  const effect = card.effect;
  let immediate = 0;
  switch (effect.kind) {
    case 'build-collect':
      immediate = opponents.reduce((sum, opponent) => {
        const count = effect.per === 'landmarks' ? opponent.landmarks.length
          : effect.per ? countIcon(opponent.establishments, effect.per) : 1;
        return sum + Math.min(opponent.coins, effect.coins * count);
      }, 0);
      break;
    case 'build-take-half':
      immediate = opponents.reduce((sum, opponent) => sum + halfOf(opponent.coins), 0);
      break;
    case 'equalize': {
      const pool = Math.ceil(game.players.reduce((sum, player) => sum + player.coins, 0) / game.players.length);
      immediate = pool - (owner.coins - cost);
      break;
    }
    case 'extra-turn':
      immediate = 4;
      break;
    case 'pass-income':
      immediate = 6;
      break;
    case 'discount':
      immediate = effect.global ? 0 : 4;
      break;
  }
  const growth = (income(game, owner, owner.establishments, card) - income(game, owner, owner.establishments)) * Math.max(3, HORIZON - 2 * owned);
  return 18 + 12 * owned + immediate + growth - cost * 0.5;
}

function buildOptions(game: Match, owner: Player): Option[] {
  const options: Option[] = [];
  const horizon = Math.max(3, HORIZON - 2 * owner.landmarks.length);
  const before = income(game, owner, owner.establishments);
  const passIncome = game.players.reduce((sum, player) => sum + player.landmarks.reduce((total, id) => {
    const effect = (CARDS[id] as Landmark).effect;
    return total + (effect.kind === 'pass-income' ? effect.coins : 0);
  }, 0), 0);
  options.push({ action: { type: 'build', cardId: null }, score: 0.3 + passIncome });

  const cheapestLandmark = Math.min(...game.supply.landmarks.stacks.map(stack => buildOffer(game, owner, CARDS[stack.id]).cost));
  for (const row of [game.supply.low, game.supply.high, game.supply.landmarks]) {
    for (const { id } of row.stacks) {
      const card = CARDS[id];
      const offer = buildOffer(game, owner, card);
      if (offer.blocked) continue;
      let score: number;
      if (card.row === 'landmarks') {
        score = landmarkValue(game, owner, card, offer.cost);
      } else {
        const gain = income(game, owner, withCards(owner.establishments, id)) - before;
        const saving = owner.coins - offer.cost < cheapestLandmark && owner.coins >= cheapestLandmark * 0.5;
        score = gain * horizon - offer.cost * (saving ? 0.8 : 0.4);
      }
      options.push({ action: { type: 'build', cardId: id }, score });
    }
  }
  return options;
}

function choiceOptions(game: Match, owner: Player): Option[] {
  const choice = game.choice;
  const before = income(game, owner, owner.establishments);
  if (choice?.kind === 'move') {
    const recipient = game.players.find(player => player.id === choice.recipientId)!;
    const recipientBefore = income(game, recipient, recipient.establishments);
    return Object.keys(owner.establishments).map(cardId => ({
      action: { type: 'choose', decision: { kind: 'move', cardId } } as MatchAction,
      score: income(game, owner, withCards(owner.establishments, undefined, cardId)) - before
        - 0.5 * (income(game, recipient, withCards(recipient.establishments, cardId)) - recipientBefore),
    }));
  }
  const options: Option[] = [{ action: { type: 'choose', decision: { kind: 'skip' } }, score: 0.05 }];
  for (const opponent of game.players) {
    if (opponent === owner) continue;
    const opponentBefore = income(game, opponent, opponent.establishments);
    for (const give of Object.keys(owner.establishments)) {
      for (const take of Object.keys(opponent.establishments)) {
        const gain = income(game, owner, withCards(owner.establishments, take, give)) - before;
        const denied = opponentBefore - income(game, opponent, withCards(opponent.establishments, give, take));
        options.push({
          action: { type: 'choose', decision: { kind: 'exchange', give, take, opponentId: opponent.id } },
          score: gain + 0.5 * denied,
        });
      }
    }
  }
  return options;
}

function legalOptions(game: Match, owner: Player): Option[] {
  switch (game.phase) {
    case 'roll': return rollOptions(game, owner);
    case 'opening': case 'build': return buildOptions(game, owner);
    case 'choice': return choiceOptions(game, owner);
    default: return [];
  }
}

/**
 * The one action the bot at `seat` takes now. It sees only public state (cities, balances, visible
 * supply stacks), never the hidden decks, and every option it emits is one the rules accept.
 */
export function botMove(game: Match, seat: number, rng: () => number = Math.random): MatchAction {
  const owner = game.players[seat];
  const level = game.bots?.[owner.id];
  if (!level || seat !== game.activeSeat) throw new Error('This seat is not a bot to move.');
  const options = legalOptions(game, owner);
  if (!options.length) throw new Error('The bot has no legal action.');
  options.sort((a, b) => b.score - a.score);
  const others = options.slice(1);
  if (others.length && rng() < ERROR_RATE[level]) {
    return others[Math.min(others.length - 1, Math.floor(rng() * others.length))].action;
  }
  return options[0].action;
}
