// Board data shared by the rules engine and (through the room view) the client.
// Every board has 31 squares: Start is 0 and the finish replaces 30.
import { emit, fx, say, nm, move, warp, trip, roll, ask, RC, live, inOrder, immune, hardy, scenic, fwd, startSq, prog, progAt } from './race.js';
export const FIN = 30;
export const MARKERS = [5, 10, 15, 20, 25];
// The printed track bends at 12 and 15. Our boards have their own shapes, so the corners are fixed
// squares (flagged on the board) for Blimp, Gloth and Nepo Baby.
export const CORNER1 = 12, CORNER2 = 15;
export const TWIST_SQUARE = 15;

// stars: [fewest, most] bonus stars a race.
export const BOARDS = {
  mildMile: { name: 'Mild Mile', blurb: 'A plain lap with no obstacles.', stars: [0, 0] },
  wildWilds: { name: 'Wild Wilds', blurb: 'Roots trip you, sunbeams push you on and trees shove you back.', stars: [2, 3] },
  twistyTwirl: { name: 'Twisty Twirl', blurb: 'The first racer through square 15 flips a twist card that changes the dots.', stars: [2, 3] },
  whirlyWorld: { name: 'Whirly World', blurb: 'Stop on a portal, pop out of its twin and end your turn.', stars: [2, 3] },
  bouncyBoulevard: { name: 'Bouncy Boulevard', blurb: 'End your turn on a trampoline to bounce 1 forward, and dare the mystery trampoline in the middle.', stars: [0, 0] },
  muddyMadness: { name: 'Muddy Madness', blurb: 'Four mud holes stop anyone who moves into them.', stars: [2, 2] },
  crumblingCanyon: { name: 'Crumbling Canyon', blurb: 'Five ledges crumble after one crossing, and stopping in a hole trips you back to the Start.', stars: [2, 2] },
  diceyDunes: { name: 'Dicey Dunes', blurb: 'Start your turn on an oasis to roll double and keep the best, or on a dune to keep the worst.', stars: [2, 2] },
  griefingGauntlet: { name: 'Griefing Gauntlet', blurb: 'Start your turn on a gulch and you may spend your roll shoving any racer backward.', stars: [1, 1] },
  magneticMeadows: { name: 'Magnetic Meadows', blurb: 'After every round each racer slides 1 space toward the racer nearest to it.', stars: [2, 3] },
};
export const BOARD_IDS = Object.keys(BOARDS);
export const SCHEDULE = ['mildMile', 'wildWilds', 'twistyTwirl', 'whirlyWorld'];

// Original twist cards that play off the Twister dots (not the 13 printed Second Wind cards).
export const TWISTS = {
  redStop: { name: 'Red Means Stop', text: 'For the rest of the race, any racer that stops on a red dot trips.' },
  blueBounce: { name: 'Blue Bounce', text: 'Stop on a blue dot and hop forward to the next blue dot. The hop does not bounce again.' },
  spinner: { name: 'Spinner Says', text: 'Before each main move, spin for a colour. If you stand on that colour, add 2 to your move.' },
  tangled: { name: 'All Tangled Up', text: 'Straight away, the leader and the last-place racer swap spaces. The swap is a warp.' },
};
export const TWIST_IDS = Object.keys(TWISTS);
export const DOTS = ['red', 'blue', 'yellow', 'green'];
// Dot colour of a Twisty Twirl square. Start, the twist square and the finish carry no dot.
export const dot = (i) => (i > 0 && i < FIN && i !== TWIST_SQUARE ? DOTS[i % 4] : null);

// ---------- random special-square placement (ported from prototypes/boards/placement.js) ----------
const OPEN = Array.from({ length: FIN - 1 }, (_, k) => k + 1).filter((i) => !MARKERS.includes(i));
export const MAX_CHAIN = 2;
const MAX_TRIES = 100000, PAIRS = 3, MIN_SPAN = 6;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(list, rng) {
  const a = list.slice();
  for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
  return a;
}
const spread = (cells) => cells.slice().sort((a, b) => a - b).every((c, k, s) => k === 0 || c - s[k - 1] >= 2);

