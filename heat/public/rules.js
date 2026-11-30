// The race rules of Heat: Pedal to the Metal as pure functions over a plain JSON state, with the optional Garage,
// Weather and Road Conditions modules (no Legends). Randomness lives in the state as a seed, so a stored race
// resumes exactly. `act` applies one decision and returns the events it caused, in order, for the table to animate.
import {getTrack} from './tracks.js';
import {UPGRADES, UPGRADE_BY_KEY, COPIES, WEATHER, WEATHER_BY_ID, ROAD_BAG, ROAD_BY_ID} from './modules.js';

export const HAND_SIZE = 7;
export const ENGINE_HEAT = 6;
export const START_STRESS = 3;
export const COOLDOWN_BY_GEAR = {1: 3, 2: 1, 3: 0, 4: 0};
export const DRAFT_ROUNDS = 3;
export const DEFAULT_OPTIONS = {garage: 'off', weather: false, road: false};

export const isSpeed = c => c.kind === 'speed' || c.kind === 'upgrade';
export const playable = c => c.kind !== 'heat';
export const discardable = c => isSpeed(c);
export const upgradeOf = c => (c.kind === 'upgrade' && c.key ? UPGRADE_BY_KEY[c.key] : null);
export const symOf = c => upgradeOf(c)?.sym ?? {};

