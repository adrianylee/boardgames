// Core rules of Heat: Pedal to the Metal (base rules booklet only, no Garage or Legends modules).
// One plain state object, mutated by `act`. Every prototype skin imports this file and draws the
// events `act` returns, so the four looks play exactly the same game.

export const HAND_SIZE = 7;
export const COOLDOWN_BY_GEAR = {1: 3, 2: 1, 3: 0, 4: 0};
export const CAR_COLORS = ['#d8342b', '#2f6fdb', '#2e9b4f', '#f2b51d', '#8a4fd1', '#1fb0bb'];
export const CAR_NAMES = ['You', 'Rosa', 'Kurt', 'Ines', 'Bram', 'Yuki'];

// Track geometry and rules share one description: corner lines sit at the apex of each turn.
// Units are spaces. Heading 0 points +x, positive turns are left turns.
const LAYOUT = [
  {straight: 11},
  {turn: 90, radius: 3.2, limit: 5, name: 'Oasis'},
  {straight: 5},
  {turn: 90, radius: 1.6, limit: 2, name: 'Hairpin'},
  {straight: 3},
  {turn: -90, radius: 1.8, limit: 3, name: 'Dune'},
  {straight: 2},
  {turn: 90, radius: 1.8, limit: 4, name: 'Mesa'},
  {straight: 5.4},
  {turn: 90, radius: 3.0, limit: 6, name: 'Long Bend'},
  {straight: 10},
  {turn: 90, radius: 2.4, limit: 3, name: 'Last Call'},
];

export function buildTrack(layout = LAYOUT) {
  const pts = [];
  let x = 0, y = 0, h = 0;
  const apexes = [];
  const step = 0.05;
  const push = () => pts.push({x, y, h});
  push();
  for (const seg of layout) {
    if (seg.straight) {
      const n = Math.round(seg.straight / step);
      for (let i = 0; i < n; i++) { x += Math.cos(h) * step; y += Math.sin(h) * step; push(); }
    } else {
      const arc = Math.abs(seg.turn) * Math.PI / 180 * seg.radius;
      const n = Math.round(arc / step);
      const dh = (seg.turn * Math.PI / 180) / n;
      for (let i = 0; i < n; i++) {
        h += dh; x += Math.cos(h) * step; y += Math.sin(h) * step; push();
        if (i === Math.floor(n / 2)) apexes.push({at: pts.length - 1, seg});
      }
    }
  }
  const gap = {x: pts[0].x - x, y: pts[0].y - y};
  pts.forEach((p, i) => { const f = i / (pts.length - 1); p.x += gap.x * f; p.y += gap.y * f; });
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = cum[cum.length - 1];
  const length = Math.round(total);
  const scale = length / total;
  const at = d => {
    const target = (((d % length) + length) % length) / scale;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < target) lo = mid + 1; else hi = mid; }
    const p = pts[lo];
    return {x: p.x, y: p.y, angle: p.h};
  };
  const corners = apexes.map(({at: idx, seg}) => ({
    line: Math.round(cum[idx] * scale),
    limit: seg.limit,
    name: seg.name,
    turn: seg.turn,
  }));
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const bounds = {minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys)};
  // Space i covers distance (i, i+1]. Its centre is at i + 0.5. Spot 0 is the race line side.
  const spacePose = (i, spot = 0) => {
    const c = at(i + 0.5);
    const off = (spot === 0 ? -0.22 : 0.22);
    return {x: c.x - Math.sin(c.angle) * off, y: c.y + Math.cos(c.angle) * off, angle: c.angle};
  };
  return {length, corners, at, spacePose, bounds, layout};
}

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

const shuffle = (arr, rng) => {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
};

// Card kinds: speed (1-4), upgrade speed (0 or 5), stress, heat.
// Heat cards can never be played or discarded. Stress can be played but not discarded.
export const isSpeed = c => c.kind === 'speed' || c.kind === 'upgrade';
export const playable = c => c.kind !== 'heat';
export const discardable = c => isSpeed(c);

function startingDeck(seat, nextId) {
  const cards = [];
  for (const v of [1, 2, 3, 4]) for (let k = 0; k < 3; k++) cards.push({id: nextId(), kind: 'speed', value: v});
  cards.push({id: nextId(), kind: 'upgrade', value: 0});
  cards.push({id: nextId(), kind: 'upgrade', value: 5});
  cards.push({id: nextId(), kind: 'heat', value: 0, upgrade: true});
  for (let k = 0; k < 3; k++) cards.push({id: nextId(), kind: 'stress', value: 0});
  return cards;
}

