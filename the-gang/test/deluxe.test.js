import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom, join, act, view, waitingOn, evaluateHand, compareHands, exitsRequired, SETTINGS, SPECIALIST_RULES, CHALLENGES} from '../src/engine.js';

const c = (rank, suit = 'S', id = `${suit}${rank}`) => ({rank, suit, id});
const seeded = (seed = 123) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
const ids = cards => cards.map(card => card.id);
function lobby(count = 3) {
  const s = createRoom('TEST', 'Player 0', 'p0');
  for (let i = 1; i < count; i++) join(s, `Player ${i}`, `p${i}`);
  return s;
}
function table(count = 3, config = {}, seed = 123) {
  const s = lobby(count);
  act(s, 'p0', {type: 'configure', config: {morePlayers: count > 6, ...config}});
  act(s, 'p0', {type: 'start'}, seeded(seed));
  return s;
}
// The seats from weakest to strongest hand, read from each player's own projection.
function strengthOrder(s) {
  const muscle = view(s, 'p0').muscle;
  return s.players.map((p, seat) => ({seat, hand: view(s, p.id).best})).sort((a, b) => compareHands(a.hand, b.hand, muscle === a.seat, muscle === b.seat)).map(entry => entry.seat);
}
const pick = (items, random) => items[Math.floor(random() * items.length)];
function specialistAction(s, number, random, source) {
  const seats = s.players.map((_, seat) => seat), target = pick(seats, random);
  return {type: 'specialist', source, specialist: number, target, to: pick(seats.filter(seat => seat !== target), random), rank: 2 + Math.floor(random() * 13)};
}
// One legal move for the current phase, chosen from what `view` shows. `bot.succeed(s)` decides whether the red
// chips are ordered correctly and scan guesses are right; `bot.noisy` adds tools, specialists, steals and declines.
function step(s, bot) {
  const random = bot.random, actor = waitingOn(s), v = view(s, actor), pending = v.pending;
  const send = (id, action) => act(s, id, action, random);
  const own = () => v.players.find(p => p.id === actor).pocket;
  if (s.phase === 'pocket-choice') {
    if (pending.choices.every(card => card.joker) || (bot.noisy && pending.choices.some(card => card.joker) && random() < 0.5)) return send(actor, {type: 'joker-choice', redraw: true});
    return send(actor, {type: 'joker-choice', card: pending.choices.find(card => !card.joker).id});
  }
  if (s.phase === 'dealer-offer') return send(actor, {type: 'dealer-offer', accept: !bot.noisy || random() < 0.5});
  if (s.phase === 'dealer-pick') {
    const options = [...pending.options];
    if (bot.noisy) options.sort(() => random() - 0.5);
    return send(actor, {type: 'dealer-pick', cards: ids(options.slice(0, pending.count))});
  }
  if (s.phase === 'vote') return send(actor, {type: 'vote', position: Math.floor(random() * pending.positions)});
  if (s.phase === 'guess') {
    const target = s.players[pending.seat];
    const truth = pending.ask === 'rank' ? target.pocket[0].rank : view(s, target.id).best.score[0];
    return send(actor, {type: 'guess', value: bot.succeed(s) ? truth : pick(pending.options, random)[0]});
  }
  if (s.phase === 'specialist-choice') {
    if (pending.kind === 'mix') return send(actor, {type: 'specialist-choice'});
    return send(actor, {type: 'specialist-choice', card: pick(own().filter(card => card.id !== 'specialist-jack'), random).id});
  }
  if (s.phase === 'prepare' || s.phase === 'chips') {
    if (bot.noisy && random() < 0.2) {
      const seat = Math.floor(random() * s.players.length), player = view(s, s.players[seat].id).players[seat];
      const usable = number => s.phase === 'prepare' || !SPECIALIST_RULES[number].immediate;
      if (v.mode.specialist && !v.mode.specialist.used && usable(v.mode.specialist.number)) return send(player.id, specialistAction(s, v.mode.specialist.number, random, 'mode'));
      if (player.tool === 'goggles' && !player.toolUsed) return send(player.id, {type: 'goggles', card: player.pocket[0].id});
      const option = player.tool === 'phone' && !player.toolUsed && player.phoneOptions.find(usable);
      if (option) return send(player.id, specialistAction(s, option, random));
    }
    if (s.phase === 'prepare') return send(actor, {type: 'ready'});
    const untouched = v.chips.every(chip => chip.owner === null) && v.exits.every(chip => chip.owner === null);
    if (v.round === 4 && untouched && bot.succeed(s)) {
      const order = strengthOrder(s);
      v.exits.forEach((chip, i) => send(s.players[order[i]].id, {type: 'claim', exit: true, chip: chip.id}));
      [...v.chips].sort((a, b) => a.value - b.value).forEach((chip, i) => send(s.players[order[i]].id, {type: 'claim', chip: chip.id}));
      return;
    }
    const seat = v.players.findIndex(p => p.id === actor);
    if (bot.noisy && random() < 0.15) {
      const mine = v.chips.find(chip => chip.owner === (seat + 1) % s.players.length && !chip.locked);
      if (mine) return send(s.players[mine.owner].id, {type: 'release', chip: mine.id});
    }
    const free = v.chips.filter(chip => chip.owner === null);
    if (free.length && !v.chips.some(chip => chip.owner === seat)) return send(actor, {type: 'claim', chip: pick(free, random).id});
    const exit = v.exits.find(chip => chip.owner === null);
    const taker = pick(v.players.filter((_, i) => !v.exits.some(chip => chip.owner === i)), random);
    return send(taker.id, {type: 'claim', exit: true, chip: exit.id});
  }
  if (s.phase === 'showdown') {
    const me = v.players.find(p => p.id === actor);
    if (bot.noisy && me.tool === 'smoke' && !me.toolUsed) return send(actor, {type: 'reveal', tool: 'smoke', cards: [me.pocket[0].id], suit: 'H'});
    return send(actor, {type: 'reveal'});
  }
  if (s.phase === 'heist-over') return send(s.host, {type: 'next-heist'});
  throw Error(`The driver has no move for phase ${s.phase}.`);
}
const quiet = (succeed = true, seed = 5) => ({random: seeded(seed), succeed: () => succeed});
function driveUntil(s, stop, bot = quiet()) {
  for (let steps = 0; !stop(s); steps++) {
    assert(steps < 5000, 'the table never reached the awaited state');
    step(s, bot);
  }
  return s;
}
const settled = s => s.phase === 'heist-over' || s.phase === 'over';
const inRound = round => s => s.phase === 'chips' && s.round === round;
const playHeist = (s, succeed = true) => driveUntil(s, settled, quiet(succeed));
const nextHeist = (s, seed = 9) => act(s, 'p0', {type: 'next-heist'}, seeded(seed));
// A wrongly ordered heist. Reversing the chips cannot fail when every hand ties, so the outcome is asserted.
function failHeist(s) {
  driveUntil(s, inRound(4));
  const order = strengthOrder(s).reverse(), v = view(s, 'p0');
  v.exits.forEach((chip, i) => act(s, s.players[order[i]].id, {type: 'claim', exit: true, chip: chip.id}));
  [...v.chips].sort((a, b) => a.value - b.value).forEach((chip, i) => act(s, s.players[order[i]].id, {type: 'claim', chip: chip.id}));
  playHeist(s);
  assert.equal(view(s, 'p0').result.correct, false, 'the reversed chips should fail this heist');
}
function tableWithChallenges(numbers, count = 3, config = {}) {
  const mode = numbers.length === 2 ? 'masterThief' : 'professional';
  for (let seed = 1; seed < 3000; seed++) {
    const s = table(count, {mode, ...config}, seed);
    if (view(s, 'p0').mode.challenges.map(card => card.number).join() === numbers.join()) return s;
  }
  throw Error(`No seed opens with challenges ${numbers}.`);
}
const claimInSeatOrder = s => view(s, 'p0').chips.forEach((chip, seat) => act(s, `p${seat}`, {type: 'claim', chip: chip.id}));

