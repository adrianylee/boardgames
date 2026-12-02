import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS } from '../src/content.js';
import { createRoom, join, act, view, waitingOn, builtMonuments, COLORS, housekeep, startKick, castVote, kickView, removed, KICK_GRACE_MS, KICK_COOLDOWN_MS, botMoves, result } from './room.js';
import { addBot, nextBotMove } from '../../shared/party/bots.js';

const table = n => {
  const s = createRoom('TEST', 'P0', 'id0');
  for (let i = 1; i < n; i++) join(s, `P${i}`, `id${i}`);
  return s;
};

test('every seat gets a distinct colour from the palette, up to six', () => {
  const s = table(6);
  assert.equal(new Set(s.players.map(p => p.color)).size, 6);
  assert.ok(s.players.every(p => COLORS.includes(p.color)));
  assert.throws(() => join(s, 'P6', 'id6'), /full/);
});

test('only the host edits house rules, and only in the lobby', () => {
  const s = table(2);
  assert.throws(() => act(s, 'id1', { type: 'opts', opts: { fortune: true } }), /host/);
  act(s, 'id0', { type: 'opts', opts: { fortune: true, monuments: true, bogus: true } });
  assert.deepEqual(s.opts, { fortune: true, monuments: true, charter: 'base', buildings: ['cottage', 'farm', 'well', 'chapel', 'tavern', 'theater', 'factory'] });
  assert.throws(() => act(s, 'id1', { type: 'charterRoll' }), /host/);
  assert.throws(() => act(s, 'id1', { type: 'charterPick', building: 'mine' }), /host/);
});

test('the host picks the base set, rolls a random charter, or edits one slot at a time, and the game uses it', () => {
  const s = table(3);
  assert.equal(view(s, 'id1').opts.charter, 'base');
  assert.deepEqual(Object.keys(view(s, 'id1').charterChoices), ['feeder', 'civic', 'chapel', 'tavern', 'shop', 'bank']);
  act(s, 'id0', { type: 'opts', opts: { charter: 'random', fortune: true } });
  assert.equal(s.opts.charter, 'random');
  assert.equal(s.opts.buildings.length, 7);
  assert.equal(s.opts.buildings[0], 'cottage');
  act(s, 'id0', { type: 'charterPick', building: 'mine' });
  assert.equal(s.opts.charter, 'custom');
  assert.equal(s.opts.buildings[2], 'mine', 'the civic slot');
  assert.throws(() => act(s, 'id0', { type: 'charterPick', building: 'barrett_castle' }), /cannot join/);
  act(s, 'id0', { type: 'opts', opts: { fortune: false } });
  assert.ok(!s.opts.buildings.includes('mine'), 'turning Fortune off deals the Fortune slots again');
  assert.equal(new Set(s.opts.buildings.slice(1).map(id => CARDS[id].type)).size, 6);
  act(s, 'id0', { type: 'charterPick', building: 'theater' });
  const charter = [...s.opts.buildings];
  act(s, 'id0', { type: 'start' });
  assert.deepEqual(s.game.supply, charter);
});

test('a charter that stops fitting the table is dealt again, and the base set always fits', () => {
  const s = table(2);
  act(s, 'id0', { type: 'charterPick', building: 'inn' });
  act(s, 'id0', { type: 'remove', index: 1 });
  assert.ok(!s.opts.buildings.includes('inn'), 'Solo removes the Inn');
  assert.equal(view(s, 'id0').startError, null);
  act(s, 'id0', { type: 'opts', opts: { charter: 'base' } });
  assert.deepEqual(s.opts.buildings, ['cottage', 'farm', 'well', 'chapel', 'tavern', 'theater', 'factory']);
});

test('start deals a game, views are per seat, and rematch returns to the lobby', () => {
  const s = table(3);
  act(s, 'id0', { type: 'start' });
  assert.equal(s.phase, 'game');
  const v = view(s, 'id1');
  assert.equal(v.you, 1);
  assert.equal(v.game.viewer, 'id1');
  assert.equal(v.game.rng, undefined);
  assert.deepEqual(waitingOn(s), ['id0']);
  assert.throws(() => act(s, 'id1', { type: 'rematch' }), /host|over/);
});

test('the lobby view explains why a start would fail', () => {
  const s = table(2);
  s.opts.monuments = true;
  const ok = view(s, 'id0').startError;
  assert.ok(ok === null || typeof ok === 'string');
});

// ---------- vote to kick ----------
const T0 = 1_000_000;
const ids = n => Array.from({ length: n }, (_, i) => `id${i}`);
function liveTable(n) {
  const s = table(n);
  act(s, 'id0', { type: 'start' });
  const rec = { state: s, offline: {} };
  housekeep(rec, ids(n), T0);
  return rec;
}
const without = (n, ...gone) => ids(n).filter(id => !gone.includes(id));
const message = fn => { try { fn(); } catch (e) { return e.message; } return null; };