export function createRace({players = 4, laps = 1, seed = Date.now(), humans = 1, heat = 6, stress = 3} = {}) {
  const rng = mulberry32(seed);
  const track = buildTrack();
  let id = 0;
  const nextId = () => 'c' + (id++);
  const grid = shuffle([...Array(players).keys()], rng);
  const cars = [...Array(players).keys()].map(seat => {
    const deck = startingDeck(seat, nextId);
    while (deck.filter(c => c.kind === 'stress').length > stress) deck.splice(deck.findIndex(c => c.kind === 'stress'), 1);
    shuffle(deck, rng);
    const slot = grid.indexOf(seat);
    return {
      seat,
      name: CAR_NAMES[seat],
      color: CAR_COLORS[seat],
      bot: seat >= humans,
      // Grid fills spots back from the start line: pole is space -1 race line, then -1 outside, -2 race line...
      pos: -1 - Math.floor(slot / 2),
      spot: slot % 2,
      gear: 1,
      deck,
      hand: [],
      discard: [],
      engine: [...Array(heat)].map(() => ({id: nextId(), kind: 'heat', value: 0})),
      play: [],
      finished: false,
      place: null,
    };
  });
  const state = {
    rng, track, laps, cars, round: 1,
    finishLine: track.length * laps,
    phase: 'plan',
    plans: {},
    order: [],
    turn: null,
    turnInfo: null,
    finishOrder: [],
    log: [],
    nextId,
  };
  cars.forEach(car => draw(state, car, HAND_SIZE, []));
  return state;
}

function draw(state, car, n, events) {
  for (let i = 0; i < n; i++) {
    const c = takeTop(state, car, events);
    if (!c) return;
    car.hand.push(c);
  }
}

function takeTop(state, car, events) {
  if (!car.deck.length) {
    if (!car.discard.length) return null;
    car.deck = shuffle(car.discard, state.rng);
    car.discard = [];
    events.push({type: 'reshuffle', seat: car.seat, size: car.deck.length});
  }
  return car.deck.pop();
}

// Flip until a plain Speed card (1-4) shows. Upgrades, Stress and Heat go to discard. Used by Stress and Boost.
function flipForSpeed(state, car, events, reason) {
  for (let guard = 0; guard < 60; guard++) {
    const c = takeTop(state, car, events);
    if (!c) return null;
    if (c.kind === 'speed') { events.push({type: 'flip', seat: car.seat, card: c, kept: true, reason}); return c; }
    car.discard.push(c);
    events.push({type: 'flip', seat: car.seat, card: c, kept: false, reason});
  }
  return null;
}

const occupants = (state, space, except) => state.cars.filter(c => c !== except && !c.finished && c.pos === space);

// Ending in a full space pushes you back to the first space with a free spot.
function place(state, car, target) {
  let space = target;
  for (;;) {
    const here = occupants(state, space, car);
    if (here.length < 2) {
      car.pos = space;
      car.spot = here.some(c => c.spot === 0) ? 1 : 0;
      return space !== target;
    }
    space--;
  }
}

export function lapOf(state, car) {
  return Math.min(state.laps, Math.max(1, Math.floor(car.pos / state.track.length) + 1));
}

export function nextCorner(state, pos) {
  const {length, corners} = state.track;
  let best = null;
  for (let lap = Math.floor(pos / length) - 1; lap <= Math.floor(pos / length) + 1; lap++) {
    for (const c of corners) {
      const abs = c.line + lap * length;
      if (abs > pos && abs > 0 && (!best || abs < best.abs)) best = {...c, abs};
    }
  }
  return best;
}

function cornersCrossed(state, from, to) {
  const {length, corners} = state.track;
  const out = [];
  for (let lap = Math.floor(from / length) - 1; lap <= Math.floor(to / length) + 1; lap++)
    for (const c of corners) {
      const abs = c.line + lap * length;
      // Corner line between space abs-1 and abs. Crossing means you started before and ended at or past it.
      if (from < abs && to >= abs && abs > 0 && abs <= state.finishLine) out.push({...c, abs});
    }
  return out.sort((a, b) => a.abs - b.abs);
}

const ahead = (a, b) => b.pos - a.pos || a.spot - b.spot;
export const standings = state => [...state.cars].sort((a, b) => {
  if (a.finished && b.finished) return a.place - b.place;
  if (a.finished !== b.finished) return a.finished ? -1 : 1;
  return ahead(a, b);
});

