import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, applyAction, expirePhase, newRoom, roomView } from '../src/game/room.mjs';
import { ARENA, RULES, arenaStage, homeSpot, tick } from '../src/game/arena.mjs';

const question = { prompt: 'How many?', answer: 10, unit: 'days', category: 'Test', source: { url: 'https://example.com/' } };
const deps = { getQuestion: () => question, drawQuestions: () => ['a', 'b'], random: () => .5 };

function table({ pvp = true, players = 2, settings = {} } = {}) {
  const room = newRoom('BRWL', 0);
  for (let i = 0; i < players; i += 1) addPlayer(room, { id: 'p' + i, name: 'Player ' + i, auth: 'secret-' + i, color: i }, 0);
  const act = (i, action, now = 0) => applyAction(room, room.players[i], action, now, deps);
  act(0, { type: 'settings', settings: { rounds: 3, guessSeconds: 15, betSeconds: 15, pvp, ...settings } });
  return { room, act, view: (i = 0, now = 0) => roomView(room, room.players[i], deps, new Set(), now) };
}

// Plays the current round up to the moment betting opens and returns the moment its loading stage ends.
function openBetting({ room, act }, guesses = [10, 50], now = room.touchedAt) {
  if (room.phase === 'lobby') act(0, { type: 'start' }, now);
  act(room.players.findIndex((p) => p.id === room.pickerId), { type: 'choose', round: room.round, index: 0 }, now);
  guesses.forEach((value, i) => act(i, { type: 'guess', round: room.round, value }, now));
  expirePhase(room, room.deadline, deps);
  return room.deadline - room.settings.betSeconds * 1_000;
}

const onMat = (room, id) => {
  const mat = room.arena.layout.mats.find((candidate) => candidate.id === id);
  return { x: (mat.x0 + mat.x1) / 2, y: (ARENA.matTop + ARENA.matBottom) / 2 };
};

test('with PVP off a round has no arena and wagers settle exactly as before', () => {
  const game = table({ pvp: false });
  assert.equal(game.view().settings.pvp, false);
  openBetting(game);
  assert.equal(game.room.arena, null);
  assert.equal(game.view().arena, null);
  game.room.players[0].bank = 1_000;
  game.act(0, { type: 'wagers', round: 1, chips: [{ slotId: 'guess-0', extra: 600 }, { slotId: 'guess-1', extra: 300 }] });
  expirePhase(game.room, game.room.deadline, deps);
  assert.deepEqual(game.room.result.results[0],
    { id: 'p0', bank: 1_000 + 700 * 3 - 300 + 300, profit: 2_100, lost: 300, bonus: 300, change: 2_100 });
  assert.equal(game.room.groundChips, undefined);
});

test('the PVP betting timer defaults to 30 seconds and the host can still choose another', () => {
  const game = table({ settings: { betSeconds: undefined } });
  assert.equal(game.room.settings.pvp, true);
  assert.equal(game.room.settings.betSeconds, 30);
  game.act(0, { type: 'settings', settings: { rounds: 3, guessSeconds: 15, betSeconds: 45, pvp: true } });
  assert.equal(game.room.settings.betSeconds, 45);
  assert.throws(() => game.act(0, { type: 'settings', settings: { rounds: 3, guessSeconds: 15, pvp: false } }), /seconds for betting/);
  openBetting(game);
  assert.equal(game.room.deadline, 15_000 + RULES.loadMs + 45_000, 'the betting clock starts after the loading stage');
});

test('PVP betting opens with a 5 second loading stage that the server stores with the arena', () => {
  const game = table();
  const live = openBetting(game);
  const { room } = game;
  assert.equal(RULES.loadMs, 5_000);
  assert.equal(room.arena.liveAt, 15_000 + 5_000);
  assert.equal(live, room.arena.liveAt);
  assert.equal(room.deadline - room.arena.liveAt, room.settings.betSeconds * 1_000);
  assert.equal(arenaStage(room.arena, 15_000), 'loading');
  assert.equal(game.view(0, 15_000).arena.frame.c, 5_000);
  tick(room.arena, { 'p0:1': { dir: { x: 0, y: -1 }, punch: true } }, 0, 16_000);
  assert.equal(room.arena.workers['p0:1'].y, ARENA.spawnY);
  const restored = structuredClone(room);
  assert.equal(arenaStage(restored.arena, 16_000), 'loading');
  assert.equal(arenaStage(restored.arena, live), 'live');
  assert.equal(restored.deadline, room.deadline);
});