// Follow move squares from a landing square until the racer rests on a non-move square.
export function chase(specials, start) {
  const at = new Map(specials.map((s) => [s.i, s])), seen = new Set();
  let x = start, jumps = 0;
  while (at.get(x)?.kind === 'move') {
    if (seen.has(x)) return { end: x, jumps, loop: true };
    seen.add(x); x += at.get(x).n; jumps++;
  }
  return { end: x, jumps, loop: false };
}
const WILD = [{ kind: 'trip' }, { kind: 'trip' }, { kind: 'trip' }, { kind: 'move', n: 2 }, { kind: 'move', n: 2 }, { kind: 'move', n: 1 }, { kind: 'move', n: 1 }, { kind: 'move', n: -2 }, { kind: 'move', n: -3 }];
function wildOk(specials) {
  if (!spread(specials.map((s) => s.i))) return false;
  for (const s of specials) if (s.kind === 'move' && (s.i + s.n < 1 || s.i + s.n > FIN - 1)) return false;
  return specials.every((s) => { if (s.kind !== 'move') return true; const r = chase(specials, s.i); return !r.loop && r.jumps <= MAX_CHAIN; });
}
export function placeWildWilds(rng) {
  for (let tries = 1; tries <= MAX_TRIES; tries++) {
    const cells = shuffle(OPEN, rng), specials = WILD.map((w, k) => ({ i: cells[k], ...w })).sort((a, b) => a.i - b.i);
    if (wildOk(specials)) return specials;
  }
  throw new Error('placeWildWilds: no valid layout');
}
export function placeWhirly(rng) {
  for (let tries = 1; tries <= MAX_TRIES; tries++) {
    const cells = shuffle(OPEN, rng).slice(0, PAIRS * 2);
    if (!spread(cells)) continue;
    const pairs = Array.from({ length: PAIRS }, (_, p) => [cells[2 * p], cells[2 * p + 1]]);
    if (pairs.some(([a, b]) => Math.abs(a - b) < MIN_SPAN)) continue;
    return pairs.flatMap(([a, b], pair) => [{ i: a, kind: 'portal', pair, to: b }, { i: b, kind: 'portal', pair, to: a }]).sort((a, b) => a.i - b.i);
  }
  throw new Error('placeWhirly: no valid layout');
}
const INNER = Array.from({ length: FIN - 1 }, (_, k) => k + 1);
export const MYSTERY_SQUARE = 15, MYSTERY_HIGH = 25;
// One square of each listed kind, anywhere between Start and Finish. apart: no two side by side.
function scatter(rng, kinds, apart = true, from = INNER) {
  for (let tries = 1; tries <= MAX_TRIES; tries++) {
    const cells = shuffle(from, rng).slice(0, kinds.length);
    if (!apart || spread(cells)) return kinds.map((kind, k) => ({ i: cells[k], kind })).sort((a, b) => a.i - b.i);
  }
  throw new Error('scatter: no valid layout');
}
const many = (kind, n) => Array(n).fill(kind);
// A hole within a duel's reach of the Start sends a racer straight back into the same duel, so the three squares
// next to either line never crumble (either line: Scammer can make the Finish the Start).
const LEDGES = INNER.filter((i) => i > 3 && i < FIN - 3);
const PLACE = {
  wildWilds: placeWildWilds,
  whirlyWorld: placeWhirly,
  twistyTwirl: () => [{ i: TWIST_SQUARE, kind: 'twist' }],
  bouncyBoulevard: () => [{ i: MYSTERY_SQUARE, kind: 'mystery' }],
  muddyMadness: (rng) => scatter(rng, many('mud', 4)),
  crumblingCanyon: (rng) => scatter(rng, many('crumble', 5), true, LEDGES),
  diceyDunes: (rng) => scatter(rng, [...many('oasis', 4), ...many('dune', 4)]),
  griefingGauntlet: (rng) => scatter(rng, many('gulch', 10), false),
};
export const specialsFor = (board, rng) => PLACE[board]?.(rng) ?? [];
// Bonus stars on plain squares (no special, no marker), never side by side.
// The first racer to stop on one scores 1 point and the star is gone for the race.
export function placeStars(board, specials, rng) {
  const [min, max] = BOARDS[board].stars;
  if (!max) return [];
  const busy = new Set(specials.map((s) => s.i)), free = OPEN.filter((i) => !busy.has(i)), n = min + Math.floor(rng() * (max - min + 1));
  for (let tries = 1; tries <= MAX_TRIES; tries++) {
    const cells = shuffle(free, rng).slice(0, n);
    if (spread(cells)) return cells.sort((a, b) => a - b).map((i) => ({ i, by: null }));
  }
  throw new Error('placeStars: no valid layout');
}
// A colour index 0-4 per square (the client owns the actual colours), never the same as the square before. Start and Finish have none.
export const COLOURS = 5;
function placeTint(rng) {
  const tint = [-1];
  for (let i = 1; i < FIN; i++) { let c = Math.floor(rng() * (i > 1 ? COLOURS - 1 : COLOURS)); if (i > 1 && c >= tint[i - 1]) c++; tint.push(c); }
  return [...tint, -1];
}
// Twisty Twirl is the exception: a square's colour is its Twister dot (4 colours, none on the twist square).
const dotTint = () => Array.from({ length: FIN + 1 }, (_, i) => DOTS.indexOf(dot(i)));
// A race's whole board layout. Specials draw from rng first, then stars, then colours, so a layout made from the same seed matches.
export function layout(board, rng) {
  const specials = specialsFor(board, rng), stars = placeStars(board, specials, rng);
  return { specials, stars, tint: board === 'twistyTwirl' ? dotTint() : placeTint(rng), map: MAP_RULES[board]?.init?.() ?? {} };
}

