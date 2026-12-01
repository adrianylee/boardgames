// End to end over real sockets: starts local-server.mjs, seats two socket players and a server bot, and plays a
// full race through the same /api routes and messages the browser uses. Run with: node test/e2e.mjs
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const port = 8970 + Math.floor(Math.random() * 20);
const base = `http://localhost:${port}`;
const server = spawn(process.execPath, [fileURLToPath(new URL('../local-server.mjs', import.meta.url)), '--port', String(port), '--bot-ms', '2'], {stdio: ['ignore', 'pipe', 'inherit']});
await new Promise((res, rej) => { server.stdout.once('data', res); server.once('exit', code => rej(Error('server exited ' + code))); });

const post = async (path, body) => {
  const r = await fetch(base + path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  return {status: r.status, ...(await r.json())};
};

// A socket player that answers every decision the server asks of it with a simple, legal choice.
function player(creds, label) {
  const p = {label, state: null, errors: [], frames: 0, seen: '', lastSeq: 0, autoplay: true};
  p.ws = new WebSocket(`ws://localhost:${port}/api/${creds.code}/socket?token=${creds.token}`);
  p.send = a => p.ws.send(JSON.stringify(a));
  // The server allows 80 messages per 10 seconds per seat, so a socket player thinks for a moment like a person would.
  const answer = a => setTimeout(() => p.send(a), 140);
  p.opened = new Promise(res => { p.ws.onopen = res; });
  p.ws.onmessage = m => {
    const msg = JSON.parse(m.data);
    if (msg.type === 'error') return void p.errors.push(msg.message);
    if (msg.type !== 'state') return;
    const s = (p.state = msg.state);
    p.frames++;
    for (const e of s.events) if (e.seq > p.lastSeq) { if (p.lastSeq) assert.equal(e.seq, p.lastSeq + 1, `${label} missed an event`); p.lastSeq = e.seq; }
    const me = s.race?.me;
    if (me) p.seen += me.hand.map(c => c.id).join(',') + ',';
    const d = me?.decision;
    if (!d || !p.autoplay) return;
    // Other players' frames can arrive while an answer is still on its way, so each decision is answered once.
    const key = [s.raceNo, s.race.round, s.race.turn, d.kind, s.race.draft?.round, s.race.draft?.order.length].join(':');
    if (p.answered === key) return;
    p.answered = key;
    if (d.kind === 'plan') {
      const playable = me.hand.filter(c => c.kind !== 'heat');
      const gear = d.plan.gears.filter(g => !g.heatCost && g.gear <= 2).at(-1).gear;
      answer({type: 'plan', gear, cards: playable.length < gear ? [] : playable.slice(0, gear).map(c => c.id)});
    } else if (d.kind === 'draft') answer({type: 'draft', card: s.race.draft.offer[0].id});
    else if (d.kind === 'brake') answer({type: 'brake', values: Object.fromEntries(d.brake.map(b => [b.id, Math.min(...b.choices)]))});
    else if (d.kind === 'react') {
      const o = d.react;
      p.used ??= new Set();
      for (const k of ['direct', 'reduceStress', 'salvage', 'refresh']) if ((Array.isArray(o[k]) ? o[k].length : o[k]) > 0) p.used.add(k);
      answer({
        type: 'react', cooldown: o.cooldown, boost: false, direct: o.direct, refresh: o.refresh,
        reduceStress: me.hand.filter(c => c.kind === 'stress').slice(0, o.reduceStress).map(c => c.id),
        salvage: me.discard.slice(0, o.salvage).map(c => c.id),
      });
    }
    else if (d.kind === 'slip') answer({type: 'slip', take: s.seq % 2 === 0});
    else if (d.kind === 'discard') answer({type: 'discard', cards: []});
  };
  return p;
}
const until = async (what, test, ms = 60000) => {
  const t0 = Date.now();
  while (!test()) { if (Date.now() - t0 > ms) throw Error('timed out waiting for ' + what); await new Promise(r => setTimeout(r, 20)); }
};

let ana, ben;
try {
  const a = await post('/api/create', {name: 'Ana'});
  assert.equal(a.status, 200);
  assert.match(a.code, /^[A-Z]{4}$/);
  assert.equal((await post('/api/ZZZZ/join', {name: 'Nobody'})).status, 404);
  assert.equal((await post(`/api/${a.code}/join`, {name: ''})).status, 400);
  const b = await post(`/api/${a.code}/join`, {name: 'Ben'});
  assert.equal(b.status, 200);
  assert.equal((await post(`/api/${a.code}/resume`, {token: b.token})).id, b.id);
  assert.equal((await post(`/api/${a.code}/resume`, {token: 'nope'})).status, 403);

  ana = player(a, 'Ana'); ben = player(b, 'Ben');
  await Promise.all([ana.opened, ben.opened]);
  await until('both lobbies', () => ana.state?.players.length === 2 && ben.state?.players.every(p => p.online));
  assert.equal(ana.state.you, 0);
  assert.equal(ben.state.you, 1);
  assert.equal(ben.state.host, 0);

  ben.send({type: 'opts', track: 'polder'});
  ben.send({type: 'start'});
  await until('guest refusals', () => ben.errors.length === 2);
  assert.match(ben.errors[0], /host/);
  ana.send({type: 'opts', track: 'polder'});
  ana.send({type: 'opts', laps: 1});
  ana.send({type: 'opts', laps: 2});
  ana.send({type: 'addBot', level: 'hard'});
  await until('settings', () => ben.state.options.track === 'polder' && ben.state.players.length === 3);
  assert.match(ana.errors[0], /laps/);
  assert.equal(ben.state.options.laps, 2);
  assert.equal(ben.state.players[2].bot, 'hard');
  assert.equal((await post(`/api/${a.code}/join`, {name: 'Cy'})).status, 200, 'the lobby still takes players');

  ana.send({type: 'kick', seat: 3});
  await until('kick', () => ana.state.players.length === 3);
  ana.send({type: 'start'});
  await until('race start', () => ben.state.phase === 'race');
  assert.equal((await post(`/api/${a.code}/join`, {name: 'Late'})).status, 400, 'no joining mid-race');
  assert.equal(ben.state.race.trackId, 'polder');
  assert.equal(ben.state.race.cars.length, 3);

  await until('the chequered flag', () => ana.state.phase === 'over' && ben.state.phase === 'over', 120000);
  assert.deepEqual([...ana.state.race.finishOrder].sort(), [0, 1, 2]);
  assert.deepEqual(ana.state.race.finishOrder, ben.state.race.finishOrder);
  assert.deepEqual(ana.state.race.cars.map(c => c.pos), ben.state.race.cars.map(c => c.pos));
  assert.equal(ana.state.events.at(-1).type, 'over');
  assert.ok(ana.state.race.cars.every(c => c.finished && c.pos >= ana.state.race.finishLine));
  const benIds = new Set(ben.seen.split(',').filter(Boolean));
  assert.ok(benIds.size > 10);
  for (const id of ana.seen.split(',').filter(Boolean)) assert.ok(!benIds.has(id), `Ana held Ben's card ${id}`);
  assert.deepEqual(ana.errors.slice(1), [], 'Ana played without a refused action');
  assert.deepEqual(ben.errors.slice(2), [], 'Ben played without a refused action');
  console.log(`race 1 over after round ${ana.state.race.round}: finish order ${ana.state.race.finishOrder.map(i => ana.state.players[i].name).join(', ')} (${ana.frames} frames)`);

  ben.send({type: 'rematch'});
  await until('rematch refusal', () => ben.errors.length === 3);
  ana.autoplay = ben.autoplay = false;
  ana.send({type: 'rematch'});
  await until('rematch', () => ben.state.phase === 'race' && ben.state.raceNo === 2);
  assert.equal(ben.state.race.round, 1);
  assert.deepEqual(ben.state.players.map(p => p.name), ['Ana', 'Ben', 'Ayrton']);

  ben.ws.close();
  await until('Ben offline', () => ana.state.players[1].online === false);
  ana.send({type: 'away', seat: 1, on: true});
  ana.autoplay = true;
  ana.send({type: 'sync'});
  await until('race 2 with a bot driving for Ben', () => ana.state.phase === 'over', 120000);
  assert.equal(ana.state.race.finishOrder.length, 3);
  console.log(`race 2 over: a bot drove for Ben after he left, finish order ${ana.state.race.finishOrder.map(i => ana.state.players[i].name).join(', ')}`);
  ana.send({type: 'lobby'});
  await until('back in the lobby', () => ana.state.phase === 'lobby');
  ana.send({type: 'opts', garage: 'advanced'});
  ana.send({type: 'opts', weather: true});
  ana.send({type: 'opts', road: true});
  ana.send({type: 'opts', weather: 'sunny'});
  await until('modules set', () => ana.state.options.modules.road && ana.errors.length === 2);
  assert.match(ana.errors[1], /Weather/);
  assert.deepEqual(ana.state.options.modules, {garage: 'advanced', weather: true, road: true});
  ana.send({type: 'start'});
  await until('the garage draft', () => ana.state.race?.phase === 'draft' || ana.state.race?.draft?.round > 0);
  await until('race 3 with every module', () => ana.state.phase === 'over', 180000);
  const r3 = ana.state.race, kinds = new Set(ana.state.events.map(e => e.type));
  assert.ok(r3.weather && Object.keys(r3.road).length > 0, 'weather and road tokens drawn');
  assert.ok(r3.cars.every(c => c.garage.length === 3), 'every car drafted three upgrades');
  assert.equal(r3.finishOrder.length, 3);
  assert.deepEqual(ana.errors.slice(2), [], 'Ana raced the modules without a refused action');
  console.log(`race 3 over with ${r3.weather} weather and ${Object.values(r3.road).join(', ')} on the road; Ana used ${[...(ana.used ?? [])].join(', ') || 'no extra React options'}; last events ${[...kinds].slice(-6).join(', ')}`);
  ana.ws.close();
  console.log('e2e ok');
} catch (e) {
  const r = ana?.state?.race;
  console.error('failed at', r && {round: r.round, phase: r.phase, turn: r.turn, waiting: r.waiting, cars: r.cars.map(c => c.pos + '/g' + c.gear + '/hand' + c.hand).join(' ')}, 'refused:', ana?.errors, ben?.errors);
  throw e;
} finally {
  server.kill();
}
