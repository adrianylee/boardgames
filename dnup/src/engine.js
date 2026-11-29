import {PROVISIONAL_DECK, DECK_NOTICE} from './deck.js';
const check = (condition, message) => { if (!condition) throw Error(message); };
const shuffle = (cards, random) => {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
};
export const activeValue = card => card.values[card.flipped ? 1 : 0];
const rotate = card => ({...card, flipped: !card.flipped});
const area = (state, seat, zone) => state.table.find(set => set.seat === seat && set.zone === zone);
const note = (state, text) => { state.log.push(text); state.log = state.log.slice(-80); };

export function validateDeck(deck) {
  check(Array.isArray(deck) && deck.length === 40, 'A DNUP deck must contain 40 cards.');
  check(new Set(deck.map(c => c.id)).size === 40, 'Every card needs a unique id.');
  for (const card of deck) {
    check(typeof card.id === 'string' && card.id.length > 0, 'Card ids must be nonempty strings.');
    check(Array.isArray(card.values) && card.values.length === 2 && card.values.every(v => Number.isInteger(v) && v >= 1 && v <= 10), 'Each card needs two values from 1 to 10.');
    check([2, 3, 4, 5].includes(card.minPlayers), 'Each card needs its minimum player count.');
  }
  const stars = deck.filter(c => c.start);
  check(stars.length === 1 && stars[0].minPlayers === 2 && [...stars[0].values].sort().join() === '1,5', 'Exactly one 1/5 card must carry the starting star and remain at every count.');
  for (let count = 2; count <= 5; count++) {
    const length = deck.filter(c => c.minPlayers <= count).length;
    check(length >= count && length % count === 0, 'The cards for each player count must deal evenly.');
  }
  return deck.map(({id, values, minPlayers, start}) => ({id, values: [...values], minPlayers, start: !!start}));
}
export function createRoom(code, name, id) {
  return {code, host: id, phase: 'lobby', players: [{id, name, hand: [], score: 0}], table: [], discard: [], log: [], round: 0, turn: null, out: [], deckManifest: structuredClone(PROVISIONAL_DECK), provisional: true, winner: null};
}
export function join(state, name, id) {
  check(state.phase === 'lobby', 'The round has already started.');
  check(state.players.length < 5, 'DNUP seats two to five players.');
  check(!state.players.some(p => p.id === id), 'That seat is already occupied.');
  state.players.push({id, name, hand: [], score: 0});
}
function deal(state, random) {
  const count = state.players.length;
  const cards = shuffle(state.deckManifest.filter(c => c.minPlayers <= count).map(card => ({...card, values: [...card.values], flipped: random() < .5})), random);
  state.players.forEach(player => { player.hand = []; });
  cards.forEach((card, i) => state.players[i % count].hand.push(card));
  state.table = [];
  state.discard = [];
  state.out = [];
  state.round++;
  const starter = state.players.findIndex(p => p.hand.some(c => c.start));
  state.turn = {seat: starter, zone: count === 2 ? 1 : 0};
  state.phase = 'turn';
  note(state, `Round ${state.round}. ${state.players[starter].name} starts.`);
}
function clearArea(state, set) {
  if (!set) return;
  state.discard.push(...set.cards);
  state.table.splice(state.table.indexOf(set), 1);
}
function returnSet(state, set) {
  state.table.splice(state.table.indexOf(set), 1);
  const owner = state.players[set.seat];
  if (state.out.includes(set.seat)) state.discard.push(...set.cards);
  else owner.hand.push(...set.cards.map(rotate));
}
function collide(state, set) {
  const other = state.table.find(candidate => candidate !== set && candidate.cards.length === set.cards.length);
  if (!other) return;
  check(activeValue(set.cards[0]) > activeValue(other.cards[0]), 'A set must beat the existing set of the same size.');
  returnSet(state, other);
}
function finishTurn(state) {
  const seat = state.turn.seat;
  const player = state.players[seat];
  if (player.hand.length === 0) {
    if (state.players.length === 2) {
      player.score++;
      state.out.push(seat);
      state.phase = player.score >= 2 ? 'over' : 'round-over';
      if (state.phase === 'over') state.winner = player.id;
      note(state, `${player.name} wins the round.`);
      return;
    }
    state.out.push(seat);
    player.score += state.out.length === 1 ? 2 : 1;
    note(state, `${player.name} finishes ${state.out.length === 1 ? 'first' : 'second'}.`);
    if (player.score >= 4) {
      state.phase = 'over';
      state.winner = player.id;
      return;
    }
    if (state.out.length === 2) { state.phase = 'round-over'; return; }
  }
  if (state.players.length === 2 && state.turn.zone === 0) state.turn.zone = 1;
  else {
    do { state.turn.seat = (state.turn.seat + 1) % state.players.length; } while (state.out.includes(state.turn.seat));
    state.turn.zone = 0;
  }
  clearArea(state, area(state, state.turn.seat, state.turn.zone));
}
function apply(state, id, action, random) {
  const seat = state.players.findIndex(p => p.id === id);
  check(seat >= 0, 'Seat not found.');
  if (action.type === 'configure') {
    check(id === state.host && state.phase === 'lobby', 'Only the host may configure a waiting table.');
    state.deckManifest = validateDeck(action.deck);
    state.provisional = action.provisional === true;
    return;
  }
  if (action.type === 'start') {
    check(id === state.host && state.phase === 'lobby', 'Only the host may start a waiting table.');
    check(state.players.length >= 2, 'Invite at least one other player.');
    validateDeck(state.deckManifest);
    deal(state, random);
    return;
  }
  if (action.type === 'next-round') {
    check(id === state.host && state.phase === 'round-over', 'Only the host may deal the next round.');
    deal(state, random);
    return;
  }
  if (action.type === 'restart') {
    check(id === state.host && state.phase === 'over', 'Only the host may restart a finished game.');
    state.players.forEach(p => { p.score = 0; p.hand = []; });
    state.round = 0;
    state.winner = null;
    deal(state, random);
    return;
  }
  check(state.phase === 'turn' && state.turn.seat === seat, 'Wait for your turn.');
  const hand = state.players[seat].hand;
  if (action.type === 'rotate') {
    state.players[seat].hand = hand.map(rotate);
    note(state, `${state.players[seat].name} rotates their hand.`);
  } else if (action.type === 'take') {
    const set = state.table.find(s => s.seat === action.seat && s.zone === action.zone);
    check(set && set.seat !== seat, 'Choose one opponent’s set.');
    state.table.splice(state.table.indexOf(set), 1);
    hand.push(...set.cards.map(rotate));
    note(state, `${state.players[seat].name} takes a set.`);
  } else if (action.type === 'play' || action.type === 'add') {
    check(Array.isArray(action.cards) && action.cards.length > 0 && new Set(action.cards).size === action.cards.length, 'Select distinct cards from your hand.');
    const selected = action.cards.map(cardId => hand.find(card => card.id === cardId));
    check(selected.every(Boolean), 'Selected card not found in your hand.');
    check(selected.every(card => activeValue(card) === activeValue(selected[0])), 'A set must contain matching active values.');
    let set;
    if (action.type === 'add') {
      check(selected.length === 1, 'Add exactly one card.');
      set = state.table.find(s => s.seat === action.seat && s.zone === action.zone);
      check(set && set.seat !== seat, 'Choose one opponent’s set.');
      check(activeValue(set.cards[0]) === activeValue(selected[0]), 'The added card must match the set’s active value.');
      set.cards.push(selected[0]);
    } else {
      set = {seat, zone: state.turn.zone, cards: selected};
      check(!area(state, seat, state.turn.zone), 'This play area has not been cleared.');
      state.table.push(set);
    }
    collide(state, set);
    state.players[seat].hand = hand.filter(card => !action.cards.includes(card.id));
    note(state, `${state.players[seat].name} ${action.type === 'play' ? 'plays' : 'adds to'} a set.`);
  } else throw Error('Unknown action.');
  finishTurn(state);
}
export function act(state, id, action, random = Math.random) {
  check(action && typeof action.type === 'string', 'Invalid action.');
  const next = structuredClone(state);
  apply(next, id, action, random);
  Object.keys(state).forEach(key => delete state[key]);
  Object.assign(state, next);
}
export const waitingOn = state => state.phase === 'turn' ? state.players[state.turn.seat].id : state.host;
export function view(state, id, online = []) {
  check(state.players.some(player => player.id === id), 'Seat not found.');
  return {
    code: state.code, host: state.host, phase: state.phase, me: id, round: state.round,
    turn: state.turn && {...state.turn}, winner: state.winner, out: [...state.out],
    players: state.players.map(player => ({id: player.id, name: player.name, score: player.score, count: player.hand.length, hand: player.id === id ? structuredClone(player.hand) : undefined, online: online.includes(player.id)})),
    table: structuredClone(state.table), discardCount: state.discard.length, log: [...state.log],
    provisional: state.provisional, deckNotice: state.provisional ? DECK_NOTICE : 'Host-supplied inventory. Verify its contents against your physical cards.', waitingOn: waitingOn(state),
  };
}