// ---------- map rules ----------
// MAP_RULES[board] holds a map's own rules as hooks the race engine calls, the way RACERS holds powers.
// A racer that is immune to the map (Ghost) never reaches these hooks.
//   init()                  the map's mutable state, kept in race.map and shown to every seat
//   turnStart(g, r)         r begins its turn
//   mainDice(g, r, count)   -> { count, keep: 'high' | 'low' } to roll a bigger pool for the main move
//   mainMove(g, r, plan)    a rolled main move is about to happen; return true after emitting a prompt to hold it
//   step(g, r, sq)          r enters sq in the middle of a move; -> { stop: true, fx } ends the move there
//   left(g, r, squares)     r moved off or across these squares
//   stopped(g, r, sq)       r came to rest on sq; return true to replace the normal stop
//   turnEnd(g, r)           r's turn is over
//   roundEnd(g)             every racer has had a turn
//   on[key]                 continuations for the map's prompts (g, r, answer) and its `map` events (g, ev)
const kindAt = (g, i) => g.race.specials.find((s) => s.i === i)?.kind;
const mapEv = (k, o) => ({ t: 'map', k, ...o });
function plant(g, sq) {
  const tramps = g.race.map.tramps;
  if (sq === startSq(g) || sq === g.race.goal || sq === MYSTERY_SQUARE || tramps.includes(sq)) return;
  tramps.push(sq); fx(g, { t: 'tramp', at: sq });
}
// Where a turn (or a bounce) ends: the mystery trampoline fires, a trampoline bounces the racer 1 on and asks again
// from there, and a bare square gets a trampoline of its own.
function land(g, r, chain) {
  const here = r.pos;
  if (here === MYSTERY_SQUARE) return emit(roll(r, 'mystery', mapEv('mystery', { r: r.key })));
  if (!g.race.map.tramps.includes(here)) return plant(g, here);
  fx(g, { t: 'bounce', r: r.key, at: here, kind: 'tramp', to: here + fwd(g), chain });
  emit(move(r, 1, { src: 'tramp', by: 'map', pastHere: true }), mapEv('land', { r: r.key, from: here, chain: chain + 1 }));
}
export const MAP_RULES = {
  bouncyBoulevard: {
    init: () => ({ tramps: [] }),
    turnEnd(g, r) { land(g, r, 1); },
    on: {
      mystery(g, ev) {
        const r = RC(g, ev.r), d = ev.dice[0], to = d <= 3 ? startSq(g) : progAt(g, MYSTERY_HIGH);
        if (!live(r)) return;
        if (d <= 3 && scenic(g, r, r.pos, 'mystery')) return say(g, `${nm(r)} hits the mystery trampoline, rolls ${d} and simply stays where it is.`);
        fx(g, { t: 'bounce', r: r.key, at: r.pos, kind: 'mystery', d, to });
        say(g, `${nm(r)} hits the mystery trampoline, rolls ${d} and ${d <= 3 ? 'flies back to the Start' : `bounces to space ${to}`}.`);
        emit(warp(r, to, { src: 'mystery', by: 'map' }), mapEv('land', { r: r.key, chain: 1 }));
      },
      // A bounce that did not carry the racer forward (Big Baby pushed it back onto the trampoline) ends the chain.
      land(g, ev) { const r = RC(g, ev.r); if (live(r) && (ev.from == null || prog(g, r) > progAt(g, ev.from))) land(g, r, ev.chain); },
    },
  },
  muddyMadness: {
    step: (g, r, sq) => (kindAt(g, sq) === 'mud' && !scenic(g, r, sq, 'mud') ? { stop: true, fx: { t: 'mud', r: r.key, at: sq } } : null),
  },
  crumblingCanyon: {
    init: () => ({ crumbled: [] }),
    left(g, r, squares) {
      const gone = g.race.map.crumbled;
      for (const sq of squares) if (kindAt(g, sq) === 'crumble' && !gone.includes(sq)) { gone.push(sq); fx(g, { t: 'crumble', at: sq, r: r.key }); }
    },
    stopped(g, r, sq) {
      if (!g.race.map.crumbled.includes(sq) || scenic(g, r, sq, 'hole')) return false;
      fx(g, { t: 'fall', r: r.key, at: sq });
      say(g, `${nm(r)} drops into the hole on space ${sq} and is sent back to the Start.`);
      emit(warp(r, startSq(g), { src: 'canyon', by: 'map' }), trip(r, { src: 'canyon', by: 'map' }));
      return true;
    },
  },
  diceyDunes: {
    turnStart(g, r) { const kind = kindAt(g, r.pos); if (kind === 'oasis' || (kind === 'dune' && !scenic(g, r, r.pos, 'dune'))) { g.race.turn.pool = kind === 'oasis' ? 'high' : 'low'; fx(g, { t: 'terrain', r: r.key, at: r.pos, kind }); } },
    mainDice: (g, r, count) => (g.race.turn.pool ? { count: count * 2, keep: g.race.turn.pool } : null),
  },
  griefingGauntlet: {
    turnStart(g, r) { if (kindAt(g, r.pos) === 'gulch') { g.race.turn.gulch = true; fx(g, { t: 'terrain', r: r.key, at: r.pos, kind: 'gulch' }); } },
    mainMove(g, r, P) {
      if (!g.race.turn.gulch || !P.rolled || P.cancel || !P.v) return false;
      const opts = inOrder(g).filter((o) => o === r || !(immune(g, o) || hardy(g, o))).map((o) => o.key);
      emit(ask(r, '@', 'gulch', { ui: 'racer', opts, text: `${nm(r)} rolled ${P.v} on a gulch. Pick a racer to shove back ${P.v}, or pick ${nm(r)} to move normally.` }));
      return true;
    },
    on: {
      gulch(g, r, v) {
        const P = g.race.turn.plan, x = RC(g, v);
        if (!P || x === r) return;
        P.cancel = true; P.why = 'gulch';
        fx(g, { t: 'gulch', r: r.key, x: x.key, n: P.v });
        say(g, `${nm(r)} spends the ${P.v} shoving ${nm(x)} backward.`);
        emit(move(x, -P.v, { src: 'gulch', by: 'map', mute: x.key }));
      },
    },
  },
  magneticMeadows: {
    roundEnd(g) { emit(g.race.order.map((k) => mapEv('pull', { r: k }))); },
    on: {
      pull(g, ev) {
        const r = RC(g, ev.r);
        if (!live(r) || immune(g, r)) return;
        const rest = inOrder(g).filter((o) => o !== r);
        if (!rest.length) return;
        const near = Math.min(...rest.map((o) => Math.abs(o.pos - r.pos)));
        const closest = rest.filter((o) => Math.abs(o.pos - r.pos) === near), sides = new Set(closest.map((o) => Math.sign(o.pos - r.pos)));
        if (!near || sides.size > 1) return;
        const dir = Math.sign(closest[0].pos - r.pos);
        if (dir * fwd(g) < 0 && scenic(g, r, r.pos, 'magnet')) return;
        fx(g, { t: 'magnet', r: r.key, x: closest[0].key, dir });
        emit(move(r, dir * fwd(g), { src: 'magnet', by: 'map' }));
      },
    },
  },
};
