import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, getLegalActions, getPlayerView, assertInvariants, BASE_CHARTER } from '../src/engine.js';
import { orientations } from '../src/patterns.js';
import { CARDS, BUILDINGS, MONUMENTS } from '../src/content.js';

const GAMES = Number(process.env.TT_RANDOM_GAMES ?? 200);
const MAX_ACTIONS = 5000;
const seen = new Map();
const tally = key => seen.set(key, (seen.get(key) ?? 0) + 1);

function lcg(seed) {
  let n = seed >>> 0;
  return () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 4294967296; };
}

// A pattern this player is working towards: one orientation of a buildable card, anchored where it still fits.
function chooseTarget(s, id, pick) {
  const p = s.players[id];
  const supply = s.supply.map(c => CARDS[c]);
  const monument = p.monument && !p.monumentBuilt ? CARDS[p.monument] : null;
  for (let tries = 0; tries < 40; tries++) {
    const cells = pick(orientations(monument && tries % 2 === 0 ? monument : pick(supply)));
    const dr = pick([0, 1, 2, 3]), dc = pick([0, 1, 2, 3]);
    const at = cells.map(({ r, c, res }) => ({ r: r + dr, c: c + dc, res }));
    if (at.every(({ r, c, res }) => r < 4 && c < 4 && (p.grid[r][c] === null || p.grid[r][c].cube === res))) return at;
  }
  return null;
}
const stillFits = (p, target) => target?.every(({ r, c, res }) => p.grid[r][c] === null || p.grid[r][c].cube === res);

// Picks a legal action. The uniform policy picks any. The builder policy steers towards a pattern so that
// large buildings and monuments get built, but still only picks from the legal list.
function choose(s, id, legal, policy, targets, pick, rnd) {
  if (policy === 'uniform') return pick(legal);
  // Decisions opened by a card: take the card's offer rather than skip it, so its effect gets played.
  const offer = legal.filter(a => !/Skip$/.test(a.type) && !['name', 'place', 'build', 'done', 'finishTown'].includes(a.type));
  if (offer.length && legal.every(a => !['place', 'build', 'name'].includes(a.type)) && rnd() < 0.85) return pick(offer);
  const takes = legal.filter(a => a.type === 'oddityTake');
  if (takes.length && rnd() < 0.5) return pick(takes);
  const p = s.players[id];
  if (!stillFits(p, targets.get(id))) targets.set(id, chooseTarget(s, id, pick));
  const target = targets.get(id) ?? [];
  const needed = target.filter(({ r, c }) => p.grid[r][c] === null);
  const key = cells => cells.map(([r, c]) => r * 4 + c).sort((x, y) => x - y).join();
  const builds = legal.filter(a => a.type === 'build');
  const onTarget = builds.filter(a => key(a.cells) === key(target.map(({ r, c }) => [r, c])));
  if (onTarget.length) { targets.delete(id); return pick(onTarget); }
  // Building more than once a round earns coins, which the coin cards need.
  if (builds.length && rnd() < (p.built ? 0.6 : 0.3)) { targets.delete(id); return pick(builds); }
  const named = legal.filter(a => a.type === 'name' && needed.some(n => n.res === a.resource));
  if (named.length) return pick(named);
  const places = legal.filter(a => a.type === 'place' && a.cell);
  const placing = places.filter(a => needed.some(n => n.r === a.cell[0] && n.c === a.cell[1] && n.res === (a.resource ?? a.card ?? s.named)));
  if (placing.length && rnd() < 0.9) return pick(placing);
  const elsewhere = places.filter(a => !a.via && !target.some(n => n.r === a.cell[0] && n.c === a.cell[1]));
  if (elsewhere.length && rnd() < 0.8) return pick(elsewhere);
  const rest = legal.filter(a => a.type !== 'done');
  return rest.length && rnd() < 0.7 ? pick(rest) : pick(legal);
}

function record(s, action, legal) {
  tally(action.type);
  if (action.via) tally(`via:${action.via}`);
  if (action.type === 'build') {
    tally(`build:${action.building}`);
    if (!action.cells.some(([r, c]) => r === action.at[0] && c === action.at[1])) tally('shed placed away from its cubes');
  }
  if (action.type === 'name' && legal.filter(a => a.type === 'name').length < 5) tally('bank blocks naming');
  if (action.type === 'grovePlace' || action.type === 'masonsPlace' || action.type === 'opaleyePlace' || action.type === 'prismBuild') tally(`build:${action.building ?? 'opaleye'}`);
  const fortSkipped = o => o !== s.masterBuilder && s.players[o].status === 'active' && s.players[o].monumentBuilt && s.players[o].monument === 'fort_ironweed';
  if (s.phase === 'name' && s.order.some(fortSkipped)) tally('fort owner skipped');
}