test('with PVP off there is no loading stage and the betting clock starts at once', () => {
  const game = table({ pvp: false });
  openBetting(game);
  assert.equal(game.room.deadline, 15_000 + 15_000);
});

test('PVP betting gives each guesser two workers and takes no slider wagers', () => {
  const game = table({ players: 3 });
  openBetting(game, [10, 50]);
  const view = game.view(0, 15_000);
  assert.deepEqual(view.arena.workers.map((worker) => [worker.owner, worker.slot]), [['p0', 1], ['p0', 2], ['p1', 1], ['p1', 2]]);
  assert.equal(view.arena.bays, 3);
  assert.deepEqual(view.arena.mats.map((mat) => mat.id), ['all-too-high', 'guess-0', 'guess-1']);
  assert.ok(view.arena.frame.u.length >= 3 && view.arena.frame.u.length <= 6, 'round(1.5 to 3 power-ups for each of two bettors)');
  assert.ok(!JSON.stringify(view).includes('secret-'));
  assert.throws(() => game.act(0, { type: 'wagers', round: 1, chips: [{ slotId: 'guess-0', extra: 0 }, null] }), /workers place the bets/);
});

test('a worker on the winning mat pays through the normal odds and a worker off the mats spills its chips', () => {
  const game = table();
  const { room } = game;
  room.players[0].bank = 1_000;
  const opened = openBetting(game);
  const { arena } = room;
  tick(arena, { 'p0:1': { load: 600 }, 'p0:2': { load: 300 } }, 0, opened);
  assert.equal(game.view(0, opened).players[0].risk, 900);
  Object.assign(arena.workers['p0:1'], onMat(room, 'guess-0'));
  Object.assign(arena.workers['p1:1'], onMat(room, 'guess-1'));
  tick(arena, {}, 0, opened + 50);
  expirePhase(room, room.deadline, deps);

  assert.equal(room.phase, 'reveal');
  assert.equal(room.result.winningSlotId, 'guess-0');
  assert.deepEqual(room.result.results, [
    { id: 'p0', bank: 1_000 - 900 + 600 + 700 * 3 + 300, profit: 2_100, lost: 0, bonus: 300, change: 2_100, brawl: -300 },
    { id: 'p1', bank: 0, profit: 0, lost: 0, bonus: 0, change: 0, brawl: 0 },
  ]);
  assert.equal(room.players[0].bank, 3_100);
  assert.deepEqual(room.wagers.p0.chips, [{ slotId: 'guess-0', extra: 600 }, null]);
  const home = arena.workers['p0:2'].home;
  assert.deepEqual(room.groundChips.map(({ x, y, chips }) => [x, y, chips]), [[home.x, home.y, 300]]);
  const shown = game.view(1, room.deadline);
  assert.deepEqual(shown.arena.frame.g.map(([, , , chips]) => chips), [300]);
  assert.equal(shown.result.results[0].brawl, -300);
});

test('a losing mat forfeits what the worker carried, including chips it picked up', () => {
  const game = table();
  const { room } = game;
  room.players[0].bank = 500;
  room.players[1].bank = 400;
  const opened = openBetting(game);
  const { arena } = room;
  tick(arena, { 'p0:1': { load: 500 }, 'p1:1': { load: 400 } }, 0, opened);
  Object.assign(arena.workers['p1:1'], { x: 700, y: 450, hits: [opened] });
  Object.assign(arena.workers['p0:2'], { x: 700, y: 420 });
  tick(arena, { 'p0:2': { punch: true } }, 0, opened + 100, () => .25);
  const [pile] = arena.ground;
  assert.equal(pile.chips, 100);
  Object.assign(arena.workers['p0:1'], { x: pile.x, y: pile.y });
  tick(arena, {}, 0, opened + 200);
  assert.equal(arena.workers['p0:1'].chips, 600);
  Object.assign(arena.workers['p0:1'], onMat(room, 'guess-1'));
  Object.assign(arena.workers['p1:1'], onMat(room, 'guess-0'));
  tick(arena, {}, 0, opened + 300);
  expirePhase(room, room.deadline, deps);
  assert.deepEqual(room.result.results.map(({ id, bank, lost, brawl, change }) => ({ id, bank, lost, brawl, change })), [
    { id: 'p0', bank: 300, lost: 600, brawl: 100, change: -200 },
    { id: 'p1', bank: 400 - 100 + 400 * 3, lost: 0, brawl: -100, change: 1_100 },
  ]);
});

