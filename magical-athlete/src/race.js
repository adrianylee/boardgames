// One race, as a state machine over an explicit event queue.
//
// g.race.queue holds plain JSON events. run() shifts the front event, lets its handler emit follow-up
// events, and puts those at the FRONT of the queue, so every trigger resolves depth-first before the
// thing that was already waiting. A racer power never touches the queue directly: it is an entry in
// RACERS (./racers.js) whose phase hooks emit events through the helpers exported here.
//
// Ordering (rulebook p.15 and "fiddly details" p.23):
//   1. racetrack spaces, 2. the racer whose turn it is, 3. the other racers clockwise.
//   holders() walks racers in exactly that order, and handlers emit track effects first.
// A player decision is an `ask` event: the loop stops with g.race.prompt set, and answer() resumes it.
//
// Squares are physical (0..30) everywhere. race.goal is the square racers run to: 30, or 0 once Scammer
// has swapped the lines. "Forward" is toward the goal, and every rule that compares racers reads
// prog() (distance run so far), never raw pos.
//
// fx events the client animates (each also gets q, a running sequence number):
//   turn {r}  power {r,p,d}  dice {r,dice,why,void?,pool?,keep?}  spin {r,c,hit}  nomove {r,why}
//   move {r,from,path,riders,main,src,by}  warp {r,from,to,src,by}  swap {a,b,pa,pb,src,by}  bump {r,by,to}
//   block {r,by}  special {kind,r,at,n?}  portal {r,from,to,pair}  star {r,at}  hog {r}  twist {id,by}
//   trip {r,src}  recover {r}  out {r,src}  finish {r,place,last?}  pts {owner,n,r,why}  end {why}
//   gain, transform, guess, predict, cheat, spray, trade (racer powers, see racers.js)
// Added with the custom racers and the six new maps:
//   scam {r,x,goal}        Scammer r swaps Start and Finish because leader x ended a turn near the line
//   immune {r,by}          an effect of `by` (a racer key or 'map') bounced off Ghost r
//   tramp {at}             a trampoline appears (Bouncy Boulevard)
//   bounce {r,at,kind,to,d?}  kind 'tramp' (a move, src 'tramp', follows) or 'mystery' (die d; a warp, src 'mystery', follows)
//   mud {r,at}             r's move ended in a mud hole (Muddy Madness)
//   crumble {at,r}         the ledge at `at` became a hole as r left it (Crumbling Canyon)
//   fall {r,at}            r stopped in a hole; a warp to the Start (src 'canyon') and a trip follow
//   terrain {r,at,kind}    r starts its turn on an 'oasis', 'dune' or 'gulch'
//   gulch {r,x,n}          r spends its roll shoving x back n (Griefing Gauntlet); a move, src 'gulch', follows
//   round {n}              every racer has had a turn
//   magnet {r,x,dir}       r is pulled 1 square toward x (Magnetic Meadows); dir is +1 or -1 in square numbers
//   trap {r,at}            Trapper r sets its trap        snap {r,at,by}   r springs the trap of `by`
//   bingo {r,n}            Bingo Caller r names its number   jackpot {r,dice,hit}  Jackpot's three dice
// Round 2:
//   build {r,n,d}  launch {r,n,d}   Melara banks a rocket stage (n stages, bonus d) / spends them on a main move
//   shortstaff {r,n}                the Pharmacist skips the n-th main move; every other racer moves back 3
//   taunt {r,x,d}                   Sofia moves d (+1, or -1 when she is x) because x is alone in last place
//   objection {r,x,was,now,trip}    Richard makes x roll again after x's main move passed him
//   scenic {r,at,kind}              Derrick ignores a harmful board effect
//   bounce gains chain (1, 2, 3...) for chained trampolines
// `by` on move, warp and swap is the racer whose power caused it, 'map' for a map rule, else null.
//
// The final-die rule: nothing reacts to a main-move die before it is final. `number` fixes which die is
// taken (after every reroll and any doubled pool), `faceDie` lets the roller turn that die over
// (Mirrorball), and only then does `final` fire the mainRolled reactions, once.
import { RACERS } from './racers.js';
import { FIN, TWIST_SQUARE, TWIST_IDS, DOTS, dot, layout, MAP_RULES } from './boards.js';

export const GOLD = [3, 4, 5, 6], SILVER = [1, 2, 3, 4];
// MAX_TURNS is an online safeguard, not a printed rule: a race that long is being forced in circles.
// From CALL_AFTER turns on, the host may call the race off, as a table referee would.
const LIMIT = 6000, MAX_TURNS = 600;
export const CALL_AFTER = 150;
const TRIGGERS = new Set(['power', 'stopped', 'passed', 'moved', 'tripped', 'hook', 'call', 'turnEnd']);
// Events that act on a racer. emit() stamps them with the racer whose power is running, so the
// target can tell another racer's power from its own or from plain movement.
const STAMPED = new Set(['move', 'warp', 'swap', 'trip', 'out']);
const fail = (m) => { throw Error(m); };