function rand(state) {
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffle(state, arr) {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rand(state) * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}

const card = (state, kind, value = 0, extra = {}) => ({id: 'c' + state.nextCard++, kind, value, ...extra});

export const trackOf = state => getTrack(state.trackId);

// cars: [{name, ...anything the room wants to keep}] in seat order.
export function createRace({trackId, laps, seed, cars, options = {}}) {
  const opts = {...DEFAULT_OPTIONS, ...options};
  const track = getTrack(trackId);
  const state = {
    trackId, laps, options: opts, rng: seed >>> 0, nextCard: 0, round: 1,
    finishLine: track.length * laps,
    phase: 'plan', plans: {}, order: [], turn: null, turnInfo: null, adrenaline: [], finishOrder: [], cars: [],
    weather: null, road: {}, draft: null, removed: [],
  };
  if (opts.weather) state.weather = WEATHER[Math.floor(rand(state) * WEATHER.length)].id;
  if (opts.road) {
    const bag = shuffle(state, [...ROAD_BAG]);
    track.corners.forEach(c => { state.road[c.n] = bag.pop(); });
  }
  const grid = shuffle(state, [...cars.keys()]);
  state.cars = cars.map((info, seat) => {
    const slot = grid.indexOf(seat);
    return {
      ...info, seat, slot,
      // The grid fills back from the line: pole is space -1 on the race line, then -1 outside, -2 race line...
      pos: -1 - Math.floor(slot / 2), spot: slot % 2, gear: 1,
      deck: [], hand: [], discard: [], play: [], engine: [], upgrades: [],
      crossed: false, finished: false, place: null, spins: 0,
    };
  });
  if (opts.garage === 'off') {
    state.cars.forEach(car => {
      car.upgrades = [card(state, 'upgrade', 0), card(state, 'upgrade', 5), card(state, 'heat', 0, {upgrade: true})];
    });
    prepareDecks(state);
  } else startDraft(state);
  return state;
}

function prepareDecks(state) {
  const w = state.weather ? WEATHER_BY_ID[state.weather].setup : {};
  for (const car of state.cars) {
    const deck = [];
    for (const v of [1, 2, 3, 4]) for (let k = 0; k < 3; k++) deck.push(card(state, 'speed', v));
    deck.push(...car.upgrades);
    for (let k = 0; k < START_STRESS + (w.stress ?? 0); k++) deck.push(card(state, 'stress'));
    car.engine = [...Array(ENGINE_HEAT + (w.heat ?? 0))].map(() => card(state, 'heat'));
    for (let k = 0; k < (w.heatToDeck ?? 0); k++) deck.push(car.engine.pop());
    for (let k = 0; k < (w.heatToDiscard ?? 0); k++) car.discard.push(car.engine.pop());
    car.deck = shuffle(state, deck);
    draw(state, car, HAND_SIZE, []);
  }
  state.phase = 'plan';
}

// Garage draft: three rounds, each showing players + 3 upgrades. The back of the grid picks first, and the order
// snakes each round.
function startDraft(state) {
  const levels = state.options.garage === 'advanced' ? ['basic', 'advanced'] : ['basic'];
  const pool = UPGRADES.filter(u => levels.includes(u.level)).flatMap(u => [...Array(COPIES)].map(() => u.key));
  const back = [...state.cars].sort((a, b) => b.slot - a.slot).map(c => c.seat);
  state.draft = {round: 0, pool: shuffle(state, pool), back, order: [], offer: []};
  state.phase = 'draft';
  nextDraftRound(state, []);
}

function nextDraftRound(state, events) {
  const d = state.draft;
  d.round++;
  d.order = d.round % 2 ? [...d.back] : [...d.back].reverse();
  d.offer = d.pool.splice(0, state.cars.length + 3).map(key => card(state, 'upgrade', UPGRADE_BY_KEY[key].speed ?? 0, {key}));
  events.push({type: 'draftRound', round: d.round, offer: d.offer});
}

function takeTop(state, car, events) {
  if (!car.deck.length) {
    if (!car.discard.length) return null;
    car.deck = shuffle(state, car.discard);
    car.discard = [];
    events.push({type: 'reshuffle', seat: car.seat, size: car.deck.length});
  }
  return car.deck.pop();
}

function draw(state, car, n, events) {
  for (let i = 0; i < n; i++) { const c = takeTop(state, car, events); if (!c) return; car.hand.push(c); }
}

// Flip until a plain Speed card (1-4). Upgrades, Stress and Heat go to the discard, as in the rulebook example.
function flipForSpeed(state, car, events, reason) {
  for (let guard = 0; guard < 80; guard++) {
    const c = takeTop(state, car, events);
    if (!c) return null;
    if (state.turnInfo) state.turnInfo.flipped++;
    if (c.kind === 'speed') { events.push({type: 'flip', seat: car.seat, card: c, kept: true, reason}); return c; }
    car.discard.push(c);
    events.push({type: 'flip', seat: car.seat, card: c, kept: false, reason});
  }
  return null;
}

const racing = state => state.cars.filter(c => !c.finished);
const occupants = (state, space, except) => racing(state).filter(c => c !== except && c.pos === space);

// Ending in a full space pushes you back to the first space with a free spot, race line first.
function place(state, car, target) {
  for (let space = target; ; space--) {
    const here = occupants(state, space, car);
    if (here.length < 2) {
      car.pos = space;
      car.spot = here.some(c => c.spot === 0) ? 1 : 0;
      return space !== target;
    }
  }
}

export const lapOf = (state, car) => Math.min(state.laps, Math.max(1, Math.floor(car.pos / trackOf(state).length) + 1));

// The sector after corner n runs from its corner line up to the next corner line. Before the first corner of a lap
// you are still in the sector after the last corner.
export function sectorOf(state, pos) {
  const {length, corners} = trackOf(state);
  const p = ((pos % length) + length) % length;
  const before = corners.filter(c => c.line <= p);
  return (before.length ? before[before.length - 1] : corners[corners.length - 1]).n;
}

const sectorToken = (state, pos) => {
  const id = state.road[sectorOf(state, pos)];
  return id && ROAD_BY_ID[id].kind === 'sector' ? id : null;
};
// Weather effect in force where the car is: only in sectors holding a Weather road token.
const weatherHere = (state, pos) => (state.weather && sectorToken(state, pos) === 'weather' ? WEATHER_BY_ID[state.weather].effect : null);

export function cornerLimit(state, corner) {
  const t = state.road[corner.n];
  return Math.max(1, corner.limit + (t === 'limitUp' ? 1 : t === 'limitDown' ? -1 : 0));
}

function cornerLines(state, from, to) {
  const {length, corners} = trackOf(state);
  const out = [];
  for (let lap = Math.floor(from / length) - 1; lap <= Math.floor(to / length) + 1; lap++)
    for (const c of corners) {
      const abs = c.line + lap * length;
      if (abs > 0 && abs <= state.finishLine) out.push({...c, abs, limit: cornerLimit(state, c), overheat: state.road[c.n] === 'overheat'});
    }
  return out.sort((a, b) => a.abs - b.abs);
}

// The corner line between space abs-1 and abs is crossed by moving from below abs to abs or beyond.
export const cornersCrossed = (state, from, to) => cornerLines(state, from, to).filter(c => from < c.abs && to >= c.abs);
export const nextCorner = (state, pos) => cornerLines(state, pos, pos + trackOf(state).length).find(c => c.abs > pos) ?? null;
export const cornerHeat = (c, speed, adjust = 0) => {
  const over = speed - (c.limit + adjust);
  return over > 0 ? over + (c.overheat ? 1 : 0) : 0;
};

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
    const heatCost = Math.abs(g - car.gear) === 2 ? 1 : 0;
    if (heatCost <= car.engine.length) gears.push({gear: g, heatCost});
  }
  return {gears, playableCount: car.hand.filter(playable).length};
}

