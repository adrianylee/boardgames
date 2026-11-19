import { BASE_VALUE, addCash, compareCash, moneyValue, randomChip, subCash, validCash } from './money.mjs';

// The PVP betting arena. Everything is in arena units: the client scales them to the screen.
// y grows downward: the alley is above the mats, the start row is the very bottom.
export const ARENA = Object.freeze({
  width: 1600, height: 800, workerRadius: 20,
  matTop: 60, matBottom: 220,
  startTop: 690, spawnY: 725,
});

export const RULES = Object.freeze({
  loadMs: 5_000, crossMs: 10_000,
  powerupsPerPlayer: 5, powerupRadius: 16, boostMs: 3_000, boostFactor: 3,
  stunCharges: 3, chargedKnockback: 2, freezeMs: 3_000, shotSpeed: 640, shotRange: 960, shotRadius: 10,
  punchCooldownMs: 1_000, punchRadius: 64, knockback: 64,
  hitStunMs: 350, comboWindowMs: 1_000, fullStunMs: 1_200, immunityMs: 500,
  pickupRadius: 30, scatter: [44, 68], mergeRadius: 26,
  pingCooldownMs: 400, pingSnap: 48,
});

/**
 * The field between the start line and the mats is three equal bands, fastest by the start and slowest by the mats.
 * Anywhere else (the start row, the mats, the strip above them) walks at base speed.
 */
const BAND = (ARENA.startTop - ARENA.matBottom) / 3;
export const ZONES = Object.freeze([1.5, 1, .9].map((factor, i) =>
  Object.freeze({ factor, top: ARENA.startTop - (i + 1) * BAND, bottom: ARENA.startTop - i * BAND })));
const zoneFactor = (y) => ZONES.find((zone) => y >= zone.top && y < zone.bottom)?.factor ?? 1;
const ZONE_EDGES = [ARENA.matBottom, ...ZONES.map((zone) => zone.bottom)];

/** Base units per second, set so a straight unboosted walk from the spawn line through the bands to the mats takes crossMs. */
export const SPEED = (ARENA.spawnY - ARENA.startTop + ZONES.reduce((sum, zone) => sum + BAND / zone.factor, 0)) / (RULES.crossMs / 1_000);

/** A boost adds to the band's speed instead of multiplying it, so a sprint is worth the same anywhere on the field. */
const walkSpeed = (y, boosted) => SPEED * (zoneFactor(y) + (boosted ? RULES.boostFactor - 1 : 0));

/** Every power-up kind: how often it spawns against the others, its colour, and what walking over it grants. */
export const POWERUPS = Object.freeze({
  boost: { weight: 2, color: '#ffdf3a', grant: (worker, now) => { worker.boostUntil = now + RULES.boostMs; } },
  stun: { weight: 1, color: '#e8413c', grant: (worker) => { worker.stunCharges = RULES.stunCharges; } },
  freeze: { weight: 1, color: '#4fb8ff', grant: (worker) => { worker.freezeShots = 1; } },
});
const KINDS = Object.keys(POWERUPS);

function randomKind(random) {
  let roll = random() * KINDS.reduce((sum, kind) => sum + POWERUPS[kind].weight, 0);
  return KINDS.find((kind) => (roll -= POWERUPS[kind].weight) < 0) ?? KINDS.at(-1);
}

const EDGE = 1e-6;
const FIELD = Object.freeze({
  left: ARENA.workerRadius, right: ARENA.width - ARENA.workerRadius,
  top: ARENA.workerRadius, bottom: ARENA.height - ARENA.workerRadius,
});
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const inField = ({ x, y }) => ({ x: clamp(x, FIELD.left, FIELD.right), y: clamp(y, FIELD.top, FIELD.bottom) });
const between = (low, high, random) => low + random() * (high - low);

/** The mats share one strip across the walkable width, so every straight walk up from a bay ends on one. */
export function arenaLayout(board, bays) {
  const width = (FIELD.right - FIELD.left) / board.length;
  return {
    bays,
    mats: board.map((slot, i) => ({ id: slot.id, x0: FIELD.left + i * width, x1: FIELD.left + (i + 1) * width })),
  };
}

