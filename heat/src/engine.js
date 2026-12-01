// The room around a race: seats, host settings, bots, hidden information and the event log. The race rules
// themselves live in public/rules.js, shared with the browser. Everything here is plain JSON so a room can be stored.
import {TRACKS, TRACK_BY_ID} from '../public/tracks.js';
import * as R from '../public/rules.js';

export const MIN_CARS = 2, MAX_CARS = 6;
export const BOT_LEVELS = ['normal', 'hard'];
export const PACES = [1, 2, 4];
const EVENT_LOG = 160;
const BOT_NAMES = ['Ayrton', 'Niki', 'Stirling', 'Juan', 'Jackie', 'Graham', 'Lella', 'Jochen'];
// Race decisions go straight to rules.act, which validates them. 'draft' and 'brake' only come up with the Garage module.
const DRIVE = new Set(['plan', 'react', 'slip', 'discard', 'draft', 'brake']);

const fail = m => { throw Error(m); };
const ev = (s, e) => { s.events.push({seq: ++s.seq, ...e}); if (s.events.length > EVENT_LOG) s.events.splice(0, s.events.length - EVENT_LOG); };
const newPlayer = (id, name, bot = null) => ({id, name, bot, away: false});
export const GARAGE_LEVELS = ['off', 'basic', 'advanced'];
// `modules` is handed to rules.createRace as its options: Garage level, Weather and Road Conditions.
const defaults = () => ({track: TRACKS[0].id, laps: TRACKS[0].laps[0], pace: 1, modules: {...R.DEFAULT_OPTIONS}});
const cleanModules = m => ({
  garage: GARAGE_LEVELS.includes(m?.garage) ? m.garage : 'off',
  weather: m?.weather === true,
  road: m?.road === true,
});

export function createRoom(code, name, id) {
  return {v: 1, code, host: id, phase: 'lobby', seq: 0, events: [], players: [newPlayer(id, name)], options: defaults(), race: null, raceNo: 0, nextBot: 1};
}

// Brings a stored room up to the current shape, and sends it back to the lobby if its circuit no longer exists.
export function upgrade(s) {
  if (!s) return s;
  s.options = {...defaults(), ...s.options};
  s.options.modules = cleanModules(s.options.modules);
  s.events ??= [];
  s.seq ??= 0;
  s.raceNo ??= 0;
  s.nextBot ??= 1;
  for (const p of s.players) { p.bot ??= null; p.away ??= false; }
  const track = TRACK_BY_ID[s.options.track];
  if (!track || (s.race && !TRACK_BY_ID[s.race.trackId])) { s.options = defaults(); s.race = null; s.phase = 'lobby'; }
  else if (!track.laps.includes(s.options.laps)) s.options.laps = track.laps[0];
  if (!PACES.includes(s.options.pace)) s.options.pace = 1;
  return s;
}