export function legal(state) {
  if (state.phase === 'plan') return racing(state).filter(c => !state.plans[c.seat]).map(c => ({seat: c.seat, kind: 'plan'}));
  if (state.phase === 'draft') return [{seat: state.draft.order[0], kind: 'draft'}];
  if (state.phase === 'over') return [];
  return [{seat: state.turn, kind: state.phase}];
}

// Everything the resolving car may do in its React step.
export function reactOptions(state) {
  const car = state.cars[state.turn];
  const t = state.turnInfo;
  const inPlay = car.play.map(symOf);
  const sum = k => inPlay.reduce((s, x) => s + (x[k] ?? 0), 0);
  const weather = weatherHere(state, car.pos);
  const cooldownCap = weather === 'noCooling' ? 0 : t.cooldownBase + sum('cooldown') + (weather === 'cooling' ? 1 : 0);
  return {
    cooldown: Math.min(cooldownCap, car.hand.filter(c => c.kind === 'heat').length),
    canBoost: car.engine.length > 0 || sectorToken(state, car.pos) === 'heatControl',
    freeBoost: sectorToken(state, car.pos) === 'heatControl',
    adrenaline: t.adrenaline,
    speed: t.speed,
    reduceStress: Math.min(sum('reduceStress'), car.hand.filter(c => c.kind === 'stress').length),
    salvage: Math.min(sum('salvage'), car.discard.length),
    accelerate: car.play.filter(c => symOf(c).accelerate).map(c => c.id),
    refresh: car.play.filter(c => symOf(c).refresh).map(c => c.id),
    direct: car.hand.filter(c => symOf(c).direct).map(c => c.id),
    weather,
    sector: sectorOf(state, car.pos),
  };
}

export function slipDistance(state, car) {
  const t = state.turnInfo;
  const sym = car.play.reduce((s, c) => s + (symOf(c).slip ?? 0), 0);
  const road = sectorToken(state, car.pos) === 'slipBoost' ? 1 : 0;
  const weather = weatherHere(state, car.pos) === 'slip2' ? 2 : 0;
  return 2 + sym + road + weather + (t?.slipBonus ?? 0);
}

export function canSlipstream(state, car) {
  if (car.pos >= state.finishLine) return false;
  if (weatherHere(state, car.pos) === 'noSlip') return false;
  return racing(state).some(o => o !== car && (o.pos === car.pos || o.pos === car.pos + 1));
}