export function homeSpot(layout, bay) {
  const width = (FIELD.right - FIELD.left) / layout.bays;
  return { x: FIELD.left + (bay + .5) * width, y: ARENA.spawnY };
}

export function matAt(layout, { x, y }) {
  if (y < ARENA.matTop || y > ARENA.matBottom + EDGE) return null;
  return (layout.mats.findLast((mat) => x >= mat.x0) ?? layout.mats[0]).id;
}

export const inStartRow = (worker) => worker.y >= ARENA.startTop;

/**
 * Every arena opens in the loading stage: workers stay in their bays and only loads are taken. `liveAt` is the
 * server time the brawl starts, so the stage is derived from the clock and survives a restart with the arena.
 */
export const arenaStage = (arena, now) => now < arena.liveAt ? 'loading' : 'live';

/** Each player sends one worker into the arena. Its slot is always 1, so a settled wager fills the first bet. */
export const workerOf = (playerId) => playerId + ':1';

export function createArena({ round, bettors, ground = [], liveAt = 0 }, layout, random) {
  const arena = {
    round, liveAt, layout, players: {}, workers: {}, powerups: [], shots: [], events: [],
    ground: ground.map((pile) => ({ ...pile })),
    nextId: 1 + Math.max(0, ...ground.map((pile) => pile.id)),
  };
  for (const { id, bank, bay } of bettors) {
    arena.players[id] = { bay, bank, loaded: 0 };
    const home = homeSpot(layout, bay);
    arena.workers[workerOf(id)] = {
      id: workerOf(id), owner: id, slot: 1, home, x: home.x, y: home.y, dir: null, target: null, face: { x: 0, y: -1 },
      chips: 0, mat: null, stunUntil: 0, immuneUntil: 0, boostUntil: 0, punchReadyAt: 0, frozenUntil: 0, pingReadyAt: 0,
      stunCharges: 0, freezeShots: 0, hits: [],
    };
  }
  spawnPowerups(arena, RULES.powerupsPerPlayer * bettors.length, random);
  return arena;
}

/**
 * Power-ups land anywhere in the three speed bands, never on the mats or in the start row, and clear of each other.
 * A spot is redrawn a few times to find a clear one, then the last draw is kept so the count is always exact.
 */
function spawnPowerups(arena, count, random) {
  const apart = (spot, others, gap) => others.every((other) => Math.hypot(other.x - spot.x, other.y - spot.y) >= gap);
  for (let i = 0; i < count; i += 1) {
    let spot;
    for (let tries = 0; tries < 40; tries += 1) {
      spot = { x: between(FIELD.left, FIELD.right, random), y: between(ARENA.matBottom + RULES.powerupRadius, ARENA.startTop - RULES.powerupRadius, random) };
      if (apart(spot, arena.powerups, 2 * RULES.powerupRadius + 8)) break;
    }
    arena.powerups.push({ id: arena.nextId++, ...spot, kind: randomKind(random) });
  }
}

function heading({ x, y }) {
  const length = Math.hypot(x, y);
  return length ? { x: x / length, y: y / length } : null;
}

/** How far along `way` a worker at `y` walks before it crosses into another speed band. */
function toNextBand(y, way) {
  if (!way.y) return Infinity;
  return Math.min(...ZONE_EDGES.map((edge) => (edge - y) / way.y).filter((along) => along > EDGE));
}

/**
 * Shared with the client, which predicts its own workers with the same step. A step that crosses a band edge is
 * split there, so how long a walk takes does not depend on the tick rate.
 */