test('nobody can be kicked before the grace period, while connected, in the lobby, or by themselves', () => {
  const lobby = { state: table(3), offline: {} };
  assert.match(message(() => startKick(lobby, 'id0', 'id1', without(3, 'id1'), T0)), /no game/);

  const rec = liveTable(4);
  const online = without(4, 'id3');
  housekeep(rec, online, T0);
  assert.match(message(() => startKick(rec, 'id0', 'id3', online, T0 + KICK_GRACE_MS - 1)), /not been disconnected long enough/);
  assert.match(message(() => startKick(rec, 'id0', 'id1', online, T0 + KICK_GRACE_MS)), /not been disconnected long enough/, 'a connected player');
  assert.match(message(() => startKick(rec, 'id0', 'id0', online, T0 + KICK_GRACE_MS)), /yourself/);
  assert.match(message(() => startKick(rec, 'id0', 'nobody', online, T0 + KICK_GRACE_MS)), /not in the game/);
  assert.match(message(() => startKick(rec, 'id3', 'id0', online, T0 + KICK_GRACE_MS)), /not connected/);
  assert.equal(rec.vote, undefined);
});

test('a page refresh inside the grace period resets the clock', () => {
  const rec = liveTable(3);
  housekeep(rec, without(3, 'id2'), T0 + 1000);
  housekeep(rec, ids(3), T0 + 5000);
  assert.deepEqual(rec.offline, {});
  housekeep(rec, without(3, 'id2'), T0 + 6000);
  assert.match(message(() => startKick(rec, 'id0', 'id2', without(3, 'id2'), T0 + 6000 + KICK_GRACE_MS - 1)), /long enough/);
});

test('the first click opens a vote at 1 of a simple majority, and the next yes removes the player', () => {
  const rec = liveTable(4);
  const online = without(4, 'id3');
  housekeep(rec, online, T0);
  const now = T0 + KICK_GRACE_MS;
  startKick(rec, 'id1', 'id3', online, now);
  const v = kickView(rec, 'id0', online, now).vote;
  assert.deepEqual({ yes: v.yes, no: v.no, needed: v.needed, voters: v.voters, mine: v.mine, canVote: v.canVote }, { yes: 1, no: 0, needed: 2, voters: 3, mine: null, canVote: true });
  assert.equal(kickView(rec, 'id1', online, now).vote.mine, 'kick');
  assert.equal(kickView(rec, 'id3', online, now).vote.canVote, false, 'the target cannot vote');
  assert.equal(removed(rec.state, 'id3'), false);

  castVote(rec, 'id2', v.id, 'kick', online, now);
  assert.equal(removed(rec.state, 'id3'), true);
  assert.equal(rec.vote, null);
  assert.deepEqual(kickView(rec, 'id0', online, now).notice, { id: 1, kind: 'removed', target: 3 });
  assert.equal(rec.state.game.players.id3.status, 'left');
  assert.equal(view(rec.state, 'id3', online).removed, true);
  assert.equal(view(rec.state, 'id0', online).removed, false);
  assert.equal(rec.offline.id3, undefined);
});

test('more than half is required, so two of four connected voters is not enough', () => {
  const rec = liveTable(5);
  const online = without(5, 'id4');
  housekeep(rec, online, T0);
  const now = T0 + KICK_GRACE_MS;
  startKick(rec, 'id0', 'id4', online, now);
  castVote(rec, 'id1', 1, 'kick', online, now);
  assert.equal(removed(rec.state, 'id4'), false, '2 of 4 voters');
  assert.equal(kickView(rec, 'id0', online, now).vote.needed, 3);
  castVote(rec, 'id2', 1, 'kick', online, now);
  assert.equal(removed(rec.state, 'id4'), true);
});

test('a voter cannot vote twice, switch sides, or vote on a closed vote', () => {
  const rec = liveTable(5);
  const online = without(5, 'id4');
  housekeep(rec, online, T0);
  const now = T0 + KICK_GRACE_MS;
  startKick(rec, 'id0', 'id4', online, now);
  assert.match(message(() => castVote(rec, 'id0', 1, 'kick', online, now)), /already voted/);
  assert.match(message(() => castVote(rec, 'id0', 1, 'keep', online, now)), /already voted/);
  assert.match(message(() => startKick(rec, 'id0', 'id4', online, now)), /already voted/, 'a second click is the same vote');
  assert.match(message(() => castVote(rec, 'id4', 1, 'kick', online, now)), /cannot vote/);
  assert.match(message(() => castVote(rec, 'id1', 99, 'kick', online, now)), /ended/);
  assert.match(message(() => castVote(rec, 'id1', 1, 'maybe', online, now)), /Kick or Keep/);
  assert.equal(rec.vote.yes.length, 1);
});

