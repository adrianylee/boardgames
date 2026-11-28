import test from 'node:test';
import assert from 'node:assert/strict';
import {createDemoState} from '../src/demo.js';
import {act, waitingOn} from '../src/engine.js';

for (const type of ['open', 'once', 'hidden', 'fixed', 'double']) {
  test(`${type} demo has a distinct 70-card inventory and completes without exhausting its later deals`, () => {
    const state = createDemoState(type);
    const cards = [...state.deck, ...state.players.flatMap(player => [...player.hand, ...player.collection]), ...state.auction.cards];
    assert.equal(cards.length, 70);
    assert.equal(new Set(cards.map(card => card.id)).size, 70);
    let steps = 0;
    while (state.phase !== 'over' && steps++ < 1500) {
      const id = waitingOn(state);
      const player = state.players.find(candidate => candidate.id === id);
      const command = state.phase === 'offer' ? {type: 'offer', card: player.hand[0].id}
        : state.phase === 'price' ? {type: 'price', amount: Math.min(16, player.cash)}
        : state.phase === 'hidden' ? {type: 'bid', amount: Math.min(8, player.cash)}
        : {type: 'pass'};
      act(state, id, command);
      const liveCards = [...state.deck, ...state.players.flatMap(player => [...player.hand, ...player.collection]), ...(state.auction?.cards || [])];
      assert.equal(new Set(liveCards.map(card => card.id)).size, liveCards.length);
    }
    assert.equal(state.phase, 'over');
    assert.ok(steps < 1500);
  });
}
