import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom, join, act, view, waitingOn, deck, DEALS} from '../src/engine.js';

const painting = (id, artist, type) => ({id, artist, type});
function room(count = 5) {
  const state = createRoom('RULE', 'Museum 0', 'p0');
  for (let i = 1; i < count; i++) join(state, `Museum ${i}`, `p${i}`);
  act(state, 'p0', {type: 'start'});
  return state;
}
function heldAuction(seller, type, count = 5) {
  const state = room(count);
  state.players.forEach((player, i) => { player.hand = [painting(`reserve-${i}`, 4, 'once')]; });
  state.turn = seller;
  state.players[seller].hand.push(painting('offered', 0, type));
  act(state, `p${seller}`, {type: 'offer', card: 'offered'});
  return state;
}

test('printed card totals and every row of the documented reference inventory agree', () => {
  const cards = deck();
  assert.equal(cards.length, 70);
  assert.equal(new Set(cards.map(card => card.id)).size, 70);
  assert.deepEqual([0, 1, 2, 3, 4].map(artist => cards.filter(card => card.artist === artist).length), [12, 13, 14, 15, 16]);
  const documentedReference = [[2, 2, 3, 2, 3], [3, 2, 3, 3, 2], [3, 2, 3, 3, 3], [3, 3, 3, 3, 3], [4, 3, 3, 3, 3]];
  for (let artist = 0; artist < 5; artist++) {
    assert.deepEqual(['open', 'double', 'fixed', 'hidden', 'once'].map(type => cards.filter(card => card.artist === artist && card.type === type).length), documentedReference[artist]);
  }
});

test('all printed deal schedules occur in actual games, without reusing sold cards', () => {
  for (let count = 3; count <= 5; count++) {
    const state = room(count);
    assert.deepEqual(DEALS[count], ({3: [10, 6, 6, 0], 4: [9, 4, 4, 0], 5: [8, 3, 3, 0]})[count]);
    assert(state.players.every(player => player.hand.length === DEALS[count][0]));
    const observedRounds = [1];
    let commands = 0;
    while (state.phase !== 'over' && commands++ < 1000) {
      const id = waitingOn(state), actor = state.players.findIndex(player => player.id === id);
      const before = {round: state.round, hands: state.players.map(player => player.hand.length), deck: state.deck.length};
      const command = state.phase === 'offer' ? {type: 'offer', card: state.players[actor].hand[0].id}
        : state.phase === 'price' ? {type: 'price', amount: 0}
          : state.phase === 'hidden' ? {type: 'bid', amount: 0} : {type: 'pass'};
      act(state, id, command);
      if (state.round !== before.round) {
        const added = DEALS[count][state.round - 1];
        assert.equal(state.deck.length, before.deck - added * count);
        assert.deepEqual(state.players.map(player => player.hand.length), before.hands.map((length, i) => length + added - (i === actor ? 1 : 0)));
        assert(state.players.every(player => player.collection.length === 0));
        observedRounds.push(state.round);
      }
    }
    assert.equal(state.phase, 'over');
    assert.deepEqual(observedRounds, [1, 2, 3, 4]);
    assert.equal(state.deck.length, ({3: 4, 4: 2, 5: 0})[count]);
  }
});

test('sealed tie priority is auctioneer first, then clockwise, independent of submission order', () => {
  const count = 5;
  for (let seller = 0; seller < count; seller++) {
    for (let first = 0; first < count; first++) for (let second = first + 1; second < count; second++) {
      for (const reverse of [false, true]) {
        const state = heldAuction(seller, 'hidden');
        const priority = Array.from({length: count}, (_, offset) => (seller + offset) % count);
        const expected = priority.find(seat => seat === first || seat === second);
        const submissions = Array.from({length: count}, (_, i) => i);
        if (reverse) submissions.reverse();
        for (const seat of submissions) act(state, `p${seat}`, {type: 'bid', amount: seat === first || seat === second ? 20 : 0});
        assert.equal(state.lastSale.winner, expected);
        assert.equal(state.players[expected].cash, 80);
        assert.equal(state.players[seller].cash, seller === expected ? 80 : 120);
      }
    }
  }
});

test('four-way popularity ties at the paid cutoff favor printed board order', () => {
  const state = room();
  state.round = 4;
  state.counts = [4, 2, 2, 2, 2];
  state.players[0].hand.push(painting('ending', 0, 'open'));
  state.players[1].collection = [1, 2, 3, 4].map(artist => painting(`owned-${artist}`, artist, 'once'));
  act(state, 'p0', {type: 'offer', card: 'ending'});
  assert.deepEqual(state.lastRound.prices, [30, 20, 10, 0, 0]);
  assert.equal(state.players[1].cash, 130);
});

