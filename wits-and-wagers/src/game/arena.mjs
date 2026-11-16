import { BASE_VALUE, addCash, compareCash, moneyValue, randomChip, subCash, validCash } from './money.mjs';

// The PVP betting arena. Everything is in arena units: the client scales them to the screen.
// y grows downward: the alley is above the mats, the start row is the very bottom.
export const ARENA = Object.freeze({
  width: 1600, height: 800, workerRadius: 20,
  matTop: 60, matBottom: 220,
  startTop: 690, spawnY: 725,
});

export const RULES = Object.freeze({
  loadMs: 3_000, crossMs: 10_000,
  boostsPerPlayer: [1.5, 3], boostMs: 3_000, boostFactor: 1.5, boostRadius: 16,
  punchCooldownMs: 1_000, punchRadius: 64, knockback: 64,
  hitStunMs: 350, comboWindowMs: 1_000, fullStunMs: 1_200, immunityMs: 500,
  pickupRadius: 30, scatter: [44, 68], mergeRadius: 26,
});

/** Units per second: a straight unboosted walk from the spawn line to the mats takes crossMs. */
export const SPEED = (ARENA.spawnY - ARENA.matBottom) / (RULES.crossMs / 1_000);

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

export function homeSpot(layout, bay, slot) {
  const width = (FIELD.right - FIELD.left) / layout.bays;
  const offset = Math.min(width / 4, 2.2 * ARENA.workerRadius);
  return { x: FIELD.left + (bay + .5) * width + (slot === 1 ? -offset : offset), y: ARENA.spawnY };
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

export function createArena({ round, bettors, ground = [], liveAt = 0 }, layout, random) {
  const arena = {
    round, liveAt, layout, players: {}, workers: {}, boosts: [], events: [],
    ground: ground.map((pile) => ({ ...pile })),
    nextId: 1 + Math.max(0, ...ground.map((pile) => pile.id)),
  };
  for (const { id, bank, bay } of bettors) {
    arena.players[id] = { bay, bank, loaded: 0 };
    for (const slot of [1, 2]) {
      const home = homeSpot(layout, bay, slot);
      arena.workers[id + ':' + slot] = {
        id: id + ':' + slot, owner: id, slot, home, x: home.x, y: home.y, dir: null, target: null,
        chips: 0, mat: null, stunUntil: 0, immuneUntil: 0, boostUntil: 0, punchReadyAt: 0, hits: [],
      };
    }
  }
  const count = Math.round(between(...RULES.boostsPerPlayer, random) * bettors.length);
  for (let i = 0; i < count; i += 1) {
    arena.boosts.push({
      id: arena.nextId++,
      x: between(FIELD.left + 30, FIELD.right - 30, random),
      y: between(ARENA.matBottom + 50, ARENA.startTop - 50, random),
    });
  }
  return arena;
}

function heading({ x, y }) {
  const length = Math.hypot(x, y);
  return length ? { x: x / length, y: y / length } : null;
}

/** Shared with the client, which predicts its own workers with the same step. */
export function moveWorker(worker, dtMs, now) {
  if (now < worker.stunUntil) return;
  const reach = SPEED * (now < worker.boostUntil ? RULES.boostFactor : 1) * dtMs / 1_000;
  if (worker.dir) {
    worker.x += worker.dir.x * reach;
    worker.y += worker.dir.y * reach;
  } else if (worker.target) {
    const dx = worker.target.x - worker.x;
    const dy = worker.target.y - worker.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= reach) {
      Object.assign(worker, worker.target, { target: null });
    } else {
      worker.x += dx / distance * reach;
      worker.y += dy / distance * reach;
    }
  }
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

// The one place that decides what a landed punch does to its target.
function land(arena, attacker, target, now, random) {
  if (now < target.immuneUntil) return 'immune';
  if (target.mat) {
    const away = heading({ x: target.x - attacker.x, y: target.y - attacker.y }) ?? { x: 0, y: 1 };
    Object.assign(target, inField({ x: target.x + away.x * RULES.knockback, y: target.y + away.y * RULES.knockback }));
    target.mat = matAt(arena.layout, target);
    return 'shove';
  }
  target.hits = [...target.hits.filter((at) => now - at < RULES.comboWindowMs), now];
  if (target.hits.length < 2) {
    target.stunUntil = Math.max(target.stunUntil, now + RULES.hitStunMs);
    return 'hit';
  }
  target.hits = [];
  target.stunUntil = now + RULES.fullStunMs;
  target.immuneUntil = now + RULES.immunityMs;
  const chip = randomChip(target.chips, random);
  if (chip) {
    target.chips = subCash(target.chips, chip);
    const angle = random() * 2 * Math.PI;
    const reach = between(...RULES.scatter, random);
    dropChips(arena, { x: target.x + Math.cos(angle) * reach, y: target.y + Math.sin(angle) * reach }, chip, target);
  }
  return 'stun';
}

function punch(arena, attacker, now, random) {
  if (now < attacker.stunUntil || now < attacker.punchReadyAt) return;
  attacker.punchReadyAt = now + RULES.punchCooldownMs;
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

function collect(arena, worker, now) {
  const reaches = (item, radius) => Math.hypot(item.x - worker.x, item.y - worker.y) <= radius;
  for (const boost of arena.boosts.filter((item) => reaches(item, ARENA.workerRadius + RULES.boostRadius))) {
    worker.boostUntil = now + RULES.boostMs;
    arena.events.push({ type: 'boost', by: worker.id, x: boost.x, y: boost.y });
    arena.boosts.splice(arena.boosts.indexOf(boost), 1);
  }
  for (const pile of arena.ground.filter((item) => reaches(item, RULES.pickupRadius))) {
    worker.chips = addCash(worker.chips, pile.chips);
    arena.events.push({ type: 'pickup', by: worker.id, chips: pile.chips, x: pile.x, y: pile.y });
    arena.ground.splice(arena.ground.indexOf(pile), 1);
  }
}

/**
 * Advance the arena. `inputs` maps a worker id to `{ dir, target, punch, load }`, each optional:
 * dir and target replace the worker's standing orders, punch and load happen once. While the arena is loading
 * only loads count: movement and punches are dropped and nothing moves or picks anything up.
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
  }
  if (loading) return;
  for (const worker of workers) if (inputs[worker.id]?.punch) punch(arena, worker, now, random);
  const liveMs = Math.min(dtMs, now - arena.liveAt);
  for (const worker of workers) {
    moveWorker(worker, liveMs, now);
    worker.mat = matAt(arena.layout, worker);
    if (now >= worker.stunUntil) collect(arena, worker, now);
  }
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

/** The moving parts, small enough to send every tick. Timers travel as milliseconds remaining. `c` is the exception: it keeps counting below zero after liveAt. */
export function arenaFrame(arena, now, events = []) {
  const left = (until) => Math.max(0, until - now);
  const workers = Object.values(arena.workers);
  const index = new Map(workers.map((worker, i) => [worker.id, i]));
  const mats = new Map(arena.layout.mats.map((mat, i) => [mat.id, i]));
  return {
    t: now, c: arena.liveAt - now,
    w: workers.map((w) => [tenth(w.x), tenth(w.y), w.chips, left(w.stunUntil), left(w.immuneUntil),
      left(w.boostUntil), left(w.punchReadyAt), mats.get(w.mat) ?? -1]),
    l: Object.values(arena.players).map((player) => player.loaded),
    b: arena.boosts.map(({ id, x, y }) => [id, tenth(x), tenth(y)]),
    g: arena.ground.map(({ id, x, y, chips }) => [id, tenth(x), tenth(y), chips]),
    e: events.map((event) => ({ ...event, by: index.get(event.by), ...(event.type === 'punch' ? { on: index.get(event.on) ?? -1 } : {}) })),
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
      const [x, y, chips, stun, immune, boost, punch, mat] = frame.w[i];
      return { ...worker, x, y, chips, stunUntil: frame.t + stun, immuneUntil: frame.t + immune,
        boostUntil: frame.t + boost, punchReadyAt: frame.t + punch, mat: view.mats[mat]?.id ?? null };
    }),
    loaded: Object.fromEntries(view.players.map(({ id }, i) => [id, frame.l[i]])),
    boosts: frame.b.map(([id, x, y]) => ({ id, x, y })),
    ground: frame.g.map(([id, x, y, chips]) => ({ id, x, y, chips })),
    events: frame.e,
  };
}

