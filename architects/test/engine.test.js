import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, getPlayerView, scoreGame, assertInvariants } from '../src/engine.js';
import { CATHEDRAL, GUILD_ROWS, PROFILES, VIRTUE_POINTS } from '../src/content.js';
const emptyBuilding = id => ({ id, cost: {}, skills: [], virtue: 0, points: 0, effects: [], endEffects: [] });
const emptyApprentice = id => ({ id, skills: [], virtue: 0, modifiers: {}, trades: [], triggers: {} });
function pack() { return { scenario: true, buildings: Array.from({ length: 40 }, (_, i) => emptyBuilding(`b${i}`)), apprentices: Array.from({ length: 12 }, (_, i) => emptyApprentice(`a${i}`)), markets: Array.from({ length: 10 }, (_, i) => ({ id: `m${i}`, small: { marble: 1, stone: 1 }, large: { gold: 1, stone: 1, wood: 2 } })), rewards: Array.from({ length: 11 }, (_, i) => ({ id: `r${i}`, effects: [{ kind: 'gain', resources: { gold: 1 } }, { kind: 'virtue', amount: 1 }] })) }; }
function setup(ids = ['A', 'B'], options = {}) { let s = createGame(ids, { pack: pack(), startingPlayer: ids[0], ...options }); while (s.phase === 'draft') for (const p of s.players) s = applyAction(s, p.id, { type: 'draft', cardId: s.draftHands[p.id][0] }); return s; }
const turn = (s, action) => applyAction(s, s.players[s.currentPlayer].id, action);
const wait = s => turn(s, { type: 'place', location: 'forest' });
function at(s, id, location, n) { const p = s.players.find(p => p.id === id); p.available -= n; s.board[location][id] += n; }
function cardInHand(s, player, id) { for (const q of s.players) q.hand = q.hand.filter(x => x !== id); s.buildingDeck = s.buildingDeck.filter(x => x !== id); player.hand.push(id); }
function hired(s, p, card) { const old = s.pack.apprentices.findIndex(x => x.id === card.id); s.pack.apprentices[old] = card; s.apprenticeDeck = s.apprenticeDeck.filter(x => x !== card.id); for (const row of s.display) { const i = row.findIndex(x => x.id === card.id); if (i >= 0) row.splice(i, 1); } p.apprentices.push(card.id); }