// One full game of random legal actions. Returns the final state.
function playRandom(options, rnd, policy) {
  let s = createGame(options);
  const pick = list => list[Math.floor(rnd() * list.length)];
  const targets = new Map();
  for (let steps = 0; s.phase !== 'ended'; steps++) {
    assert.ok(steps < MAX_ACTIONS, 'game ended');
    const movers = s.order.map(id => [id, getLegalActions(s, id)]).filter(([, legal]) => legal.length);
    assert.ok(movers.length > 0, 'someone can act');
    if (steps % 5 === 0) {
      const viewer = pick(s.order);
      const viewerLegal = movers.find(([m]) => m === viewer)?.[1] ?? [];
      assert.equal(getPlayerView(s, viewer).pending !== null, viewerLegal.length > 0, `${viewer} has a pending decision exactly when it has legal actions`);
    }
    const [id, legal] = pick(movers);
    // The hoarder builds like the builder but never spends coins on resources, so the cards that cost coins get played.
    const kept = policy === 'hoarder' ? legal.filter(a => a.via !== 'coin') : legal;
    const builds = kept.filter(a => a.type === 'build');
    const action = policy === 'hoarder' && builds.length && rnd() < 0.8 ? pick(builds) : choose(s, id, kept.length ? kept : legal, policy === 'hoarder' ? 'builder' : policy, targets, pick, rnd);
    s = applyAction(s, id, action);
    assertInvariants(s);
    record(s, action, legal);
  }
  for (const id of s.order) {
    assert.equal(s.players[id].status, 'complete');
    assert.deepEqual(getLegalActions(s, id), []);
    assert.ok(Number.isInteger(s.result.scores[id].total));
  }
  assert.ok(s.result.winners.length >= 1 && s.result.winners.every(w => s.result.ranking.includes(w)));
  return s;
}

for (const charter of ['base', 'random']) for (const fortune of [false, true]) {
  for (const monuments of [false, true]) {
    test(`${GAMES} random full games, ${charter} charter, fortune ${fortune ? 'on' : 'off'}, monuments ${monuments ? 'on' : 'off'}, 1 to 6 players`, () => {
      const rnd = lcg(1000 + (charter === 'base' ? 4 : 0) + (fortune ? 2 : 0) + (monuments ? 1 : 0));
      for (let game = 0; game < GAMES; game++) {
        const n = 1 + (game % 6);
        const variant = n === 1 ? 'solo' : rnd() < 0.2 ? 'townHall' : 'standard';
        const options = {
          players: ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n), seed: Math.floor(rnd() * 2 ** 31),
          variant, fortune, monuments, cavern: rnd() < 0.3, ...(charter === 'base' ? { buildings: BASE_CHARTER } : {}),
        };
        const policy = ['uniform', 'builder', 'hoarder'][Math.floor(game / 6) % 3];
        try { playRandom(options, rnd, policy); } catch (e) { e.message += ` (${policy} policy, options ${JSON.stringify(options)})`; throw e; }
      }
    });
  }
}

test('random games exercised every action, placement route and special building', { skip: GAMES < 200 && 'needs the full game count' }, () => {
  const expected = [
    'keepMonument', 'name', 'place', 'build', 'done', 'finishTown', 'guildReplace', 'guildSkip', 'grovePlace',
    'via:coin', 'via:factory', 'via:warehouse', 'via:cavern', 'via:oddity', 'via:museum', 'via:bondmaker',
    'oddityTake', 'opaleyePick', 'opaleyePlace', 'petalMark', 'masonsSpend', 'prismBuild', 'cathedralSwap', 'semaphorePlace',
    // Coins are scarce in random play, so choices that need 2 or more coins are rare here. cards.test.js drives each directly.
    ...BUILDINGS.map(b => `build:${b.id}`), ...MONUMENTS.filter(m => m.id !== 'estival_festival').map(m => `build:${m.id}`),
    'shed placed away from its cubes', 'bank blocks naming', 'fort owner skipped',
  ];
  const missing = expected.filter(key => !seen.has(key));
  assert.deepEqual(missing, []);
});
