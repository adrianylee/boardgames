import {evaluateHand, compareHands, RANK_NAMES} from './poker.js';
export {evaluateHand, compareHands, RANK_NAMES};
export const TOOL_TYPES = ['goggles', 'lockpick', 'smoke', 'phone'];
export const PROVISIONAL_TOOL_DECK = ['goggles', 'goggles', 'goggles', 'lockpick', 'lockpick', 'lockpick', 'smoke', 'smoke', 'phone', 'phone'];
export const TOOL_NOTICE = 'Provisional tool mix: 3 Night Vision Goggles, 3 Lock Picks, 2 Smoke Grenades, and 2 Burner Phones. These are not verified physical-deck frequencies. Import your card inventory to replace them.';
export const COLORS = ['white', 'yellow', 'orange', 'red'];

// Every host setting. The lobby renders this table, `configure` validates against it, and `view().config` reports it.
export const SETTINGS = [
  {key: 'morePlayers', label: 'More Players', kind: 'toggle', default: false, help: 'Seats seven to ten players with 0-star, 7-star and 8-star chips and exit chips.'},
  {key: 'jokers', label: 'Jokers', kind: 'toggle', default: false, help: 'Shuffles two Jokers into the deck. A Joker is replaced by a choice of two cards.'},
  {key: 'tools', label: 'Tools of the Trade', kind: 'toggle', default: false, help: 'Deals each player one single-use tool card for the whole game.'},
  {key: 'vaults', label: 'Extra Vaults', kind: 'toggle', default: false, help: 'Win with five gold bars instead of three. A vault card can lock the yellow or orange chips of the next heist.'},
  {key: 'mode', label: 'Difficulty mode', kind: 'choice', default: 'base', options: [['base', 'Base game'], ['advanced', 'Advanced'], ['professional', 'Professional'], ['masterThief', 'Master Thief']], help: 'Advanced reveals a challenge card after a success and a specialist card after a failure. Professional adds one challenge for the whole game. Master Thief keeps two challenges active, has no specialists and loses at two alarms.'},
  {key: 'stackOrder', label: 'Card stack order', kind: 'choice', default: 'ordered', options: [['ordered', 'In order, 1 to 10'], ['shuffled', 'Shuffled']], help: 'The order of the challenge and specialist stacks. The rulebook plays them in order the first time.'},
  {key: 'exitVariant', label: 'Exit chips', kind: 'choice', default: 'standard', options: [['standard', 'Standard'], ['mastermind', 'Mastermind (one fewer)'], ['megaMastermind', 'Mega Mastermind (one exit at ten players)'], ['easier', 'Easier (one exit at five or six players)']], help: 'Players holding an exit chip skip the showdown. Fewer exits is harder.'},
  {key: 'dealer', label: 'The Dealer', kind: 'choice', default: 'off', options: [['off', 'No dealer'], [1, 'Variant 1: dealer plays community cards from seven pocket cards'], [2, 'Variant 2: dealer picks from drawn cards, chip passes every round'], [3, 'Variant 3: dealer picks from drawn cards, chip passes every heist']], help: 'One player chooses the community cards. Works with Texas Hold\'em and Omaha.'},
  {key: 'poker', label: 'Poker variant', kind: 'choice', default: 'holdem', options: [['holdem', 'Texas Hold\'em'], ['omaha', 'Omaha'], ['stud', 'Seven Card Stud'], ['bananaSplit', 'Banana Split'], ['voteOfChange', 'Vote of Change']], help: 'Changes how many pocket cards are dealt and which face-up cards count for whom.'},
];
const DEFAULTS = Object.fromEntries(SETTINGS.map(setting => [setting.key, setting.default]));
// Rooms store only the settings a host has touched, so a room saved before a setting existed reads its default.
const opt = (s, key) => s.config[key] ?? DEFAULTS[key];

const check = (condition, message) => { if (!condition) throw Error(message); };
// The random source of the action being applied. `act` is synchronous, so one action owns it at a time.
let rng = Math.random;
const shuffle = (items, random) => {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
};
const note = (s, text) => { s.log.push(text); s.log = s.log.slice(-100); };
const seat = (s, id) => s.players.findIndex(p => p.id === id);
const left = (s, index) => (index + 1) % s.players.length;
const draw = s => {
  if (!s.deck.length) {
    s.deck = shuffle(s.discard.filter(c => !c.joker && c.id !== 'specialist-jack').map(({exposed, ...card}) => card), rng);
    s.discard = [];
  }
  check(s.deck.length > 0, 'The draw pile is empty.');
  return s.deck.pop();
};
const cardAt = (s, index, id) => { const card = s.players[index].pocket.find(c => c.id === id); check(card, 'Choose one of your pocket cards.'); return card; };
const isFace = card => card.rank >= 11 && card.rank <= 13;
export function makeDeck(jokers = false) {
  const cards = ['S', 'H', 'D', 'C'].flatMap(suit => Array.from({length: 13}, (_, i) => ({id: suit + (i + 2), rank: i + 2, suit})));
  if (jokers) cards.push({id: 'joker-1', joker: true}, {id: 'joker-2', joker: true});
  return cards;
}
export function chipValues(count) {
  if (count <= 8) return Array.from({length: count}, (_, i) => i + 1);
  return [...Array(count - 8).fill(0), 1, 2, 3, 4, 5, 6, 7, 8];
}
const EXIT_CHIPS = {
  standard: {7: 1, 8: 2, 9: 2, 10: 3},
  mastermind: {7: 0, 8: 1, 9: 1, 10: 2},
  megaMastermind: {7: 0, 8: 1, 9: 1, 10: 1},
  easier: {5: 1, 6: 1, 7: 1, 8: 2, 9: 2, 10: 3},
};
// Falls back to the standard table so `counts.map(exitsRequired)` keeps working when map passes an index.
export const exitsRequired = (count, variant = 'standard') => (EXIT_CHIPS[variant] ?? EXIT_CHIPS.standard)[count] ?? 0;
export function validateToolDeck(deck) {
  check(Array.isArray(deck) && deck.length === 10 && deck.every(t => TOOL_TYPES.includes(t)), 'Tools need a ten-entry inventory using goggles, lockpick, smoke, and phone.');
  check(deck.filter(t => t === 'phone').length <= 5, 'At most five Burner Phones can draw two distinct specialists from the ten-card specialist deck.');
  return [...deck];
}