export function moveWorker(worker, dtMs, now) {
  if (now < worker.stunUntil) return;
  const goal = worker.dir ? null : worker.target;
  let left = goal ? Math.hypot(goal.x - worker.x, goal.y - worker.y) : Infinity;
  const way = worker.dir ?? (goal && left ? { x: (goal.x - worker.x) / left, y: (goal.y - worker.y) / left } : null);
  if (way) worker.face = { ...way };
  const boosted = now < worker.boostUntil;
  let seconds = dtMs / 1_000;
  while (way && seconds > 0 && left > 0) {
    const speed = walkSpeed(worker.y + way.y * EDGE, boosted);
    const step = Math.min(left, toNextBand(worker.y, way));
    const reach = Math.min(step, speed * seconds);
    worker.x += way.x * reach;
    worker.y += way.y * reach;
    left -= reach;
    seconds = reach < step ? 0 : seconds - reach / speed;
  }
  if (goal && left <= EDGE) Object.assign(worker, goal, { target: null });
  Object.assign(worker, inField(worker));
}

function dropChips(arena, at, chips, from) {
  const spot = inField(at);
  const near = arena.ground.find((pile) => Math.hypot(pile.x - spot.x, pile.y - spot.y) <= RULES.mergeRadius);
  const pile = near ?? { id: arena.nextId++, ...spot, chips: 0 };
  if (!near) arena.ground.push(pile);
  pile.chips = addCash(pile.chips, chips);
  arena.events.push({ type: 'drop', by: from.id, chips, x: pile.x, y: pile.y });
}

function load(arena, worker, wanted) {
  if (!inStartRow(worker)) return;
  const player = arena.players[worker.owner];
  const spare = BigInt(player.bank) - BigInt(player.loaded);
  const asked = BigInt(wanted) - BigInt(worker.chips);
  const extra = asked > spare ? spare : asked;
  if (extra <= 0n) return;
  worker.chips = addCash(worker.chips, extra);
  player.loaded = addCash(player.loaded, extra);
}

function dropOne(arena, target, random) {
  const chip = randomChip(target.chips, random);
  if (!chip) return;
  target.chips = subCash(target.chips, chip);
  const angle = random() * 2 * Math.PI;
  const reach = between(...RULES.scatter, random);
  dropChips(arena, { x: target.x + Math.cos(angle) * reach, y: target.y + Math.sin(angle) * reach }, chip, target);
}

/**
 * The one place that decides what a landed blow does to its target. A blow is a punch, a charged punch (the
 * attacker holds stun charges, and any punch that connects spends one) or a freeze shot. A mat blocks every
 * stun and freeze and only knocks the target back. A frozen target counts as stunned: every blow drops a chip.
 */
function land(arena, attacker, target, now, random, shot = null) {
  const charged = !shot && attacker.stunCharges > 0;
  if (charged) attacker.stunCharges -= 1;
  if (now < target.immuneUntil) return 'immune';
  if (target.mat) {
    const away = (shot ? { x: shot.dx, y: shot.dy } : heading({ x: target.x - attacker.x, y: target.y - attacker.y })) ?? { x: 0, y: 1 };
    const reach = RULES.knockback * (charged ? RULES.chargedKnockback : 1);
    Object.assign(target, inField({ x: target.x + away.x * reach, y: target.y + away.y * reach }));
    target.mat = matAt(arena.layout, target);
    return 'shove';
  }
  if (now < target.frozenUntil) {
    dropOne(arena, target, random);
    return 'smash';
  }
  if (shot) {
    target.hits = [];
    target.frozenUntil = now + RULES.freezeMs;
    target.stunUntil = Math.max(target.stunUntil, target.frozenUntil);
    return 'freeze';
  }
  target.hits = [...target.hits.filter((at) => now - at < RULES.comboWindowMs), now];
  if (!charged && target.hits.length < 2) {
    target.stunUntil = Math.max(target.stunUntil, now + RULES.hitStunMs);
    return 'hit';
  }
  target.hits = [];
  target.stunUntil = now + RULES.fullStunMs;
  target.immuneUntil = now + RULES.immunityMs;
  dropOne(arena, target, random);
  return 'stun';
}

/** A shot flies at the clicked point. With no aim, or a click on the worker itself, it fires the way the worker faces. */
function fire(arena, attacker, aim) {
  attacker.freezeShots -= 1;
  const dir = (aim && heading({ x: aim.x - attacker.x, y: aim.y - attacker.y })) ?? attacker.face;
  arena.shots.push({ id: arena.nextId++, by: attacker.id, x: attacker.x, y: attacker.y, dx: dir.x, dy: dir.y, left: RULES.shotRange });
  arena.events.push({ type: 'shoot', by: attacker.id, x: attacker.x, y: attacker.y });
}