// ---------- random (mulberry32 with its state kept in the game) ----------
export function rnd(g) {
  const a = (g.rs = (g.rs + 0x6d2b79f5) >>> 0);
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
// g.rig (and g.rigTwist for the twist card) are test seams: queued die faces are used before the rng.
export const d6 = (g) => (g.rig?.length ? g.rig.shift() : 1 + Math.floor(rnd(g) * 6));

// ---------- emitting ----------
// OUT collects what the running handler emits; NOW is the game being resolved. A power's burst is
// shown the moment it is announced, while its `power` event (which Scoocher reacts to) waits its turn.
let OUT = [], NOW = null, ACTOR = null;
export const emit = (...evs) => {
  for (const e of evs.flat(3)) {
    if (!e) continue;
    if (e.t === 'power') fx(NOW, { t: 'power', r: e.r, p: e.p, d: e.d ?? null });
    if (ACTOR && e.by === undefined && STAMPED.has(e.t)) e.by = ACTOR;
    OUT.push(e);
  }
};
// Run a power of racer r: whatever it emits is r's doing.
function use(r, fn) { const was = ACTOR; ACTOR = r.key; try { return fn(); } finally { ACTOR = was; } }
export const fx = (g, o) => { g.race.fx.push({ ...o, q: ++g.race.seq }); };
export const say = (g, text) => { g.log.push(text); if (g.log.length > 80) g.log.splice(0, g.log.length - 80); };
export const nm = (r) => RACERS[r.id].name;

export const mark = (r, p, o) => ({ t: 'power', r: r.key, p, ...o });
export const move = (r, n, o) => ({ t: 'move', r: r.key, n, ...o });
export const warp = (r, to, o) => ({ t: 'warp', r: r.key, to, ...o });
export const trip = (r, o) => ({ t: 'trip', r: r.key, ...o });
export const knock = (r, o) => ({ t: 'out', r: r.key, ...o });
export const call = (r, p, k, o) => ({ t: 'call', r: r.key, p, k, ...o });
export const roll = (r, why, then, n) => ({ t: 'roll', r: r.key, why, then, n });
export const ask = (r, p, k, o) => ({ t: 'ask', who: o.who ?? r.owner, r: r.key, p, k, ui: o.ui, opts: o.opts, none: !!o.none, text: o.text, data: o.data ?? null });
export const yn = (r, p, k, text, data) => ask(r, p, k, { ui: 'yn', opts: [true, false], text, data });
export function pts(g, owner, n, r, why) {
  const pl = g.players[owner], before = pl.points;
  pl.points = Math.max(0, pl.points + n);
  if (pl.points !== before) { fx(g, { t: 'pts', owner, n: pl.points - before, r: r?.key ?? null, why }); g.race.earned[owner] = (g.race.earned[owner] ?? 0) + pl.points - before; }
}

// ---------- queries ----------
export const RC = (g, key) => g.race.racers[key];
export const live = (r) => !!r && r.status === 'racing';
export const everyone = (g) => g.race.order.map((k) => g.race.racers[k]);
// Racing racers, clockwise from the racer whose turn it is.
export function inOrder(g) {
  const { order, cur, racers } = g.race, n = order.length, s = Math.max(cur, 0), out = [];
  for (let i = 0; i < n; i++) { const r = racers[order[(s + i) % n]]; if (live(r)) out.push(r); }
  return out;
}
export const others = (g, me) => inOrder(g).filter((r) => r !== me);
export const at = (g, pos, except) => inOrder(g).filter((r) => r.pos === pos && r !== except);
// ---------- direction (Scammer can swap the lines) ----------
// +1 while the goal is square 30, -1 once it is square 0.
export const fwd = (g) => (g.race.goal === 0 ? -1 : 1);
export const startSq = (g) => FIN - g.race.goal;
// Squares run from the Start to `pos`. It is its own inverse: progAt(g, 25) is the square 25 steps in.
export const progAt = (g, pos) => (g.race.goal === 0 ? FIN - pos : pos);
export const prog = (g, r) => progAt(g, r.pos);
export function lead(g) { const l = inOrder(g), top = Math.max(...l.map((r) => prog(g, r))); return l.filter((r) => prog(g, r) === top); }
export function last(g) { const l = inOrder(g), low = Math.min(...l.map((r) => prog(g, r))); return l.filter((r) => prog(g, r) === low); }
// The next racing racer to the left (clockwise) of `me`; prefers another player's racer.
export function leftOf(g, me, alsoKey) {
  const { order, racers } = g.race, i = order.indexOf(me.key), ring = [];
  for (let k = 1; k < order.length; k++) { const r = racers[order[(i + k) % order.length]]; if (live(r) || r.key === alsoKey) ring.push(r); }
  return ring.find((r) => r.owner !== me.owner) ?? ring[0] ?? null;
}

const own = (r) => r.powers.concat(r.extra);
function copied(g, r) {
  const src = r.copy && g.race.racers[r.copy];
  return live(src) ? src.powers.filter((p) => !RACERS[p].copies) : [];
}
// Powers printed on or attached to a racer, before <NULL> is considered.
export function rawPowers(g, r) { const o = own(r); return o.some((p) => RACERS[p].copies) ? o.concat(copied(g, r)) : o; }
// <NULL>: a racer ahead of a racer with a `voids` power has no powers. A copied void never blanks the
// racer it was copied from ("their power takes priority", MA p.24 Copy Cat).
function voided(g, r) {
  if (immune(g, r)) return false;
  for (const y of everyone(g)) {
    if (y === r || !live(y) || prog(g, y) >= prog(g, r)) continue;
    if (own(y).some((p) => RACERS[p].voids)) return true;
    if (y.copy !== r.key && rawPowers(g, y).some((p) => RACERS[p].voids)) return true;
  }
  return false;
}
export const powersOf = (g, r) => (live(r) && !voided(g, r) ? rawPowers(g, r) : []);
// Ghost: nothing another racer or the map does reaches this racer. Read from the raw powers, so it cannot be voided.
export const immune = (g, r) => live(r) && rawPowers(g, r).some((p) => RACERS[p].immune);
// True (and shown) when `ev` is someone else's doing and bounces off r.
function shielded(g, r, ev) {
  if (ev.by == null || ev.by === r.key || !immune(g, r)) return false;
  fx(g, { t: 'immune', r: r.key, by: ev.by });
  return true;
}
const NO_RULES = {};
const mapFor = (g, r) => (immune(g, r) ? NO_RULES : MAP_RULES[g.race.board] ?? NO_RULES);
export const has = (g, r, p) => powersOf(g, r).includes(p);
// Derrick: harmful board effects pass this racer by. Unlike Ghost it is an ordinary power, so <NULL> can blank it.
export const hardy = (g, r) => powersOf(g, r).some((p) => RACERS[p].scenic);
export const tumbles = (g, r) => powersOf(g, r).some((p) => RACERS[p].tumble);
export function scenic(g, r, at, kind) {
  if (!hardy(g, r)) return false;
  fx(g, { t: 'scenic', r: r.key, at, kind });
  return true;
}
// Every (racer, power) pair whose power defines `hook`, in resolution order.
export function holders(g, hook) {
  const out = [];
  for (const r of inOrder(g)) for (const p of powersOf(g, r)) if (RACERS[p][hook] !== undefined) out.push({ r, p });
  return out;
}
function refreshCopies(g) {
  for (const r of everyone(g)) {
    if (!live(r) || !own(r).some((p) => RACERS[p].copies)) continue;
    const top = Math.max(...inOrder(g).map((x) => prog(g, x))), ring = leftRing(g, r).filter((o) => prog(g, o) === top);
    if (!ring.some((o) => o.key === r.copy)) r.copy = ring[0]?.key ?? null;
  }
}
function leftRing(g, me) {
  const { order, racers } = g.race, i = order.indexOf(me.key), ring = [];
  for (let k = 1; k < order.length; k++) { const r = racers[order[(i + k) % order.length]]; if (live(r)) ring.push(r); }
  return ring;
}
export const copyChoices = (g, me) => { const top = Math.max(...inOrder(g).map((x) => prog(g, x))); return leftRing(g, me).filter((o) => prog(g, o) === top); };
const hogsOf = (g, r) => g.race.hogs.filter((h) => h.rider === r.key);
const special = (g, i) => g.race.specials.find((s) => s.i === i);

// ---------- setup ----------
const blankTurn = (r) => ({ r: r?.key ?? null, start: r?.pos ?? 0, fired: {}, gen: 0, crit: {}, magic: 0, monger: false, skip: false, portal: false, plan: null, dice: null, tripRoll: false });
// entries: [{ id, owner }] in turn order. The first entry takes the first turn.
export function createRace(g, entries, board, no) {
  const racers = {}, order = [];
  entries.forEach((e, i) => {
    const key = 'r' + i;
    racers[key] = { key, id: e.id, owner: e.owner, pos: 0, tripped: false, status: 'racing', place: 0, powers: [e.id], extra: [], mem: {}, turns: 0, copy: null, were: false, as: null };
    order.push(key);
  });
  g.race = { no, board, ...layout(board, () => rnd(g)), goal: FIN, scammed: false, traps: [], round: [], roundNo: 0, lastRoll: null, twist: null, racers, order, cur: -1, turnNo: 0, turn: blankTurn(null), queue: [], prompt: null,
    placed: [], outs: [], hogs: [], over: false, why: null, cancelled: false, sweep: null, dived: false, nextUp: null, streak: [], frozen: [], choices: 0, stack: [], hold: null, stuck: false, earned: {}, fx: [], seq: g.race?.seq ?? 0 };
  for (const key of order) for (const p of racers[key].powers) if (RACERS[p].setup) g.race.queue.push({ t: 'hook', h: 'setup', r: key, p });
  refreshCopies(g);
  run(g);
}

// ---------- the loop ----------
function digest(text) { let a = 0x811c9dc5, b = 0x1b873593; for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b + c, 0x5bd1e995) ^ (b >>> 13); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }
// An event plus everything it can read. Dice state is included, so a fresh roll is never a repeat.
function signature(g, ev) {
  const { racers, order, turn, twist, hogs, nextUp, goal, map, traps } = g.race;
  return JSON.stringify([ev, order.map((k) => { const r = racers[k]; return [r.pos, r.tripped, r.status, r.owner, r.copy, r.were, r.extra.length, r.powers.length, r.mem]; }), turn, twist, hogs, nextUp, goal, map, traps, g.rs, g.rig?.length ?? 0, g.players.map((p) => p.points)]);
}
export function run(g) {
  const race = g.race, stack = race.stack;
  let n = 0;
  NOW = g;
  while (!race.prompt && !race.over) {
    if (!race.queue.length) { beginTurn(g); continue; }
    if (++n > LIMIT) { race.stuck = 'events'; endRace(g, 'stuck'); break; }
    const ev = race.queue.shift(), rest = race.queue.length, sig = digest(signature(g, ev));
    // Follow-ups go to the front of the queue, so an event is still resolving while the queue is longer
    // than it was when that event was taken. `stack` is therefore the chain of causes of `ev`. It lives
    // in the race state so that a chain which pauses on a player's decision is still one chain.
    while (stack.length && stack.at(-1).rest > rest) stack.pop();
    // Rule p.23 #5: the same event in the same state, caused by itself, is an infinite loop.
    // It has been completed once, so it stops here.
    // Only triggers are cut. A racer that is already moving or stopping always finishes doing so.
    if (TRIGGERS.has(ev.t) && stack.some((a) => a.sig === sig)) { race.loops = (race.loops ?? 0) + 1; continue; }
    stack.push({ sig, rest });
    OUT = [];
    HANDLERS[ev.t](g, ev);
    race.queue.unshift(...OUT);
    OUT = [];
    if (race.over) break;
    refreshCopies(g);
    checkLast(g);
  }
}
function beginTurn(g) {
  const race = g.race, n = race.order.length;
  race.stack = [];
  // Rule p.23 #5: a race nobody can finish ends at once, and only racers already home score.
  if (race.turnNo >= MAX_TURNS) { race.stuck = 'turns'; return endRace(g, 'stuck'); }
  // No die was rolled and no real choice was made since this exact position last came up, twice over:
  // nothing can ever change.
  const frozen = JSON.stringify([race.cur, race.nextUp, g.rs, race.choices, everyone(g).map((r) => [r.pos, r.tripped, r.status]), g.players.map((p) => p.points)]);
  if (race.frozen.filter((f) => f === frozen).length >= 2) { race.stuck = 'frozen'; say(g, 'Nobody can move any more. The race ends here.'); return endRace(g, 'stuck'); }
  race.frozen.push(frozen);
  if (race.frozen.length > 40) race.frozen.shift();
  let idx = -1;
  // An extra turn that starts from the same position for the fifth time in one run of extra turns is a
  // loop (bad luck alone does not repeat that often), so it stops and play passes on (rule p.23 #5).
  if (race.nextUp && live(RC(g, race.nextUp))) {
    const sig = race.nextUp + JSON.stringify(everyone(g).map((r) => [r.pos, r.tripped, r.status]).concat(g.players.map((p) => p.points)));
    if (race.streak.filter((x) => x === sig).length >= 4) { race.nextUp = null; say(g, 'That extra turn keeps repeating, so play passes on.'); }
    else { race.streak.push(sig); idx = race.order.indexOf(race.nextUp); }
  }
  if (idx < 0) race.streak = [];
  if (idx < 0) for (let k = 1; k <= n; k++) { const i = (race.cur + k + n) % n; if (live(race.racers[race.order[i]])) { idx = i; break; } }
  race.nextUp = null;
  if (idx < 0) return endRace(g, 'empty');
  race.cur = idx; race.turnNo++;
  const r = race.racers[race.order[idx]];
  r.turns++;
  race.turn = blankTurn(r);
  fx(g, { t: 'turn', r: r.key });
  mapFor(g, r).turnStart?.(g, r);
  race.queue.push(...powersOf(g, r).filter((p) => RACERS[p].turnStart).map((p) => ({ t: 'hook', h: 'turnStart', r: r.key, p })), { t: 'turnBegin', r: r.key }, { t: 'main', r: r.key }, { t: 'turnEnd', r: r.key });
}
// Rule p.23 #6: one racer left takes the next place and the race ends.
function checkLast(g) {
  const race = g.race, alive = everyone(g).filter(live);
  if (race.over || race.order.length < 2 || alive.length > 1 || race.placed.length >= 2) return;
  if (alive.length === 1 && race.placed.length < 2) { const r = alive[0]; r.status = 'finished'; r.place = race.placed.push(r.key); fx(g, { t: 'finish', r: r.key, place: r.place, last: true }); say(g, `${nm(r)} is the only racer left and takes ${r.place === 1 ? '1st' : '2nd'}.`); }
  endRace(g, 'last');
}
export function callOff(g) {
  if (g.race.over) return;
  g.race.stuck = 'called';
  say(g, 'The host calls the race off: nobody was getting anywhere.');
  endRace(g, 'stuck');
}
export function endRace(g, why) {
  const race = g.race;
  if (race.over) return;
  for (const { r, p } of holders(g, 'raceEnd')) use(r, () => RACERS[p].raceEnd(g, r));
  race.over = true; race.why = why; race.queue = []; race.prompt = null; race.hold = null;
  const [first, second] = race.placed.map((k) => race.racers[k]);
  if (first) pts(g, first.owner, GOLD[race.no], first, 'gold');
  if (second) pts(g, second.owner, SILVER[race.no], second, 'silver');
  else if (first && race.sweep === first.key) pts(g, first.owner, SILVER[race.no], first, 'silver');
  fx(g, { t: 'end', why });
}