function check(state, action) {
  const want = legal(state).find(l => l.seat === action.seat && l.kind === action.type);
  if (!want) return `not your ${action.type} now`;
  const car = state.cars[action.seat];
  if (action.type === 'draft') return state.draft.offer.some(c => c.id === action.card) ? null : 'that upgrade is not on offer';
  if (action.type === 'brake') {
    const pending = car.play.filter(c => upgradeOf(c)?.choices);
    return pending.every(c => upgradeOf(c).choices.includes(action.values?.[c.id])) ? null : 'pick a value for each brake card';
  }
  if (action.type !== 'plan') return null;
  if (!planOptions(state, action.seat).gears.some(g => g.gear === action.gear)) return 'that gear is out of reach';
  if (car.hand.filter(playable).length < action.gear) return null;
  const ids = action.cards ?? [];
  if (ids.length !== action.gear || new Set(ids).size !== ids.length) return `play exactly ${action.gear} cards`;
  if (!ids.every(id => car.hand.some(c => c.id === id && playable(c)))) return 'that card cannot be played';
  return null;
}

// Returns {error} or {events}. Never throws on a bad action, so a room can reject it politely.
export function act(state, action) {
  const err = check(state, action);
  if (err) return {error: err};
  const events = [];
  const car = state.cars[action.seat];
  if (action.type === 'draft') {
    const d = state.draft;
    const pick = d.offer.find(c => c.id === action.card);
    d.offer = d.offer.filter(c => c !== pick);
    car.upgrades.push(pick);
    d.order.shift();
    events.push({type: 'drafted', seat: car.seat, card: pick});
    if (!d.order.length) {
      if (d.round < DRAFT_ROUNDS) nextDraftRound(state, events);
      else { d.offer = []; prepareDecks(state); events.push({type: 'draftDone'}); }
    }
  } else if (action.type === 'plan') {
    if (Math.abs(action.gear - car.gear) === 2) payHeat(car, 1, events, 'shift');
    if (action.gear !== car.gear) events.push({type: 'shift', seat: car.seat, from: car.gear, to: action.gear});
    car.gear = action.gear;
    const playables = car.hand.filter(playable);
    let cards, cluttered = false;
    if (playables.length < car.gear) {
      cluttered = true;
      cards = [...playables, ...car.hand.filter(c => c.kind === 'heat')].slice(0, car.gear);
    } else cards = action.cards.map(id => car.hand.find(c => c.id === id));
    car.hand = car.hand.filter(c => !cards.includes(c));
    car.play = cards;
    state.plans[car.seat] = {cluttered};
    events.push({type: 'planned', seat: car.seat, count: cards.length});
    if (!legal(state).length) startResolution(state, events);
  } else if (action.type === 'brake') {
    for (const c of car.play) if (upgradeOf(c)?.choices) c.value = action.values[c.id];
    events.push({type: 'brake', seat: car.seat, values: action.values});
    revealSpeed(state, car, events);
  } else if (action.type === 'react') {
    react(state, car, action, events);
  } else if (action.type === 'slip') {
    if (action.take) {
      const n = slipDistance(state, car);
      events.push({type: 'slipstream', seat: car.seat, n});
      moveBy(state, car, n, events, 'slipstream');
    }
    checkCorners(state, events);
  } else if (action.type === 'discard') {
    const ids = new Set(action.cards ?? []);
    const gone = car.hand.filter(c => ids.has(c.id) && discardable(c));
    car.hand = car.hand.filter(c => !gone.includes(c));
    car.discard.push(...gone);
    if (gone.length) events.push({type: 'discard', seat: car.seat, cards: gone});
    replenish(state, events);
  }
  return {events};
}

function payHeat(car, n, events, reason) {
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
  const order = racing(state).sort(ahead);
  state.order = order.map(c => c.seat);
  state.adrenaline = order.slice(state.cars.length >= 5 ? -2 : -1).map(c => c.seat);
  events.push({type: 'resolve', order: [...state.order]});
  nextTurn(state, events);
}