test('SETTINGS describes every host setting and a fresh table reports each default', () => {
  assert.deepEqual(SETTINGS.map(setting => setting.key), ['morePlayers', 'jokers', 'tools', 'vaults', 'mode', 'stackOrder', 'exitVariant', 'dealer', 'poker']);
  for (const setting of SETTINGS) {
    assert(setting.label && setting.help, `${setting.key} needs a label and help text`);
    if (setting.kind === 'toggle') assert.equal(setting.default, false);
    else {
      assert.equal(setting.kind, 'choice');
      assert(setting.options.some(([value]) => value === setting.default), `${setting.key} lists its default`);
      assert(setting.options.every(option => option.length === 2 && typeof option[1] === 'string'));
    }
  }
  const s = lobby(), config = view(s, 'p0').config;
  assert.deepEqual(view(s, 'p0').settings, SETTINGS);
  for (const setting of SETTINGS) assert.equal(config[setting.key], setting.default);
  assert.deepEqual(config, {morePlayers: false, jokers: false, tools: false, vaults: false, mode: 'base', stackOrder: 'ordered', exitVariant: 'standard', dealer: 'off', poker: 'holdem', toolInventoryReady: true, toolInventorySource: 'provisional'});
});
test('configure accepts every listed option, reports it in the view, and rejects anything else unchanged', () => {
  for (const setting of SETTINGS) for (const value of setting.kind === 'toggle' ? [true, false] : setting.options.map(option => option[0])) {
    const s = lobby();
    act(s, 'p0', {type: 'configure', config: {[setting.key]: value}});
    assert.equal(view(s, 'p1').config[setting.key], value);
  }
  const s = lobby();
  act(s, 'p0', {type: 'configure', config: {dealer: '2', poker: 'omaha'}});
  assert.equal(view(s, 'p0').config.dealer, 2, 'a form control may send the dealer variant as text');
  const before = structuredClone(s);
  for (const config of [{mode: 'legend'}, {dealer: 4}, {poker: true}, {exitVariant: null}, {vaults: 'yes'}, null]) {
    assert.throws(() => act(s, 'p0', {type: 'configure', config}));
    assert.deepEqual(s, before);
  }
  assert.throws(() => act(s, 'p1', {type: 'configure', config: {mode: 'advanced'}}), /host/);
});
test('the Dealer is refused with poker variants that have no flop, turn and river', () => {
  for (const poker of ['stud', 'bananaSplit', 'voteOfChange']) {
    const s = lobby();
    act(s, 'p0', {type: 'configure', config: {dealer: 1}});
    const before = structuredClone(s);
    assert.throws(() => act(s, 'p0', {type: 'configure', config: {poker}}), /Dealer/);
    assert.deepEqual(s, before);
    assert.throws(() => act(s, 'p0', {type: 'configure', config: {poker, dealer: 3}}), /Dealer/);
    act(s, 'p0', {type: 'configure', config: {poker, dealer: 'off'}});
    assert.equal(view(s, 'p0').config.poker, poker);
  }
});