const pair = (value) => Array.isArray(value) && value.length === 2;

/**
 * Validate a client message: `{ d: [dx, dy], t: [x, y] | null, p: bits, l: [chips | null, chips | null] }`,
 * every field optional. Returns null when any field is malformed.
 */
export function parseInput(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const input = {};
  if (raw.d !== undefined) {
    if (!pair(raw.d) || !raw.d.every((n) => n === -1 || n === 0 || n === 1)) return null;
    input.dir = { x: raw.d[0], y: raw.d[1] };
  }
  if (raw.t !== undefined) {
    if (raw.t !== null && !(pair(raw.t) && raw.t.every(Number.isFinite))) return null;
    input.target = raw.t && { x: raw.t[0], y: raw.t[1] };
  }
  if (raw.p !== undefined) {
    if (![1, 2, 3].includes(raw.p)) return null;
    input.punch = raw.p;
  }
  if (raw.l !== undefined) {
    if (!pair(raw.l) || !raw.l.every((chips) => chips === null || (validCash(chips) && BigInt(chips) % BigInt(BASE_VALUE) === 0n))) return null;
    input.load = raw.l;
  }
  return input;
}

/**
 * What a pointer press asks of worker 2: a right click moves it, a left click punches, and a touch has no
 * buttons so a tap moves it. Anything else (middle click, back button) does nothing.
 */
export function pointerAction({ button, pointerType }) {
  if (pointerType === 'touch') return 'move';
  return button === 2 ? 'move' : button === 0 ? 'punch' : null;
}

/** The control binding: movement keys steer worker 1, the pointer steers worker 2 (see pointerAction). */
export function queueInput(pending, playerId, input) {
  const orders = [1, 2].map((slot) => pending[playerId + ':' + slot] ??= {});
  if (input.dir) orders[0].dir = input.dir;
  if (input.target !== undefined) orders[1].target = input.target;
  orders.forEach((order, i) => {
    if (input.punch & (1 << i)) order.punch = true;
    if (input.load?.[i] != null) order.load = input.load[i];
  });
  return pending;
}