function nextTurn(state, events) {
  if (!state.order.length) return endRound(state, events);
  const car = state.cars[state.order.shift()];
  state.turn = car.seat;
  state.turnInfo = {startPos: car.pos, speed: 0, adrenaline: state.adrenaline.includes(car.seat), cooldownBase: 0, adjust: 0, flipped: 0};
  events.push({type: 'turn', seat: car.seat});
  events.push({type: 'reveal', seat: car.seat, cards: car.play.map(c => ({...c}))});
  if (state.plans[car.seat].cluttered) {
    events.push({type: 'cluttered', seat: car.seat});
    car.gear = 1;
    return replenish(state, events);
  }
  if (car.play.some(c => upgradeOf(c)?.choices)) { state.phase = 'brake'; return; }
  revealSpeed(state, car, events);
}

// Applies one played card's mandatory symbols and returns the speed it adds. A card whose Heat cannot be paid is
// discarded and replaced by a flipped Speed card, as with Stress.
function resolveCard(state, car, c, events) {
  const t = state.turnInfo;
  if (c.kind === 'stress') {
    const s = flipForSpeed(state, car, events, 'stress');
    if (s) car.play.push(s);
    return s?.value ?? 0;
  }
  const up = upgradeOf(c);
  if (!up) return c.value;
  const sym = up.sym ?? {};
  if (sym.heat) {
    if (car.engine.length < sym.heat) {
      car.play = car.play.filter(x => x !== c);
      car.discard.push(c);
      events.push({type: 'unpaid', seat: car.seat, card: c});
      const s = flipForSpeed(state, car, events, 'unpaid');
      if (s) car.play.push(s);
      return s?.value ?? 0;
    }
    payHeat(car, sym.heat, events, 'upgrade');
  }
  if (sym.scrap) for (let i = 0; i < sym.scrap; i++) {
    const s = takeTop(state, car, events);
    if (!s) break;
    car.discard.push(s);
    events.push({type: 'scrap', seat: car.seat, card: s});
  }
  if (sym.adjust) t.adjust += sym.adjust;
  if (up.flip) {
    const s = flipForSpeed(state, car, events, 'upgrade');
    if (s) car.play.push(s);
    return s?.value ?? 0;
  }
  return c.value;
}

function revealSpeed(state, car, events) {
  let speed = 0;
  for (const c of [...car.play]) speed += resolveCard(state, car, c, events);
  state.turnInfo.speed = speed;
  events.push({type: 'speed', seat: car.seat, speed, adjust: state.turnInfo.adjust});
  moveBy(state, car, speed, events, 'speed');
  if (state.turnInfo.adrenaline) events.push({type: 'adrenaline', seat: car.seat});
  state.turnInfo.cooldownBase = COOLDOWN_BY_GEAR[car.gear] + (state.turnInfo.adrenaline ? 1 : 0);
  state.phase = 'react';
}