test('standard creation refuses absent and incomplete face data', () => {
  assert.throws(() => createGame(['A', 'B']), /Missing content pack/);
  const p = pack(); delete p.scenario; p.buildings.pop(); assert.throws(() => createGame(['A', 'B'], { pack: p }), /40 verified card faces/);
  const bad = pack(); bad.buildings[0].effects = [{ kind: 'influence', amount: 1 }]; assert.throws(() => createGame(['A', 'B'], { pack: bad }), /Unsupported effect influence/);
  assert.throws(() => createGame(['A', 'B'], { pack: pack(), profiles: { A: 'louis' } }), /Unsupported profile/);
});
test('deterministic setup and three-round draft keep three and recycle leftovers', () => {
  const s = setup(); assert.deepEqual(s, setup()); assert.equal(s.phase, 'play'); assert.equal(s.players[0].hand.length, 3); assert.equal(s.buildingDeck.length, 34); assert.equal(s.players[0].resources.silver, 3); assert.equal(s.players[1].resources.silver, 4); assert.equal(s.smallMarket.length, 10); assert.equal(s.largeMarket.length, 0); assert.equal(s.rewardDeck.length, 5);
});
test('draft passes remaining cards to the left and rejects repeat choices', () => {
  let s = createGame(['A', 'B', 'C'], { pack: pack(), startingPlayer: 'A' }); const original = [...s.draftHands.A]; s = applyAction(s, 'A', { type: 'draft', cardId: original[0] }); assert.throws(() => applyAction(s, 'A', { type: 'draft', cardId: original[1] }), /Already selected/); s = applyAction(s, 'B', { type: 'draft', cardId: s.draftHands.B[0] }); s = applyAction(s, 'C', { type: 'draft', cardId: s.draftHands.C[0] }); assert.deepEqual(s.draftHands.B, original.slice(1));
});
test('investment counts own workers including new placement', () => {
  let s = setup(); s = wait(s); s = wait(s); s = wait(s); assert.equal(s.players[0].resources.wood, 3); assert.equal(s.players[1].resources.wood, 1); assertInvariants(s);
});
test('mines choose clay or floor-half gold and reject first-worker gold atomically', () => {
  let s = setup(); const before = structuredClone(s); assert.throws(() => turn(s, { type: 'place', location: 'mines', resource: 'gold' }), /Two workers/); assert.deepEqual(s, before); s = turn(s, { type: 'place', location: 'mines', resource: 'clay' }); s = wait(s); s = turn(s, { type: 'place', location: 'mines', resource: 'gold' }); assert.equal(s.players[0].resources.clay, 2); assert.equal(s.players[0].resources.gold, 1);
});
test('silversmith and workshop worker formulas', () => {
  let s = setup(); s = turn(s, { type: 'place', location: 'silversmith' }); assert.equal(s.players[0].resources.silver, 5); s = wait(s); s = turn(s, { type: 'place', location: 'workshop', mode: 'plans' }); assert.equal(s.players[0].hand.length, 4); s = wait(s); s = turn(s, { type: 'place', location: 'workshop', mode: 'plans' }); assert.equal(s.players[0].hand.length, 6);
});
test('workshop hiring taxes and skips left-most cards in selected row only', () => {
  let s = setup(); s.players[0].resources.silver = 10; const skipped = s.display[1][0].id; const taken = s.display[1][2].id; s = turn(s, { type: 'place', location: 'workshop', mode: 'hire', row: 1, column: 2 }); assert.equal(s.players[0].resources.silver, 4); assert.equal(s.tax, 6); assert.ok(s.players[0].apprentices.includes(taken)); assert.equal(s.display[1].find(x => x.id === skipped).silver, 1); assert.equal(s.display[1][1].silver, 1); assert.ok(s.display[0].every(x => x.silver === 0));
});
test('low virtue tax exemption keeps normal Silver cost', () => {
  let s = setup(); s.players[0].virtue = 1; s.players[0].resources.silver = 2; s = turn(s, { type: 'place', location: 'workshop', mode: 'hire', row: 0, column: 0 }); assert.equal(s.players[0].resources.silver, 0); assert.equal(s.tax, 4);
});
test('resource trades can repeat and cannot exceed worker action allowance', () => {
  let s = setup(); at(s, 'A', 'storehouse', 1); s.players[0].resources.wood = 4; s.players[0].resources.stone = 1; s = turn(s, { type: 'place', location: 'storehouse', actions: [{ type: 'virtue', payment: { wood: 2 } }, { type: 'marble', payment: { wood: 2, stone: 1 } }] }); assert.equal(s.players[0].virtue, 8); assert.equal(s.players[0].resources.marble, 1); assert.throws(() => turn(s, { type: 'place', location: 'storehouse', actions: [{ type: 'virtue', payment: {} }, { type: 'virtue', payment: {} }] }), /Too many/);
});
test('capture own group returns workers and opposing group remains held', () => {
  let s = setup(); at(s, 'A', 'town-centre', 1); at(s, 'B', 'forest', 3); s.players[0].resources.silver = 10; s = turn(s, { type: 'place', location: 'town-centre', captures: [{ location: 'forest', playerId: 'B' }, { location: 'town-centre', playerId: 'A' }] }); assert.equal(s.players[0].captured.B, 3); assert.equal(s.players[0].available, 20); assert.equal(s.tax, 5); assert.equal(s.players[0].resources.silver, 8); assertInvariants(s);
});
test('4-player captures must remain in one location', () => {
  let s = setup(['A', 'B', 'C', 'D']); at(s, 'A', 'town-centre', 1); at(s, 'B', 'forest', 1); at(s, 'C', 'quarry', 1); assert.throws(() => turn(s, { type: 'place', location: 'town-centre', captures: [{ location: 'forest', playerId: 'B' }, { location: 'quarry', playerId: 'C' }] }), /location limit/);
});
test('Guardhouse can imprison then release and pay debt in chosen order', () => {
  let s = setup(); at(s, 'A', 'guardhouse', 2); s.players[1].available -= 3; s.players[0].captured.B = 3; s.players[0].available -= 2; s.players[0].prison = 2; s.players[0].unpaidDebts = 1; s.players[0].resources.silver = 3;
  s = turn(s, { type: 'place', location: 'guardhouse', actions: [{ type: 'imprison' }, { type: 'release-prison' }, { type: 'pay-debt' }] }); assert.equal(s.players[1].prison, 3); assert.equal(s.players[0].prison, 0); assert.equal(s.players[0].paidDebts, 1); assert.equal(s.players[0].virtue, 8); assert.equal(s.tax, 7); assert.equal(s.players[0].resources.silver, 0);
});
test('captured workers can be released by debt with virtue-underflow debt', () => {
  let s = setup(); s.players[0].available -= 2; s.players[1].captured.A = 2; s.players[0].virtue = 0; s = turn(s, { type: 'place', location: 'guardhouse', actions: [{ type: 'release-captured', method: 'debt' }] }); assert.equal(s.players[0].unpaidDebts, 2); assert.equal(s.players[0].available, 19); assert.equal(s.players[1].captured.A, 0);
});
test('Tax Stand requires coins and virtue loss becomes debt below zero', () => {
  let s = setup(); s.players[0].virtue = 1; s = turn(s, { type: 'place', location: 'tax-stand' }); assert.equal(s.players[0].resources.silver, 7); assert.equal(s.players[0].virtue, 0); assert.equal(s.players[0].unpaidDebts, 1); assert.throws(() => turn(s, { type: 'place', location: 'tax-stand' }), /No Tax/);
});
test('first large market uses board-printed bundle and all market cards begin on left', () => {
  let s = setup(); s = turn(s, { type: 'place', location: 'black-market', slot: 2 }); assert.equal(s.players[0].resources.marble, 2); assert.equal(s.players[0].resources.stone, 1); assert.equal(s.players[0].resources.wood, 1); assert.equal(s.players[0].virtue, 6); assert.equal(s.smallMarket.length, 10);
});
test('market reset moves workers then Gatekeeper release before prison penalties', () => {
  let s = setup(); const gate = emptyApprentice('a0'); gate.triggers.reset = [{ kind: 'release-prison', amount: 2, optional: true }]; hired(s, s.players[0], gate); s.marketWorkers = ['A', null, 'A']; s.players[0].available -= 2; s.players[1].resources.silver = 20; s.currentPlayer = 1; const apprenticeId = s.display[0][0].id; s = turn(s, { type: 'place', location: 'black-market', slot: 1, mode: 'hire', row: 0, column: 0 }); assert.equal(s.phase, 'reset'); s = turn(s, { type: 'resolve-reset', choices: [2] }); s = turn(s, { type: 'resolve-reset' }); assert.ok(s.players[1].apprentices.includes(apprenticeId)); assert.equal(s.players[0].prison, 0); assert.equal(s.players[1].prison, 1); assert.equal(s.players[1].unpaidDebts, 1); assert.deepEqual(s.marketWorkers, [null, null, null]); assert.equal(s.smallMarket.length, 9); assert.equal(s.largeMarket.length, 1);
});
test('middle market plans privately reveal five before choosing one', () => {
  let s = setup(); s = turn(s, { type: 'place', location: 'black-market', slot: 1, mode: 'plans' }); assert.equal(s.phase, 'market-choice'); const own = getPlayerView(s, 'A'); const other = getPlayerView(s, 'B'); assert.equal(own.pendingMarket.cards.length, 5); assert.deepEqual(other.pendingMarket.cards, { count: 5 }); s = turn(s, { type: 'choose-market-plan', cardId: own.pendingMarket.cards[2] }); assert.equal(s.phase, 'play'); assert.equal(s.players[0].hand.length, 4); assert.equal(s.buildingDeck.length, 33);
});
test('virtue blocks markets and cathedral at their exact boundaries', () => {
  let s = setup(); s.players[0].virtue = 10; assert.throws(() => turn(s, { type: 'place', location: 'black-market', slot: 0 }), /Virtue blocks/); s.players[0].virtue = 4; s.players[0].resources.gold = 1; assert.throws(() => turn(s, { type: 'place', location: 'guildhall', mode: 'cathedral', discardId: s.players[0].hand[0] }), /Virtue too low/);
});
test('construct Well using supplied printed cost and effect', () => {
  let s = setup(); const p = s.players[0]; const c = s.pack.buildings[0]; c.cost = { wood: 2, stone: 2 }; c.points = 3; c.effects = [{ kind: 'gain', resources: { clay: 4 } }]; cardInHand(s, p, c.id); p.resources.wood = 2; p.resources.stone = 2; s = turn(s, { type: 'place', location: 'guildhall', mode: 'build', cardId: c.id }); assert.equal(s.players[0].resources.clay, 4); assert.equal(scoreGame(s).A.buildings, 3); assert.equal(s.guildhall.length, 1); assert.equal(s.players[0].available, 19);
});
test('building skill checks retain apprentice and reject missing skill', () => {
  let s = setup(); const c = s.pack.buildings.find(c => c.id === s.players[0].hand[0]); c.skills = ['masonry']; assert.throws(() => turn(s, { type: 'place', location: 'guildhall', mode: 'build', cardId: c.id }), /Missing apprentice/); const a = emptyApprentice('a0'); a.skills = ['masonry']; hired(s, s.players[0], a); s = turn(s, { type: 'place', location: 'guildhall', mode: 'build', cardId: c.id }); assert.deepEqual(s.players[0].apprentices, ['a0']);
});
test('cathedral costs, level capacity, reward exhaustion, and Frederick card exception', () => {
  let s = setup(); s.players[0].resources.gold = 1; s = turn(s, { type: 'place', location: 'guildhall', mode: 'cathedral', discardId: s.players[0].hand[0] }); assert.equal(s.players[0].cathedral, 1); assert.equal(s.players[0].resources.gold, 1); assert.equal(s.players[0].virtue, 8); assert.equal(s.players[0].hand.length, 2);
  let f = setup(['A', 'B'], { profiles: { A: 'frederick' } }); f.players[0].resources.gold = 1; f.rewardDeck = []; const hand = [...f.players[0].hand]; f = turn(f, { type: 'place', location: 'guildhall', mode: 'cathedral' }); assert.deepEqual(f.players[0].hand, hand); assert.equal(f.players[0].virtue, 8);
  let full = setup(['A', 'B', 'C', 'D', 'E']); full.players[0].cathedral = 4; full.players[1].cathedral = 5; full.players[0].resources.gold = 2; full.players[0].resources.marble = 2; assert.throws(() => turn(full, { type: 'place', location: 'guildhall', mode: 'cathedral', discardId: full.players[0].hand[0] }), /level full/);
});
test('Therese pays Gold as Marble and vice versa without changing total cost', () => {
  let s = setup(['A', 'B'], { profiles: { A: 'therese' } }); s.players[0].resources.marble = 1; s = turn(s, { type: 'place', location: 'guildhall', mode: 'cathedral', discardId: s.players[0].hand[0], payment: { marble: 1 } }); assert.equal(s.players[0].cathedral, 1); assert.equal(s.players[0].resources.marble, 0);
});
test('no-worker fallback retrieves one open worker and consumes whole turn', () => {
  let s = setup(); at(s, 'A', 'forest', 20); s = turn(s, { type: 'retrieve', location: 'forest' }); assert.equal(s.players[0].available, 1); assert.equal(s.board.forest.A, 19); assert.equal(s.players[0].resources.wood, 0); assert.equal(s.currentPlayer, 1);
});
test('end-of-turn hand limit waits for an exact discard', () => {
  let s = setup(); at(s, 'A', 'workshop', 4); s = turn(s, { type: 'place', location: 'workshop', mode: 'plans' }); assert.equal(s.players[0].hand.length, 6); s = wait(s); s = turn(s, { type: 'place', location: 'workshop', mode: 'plans' }); assert.equal(s.phase, 'discard'); assert.throws(() => turn(s, { type: 'discard', cardIds: [] }), /exactly/); s = turn(s, { type: 'discard', cardIds: s.players[0].hand.slice(0, 4) }); assert.equal(s.players[0].hand.length, 6); assert.equal(s.currentPlayer, 1);
});
test('last Guildhall worker grants exactly one final turn to everyone including triggerer', () => {
  let s = setup(); s.guildhall = Array(12).fill('A'); s.players[0].available -= 12; s = turn(s, { type: 'place', location: 'guildhall', mode: 'build', cardId: s.players[0].hand[0] }); assert.equal(s.finalTurns, 2); assert.equal(s.phase, 'play'); s = wait(s); assert.equal(s.finalTurns, 1); s = turn(s, { type: 'place', location: 'guildhall', mode: 'build', cardId: s.players[0].hand[0] }); assert.equal(s.guildhall.length, 14); assert.equal(s.phase, 'endgame'); s = turn(s, { type: 'resolve-endgame' }); s = turn(s, { type: 'resolve-endgame' }); assert.equal(s.phase, 'finished'); assert.ok(s.winners.length); assert.throws(() => wait(s), /Game finished/);
});
test('endgame virtue overflow destroys debt without pay-debt rewards', () => {
  let s = setup(); s.phase = 'endgame'; s.players[0].virtue = 14; s.players[0].unpaidDebts = 2; const c = s.pack.buildings[0]; c.endEffects = [{ kind: 'virtue', amount: 2 }]; cardInHand(s, s.players[0], c.id); s.players[0].hand.pop(); s.players[0].buildings.push(c.id); s = turn(s, { type: 'resolve-endgame', overflowDebtPolicy: 'maximum' }); assert.equal(s.players[0].unpaidDebts, 0); assert.equal(s.players[0].paidDebts, 0); assert.equal(s.players[0].virtue, 14);
});
test('final scoring matches rulebook red example38 including rounding', () => {
  let s = setup(); const p = s.players[0]; p.virtue = 12; p.cathedral = 3; p.unpaidDebts = 2; p.resources.gold = 2; p.resources.marble = 1; p.resources.silver = 6; p.available -= 3; p.prison = 3; p.bonusPoints = 30; assert.equal(scoreGame(s).A.total, 38);
});
test('private views hide decks and other hands without mutating state', () => {
  const s = setup(); const v = getPlayerView(s, 'A'); assert.deepEqual(v.players[1].hand, { count: 3 }); assert.equal(v.players[0].hand.length, 3); assert.deepEqual(v.buildingDeck, { count: 34 }); assert.equal(v.rng, undefined); assert.equal(v.pack, undefined); v.players[0].virtue = 0; assert.equal(s.players[0].virtue, 7);
});
test('published mechanical tables match visually inspected board values', () => { assert.deepEqual(Object.values(GUILD_ROWS).map(x => x.reduce((a, b) => a + b)), [13, 16, 20, 24]); assert.deepEqual(CATHEDRAL.map(x => x.points), [2, 4, 7, 12, 20]); assert.deepEqual(CATHEDRAL.map(x => x.capacity), [5, 4, 3, 2, 1]); assert.equal(VIRTUE_POINTS[0], -9); assert.equal(VIRTUE_POINTS[13], 5); assert.equal(Object.keys(PROFILES).length, 10); });

