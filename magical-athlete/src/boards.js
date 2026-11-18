// Board data shared by the rules engine and (through the room view) the client.
// Every board has 31 squares: Start is 0 and the finish replaces 30.
export const FIN = 30;
export const MARKERS = [5, 10, 15, 20, 25];
// The printed track bends at 12 and 15. Our boards have their own shapes, so the corners are fixed
// squares (flagged on the board) for Blimp, Gloth and Nepo Baby.
export const CORNER1 = 12, CORNER2 = 15;
export const TWIST_SQUARE = 15;

export const BOARDS = {
  mildMile: { name: 'Mild Mile', blurb: 'A plain lap of the running track. No obstacles.' },
  wildWilds: { name: 'Wild Wilds', blurb: 'Roots trip, sunbeams boost +1 and +2, living trees shove you back 2 and 3. Reshuffled every race, with 2 or 3 bonus stars.' },
  twistyTwirl: { name: 'Twisty Twirl', blurb: 'Twister dots. The first racer through square 15 flips the twist card. 2 or 3 bonus stars a race.' },
  whirlyWorld: { name: 'Whirly World', blurb: 'Three portal pairs. Land on one, pop out the other, and your turn ends. Reshuffled every race, with 2 or 3 bonus stars.' },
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
const MAX_CHAIN = 2, MAX_TRIES = 100000, PAIRS = 3, MIN_SPAN = 6;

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
export function specialsFor(board, rng) {
  if (board === 'wildWilds') return placeWildWilds(rng);
  if (board === 'whirlyWorld') return placeWhirly(rng);
  if (board === 'twistyTwirl') return [{ i: TWIST_SQUARE, kind: 'twist' }];
  return [];
}
// Bonus stars: 2 or 3 a race on every board but Mild Mile, on plain squares (no special, no marker), never side by side.
// The first racer to stop on one scores 1 point and the star is gone for the race.
export function placeStars(board, specials, rng) {
  if (board === 'mildMile') return [];
  const busy = new Set(specials.map((s) => s.i)), free = OPEN.filter((i) => !busy.has(i)), n = 2 + Math.floor(rng() * 2);
  for (let tries = 1; tries <= MAX_TRIES; tries++) {
    const cells = shuffle(free, rng).slice(0, n);
    if (spread(cells)) return cells.sort((a, b) => a - b).map((i) => ({ i, by: null }));
  }
  throw new Error('placeStars: no valid layout');
}
// A race's whole board layout. Specials draw from rng first, so a layout made from the same seed matches.
export function layout(board, rng) { const specials = specialsFor(board, rng); return { specials, stars: placeStars(board, specials, rng) }; }