// Adrenaline's extra space is optional (send adrenaline: false to decline); its extra Cooldown is always there.
// React symbols resolve in one fixed order: direct play, cooldown, reduce stress, salvage, adrenaline, boost,
// accelerate, refresh. Every choice is optional, so the order never makes a driver worse off.
function react(state, car, action, events) {
  const t = state.turnInfo;
  for (const id of action.direct ?? []) {
    const c = car.hand.find(h => h.id === id && symOf(h).direct);
    if (!c) continue;
    car.hand = car.hand.filter(h => h !== c);
    car.play.push(c);
    events.push({type: 'direct', seat: car.seat, card: c});
    const v = resolveCard(state, car, c, events);
    t.speed += v;
    if (v) moveBy(state, car, v, events, 'direct');
  }
  const opt = reactOptions(state);
  const n = Math.max(0, Math.min(action.cooldown | 0, opt.cooldown));
  for (let i = 0; i < n; i++) car.engine.push(car.hand.splice(car.hand.findIndex(c => c.kind === 'heat'), 1)[0]);
  if (n) events.push({type: 'cooldown', seat: car.seat, n});
  const stress = (action.reduceStress ?? []).map(id => car.hand.find(c => c.id === id && c.kind === 'stress')).filter(Boolean).slice(0, opt.reduceStress);
  if (stress.length) {
    car.hand = car.hand.filter(c => !stress.includes(c));
    car.discard.push(...stress);
    events.push({type: 'reduceStress', seat: car.seat, n: stress.length});
  }
  const salvage = [...new Set(action.salvage ?? [])].map(id => car.discard.find(c => c.id === id)).filter(Boolean).slice(0, opt.salvage);
  if (salvage.length) {
    car.discard = car.discard.filter(c => !salvage.includes(c));
    car.deck = shuffle(state, [...car.deck, ...salvage]);
    events.push({type: 'salvage', seat: car.seat, cards: salvage});
  }
  if (t.adrenaline && action.adrenaline !== false) { t.speed += 1; moveBy(state, car, 1, events, 'adrenaline'); }
  if (action.boost && opt.canBoost) {
    if (opt.freeBoost) events.push({type: 'heatControl', seat: car.seat});
    else payHeat(car, 1, events, 'boost');
    const c = flipForSpeed(state, car, events, 'boost');
    if (c) {
      car.play.push(c);
      t.speed += c.value;
      events.push({type: 'boost', seat: car.seat, value: c.value});
      moveBy(state, car, c.value, events, 'boost');
    }
  }
  if (action.accelerate) {
    const accel = car.play.filter(c => symOf(c).accelerate).length;
    const gain = accel * (car.play.length);
    if (gain) {
      t.speed += gain;
      events.push({type: 'accelerate', seat: car.seat, n: gain});
      moveBy(state, car, gain, events, 'accelerate');
    }
  }
  for (const id of action.refresh ?? []) {
    const c = car.play.find(p => p.id === id && symOf(p).refresh);
    if (!c) continue;
    car.play = car.play.filter(p => p !== c);
    car.deck.push(c);
    events.push({type: 'refresh', seat: car.seat, card: c});
  }
  if (canSlipstream(state, car)) state.phase = 'slip';
  else checkCorners(state, events);
}

function checkCorners(state, events) {
  const car = state.cars[state.turn];
  const t = state.turnInfo;
  for (const corner of cornersCrossed(state, t.startPos, car.pos)) {
    const heat = cornerHeat(corner, t.speed, t.adjust);
    events.push({type: 'corner', seat: car.seat, corner, speed: t.speed, limit: corner.limit + t.adjust, over: heat});
    if (!heat) continue;
    if (car.engine.length >= heat) { payHeat(car, heat, events, 'corner'); continue; }
    payHeat(car, car.engine.length, events, 'corner');
    const stress = car.gear >= 3 ? 2 : 1;
    for (let i = 0; i < stress; i++) car.hand.push(card(state, 'stress'));
    const from = car.pos, fromSpot = car.spot;
    place(state, car, corner.abs - 1);
    car.gear = 1;
    car.spins++;
    events.push({type: 'spinout', seat: car.seat, corner, from, fromSpot, to: car.pos, spot: car.spot, stress});
    break;
  }
  state.phase = 'discard';
}

function replenish(state, events) {
  const car = state.cars[state.turn];
  const once = car.play.filter(c => symOf(c).oneTime);
  if (once.length) { state.removed.push(...once); events.push({type: 'oneTime', seat: car.seat, cards: once}); }
  car.discard.push(...car.play.filter(c => !once.includes(c)));
  car.play = [];
  const before = car.hand.length;
  draw(state, car, HAND_SIZE - car.hand.length, events);
  events.push({type: 'draw', seat: car.seat, n: car.hand.length - before});
  if (car.pos >= state.finishLine && !car.crossed) { car.crossed = true; events.push({type: 'cross', seat: car.seat}); }
  state.turn = null;
  state.turnInfo = null;
  state.phase = 'resolving';
  nextTurn(state, events);
}