test('equal final money records shared winners because the source provides no further tiebreak', () => {
  const state = room();
  state.round = 4;
  state.counts[0] = 4;
  state.players[0].hand.push(painting('ending', 0, 'open'));
  act(state, 'p0', {type: 'offer', card: 'ending'});
  assert.deepEqual(state.winners, state.players.map(player => player.id));
  assert(view(state, 'p1').players.every(player => player.cash === 100));
});

for (const type of ['open', 'once', 'hidden', 'fixed']) test(`a Double takeover bought by its new auctioneer through ${type} pays the bank once for both works`, () => {
  const state = heldAuction(0, 'double');
  state.players[3].hand.push(painting('second', 0, type));
  for (const id of ['p0', 'p1', 'p2']) act(state, id, {type: 'pass'});
  act(state, 'p3', {type: 'add', card: 'second'});
  assert.equal(state.counts[0], 2);
  if (type === 'fixed') act(state, 'p3', {type: 'price', amount: 15});
  if (type === 'open') act(state, 'p3', {type: 'bid', amount: 15});
  while (state.phase !== 'offer') {
    const id = waitingOn(state);
    act(state, id, type === 'hidden' ? {type: 'bid', amount: id === 'p3' ? 15 : 0}
      : type === 'once' && id === 'p3' ? {type: 'bid', amount: 15} : {type: 'pass'});
  }
  assert.deepEqual(state.players[3].collection.map(card => card.id), ['offered', 'second']);
  assert.equal(state.players[3].cash, 85);
  assert.equal(state.players[0].cash, 100);
  assert.equal(state.players.reduce((sum, player) => sum + player.cash, 0), 485);
  assert.equal(state.turn, 4);
});

test('the original auctioneer gets the first optional Double contribution and both cards use its second type', () => {
  const state = heldAuction(2, 'double');
  state.players[2].hand.push(painting('own-second', 0, 'hidden'));
  assert.equal(waitingOn(state), 'p2');
  const before = structuredClone(state);
  assert.throws(() => act(state, 'p3', {type: 'pass'}));
  assert.deepEqual(state, before);
  act(state, 'p2', {type: 'add', card: 'own-second'});
  assert.equal(state.phase, 'hidden');
  assert.equal(state.auction.seller, 2);
  assert.equal(state.auction.cards.length, 2);
  for (const player of state.players) act(state, player.id, {type: 'bid', amount: 0});
  assert.equal(state.players[2].collection.length, 2);
  assert.equal(state.players[2].cash, 100);
  assert.equal(state.turn, 3);
});

test('a Double with no second contributor counts once, awards only its first painting free, and continues after its original auctioneer', () => {
  const state = heldAuction(3, 'double');
  for (const id of ['p3', 'p4', 'p0', 'p1', 'p2']) act(state, id, {type: 'pass'});
  assert.equal(state.counts[0], 1);
  assert.deepEqual(state.players[3].collection.map(card => card.id), ['offered']);
  assert(state.players.every(player => player.cash === 100));
  assert.equal(state.turn, 4);
});

test('a Double first card that exhausts all hands ends unsold before seeking a contributor', () => {
  const state = room(3);
  state.players.forEach(player => { player.hand = []; });
  state.players[0].hand = [painting('final-double', 0, 'double')];
  state.players[1].collection = [painting('already-owned', 0, 'open')];
  act(state, 'p0', {type: 'offer', card: 'final-double'});
  assert.equal(state.phase, 'over');
  assert.equal(state.auction, null);
  assert.equal(state.lastRound.counts[0], 1);
  assert.equal(state.players[1].cash, 130);
  assert(state.players.every(player => player.collection.length === 0));
});

test('a Double second card that exhausts all hands ends with both paintings unsold and counted', () => {
  const state = room(3);
  state.players.forEach(player => { player.hand = []; });
  state.players[0].hand = [painting('final-double', 0, 'double')];
  state.players[2].hand = [painting('final-second', 0, 'hidden')];
  state.players[1].collection = [painting('already-owned', 0, 'open')];
  act(state, 'p0', {type: 'offer', card: 'final-double'});
  act(state, 'p0', {type: 'pass'});
  act(state, 'p1', {type: 'pass'});
  act(state, 'p2', {type: 'add', card: 'final-second'});
  assert.equal(state.phase, 'over');
  assert.equal(state.auction, null);
  assert.equal(state.lastRound.counts[0], 2);
  assert.equal(state.players[1].cash, 130);
  assert(state.players.every(player => player.collection.length === 0));
});
