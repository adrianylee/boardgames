import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom, join, act, view, evaluateHand, compareHands, chipValues, exitsRequired, makeDeck, validateToolDeck, PROVISIONAL_TOOL_DECK, result} from '../src/engine.js';
const c = (rank, suit = 'S', id = `${suit}${rank}`) => ({rank, suit, id});
const seeded = (seed = 123) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
function room(count = 3, config = {}, seed = 123) {
  const s = createRoom('TEST', 'Player 0', 'p0');
  for (let i = 1; i < count; i++) join(s, `Player ${i}`, `p${i}`);
  if (Object.keys(config).length) act(s, 'p0', {type: 'configure', config});
  act(s, 'p0', {type: 'start'}, seeded(seed));
  return s;
}
function resolveJokers(s) {
  while (s.phase === 'pocket-choice') act(s, s.players[s.pending.seat].id, {type: 'joker-choice', card: s.pending.choices.find(c => !c.joker).id});
}
function ready(s) {
  resolveJokers(s);
  for (const p of s.players) act(s, p.id, {type: 'ready'});
}
function rankSeats(s) {
  return s.players.map((p, seat) => ({seat, hand: evaluateHand(p.pocket, s.board)})).sort((a, b) => compareHands(a.hand, b.hand, s.muscle === a.seat, s.muscle === b.seat)).map(p => p.seat);
}
function finish(s, correct = true) {
  if (s.phase === 'prepare' || s.phase === 'pocket-choice') ready(s);
  while (s.phase === 'chips') {
    const round = s.round;
    let order = round === 4 ? rankSeats(s) : s.players.map((_, i) => i);
    if (!correct && round === 4) order = order.reverse();
    const chips = [...s.chips];
    for (let i = 0; i < chips.length; i++) act(s, s.players[order[i]].id, {type: 'claim', chip: chips[i].id});
    if (round === 4) for (let i = 0; i < s.exits.length; i++) act(s, s.players[order[i]].id, {type: 'claim', chip: s.exits[i].id, exit: true});
  }
  while (s.phase === 'showdown') act(s, s.players[s.showdownOrder[s.showdownIndex]].id, {type: 'reveal'});
}
function specialist(number) {
  const s = room();
  s.players[0].tool = 'phone';
  s.players[0].phoneOptions = [number, number === 10 ? 1 : 10];
  return s;
}

