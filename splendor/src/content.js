import cards from '../data/cards.json' with { type: 'json' };
import nobles from '../data/nobles.json' with { type: 'json' };

export const COLORS = Object.freeze(['black', 'white', 'red', 'blue', 'green']);
export const TOKEN_TYPES = Object.freeze([...COLORS, 'gold']);
export const SOURCE_LABELS = Object.freeze({
  black: 'Onyx', white: 'Diamond', red: 'Ruby', blue: 'Sapphire', green: 'Emerald', gold: 'Gold',
});
for (const card of cards) { Object.freeze(card.cost); Object.freeze(card.source); Object.freeze(card); }
for (const noble of nobles) { Object.freeze(noble.requirement); Object.freeze(noble.source); Object.freeze(noble); }
export const DEVELOPMENT_CARDS = Object.freeze(cards);
export const SOURCE_NOBLES = Object.freeze(nobles);
export const CONTENT_STATUS = Object.freeze({ developments: 'complete', nobles: '10 of 10 (4 rulebook-visible, 6 from the owner copy pattern)', standardSetup: 'ready' });