// A face-up card. A Joker is replaced by two stacked alternatives, recursively.
function place(s, card) {
  if (!card.joker) { const {exposed, ...plain} = card; return [plain]; }
  s.discard.push(card);
  note(s, 'A community Joker creates an alternative-card stack.');
  return [...communityPosition(s), ...communityPosition(s)];
}
const communityPosition = s => place(s, draw(s));
const STAGED = [0, 0, 3, 1, 1];
const dealStaged = (s, round) => { for (let i = 0; i < STAGED[round]; i++) s.board.push(communityPosition(s)); };

// Poker variants. `pocket` is the hand size, `shared(n)` the face-up positions on the table by round 4 for n players,
// `deal` puts out a round's face-up cards (or opens a decision), `open` lists the positions one seat may combine with
// its pocket, `exact` forces [pocket, open] counts, and `roundTwo` is what the round-2 challenges inspect.
// `staged` marks the flop-turn-river deal that the Dealer can take over.
export const VARIANTS = {
  holdem: {label: 'Texas Hold\'em', pocket: 2, shared: () => 5, staged: true, deal: dealStaged, open: s => s.board, roundTwo: s => s.board},
  omaha: {label: 'Omaha', pocket: 4, shared: () => 5, staged: true, exact: [2, 3], deal: dealStaged, open: s => s.board, roundTwo: s => s.board},
  stud: {
    label: 'Seven Card Stud', pocket: 3, shared: n => 4 * n,
    deal: s => s.personal.forEach(cards => cards.push(communityPosition(s))),
    open: (s, index) => s.personal[index],
    roundTwo: s => s.personal.map(cards => cards[1]),
  },
  bananaSplit: {
    label: 'Banana Split', pocket: 2, shared: n => 3 * n,
    deal: (s, round) => { if (round > 1) s.between.forEach(cards => cards.push(communityPosition(s))); },
    // between[i] lies between seat i and the seat to its left.
    open: (s, index) => [...s.between[(index + s.players.length - 1) % s.players.length], ...s.between[index]],
    roundTwo: s => s.between.map(cards => cards[0]),
  },
  voteOfChange: {
    label: 'Vote of Change', pocket: 2, shared: () => 5,
    deal: (s, round) => {
      if (round === 1) { for (let i = 0; i < 5; i++) s.board.push(communityPosition(s)); return; }
      s.phase = 'vote';
      s.pending = {kind: 'vote', votes: {}};
    },
    open: s => s.board, roundTwo: s => s.board,
  },
};
const variant = s => VARIANTS[opt(s, 'poker')];
const openCards = (s, index) => variant(s).open(s, index) ?? [];
const handOf = (s, index) => evaluateHand(s.players[index].pocket, openCards(s, index), variant(s).exact);

// The Dealer. `extraPocket` cards go to the dealer at the deal, `source` is where community cards come from,
// and `passes` is when the chip moves left.
const DEALERS = {
  1: {extraPocket: 5, source: 'pocket', passes: 'heist'},
  2: {extraPocket: 0, source: 'draw', passes: 'round'},
  3: {extraPocket: 0, source: 'draw', passes: 'heist'},
};