function endRound(state, events) {
  for (const c of racing(state).filter(c => c.crossed).sort(ahead)) {
    c.finished = true;
    c.place = state.finishOrder.push(c.seat);
    events.push({type: 'finish', seat: c.seat, place: c.place});
  }
  state.plans = {};
  state.turn = null;
  state.turnInfo = null;
  if (!racing(state).length) {
    state.phase = 'over';
    events.push({type: 'over', order: [...state.finishOrder]});
    return;
  }
  state.round++;
  state.phase = 'plan';
  events.push({type: 'round', round: state.round});
}

// What one card adds to speed, as a range: Stress and flip upgrades give 1-4, Brakes give their choices.
export function cardRange(c) {
  if (c.kind === 'stress') return [1, 4];
  const up = upgradeOf(c);
  if (up?.flip) return [1, 4];
  if (up?.choices) return [Math.min(...up.choices), Math.max(...up.choices)];
  return [c.value, c.value];
}

// Where the selected cards would put the car, ignoring Heat, Slipstream, Adrenaline, React symbols and other cars.
export function projection(state, seat, cardIds) {
  const car = state.cars[seat];
  const cards = cardIds.map(id => car.hand.find(c => c.id === id)).filter(Boolean);
  const min = cards.reduce((s, c) => s + cardRange(c)[0], 0);
  const max = cards.reduce((s, c) => s + cardRange(c)[1], 0);
  const adjust = cards.reduce((s, c) => s + (symOf(c).adjust ?? 0), 0);
  const cost = speed => cornersCrossed(state, car.pos, car.pos + speed)
    .map(c => ({n: c.n, name: c.name, limit: c.limit + adjust, heat: cornerHeat(c, speed, adjust)}));
  return {from: car.pos, min, max, toMin: car.pos + min, toMax: car.pos + max, adjust, cornersMin: cost(min), cornersMax: cost(max)};
}

// ---------- Bots ----------

function combos(cards, k) {
  const out = [];
  const rec = (start, pick) => {
    if (pick.length === k) return void out.push([...pick]);
    for (let i = start; i < cards.length; i++) { pick.push(cards[i]); rec(i + 1, pick); pick.pop(); }
  };
  rec(0, []);
  return out;
}

function cornerCost(state, car, from, speed, adjust = 0) {
  let cost = 0, heatLeft = car.engine.length;
  for (const corner of cornersCrossed(state, from, from + speed)) {
    const heat = cornerHeat(corner, speed, adjust);
    if (!heat) continue;
    if (heat > heatLeft) return 99;
    cost += heat * (1.4 + 5 / (heatLeft + 1));
    heatLeft -= heat;
  }
  return cost;
}

const DRAFT_TASTE = {turbo: 3, fuel: 2.6, tires: 2.4, wings: 2.2, cooling: 2.2, body: 2, suspension: 1.8, pedal: 1.6, rpm: 1.5, brakes: 1.5, '4wd': 1.2};