export function planOptions(state, seat) {
  const car = state.cars[seat];
  const gears = [];
  for (let g = Math.max(1, car.gear - 2); g <= Math.min(4, car.gear + 2); g++) {
    const cost = Math.abs(g - car.gear) === 2 ? 1 : 0;
    if (cost <= car.engine.length) gears.push({gear: g, heatCost: cost});
  }
  return {gears, hand: car.hand, playableCount: car.hand.filter(playable).length};
}

function validatePlan(state, seat, plan) {
  const car = state.cars[seat];
  if (state.phase !== 'plan') return 'not planning now';
  if (car.finished) return 'finished';
  const opt = planOptions(state, seat).gears.find(g => g.gear === plan.gear);
  if (!opt) return 'gear not allowed';
  const playables = car.hand.filter(playable);
  if (playables.length < plan.gear) return null;
  if (plan.cards.length !== plan.gear) return `play exactly ${plan.gear} cards`;
  for (const cid of plan.cards) {
    const c = car.hand.find(h => h.id === cid);
    if (!c || !playable(c)) return 'card not playable';
  }
  return null;
}

export function legal(state) {
  if (state.phase === 'over') return [];
  if (state.phase === 'plan') return state.cars.filter(c => !c.finished && !state.plans[c.seat]).map(c => ({seat: c.seat, kind: 'plan'}));
  return [{seat: state.turn, kind: state.phase}];
}

// Apply one action. Returns the events that happened, in order, for a skin to animate.
export function act(state, action) {
  const events = [];
  const car = state.cars[action.seat];
  const want = legal(state).find(l => l.seat === action.seat && l.kind === action.type);
  if (!want) throw new Error(`illegal ${action.type} for seat ${action.seat} in ${state.phase}`);

  if (action.type === 'plan') {
    const err = validatePlan(state, action.seat, action);
    if (err) throw new Error(err);
    const shift = action.gear - car.gear;
    if (Math.abs(shift) === 2) payHeat(state, car, 1, events, 'double shift');
    if (shift) events.push({type: 'shift', seat: car.seat, from: car.gear, to: action.gear});
    car.gear = action.gear;
    const playables = car.hand.filter(playable);
    let cards, cluttered = false;
    if (playables.length < car.gear) {
      cluttered = true;
      cards = [...playables];
      const heats = car.hand.filter(c => c.kind === 'heat');
      while (cards.length < car.gear && heats.length) cards.push(heats.shift());
    } else cards = action.cards.map(cid => car.hand.find(h => h.id === cid));
    car.hand = car.hand.filter(h => !cards.includes(h));
    car.play = cards;
    state.plans[car.seat] = {cluttered};
    events.push({type: 'planned', seat: car.seat, count: cards.length});
    if (Object.keys(state.plans).length === state.cars.filter(c => !c.finished).length) startResolution(state, events);
    return events;
  }

  if (action.type === 'react') {
    const t = state.turnInfo;
    const n = Math.min(action.cooldown ?? 0, t.cooldownLeft, car.hand.filter(c => c.kind === 'heat').length);
    for (let i = 0; i < n; i++) {
      const idx = car.hand.findIndex(c => c.kind === 'heat');
      car.engine.push(car.hand.splice(idx, 1)[0]);
    }
    if (n) events.push({type: 'cooldown', seat: car.seat, n});
    t.cooldownLeft -= n;
    if (t.adrenaline) {
      t.speed += 1;
      moveBy(state, car, 1, events, 'adrenaline');
    }
    if (action.boost && car.engine.length) {
      payHeat(state, car, 1, events, 'boost');
      const c = flipForSpeed(state, car, events, 'boost');
      if (c) {
        car.play.push(c);
        t.speed += c.value;
        events.push({type: 'boost', seat: car.seat, value: c.value});
        moveBy(state, car, c.value, events, 'boost');
      }
    }
    afterReact(state, events);
    return events;
  }

  if (action.type === 'slip') {
    if (action.take) {
      events.push({type: 'slipstream', seat: car.seat});
      moveBy(state, car, 2, events, 'slipstream');
    }
    checkCorners(state, events);
    return events;
  }

  if (action.type === 'discard') {
    for (const cid of action.cards ?? []) {
      const i = car.hand.findIndex(c => c.id === cid && discardable(c));
      if (i >= 0) car.discard.push(car.hand.splice(i, 1)[0]);
    }
    if (action.cards?.length) events.push({type: 'discard', seat: car.seat, n: action.cards.length});
    replenish(state, events);
    return events;
  }
  throw new Error('unknown action ' + action.type);
}

function payHeat(state, car, n, events, reason) {
  const paid = Math.min(n, car.engine.length);
  for (let i = 0; i < paid; i++) car.discard.push(car.engine.pop());
  if (paid) events.push({type: 'heat', seat: car.seat, n: paid, reason});
  return paid;
}