/** An attack is a freeze shot while the worker holds the gun, and a punch otherwise. Both share the cooldown. */
function attack(arena, attacker, aim, now, random) {
  if (now < attacker.stunUntil || now < attacker.punchReadyAt) return;
  attacker.punchReadyAt = now + RULES.punchCooldownMs;
  if (attacker.freezeShots > 0) {
    fire(arena, attacker, aim);
    return;
  }
  let target = null;
  let nearest = RULES.punchRadius;
  for (const rival of Object.values(arena.workers)) {
    const distance = Math.hypot(rival.x - attacker.x, rival.y - attacker.y);
    if (rival.owner !== attacker.owner && distance <= nearest) [target, nearest] = [rival, distance];
  }
  arena.events.push({
    type: 'punch', by: attacker.id, on: target?.id ?? null,
    outcome: target ? land(arena, attacker, target, now, random) : 'whiff',
  });
}

/**
 * A freeze shot flies in a straight line. Each tick sweeps the segment it covers, so a fast shot cannot skip a
 * worker between frames, and it lands on the first rival the segment touches.
 */
function flyShots(arena, dtMs, now, random) {
  const reach = ARENA.workerRadius + RULES.shotRadius;
  for (const shot of [...arena.shots]) {
    const shooter = arena.workers[shot.by];
    const step = Math.min(shot.left, RULES.shotSpeed * dtMs / 1_000);
    let target = null;
    let along = Infinity;
    for (const rival of Object.values(arena.workers)) {
      if (rival.owner === shooter.owner) continue;
      const t = clamp((rival.x - shot.x) * shot.dx + (rival.y - shot.y) * shot.dy, 0, step);
      const miss = Math.hypot(rival.x - shot.x - shot.dx * t, rival.y - shot.y - shot.dy * t);
      if (miss <= reach && t < along) [target, along] = [rival, t];
    }
    if (target) {
      arena.shots.splice(arena.shots.indexOf(shot), 1);
      arena.events.push({ type: 'shot', by: shooter.id, on: target.id, outcome: land(arena, shooter, target, now, random, shot) });
      continue;
    }
    shot.x += shot.dx * step;
    shot.y += shot.dy * step;
    shot.left -= step;
    if (shot.left <= EDGE || shot.x < 0 || shot.x > ARENA.width || shot.y < 0 || shot.y > ARENA.height) {
      arena.shots.splice(arena.shots.indexOf(shot), 1);
      arena.events.push({ type: 'fizzle', by: shooter.id, x: shot.x, y: shot.y });
    }
  }
}

/**
 * A ping marks a spot for every player to see, so players can gang up on a leader. A ping on a rival's worker names
 * it in `on`, which makes it a target that rides on that worker. Anything else, the pinger's own worker included, is
 * a plain ping on the floor. Pings work while loading too, so plans form before the fight.
 */
function ping(arena, worker, at, now) {
  if (now < worker.pingReadyAt) return;
  worker.pingReadyAt = now + RULES.pingCooldownMs;
  const spot = inField(at);
  let on = null;
  let nearest = RULES.pingSnap;
  for (const other of Object.values(arena.workers)) {
    if (other.owner === worker.owner) continue;
    const distance = Math.hypot(other.x - spot.x, other.y - spot.y);
    if (distance <= nearest) [on, nearest] = [other.id, distance];
  }
  arena.events.push({ type: 'ping', by: worker.id, on, x: spot.x, y: spot.y });
}

function collect(arena, worker, now) {
  const reaches = (item, radius) => Math.hypot(item.x - worker.x, item.y - worker.y) <= radius;
  for (const item of arena.powerups.filter((candidate) => reaches(candidate, ARENA.workerRadius + RULES.powerupRadius))) {
    POWERUPS[item.kind].grant(worker, now);
    arena.events.push({ type: 'powerup', kind: item.kind, by: worker.id, x: item.x, y: item.y });
    arena.powerups.splice(arena.powerups.indexOf(item), 1);
  }
  for (const pile of arena.ground.filter((item) => reaches(item, RULES.pickupRadius))) {
    worker.chips = addCash(worker.chips, pile.chips);
    arena.events.push({ type: 'pickup', by: worker.id, chips: pile.chips, x: pile.x, y: pile.y });
    arena.ground.splice(arena.ground.indexOf(pile), 1);
  }
}