// level 'normal' plays loosely, 'hard' plans for the next corner and keeps its engine cool.
export function botAction(state, seat, level = 'normal') {
  const car = state.cars[seat];
  const hard = level === 'hard';
  const noise = hard ? 0.2 : 1.6;
  if (state.phase === 'draft') {
    const taste = c => DRAFT_TASTE[upgradeOf(c).cat] + (upgradeOf(c).level === 'advanced' ? 0.5 : 0) + rand(state) * noise;
    const best = state.draft.offer.map(c => ({c, v: taste(c)})).sort((a, b) => b.v - a.v)[0].c;
    return {type: 'draft', seat, card: best.id};
  }
  if (state.phase === 'plan') {
    const cards = car.hand.filter(playable);
    const heatInHand = car.hand.filter(c => c.kind === 'heat').length;
    let best = null;
    for (const {gear, heatCost} of planOptions(state, seat).gears) {
      if (cards.length < gear) {
        if (!best) best = {score: -50, gear, cards: []};
        continue;
      }
      const cool = Math.min(COOLDOWN_BY_GEAR[gear], heatInHand) * (0.8 + 4 / (car.engine.length + 1));
      for (const pick of combos(cards, gear)) {
        const range = pick.map(cardRange);
        const speed = range.reduce((s, [a, b]) => s + (a + b) / 2, 0);
        const worst = range.reduce((s, [, b]) => s + b, 0);
        const unknown = pick.filter(c => c.kind === 'stress' || upgradeOf(c)?.flip).length;
        const adjust = pick.reduce((s, c) => s + (symOf(c).adjust ?? 0), 0);
        const upHeat = pick.reduce((s, c) => s + (symOf(c).heat ?? 0), 0);
        const risk = cornerCost(state, car, car.pos, Math.round(speed), adjust) + (cornerCost(state, car, car.pos, worst, adjust) >= 99 ? 4 * unknown : 0);
        let look = 0;
        if (hard) {
          const end = car.pos + Math.round(speed);
          const nc = nextCorner(state, end);
          const nextMin = Math.max(1, gear - 1) * 1.6;
          const over = nc && nc.abs - end <= nextMin ? nextMin - nc.limit : 0;
          look = over > 0 ? (over > car.engine.length - heatCost - risk / 2 ? 5 : over) : 0;
        }
        const stressN = pick.filter(c => c.kind === 'stress').length;
        const score = speed - risk - look - (heatCost + upHeat) * 1.5 + stressN * 0.6 + cool + rand(state) * noise;
        if (!best || score > best.score) best = {score, gear, cards: pick.map(c => c.id)};
      }
    }
    return {type: 'plan', seat, gear: best.gear, cards: best.cards};
  }
  if (state.phase === 'brake') {
    const t = state.turnInfo;
    const fixed = car.play.filter(c => !upgradeOf(c)?.choices).reduce((s, c) => s + cardRange(c)[0], 0);
    const values = {};
    for (const c of car.play.filter(c => upgradeOf(c)?.choices)) {
      const ok = upgradeOf(c).choices.filter(v => cornerCost(state, car, t.startPos, fixed + v) < 3);
      values[c.id] = ok.length ? Math.max(...ok) : Math.min(...upgradeOf(c).choices);
    }
    return {type: 'brake', seat, values};
  }
  if (state.phase === 'react') {
    const opt = reactOptions(state);
    const t = state.turnInfo;
    const adrenaline = !opt.adrenaline || cornerCost(state, car, t.startPos, t.speed + 1, t.adjust) <= cornerCost(state, car, t.startPos, t.speed, t.adjust);
    const safe = extra => cornerCost(state, car, t.startPos, t.speed + extra + (opt.adrenaline && adrenaline ? 1 : 0), t.adjust) < 3;
    const accelGain = opt.accelerate.length * (car.play.length);
    return {
      type: 'react', seat, adrenaline,
      direct: opt.direct.filter(() => safe(3)),
      cooldown: opt.cooldown,
      reduceStress: car.hand.filter(c => c.kind === 'stress').slice(0, opt.reduceStress).map(c => c.id),
      salvage: [...car.discard].filter(isSpeed).sort((a, b) => b.value - a.value).slice(0, opt.salvage).map(c => c.id),
      boost: opt.canBoost && (opt.freeBoost || car.engine.length >= 3) && safe(4),
      accelerate: accelGain > 0 && safe(accelGain + 2),
      refresh: opt.refresh,
    };
  }
  if (state.phase === 'slip') {
    const t = state.turnInfo;
    const n = slipDistance(state, car);
    const safe = cornersCrossed(state, t.startPos, car.pos + n).every(c => cornerHeat(c, t.speed, t.adjust) <= car.engine.length);
    return {type: 'slip', seat, take: safe};
  }
  if (state.phase === 'discard') {
    return {type: 'discard', seat, cards: car.gear >= 3 ? car.hand.filter(c => isSpeed(c) && !upgradeOf(c) && c.value <= 1).map(c => c.id) : []};
  }
  return null;
}
