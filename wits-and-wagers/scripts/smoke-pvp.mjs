import assert from 'node:assert/strict';
import { ARENA, POWERUPS, RULES, SPEED, readFrame } from '../src/game/arena.mjs';
import { connectSeat, inspect } from './smoke-room.mjs';

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function arenaFrames(seat) {
  const frames = [];
  seat.socket.addEventListener('message', ({ data }) => {
    const packet = JSON.parse(data);
    if (packet.type === 'arena') frames.push(packet.frame);
  });
  return frames;
}

/** Plays one PVP round on a live Worker and checks the arena loop from the wire. */
export async function smokePvp(base) {
  const roster = [];
  try {
    const host = await inspect(base, '/api/rooms', { name: 'Brawl host', color: 0 }, 201);
    const joinPath = '/api/rooms/' + host.code + '/join';
    const peers = await Promise.all([1, 2].map((color) => inspect(base, joinPath, { name: 'Brawler ' + color, color }, 201)));
    roster.push(...[host, ...peers].map((entry) => connectSeat(base, entry)));
    const [leader] = roster;
    const frames = arenaFrames(leader);
    await Promise.all(roster.map((seat) => seat.state((s) => s.players.filter((p) => p.online).length === 3)));
    await leader.act({ type: 'settings', settings: { rounds: 1, guessSeconds: 15, pvp: true } });
    assert.equal((await leader.state((s) => s.settings.pvp)).settings.betSeconds, 30);
    await leader.act({ type: 'start' });
    await leader.state((s) => s.phase === 'choose');
    await leader.act({ type: 'choose', round: 1, index: 0 });
    await leader.state((s) => s.phase === 'guess');
    await Promise.all(roster.map((seat, i) => seat.act({ type: 'guess', round: 1, value: 10 ** 15 - i })));
    assert.equal(frames.length, 0, 'no arena frames before betting');

    const betting = await leader.state((s) => s.phase === 'bet');
    const view = betting.arena;
    assert.deepEqual(view.workers.map((worker) => worker.slot), [1, 2, 1, 2, 1, 2]);
    assert.equal(view.mats[0].id, 'all-too-high');
    assert.equal(view.frame.u.length, RULES.powerupsPerPlayer * 3, '5 power-ups per bettor');
    assert.ok(view.frame.u.every(([, , y]) => y > ARENA.matBottom && y < ARENA.startTop), 'power-ups only between the mats and the start row');
    assert.ok(readFrame(view, view.frame).powerups.every(({ kind }) => kind in POWERUPS), 'every power-up is a known kind');
    assert.deepEqual(view.frame.s, [], 'no shots before the brawl');
    assert.ok(view.frame.w.every((worker) => worker.length === 11 && worker.slice(8).every((n) => n === 0)), 'no charges, guns or freezes yet');
    const bays = view.players.map((player) => player.bay);
    assert.equal(new Set(bays).size, bays.length, 'every player has a bay of their own');
    await assert.rejects(leader.act({ type: 'wagers', round: 1, chips: [{ slotId: 'all-too-high', extra: 0 }, null] }), /workers place the bets/);

    const liveAt = view.frame.t + view.frame.c;
    assert.ok(view.frame.c > RULES.loadMs - 1_500 && view.frame.c <= RULES.loadMs, 'betting opens in the 5 second loading stage');
    assert.equal(betting.deadline - liveAt, 30_000, 'the 30 second betting clock starts after the loading stage');

    // Walk a worker whose column holds no boost, so the crossing is timed at plain speed.
    const owners = await Promise.all(roster.map(async (seat) => (await seat.state()).me));
    const clear = view.workers.findIndex((worker) => view.frame.u.every(([, x]) => Math.abs(x - worker.home.x) > 40));
    const mine = Math.max(0, clear);
    const walker = view.workers[mine];
    const { socket } = roster[owners.indexOf(walker.owner)];
    const go = walker.slot === 1 ? { d: [0, -1] } : { t: [walker.home.x, ARENA.matTop] };
    const seen = (check) => frames.map((frame) => readFrame(view, frame)).find(check);
    const until = async (check, limit) => {
      for (const end = Date.now() + limit; Date.now() < end; await pause(50)) if (seen(check)) return seen(check);
      throw new Error('The arena never reached the expected state.');
    };
    const hold = { ...go, p: 3 };
    socket.send(JSON.stringify({ arena: hold }));
    await pause(400);
    socket.send(JSON.stringify({ arena: hold }));
    await until((frame) => frame.liveAt <= frame.t, RULES.loadMs + 2_000);
    const loadingFrames = frames.filter((frame) => frame.c > 0);
    assert.ok(loadingFrames.length > 20, 'frames flow during the loading stage');
    assert.ok(frames.every((frame) => frame.w.every((worker) => worker[1] === ARENA.spawnY && worker[3] === 0 && worker[6] === 0)),
      'no worker moved or punched while loading, and a punch left no cooldown');
    assert.ok(loadingFrames.at(-1).t >= liveAt - 100 && loadingFrames.at(-1).t - loadingFrames[0].t >= RULES.loadMs - 1_500 && loadingFrames.length >= 50,
      'the stage lasted about 5 seconds');
    const live = frames.find((frame) => frame.c <= 0);
    assert.ok(live.t >= liveAt, 'the first live frame is not before liveAt');

    socket.send(JSON.stringify({ arena: { ...go, p: 9 } }));
    socket.send(JSON.stringify({ arena: { ...go, p: 2, a: [1] } }));
    await pause(500);
    assert.ok(frames.every((frame) => frame.w[mine][1] === ARENA.spawnY), 'a malformed input moves nothing');
    socket.send(JSON.stringify({ arena: go }));
    const moving = await until((frame) => frame.workers[mine].y < ARENA.spawnY, 5_000);
    const arrived = await until((frame) => frame.workers[mine].mat, 15_000);
    socket.send(JSON.stringify({ arena: walker.slot === 1 ? { d: [0, 0] } : { t: null } }));
    const boosted = frames.some((frame) => frame.w[mine][5] > 0);
    const crossing = (arrived.t - moving.t) / 1_000 + (ARENA.spawnY - moving.workers[mine].y) / SPEED;
    if (!boosted) assert.ok(Math.abs(crossing - 10) < .15, 'The straight walk took ' + crossing + ' seconds.');
    const window = frames.filter((frame) => frame.t >= moving.t && frame.t < moving.t + 5_000).length;
    // A 50 ms timer lands on the next 15.6 ms clock tick under local Windows workerd, which gives about 78.
    assert.ok(window >= 70 && window <= 110, 'About 20 frames a second, saw ' + window + ' in 5 seconds.');

    const done = await leader.state((s) => s.phase === 'finished', 40_000);
    const result = done.result.results.find((entry) => entry.id === walker.owner);
    const won = arrived.workers[mine].mat === 'all-too-high' ? 400 : 0;
    assert.equal(done.result.winningSlotId, 'all-too-high');
    assert.deepEqual([result.bank, result.profit, result.brawl], [won, won, 0]);
    const settled = frames.length;
    await pause(1_500);
    assert.equal(frames.length, settled, 'the arena loop stops when betting ends');

    await Promise.all(roster.map((seat) => seat.act({ type: 'replay', round: 1 })));
    await leader.state((s) => s.phase === 'lobby');
    await Promise.all(roster.slice(1).map((seat) => seat.act({ type: 'leave' })));
    await leader.act({ type: 'leave' });
    return { crossing, boosted, framesIn5s: window, loadingMs: loadingFrames.at(-1).t - loadingFrames[0].t };
  } finally {
    for (const seat of roster) seat.socket.close();
  }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/smoke-pvp.mjs')) {
  const target = new URL(process.argv[2] ?? 'http://127.0.0.1:8787');
  const { crossing, boosted, framesIn5s, loadingMs } = await smokePvp(target);
  console.log('PVP round verified at ' + target.origin + ': ' + loadingMs + ' ms of loading seen, start row to mat in ' + crossing.toFixed(2) + ' s' +
    (boosted ? ' (with a boost)' : '') + ', ' + framesIn5s + ' frames in 5 s');
}