// ---------- prompts ----------
export function answer(g, player, v) {
  const race = g.race, pr = race.prompt;
  if (!pr) fail('Nothing to decide right now.');
  if (pr.who !== player) fail('That decision belongs to another player.');
  if (pr.ui === 'main') {
    const o = pr.opts.find((x) => x.o === v?.o) ?? fail('Pick one of the offered actions.');
    if (o.targets && !o.targets.includes(v.target)) fail('Pick one of the highlighted racers.');
    if (o.nums && !o.nums.includes(v.n)) fail('Pick a number from 1 to 6.');
  } else if (!(pr.opts.includes(v) || (pr.none && v === null))) fail('That is not one of the choices.');
  if (pr.ui === 'main' ? pr.opts.length > 1 || pr.opts[0].targets || pr.opts[0].nums : pr.opts.length + (pr.none ? 1 : 0) > 1) race.choices++;
  race.prompt = null;
  OUT = []; NOW = g;
  const me = RC(g, pr.r);
  if (pr.p === '_') CORE[pr.k](g, v, pr);
  else if (pr.p === '@') MAP_RULES[race.board].on[pr.k](g, me, v, pr.data ?? {});
  else use(me, () => RACERS[pr.p].on[pr.k](g, me, v, pr.data ?? {}));
  race.queue.unshift(...OUT);
  OUT = [];
  refreshCopies(g);
  run(g);
}
// A random legal answer. Tests and the interaction sweep drive whole races with it.
export function autoAnswer(g, rng = Math.random) {
  const pr = g.race.prompt, pick = (a) => a[Math.floor(rng() * a.length)];
  if (pr.ui !== 'main') return pick(pr.none ? [...pr.opts, null] : pr.opts);
  const o = pick(pr.opts), v = { o: o.o };
  if (o.targets) v.target = pick(o.targets);
  if (o.nums) v.n = pick(o.nums);
  return v;
}