test('Omaha uses exactly two pocket cards and three community cards', () => {
  const aces = [c(14, 'S'), c(14, 'H'), c(14, 'D'), c(14, 'C')];
  const board = [c(13, 'S'), c(13, 'H'), c(2, 'D'), c(7, 'C'), c(9, 'S')].map(card => [card]);
  assert.equal(evaluateHand(aces, board).score[0], 7, 'unrestricted, four aces play');
  assert.deepEqual(evaluateHand(aces, board, [2, 3]).score, [2, 14, 13, 9]);
  const spades = [2, 5, 8, 11, 13].map(rank => [c(rank, 'S')]);
  assert.equal(evaluateHand([c(14, 'S'), c(3, 'H'), c(4, 'D'), c(9, 'C')], spades, [2, 3]).score[0], 0, 'one spade in the pocket cannot make a flush');
  assert.equal(evaluateHand([c(14, 'S'), c(3, 'S'), c(4, 'D'), c(9, 'C')], spades, [2, 3]).score[0], 5);
  assert.deepEqual(evaluateHand([c(10, 'H'), c(6, 'D'), c(3, 'S'), c(2, 'C')], [10, 11, 12, 13, 14].map(rank => [c(rank, 'S')]), [2, 3]).score, [1, 10, 14, 13, 6], 'a royal flush on the board is not playable');
  assert.deepEqual(evaluateHand([c(9, 'S'), c(9, 'H'), c(14, 'D'), c(2, 'C')], [], [2, 3]).score, [1, 9], 'before the flop the best two pocket cards count');
});
test('an Omaha table deals four pocket cards and ranks, reports and settles hands by the two-plus-three rule', () => {
  const s = table(3, {poker: 'omaha'});
  assert(view(s, 'p0').players.every(p => p.pocketCount === 4));
  s.players[0].tool = 'phone'; s.players[0].phoneOptions = [2, 10];
  driveUntil(s, inRound(4));
  s.board = [c(13, 'S'), c(13, 'H'), c(2, 'D'), c(7, 'C'), c(9, 'S')].map(card => [card]);
  s.players[0].pocket = [c(14, 'S'), c(14, 'H'), c(14, 'D'), c(14, 'C')];
  s.players[1].pocket = [c(13, 'D'), c(3, 'H'), c(4, 'D'), c(5, 'C')];
  s.players[2].pocket = [c(8, 'H'), c(3, 'D'), c(4, 'C'), c(5, 'H')];
  assert.deepEqual(view(s, 'p0').best.score, [2, 14, 13, 9]);
  assert.equal(view(s, 'p1').best.rank, 'Three of a kind');
  act(s, 'p0', {type: 'specialist', specialist: 2});
  assert(view(s, 'p2').log.some(line => line === 'Player 0 has Two pair.'), 'Getaway Driver reports the Omaha ranking');
  ['p2', 'p0', 'p1'].forEach((id, i) => act(s, id, {type: 'claim', chip: `4-${i}`}));
  playHeist(s);
  assert.equal(view(s, 'p0').result.correct, true, 'three kings beat the four aces that Omaha cannot use');
});
test('Seven Card Stud deals three pocket cards and one personal face-up card each round, with no community cards', () => {
  const s = table(3, {poker: 'stud'});
  assert(view(s, 'p0').players.every(p => p.pocketCount === 3 && p.personal.length === 0));
  for (let round = 1; round <= 4; round++) {
    driveUntil(s, inRound(round));
    const v = view(s, 'p1');
    assert(v.players.every(p => p.personal.length === round));
    assert.equal(v.board.length, 0);
  }
  s.players[0].pocket = [c(14, 'S'), c(14, 'H'), c(2, 'D')];
  s.personal[0] = [c(14, 'D'), c(9, 'C'), c(9, 'S'), c(4, 'H')].map(card => [card]);
  s.personal[1] = [c(14, 'C'), c(13, 'C'), c(12, 'C'), c(11, 'C')].map(card => [card]);
  assert.deepEqual(view(s, 'p0').best.score, [6, 14, 9], 'best five of the seven own cards, ignoring a neighbour\'s cards');
  assert.deepEqual(view(s, 'p2').players[0].personal, s.personal[0], 'personal cards are public');
});
test('Banana Split deals a card between each pair of neighbours in rounds 2 to 4, and a hand uses only its two sides', () => {
  const s = table(4, {poker: 'bananaSplit'});
  driveUntil(s, inRound(1));
  assert(view(s, 'p0').between.every(gap => gap.cards.length === 0));
  for (let round = 2; round <= 4; round++) {
    driveUntil(s, inRound(round));
    const v = view(s, 'p0');
    assert.deepEqual(v.between.map(gap => gap.seats), [[0, 1], [1, 2], [2, 3], [3, 0]]);
    assert(v.between.every(gap => gap.cards.length === round - 1));
    assert.equal(v.board.length, 0);
  }
  s.players[0].pocket = [c(14, 'S'), c(2, 'H')];
  s.between[0] = [c(14, 'H'), c(5, 'D'), c(6, 'C')].map(card => [card]);
  s.between[3] = [c(14, 'D'), c(8, 'D'), c(9, 'C')].map(card => [card]);
  s.between[1] = [c(14, 'C'), c(2, 'S'), c(2, 'D')].map(card => [card]);
  s.between[2] = [c(3, 'S'), c(3, 'H'), c(3, 'D')].map(card => [card]);
  assert.deepEqual(view(s, 'p0').best.score, [3, 14, 9, 8], 'seat 0 uses the cards on both sides but not the fourth ace across the table');
});
test('Vote of Change deals five community cards in round 1 and replaces the most-voted card each later round', () => {
  const s = table(3, {poker: 'voteOfChange'});
  driveUntil(s, inRound(1));
  assert.equal(view(s, 'p0').board.length, 5);
  claimInSeatOrder(s);
  assert.equal(s.phase, 'vote');
  const before = ids(view(s, 'p0').board.flat());
  assert.throws(() => act(s, 'p0', {type: 'vote', position: 5}), /five community/);
  act(s, 'p0', {type: 'vote', position: 2});
  assert.throws(() => act(s, 'p0', {type: 'vote', position: 1}), /already/);
  const waiting = view(s, 'p1').pending;
  assert.deepEqual({kind: waiting.kind, responded: waiting.responded, myVote: waiting.myVote, voted: waiting.voted, positions: waiting.positions}, {kind: 'vote', responded: false, myVote: null, voted: [0], positions: 5});
  assert.equal(view(s, 'p0').pending.myVote, 2);
  assert.equal(waitingOn(s), 'p1');
  act(s, 'p1', {type: 'vote', position: 2});
  act(s, 'p2', {type: 'vote', position: 4});
  const after = ids(view(s, 'p0').board.flat());
  assert.deepEqual(after.map((id, i) => id === before[i]), [true, true, false, true, true]);
  assert.deepEqual(view(s, 'p2').votes, [{round: 2, votes: [2, 2, 4], replaced: [2]}]);
  assert.equal(s.phase, 'chips');
  assert.equal(s.round, 2);
});
test('a tied Vote of Change replaces every tied card', () => {
  const s = table(3, {poker: 'voteOfChange'});
  driveUntil(s, s => s.phase === 'vote');
  const before = ids(view(s, 'p0').board.flat());
  [0, 3, 4].forEach((position, seat) => act(s, `p${seat}`, {type: 'vote', position}));
  const after = ids(view(s, 'p0').board.flat());
  assert.deepEqual(after.map((id, i) => id === before[i]), [false, true, true, false, false]);
  assert.equal(view(s, 'p0').board.length, 5);
  assert.deepEqual(view(s, 'p0').votes[0].replaced, [0, 3, 4]);
  playHeist(s);
  assert.deepEqual(view(s, 'p0').votes.map(vote => vote.round), [2, 3, 4]);
});
test('a table that could run out of cards is refused at the start with the reason', () => {
  for (const [count, config, allowed] of [[7, {poker: 'stud'}, true], [8, {poker: 'stud'}, false], [10, {poker: 'bananaSplit'}, true], [9, {poker: 'bananaSplit', mode: 'advanced'}, false], [10, {poker: 'omaha'}, true], [10, {poker: 'omaha', mode: 'masterThief'}, false]]) {
    const s = lobby(count);
    act(s, 'p0', {type: 'configure', config: {morePlayers: true, ...config}});
    if (allowed) act(s, 'p0', {type: 'start'}, seeded(3));
    else assert.throws(() => act(s, 'p0', {type: 'start'}, seeded(3)), /deck has 52/);
    assert.equal(s.phase, allowed ? 'prepare' : 'lobby');
  }
});
test('an empty draw pile is rebuilt from the discards, leaving Jokers out', () => {
  const s = table(3);
  s.players[0].tool = 'phone'; s.players[0].phoneOptions = [5, 10];
  s.deck = [];
  s.discard = [{id: 'joker-1', joker: true}, c(9, 'H', 'recycled')];
  act(s, 'p0', {type: 'specialist', specialist: 5});
  assert(view(s, 'p0').players[0].pocket.some(card => card.id === 'recycled'));
});