test('spilled chips wait on the floor for the next round', () => {
  const game = table();
  const { room } = game;
  room.players[0].bank = 500;
  const opened = openBetting(game);
  tick(room.arena, { 'p0:1': { load: 500 } }, 0, opened);
  Object.assign(room.arena.workers['p0:1'], { x: 800, y: 450 });
  expirePhase(room, room.deadline, deps);
  assert.equal(room.players[0].bank, 300, 'the spilled $500 left the bank and only the author bonus came in');
  game.act(0, { type: 'ready', round: 1 }, room.touchedAt);
  game.act(1, { type: 'ready', round: 1 }, room.touchedAt);
  assert.equal(game.view().arena, null);

  const reopened = openBetting(game, [10, 50], room.touchedAt);
  assert.deepEqual(room.arena.ground.map(({ x, y, chips }) => [x, y, chips]), [[800, 450, 500]]);
  Object.assign(room.arena.workers['p1:2'], { x: 800, y: 460 });
  tick(room.arena, {}, 0, reopened + 50);
  assert.equal(room.arena.workers['p1:2'].chips, 500);
  Object.assign(room.arena.workers['p1:2'], onMat(room, 'guess-0'));
  tick(room.arena, {}, 0, reopened + 100);
  expirePhase(room, room.deadline, deps);
  assert.deepEqual(room.result.results[1], { id: 'p1', bank: 500 + 600 * 3, profit: 1_800, lost: 0, bonus: 0, change: 2_300, brawl: 500 });
  assert.deepEqual(room.groundChips, []);
});

test('a rematch clears the arena floor', () => {
  const game = table({ settings: { rounds: 1 } });
  const { room } = game;
  room.players[0].bank = 500;
  const opened = openBetting(game);
  tick(room.arena, { 'p0:1': { load: 500 } }, 0, opened);
  expirePhase(room, room.deadline, deps);
  assert.equal(room.phase, 'finished');
  assert.equal(room.groundChips.length, 1);
  game.act(0, { type: 'replay' }, room.touchedAt);
  game.act(1, { type: 'replay' }, room.touchedAt);
  assert.equal(room.phase, 'lobby');
  assert.deepEqual(room.groundChips, []);
  assert.equal(room.arena, null);
  assert.equal(room.settings.pvp, true, 'the modifier carries into the rematch');
});

test('every round each bettor draws a fresh random bay, never shared, with both workers side by side in it', () => {
  const rolls = [.1, .9, .5, .3, .7, .2, .8, .6, .4, .05];
  let i = 0;
  const shuffled = { ...deps, random: () => rolls[i++ % rolls.length] };
  const room = newRoom('BAYS', 0);
  for (let p = 0; p < 4; p += 1) addPlayer(room, { id: 'p' + p, name: 'Player ' + p, auth: 'secret-' + p, color: p }, 0);
  applyAction(room, room.players[0], { type: 'settings', settings: { rounds: 8, guessSeconds: 15, betSeconds: 15, pvp: true } }, 0, shuffled);
  const seen = [];
  for (let round = 1; round <= 6; round += 1) {
    const now = room.touchedAt;
    if (round === 1) applyAction(room, room.players[0], { type: 'start' }, now, shuffled);
    applyAction(room, room.players.find((p) => p.id === room.pickerId), { type: 'choose', round, index: 0 }, now, shuffled);
    room.players.forEach((p, n) => applyAction(room, p, { type: 'guess', round, value: 10 * (n + 1) }, now, shuffled));
    expirePhase(room, room.deadline, shuffled);
    const { arena } = room;
    const bays = Object.values(arena.players).map((player) => player.bay);
    assert.equal(new Set(bays).size, 4, 'no two players share a bay');
    assert.ok(bays.every((bay) => Number.isInteger(bay) && bay >= 0 && bay < arena.layout.bays));
    for (const worker of Object.values(arena.workers)) {
      const bay = arena.players[worker.owner].bay;
      assert.deepEqual(worker.home, homeSpot(arena.layout, bay, worker.slot), 'both workers start in their own bay');
      assert.deepEqual([worker.x, worker.y], [worker.home.x, worker.home.y]);
    }
    seen.push(bays.join());
    expirePhase(room, room.deadline, shuffled);
    room.players.forEach((p) => applyAction(room, p, { type: 'ready', round }, room.touchedAt, shuffled));
  }
  assert.ok(new Set(seen).size > 1, 'the bays change between rounds: ' + seen.join(' | '));
});

test('the betting deadline is the end of the loading stage plus the bet seconds', () => {
  const game = table({ settings: { betSeconds: 40 } });
  openBetting(game);
  assert.equal(game.room.deadline, game.room.arena.liveAt + 40_000);
  assert.equal(game.room.arena.liveAt - 15_000, 5_000);
});