test('a second seat clicking Vote to kick on the same player adds a yes instead of opening another vote', () => {
  const rec = liveTable(4);
  const online = without(4, 'id3');
  housekeep(rec, online, T0);
  const now = T0 + KICK_GRACE_MS;
  startKick(rec, 'id0', 'id3', online, now);
  startKick(rec, 'id1', 'id3', online, now);
  assert.equal(removed(rec.state, 'id3'), true);
});

test('only one vote is open at a time', () => {
  const rec = liveTable(5);
  const online = without(5, 'id3', 'id4');
  housekeep(rec, online, T0);
  const now = T0 + KICK_GRACE_MS;
  startKick(rec, 'id0', 'id3', online, now);
  assert.match(message(() => startKick(rec, 'id1', 'id4', online, now)), /already open/);
});

test('the vote is cancelled and announced when the player reconnects', () => {
  const rec = liveTable(4);
  const online = without(4, 'id3');
  housekeep(rec, online, T0);
  const now = T0 + KICK_GRACE_MS;
  startKick(rec, 'id0', 'id3', online, now);
  housekeep(rec, ids(4), now + 500);
  assert.equal(rec.vote, null);
  assert.equal(removed(rec.state, 'id3'), false);
  assert.deepEqual(kickView(rec, 'id1', ids(4), now + 500).notice, { id: 1, kind: 'cancelled', target: 3 });
  assert.equal(rec.offline.id3, undefined);
});

test('enough Keep votes end the vote as failed, and the same player cannot be put up again for a minute', () => {
  const rec = liveTable(4);
  const online = without(4, 'id3');
  housekeep(rec, online, T0);
  const now = T0 + KICK_GRACE_MS;
  startKick(rec, 'id0', 'id3', online, now);
  castVote(rec, 'id1', 1, 'keep', online, now);
  assert.ok(rec.vote, 'one Keep is not enough to end it');
  castVote(rec, 'id2', 1, 'keep', online, now);
  assert.equal(rec.vote, null);
  assert.equal(kickView(rec, 'id0', online, now).notice.kind, 'failed');
  assert.equal(removed(rec.state, 'id3'), false);
  assert.match(message(() => startKick(rec, 'id0', 'id3', online, now + 1000)), /Try again/);
  startKick(rec, 'id0', 'id3', online, now + KICK_COOLDOWN_MS);
  assert.equal(rec.vote.id, 2);
});

test('the majority follows who is connected right now', () => {
  const rec = liveTable(5);
  let online = without(5, 'id4');
  housekeep(rec, online, T0);
  const now = T0 + KICK_GRACE_MS;
  startKick(rec, 'id0', 'id4', online, now);
  castVote(rec, 'id1', 1, 'kick', online, now);
  assert.equal(removed(rec.state, 'id4'), false);
  online = without(5, 'id4', 'id3');
  housekeep(rec, online, now + 100);
  assert.equal(removed(rec.state, 'id4'), true, '2 yes of 3 connected voters');
});

test('a yes from a voter who then disconnects stops counting', () => {
  const rec = liveTable(5);
  let online = without(5, 'id4');
  housekeep(rec, online, T0);
  const now = T0 + KICK_GRACE_MS;
  startKick(rec, 'id0', 'id4', online, now);
  online = without(5, 'id4', 'id0');
  housekeep(rec, online, now + 100);
  assert.equal(kickView(rec, 'id1', online, now + 100).vote.yes, 0);
  assert.equal(removed(rec.state, 'id4'), false);
});

test('the host passes to a connected player when the host is kicked', () => {
  const rec = liveTable(3);
  const online = without(3, 'id0');
  housekeep(rec, online, T0);
  const now = T0 + KICK_GRACE_MS;
  startKick(rec, 'id1', 'id0', online, now);
  castVote(rec, 'id2', 1, 'kick', online, now);
  assert.equal(removed(rec.state, 'id0'), true);
  assert.notEqual(rec.state.host, 'id0');
  assert.ok(online.includes(rec.state.host));
});

test('a removed seat stops blocking: the game goes on without them', () => {
  const rec = liveTable(3);
  const online = without(3, 'id2');
  housekeep(rec, online, T0);
  startKick(rec, 'id0', 'id2', online, T0 + KICK_GRACE_MS);
  assert.equal(removed(rec.state, 'id2'), false, '1 of 2 voters');
  castVote(rec, 'id1', 1, 'kick', online, T0 + KICK_GRACE_MS);
  assert.equal(removed(rec.state, 'id2'), true);
  assert.ok(!waitingOn(rec.state).includes('id2'));
  assert.ok(waitingOn(rec.state).length > 0);
  assert.equal(rec.state.game.players.id2.step, 'complete');
});