function freeName(s, name) {
  const taken = new Set(s.players.map(p => p.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) if (!taken.has(`${name} ${n}`.toLowerCase())) return `${name} ${n}`;
}

export function join(s, name, id) {
  if (s.phase !== 'lobby') fail('That race has already started.');
  if (s.players.length >= MAX_CARS) fail(`The grid is full (${MAX_CARS} cars).`);
  s.players.push(newPlayer(id, freeName(s, name)));
}

const seatAt = (s, seat) => (Number.isInteger(seat) && s.players[seat]) || fail('Nobody sits there.');
const isBot = p => !!p && (!!p.bot || p.away);
const botSeats = s => (s.phase === 'race' ? R.legal(s.race).filter(l => isBot(s.players[l.seat])).map(l => l.seat) : []);
export const waitingSeats = s => (s.phase === 'race' ? R.legal(s.race).map(l => l.seat) : []);
export const botToMove = s => botSeats(s).length > 0;
export const waitingSeat = s => botSeats(s)[0] ?? -1;

// Roughly how long each event plays on screen at 1x, so a bot does not act before people have seen the last move.
const SCREEN_MS = {
  start: 1200, shift: 150, heat: 500, planned: 200, resolve: 600, turn: 500, flip: 450, speed: 300, adrenaline: 350, cooldown: 400,
  boost: 200, slipstream: 400, cluttered: 600, discard: 250, reshuffle: 300, draw: 250, cross: 500, finish: 1600, round: 500, spinout: 1700, over: 0,
  drafted: 1000, draftDone: 2200, brake: 600, unpaid: 900, scrap: 450, direct: 700, reduceStress: 650, salvage: 750, accelerate: 600,
  refresh: 550, oneTime: 700, heatControl: 500,
};
export function screenMs(e) {
  if (e.type === 'draftRound') return 700 + e.offer.length * 110;
  if (e.type === 'move') return Math.max(420, 180 + Math.abs(e.to - e.from) * 210) + 100;
  if (e.type === 'reveal') return 100 + e.cards.length * 150;
  if (e.type === 'corner') return e.over ? 950 : 600;
  return SCREEN_MS[e.type] ?? 150;
}
export function botDelay(s, sinceSeq) {
  const shown = s.events.reduce((t, e) => t + (e.seq > sinceSeq ? screenMs(e) : 0), 0);
  return Math.min(12000, 500 + shown) / s.options.pace;
}

export function botMove(s, seat) {
  const {seat: _, ...action} = R.botAction(s.race, seat, s.players[seat].bot ?? 'normal');
  return action;
}

function startRace(s, rng) {
  const {track, laps} = s.options;
  s.race = R.createRace({trackId: track, laps, seed: Math.floor(rng() * 2 ** 32), cars: s.players.map(p => ({name: p.name})), options: s.options.modules});
  s.phase = 'race';
  s.raceNo++;
  ev(s, {type: 'start', raceNo: s.raceNo, track, laps, grid: s.race.cars.map(c => ({pos: c.pos, spot: c.spot}))});
  // rules.createRace opens the first draft round without returning its event, so the room logs it here.
  const d = s.race.draft;
  if (s.race.phase === 'draft') ev(s, {type: 'draftRound', round: d.round, offer: d.offer});
}

function drive(s, seat, a) {
  if (s.phase !== 'race') fail('There is no race running.');
  if (a.cards !== undefined && !Array.isArray(a.cards)) fail('Invalid action.');
  const res = R.act(s.race, {...a, seat});
  if (res.error) fail(res.error[0].toUpperCase() + res.error.slice(1) + '.');
  for (const e of res.events) ev(s, e);
  if (s.race.phase === 'over') s.phase = 'over';
}

export function act(s, id, a, rng = Math.random) {
  const seat = s.players.findIndex(p => p.id === id);
  if (seat < 0) fail('You are not at this table.');
  if (!a || typeof a.type !== 'string') fail('Invalid action.');
  if (DRIVE.has(a.type)) return drive(s, seat, a);
  const host = s.host === id;
  const hostOnly = () => host || fail('Only the host can do that.');
  const inLobby = () => s.phase === 'lobby' || fail('That can only change in the lobby.');
  switch (a.type) {
    case 'opts': {
      hostOnly();
      if (a.pace !== undefined) { PACES.includes(a.pace) || fail('Pick a pace of 1x, 2x or 4x.'); s.options.pace = a.pace; }
      if (a.track !== undefined) {
        inLobby();
        const track = Object.hasOwn(TRACK_BY_ID, a.track) ? TRACK_BY_ID[a.track] : fail('That circuit does not exist.');
        s.options.track = track.id;
        if (!track.laps.includes(s.options.laps)) s.options.laps = track.laps[0];
      }
      if (a.laps !== undefined) {
        inLobby();
        TRACK_BY_ID[s.options.track].laps.includes(a.laps) || fail(`${TRACK_BY_ID[s.options.track].name} runs ${TRACK_BY_ID[s.options.track].laps.join(' or ')} laps.`);
        s.options.laps = a.laps;
      }
      if (a.garage !== undefined) {
        inLobby();
        GARAGE_LEVELS.includes(a.garage) || fail('The Garage is off, basic, or basic and advanced.');
        s.options.modules.garage = a.garage;
      }
      for (const k of ['weather', 'road']) if (a[k] !== undefined) {
        inLobby();
        typeof a[k] === 'boolean' || fail(`Turn ${k === 'road' ? 'Road Conditions' : 'Weather'} on or off.`);
        s.options.modules[k] = a[k];
      }
      return;
    }
    case 'addBot': {
      hostOnly(); inLobby();
      if (s.players.length >= MAX_CARS) fail(`The grid is full (${MAX_CARS} cars).`);
      const level = BOT_LEVELS.includes(a.level) ? a.level : 'normal';
      const name = BOT_NAMES.find(n => !s.players.some(p => p.name === n)) ?? 'Bot';
      s.players.push(newPlayer('bot-' + s.nextBot++, freeName(s, name), level));
      return;
    }
    case 'kick': {
      hostOnly(); inLobby();
      const target = seatAt(s, a.seat);
      if (target.id === id) fail('You cannot remove yourself.');
      s.players.splice(a.seat, 1);
      return;
    }
    case 'start': {
      hostOnly(); inLobby();
      if (s.players.length < MIN_CARS) fail(`A race needs at least ${MIN_CARS} cars. Add a bot or invite someone.`);
      return startRace(s, rng);
    }
    case 'rematch': {
      hostOnly();
      if (s.phase !== 'over') fail('The race is not over yet.');
      return startRace(s, rng);
    }
    case 'lobby': {
      hostOnly();
      if (s.phase !== 'over') fail('The race is not over yet.');
      s.phase = 'lobby';
      s.race = null;
      return;
    }
    case 'away': {
      const target = seatAt(s, a.seat);
      if (target.bot) fail('That car is already a bot.');
      target.away = !!a.on;
      return;
    }
    default: fail('Unknown action.');
  }
}

// Applies the hub lobby's settings (ticket.o) through the room's own opts action, so every rule check still runs.
export function configure(s, o) {
  const track = TRACK_BY_ID[o.track];
  const opts = {};
  if (track) opts.track = track.id;
  const t = track ?? TRACK_BY_ID[s.options.track];
  if (t.laps.includes(o.laps)) opts.laps = o.laps;
  if (GARAGE_LEVELS.includes(o.garage)) opts.garage = o.garage;
  for (const k of ['weather', 'road']) if (typeof o[k] === 'boolean') opts[k] = o[k];
  act(s, s.host, {type: 'opts', ...opts});
}

// What one seat may see of an event. Discards and salvaged cards stay private: everyone else only learns how many.
function maskEvent(e, you) {
  if (e.type !== 'discard' && e.type !== 'salvage') return e;
  const {cards, ...rest} = e;
  return e.seat === you ? {...rest, cards, n: cards.length} : {...rest, n: cards.length};
}

function raceView(r, you) {
  const mine = R.legal(r).find(l => l.seat === you);
  const car = r.cars[you];
  return {
    trackId: r.trackId, laps: r.laps, round: r.round, phase: r.phase, finishLine: r.finishLine,
    options: r.options, weather: r.weather, road: r.road,
    turn: r.turn, turnInfo: r.turnInfo, order: r.order, adrenaline: r.adrenaline, finishOrder: r.finishOrder,
    planned: Object.keys(r.plans).map(Number),
    waiting: R.legal(r).map(l => l.seat),
    // Cards on the table are public once their car's turn has revealed them.
    shown: r.turn != null ? r.cars[r.turn].play : null,
    // The draft is open information: the offer, the pick order, and the order the grid picks in round one.
    draft: r.draft ? {round: r.draft.round, rounds: R.DRAFT_ROUNDS, order: r.draft.order, back: r.draft.back, offer: r.draft.offer} : null,
    cars: r.cars.map(c => ({
      seat: c.seat, pos: c.pos, spot: c.spot, gear: c.gear, lap: R.lapOf(r, c),
      engine: c.engine.length, hand: c.hand.length, deck: c.deck.length, discard: c.discard.length, play: c.play.length,
      crossed: c.crossed, finished: c.finished, place: c.place, spins: c.spins,
      // Which upgrades a car drafted is public; the card ids are not, so they say nothing about where a card is.
      garage: c.upgrades.filter(u => u.key).map(u => u.key),
    })),
    me: car ? {
      hand: car.hand,
      play: car.play,
      discard: car.discard,
      decision: mine ? {
        kind: mine.kind,
        plan: mine.kind === 'plan' ? R.planOptions(r, you) : null,
        react: mine.kind === 'react' ? R.reactOptions(r) : null,
        slip: mine.kind === 'slip' ? R.slipDistance(r, car) : null,
        brake: mine.kind === 'brake' ? car.play.filter(c => R.upgradeOf(c)?.choices).map(c => ({id: c.id, key: c.key, choices: R.upgradeOf(c).choices})) : null,
      } : null,
    } : null,
  };
}

export function view(s, id, online = []) {
  const you = s.players.findIndex(p => p.id === id);
  return {
    code: s.code, phase: s.phase, you, host: s.players.findIndex(p => p.id === s.host), seq: s.seq, raceNo: s.raceNo,
    options: {...s.options},
    players: s.players.map(p => ({name: p.name, bot: p.bot, away: p.away, online: !!p.bot || online.includes(p.id)})),
    events: s.events.map(e => maskEvent(e, you)),
    race: s.race ? raceView(s.race, you) : null,
  };
}

// Party report: one side per car, placed by the order cars took the flag. Heat ranks by finishing place, not points,
// so `scores` carries that place too.
export function result(s) {
  if (s.phase !== 'over' || !s.race) return null;
  const id = c => s.players[c.seat].id;
  return {
    kind: 'versus', mode: null,
    sides: s.race.cars.map(c => ({players: [id(c)], place: c.place})),
    scores: Object.fromEntries(s.race.cars.map(c => [id(c), c.place])),
  };
}