test('reset permits declining optional releases and preserves literal all-zero-prison debt convention', () => {
  let s = setup(['A', 'B'], { profiles: { A: 'fara' } }); s.guildhall = Array(7).fill('A'); s.players[0].available -= 7; s = turn(s, { type: 'place', location: 'guildhall', mode: 'build', cardId: s.players[0].hand[0] }); assert.equal(s.phase, 'reset'); s = turn(s, { type: 'resolve-reset', faraRelease: 0 }); s = turn(s, { type: 'resolve-reset' }); assert.equal(s.players[0].prison, 2); assert.equal(s.players[0].unpaidDebts, 1);
  let z = setup(); z.guildhall = Array(7).fill('A'); z.players[0].available -= 7; z = turn(z, { type: 'place', location: 'guildhall', mode: 'build', cardId: z.players[0].hand[0] }); z = turn(z, { type: 'resolve-reset' }); z = turn(z, { type: 'resolve-reset' }); assert.equal(z.players[0].unpaidDebts, 1); assert.equal(z.players[1].unpaidDebts, 1);
});
test('unresolved market exhaustion rejects the triggering command atomically', () => {
  const s = setup(); s.guildhall = Array(7).fill('A'); s.players[0].available -= 7; s.largeMarket.push(...s.smallMarket.splice(1)); const before = structuredClone(s); assert.throws(() => turn(s, { type: 'place', location: 'guildhall', mode: 'build', cardId: s.players[0].hand[0] }), /Market exhaustion timing is unresolved/); assert.deepEqual(s, before);
});