/**
 * Advance the arena. `inputs` maps a worker id to `{ dir, target, punch, aim, load, ping }`, each optional:
 * dir and target replace the worker's standing orders, punch (aimed at `aim` when the worker holds the gun),
 * load and ping happen once. While the arena is loading only loads and pings count: movement and attacks are
 * dropped and nothing moves or picks anything up.
 */
export function tick(arena, inputs, dtMs, now, random = Math.random) {
  arena.events = [];
  const workers = Object.values(arena.workers);
  const loading = arenaStage(arena, now) === 'loading';
  for (const worker of workers) {
    const input = inputs[worker.id];
    if (!input) continue;
    if (!loading && input.dir !== undefined) worker.dir = heading(input.dir);
    if (!loading && input.target !== undefined) worker.target = input.target && inField(input.target);
    if (input.load !== undefined) load(arena, worker, input.load);
    if (input.ping) ping(arena, worker, input.ping, now);
  }
  if (loading) return;
  for (const worker of workers) if (inputs[worker.id]?.punch) attack(arena, worker, inputs[worker.id].aim, now, random);
  const liveMs = Math.min(dtMs, now - arena.liveAt);
  for (const worker of workers) {
    moveWorker(worker, liveMs, now);
    worker.mat = matAt(arena.layout, worker);
    if (now >= worker.stunUntil) collect(arena, worker, now);
  }
  flyShots(arena, liveMs, now, random);
}

/**
 * Close the betting. A worker on a mat is that player's $100 base bet there and its chips are the extra
 * wager. Any other worker spills what it carries. `net` is each player's chips still in play minus the
 * cash they took from the bank, so `bank + net` is the balance the normal payout rules settle against.
 */
export function settleArena(arena) {
  arena.events = [];
  const wagers = Object.fromEntries(Object.keys(arena.players).map((id) => [id, [null, null]]));
  const net = Object.fromEntries(Object.entries(arena.players).map(([id, player]) => [id, subCash(0, player.loaded)]));
  for (const worker of Object.values(arena.workers)) {
    worker.dir = worker.target = null;
    if (worker.mat) {
      wagers[worker.owner][worker.slot - 1] = { slotId: worker.mat, extra: worker.chips };
      net[worker.owner] = addCash(net[worker.owner], worker.chips);
    } else if (compareCash(worker.chips, 0) > 0) {
      dropChips(arena, worker, worker.chips, worker);
      worker.chips = 0;
    }
  }
  return { wagers, net, ground: arena.ground };
}

const tenth = (value) => Math.round(value * 10) / 10;
const hundredth = (value) => Math.round(value * 100) / 100;

/** The moving parts, small enough to send every tick. Timers travel as milliseconds remaining. `c` is the exception: it keeps counting below zero after liveAt. */
export function arenaFrame(arena, now, events = []) {
  const left = (until) => Math.max(0, until - now);
  const workers = Object.values(arena.workers);
  const index = new Map(workers.map((worker, i) => [worker.id, i]));
  const mats = new Map(arena.layout.mats.map((mat, i) => [mat.id, i]));
  return {
    t: now, c: arena.liveAt - now,
    w: workers.map((w) => [tenth(w.x), tenth(w.y), w.chips, left(w.stunUntil), left(w.immuneUntil),
      left(w.boostUntil), left(w.punchReadyAt), mats.get(w.mat) ?? -1, w.stunCharges, w.freezeShots, left(w.frozenUntil)]),
    l: Object.values(arena.players).map((player) => player.loaded),
    u: arena.powerups.map(({ id, x, y, kind }) => [id, tenth(x), tenth(y), KINDS.indexOf(kind)]),
    s: arena.shots.map(({ id, x, y, dx, dy }) => [id, tenth(x), tenth(y), hundredth(dx), hundredth(dy)]),
    g: arena.ground.map(({ id, x, y, chips }) => [id, tenth(x), tenth(y), chips]),
    e: events.map((event) => ({ ...event, by: index.get(event.by), ...('on' in event ? { on: index.get(event.on) ?? -1 } : {}) })),
  };
}