test('exit chip counts follow the printed table for every variant', () => {
  const counts = variant => [3, 4, 5, 6, 7, 8, 9, 10].map(count => exitsRequired(count, variant));
  assert.deepEqual(counts('standard'), [0, 0, 0, 0, 1, 2, 2, 3]);
  assert.deepEqual(counts('mastermind'), [0, 0, 0, 0, 0, 1, 1, 2]);
  assert.deepEqual(counts('megaMastermind'), [0, 0, 0, 0, 0, 1, 1, 1]);
  assert.deepEqual(counts('easier'), [0, 0, 1, 1, 1, 2, 2, 3]);
});
for (const [exitVariant, count, exits] of [['easier', 5, 1], ['easier', 4, 0], ['mastermind', 7, 0], ['mastermind', 10, 2], ['megaMastermind', 10, 1], ['standard', 10, 3]]) {
  test(`${exitVariant} exits at ${count} players put ${exits} exit chips in the red round`, () => {
    const s = table(count, {exitVariant});
    driveUntil(s, inRound(4));
    assert.equal(view(s, 'p0').exits.length, exits);
    playHeist(s);
    const result = view(s, 'p0').result;
    assert.equal(result.exited.length, exits);
    assert.equal(result.results.length, count - exits);
    assert(result.exited.every(seat => !result.results.some(entry => entry.seat === seat)), 'exit holders skip the showdown');
  });
}

