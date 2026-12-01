import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRoom, join, act, view, activeValue, result} from '../src/engine.js';
import {DECK} from '../src/deck.js';

const card = (id, top, bottom = 1) => ({id, values:[top,bottom], flipped:false, minPlayers:2});
function room(count = 3) {
  const state = createRoom('TEST','P0','p0');
  for (let i = 1; i < count; i++) join(state,`P${i}`,`p${i}`);
  return state;
}
function fixture(count = 3) {
  const state = room(count);
  act(state,'p0',{type:'start'},() => .4);
  state.turn = {seat:0,zone:0};
  state.players.forEach((p,i) => { p.hand = [card(`remain${i}`,2,3)]; });
  state.table = [];
  state.discard = [];
  return state;
}
function rng(seed) { return () => ((seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296); }
function inventory(state) {
  return [...state.players.flatMap(p => p.hand),...state.table.flatMap(s => s.cards),...state.discard].map(c => c.id).sort();
}
function legalActions(state) {
  const id = state.players[state.turn.seat].id;
  const hand = state.players[state.turn.seat].hand;
  const proposals = [{type:'rotate'}];
  for (const value of new Set(hand.map(activeValue))) {
    const group = hand.filter(c => activeValue(c) === value);
    for (let n = group.length; n > 0; n--) proposals.push({type:'play',cards:group.slice(0,n).map(c => c.id)});
  }
  for (const set of state.table.filter(s => s.seat !== state.turn.seat)) {
    proposals.push({type:'take',seat:set.seat,zone:set.zone});
    const matching = hand.find(c => activeValue(c) === activeValue(set.cards[0]));
    if (matching) proposals.push({type:'add',seat:set.seat,zone:set.zone,cards:[matching.id]});
  }
  return proposals.filter(action => {
    try { act(structuredClone(state),id,action,() => .3); return true; } catch { return false; }
  });
}

test('each player count deals its own deck with the published number distribution', () => {
  const expected = {
    2: {hand:13, counts:[7,7,6,6,6,6,6,4,3,1]},
    3: {hand:10, counts:[8,8,7,7,7,7,6,5,3,2]},
    4: {hand:9, counts:[10,10,9,8,8,8,7,6,4,2]},
    5: {hand:8, counts:[10,10,10,9,9,9,8,7,5,3]},
  };
  for (let count = 2; count <= 5; count++) {
    const state = room(count);
    act(state,'p0',{type:'start'},rng(count));
    const cards = state.players.flatMap(p => p.hand);
    assert(state.players.every(p => p.hand.length === expected[count].hand),`${count} players get ${expected[count].hand} cards each`);
    const tally = Array(10).fill(0);
    cards.forEach(c => c.values.forEach(v => tally[v - 1]++));
    assert.deepEqual(tally,expected[count].counts,`number distribution at ${count} players`);
    assert.equal(cards.filter(c => c.start).length,1);
    assert.deepEqual([...cards.find(c => c.start).values].sort(),[1,5]);
    assert.equal(state.players[state.turn.seat].hand.some(c => c.start),true);
    assert.equal(state.turn.zone,count === 2 ? 1 : 0);
    assert.equal(new Set(inventory(state)).size,cards.length);
  }
  assert.equal(DECK.length,40);
});
test('only the host can start; rejected commands leave state unchanged', () => {
  const state = room();
  for (const [id,action] of [['p1',{type:'start'}],['p0',{type:'configure',deck:[]}],['missing',{type:'start'}]]) {
    const before = structuredClone(state);
    assert.throws(() => act(state,id,action));
    assert.deepEqual(state,before);
  }
});
test('private views expose only the requesting hand and detached copies', () => {
  const state = fixture();
  const projection = view(state,'p0');
  assert.equal(projection.players[1].hand,undefined);
  assert.equal(projection.deckManifest,undefined);
  projection.players[0].hand[0].values[0] = 99;
  assert.equal(activeValue(state.players[0].hand[0]),2);
  assert.throws(() => view(state,'stranger'));
});
test('whole-hand rotation swaps every active and inactive value', () => {
  const state = fixture();
  state.players[0].hand = [card('a',3,7),card('b',8,2)];
  act(state,'p0',{type:'rotate'});
  assert.deepEqual(state.players[0].hand.map(activeValue),[7,2]);
  assert.equal(state.turn.seat,1);
});
test('a matching set can use a subset of the matching cards', () => {
  const state = fixture();
  state.players[0].hand = [card('a',3,7),card('b',3,8),card('c',3,6)];
  act(state,'p0',{type:'play',cards:['a','b']});
  assert.equal(state.table[0].cards.length,2);
  assert.deepEqual(state.players[0].hand.map(c => c.id),['c']);
});
test('a higher same-size set rotates the beaten set back to its owner', () => {
  const state = fixture();
  state.players[0].hand.push(card('a',8,3));
  state.table.push({seat:2,zone:0,cards:[card('b',7,4)]});
  act(state,'p0',{type:'play',cards:['a']});
  assert.equal(state.table.length,1);
  assert.equal(activeValue(state.players[2].hand.find(c => c.id === 'b')),4);
});
test('different sizes coexist; lower/equal same-size sets and duplicate cards are rejected atomically', () => {
  const state = fixture();
  state.players[0].hand.push(card('a',5,3),card('b',5,4));
  state.table.push({seat:2,zone:0,cards:[card('c',5,7)]});
  for (const cards of [['a'],['a','a'],['a','remain0'],['missing']]) {
    const before = structuredClone(state);
    assert.throws(() => act(state,'p0',{type:'play',cards}));
    assert.deepEqual(state,before);
  }
  act(state,'p0',{type:'play',cards:['a','b']});
  assert.deepEqual(state.table.map(s => s.cards.length).sort(),[1,2]);
});
test('taking one opponent set rotates its cards and ends the turn', () => {
  const state = fixture();
  state.table.push({seat:2,zone:0,cards:[card('a',9,4),card('b',9,6)]});
  act(state,'p0',{type:'take',seat:2,zone:0});
  assert.deepEqual(state.players[0].hand.map(activeValue),[2,4,6]);
  assert.equal(state.table.length,0);
  assert.equal(state.turn.seat,1);
});
test('adding exactly one matching card can beat and return another size', () => {
  const state = fixture(4);
  state.players[0].hand.push(card('a',7,3));
  state.table.push({seat:2,zone:0,cards:[card('b',7,4)]},{seat:3,zone:0,cards:[card('c',6,8),card('d',6,9)]});
  act(state,'p0',{type:'add',cards:['a'],seat:2,zone:0});
  assert.equal(state.table.length,1);
  assert.equal(state.table[0].cards.length,2);
  assert.deepEqual(state.players[3].hand.map(activeValue),[2,8,9]);
});
test('adding a card cannot create a lower or equal conflicting set', () => {
  const state = fixture(4);
  state.players[0].hand.push(card('a',7,3));
  state.table.push({seat:2,zone:0,cards:[card('b',7,4)]},{seat:3,zone:0,cards:[card('c',7,8),card('d',7,9)]});
  const before = structuredClone(state);
  assert.throws(() => act(state,'p0',{type:'add',cards:['a'],seat:2,zone:0}));
  assert.deepEqual(state,before);
  assert.throws(() => act(state,'p0',{type:'add',cards:['a','remain0'],seat:2,zone:0}));
});
test('the current player’s old set is discarded at the beginning of their next turn', () => {
  const state = fixture();
  state.table.push({seat:1,zone:0,cards:[card('a',5,8)]});
  act(state,'p0',{type:'rotate'});
  assert.equal(state.turn.seat,1);
  assert.equal(state.table.length,0);
  assert.deepEqual(state.discard.map(c => c.id),['a']);
});
test('first out gains two tokens, is skipped, and leaves its set in play', () => {
  const state = fixture();
  act(state,'p0',{type:'play',cards:['remain0']});
  assert.equal(state.players[0].score,2);
  assert.deepEqual(state.out,[0]);
  assert.equal(state.table[0].seat,0);
  act(state,'p1',{type:'rotate'});
  act(state,'p2',{type:'rotate'});
  assert.equal(state.turn.seat,1);
  assert.equal(state.table.length,1);
});
test('beating an already-finished player discards its set instead of reviving its hand', () => {
  const state = fixture();
  act(state,'p0',{type:'play',cards:['remain0']});
  state.players[1].hand.push(card('a',5,7));
  act(state,'p1',{type:'play',cards:['a']});
  assert.equal(state.players[0].hand.length,0);
  assert.equal(state.discard.some(c => c.id === 'remain0'),true);
  assert.equal(state.players[0].score,2);
});
test('second out receives one token and ends the round', () => {
  const state = fixture();
  state.players[1].hand = [card('last',7,4)];
  act(state,'p0',{type:'play',cards:['remain0']});
  act(state,'p1',{type:'play',cards:['last']});
  assert.equal(state.players[1].score,1);
  assert.equal(state.phase,'round-over');
  assert.throws(() => act(state,'p1',{type:'next-round'}));
  act(state,'p0',{type:'next-round'},rng(9));
  assert.equal(state.phase,'turn');
  assert.equal(state.round,2);
  assert.deepEqual(state.players.map(p => p.score),[2,1,0]);
});
test('four-token victory is immediate, including a second-place finish', () => {
  for (const second of [false,true]) {
    const state = fixture();
    state.players[1].hand = [card('last',7,4)];
    state.players[second ? 1 : 0].score = second ? 3 : 2;
    act(state,'p0',{type:'play',cards:['remain0']});
    if (second) act(state,'p1',{type:'play',cards:['last']});
    assert.equal(state.phase,'over');
    assert.equal(state.winner,second ? 'p1' : 'p0');
  }
});
test('two players use Area 1 then Area 2, except the starter has only Area 2', () => {
  const state = room(2);
  act(state,'p0',{type:'start'},rng(12));
  const first = state.turn.seat, other = 1 - first;
  assert.equal(state.turn.zone,1);
  act(state,state.players[first].id,{type:'rotate'});
  assert.deepEqual(state.turn,{seat:other,zone:0});
  act(state,state.players[other].id,{type:'rotate'});
  assert.deepEqual(state.turn,{seat:other,zone:1});
  act(state,state.players[other].id,{type:'rotate'});
  assert.deepEqual(state.turn,{seat:first,zone:0});
});
test('two-player own-area clash returns rotated cards before checking the empty hand', () => {
  const state = fixture(2);
  state.turn.zone = 1;
  state.players[0].hand = [card('a',8,2)];
  state.table.push({seat:0,zone:0,cards:[card('b',7,3)]});
  act(state,'p0',{type:'play',cards:['a']});
  assert.equal(state.phase,'turn');
  assert.equal(state.players[0].score,0);
  assert.deepEqual(state.players[0].hand.map(activeValue),[3]);
  assert.equal(state.table[0].zone,1);
});
test('take and add never target the acting player’s other area', () => {
  const state = fixture(2);
  state.turn.zone = 1;
  state.table.push({seat:0,zone:0,cards:[card('a',2,3)]});
  assert.throws(() => act(state,'p0',{type:'take',seat:0,zone:0}));
  assert.throws(() => act(state,'p0',{type:'add',seat:0,zone:0,cards:['remain0']}));
});
test('two-player empty hand wins immediately and two rounds win the game', () => {
  const state = fixture(2);
  state.players[0].score = 1;
  act(state,'p0',{type:'play',cards:['remain0']});
  assert.equal(state.phase,'over');
  assert.equal(state.winner,'p0');
  assert.equal(state.players[0].score,2);
  act(state,'p0',{type:'restart'},rng(2));
  assert.equal(state.phase,'turn');
  assert.deepEqual(state.players.map(p => p.score),[0,0]);
});
test('unknown commands, out-of-turn play, and individual-card rotation are rejected without mutation', () => {
  const state = fixture();
  for (const [id,action] of [['p0',{type:'rotate-card',card:'remain0'}],['p1',{type:'rotate'}],['p0',{type:'play',cards:[]}]]) {
    const before = structuredClone(state);
    assert.throws(() => act(state,id,action));
    assert.deepEqual(state,before);
  }
});

for (let count = 2; count <= 5; count++) test(`complete games at ${count} players conserve every card and obey table/turn invariants`, () => {
  for (let game = 0; game < 3; game++) {
    const random = rng(count * 100 + game);
    const state = room(count);
    act(state,'p0',{type:'start'},random);
    const expected = inventory(state);
    let steps = 0;
    while (state.phase !== 'over' && steps++ < 6000) {
      if (state.phase === 'round-over') act(state,'p0',{type:'next-round'},random);
      else {
        const actions = legalActions(state);
        const plays = actions.filter(a => a.type === 'play');
        const choices = plays.length && random() < .9 ? plays : actions;
        const action = choices[Math.floor(random() * choices.length)];
        act(state,state.players[state.turn.seat].id,action,random);
      }
      assert.deepEqual(inventory(state),expected);
      assert.equal(new Set(state.table.map(set => set.cards.length)).size,state.table.length);
      assert(state.table.every(set => set.cards.every(c => activeValue(c) === activeValue(set.cards[0]))));
      if (state.phase === 'turn') {
        assert(!state.out.includes(state.turn.seat));
        assert(!state.table.some(set => set.seat === state.turn.seat && set.zone === state.turn.zone));
      }
    }
    assert.equal(state.phase,'over',`Game did not complete in ${steps} turns`);
    assert(state.winner);
  }
});

test('result is null until the game is over, then places every seat by score', () => {
  for (let count = 2; count <= 5; count++) {
    const state = room(count), random = rng(40 + count);
    act(state, 'p0', {type: 'start'}, random);
    for (let step = 0; step < 4000 && state.phase !== 'over'; step++) {
      assert.equal(result(state), null);
      if (state.phase === 'round-over') { act(state, 'p0', {type: 'next-round'}, random); continue; }
      const options = legalActions(state);
      act(state, state.players[state.turn.seat].id, options[Math.floor(random() * options.length)], random);
    }
    assert.equal(state.phase, 'over');
    const r = result(state);
    assert.equal(r.kind, 'versus');
    assert.equal(r.mode, null);
    assert.deepEqual(r.sides.map(s => s.players[0]), state.players.map(p => p.id));
    assert.deepEqual(r.sides.filter(s => s.place === 1).map(s => s.players[0]), [state.winner]);
    for (const a of state.players) for (const b of state.players) {
      if (a.score > b.score) assert.ok(r.sides.find(s => s.players[0] === a.id).place <= r.sides.find(s => s.players[0] === b.id).place);
    }
  }
});
