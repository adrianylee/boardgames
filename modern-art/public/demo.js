import {createRoom, join, act, deck} from './engine.js';

export function createDemoState(type = 'open') {
  const state = createRoom('DEMO', 'You', 'p0');
  ['Nico', 'Maya', 'Eli', 'Jules'].forEach((name, index) => join(state, name, `p${index + 1}`));
  const pool = deck();
  function reserve(artist, method) {
    const index = pool.findIndex(card => card.artist === artist && card.type === method);
    if (index < 0) throw Error('Demo card not available.');
    return pool.splice(index, 1)[0];
  }
  state.round = 1;
  state.phase = 'offer';
  state.players.forEach((player, artist) => { player.collection = [reserve(artist, 'once')]; });
  state.players[0].hand = ['open', 'hidden', 'fixed', 'once', 'double'].map((method, artist) => reserve(artist, method));
  const offered = reserve(1, type);
  state.players[1].hand.push(offered);
  for (let index = 1; index < state.players.length; index++) {
    while (state.players[index].hand.length < 5) state.players[index].hand.push(pool.shift());
  }
  state.deck = pool;
  state.counts = [1, 1, 1, 1, 1];
  state.turn = 1;
  act(state, 'p1', {type: 'offer', card: offered.id});
  if (type === 'fixed') act(state, 'p1', {type: 'price', amount: 16});
  if (type === 'double') act(state, 'p1', {type: 'pass'});
  return state;
}