test('Dealer variant 1 gives the dealer seven pocket cards and has them play the flop, turn and river', () => {
  const s = table(3, {dealer: 1});
  assert.equal(s.phase, 'dealer-offer');
  assert.deepEqual({...view(s, 'p1').pending}, {kind: 'dealer-offer', seat: 0, choices: undefined, responded: false, declined: 0});
  assert.equal(waitingOn(s), 'p0');
  assert.throws(() => act(s, 'p1', {type: 'dealer-offer', accept: true}), /offered/);
  act(s, 'p0', {type: 'dealer-offer', accept: false});
  assert.equal(waitingOn(s), 'p1');
  act(s, 'p1', {type: 'dealer-offer', accept: true}, seeded(4));
  assert.equal(view(s, 'p0').dealer, 1);
  assert.deepEqual(view(s, 'p0').players.map(p => p.pocketCount), [2, 7, 2]);
  driveUntil(s, s => s.phase === 'dealer-pick');
  assert.equal(s.round, 2);
  assert.equal(waitingOn(s), 'p1');
  const pending = view(s, 'p1').pending, pocket = view(s, 'p1').players[1].pocket;
  assert.deepEqual([pending.kind, pending.seat, pending.count, pending.source], ['dealer-pick', 1, 3, 'pocket']);
  assert.deepEqual(ids(pending.options), ids(pocket));
  assert.equal(view(s, 'p0').pending.options, undefined);
  assert.throws(() => act(s, 'p0', {type: 'dealer-pick', cards: ids(pocket.slice(0, 3))}), /dealer/);
  assert.throws(() => act(s, 'p1', {type: 'dealer-pick', cards: ids(pocket.slice(0, 2))}), /Choose 3/);
  const flop = [pocket[4].id, pocket[0].id, pocket[6].id];
  act(s, 'p1', {type: 'dealer-pick', cards: flop});
  assert.deepEqual(ids(view(s, 'p2').board.flat()), flop, 'the dealer decides the order');
  assert.equal(view(s, 'p2').players[1].pocketCount, 4);
  playHeist(s);
  const v = view(s, 'p0');
  assert.equal(v.board.length, 5);
  assert.deepEqual(v.players.map(p => p.pocketCount), [2, 2, 2]);
  assert.equal(v.dealer, 1);
  nextHeist(s);
  assert.equal(view(s, 'p0').pending.seat, 2, 'the chip is offered to the left of the last dealer');
});
test('the dealer chip stops at the last player when everyone else declines', () => {
  const s = table(4, {dealer: 3});
  for (const id of ['p0', 'p1', 'p2']) act(s, id, {type: 'dealer-offer', accept: false}, seeded(2));
  assert.equal(view(s, 'p0').dealer, 3);
  assert.equal(s.phase, 'prepare');
});
test('Dealer variant 2 picks from secretly drawn cards and passes the chip after each of rounds 2, 3 and 4', () => {
  const s = table(3, {dealer: 2});
  assert.equal(s.phase, 'prepare', 'variant 2 has no decline, so the host seat starts with the chip');
  assert.deepEqual(view(s, 'p0').players.map(p => p.pocketCount), [2, 2, 2]);
  const dealers = [];
  for (const [round, count] of [[2, 3], [3, 1], [4, 1]]) {
    driveUntil(s, s => s.phase === 'dealer-pick');
    const dealer = view(s, 'p0').dealer, id = `p${dealer}`, pending = view(s, id).pending;
    dealers.push(dealer);
    assert.deepEqual([s.round, pending.count, pending.source, pending.options.length], [round, count, 'draw', count + 1]);
    assert.equal(view(s, `p${(dealer + 1) % 3}`).pending.options, undefined, 'only the dealer sees the drawn cards');
    const chosen = ids(pending.options.slice(1));
    act(s, id, {type: 'dealer-pick', cards: chosen});
    const board = ids(view(s, 'p0').board.flat());
    assert.deepEqual(board.slice(-count), chosen);
    assert(!board.includes(pending.options[0].id), 'the card left over is discarded');
  }
  assert.deepEqual(dealers, [0, 1, 2]);
  playHeist(s);
  nextHeist(s);
  assert.equal(view(s, 'p0').dealer, 0, 'the chip keeps travelling into the next heist');
  assert.equal(s.phase, 'prepare');
});
test('Dealer variant 3 keeps one dealer for the whole heist and passes the chip between heists', () => {
  const s = table(3, {dealer: 3});
  act(s, 'p0', {type: 'dealer-offer', accept: true}, seeded(6));
  const dealers = [];
  while (!settled(s)) {
    if (s.phase === 'dealer-pick') { dealers.push(view(s, 'p0').dealer); assert.equal(view(s, 'p0').pending.source, 'draw'); }
    step(s, quiet());
  }
  assert.deepEqual(dealers, [0, 0, 0]);
  assert.deepEqual(view(s, 'p0').players.map(p => p.pocketCount), [2, 2, 2]);
  nextHeist(s);
  assert.equal(view(s, 'p0').pending.kind, 'dealer-offer');
  assert.equal(view(s, 'p0').pending.seat, 1);
});

