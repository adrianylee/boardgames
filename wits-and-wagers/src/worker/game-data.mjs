import cards from '../../data/questions.json' with { type: 'json' };
import retired from '../../data/questions-retired.json' with { type: 'json' };
import { CATEGORY_WEIGHTS, DIFFICULTY_WEIGHTS, createDeck } from '../game/deck.mjs';

export const dependencies = createDeck(cards, undefined, retired);
export const deckSummary = {
  total: cards.length,
  defaults: { categories: CATEGORY_WEIGHTS, difficulties: DIFFICULTY_WEIGHTS },
  difficulties: Object.fromEntries(Object.keys(DIFFICULTY_WEIGHTS).map((level) =>
    [level, cards.filter((card) => card.difficulty === level).length])),
  categories: Object.fromEntries(
    [...new Set(cards.map((card) => card.category))].sort().map((category) =>
      [category, cards.filter((card) => card.category === category).length]),
  ),
};