test('virtue overflow debt destruction is optional and can be declined', () => {
  let s = setup(); s.phase = 'endgame'; s.players[0].virtue = 14; s.players[0].unpaidDebts = 2; const c = s.pack.buildings[0]; c.endEffects = [{ kind: 'virtue', amount: 2 }]; cardInHand(s, s.players[0], c.id); s.players[0].hand.pop(); s.players[0].buildings.push(c.id); s = turn(s, { type: 'resolve-endgame' }); assert.equal(s.players[0].unpaidDebts, 2);
});
test('a player may discard hired apprentices even outside their turn', () => {
  let s = setup(); hired(s, s.players[1], emptyApprentice('a0')); s = applyAction(s, 'B', { type: 'discard-apprentices', cardIds: ['a0'] }); assert.equal(s.currentPlayer, 0); assert.equal(s.players[1].apprentices.length, 0); assert.equal(s.apprenticeDeck.at(-1), 'a0');
});

test('legal scenarios run from setup through final scoring for every supported player count', () => {
  for (let count = 2; count <= 5; count++) {
    let s = setup(Array.from({ length: count }, (_, i) => `P${i}`)); let commands = 0;
    while (s.phase !== 'finished') {
      assert.ok(commands++ < 200, 'Scenario must terminate');
      const p = s.players[s.currentPlayer];
      if (s.phase === 'reset') s = turn(s, { type: 'resolve-reset' });
      else if (s.phase === 'endgame') s = turn(s, { type: 'resolve-endgame' });
      else if (s.phase === 'discard') s = turn(s, { type: 'discard', cardIds: p.hand.slice(6) });
      else if (p.hand.length) s = turn(s, { type: 'place', location: 'guildhall', mode: 'build', cardId: p.hand[0] });
      else s = turn(s, { type: 'place', location: 'workshop', mode: 'plans' });
      assertInvariants(s);
    }
    assert.equal(s.finalTurns, 0); assert.equal(s.endgameResolved.length, count); assert.equal(Object.keys(s.scores).length, count); assert.ok(s.guildhall.length >= GUILD_ROWS[count].reduce((a, b) => a + b));
  }
});