test('Advanced mode plays heist 1 plain, then reveals challenges after successes in stack order', () => {
  const s = table(3, {mode: 'advanced'});
  assert.deepEqual(view(s, 'p0').mode, {challenges: [], specialist: null});
  playHeist(s); nextHeist(s);
  assert.deepEqual(view(s, 'p0').mode.challenges.map(card => [card.number, card.name, card.permanent]), [[1, 'Quick Access', false]]);
  assert.equal(view(s, 'p0').mode.specialist, null);
  playHeist(s); nextHeist(s);
  assert.deepEqual(view(s, 'p0').mode.challenges.map(card => card.number), [2], 'the previous challenge lasts one heist');
});
test('Advanced mode reveals a specialist after a failure, which any one player may use once that heist', () => {
  const s = table(3, {mode: 'advanced'});
  assert.throws(() => act(s, 'p1', {type: 'specialist', source: 'mode', target: 1, to: 2}), /No unused specialist/);
  failHeist(s); nextHeist(s);
  const card = view(s, 'p2').mode.specialist;
  assert.deepEqual([card.number, card.name, card.used], [1, 'Informant', false]);
  assert.deepEqual(view(s, 'p0').mode.challenges, []);
  act(s, 'p1', {type: 'specialist', source: 'mode', target: 1, to: 2});
  assert.equal(view(s, 'p0').pending.kind, 'informant');
  const shown = view(s, 'p1').players[1].pocket[0].id;
  act(s, 'p1', {type: 'specialist-choice', card: shown});
  assert.equal(view(s, 'p2').privateCards[0].card.id, shown);
  assert.equal(view(s, 'p0').mode.specialist.used, true);
  assert.throws(() => act(s, 'p0', {type: 'specialist', source: 'mode', target: 0, to: 1}), /No unused specialist/);
  failHeist(s); nextHeist(s);
  assert.equal(view(s, 'p0').mode.specialist.number, 2, 'the next failure reveals the next specialist');
  assert.equal(view(s, 'p0').mode.specialist.used, false);
});
test('a mode specialist keeps the timing limits of its card', () => {
  const s = table(3, {mode: 'advanced'});
  s.mode.specialistStack = [3, 10];
  failHeist(s); nextHeist(s);
  driveUntil(s, inRound(1));
  assert.throws(() => act(s, 'p0', {type: 'specialist', source: 'mode'}), /immediately/);
  failHeist(s); nextHeist(s);
  driveUntil(s, inRound(2));
  act(s, 'p2', {type: 'specialist', source: 'mode', target: 1});
  assert.equal(view(s, 'p0').muscle, 1);
  playHeist(s);
  assert.throws(() => act(s, 'p0', {type: 'specialist', source: 'mode'}), /No unused|before the showdown/);
});
test('a shuffled stack does not always open with card 1', () => {
  const first = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const s = table(3, {mode: 'advanced', stackOrder: 'shuffled'}, seed);
    playHeist(s); nextHeist(s);
    first.add(view(s, 'p0').mode.challenges[0].number);
  }
  assert(first.size > 1);
});
test('Professional mode keeps one random challenge all game, never Quick Access, on top of the Advanced cards', () => {
  const opened = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const s = table(3, {mode: 'professional'}, seed), [permanent] = view(s, 'p0').mode.challenges;
    assert.equal(view(s, 'p0').mode.challenges.length, 1);
    assert.equal(permanent.permanent, true);
    opened.add(permanent.number);
    if (seed > 6) continue;
    playHeist(s);
    if (s.phase === 'over') continue;
    const succeeded = view(s, 'p0').result.correct;
    nextHeist(s);
    const mode = view(s, 'p0').mode, numbers = mode.challenges.map(card => card.number);
    assert.equal(numbers[0], permanent.number);
    assert.equal(numbers.length, succeeded ? 2 : 1);
    assert.equal(mode.specialist === null, succeeded);
    assert(!numbers.includes(1));
  }
  assert(!opened.has(1) && opened.size > 3, 'the opening challenge is random among cards 2 to 10');
});
test('Master Thief mode keeps two challenges, replaces the lowest each heist, has no specialists and loses at two alarms', () => {
  const s = table(3, {mode: 'masterThief'}, 11);
  const first = view(s, 'p0').mode.challenges.map(card => card.number);
  assert.equal(first.length, 2);
  assert(!first.includes(1));
  assert.equal(view(s, 'p0').alarmLimit, 2);
  failHeist(s); nextHeist(s);
  const second = view(s, 'p0').mode.challenges.map(card => card.number);
  assert.equal(view(s, 'p0').mode.specialist, null);
  assert.equal(second.length, 2);
  assert(!second.includes(Math.min(...first)) && second.includes(Math.max(...first)));
  assert(!second.includes(1));
  s.alarms = 1;
  failHeist(s);
  assert.equal(s.phase, 'over');
  assert.equal(view(s, 'p0').winner, 'alarms');
});
test('with five Burner Phones holding all ten specialists, a failed Advanced heist has no specialist left to reveal', () => {
  const s = table(5, {mode: 'advanced', tools: true, toolDeck: ['phone', 'phone', 'phone', 'phone', 'phone', 'goggles', 'goggles', 'goggles', 'goggles', 'goggles']});
  failHeist(s); nextHeist(s);
  const options = s.players.flatMap(p => p.phoneOptions);
  const card = view(s, 'p0').mode.specialist;
  assert(card === null || !options.includes(card.number), 'a specialist card cannot be both in a phone and on the stack');
});