export function arenaView(arena, now) {
  return {
    round: arena.round, bays: arena.layout.bays, mats: arena.layout.mats,
    players: Object.entries(arena.players).map(([id, { bay }]) => ({ id, bay })),
    workers: Object.values(arena.workers).map(({ id, owner, slot, home }) => ({ id, owner, slot, home })),
    frame: arenaFrame(arena, now),
  };
}

/** Decode a frame against the view it belongs to. */
export function readFrame(view, frame) {
  return {
    t: frame.t, liveAt: frame.t + frame.c,
    workers: view.workers.map((worker, i) => {
      const [x, y, chips, stun, immune, boost, punch, mat, stunCharges, freezeShots, frozen] = frame.w[i];
      return { ...worker, x, y, chips, stunUntil: frame.t + stun, immuneUntil: frame.t + immune,
        boostUntil: frame.t + boost, punchReadyAt: frame.t + punch, mat: view.mats[mat]?.id ?? null,
        stunCharges, freezeShots, frozenUntil: frame.t + frozen };
    }),
    loaded: Object.fromEntries(view.players.map(({ id }, i) => [id, frame.l[i]])),
    powerups: frame.u.map(([id, x, y, kind]) => ({ id, x, y, kind: KINDS[kind] })),
    shots: frame.s.map(([id, x, y, dx, dy]) => ({ id, x, y, dx, dy })),
    ground: frame.g.map(([id, x, y, chips]) => ({ id, x, y, chips })),
    events: frame.e,
  };
}

const pair = (value) => Array.isArray(value) && value.length === 2;

/**
 * Validate a client message: `{ d: [dx, dy], t: [x, y] | null, p: 1, a: [x, y], l: chips, g: [x, y] }`, every field
 * optional. `a` is where a freeze shot aims and `g` is where a ping lands. Returns null when any field is malformed.
 */
export function parseInput(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const input = {};
  const point = (value) => pair(value) && value.every(Number.isFinite);
  if (raw.d !== undefined) {
    if (!pair(raw.d) || !raw.d.every((n) => n === -1 || n === 0 || n === 1)) return null;
    input.dir = { x: raw.d[0], y: raw.d[1] };
  }
  if (raw.t !== undefined) {
    if (raw.t !== null && !point(raw.t)) return null;
    input.target = raw.t && { x: raw.t[0], y: raw.t[1] };
  }
  if (raw.p !== undefined) {
    if (raw.p !== 1) return null;
    input.punch = true;
  }
  if (raw.a !== undefined) {
    if (!point(raw.a)) return null;
    input.aim = { x: raw.a[0], y: raw.a[1] };
  }
  if (raw.l !== undefined) {
    if (!validCash(raw.l) || BigInt(raw.l) % BigInt(BASE_VALUE) !== 0n) return null;
    input.load = raw.l;
  }
  if (raw.g !== undefined) {
    if (!point(raw.g)) return null;
    input.ping = { x: raw.g[0], y: raw.g[1] };
  }
  return input;
}

/**
 * What a pointer press asks of the worker: a left click attacks (a punch, or a freeze shot at the clicked point
 * while it holds the gun) and a right click pings. A touch has no buttons and no keys, so a tap walks the worker
 * there. Anything else (middle click, back button) does nothing.
 */
export function pointerAction({ button, pointerType }) {
  if (pointerType === 'touch') return 'move';
  return button === 2 ? 'ping' : button === 0 ? 'punch' : null;
}

/** Every input a player sends drives that player's one worker. Later fields in one tick overwrite earlier ones. */
export function queueInput(pending, playerId, input) {
  Object.assign(pending[workerOf(playerId)] ??= {}, input);
  return pending;
}