test('Therese treats Gold as Marble for apprentice triggers and scoring metrics', () => {
  let s = setup(['A', 'B'], { profiles: { A: 'therese' } }); const artist = emptyApprentice('a0'); artist.triggers['gain-marble'] = [{ kind: 'gain', resources: { silver: 1 } }]; hired(s, s.players[0], artist); at(s, 'A', 'mines', 1); const before = s.players[0].resources.silver; s = turn(s, { type: 'place', location: 'mines', resource: 'gold' }); assert.equal(s.players[0].resources.silver, before + 1);
  s.phase = 'endgame'; s.currentPlayer = 0; s.players[0].resources.gold = 1; s.players[0].resources.marble = 3; const c = s.pack.buildings[0]; c.endEffects = [{ kind: 'score', metric: 'gold', divisor: 2 }]; cardInHand(s, s.players[0], c.id); s.players[0].hand.pop(); s.players[0].buildings.push(c.id); s = turn(s, { type: 'resolve-endgame' }); assert.equal(s.players[0].bonusPoints, 2);
});

test('unsupported setup options and unsafe player IDs fail explicitly', () => {
  assert.throws(() => createGame(['A', 'B'], { pack: pack(), expansions: ['artisans'] }), /Unsupported option expansions/);
  for (const id of ['__proto__', 'constructor', 'prototype', 'bad id']) assert.throws(() => createGame([id, 'B'], { pack: pack() }), /unique player IDs/);
});