function moveBy(state, car, n, events, reason) {
  const from = car.pos, fromSpot = car.spot;
  const blocked = place(state, car, car.pos + n);
  events.push({type: 'move', seat: car.seat, from, fromSpot, to: car.pos, spot: car.spot, reason, blocked});
}

function startResolution(state, events) {
  const active = state.cars.filter(c => !c.finished).sort(ahead);
  state.order = active.map(c => c.seat);
  const started = state.cars.length;
  state.adrenaline = new Set(active.slice(started >= 5 ? -2 : -1).map(c => c.seat));
  events.push({type: 'resolve', order: [...state.order]});
  nextTurn(state, events);
}

function nextTurn(state, events) {
  if (!state.order.length) return endRound(state, events);
  const car = state.cars[state.order.shift()];
  state.turn = car.seat;
  const cluttered = state.plans[car.seat].cluttered;
  state.turnInfo = {startPos: car.pos, speed: 0, adrenaline: false, cooldownLeft: 0};
  events.push({type: 'turn', seat: car.seat});
  events.push({type: 'reveal', seat: car.seat, cards: [...car.play]});
  if (cluttered) {
    events.push({type: 'cluttered', seat: car.seat});
    car.gear = 1;
    return replenish(state, events);
  }
  let speed = 0;
  for (const c of [...car.play]) {
    if (c.kind === 'stress') {
      const s = flipForSpeed(state, car, events, 'stress');
      if (s) { car.play.push(s); speed += s.value; }
    } else speed += c.value;
  }
  state.turnInfo.speed = speed;
  events.push({type: 'speed', seat: car.seat, speed});
  moveBy(state, car, speed, events, 'speed');
  const t = state.turnInfo;
  t.adrenaline = state.adrenaline.has(car.seat);
  if (t.adrenaline) events.push({type: 'adrenaline', seat: car.seat});
  t.cooldownLeft = COOLDOWN_BY_GEAR[car.gear] + (t.adrenaline ? 1 : 0);
  state.phase = 'react';
}

export function reactOptions(state) {
  const car = state.cars[state.turn];
  const t = state.turnInfo;
  return {
    cooldown: Math.min(t.cooldownLeft, car.hand.filter(c => c.kind === 'heat').length),
    canBoost: car.engine.length > 0,
    adrenaline: t.adrenaline,
    speed: t.speed,
    corner: nextCornerFrom(state, t.startPos),
  };
}
const nextCornerFrom = (state, pos) => nextCorner(state, pos);

function afterReact(state, events) {
  const car = state.cars[state.turn];
  if (canSlipstream(state, car)) { state.phase = 'slip'; return; }
  checkCorners(state, events);
}

export function canSlipstream(state, car) {
  if (car.pos >= state.finishLine) return false;
  const others = state.cars.filter(c => c !== car && !c.finished);
  return others.some(o => o.pos === car.pos || o.pos === car.pos + 1);
}

function checkCorners(state, events) {
  const car = state.cars[state.turn];
  const t = state.turnInfo;
  for (const corner of cornersCrossed(state, t.startPos, car.pos)) {
    const over = t.speed - corner.limit;
    events.push({type: 'corner', seat: car.seat, corner, speed: t.speed, over: Math.max(0, over)});
    if (over <= 0) continue;
    if (car.engine.length >= over) { payHeat(state, car, over, events, 'corner'); continue; }
    payHeat(state, car, car.engine.length, events, 'corner');
    const stressN = car.gear >= 3 ? 2 : 1;
    for (let i = 0; i < stressN; i++) car.hand.push({id: state.nextId(), kind: 'stress', value: 0});
    const from = car.pos, fromSpot = car.spot;
    place(state, car, corner.abs - 1);
    car.gear = 1;
    events.push({type: 'spinout', seat: car.seat, corner, from, fromSpot, to: car.pos, spot: car.spot, stress: stressN});
    break;
  }
  state.phase = 'discard';
  if (car.bot) { /* bots discard through act like anyone */ }
}

function replenish(state, events) {
  const car = state.cars[state.turn];
  car.discard.push(...car.play);
  car.play = [];
  const before = car.hand.length;
  draw(state, car, HAND_SIZE - car.hand.length, events);
  events.push({type: 'draw', seat: car.seat, n: car.hand.length - before});
  if (car.pos >= state.finishLine && !car.crossed) {
    car.crossed = true;
    events.push({type: 'cross', seat: car.seat});
  }
  state.phase = 'plan';
  state.turn = null;
  if (state.order.length) {
    state.phase = 'resolving';
    nextTurn(state, events);
  } else endRound(state, events);
}