test('Quick Access skips the white chips and opens on round 2', () => {
  const s = table(3, {mode: 'advanced'});
  playHeist(s); nextHeist(s);
  driveUntil(s, s => s.phase === 'chips');
  const v = view(s, 'p0');
  assert.equal(v.round, 2);
  assert.equal(v.board.length, 3);
  assert(v.chips.every(chip => chip.id.startsWith('2-')));
  playHeist(s);
  assert.deepEqual(view(s, 'p0').history.map(entry => entry.round), [2, 3, 4]);
});
test('Hasty Getaway skips the orange chips and reveals the turn and river together', () => {
  const s = tableWithChallenges([5]);
  driveUntil(s, inRound(2));
  claimInSeatOrder(s);
  const v = view(s, 'p0');
  assert.equal(v.round, 4);
  assert.equal(v.board.length, 5);
  playHeist(s);
  assert.deepEqual(view(s, 'p0').history.map(entry => entry.round), [1, 2, 4]);
});
for (const [number, lockedValue] of [[2, 1], [6, 3]]) {
  test(`${CHALLENGES[number].name} locks the ${lockedValue}-star chip of rounds 1 to 3 to its first owner`, () => {
    const s = tableWithChallenges([number]);
    for (let round = 1; round <= 4; round++) {
      driveUntil(s, inRound(round));
      assert.deepEqual(view(s, 'p0').chips.map(chip => chip.locked), [1, 2, 3].map(value => round < 4 && value === lockedValue));
    }
    const fresh = tableWithChallenges([number]);
    driveUntil(fresh, inRound(1));
    const chip = view(fresh, 'p0').chips.find(chip => chip.locked), free = view(fresh, 'p0').chips.find(chip => !chip.locked);
    act(fresh, 'p0', {type: 'claim', chip: chip.id});
    assert.throws(() => act(fresh, 'p0', {type: 'release', chip: chip.id}), /cannot leave/);
    assert.throws(() => act(fresh, 'p1', {type: 'claim', chip: chip.id}), /locked/);
    act(fresh, 'p1', {type: 'claim', chip: free.id});
    act(fresh, 'p2', {type: 'claim', chip: free.id});
    assert.equal(view(fresh, 'p0').chips.find(c => c.id === free.id).owner, 2, 'other chips can still be stolen');
  });
}
const flopOf = ranks => ranks.map((rank, i) => c(rank, 'X', `flop-${i}`));
for (const [number, name, redrawsOnFaces, seatWithChip] of [[3, 'Motion Detector', true, 0], [7, 'Laser Tripwires', false, 2]]) {
  test(`${name} makes the right white-chip holder redraw only when the round 2 cards call for it`, () => {
    for (const faces of [true, false]) {
      const s = tableWithChallenges([number]);
      driveUntil(s, inRound(1));
      const before = s.players.map(p => ids(view(s, p.id).players.find(x => x.id === p.id).pocket));
      s.deck.push(...flopOf(faces ? [4, 12, 9] : [4, 10, 14]));
      claimInSeatOrder(s);
      const after = s.players.map(p => ids(view(s, p.id).players.find(x => x.id === p.id).pocket));
      assert.equal(s.round, 2);
      for (let seat = 0; seat < 3; seat++) {
        const redrawn = faces === redrawsOnFaces && seat === seatWithChip;
        assert.equal(after[seat].length, 2);
        assert.equal(after[seat].some(id => before[seat].includes(id)), !redrawn, `seat ${seat} with faces ${faces}`);
      }
      assert.equal(view(s, 'p1').log.some(line => line.startsWith(name)), faces === redrawsOnFaces);
    }
  });
}
for (const [number, ask, wrong] of [[4, 'rank', pocket => [2, 3, 4].find(rank => !pocket.some(card => card.rank === rank))], [9, 'ranking', (pocket, best) => (best.score[0] + 1) % 10]]) {
  test(`${CHALLENGES[number].name} asks the other players for one guess before the last reveal and fails the heist when it is wrong`, () => {
    for (const right of [true, false]) {
      const s = tableWithChallenges([number]);
      driveUntil(s, s => s.phase === 'guess');
      const target = view(s, 'p0').pending.seat, targetId = `p${target}`, other = `p${(target + 1) % 3}`;
      const pending = view(s, other).pending;
      assert.deepEqual([pending.kind, pending.challenge, pending.ask, pending.mayAnswer], ['guess', number, ask, true]);
      assert.equal(view(s, targetId).pending.mayAnswer, false);
      assert.deepEqual(view(s, 'p0').revealed.length, 2, 'everyone but the highest red chip has revealed');
      assert.notEqual(waitingOn(s), targetId);
      assert.throws(() => act(s, targetId, {type: 'guess', value: pending.options[0][0]}), /no part/);
      assert.throws(() => act(s, other, {type: 'guess', value: 99}), /listed/);
      const mine = view(s, targetId), pocket = mine.players[target].pocket;
      const truth = number === 4 ? pocket[1].rank : mine.best.score[0];
      act(s, other, {type: 'guess', value: right ? truth : wrong(pocket, mine.best)});
      assert.equal(s.phase, 'showdown');
      assert.equal(view(s, 'p0').guesses[0].correct, null, 'the answer stays hidden until the heist is settled');
      act(s, targetId, {type: 'reveal'});
      const result = view(s, 'p0').result;
      assert.equal(result.ordered, true);
      assert.equal(result.correct, right);
      assert.equal(view(s, 'p0').guesses[0].correct, right);
      assert.deepEqual([view(s, 'p0').gold, view(s, 'p0').alarms], right ? [1, 0] : [0, 1]);
    }
  });
}
test('Retina Scan and Fingerprint Scan together ask for both guesses', () => {
  const s = tableWithChallenges([4, 9]);
  driveUntil(s, s => s.phase === 'guess');
  const target = view(s, 'p0').pending.seat, other = `p${(target + 1) % 3}`;
  assert.equal(view(s, 'p0').pending.challenge, 4);
  act(s, other, {type: 'guess', value: 2});
  assert.equal(s.phase, 'guess');
  assert.equal(view(s, 'p0').pending.challenge, 9);
  act(s, other, {type: 'guess', value: 0});
  assert.equal(s.phase, 'showdown');
  assert.deepEqual(view(s, 'p0').guesses.map(guess => [guess.name, guess.label]), [['Retina Scan', '2'], ['Fingerprint Scan', 'High card']]);
});
test('Blackout hides earlier rounds\' chips during the heist and shows them once it is settled', () => {
  const plain = table(3);
  driveUntil(plain, inRound(3));
  assert.equal(view(plain, 'p0').history.length, 2);
  assert.equal(view(plain, 'p0').historyHidden, false);
  const s = tableWithChallenges([8]);
  driveUntil(s, inRound(3));
  assert.deepEqual(view(s, 'p0').history, []);
  assert.equal(view(s, 'p0').historyHidden, true);
  assert.equal(view(s, 'p0').chips.length, 3, 'the current round stays visible');
  playHeist(s);
  assert.deepEqual(view(s, 'p0').history.map(entry => entry.round), [1, 2, 3, 4]);
});
test('Security Cameras deals three pocket cards and the best five come from all eight', () => {
  const s = tableWithChallenges([10]);
  assert(view(s, 'p0').players.every(p => p.pocketCount === 3));
  driveUntil(s, inRound(4));
  s.board = [c(2, 'C'), c(7, 'D'), c(9, 'H'), c(11, 'S'), c(13, 'C')].map(card => [card]);
  s.players[0].pocket = [c(5, 'S'), c(5, 'H'), c(5, 'D')];
  assert.deepEqual(view(s, 'p0').best.score, [3, 5, 13, 11]);
});
test('the viewer\'s best hand is absent before the deal and tracks the table afterwards', () => {
  assert.equal(view(lobby(), 'p0').best, null);
  const s = table(3);
  assert.equal(view(s, 'p0').best.cards.length, 2);
  driveUntil(s, inRound(2));
  const best = view(s, 'p1').best, own = view(s, 'p1').players[1].pocket;
  assert.equal(best.cards.length, 5);
  assert.deepEqual(best.score, evaluateHand(own, view(s, 'p1').board).score);
});