test('poker ranks and kickers follow standard order, including ace-low straight', () => {
  const high = evaluateHand([c(14), c(13, 'H'), c(9), c(7), c(3)]);
  const pair = evaluateHand([c(2), c(2, 'H'), c(14), c(13), c(9)]);
  const higherKicker = evaluateHand([c(2), c(2, 'H'), c(14), c(13), c(10)]);
  const wheel = evaluateHand([c(14), c(2, 'H'), c(3), c(4), c(5)]);
  const six = evaluateHand([c(2), c(3, 'H'), c(4), c(5), c(6)]);
  assert.equal(compareHands(pair, high), 1);
  assert.equal(compareHands(higherKicker, pair), 1);
  assert.deepEqual(wheel.score, [4, 5]);
  assert.equal(compareHands(six, wheel), 1);
  assert.equal(evaluateHand([c(13), c(14, 'H'), c(2), c(3), c(4)]).score[0], 0);
  assert.equal(evaluateHand([c(10), c(11), c(12), c(13), c(14)]).score[0], 9);
});
test('full house chooses highest triple, flush compares all five, and best five can be all board', () => {
  assert.deepEqual(evaluateHand([c(4), c(4, 'H')], [[c(4, 'D')], [c(3)], [c(3, 'H')], [c(3, 'D')], [c(14)]]).score, [6, 4, 3]);
  const board = [10, 11, 12, 13, 14].map(rank => [c(rank)]);
  assert.equal(compareHands(evaluateHand([c(2, 'H'), c(3, 'C')], board), evaluateHand([c(9, 'D'), c(9, 'H')], board)), 0);
  assert.equal(compareHands(evaluateHand([c(14), c(12), c(10), c(8), c(6)]), evaluateHand([c(14), c(12), c(10), c(8), c(5)])), 1);
});
test('a community Joker stack permits at most one of its alternatives in a hand', () => {
  const board = [[c(14), c(14, 'H')], [c(13, 'D')], [c(12, 'C')], [c(9)], [c(7, 'H')]];
  const hand = evaluateHand([c(2), c(3, 'H')], board);
  assert.equal(hand.score[0], 0, 'Two aces from one stack cannot form a pair');
  assert.deepEqual(hand.score.slice(1), [14, 13, 12, 9, 7]);
});
test('Muscle wins only among the same category, and suitless fifth Jack is four of a kind plus kicker', () => {
  const weakPair = evaluateHand([c(2), c(2, 'H'), c(3), c(4), c(8)]);
  const strongPair = evaluateHand([c(14), c(14, 'H'), c(13), c(10), c(8)]);
  assert.equal(compareHands(weakPair, strongPair, true, false), 1);
  assert.equal(compareHands(weakPair, evaluateHand([c(4), c(4, 'H'), c(4, 'C'), c(2), c(9)]), true, false), -1);
  assert.deepEqual(evaluateHand([c(11), c(11, 'H'), c(11, 'D'), c(11, 'C'), c(11, null)]).score, [7, 11, 11]);
});
test('base module defaults, host authorization and invalid transitions preserve state', () => {
  const s = createRoom('TEST', 'Host', 'p0'); join(s, 'Other', 'p1'); join(s, 'Third', 'p2');
  assert.deepEqual(s.config, {morePlayers: false, jokers: false, tools: false, vaults: false, toolDeck: PROVISIONAL_TOOL_DECK, toolInventorySource:'provisional'});
  const before = structuredClone(s);
  assert.throws(() => act(s, 'p1', {type: 'start'}), /host/);
  assert.deepEqual(s, before);
  assert.throws(() => act(s, 'p0', {type: 'configure', config: {jokers: 'yes'}}), /settings/);
  assert.deepEqual(s, before);
});
test('More Players has exact star chip values and exit requirements', () => {
  assert.deepEqual(chipValues(7), [1,2,3,4,5,6,7]);
  assert.deepEqual(chipValues(8), [1,2,3,4,5,6,7,8]);
  assert.deepEqual(chipValues(9), [0,1,2,3,4,5,6,7,8]);
  assert.deepEqual(chipValues(10), [0,0,1,2,3,4,5,6,7,8]);
  assert.deepEqual([6,7,8,9,10].map(exitsRequired), [0,1,2,2,3]);
  assert.throws(() => room(7), /Enable More Players/);
});
test('chip taking is simultaneous and stealing creates an unassigned player', () => {
  const s = room(); ready(s);
  act(s, 'p0', {type: 'claim', chip: '1-0'});
  assert.throws(() => act(s, 'p0', {type: 'claim', chip: '1-1'}), /Return your current/);
  act(s, 'p1', {type: 'claim', chip: '1-0'});
  assert.equal(s.chips[0].owner, 1);
  act(s, 'p0', {type: 'claim', chip: '1-1'});
  act(s, 'p2', {type: 'claim', chip: '1-2'});
  assert.equal(s.round, 2);
  assert.equal(s.board.length, 3);
  assert.equal(s.history[0].chips[0].owner, 1);
});
test('players can return their own chip but cannot assign a chip to another seat', () => {
  const s = room(); ready(s);
  act(s, 'p0', {type: 'claim', chip: '1-0', target: 2});
  assert.equal(s.chips[0].owner, 0);
  assert.throws(() => act(s, 'p1', {type: 'release', chip: '1-0'}), /your own/);
  act(s, 'p0', {type: 'release', chip: '1-0'});
  assert.equal(s.chips[0].owner, null);
});
test('red round waits for every exit chip after all stars have been taken', () => {
  const s = room(7, {morePlayers: true}); ready(s);
  while (s.round < 4) { const chips = [...s.chips]; chips.forEach((c, i) => act(s, `p${i}`, {type: 'claim', chip: c.id})); }
  s.chips.forEach((c, i) => act(s, `p${i}`, {type: 'claim', chip: c.id}));
  assert.equal(s.phase, 'chips');
  act(s, 'p0', {type: 'claim', exit: true, chip: 'exit-0'});
  assert.equal(s.phase, 'showdown');
  assert(!s.showdownOrder.includes(0));
});
test('hidden pockets, tool inventory, deck, and specialist choices do not leak', () => {
  const s = room(); s.players[0].tool = 'phone'; s.players[0].phoneOptions = [1,9];
  const mine = view(s, 'p0'), other = view(s, 'p1');
  assert.equal(other.players[0].pocket, undefined);
  assert.equal(other.players[0].phoneOptions, undefined);
  assert.equal(mine.players[0].pocket.length, 2);
  assert.equal(other.deck, undefined); assert.equal(other.config.toolDeck, undefined);
  mine.players[0].pocket[0].rank = 100;
  assert.notEqual(s.players[0].pocket[0].rank, 100);
});
test('pocket Joker choice is private, replacement has two options, and second Joker allows redraw', () => {
  const s = room();
  s.players.forEach(p => { p.pocket = [c(2, 'C', p.id + 'a'), c(3, 'H', p.id + 'b')]; });
  s.phase = 'pocket-choice';
  s.pending = {kind: 'joker', seat: 0, choices: [{id:'joker-2',joker:true}, c(9)], continuation:{kind:'prepare'}};
  s.deck = [c(4), c(5)];
  assert.equal(view(s, 'p1').pending.choices, undefined);
  assert.throws(() => act(s, 'p1', {type:'joker-choice',card:'S9'}), /owner/);
  act(s, 'p0', {type:'joker-choice',redraw:true});
  assert.deepEqual(s.pending.choices.map(c => c.rank), [5,4]);
  act(s, 'p0', {type:'joker-choice',card:'S5'});
  assert.equal(s.phase, 'prepare');
  assert(s.players[0].pocket.some(c => c.rank === 5));
  assert(s.discard.some(c => c.joker));
});
test('nested community Jokers become a three-card alternative position', () => {
  const s = room(); ready(s);
  s.deck = [c(8),c(7),c(6),c(5),c(4),{id:'joker-2',joker:true},{id:'joker-1',joker:true}];
  for (let i = 0; i < 3; i++) act(s, `p${i}`, {type:'claim',chip:`1-${i}`});
  assert.equal(s.board[0].length, 3);
  assert.equal(s.board.length, 3);
  assert(s.board.flat().every(c => !c.joker));
});
test('Tools starts with the approved labeled provisional mix and accepts replacement inventory', () => {
  const provisional=room(3,{tools:true});
  assert.equal(provisional.config.toolInventorySource,'provisional');
  assert.match(view(provisional,'p0').toolNotice,/Provisional tool mix/);
  assert(provisional.players.every(p=>p.tool));
  assert.throws(() => validateToolDeck(Array(10).fill('laser')), /ten-entry/);
  assert.throws(() => validateToolDeck(Array(10).fill('phone')), /five Burner/);
  const s = room(3,{tools:true,toolDeck:['phone','phone','goggles','goggles','smoke','smoke','smoke','lockpick','lockpick','lockpick']});
  assert(s.players.every(p => p.tool));
  assert.equal(s.config.toolInventorySource,'host-provided');
  assert.match(view(s,'p0').toolNotice,/Host-provided/);
});
test('Goggles reveals exactly one pocket card and is spent across heists', () => {
  const s = room(); s.players[0].tool = 'goggles';
  const id = s.players[0].pocket[0].id;
  act(s,'p0',{type:'goggles',card:id});
  assert.equal(view(s,'p1').publicCards[0].card.id,id);
  assert.equal(view(s,'p1').players[0].pocket,undefined);
  assert.throws(()=>act(s,'p0',{type:'goggles',card:id}), /already/);
  finish(s); act(s,'p0',{type:'next-heist'},seeded(8));
  assert.equal(s.players[0].toolUsed,true);
});
test('Informant recipient selects their card; only the nominated viewer sees it', () => {
  const s = specialist(1);
  act(s,'p0',{type:'specialist',specialist:1,target:1,to:2});
  assert.equal(s.pending.kind,'informant');
  assert.throws(()=>act(s,'p0',{type:'specialist-choice',card:s.players[1].pocket[0].id}),/recipient/);
  const id=s.players[1].pocket[0].id;
  act(s,'p1',{type:'specialist-choice',card:id});
  assert.equal(view(s,'p2').privateCards[0].card.id,id);
  assert.equal(view(s,'p0').privateCards.length,0);
  assert.equal(s.players[0].toolUsed,true);
});
test('Getaway Driver, Investor, Mastermind, and Math Whiz publish only allowed summaries', () => {
  for (const n of [2,3,4,8]) {
    const s=specialist(n); const before=s.log.length;
    act(s,'p0',{type:'specialist',specialist:n,rank:14,target:1});
    assert(s.log.length>before);
    assert.equal(s.players[0].toolUsed,true);
    assert(s.players[0].phoneOptions.length===0);
    assert.equal(view(s,'p1').players[0].pocket,undefined);
  }
});
test('Hacker may discard its drawn card and Jack must replace an existing pocket card', () => {
  const hacker=specialist(5), original=hacker.players[0].pocket.map(c=>c.id);
  const drawn=hacker.deck.at(-1).id;
  act(hacker,'p0',{type:'specialist',specialist:5});
  assert.equal(hacker.players[0].pocket.length,3);
  act(hacker,'p0',{type:'specialist-choice',card:drawn});
  assert.deepEqual(hacker.players[0].pocket.map(c=>c.id),original);
  const jack=specialist(7), old=jack.players[0].pocket[0].id;
  act(jack,'p0',{type:'specialist',specialist:7});
  assert.throws(()=>act(jack,'p0',{type:'specialist-choice',card:'specialist-jack'}),/another pocket/);
  act(jack,'p0',{type:'specialist-choice',card:old});
  assert(jack.players[0].pocket.some(c=>c.id==='specialist-jack'&&c.suit===null));
});
test('Hacker drawing a Joker resolves replacement before requiring its discard', () => {
  const s=specialist(5); s.deck.push(c(8),c(9),{id:'joker-1',joker:true});
  act(s,'p0',{type:'specialist',specialist:5});
  assert.equal(s.phase,'pocket-choice');
  act(s,'p0',{type:'joker-choice',card:'S9'});
  assert.equal(s.phase,'specialist-choice');
  assert.equal(s.players[0].pocket.length,3);
  act(s,'p0',{type:'specialist-choice',card:'S9'});
  assert.equal(s.players[0].pocket.length,2);
});
test('Coordinator choices stay private until every player simultaneously passes left', () => {
  const s=specialist(6), ids=s.players.map(p=>p.pocket[0].id);
  act(s,'p0',{type:'specialist',specialist:6});
  act(s,'p0',{type:'specialist-choice',card:ids[0]});
  assert(s.players[0].pocket.some(c=>c.id===ids[0]));
  assert.equal(view(s,'p1').pending.choices,undefined);
  act(s,'p1',{type:'specialist-choice',card:ids[1]});
  act(s,'p2',{type:'specialist-choice',card:ids[2]});
  for(let i=0;i<3;i++) assert(s.players[(i+1)%3].pocket.some(c=>c.id===ids[i]));
  assert.equal(s.phase,'prepare');
});
test('Con Artist waits for each player to see old pockets and redistributes only those cards', () => {
  const s=specialist(9), ids=s.players.flatMap(p=>p.pocket.map(c=>c.id)).sort(), deck=s.deck.map(c=>c.id);
  act(s,'p0',{type:'specialist',specialist:9});
  for(let i=0;i<2;i++) act(s,`p${i}`,{type:'specialist-choice'});
  assert.equal(s.phase,'specialist-choice');
  act(s,'p2',{type:'specialist-choice'},seeded(77));
  assert.deepEqual(s.players.flatMap(p=>p.pocket.map(c=>c.id)).sort(),ids);
  assert.deepEqual(s.deck.map(c=>c.id),deck);
});
test('Muscle nominates one recipient and immediate specialists cannot be used after chips start', () => {
  const s=specialist(10); act(s,'p0',{type:'specialist',specialist:10,target:2}); assert.equal(s.muscle,2);
  for(const player of s.players) {
    const projection=view(s,player.id);
    assert.equal(projection.muscle,2);
    assert(projection.log.some(line=>line.includes('Muscle for Player 2')));
    assert(projection.players.every(p=>p.id===player.id || p.pocket===undefined));
  }
  const late=specialist(3); ready(late); assert.throws(()=>act(late,'p0',{type:'specialist',specialist:3}),/immediately/);
});
test('Extra Vaults requires five successes and locks the indicated next-heist color', () => {
  const s=room(3,{vaults:true}); s.vaultDeck=[null,null,null,'orange','yellow'];
  finish(s); assert.equal(s.gold,1); assert.equal(s.nextLock,'yellow');
  act(s,'p0',{type:'next-heist'},seeded(9)); ready(s);
  for(let i=0;i<3;i++) act(s,`p${i}`,{type:'claim',chip:`1-${i}`});
  assert.equal(s.round,2); act(s,'p0',{type:'claim',chip:'2-0'});
  assert.throws(()=>act(s,'p0',{type:'release',chip:'2-0'}),/cannot leave/);
  assert.throws(()=>act(s,'p1',{type:'claim',chip:'2-0'}),/locked/);
  act(s,'p1',{type:'claim',chip:'2-1'}); act(s,'p2',{type:'claim',chip:'2-2'});
  assert.equal(s.round,3); assert(s.chips.every(c=>!c.locked));
});
test('Lock Pick changes only by one or Ace-to-2 and prevents five of a kind atomically', () => {
  const s=room(); ready(s);
  while(s.round<4) {const chips=[...s.chips];chips.forEach((c,i)=>act(s,`p${i}`,{type:'claim',chip:c.id}));}
  s.board=[c(2,'C'),c(4,'D'),c(6,'H'),c(8,'S'),c(10,'C')].map(card=>[card]);
  s.players[0].pocket=[c(14,'S'),c(3,'H')];s.players[0].tool='lockpick';
  s.chips.forEach((chip,i)=>act(s,`p${i}`,{type:'claim',chip:chip.id}));
  const before=structuredClone(s);
  assert.throws(()=>act(s,'p0',{type:'reveal',tool:'lockpick',card:'S14',rank:7}),/changes a rank/);
  assert.deepEqual(s,before);
  act(s,'p0',{type:'reveal',tool:'lockpick',card:'S14',rank:2});
  assert.equal(s.players[0].pocket[0].rank,2);assert.equal(s.players[0].toolUsed,true);
  const five=room(); ready(five);
  while(five.round<4) {const chips=[...five.chips];chips.forEach((c,i)=>act(five,`p${i}`,{type:'claim',chip:c.id}));}
  five.board=[c(7,'C'),c(7,'D'),c(7,'H'),c(7,'S'),c(10,'C')].map(card=>[card]);
  five.players[0].pocket=[c(6,'S'),c(3,'H')];five.players[0].tool='lockpick';
  five.chips.forEach((chip,i)=>act(five,`p${i}`,{type:'claim',chip:chip.id}));
  assert.throws(()=>act(five,'p0',{type:'reveal',tool:'lockpick',card:'S6',rank:7}),/five of a kind/);
  assert.equal(five.players[0].pocket[0].rank,6);assert.equal(five.players[0].toolUsed,false);
});
test('Smoke changes one or two selected pocket suits only at its owner reveal', () => {
  const s=room(); ready(s);
  while(s.round<4) {const chips=[...s.chips];chips.forEach((c,i)=>act(s,`p${i}`,{type:'claim',chip:c.id}));}
  s.players[0].tool='smoke';const ids=s.players[0].pocket.map(c=>c.id);
  assert.throws(()=>act(s,'p0',{type:'reveal',tool:'smoke',cards:ids,suit:'H'}),/red-chip order/);
  s.chips.forEach((chip,i)=>act(s,`p${i}`,{type:'claim',chip:chip.id}));
  assert.throws(()=>act(s,'p1',{type:'reveal',tool:'smoke',cards:ids,suit:'H'}),/red-chip order/);
  act(s,'p0',{type:'reveal',tool:'smoke',cards:ids,suit:'H'});
  assert(s.players[0].pocket.every(c=>c.suit==='H'));assert.equal(s.players[0].toolUsed,true);
  assert(view(s,'p1').players[0].pocket.every(c=>c.suit==='H'));
});
test('two zero-star holders may be reversed, while higher stars must still compare correctly', () => {
  const s=room(10,{morePlayers:true});ready(s);
  while(s.round<4) {const chips=[...s.chips];chips.forEach((c,i)=>act(s,`p${i}`,{type:'claim',chip:c.id}));}
  const order=rankSeats(s);[order[0],order[1]]=[order[1],order[0]];
  s.chips.forEach((chip,i)=>act(s,s.players[order[i]].id,{type:'claim',chip:chip.id}));
  // Exclude the three highest seats, preserving both unordered zero-star seats.
  for(let i=0;i<3;i++) act(s,s.players[order[9-i]].id,{type:'claim',chip:s.exits[i].id,exit:true});
  while(s.phase==='showdown') act(s,s.players[s.showdownOrder[s.showdownIndex]].id,{type:'reveal'});
  assert.equal(s.lastResult.correct,true);
});
test('restart clears past vault locks and history while retaining chosen modules', () => {
  const s=room(3,{vaults:true});s.phase='over';s.nextLock='yellow';s.history=[{round:2,chips:[]}];s.gold=5;
  act(s,'p0',{type:'restart'});
  assert.equal(s.phase,'lobby');assert.equal(s.gold,0);assert.equal(s.nextLock,undefined);assert.equal(s.history,undefined);assert.equal(s.config.vaults,true);
  act(s,'p0',{type:'start'},seeded(4));assert.equal(s.lockColor,null);
});
test('three failed heists lose and a true board tie succeeds in any chip order', () => {
  const s=room();
  for(let heist=0;heist<3;heist++) {
    ready(s);
    while(s.round<4) {const chips=[...s.chips];chips.forEach((c,i)=>act(s,`p${i}`,{type:'claim',chip:c.id}));}
    s.board=[2,4,6,8,10].map(r=>[c(r,'C')]);
    s.players[0].pocket=[c(14,'H'),c(14,'S')]; s.players[1].pocket=[c(3,'H'),c(3,'S')]; s.players[2].pocket=[c(5,'H'),c(5,'S')];
    // Every player shares a board flush, a genuine tie despite different pockets.
    s.chips.forEach((chip,i)=>act(s,`p${2-i}`,{type:'claim',chip:chip.id}));
    while(s.phase==='showdown') act(s,s.players[s.showdownOrder[s.showdownIndex]].id,{type:'reveal'});
    assert.equal(s.lastResult.correct,true);
    if(heist<2) act(s,'p0',{type:'next-heist'},seeded(heist+2));
  }
  assert.equal(s.winner,'gang');
  const losing=room();
  for(let heist=0;heist<3;heist++) {
    ready(losing);
    while(losing.round<4) {const chips=[...losing.chips];chips.forEach((c,i)=>act(losing,`p${i}`,{type:'claim',chip:c.id}));}
    losing.board=[c(2,'C'),c(4,'D'),c(6,'H'),c(8,'S'),c(10,'C')].map(x=>[x]);
    losing.players[0].pocket=[c(14,'H'),c(14,'S')]; losing.players[1].pocket=[c(3,'H'),c(3,'S')]; losing.players[2].pocket=[c(5,'H'),c(5,'S')];
    finish(losing,false);
    assert.equal(losing.lastResult.correct,false);
    if(heist<2) act(losing,'p0',{type:'next-heist'},seeded(heist+2));
  }
  assert.equal(losing.winner,'alarms');
});
for(let count=3;count<=10;count++) test(`complete games with ${count} players preserve pockets and honor success goal`, () => {
  const s=room(count,{morePlayers:count>6,jokers:true,vaults:true},count*47);
  for(let heist=0;heist<5;heist++) {
    finish(s);
    assert.equal(s.lastResult.correct,true);
    assert.equal(s.gold,heist+1);
    assert(s.players.every(p=>p.pocket.length===2));
    if(heist<4) act(s,'p0',{type:'next-heist'},seeded(count*100+heist));
  }
  assert.equal(s.phase,'over'); assert.equal(s.winner,'gang');
});
test('party result is null until the game ends, then reports the gang and its gold bars', () => {
  const s=room();
  assert.equal(result(s),null);
  for(let heist=0;heist<3;heist++) {
    finish(s);
    if(heist<2) { assert.equal(result(s),null); act(s,'p0',{type:'next-heist'},seeded(heist+2)); }
  }
  assert.deepEqual(result(s),{kind:'coop',mode:null,players:['p0','p1','p2'],success:true,reached:3,unit:'gold bars',goal:3,of:3});
  act(s,'p0',{type:'restart'});
  assert.equal(result(s),null);
});
test('party result reports an alarm loss with the gold reached and ranks harder setups separately', () => {
  const s=room(3,{mode:'masterThief',vaults:true});
  Object.assign(s,{phase:'over',winner:'alarms',gold:4,alarms:2});
  assert.deepEqual(result(s),{kind:'coop',mode:'masterThief-vaults',players:['p0','p1','p2'],success:false,reached:4,unit:'gold bars',goal:5,of:5});
  assert.equal(result({...room(3,{vaults:true}),phase:'over',winner:'gang',gold:5}).mode,'vaults');
  assert.equal(result({...room(3,{mode:'advanced'}),phase:'over',winner:'gang',gold:3}).mode,'advanced');
});