test('Trading Post combines wood, stone, and clay before dividing', () => {
  let s = setup(); s.phase = 'endgame'; const p = s.players[0]; p.resources.wood = 3; p.resources.stone = 2; p.resources.clay = 3; const c = s.pack.buildings[0]; c.endEffects = [{ kind: 'virtue-metric', metric: 'basic-resources', divisor: 4 }]; cardInHand(s, p, c.id); p.hand.pop(); p.buildings.push(c.id); s = turn(s, { type: 'resolve-endgame' }); assert.equal(s.players[0].virtue, 9);
});
test('skill-set metrics count a Labourer with all three skills as one full set', () => {
  let s = setup(); s.phase = 'endgame'; const a = emptyApprentice('a0'); a.skills = ['carpentry', 'tiling', 'masonry']; hired(s, s.players[0], a); const c = s.pack.buildings[0]; c.endEffects = [{ kind: 'score', metric: 'skill-sets', divisor: 1, multiplier: 2 }]; cardInHand(s, s.players[0], c.id); s.players[0].hand.pop(); s.players[0].buildings.push(c.id); s = turn(s, { type: 'resolve-endgame' }); assert.equal(s.players[0].bonusPoints, 2);
});
test('all-player effects respect each target condition and own overflow preference', () => {
  let s = setup(); s.players[0].virtue = 14; s.players[1].virtue = 14; s.players[0].unpaidDebts = 1; s.players[1].unpaidDebts = 1; s.players[0].available -= 3; s.players[0].prison = 3; const c = s.pack.buildings.find(c => c.id === s.players[0].hand[0]); c.effects = [{ kind: 'virtue', amount: 1, target: 'all' }, { kind: 'gain', resources: { silver: 3 }, target: 'all' }, { kind: 'release-prison', amount: 20, target: 'all' }]; s = turn(s, { type: 'place', location: 'guildhall', mode: 'build', cardId: c.id, overflowDebtPolicy: 'maximum' }); assert.equal(s.players[0].unpaidDebts, 0); assert.equal(s.players[1].unpaidDebts, 1); assert.equal(s.players[0].prison, 0); assert.equal(s.players[1].resources.silver, 7);
  s = applyAction(s, 'A', { type: 'set-overflow-policy', policy: 'maximum' }); assert.equal(s.players[0].overflowDebtPolicy, 'maximum');
  const c2 = s.pack.buildings.find(c => c.id === s.players[1].hand[0]); c2.effects = [{ kind: 'virtue', amount: -1, target: 'all', condition: 'prison-at-least-three' }]; s.players[0].available -= 3; s.players[0].prison = 3; s = turn(s, { type: 'place', location: 'guildhall', mode: 'build', cardId: c2.id }); assert.equal(s.players[0].virtue, 13); assert.equal(s.players[1].virtue, 14);
});
test('choice branches and fixed extra open-location placements use real workers and normal actions', () => {
  let s = setup(); const c = s.pack.buildings.find(c => c.id === s.players[0].hand[0]); c.effects = [{ kind: 'choice', options: [[{ kind: 'gain', resources: { clay: 2 } }], [{ kind: 'place', location: 'mines' }]] }]; s = turn(s, { type: 'place', location: 'guildhall', mode: 'build', cardId: c.id, choices: [1, { location: 'mines', resource: 'clay' }] }); assert.equal(s.players[0].resources.clay, 2); assert.equal(s.players[0].available, 18); assert.equal(s.guildhall.length, 1); assert.equal(s.board.mines.A, 1); assertInvariants(s);
});
