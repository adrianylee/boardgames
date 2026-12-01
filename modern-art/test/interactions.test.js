import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRoom, join, act, view, waitingOn} from '../src/engine.js';

function room(count = 5) {
  const state = createRoom('TEST', 'Museum 0', 'p0');
  for (let i = 1; i < count; i++) join(state, `Museum ${i}`, `p${i}`);
  act(state, 'p0', {type: 'start'});
  state.players.forEach((player, index) => { player.hand = [{id: `reserve-${index}`, artist: 4, type: 'open'}]; });
  return state;
}

for (const type of ['open', 'once', 'hidden', 'fixed']) {
  test(`double takeover uses the second painting's ${type} auction and preserves clockwise continuation`, () => {
    const state = room();
    state.players[0].hand.push({id: 'double', artist: 0, type: 'double'});
    state.players[3].hand.push({id: 'second', artist: 0, type});
    act(state, 'p0', {type: 'offer', card: 'double'});
    for (const id of ['p0', 'p1', 'p2']) act(state, id, {type: 'pass'});
    act(state, 'p3', {type: 'add', card: 'second'});
    if (type === 'fixed') {
      act(state, 'p3', {type: 'price', amount: 25});
      assert.equal(waitingOn(state), 'p4');
      act(state, 'p4', {type: 'buy'});
    } else if (type === 'hidden') {
      for (const player of state.players) act(state, player.id, {type: 'bid', amount: player.id === 'p4' ? 25 : 0});
    } else {
      if (type === 'open') act(state, 'p4', {type: 'bid', amount: 25});
      while (state.phase === type) {
        const id = waitingOn(state);
        act(state, id, type === 'once' && id === 'p4' ? {type: 'bid', amount: 25} : {type: 'pass'});
      }
    }
    assert.equal(state.players[4].collection.length, 2);
    assert.equal(state.players[4].cash, 75);
    assert.equal(state.players[3].cash, 125);
    assert.equal(state.players[0].cash, 100);
    assert.equal(state.turn, 4);
  });
}

test('empty-handed museums can buy and are skipped as subsequent auctioneers', () => {
  const state = room(3);
  state.players[1].hand = [];
  state.players[0].hand.push({id: 'painting', artist: 0, type: 'fixed'});
  act(state, 'p0', {type: 'offer', card: 'painting'});
  act(state, 'p0', {type: 'price', amount: 30});
  act(state, 'p1', {type: 'buy'});
  assert.equal(state.players[1].collection.length, 1);
  assert.equal(state.players[1].cash, 70);
  assert.equal(state.turn, 2);
});

test('hidden ties use the takeover auctioneer, then clockwise proximity, at five players', () => {
  const state = room();
  state.players[0].hand.push({id: 'double', artist: 0, type: 'double'});
  state.players[3].hand.push({id: 'second', artist: 0, type: 'hidden'});
  act(state, 'p0', {type: 'offer', card: 'double'});
  for (const id of ['p0', 'p1', 'p2']) act(state, id, {type: 'pass'});
  act(state, 'p3', {type: 'add', card: 'second'});
  for (const id of ['p0', 'p1', 'p2', 'p3', 'p4']) act(state, id, {type: 'bid', amount: id === 'p3' ? 9 : 10});
  assert.equal(state.lastSale.winner, 4);
  assert.equal(state.players[3].cash, 110);
});

test('unaffordable fixed purchases and unknown players leave state untouched', () => {
  const state = room(3);
  state.players[0].hand.push({id: 'painting', artist: 0, type: 'fixed'});
  state.players[1].cash = 0;
  act(state, 'p0', {type: 'offer', card: 'painting'});
  act(state, 'p0', {type: 'price', amount: 100});
  const before = structuredClone(state);
  assert.throws(() => act(state, 'p1', {type: 'buy'}), /money/);
  assert.throws(() => act(state, 'intruder', {type: 'pass'}), /Seat/);
  assert.deepEqual(state, before);
});

test('sold hidden bids reveal together while unsold bids and other hands stay private', () => {
  const state = room(3);
  state.players[0].hand.push({id: 'painting', artist: 0, type: 'hidden'});
  act(state, 'p0', {type: 'offer', card: 'painting'});
  act(state, 'p2', {type: 'bid', amount: 99});
  const first = view(state, 'p1');
  assert.equal(first.auction.myBid, undefined);
  assert.equal(first.auction.bids, undefined);
  assert.equal(first.players[2].cash, null);
  assert.equal(first.players[2].hand, undefined);
  act(state, 'p1', {type: 'bid', amount: 1});
  act(state, 'p0', {type: 'bid', amount: 2});
  assert.deepEqual(view(state, 'p1').lastSale.bids, {p2: 99, p1: 1, p0: 2});
});

test('browser engine and demo factories match their authoritative source files', async () => {
  for (const name of ['engine.js', 'demo.js']) {
    assert.equal(await readFile(new URL(`../public/${name}`, import.meta.url), 'utf8'), await readFile(new URL(`../src/${name}`, import.meta.url), 'utf8'));
  }
});