// Challenge cards, keyed by number, with hooks at named points of a heist:
//   extraPocket     added to every pocket at the deal
//   roundDealt(s)   after a round's face-up cards are out, before its chips
//   skipsChips(r)   the round is dealt but has no chips
//   locks(chip, round, chips)  the chip stays with its first owner
//   hidesHistory    earlier rounds' chips are not shown during the heist
//   guess           a group guess about the last player to reveal, checked when the heist is settled
function redrawPocket(s, name, onFaces, pickChip) {
  const white = s.history.find(entry => entry.round === 1);
  if (s.round !== 2 || !white) return;
  if (variant(s).roundTwo(s).some(position => position.some(isFace)) !== onFaces) return;
  const player = s.players[pickChip(white.chips).owner];
  const count = player.pocket.length;
  s.discard.push(...player.pocket.splice(0));
  for (let i = 0; i < count; i++) player.pocket.push(draw(s));
  note(s, `${name}: ${player.name} discards their pocket cards and draws ${count} new ones.`);
}
const highest = chips => chips.reduce((best, chip) => chip.value > best.value ? chip : best);
const CARD_VALUES = Array.from({length: 13}, (_, i) => [i + 2, {11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace'}[i + 2] ?? String(i + 2)]);
export const CHALLENGES = {
  1: {name: 'Quick Access', text: 'No white chips this heist. After the pocket cards are dealt, play goes straight to round 2.', skipsChips: round => round === 1},
  2: {name: 'Noise Sensors', text: 'The 1-star chips of rounds 1, 2 and 3 cannot change owner once taken.', locks: (chip, round) => round <= 3 && chip.value === 1},
  3: {name: 'Motion Detector', text: 'If a Jack, Queen or King is among the round 2 cards, the holder of the white 1-star chip discards their pocket cards and draws new ones.', roundDealt: s => redrawPocket(s, 'Motion Detector', true, chips => chips.find(chip => chip.value === 1))},
  4: {name: 'Retina Scan', text: 'Before the highest red chip reveals, the other players name one card value they believe is in that player\'s pocket. A wrong guess fails the heist.', guess: {ask: 'rank', options: CARD_VALUES, correct: (s, index, value) => s.players[index].pocket.some(card => card.rank === value)}},
  5: {name: 'Hasty Getaway', text: 'No orange chips this heist. The round 3 card is revealed and play goes straight to round 4.', skipsChips: round => round === 3},
  6: {name: 'Ventilation Shaft', text: 'The highest chips of rounds 1, 2 and 3 cannot change owner once taken.', locks: (chip, round, chips) => round <= 3 && chip.value === highest(chips).value},
  7: {name: 'Laser Tripwires', text: 'If no Jack, Queen or King is among the round 2 cards, the holder of the highest white chip discards their pocket cards and draws new ones.', roundDealt: s => redrawPocket(s, 'Laser Tripwires', false, highest)},
  8: {name: 'Blackout', text: 'The chips of each round are discarded when the next round begins, so nobody can look back at them.', hidesHistory: true},
  9: {name: 'Fingerprint Scan', text: 'Before the highest red chip reveals, the other players name the hand ranking they believe that player has. A wrong guess fails the heist.', guess: {ask: 'ranking', options: RANK_NAMES.map((name, value) => [value, name]), correct: (s, index, value) => handOf(s, index).score[0] === value}},
  10: {name: 'Security Cameras', text: 'Everyone is dealt one extra pocket card.', extraPocket: 1},
};
const activeChallenges = s => (s.mode?.challenges ?? []).map(number => ({number, ...CHALLENGES[number]}));

// Difficulty modes. `opening` challenges are revealed at random before the first heist. With turnover 'outcome' they
// stay all game and each heist's result reveals a challenge (success) or a specialist (failure) for the next heist
// only. With turnover 'lowest' the lowest-numbered active challenge is replaced at each later heist.
const MODES = {
  base: {alarms: 3, opening: 0, turnover: null, specialists: false, without: []},
  advanced: {alarms: 3, opening: 0, turnover: 'outcome', specialists: true, without: []},
  professional: {alarms: 3, opening: 1, turnover: 'outcome', specialists: true, without: [1]},
  masterThief: {alarms: 2, opening: 2, turnover: 'lowest', specialists: false, without: [1]},
};
function setUpMode(s, phoneSpecialists) {
  const mode = MODES[opt(s, 'mode')];
  const stack = numbers => opt(s, 'stackOrder') === 'shuffled' ? shuffle(numbers, rng) : numbers;
  const challengeStack = mode.turnover ? stack(Object.keys(CHALLENGES).map(Number).filter(n => !mode.without.includes(n))) : [];
  const opening = Array.from({length: mode.opening}, () => challengeStack.splice(Math.floor(rng() * challengeStack.length), 1)[0]).sort((a, b) => a - b);
  const specialistStack = mode.specialists ? stack(Object.keys(SPECIALIST_RULES).map(Number).filter(n => !phoneSpecialists.includes(n))) : [];
  s.mode = {challengeStack, specialistStack, permanent: mode.turnover === 'outcome' ? opening : [], challenges: opening, specialist: null};
}
function turnModeCards(s) {
  const mode = MODES[opt(s, 'mode')], cards = s.mode;
  if (mode.turnover === 'outcome') {
    cards.challengeStack.push(...cards.challenges.filter(n => !cards.permanent.includes(n)));
    if (cards.specialist) cards.specialistStack.push(cards.specialist.number);
    cards.challenges = [...cards.permanent];
    cards.specialist = null;
    if (s.lastResult.correct) cards.challenges.push(...cards.challengeStack.splice(0, 1));
    else if (cards.specialistStack.length) cards.specialist = {number: cards.specialistStack.shift(), used: false};
  } else if (mode.turnover === 'lowest') {
    const lowest = Math.min(...cards.challenges);
    cards.challengeStack.push(lowest);
    cards.challenges = [...cards.challenges.filter(n => n !== lowest), cards.challengeStack.shift()];
  }
}

// Specialist cards, keyed by number. `immediate` ones are used straight after the pocket cards are dealt,
// `targeted` ones name a player, and `discards` makes the target give up a card afterwards
// ('any' card, or any 'other' than the one just received).
const pocketPoints = card => card.rank === 14 ? 11 : Math.min(card.rank, 10);
export const SPECIALIST_RULES = {
  1: {name: 'Informant', text: 'One player secretly shows exactly one of their pocket cards to one other player.', targeted: true, use(s, {target, action, returnPhase}) {
    check(Number.isInteger(action.to) && s.players[action.to] && action.to !== target, 'Choose another viewer.');
    s.phase = 'specialist-choice';
    s.pending = {kind: 'informant', seat: target, to: action.to, returnPhase};
  }},
  2: {name: 'Getaway Driver', text: 'One player tells everyone the ranking of their current hand.', targeted: true, use(s, {target}) {
    note(s, `${s.players[target].name} has ${handOf(s, target).rank}.`);
  }},
  3: {name: 'Investor', text: 'Straight after the deal, everyone says how many Jacks, Queens and Kings they hold.', immediate: true, use(s) {
    for (const player of s.players) note(s, `${player.name} has ${player.pocket.filter(isFace).length} face cards.`);
  }},
  4: {name: 'Mastermind', text: 'One player tells everyone how many pocket cards of one chosen value they hold.', targeted: true, use(s, {target, action}) {
    check(Number.isInteger(action.rank) && action.rank >= 2 && action.rank <= 14, 'Choose a rank from 2 to Ace.');
    note(s, `${s.players[target].name} has ${s.players[target].pocket.filter(c => c.rank === action.rank).length} pocket cards of rank ${action.rank}.`);
  }},
  5: {name: 'Hacker', text: 'One player draws a card, then discards one pocket card.', targeted: true, discards: 'any', use(s, {target}) {
    s.players[target].pocket.push(draw(s));
  }},
  6: {name: 'Coordinator', text: 'Straight after the deal, everyone passes one pocket card to the player on their left at the same time.', immediate: true, use(s, {returnPhase}) {
    s.phase = 'specialist-choice';
    s.pending = {kind: 'pass', choices: {}, returnPhase};
  }},
  7: {name: 'Jack', text: 'One player adds a suitless Jack to their pocket, then discards another pocket card.', targeted: true, discards: 'other', use(s, {target}) {
    s.players[target].pocket.push({id: 'specialist-jack', rank: 11, suit: null});
  }},
  8: {name: 'Math Whiz', text: 'Straight after the deal, everyone states the total of their pocket cards. Face cards count 10 and an Ace 11.', immediate: true, use(s) {
    for (const player of s.players) note(s, `${player.name}'s pocket total is ${player.pocket.reduce((n, c) => n + pocketPoints(c), 0)}.`);
  }},
  9: {name: 'Con Artist', text: 'Straight after the deal, all pocket cards are shuffled together and dealt out again.', immediate: true, use(s, {returnPhase}) {
    s.phase = 'specialist-choice';
    s.pending = {kind: 'mix', seen: [], returnPhase};
  }},
  10: {name: 'Muscle', text: 'One player beats every hand of the same ranking at the showdown.', targeted: true, use(s, {target}) {
    s.muscle = target;
  }},
};
export const SPECIALISTS = Object.values(SPECIALIST_RULES).map(rule => rule.name);

export function createRoom(code, name, id) {
  return {code, host: id, phase: 'lobby', players: [{id, name, pocket: [], tool: null}], config: {morePlayers: false, jokers: false, tools: false, vaults: false, toolDeck: [...PROVISIONAL_TOOL_DECK], toolInventorySource: 'provisional'}, heist: 0, round: 0, gold: 0, alarms: 0, board: [], chips: [], exits: [], log: [], winner: null};
}
export function join(s, name, id) {
  check(s.phase === 'lobby', 'This game has started.');
  check(s.players.length < 10, 'The table seats at most ten players.');
  check(!s.players.some(p => p.id === id), 'That seat already exists.');
  s.players.push({id, name, pocket: [], tool: null});
}

function parseSettings(config) {
  check(config && typeof config === 'object', 'Use valid module settings.');
  const parsed = {};
  for (const setting of SETTINGS) {
    const value = config[setting.key];
    if (value === undefined) continue;
    if (setting.kind === 'toggle') { check(typeof value === 'boolean', 'Use valid module settings.'); parsed[setting.key] = value; continue; }
    // A form control reports the dealer variant as a string, so options match by their text.
    const option = ['string', 'number'].includes(typeof value) && setting.options.find(([known]) => String(known) === String(value));
    check(option, 'Use valid module settings.');
    parsed[setting.key] = option[0];
  }
  return parsed;
}
function checkCombination(s) {
  check(opt(s, 'dealer') === 'off' || variant(s).staged, `The Dealer chooses the flop, turn and river, which ${variant(s).label} does not have. Play Texas Hold'em or Omaha, or switch the Dealer off.`);
}
// The most cards that can be out of the draw pile and discard pile at once. Discards are reshuffled when the pile
// runs dry, so a table that fits this bound can always draw.
function cardsInPlay(s) {
  const count = s.players.length, mode = MODES[opt(s, 'mode')];
  const pocket = variant(s).pocket + (mode.turnover ? Math.max(...Object.values(CHALLENGES).map(c => c.extraPocket ?? 0)) : 0);
  const hacker = opt(s, 'tools') || mode.specialists ? 1 : 0;
  const jokerStacks = opt(s, 'jokers') ? 2 : 0;
  const dealerSpare = DEALERS[opt(s, 'dealer')]?.source === 'draw' ? 1 : 0;
  return count * pocket + variant(s).shared(count) + hacker + jokerStacks + dealerSpare;
}

function findJoker(s, continuation) {
  const index = s.players.findIndex(p => p.pocket.some(c => c.joker));
  if (index < 0) { resume(s, continuation); return; }
  const pocket = s.players[index].pocket;
  const joker = pocket.splice(pocket.findIndex(c => c.joker), 1)[0];
  s.discard.push(joker);
  note(s, `${s.players[index].name} replaces a pocket Joker.`);
  s.pending = {kind: 'joker', seat: index, choices: [draw(s), draw(s)], continuation};
  s.phase = 'pocket-choice';
}
function resume(s, continuation) {
  s.pending = null;
  if (continuation.kind === 'prepare') { s.phase = 'prepare'; s.ready = []; }
  else if (continuation.kind === 'chips') s.phase = 'chips';
  else if (continuation.kind === 'hacker') {
    s.phase = 'specialist-choice';
    s.pending = {kind: 'discard', seat: continuation.seat, returnPhase: continuation.returnPhase, keepJack: !!continuation.keepJack};
  } else throw Error('Unknown card continuation.');
}

// A heist runs: mode cards, dealer chip, pocket deal, readiness, then four rounds of deal and chips, then the showdown.
function startHeist(s) {
  s.heist++;
  if (s.heist > 1) turnModeCards(s);
  s.round = 1;
  s.deck = shuffle(makeDeck(opt(s, 'jokers')), rng);
  s.discard = [];
  s.board = [];
  s.personal = s.players.map(() => []);
  s.between = s.players.map(() => []);
  s.chips = [];
  s.history = [];
  s.exits = [];
  s.revealed = [];
  s.publicCards = [];
  s.privateCards = [];
  s.guesses = [];
  s.votes = [];
  s.muscle = null;
  s.lockColor = s.nextLock ?? null;
  s.nextLock = null;
  s.players.forEach(player => { player.pocket = []; });
  note(s, `Heist ${s.heist} begins.`);
  for (const challenge of activeChallenges(s)) note(s, `Challenge: ${challenge.name}.`);
  if (s.mode.specialist) note(s, `Specialist: ${SPECIALIST_RULES[s.mode.specialist.number].name}.`);
  seatDealer(s);
}
function seatDealer(s) {
  const dealer = DEALERS[opt(s, 'dealer')];
  if (!dealer) { s.dealer = null; dealPockets(s); return; }
  if (dealer.passes === 'round') { s.dealer ??= 0; dealPockets(s); return; }
  s.phase = 'dealer-offer';
  s.pending = {kind: 'dealer-offer', seat: s.heist === 1 ? 0 : left(s, s.dealer), declined: 0};
}
function dealPockets(s) {
  const size = variant(s).pocket + activeChallenges(s).reduce((sum, challenge) => sum + (challenge.extraPocket ?? 0), 0);
  s.players.forEach((player, index) => {
    const count = size + (index === s.dealer ? DEALERS[opt(s, 'dealer')].extraPocket : 0);
    player.pocket = Array.from({length: count}, () => draw(s));
  });
  findJoker(s, {kind: 'prepare'});
}
function enterRound(s, round) {
  s.round = round;
  s.chips = [];
  s.exits = [];
  const dealer = DEALERS[opt(s, 'dealer')];
  if (dealer && round > 1) {
    const count = STAGED[round];
    s.phase = 'dealer-pick';
    s.pending = {kind: 'dealer-pick', seat: s.dealer, count, options: dealer.source === 'draw' ? Array.from({length: count + 1}, () => draw(s)) : null};
    return;
  }
  variant(s).deal(s, round);
  if (!s.pending) roundDealt(s);
}
function roundDealt(s) {
  const challenges = activeChallenges(s), round = s.round;
  for (const challenge of challenges) challenge.roundDealt?.(s);
  if (challenges.some(challenge => challenge.skipsChips?.(round))) { closeRound(s); return; }
  const lockRules = [() => s.lockColor === COLORS[round - 1], ...challenges.map(challenge => challenge.locks).filter(Boolean)];
  const chips = chipValues(s.players.length).map((value, index) => ({id: `${round}-${index}`, value, owner: null}));
  s.chips = chips.map(chip => ({...chip, locked: lockRules.some(rule => rule(chip, round, chips))}));
  s.exits = round === 4 ? Array.from({length: exitsRequired(s.players.length, opt(s, 'exitVariant'))}, (_, index) => ({id: `exit-${index}`, owner: null})) : [];
  findJoker(s, {kind: 'chips'});
}
function closeRound(s) {
  if (s.chips.length) s.history.push({round: s.round, chips: structuredClone(s.chips)});
  if (s.round < 4) { enterRound(s, s.round + 1); return; }
  s.showdownOrder = participants(s).map(c => c.owner);
  s.showdownIndex = 0;
  continueShowdown(s);
}
function participants(s) {
  const exited = new Set(s.exits.map(c => c.owner));
  return s.chips.filter(c => !exited.has(c.owner)).sort((a, b) => a.value - b.value || a.owner - b.owner);
}
function continueShowdown(s) {
  s.pending = null;
  if (s.showdownIndex === s.showdownOrder.length) { completeHeist(s); return; }
  s.phase = 'showdown';
  if (s.showdownIndex < s.showdownOrder.length - 1) return;
  const scan = activeChallenges(s).find(challenge => challenge.guess && !s.guesses.some(guess => guess.challenge === challenge.number));
  if (!scan) return;
  s.phase = 'guess';
  s.pending = {kind: 'guess', seat: s.showdownOrder.at(-1), challenge: scan.number};
}
function completeHeist(s) {
  const active = participants(s);
  let ordered = true;
  const results = active.map(chip => ({seat: chip.owner, stars: chip.value, ...handOf(s, chip.owner)}));
  for (let i = 0; i < results.length; i++) for (let j = i + 1; j < results.length; j++) {
    if (results[i].stars === results[j].stars) continue;
    if (compareHands(results[i], results[j], s.muscle === results[i].seat, s.muscle === results[j].seat) > 0) ordered = false;
  }
  for (const guess of s.guesses) guess.correct = CHALLENGES[guess.challenge].guess.correct(s, guess.seat, guess.value);
  const correct = ordered && s.guesses.every(guess => guess.correct);
  s.lastResult = {correct, ordered, results, exited: s.exits.map(c => c.owner), guesses: structuredClone(s.guesses)};
  if (correct) {
    s.gold++;
    if (opt(s, 'vaults')) {
      const vault = s.vaultDeck.pop();
      s.vaultsRevealed.push(vault);
      s.nextLock = vault;
    }
  } else s.alarms++;
  note(s, correct ? 'Heist succeeds.' : ordered ? 'A scan guess was wrong. The alarm sounds.' : 'The alarm sounds.');
  const goal = goldGoal(s), alarms = MODES[opt(s, 'mode')].alarms;
  s.phase = s.gold >= goal || s.alarms >= alarms ? 'over' : 'heist-over';
  s.winner = s.phase === 'over' ? (s.gold >= goal ? 'gang' : 'alarms') : null;
}
const goldGoal = s => opt(s, 'vaults') ? 5 : 3;
function consumeTool(s, index) {
  const player = s.players[index];
  check(player.tool && !player.toolUsed, 'Your tool has already been used.');
  player.toolUsed = true;
  player.toolRevealed = player.tool;
  note(s, `${player.name} uses ${player.tool}.`);
}

// What each player contributes while a specialist waits on the table, keyed by pending kind.
const SPECIALIST_RESPONSES = {
  informant(s, {index, a}) {
    check(s.pending.seat === index, 'Wait for the Informant recipient to choose their own card.');
    s.privateCards.push({from: index, to: s.pending.to, card: structuredClone(cardAt(s, index, a.card))});
    return true;
  },
  discard(s, {index, player, a}) {
    check(s.pending.seat === index, 'Wait for the specialist recipient.');
    const card = cardAt(s, index, a.card);
    check(!s.pending.keepJack || card.id !== 'specialist-jack', 'The Jack specialist replaces another pocket card.');
    player.pocket.splice(player.pocket.indexOf(card), 1);
    s.discard.push(card);
    return true;
  },
  pass(s, {id, index, a}) {
    const choices = s.pending.choices;
    check(!Object.hasOwn(choices, id), 'You already chose a card.');
    cardAt(s, index, a.card);
    choices[id] = a.card;
    if (!s.players.every(p => Object.hasOwn(choices, p.id))) return false;
    const cards = s.players.map(p => p.pocket.find(c => c.id === choices[p.id]));
    s.players.forEach((p, i) => { p.pocket = p.pocket.filter(c => c.id !== cards[i].id); });
    cards.forEach((card, i) => s.players[left(s, i)].pocket.push(card));
    return true;
  },
  mix(s, {id}) {
    check(!s.pending.seen.includes(id), 'You already acknowledged your original pocket.');
    s.pending.seen.push(id);
    if (s.pending.seen.length < s.players.length) return false;
    const cards = shuffle(s.players.flatMap(p => p.pocket).map(c => ({...c, exposed: false})), rng);
    s.players.forEach(p => { const count = p.pocket.length; p.pocket = cards.splice(0, count); });
    return true;
  },
};

const ACTIONS = {
  configure(s, {id, a}) {
    check(s.phase === 'lobby' && id === s.host, 'Only the host can configure a waiting table.');
    Object.assign(s.config, parseSettings(a.config));
    if (a.config.toolDeck !== undefined) {
      s.config.toolDeck = validateToolDeck(a.config.toolDeck);
      s.config.toolInventorySource = 'host-provided';
    }
    checkCombination(s);
  },
  start(s, {id}) {
    check(s.phase === 'lobby' && id === s.host, 'Only the host can start a waiting table.');
    const count = s.players.length;
    check(count >= 3, 'Invite at least three players.');
    check(count <= 6 || opt(s, 'morePlayers'), 'Enable More Players for seven to ten seats.');
    checkCombination(s);
    check(cardsInPlay(s) <= 52, `${variant(s).label} with these modules can need ${cardsInPlay(s)} cards at once for ${count} players, and the deck has 52. Seat fewer players or switch a module off.`);
    if (opt(s, 'tools')) validateToolDeck(s.config.toolDeck);
    const tools = opt(s, 'tools') ? shuffle([...s.config.toolDeck], rng) : [];
    const specialists = shuffle(Object.keys(SPECIALIST_RULES).map(Number), rng);
    s.players.forEach(p => {
      p.tool = tools.pop() ?? null;
      p.toolUsed = false;
      p.toolRevealed = p.tool === 'phone' ? 'phone' : null;
      p.phoneOptions = p.tool === 'phone' ? [specialists.pop(), specialists.pop()] : [];
    });
    s.vaultDeck = opt(s, 'vaults') ? shuffle([null, null, null, 'yellow', 'orange'], rng) : [];
    s.vaultsRevealed = [];
    setUpMode(s, s.players.flatMap(p => p.phoneOptions));
    startHeist(s);
  },
  'next-heist'(s, {id}) {
    check(s.phase === 'heist-over' && id === s.host, 'Only the host can start the next heist.');
    startHeist(s);
  },
  restart(s, {id, player}) {
    check(s.phase === 'over' && id === s.host, 'Only the host can reopen a finished table.');
    const config = structuredClone(s.config), players = s.players.map(p => ({id: p.id, name: p.name, pocket: [], tool: null}));
    const fresh = createRoom(s.code, player.name, id);
    Object.keys(s).forEach(key => delete s[key]);
    Object.assign(s, fresh, {config, players});
  },
  'dealer-offer'(s, {index, player, a}) {
    check(s.phase === 'dealer-offer' && s.pending.seat === index, 'Wait for the player offered the dealer chip.');
    check(typeof a.accept === 'boolean', 'Accept or decline the dealer chip.');
    if (!a.accept) {
      note(s, `${player.name} passes the dealer chip on.`);
      s.pending.seat = left(s, index);
      s.pending.declined++;
      // Once everyone else has declined, the chip has reached the only player left to take it.
      if (s.pending.declined < s.players.length - 1) return;
    }
    s.dealer = s.pending.seat;
    s.pending = null;
    note(s, `${s.players[s.dealer].name} is the dealer.`);
    dealPockets(s);
  },
  'dealer-pick'(s, {index, player, a}) {
    check(s.phase === 'dealer-pick' && s.pending.seat === index, 'Wait for the dealer to choose the community cards.');
    const {count, options} = s.pending, pool = options ?? player.pocket;
    check(Array.isArray(a.cards) && a.cards.length === count && new Set(a.cards).size === count && a.cards.every(id => pool.some(c => c.id === id)), `Choose ${count} of your ${options ? 'drawn' : 'pocket'} cards.`);
    const chosen = a.cards.map(id => pool.find(c => c.id === id));
    if (options) s.discard.push(...pool.filter(c => !chosen.includes(c)));
    else player.pocket = pool.filter(c => !chosen.includes(c));
    for (const card of chosen) s.board.push(place(s, card));
    if (DEALERS[opt(s, 'dealer')].passes === 'round') s.dealer = left(s, s.dealer);
    s.pending = null;
    roundDealt(s);
  },
  vote(s, {id, a}) {
    check(s.phase === 'vote', 'No vote is open.');
    const votes = s.pending.votes;
    check(!Object.hasOwn(votes, id), 'You already voted.');
    check(Number.isInteger(a.position) && s.board[a.position], 'Vote for one of the five community cards.');
    votes[id] = a.position;
    if (!s.players.every(p => Object.hasOwn(votes, p.id))) return;
    const tally = s.board.map((_, position) => s.players.filter(p => votes[p.id] === position).length);
    const replaced = tally.flatMap((count, position) => count === Math.max(...tally) ? [position] : []);
    for (const position of replaced) {
      s.discard.push(...s.board[position]);
      s.board[position] = communityPosition(s);
    }
    s.votes.push({round: s.round, votes: s.players.map(p => votes[p.id]), replaced});
    note(s, `The vote replaces community card${replaced.length > 1 ? 's' : ''} ${replaced.map(position => position + 1).join(', ')}.`);
    s.pending = null;
    roundDealt(s);
  },
  guess(s, {index, player, a}) {
    check(s.phase === 'guess', 'No scan guess is open.');
    const {seat: target, challenge} = s.pending, card = CHALLENGES[challenge];
    check(index !== target, 'The scanned player takes no part in the guess.');
    const option = card.guess.options.find(([value]) => value === a.value);
    check(option, 'Choose one of the listed guesses.');
    s.guesses.push({challenge, seat: target, by: index, value: a.value, correct: null});
    note(s, `${card.name}: ${player.name} submits the guess ${option[1]} for ${s.players[target].name}.`);
    continueShowdown(s);
  },
  'joker-choice'(s, {index, player, a}) {
    check(s.phase === 'pocket-choice' && s.pending.seat === index, 'Wait for the Joker owner to choose.');
    const pending = s.pending;
    if (a.redraw) {
      check(pending.choices.some(c => c.joker), 'Redraw is allowed only when the other Joker appears.');
      s.discard.push(...pending.choices);
      pending.choices = [draw(s), draw(s)];
      return;
    }
    const chosen = pending.choices.find(c => c.id === a.card);
    check(chosen && !chosen.joker, 'Keep one of the non-Joker cards.');
    player.pocket.push(chosen);
    s.discard.push(...pending.choices.filter(c => c !== chosen));
    findJoker(s, pending.continuation);
  },
  // From a Burner Phone by default. `source: 'mode'` plays the specialist card revealed after a failed heist.
  specialist(s, {index, player, a}) {
    const card = a.source === 'mode' ? s.mode?.specialist : null;
    if (a.source === 'mode') check(card && !card.used && (a.specialist === undefined || a.specialist === card.number), 'No unused specialist card is active this heist.');
    else check(player.tool === 'phone' && !player.toolUsed && player.phoneOptions.includes(a.specialist), 'Choose one of your two unused Burner Phone specialists.');
    const rule = SPECIALIST_RULES[card ? card.number : a.specialist];
    check(['prepare', 'chips'].includes(s.phase), 'Use a specialist before the showdown.');
    if (rule.immediate) check(s.phase === 'prepare', 'This specialist must be used immediately after pocket cards are dealt.');
    const target = a.target === undefined ? index : a.target;
    check(Number.isInteger(target) && s.players[target], 'Choose a player.');
    const returnPhase = s.phase;
    rule.use(s, {target, action: a, returnPhase});
    if (card) card.used = true;
    else { consumeTool(s, index); player.phoneOptions = []; }
    note(s, `${player.name} activates ${rule.name}${rule.targeted ? ` for ${s.players[target].name}` : ''}.`);
    if (rule.discards) findJoker(s, {kind: 'hacker', seat: target, returnPhase, keepJack: rule.discards === 'other'});
    if (s.phase === 'prepare') s.ready = [];
  },
  'specialist-choice'(s, context) {
    check(s.phase === 'specialist-choice', 'No specialist response is pending.');
    const respond = SPECIALIST_RESPONSES[s.pending.kind];
    check(respond, 'Invalid specialist choice.');
    const {returnPhase} = s.pending;
    if (!respond(s, context)) return;
    s.pending = null;
    s.phase = returnPhase;
    if (returnPhase === 'prepare') s.ready = [];
  },
  ready(s, {id}) {
    check(s.phase === 'prepare', 'No pocket-card readiness check is pending.');
    check(!s.ready.includes(id), 'You are already ready.');
    s.ready.push(id);
    if (s.ready.length === s.players.length) enterRound(s, 1);
  },
  goggles(s, {index, player, a}) {
    check(player.tool === 'goggles' && ['prepare', 'chips'].includes(s.phase), 'Night Vision Goggles are used before the showdown.');
    const card = cardAt(s, index, a.card);
    consumeTool(s, index);
    card.exposed = true;
  },
  claim(s, {index, a}) {
    check(s.phase === 'chips', 'Chip movement is not available now.');
    const pool = a.exit ? s.exits : s.chips;
    const chip = pool.find(c => c.id === a.chip);
    check(chip, 'Choose a current-round chip.');
    check(!pool.some(c => c.owner === index), a.exit ? 'You already have an exit chip.' : 'Return your current star chip before taking another.');
    check(!(chip.locked && chip.owner !== null), 'This chip is locked to its first owner.');
    chip.owner = index;
    if (s.chips.every(c => c.owner !== null) && s.exits.every(c => c.owner !== null)) closeRound(s);
  },
  release(s, {index, a}) {
    check(s.phase === 'chips', 'Chip movement is not available now.');
    const chip = (a.exit ? s.exits : s.chips).find(c => c.id === a.chip);
    check(chip, 'Choose a current-round chip.');
    check(chip.owner === index, 'You can return only your own chip.');
    check(!chip.locked, 'This chip cannot leave its first owner.');
    chip.owner = null;
  },
  reveal(s, {index, player, a}) {
    check(s.phase === 'showdown' && s.showdownOrder[s.showdownIndex] === index, 'Reveal hands in red-chip order.');
    if (a.tool) {
      check(['lockpick', 'smoke'].includes(player.tool) && a.tool === player.tool, 'Choose your unused showdown tool.');
      check(!player.toolUsed, 'Your tool has already been used.');
      if (a.tool === 'lockpick') {
        const card = cardAt(s, index, a.card);
        check(Number.isInteger(a.rank) && (Math.abs(a.rank - card.rank) === 1 || (card.rank === 14 && a.rank === 2) || (card.rank === 2 && a.rank === 14)) && a.rank >= 2 && a.rank <= 14, 'Lock Pick changes a rank by one, or Ace to 2 and back.');
        card.rank = a.rank;
        const matching = player.pocket.filter(c => c.rank === card.rank).length + openCards(s, index).filter(position => position.some(c => c.rank === card.rank)).length;
        check(matching <= 4, 'Lock Pick cannot create five of a kind.');
      } else {
        check(Array.isArray(a.cards) && a.cards.length >= 1 && a.cards.length <= 2 && new Set(a.cards).size === a.cards.length && ['S', 'H', 'D', 'C'].includes(a.suit), 'Change one or two distinct pocket cards to one suit.');
        for (const id of a.cards) cardAt(s, index, id).suit = a.suit;
      }
      consumeTool(s, index);
    }
    s.revealed.push(index);
    s.showdownIndex++;
    continueShowdown(s);
  },
};
export function act(state, id, action, random = Math.random) {
  check(action && typeof action.type === 'string', 'Invalid action.');
  const next = structuredClone(state);
  const index = seat(next, id);
  check(index >= 0, 'Seat not found.');
  check(Object.hasOwn(ACTIONS, action.type), 'Unknown action.');
  rng = random;
  try { ACTIONS[action.type](next, {id, index, player: next.players[index], a: action}); } finally { rng = Math.random; }
  Object.keys(state).forEach(key => delete state[key]);
  Object.assign(state, next);
}

const firstWithout = (s, done) => s.players.find(p => !done(p))?.id ?? s.host;
// Who the table is waiting for, keyed by phase. Simultaneous decisions name the first player still to respond.
const WAITING = {
  'pocket-choice': s => s.players[s.pending.seat].id,
  'dealer-offer': s => s.players[s.pending.seat].id,
  'dealer-pick': s => s.players[s.pending.seat].id,
  vote: s => firstWithout(s, p => Object.hasOwn(s.pending.votes, p.id)),
  guess: s => s.players.find((_, index) => index !== s.pending.seat).id,
  showdown: s => s.players[s.showdownOrder[s.showdownIndex]]?.id ?? s.host,
  prepare: s => firstWithout(s, p => s.ready.includes(p.id)),
  'specialist-choice': s => {
    if (s.pending.kind === 'discard' || s.pending.kind === 'informant') return s.players[s.pending.seat].id;
    return firstWithout(s, p => s.pending.kind === 'pass' ? Object.hasOwn(s.pending.choices, p.id) : s.pending.seen.includes(p.id));
  },
  chips: s => s.players.find((p, i) => !s.chips.some(c => c.owner === i))?.id ?? s.host,
};
export function waitingOn(s) {
  return WAITING[s.phase]?.(s) ?? s.host;
}

// What one seat may know about an open decision, beyond its kind and seat. Keyed by pending kind.
const PENDING_VIEW = {
  joker: (pending, s, index) => ({choices: pending.seat === index ? structuredClone(pending.choices) : undefined}),
  informant: pending => ({to: pending.to}),
  pass: (pending, s, index, id) => ({responded: Object.hasOwn(pending.choices, id)}),
  mix: (pending, s, index, id) => ({responded: pending.seen.includes(id)}),
  'dealer-offer': pending => ({declined: pending.declined}),
  'dealer-pick': (pending, s, index) => ({count: pending.count, source: pending.options ? 'draw' : 'pocket', options: pending.seat === index ? structuredClone(pending.options ?? s.players[index].pocket) : undefined}),
  vote: (pending, s, index, id) => ({responded: Object.hasOwn(pending.votes, id), myVote: pending.votes[id] ?? null, voted: s.players.flatMap((p, i) => Object.hasOwn(pending.votes, p.id) ? [i] : []), positions: s.board.length}),
  guess: (pending, s, index) => {
    const card = CHALLENGES[pending.challenge];
    return {challenge: pending.challenge, name: card.name, ask: card.guess.ask, options: card.guess.options.map(option => [...option]), mayAnswer: index !== pending.seat};
  },
};
export function view(s, id, online = []) {
  const index = seat(s, id);
  check(index >= 0, 'Seat not found.');
  const pending = s.pending, me = s.players[index], settled = ['heist-over', 'over'].includes(s.phase);
  const historyHidden = !settled && activeChallenges(s).some(challenge => challenge.hidesHistory);
  const specialist = s.mode?.specialist;
  return {
    code: s.code, host: s.host, me: id, phase: s.phase,
    config: {...Object.fromEntries(SETTINGS.map(setting => [setting.key, opt(s, setting.key)])), toolInventoryReady: !!s.config.toolDeck, toolInventorySource: s.config.toolInventorySource},
    settings: s.phase === 'lobby' ? structuredClone(SETTINGS) : undefined,
    players: s.players.map((p, i) => ({id: p.id, name: p.name, online: online.includes(p.id), pocket: i === index || s.revealed?.includes(i) ? structuredClone(p.pocket) : undefined, pocketCount: p.pocket.length, personal: structuredClone(s.personal?.[i] ?? []), tool: i === index ? p.tool : p.toolRevealed ?? null, toolUsed: !!p.toolUsed, phoneOptions: i === index ? [...(p.phoneOptions ?? [])] : undefined})),
    heist: s.heist, round: s.round, gold: s.gold, alarms: s.alarms, goal: goldGoal(s), alarmLimit: MODES[opt(s, 'mode')].alarms,
    board: structuredClone(s.board), between: (s.between ?? []).map((cards, i) => ({seats: [i, left(s, i)], cards: structuredClone(cards)})),
    best: me.pocket.length ? handOf(s, index) : null,
    chips: structuredClone(s.chips), exits: structuredClone(s.exits), history: historyHidden ? [] : structuredClone(s.history ?? []), historyHidden,
    log: [...s.log], winner: s.winner, ready: [...(s.ready ?? [])], waitingOn: waitingOn(s), revealed: [...(s.revealed ?? [])], showdownSeat: s.phase === 'showdown' ? s.showdownOrder[s.showdownIndex] : null,
    dealer: s.dealer ?? null,
    mode: {
      challenges: activeChallenges(s).map(({number, name, text}) => ({number, name, text, permanent: s.mode.permanent.includes(number)})),
      specialist: specialist ? {number: specialist.number, name: SPECIALIST_RULES[specialist.number].name, text: SPECIALIST_RULES[specialist.number].text, immediate: !!SPECIALIST_RULES[specialist.number].immediate, targeted: !!SPECIALIST_RULES[specialist.number].targeted, used: specialist.used} : null,
    },
    guesses: (s.guesses ?? []).map(guess => ({challenge: guess.challenge, name: CHALLENGES[guess.challenge].name, seat: guess.seat, by: guess.by, value: guess.value, label: CHALLENGES[guess.challenge].guess.options.find(([value]) => value === guess.value)[1], correct: settled ? guess.correct : null})),
    votes: structuredClone(s.votes ?? []),
    lockColor: s.lockColor ?? null, muscle: s.muscle ?? null, toolNotice: opt(s, 'tools') ? (s.config.toolInventorySource === 'provisional' ? TOOL_NOTICE : 'Host-provided tool inventory. Its physical-deck frequencies have not been independently verified.') : null, vaultsRevealed: [...(s.vaultsRevealed ?? [])], publicCards: s.players.flatMap((p, seat) => p.pocket.filter(c => c.exposed).map(card => ({seat, card: structuredClone(card)}))), privateCards: structuredClone((s.privateCards ?? []).filter(c => c.to === index)),
    result: s.lastResult && settled ? structuredClone(s.lastResult) : null,
    pending: pending ? {kind: pending.kind, seat: pending.seat, choices: undefined, responded: false, ...PENDING_VIEW[pending.kind]?.(pending, s, index, id)} : null,
  };
}
// Party stats: harder modes and the five-bar Extra Vaults goal rank on their own boards, so a base-game team is never
// compared with a Master Thief team or with a team that can reach five bars.
export function result(s) {
  if (s.phase !== 'over') return null;
  const mode = [opt(s, 'mode') === 'base' ? null : opt(s, 'mode'), opt(s, 'vaults') ? 'vaults' : null].filter(Boolean).join('-') || null;
  return {kind: 'coop', mode, players: s.players.map(p => p.id), success: s.winner === 'gang', reached: s.gold, unit: 'gold bars', goal: goldGoal(s), of: goldGoal(s)};
}