function endRound(state, events) {
  const crossed = state.cars.filter(c => c.crossed && !c.finished).sort(ahead);
  for (const c of crossed) {
    c.finished = true;
    c.place = state.finishOrder.push(c.seat);
    events.push({type: 'finish', seat: c.seat, place: c.place});
  }
  state.plans = {};
  state.turn = null;
  if (state.cars.every(c => c.finished)) {
    state.phase = 'over';
    events.push({type: 'over', order: [...state.finishOrder]});
    return;
  }
  state.round++;
  state.phase = 'plan';
  events.push({type: 'round', round: state.round});
}

// ---------- Bots ----------

function combos(cards, k) {
  const out = [];
  const rec = (start, pick) => {
    if (pick.length === k) return out.push([...pick]);
    for (let i = start; i < cards.length; i++) { pick.push(cards[i]); rec(i + 1, pick); pick.pop(); }
  };
  rec(0, []);
  return out;
}

const expected = c => (c.kind === 'stress' ? 2.5 : c.value);

function cornerCost(state, car, from, speed) {
  let cost = 0, heatLeft = car.engine.length;
  for (const corner of cornersCrossed(state, from, from + speed)) {
    const over = speed - corner.limit;
    if (over <= 0) continue;
    if (over > heatLeft) return 99;
    cost += over * (1.4 + 5 / (heatLeft + 1));
    heatLeft -= over;
  }
  return cost;
}

export function botAction(state, seat) {
  const car = state.cars[seat];
  if (state.phase === 'plan') {
    const {gears} = planOptions(state, seat);
    const cards = car.hand.filter(playable);
    const heatInHand = car.hand.filter(c => c.kind === 'heat').length;
    let best = null;
    for (const {gear, heatCost} of gears) {
      const cool = Math.min(COOLDOWN_BY_GEAR[gear], heatInHand) * (0.8 + 4 / (car.engine.length + 1));
      if (cards.length < gear) {
        const score = -5;
        if (!best || score > best.score) best = {score, gear, cards: []};
        continue;
      }
      for (const pick of combos(cards, gear)) {
        const speed = pick.reduce((s, c) => s + expected(c), 0);
        const stressN = pick.filter(c => c.kind === 'stress').length;
        const worst = pick.reduce((s, c) => s + (c.kind === 'stress' ? 4 : c.value), 0);
        const risk = cornerCost(state, car, car.pos, Math.round(speed)) + (cornerCost(state, car, car.pos, worst) >= 99 ? 4 * stressN : 0);
        const stressBonus = stressN * 0.6;
        const end = car.pos + Math.round(speed);
        const nc = nextCorner(state, end);
        const nextMin = Math.max(1, gear - 1) * 1.6;
        const nextOver = nc && nc.abs - end <= nextMin ? nextMin - nc.limit : 0;
        const ahead = nextOver > 0 ? (nextOver > car.engine.length - heatCost - risk / 2 ? 5 : nextOver) : 0;
        const score = speed - risk - ahead - heatCost * 1.5 + stressBonus + cool + state.rng() * 0.3;
        if (!best || score > best.score) best = {score, gear, cards: pick.map(c => c.id)};
      }
    }
    return {type: 'plan', seat, gear: best.gear, cards: best.cards};
  }
  if (state.phase === 'react') {
    const opt = reactOptions(state);
    const t = state.turnInfo;
    const boostSafe = cornerCost(state, car, t.startPos, t.speed + 4 + (opt.adrenaline ? 1 : 0)) < 3;
    return {type: 'react', seat, cooldown: opt.cooldown, boost: opt.canBoost && car.engine.length >= 3 && boostSafe};
  }
  if (state.phase === 'slip') {
    const t = state.turnInfo;
    const safe = cornerCost(state, car, t.startPos, car.pos + 2 - t.startPos) < 99 &&
      cornersCrossed(state, t.startPos, car.pos + 2).every(c => t.speed - c.limit <= car.engine.length);
    return {type: 'slip', seat, take: safe};
  }
  if (state.phase === 'discard') {
    const junk = car.hand.filter(c => isSpeed(c) && c.value <= 1 && car.gear >= 3).map(c => c.id);
    return {type: 'discard', seat, cards: junk};
  }
  return null;
}

// Plays every pending bot decision. Returns the batches of events in order.
export function runBots(state) {
  const batches = [];
  for (let guard = 0; guard < 500; guard++) {
    const next = legal(state).find(l => state.cars[l.seat].bot);
    if (!next) break;
    batches.push(act(state, botAction(state, next.seat)));
  }
  return batches;
}