test('no vote can be open once the game is over', () => {
  const rec = liveTable(4);
  const online = without(4, 'id3');
  housekeep(rec, online, T0);
  startKick(rec, 'id0', 'id3', online, T0 + KICK_GRACE_MS);
  rec.state.game.phase = 'ended';
  housekeep(rec, online, T0 + KICK_GRACE_MS + 10);
  assert.equal(rec.vote, null);
  assert.deepEqual(rec.offline, {});
  assert.match(message(() => startKick(rec, 'id0', 'id3', online, T0 + 10 * KICK_GRACE_MS)), /no game/);
});

test('builtMonuments reports a monument once, for the seat that built it, and nothing else', () => {
  const s = table(3);
  s.opts.monuments = true;
  act(s, 'id0', { type: 'start' });
  for (const [i, p] of s.players.entries()) act(s, p.id, { type: 'play', action: { type: 'keepMonument', monument: s.game.players[p.id].monumentChoices[0] } });
  const g = s.game;
  g.players.id1.monument = 'archive_second_age';
  const rows = ['HH', 'BG'];
  rows.forEach((row, r) => [...row].forEach((ch, c) => { g.players.id1.grid[r][c] = { cube: { H: 'wheat', B: 'brick', G: 'glass' }[ch] }; }));
  g.phase = 'turns'; g.named = 'wood'; g.players.id1.step = 'build';
  const before = structuredClone(s);
  assert.deepEqual(builtMonuments(before, s), []);
  act(s, 'id1', { type: 'play', action: { type: 'build', building: 'archive_second_age', cells: [[0, 0], [0, 1], [1, 0], [1, 1]], at: [0, 0] } });
  assert.deepEqual(builtMonuments(before, s), [{ kind: 'monument', player: 1, monument: 'archive_second_age' }]);
  assert.deepEqual(builtMonuments(structuredClone(s), s), [], 'already built, so nothing to announce again');
  assert.deepEqual(builtMonuments({ phase: 'lobby' }, s), []);
});

// ---------- bots ----------
const botTable = (levels, opts = {}) => {
  const s = createRoom('TEST', 'Host', 'host');
  s.players[0].bot = levels[0];
  for (const lv of levels.slice(1)) addBot(s, join, lv);
  Object.assign(s.opts, opts);
  act(s, 'host', { type: 'start' });
  return s;
};
const playOut = s => {
  for (let k = 0; k < 20000 && !result(s); k++) {
    const move = nextBotMove(s, act, botMoves);
    assert.ok(move, 'some bot always has a move until the game ends');
    Object.assign(s, move.next);
  }
  return result(s);
};

test('a table of bots plays whole games to the end, at every size and with the optional rules', () => {
  for (const [levels, opts] of [[['hard'], {}], [['hard', 'normal'], {}], [['hard', 'normal', 'hard', 'normal', 'hard', 'normal'], { fortune: true, monuments: true }]]) {
    const room = botTable(levels, opts);
    const r = playOut(room);
    if (levels.length === 1) {
      assert.deepEqual(r, { kind: 'solo', mode: 'solo', players: ['host'], score: room.game.result.scores.host.total });
    } else {
      assert.equal(r.kind, 'versus');
      assert.equal(r.sides.length, levels.length);
      assert.ok(r.sides.some(side => side.place === 1));
    }
  }
});

test('bots offer nothing outside a running game', () => {
  const s = table(2);
  s.players[1].bot = 'hard';
  assert.deepEqual(botMoves(s, 'id1', 'hard'), []);
});

test('a hard bot completes a pattern it holds instead of passing, and plays only what the rules allow', () => {
  const s = botTable(['hard', 'hard']);
  const g = s.game, me = g.players.host;
  me.grid[0][1] = { cube: 'wheat' }; me.grid[1][0] = { cube: 'brick' }; me.grid[1][1] = { cube: 'glass' };
  g.phase = 'turns'; g.named = 'wood'; me.step = 'build';
  const [first] = botMoves(s, 'host', 'hard');
  assert.equal(first.action.type, 'build');
  assert.equal(first.action.building, 'cottage');
  for (const m of botMoves(s, 'host', 'normal')) assert.doesNotThrow(() => act(structuredClone(s), 'host', m));
});

test('a bot chooses from what its seat can see: the seed and rival monument choices change nothing', () => {
  const a = botTable(['hard', 'hard', 'hard'], { monuments: true });
  const b = structuredClone(a);
  b.game.rng = 12345;
  const other = b.players[1].id;
  b.game.players[other].monumentChoices = b.game.players[other].monumentChoices.slice().reverse();
  assert.deepEqual(botMoves(a, 'host', 'hard'), botMoves(b, 'host', 'hard'));
});