const CORE = {
  main(g, v, pr) {
    const r = RC(g, pr.r), T = g.race.turn;
    if (v.o === 'roll') emit(roll(r, 'main', { t: 'rolled', r: r.key, gen: ++T.gen, st: 0 }));
    else use(r, () => RACERS[v.o].alt(g, r, v));
  },
  reroll(g, v, pr) {
    const r = RC(g, pr.r), T = g.race.turn;
    if (v === 'keep') return emit({ t: 'rolled', r: r.key, gen: T.gen, st: 1, dice: T.dice });
    const [p, hk] = v.split(':');
    use(RC(g, hk), () => RACERS[p].useReroll(g, RC(g, hk), r, T));
    emit(roll(r, 'main', { t: 'rolled', r: r.key, gen: ++T.gen, st: 0 }));
  },
  die(g, v, pr) { emit({ t: 'number', r: pr.r, v }); },
  ride(g, v, pr) { if (v && g.race.hold) { g.race.hold.riders.push(pr.r); emit(mark(RC(g, pr.r), pr.data.p)); } },
};
// Start a main move that does not come from a die (Long Legs, Mole, Cheatah).
export function planMain(g, r, base) { g.race.turn.plan = newPlan(base, false); emit({ t: 'mainMove', r: r.key }); }
const newPlan = (v, rolled) => ({ v, base: v, mult: 1, dir: 1, cancel: v == null, rolled, fixed: !rolled, post: [] });