const product = (...lists) => lists.reduce((rows, list) => rows.flatMap(row => list.map(item => [...row, item])), [[]]);
const optionsOf = key => SETTINGS.find(setting => setting.key === key).options.map(option => option[0]);
for (let count = 3; count <= 10; count++) test(`random full games at ${count} players end under every allowed combination of mode, dealer and poker variant`, () => {
  let played = 0, refused = 0;
  product(optionsOf('mode'), optionsOf('dealer'), optionsOf('poker')).forEach(([mode, dealer, poker], n) => {
    const random = seeded(count * 1009 + n * 31 + 7), flip = () => random() < 0.5;
    const config = {morePlayers: count > 6, mode, dealer, poker, jokers: flip(), tools: flip(), vaults: flip(), stackOrder: pick(optionsOf('stackOrder'), random), exitVariant: pick(optionsOf('exitVariant'), random)};
    const label = `${count} players ${JSON.stringify(config)}`;
    const s = lobby(count);
    try { act(s, 'p0', {type: 'configure', config}); act(s, 'p0', {type: 'start'}, random); }
    catch (error) {
      assert.match(error.message, /Dealer|deck has 52/, label);
      assert.equal(s.phase, 'lobby');
      refused++;
      return;
    }
    const bot = {random, noisy: true, succeed: s => (s.heist * 7 + n) % 5 < 3};
    for (let steps = 0; s.phase !== 'over'; steps++) {
      assert(steps < 20000, `the game never ended: ${label}`);
      try { step(s, bot); } catch (error) { error.message += ` (${label}, phase ${s.phase}, heist ${s.heist}, round ${s.round})`; throw error; }
      if (steps % 9 === 0) {
        const watcher = pick(s.players, random);
        assert(s.players.some(p => p.id === view(s, watcher.id).waitingOn), label);
      }
    }
    assert(['gang', 'alarms'].includes(view(s, 'p0').winner), label);
    const goal = config.vaults ? 5 : 3, limit = mode === 'masterThief' ? 2 : 3;
    assert(s.gold === goal || s.alarms === limit, label);
    played++;
  });
  assert.equal(played + refused, 80);
  assert(played >= 20, `only ${played} games ran at ${count} players`);
});