// ---------- handlers ----------
const HANDLERS = {
  hook(g, ev) {
    const r = RC(g, ev.r);
    if (ev.h === 'setup' ? live(r) : has(g, r, ev.p)) use(r, () => RACERS[ev.p][ev.h](g, r, ev));
  },
  call(g, ev) { const r = RC(g, ev.r); use(r, () => RACERS[ev.p].on[ev.k](g, r, ev)); },
  map(g, ev) { MAP_RULES[g.race.board].on[ev.k](g, ev); },
  // Powers that watch every racer's turn begin (the racer's own turnStart powers have already run).
  turnBegin(g, ev) { emit(holders(g, 'anyTurnStart').filter(({ r }) => r.key !== ev.r).map(({ r, p }) => ({ t: 'hook', h: 'anyTurnStart', r: r.key, p, x: ev.r }))); },
  ask(g, ev) {
    if (!ev.opts.length || !live(RC(g, ev.r))) return;
    const { t, ...pr } = ev;
    g.race.prompt = pr;
  },
  power(g, ev) {
    for (const { r, p } of holders(g, 'onPower')) if (r.key !== ev.r) use(r, () => RACERS[p].onPower(g, r, ev));
  },

  main(g, ev) {
    const r = RC(g, ev.r), T = g.race.turn;
    if (!live(r) || T.portal) return;
    if (T.skip) { fx(g, { t: 'nomove', r: r.key, why: 'skip' }); return; }
    if (r.tripped) {
      if (!powersOf(g, r).some((p) => RACERS[p].rollsTripped)) { r.tripped = false; fx(g, { t: 'recover', r: r.key }); say(g, `${nm(r)} is tripped, skips the main move and stands back up.`); return; }
      T.tripRoll = true;
    }
    emit(powersOf(g, r).filter((p) => RACERS[p].preMain).map((p) => ({ t: 'hook', h: 'preMain', r: r.key, p })), { t: 'mainAsk', r: r.key });
  },
  mainAsk(g, ev) {
    const r = RC(g, ev.r);
    if (!live(r) || g.race.turn.portal) return;
    // A preMain power may have called the main move off (the Pharmacist); it has already said so.
    if (g.race.turn.skip) return;
    const opts = [{ o: 'roll' }], ctl = { noRoll: false };
    for (const p of powersOf(g, r)) use(r, () => RACERS[p].mainOptions?.(g, r, opts, ctl));
    if (ctl.noRoll) opts.shift();
    emit(ask(r, '_', 'main', { ui: 'main', opts, text: `${nm(r)}: roll for your main move` }));
  },
  roll(g, ev) {
    const r = RC(g, ev.r);
    if (!live(r)) return;
    let count = ev.n ?? 1, keep = null;
    if (ev.why === 'main') {
      for (const p of powersOf(g, r)) count = Math.max(count, RACERS[p].dice ?? 1);
      keep = mapFor(g, r).mainDice?.(g, r, count) ?? null;
    }
    // Nobody else's power touches the dice of an immune roller.
    const meddlers = (hook) => holders(g, hook).filter(({ r: h }) => h === r || !immune(g, r));
    const pool = [], pre = [], marked = new Set();
    for (let i = 0; i < (keep?.count ?? count); i++) {
      let v = d6(g);
      for (let guard = 0; guard < 40; guard++) {
        for (const { r: h, p } of meddlers('forceDie')) {
          const f = RACERS[p].forceDie(g, h, r, v);
          if (f != null) { if (!marked.has(h.key + p)) { marked.add(h.key + p); pre.push(mark(h, p)); } v = f; }
        }
        const again = meddlers('rerollDie').find(({ r: h, p }) => RACERS[p].rerollDie(g, h, r, v));
        if (!again) break;
        fx(g, { t: 'dice', r: r.key, dice: [v], why: ev.why, void: true });
        pre.push(RACERS[again.p].afterReroll(g, again.r, r));
        v = d6(g);
      }
      pool.push(v);
    }
    // A doubled pool (Dicey Dunes) keeps its highest or lowest dice, as many as a normal roll has.
    const sorted = keep ? [...pool].sort((a, b) => (keep.keep === 'high' ? b - a : a - b)) : pool, dice = sorted.slice(0, count);
    fx(g, { t: 'dice', r: r.key, dice, why: ev.why, ...(keep ? { pool, keep: keep.keep } : {}) });
    emit(pre, { ...ev.then, dice });
  },
  // The main roll is on the table. Stage 0: the roller's own rerolls. 1: forced rerolls. 2: which die counts.
  rolled(g, ev) {
    const r = RC(g, ev.r), T = g.race.turn;
    if (!live(r) || ev.gen !== T.gen || T.portal) return;
    T.dice = ev.dice;
    if (ev.st === 0) {
      const src = holders(g, 'rerollSource').filter(({ r: h, p }) => RACERS[p].rerollSource(g, h, r, T)).map(({ r: h, p }) => `${p}:${h.key}`);
      if (src.length) return emit(ask(r, '_', 'reroll', { ui: 'reroll', opts: ['keep', ...src], text: `${nm(r)} rolled ${ev.dice.join(', ')}. Keep it or reroll?` }));
      return emit({ ...ev, st: 1 });
    }
    if (ev.st === 1) {
      const c = immune(g, r) ? null : holders(g, 'forceReroll').find(({ r: h, p }) => RACERS[p].forceReroll(g, h, r, T));
      if (c) return emit(yn(c.r, c.p, 'force', `${nm(c.r)}: make ${nm(r)} reroll the ${ev.dice.join(', ')}?`, { x: r.key }), { ...ev, st: 1 });
      return emit({ ...ev, st: 2 });
    }
    if (ev.dice.length === 1) return emit({ t: 'number', r: r.key, v: ev.dice[0] });
    const twice = [...new Set(ev.dice.filter((v, i) => ev.dice.indexOf(v) !== i))].sort();
    if (twice.length > 1) return emit(ask(r, '_', 'die', { ui: 'num', opts: twice, text: `${nm(r)}: pick a number that came up more than once` }));
    if (!twice.length) say(g, `${nm(r)} rolled one of each number and does not move.`);
    emit({ t: 'number', r: r.key, v: twice[0] ?? null });
  },
  number(g, ev) {
    const r = RC(g, ev.r), T = g.race.turn;
    if (!live(r) || T.portal) return;
    T.plan = newPlan(ev.v, true);
    say(g, `${nm(r)} rolled ${T.dice.length > 1 ? T.dice.join(' ') + (ev.v ? ` and takes the ${ev.v}` : '') : ev.v}.`);
    emit(powersOf(g, r).filter((p) => RACERS[p].faceDie).map((p) => ({ t: 'hook', h: 'faceDie', r: r.key, p })), { t: 'final', r: r.key });
  },
  // The die is final. Every power that reacts to a main-move roll hears about it here, and nowhere earlier.
  final(g, ev) {
    const r = RC(g, ev.r), race = g.race, T = race.turn, P = T.plan;
    if (!live(r) || !P || T.portal) return;
    const prev = race.lastRoll;
    T.final = P.v;
    if (P.v != null) race.lastRoll = P.v;
    emit(holders(g, 'mainRolled').map(({ r: h, p }) => ({ t: 'hook', h: 'mainRolled', r: h.key, p, x: r.key, v: P.v, prev })), { t: 'mainMove', r: r.key });
  },
  mainMove(g, ev) {
    const r = RC(g, ev.r), race = g.race, T = race.turn, P = T.plan;
    if (!live(r) || !P || T.portal) return;
    // The map may hold a rolled move for a decision (a gulch); the move comes back here once it is made.
    if (!T.held) { T.held = true; if (mapFor(g, r).mainMove?.(g, r, P)) return emit({ t: 'mainMove', r: r.key }); }
    T.plan = null;
    if (!P.cancel) for (const { r: h, p } of holders(g, 'mainPlan')) use(h, () => RACERS[p].mainPlan(g, h, r, P));
    const up = T.tripRoll ? { t: 'recover', r: r.key } : null;
    if (P.cancel || P.base == null) { fx(g, { t: 'nomove', r: r.key, why: P.why ?? 'cancel' }); return emit(up, P.post); }
    let amount = P.fixed ? P.base : P.base * P.mult;
    const marks = [], ghost = immune(g, r);
    amount += 2 * hogsOf(g, r).length;
    if (race.twist === 'spinner' && !ghost) {
      const c = DOTS[Math.floor(rnd(g) * 4)], hit = dot(r.pos) === c;
      fx(g, { t: 'spin', r: r.key, c, hit });
      if (hit) { amount += 2; say(g, `Spinner says ${c}: ${nm(r)} gets +2.`); }
    }
    for (const { r: h, p } of holders(g, 'moveMod')) { if (ghost && h !== r) continue; const d = RACERS[p].moveMod(g, h, r, P); if (d) { amount += d; marks.push(mark(h, p, { d })); } }
    amount = Math.max(0, amount);
    if (!amount) fx(g, { t: 'nomove', r: r.key, why: 'zero' });
    T.mainN = P.dir * amount;
    emit(marks, amount ? move(r, P.dir * amount, { main: true }) : null, up, P.post);
  },

  move(g, ev) {
    const r = RC(g, ev.r), race = g.race, T = race.turn;
    // Both places are taken: the race is decided and only waits for its `end` event.
    if (!live(r) || !ev.n || race.placed.length >= 2) return;
    if (T.portal && T.r === r.key) return;
    if (shielded(g, r, ev)) return;
    if (ev.n < 0 && tumbles(g, r)) { fx(g, { t: 'tumble', r: r.key, n: -ev.n }); ev.n = -ev.n; emit(mark(r, 'tumbleweed')); }
    if (ev.st !== 1) {
      const riders = holders(g, 'ride').filter(({ r: h, p }) => h.key !== ev.mute && RACERS[p].ride(g, h, r, ev));
      if (riders.length) {
        race.hold = { ...ev, st: 1, riders: [] };
        return emit(riders.map(({ r: h, p }) => ask(h, '_', 'ride', { ui: 'yn', opts: [true, false], text: `${nm(h)}: move along with ${nm(r)}?`, data: { p } })), { t: 'go' });
      }
    }
    const group = [r, ...(ev.riders ?? []).map((k) => RC(g, k)).filter((x) => live(x) && x.pos === r.pos)];
    const dir = Math.sign(ev.n) * fwd(g), from = r.pos, path = [], marks = [], rules = mapFor(g, r);
    let pos = from, left = Math.abs(ev.n), crossed = false, twist = false, held = null;
    while (left > 0 && !crossed && !held) {
      let nxt = pos + dir;
      if (nxt < 0 || nxt > FIN) break;
      // hooks read r.pos, so keep it current while stepping (<NULL> blanks a racer the moment it is passed)
      r.pos = pos;
      const leap = ev.mute === r.key ? null : powersOf(g, r).find((p) => RACERS[p].skipsOccupied);
      while (leap && nxt > 0 && nxt < FIN && inOrder(g).some((o) => o.pos === nxt && !group.includes(o))) { marks.push(mark(r, leap)); nxt += dir; }
      pos = nxt; left--; path.push(pos);
      if (pos === race.goal) crossed = true;
      else {
        if (race.board === 'twistyTwirl' && pos === TWIST_SQUARE && !race.twist) twist = true;
        const s = rules.step?.(g, r, pos);
        if (s?.stop) held = s;
      }
    }
    r.pos = from;
    if (!path.length) return;
    if (crossed && left > 0) {
      const b = holders(g, 'blocksFinish').find(({ r: h, p }) => RACERS[p].blocksFinish(g, h, r));
      if (b) { fx(g, { t: 'block', r: r.key, by: b.r.key }); say(g, `${nm(b.r)} says no: ${nm(r)} needed the exact number to finish.`); return emit(mark(b.r, b.p)); }
    }
    const end = pos, lo = Math.min(from, end), hi = Math.max(from, end);
    // A map-square boost (pastHere) also passes the racers left behind on the square it starts from.
    const passed = inOrder(g).filter((o) => !group.includes(o) && ((o.pos > lo && o.pos < hi) || (ev.pastHere && o.pos === from))).map((o) => o.key);
    for (const x of group) x.pos = end;
    fx(g, { t: 'move', r: r.key, from, path, riders: group.slice(1).map((x) => x.key), main: !!ev.main, src: ev.src ?? null, by: ev.by ?? null });
    if (held?.fx) fx(g, held.fx);
    rules.left?.(g, r, [from, ...path.slice(0, -1)]);
    const keys = group.map((x) => x.key), sim = [...new Set([...(ev.group ?? []), ...keys])], mute = ev.mute;
    // A racer on the line finishes before anything its move set off, so no prompt can leave it standing there still racing.
    emit(crossed ? keys.map((k) => ({ t: 'finish', r: k })) : null,
      marks,
      twist ? { t: 'twist', by: r.key } : null,
      passed.length ? keys.map((k) => ({ t: 'passed', r: k, list: passed, main: !!ev.main && k === r.key, mute })) : null,
      crossed ? null : keys.map((k) => ({ t: 'stop', r: k, group: sim, quiet: !!ev.quiet, mute })),
      crossed ? null : keys.map((k) => moved(g, k, from, end, 'move', ev)));
  },
  go(g) { const ev = g.race.hold; g.race.hold = null; if (ev) HANDLERS.move(g, ev); },
  warp(g, ev) {
    const r = RC(g, ev.r);
    if (!live(r) || r.pos === ev.to) return;
    if (g.race.turn.portal && g.race.turn.r === r.key) return;
    if (shielded(g, r, ev)) return;
    // Tumbla: a warp backward becomes a warp forward by the same distance, stopping short of the finish.
    if (tumbles(g, r) && progAt(g, ev.to) < prog(g, r)) {
      const to = progAt(g, Math.min(FIN - 1, 2 * prog(g, r) - progAt(g, ev.to)));
      fx(g, { t: 'tumble', r: r.key, n: progAt(g, to) - prog(g, r) }); emit(mark(r, 'tumbleweed'));
      if (to === r.pos) return;
      ev = { ...ev, to };
    }
    const from = r.pos;
    fx(g, { t: 'warp', r: r.key, from, to: ev.to, src: ev.src ?? null, by: ev.by ?? null });
    r.pos = ev.to;
    mapFor(g, r).left?.(g, r, [from]);
    emit({ t: 'stop', r: r.key, group: ev.group ?? [r.key], quiet: !!ev.quiet }, moved(g, r.key, from, ev.to, 'warp', ev));
  },
  swap(g, ev) {
    const a = RC(g, ev.a), b = RC(g, ev.b);
    if (!live(a) || !live(b) || a.pos === b.pos) return;
    if (shielded(g, a, ev) || shielded(g, b, ev)) return;
    const pa = a.pos, pb = b.pos;
    fx(g, { t: 'swap', a: a.key, b: b.key, pa: pb, pb: pa, src: ev.src ?? null, by: ev.by ?? null });
    [a.pos, b.pos] = [pb, pa];
    mapFor(g, a).left?.(g, a, [pa]); mapFor(g, b).left?.(g, b, [pb]);
    emit({ t: 'stop', r: a.key, group: [a.key, b.key] }, { t: 'stop', r: b.key, group: [a.key, b.key] }, moved(g, a.key, pa, pb, 'warp', ev), moved(g, b.key, pb, pa, 'warp', ev));
  },
  passed(g, ev) {
    if (!live(RC(g, ev.r))) return;
    for (const { r, p } of holders(g, 'passed')) if (r.key !== ev.mute) use(r, () => RACERS[p].passed(g, r, ev));
  },
  // A racer's position changed: ev.kind is 'move', 'warp' (swaps and portals too) or 'bump'; ev.d is the progress gained.
  moved(g, ev) {
    if (!live(RC(g, ev.r))) return;
    for (const { r, p } of holders(g, 'moved')) if (r.key !== ev.mute) use(r, () => RACERS[p].moved(g, r, ev));
  },
  // A racer has come to rest. Solid racers (Big Baby) first, then the space, then powers.
  stop(g, ev) {
    const r = RC(g, ev.r), race = g.race, T = race.turn;
    if (!live(r)) return;
    const back = fwd(g);
    if (r.pos !== startSq(g) && !ev.settled) {
      const wall = at(g, r.pos, r).find((o) => powersOf(g, o).some((p) => RACERS[p].solid));
      if (wall) {
        // Name the power before the push: pushing <NULL> behind the wall blanks the wall.
        const power = powersOf(g, wall).find((p) => RACERS[p].solid), from = r.pos;
        r.pos -= back;
        fx(g, { t: 'bump', r: r.key, by: wall.key, to: r.pos });
        return emit(mark(wall, power), { ...ev }, moved(g, r.key, from, r.pos, 'bump', { by: wall.key }));
      }
      const mine = powersOf(g, r).find((p) => RACERS[p].solid), crowd = mine ? at(g, r.pos, r) : [];
      if (crowd.length) {
        const from = r.pos;
        for (const o of crowd) { o.pos -= back; fx(g, { t: 'bump', r: o.key, by: r.key, to: o.pos }); mapFor(g, o).left?.(g, o, [from]); }
        const keys = crowd.map((o) => o.key);
        // "If I stop on Banana's space and move them back, it counts as passing them" (MA p.25)
        return emit(mark(r, mine), { t: 'passed', r: r.key, list: keys, main: false }, keys.map((k) => ({ t: 'stop', r: k, group: keys })), { ...ev, settled: true }, keys.map((k) => moved(g, k, from, from - back, 'bump', { by: r.key })));
      }
    }
    if (race.board === 'twistyTwirl' && r.pos === TWIST_SQUARE && !race.twist) emit({ t: 'twist', by: r.key });
    const ghost = immune(g, r), here = r.pos, key = `${r.key}:${here}`, sp = ev.noSpace || ghost ? null : special(g, here), all = at(g, here, r);
    const stopped = { t: 'stopped', r: r.key, at: here, n: all.length, with: all.filter((o) => !(ev.group ?? []).includes(o.key)).map((o) => o.key), quiet: !!ev.quiet, mute: ev.mute };
    // Each special square fires at most once per racer per turn (RULES.md, Boards).
    if (!T.fired[key] && !ev.noSpace && mapFor(g, r).stopped?.(g, r, here)) { T.fired[key] = 1; return; }
    if (!T.fired[key] && !ghost) {
      if (sp?.kind === 'trip') { T.fired[key] = 1; if (!scenic(g, r, here, 'root')) { fx(g, { t: 'special', kind: 'root', r: r.key, at: here }); emit(trip(r, { src: 'root', by: 'map' })); } }
      else if (sp?.kind === 'move' && sp.n < 0 && scenic(g, r, here, 'tree')) T.fired[key] = 1;
      else if (sp?.kind === 'move') { T.fired[key] = 1; fx(g, { t: 'special', kind: sp.n > 0 ? 'sun' : 'tree', r: r.key, at: here, n: sp.n }); emit(move(r, sp.n, { src: 'space', by: 'map', pastHere: true })); }
      else if (sp?.kind === 'portal') {
        T.fired[key] = 1; T.fired[`${r.key}:${sp.to}`] = 1;
        fx(g, { t: 'portal', r: r.key, from: here, to: sp.to, pair: sp.pair });
        say(g, `${nm(r)} drops through a portal from ${here} to ${sp.to}${T.r === r.key ? ' and the turn ends' : ''}.`);
        r.pos = sp.to;
        if (T.r === r.key) T.portal = true;
        return emit({ t: 'stop', r: r.key, group: [r.key], noSpace: true }, moved(g, r.key, here, sp.to, 'warp', { by: 'map', src: 'portal' }));
      } else if (race.twist === 'redStop' && dot(here) === 'red') { T.fired[key] = 1; if (!scenic(g, r, here, 'red')) { fx(g, { t: 'special', kind: 'red', r: r.key, at: here }); emit(trip(r, { src: 'red', by: 'map' })); } }
      else if (race.twist === 'blueBounce' && dot(here) === 'blue') {
        const to = here + 4 * back;
        if (to > 0 && to < FIN) {
          T.fired[key] = 1; T.fired[`${r.key}:${to}`] = 1;
          fx(g, { t: 'special', kind: 'blue', r: r.key, at: here });
          emit(move(r, 4, { src: 'bounce', by: 'map', pastHere: true }));
        }
      }
    }
    const star = !ev.noSpace && !ghost && race.stars?.find((s) => s.i === here && !s.by);
    if (star) { star.by = r.key; fx(g, { t: 'star', r: r.key, at: here }); say(g, `${nm(r)} grabs the star on space ${here}.`); pts(g, r.owner, 1, r, 'star'); }
    emit(stopped);
  },
  stopped(g, ev) {
    const r = RC(g, ev.r), race = g.race;
    if (!live(r) || ev.quiet) return;
    if (r.pos === ev.at) for (const h of race.hogs) {
      const hp = h.rider ? RC(g, h.rider).pos : h.pos;
      if (h.rider !== r.key && hp === ev.at && (!h.rider || ev.with.includes(h.rider)) && !immune(g, r)) { h.rider = r.key; fx(g, { t: 'hog', r: r.key }); say(g, `${nm(r)} takes the hog.`); }
    }
    for (const { r: h, p } of holders(g, 'stopped')) if (h.key !== ev.mute) use(h, () => RACERS[p].stopped(g, h, ev));
  },
  twist(g, ev) {
    const race = g.race;
    if (race.twist) return;
    race.twist = g.rigTwist ?? TWIST_IDS[Math.floor(rnd(g) * TWIST_IDS.length)];
    fx(g, { t: 'twist', id: race.twist, by: ev.by });
    say(g, `${nm(RC(g, ev.by))} flips the twist card.`);
    if (race.twist !== 'tangled') return;
    const a = lead(g)[0], b = last(g).find((x) => x.pos !== a.pos);
    if (a && b && !scenic(g, a, a.pos, 'tangled')) emit({ t: 'swap', a: a.key, b: b.key, src: 'twist', by: 'map' });
  },
  trip(g, ev) {
    const r = RC(g, ev.r);
    if (!live(r) || r.tripped || shielded(g, r, ev)) return;
    // A racer may answer its own trip before it happens (Crash-Test Dummy). ev.sure: it already declined.
    if (!ev.sure) for (const { r: h, p } of holders(g, 'wouldTrip')) if (h === r && use(h, () => RACERS[p].wouldTrip(g, h, ev))) return;
    r.tripped = true;
    fx(g, { t: 'trip', r: r.key, src: ev.src ?? null });
    say(g, `${nm(r)} trips.`);
    if (holders(g, 'tripped').length) emit({ t: 'tripped', r: r.key });
  },
  tripped(g, ev) { for (const { r, p } of holders(g, 'tripped')) use(r, () => RACERS[p].tripped(g, r, ev)); },
  recover(g, ev) { const r = RC(g, ev.r); if (live(r) && r.tripped) { r.tripped = false; fx(g, { t: 'recover', r: r.key }); } },
  out(g, ev) {
    const r = RC(g, ev.r);
    if (!live(r) || shielded(g, r, ev)) return;
    retire(g, r, 'out');
    g.race.outs.push(r.key);
    fx(g, { t: 'out', r: r.key, src: ev.src ?? null });
    say(g, `${nm(r)} is eliminated.`);
  },
  finish(g, ev) {
    const r = RC(g, ev.r), race = g.race;
    if (!live(r) || race.placed.length >= 2) return;
    if (!race.placed.length) for (const { r: h, p } of holders(g, 'firstFinish')) if ((h === r || !immune(g, r)) && use(h, () => RACERS[p].firstFinish(g, h, r))) return;
    const watchers = holders(g, 'finished');
    retire(g, r, 'finished');
    r.place = race.placed.push(r.key);
    fx(g, { t: 'finish', r: r.key, place: r.place });
    say(g, `${nm(r)} crosses the line in ${r.place === 1 ? '1st' : '2nd'}.`);
    for (const { r: h, p } of watchers) use(h, () => RACERS[p].finished(g, h, r));
    if (race.placed.length >= 2) emit({ t: 'end', why: 'finish' });
  },
  end(g, ev) { endRace(g, ev.why); },
  // The space first (rule p.15), then every power that watches turns end, then the round count.
  turnEnd(g, ev) {
    const r = RC(g, ev.r);
    if (live(r)) mapFor(g, r).turnEnd?.(g, r);
    emit(holders(g, 'turnEnd').map(({ r: h, p }) => ({ t: 'hook', h: 'turnEnd', r: h.key, p, x: ev.r })), { t: 'round', r: ev.r });
  },
  // A round is over once every racer still racing has had a turn since the last one ended.
  round(g, ev) {
    const race = g.race;
    if (!race.round.includes(ev.r)) race.round.push(ev.r);
    if (inOrder(g).some((r) => !race.round.includes(r.key))) return;
    race.round = [];
    fx(g, { t: 'round', n: ++race.roundNo });
    MAP_RULES[race.board]?.roundEnd?.(g);
  },
};
// A `moved` trigger for the powers that watch positions change, or nothing when no racer has one.
function moved(g, key, from, to, kind, ev) {
  if (!holders(g, 'moved').length) return null;
  return { t: 'moved', r: key, from, to, d: progAt(g, to) - progAt(g, from), kind, by: ev.by ?? null, src: ev.src ?? null, mute: ev.mute };
}
// Scammer: Start and Finish trade places. A racer still standing on the old Start steps off the new finish line.
export function flip(g, me, x) {
  const race = g.race;
  if (race.scammed) return false;
  race.scammed = true; race.goal = FIN - race.goal;
  fx(g, { t: 'scam', r: me.key, x: x.key, goal: race.goal });
  say(g, `"Wait, those aren't the rules!" ${nm(me)} swaps the Start and the Finish. Everyone now races the other way.`);
  for (const r of inOrder(g)) if (r.pos === race.goal) { const to = r.pos - fwd(g); fx(g, { t: 'warp', r: r.key, from: r.pos, to, src: 'scam', by: me.key }); r.pos = to; }
  return true;
}
// Take a racer off the track. A hog left behind stays where its rider fell; a finisher rides it home.
export function retire(g, r, status) {
  const race = g.race;
  race.hogs = race.hogs.filter((h) => !(h.rider === r.key && status === 'finished'));
  for (const h of race.hogs) if (h.rider === r.key) { h.rider = null; h.pos = r.pos; }
  race.traps = race.traps.filter((t) => t.by !== r.key);
  r.status = status; r.tripped = false;
}
