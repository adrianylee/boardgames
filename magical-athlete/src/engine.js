// Magical Athlete: authoritative game flow. Pure functions over plain JSON.
// lobby -> draft -> (pick -> race -> results) x4 -> final. One race is ./race.js; racers are ./racers.js.
import { RACERS, RACER_IDS, ONCE, publicRacers } from './racers.js';
import { BOARDS, BOARD_IDS, SCHEDULE, TWISTS, FIN, MARKERS, CORNER1, CORNER2, layout } from './boards.js';
import { createRace, answer, callOff, rnd, prog, rawPowers, GOLD, SILVER, CALL_AFTER } from './race.js';

export const RACES = 4, MIN_PLAYERS = 2, MAX_PLAYERS = 8;
const fail = (m) => { throw Error(m); };
const shuffle = (s, a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const seat = (name, id, bot) => ({ id, name, points: 0, hand: [], used: [], rerun: false, ...(bot ? { bot } : {}) });
export const LEVELS = ['normal', 'hard'];
const BOT_NAMES = ['Ada', 'Bolt', 'Coco', 'Dash', 'Echo', 'Fizz', 'Gus', 'Hexa'];
function addBot(s, level) {
  if (!LEVELS.includes(level)) fail('Pick Normal or Hard.');
  if (s.players.length >= MAX_PLAYERS) fail('That table is full.');
  const taken = (n) => s.players.some((p) => p.name.toLowerCase() === n.toLowerCase());
  const base = BOT_NAMES.find((n) => !taken('Bot ' + n)) ?? BOT_NAMES[0];
  let name = 'Bot ' + base;
  for (let k = 2; taken(name); k++) name = `Bot ${base} ${k}`;
  s.players.push(seat(name, 'bot-' + Math.floor(rnd(s) * 36 ** 6).toString(36).padStart(6, '0'), level));
}

export function createRoom(code, name, id, seed = (Math.random() * 2 ** 32) >>> 0) {
  return { code, host: id, phase: 'lobby', players: [seat(name, id)], opts: { boards: [...SCHEDULE], double: false, custom: true }, rs: seed >>> 0,
    deck: [], draft: null, raceNo: 0, picks: {}, start: 0, race: null, results: [], winners: [], log: [] };
}
export function join(s, name, id) {
  if (s.phase !== 'lobby') fail('That game has already started.');
  if (s.players.length >= MAX_PLAYERS) fail('That table is full.');
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail('Someone at the table already has that name.');
  s.players.push(seat(name, id));
}
// Two racers each per race: always with 2 players, and as the optional variant with 3 (MA p.28).
export const perRace = (s) => (s.players.length === 2 || (s.players.length === 3 && s.opts.double) ? 2 : 1);

// ---------- draft (MA p.12, variants p.28) ----------
function snake(n, first) { const a = Array.from({ length: n }, (_, k) => (first + k) % n); return [...a, ...a.slice().reverse()]; }
function dealRound(s) {
  const d = s.draft, n = s.players.length;
  if (n === 2) { const a = d.start, b = 1 - a; d.order = d.round === 0 ? [a, b, b, a, a, b, b, a] : [b, a, a, b, b, a, a, b]; }
  else d.order = snake(n, (d.start + d.round) % n);
  // Two more racers than there are picks. The two left over leave the game, so a later round never offers them.
  d.line = s.deck.splice(0, d.order.length + 2);
  d.at = 0;
}
// Before the first pick, everyone can vote for a fresh line-up. Votes are silent; the vote passes only when every seat
// has pressed the button. The old line goes back into the deck after the new one is dealt, so the new line shares no racer with it.
const canRefresh = (d) => d.round === 0 && d.at === 0;
function refresh(s, i) {
  const d = s.draft;
  if (!canRefresh(d)) fail('The line-up can only be refreshed before anyone drafts a racer.');
  const humans = s.players.map((p, k) => k).filter((k) => !s.players[k].bot);
  let votes = (d.refresh.includes(i) ? d.refresh.filter((k) => k !== i) : [...d.refresh, i]).filter((k) => humans.includes(k));
  // Bots always agree, so the vote is the humans' alone; they show as voted once any human has.
  d.refresh = votes.length ? [...votes, ...s.players.map((p, k) => k).filter((k) => s.players[k].bot)] : [];
  if (!humans.every((k) => votes.includes(k))) return;
  const old = d.line;
  d.line = s.deck.splice(0, old.length);
  s.deck.push(...old);
  shuffle(s, s.deck);
  d.refresh = [];
  d.refreshes++;
  s.log.push('Everyone voted for a new line-up, so the draft was dealt again.');
}
function startDraft(s) {
  const n = s.players.length;
  // The host can leave our own custom racers out of the draft.
  s.deck = shuffle(s, RACER_IDS.filter((id) => s.opts.custom || RACERS[id].set !== 'custom'));
  s.draft = { round: 0, rounds: n === 3 && s.opts.double ? 4 : 2, start: Math.floor(rnd(s) * n), order: [], line: [], at: 0, refresh: [], refreshes: 0 };
  s.start = s.draft.start;
  dealRound(s);
  s.phase = 'draft';
  s.log.push(`${s.players[s.draft.start].name} won the roll-off and drafts first.`);
}
function draft(s, i, card) {
  const d = s.draft;
  if (d.order[d.at] !== i) fail('It is not your pick.');
  const k = d.line.indexOf(card);
  if (k < 0) fail('That racer is not in the line-up.');
  d.line.splice(k, 1);
  s.players[i].hand.push(card);
  s.log.push(`${s.players[i].name} drafts ${RACERS[card].name}.`);
  if (++d.at < d.order.length) return;
  if (++d.round < d.rounds) return dealRound(s);
  s.draft = null;
  s.phase = 'pick';
  s.start = Math.floor(rnd(s) * s.players.length);
  s.log.push(`${s.players[s.start].name} won the roll-off and goes first in race 1.`);
}

// The next race's board as createRace will lay it out. createRace places the special squares first,
// from s.rs, and nothing draws from s.rs between now and then except the race-1 roll-off at the end of the draft.
function upcoming(s) {
  if (s.phase !== 'draft' && s.phase !== 'pick') return null;
  const g = { rs: s.rs }, board = s.opts.boards[s.raceNo];
  if (s.phase === 'draft') rnd(g);
  return { no: s.raceNo, board, ...layout(board, () => rnd(g)) };
}

// ---------- races ----------
export const unused = (p) => p.hand.filter((c) => !p.used.includes(c));
function pick(s, i, ids) {
  const p = s.players[i], per = perRace(s);
  if (!Array.isArray(ids) || ids.length !== per || new Set(ids).size !== per) fail(`Choose ${per} racer${per > 1 ? 's' : ''}.`);
  if (ids.some((c) => !unused(p).includes(c))) fail('You can only send racers you drafted and have not raced yet.');
  s.picks[i] = ids;
  if (s.players.every((_, k) => s.picks[k])) startRace(s);
}
function startRace(s) {
  const n = s.players.length, entries = [];
  for (let k = 0; k < n; k++) {
    const i = (s.start + k) % n, p = s.players[i];
    for (const id of s.picks[i]) { entries.push({ id, owner: i }); p.used.push(id); }
    // Re-Runner comes back as an extra racer and takes its turn after the player's chosen racers.
    if (p.rerun && !s.picks[i].includes('rerunner')) entries.push({ id: 'rerunner', owner: i });
  }
  s.picks = {};
  s.phase = 'race';
  s.log.push(`Race ${s.raceNo + 1} on ${BOARDS[s.opts.boards[s.raceNo]].name}.`);
  createRace(s, entries, s.opts.boards[s.raceNo], s.raceNo);
  if (s.race.over) closeRace(s);
}
function closeRace(s) {
  const race = s.race, all = race.order.map((k) => race.racers[k]), n = s.players.length;
  const first = race.racers[race.placed[0]];
  if (first) s.winners.push(first.id);
  const runner = all.find((r) => r.id === 'rerunner');
  if (runner) s.players.forEach((p, i) => { p.rerun = i === runner.owner; });
  // Who starts the next race: the first eliminated or farthest-behind racer's player (MA p.18);
  // with two racers each, the player who earned fewer points this race (MA p.28).
  if (perRace(s) === 2) {
    const low = Math.min(...s.players.map((_, i) => race.earned[i] ?? 0)), tied = s.players.map((_, i) => i).filter((i) => (race.earned[i] ?? 0) === low);
    s.start = tied[Math.floor(rnd(s) * tied.length)];
  } else if (race.outs.length) s.start = race.racers[race.outs[0]].owner;
  else { const back = all.filter((r) => r.status === 'racing').sort((a, b) => prog(s, a) - prog(s, b))[0]; if (back) s.start = back.owner; }
  s.start %= n;
  s.results.push({ no: race.no, board: race.board, why: race.why, twist: race.twist,
    placed: race.placed.map((k) => ({ id: race.racers[k].id, owner: race.racers[k].owner })), outs: race.outs.map((k) => ({ id: race.racers[k].id, owner: race.racers[k].owner })),
    earned: s.players.map((_, i) => race.earned[i] ?? 0), totals: s.players.map((p) => p.points), sweep: !!race.sweep });
  s.phase = 'results';
}

export function act(s, id, a) {
  const i = s.players.findIndex((p) => p.id === id), host = s.host === id;
  if (i < 0) fail('You are not seated at this table.');
  switch (a?.type) {
    case 'opts': {
      if (!host || s.phase !== 'lobby') fail('Only the host can change the setup, before the game starts.');
      if (a.boards !== undefined) { if (!Array.isArray(a.boards) || a.boards.length !== RACES || a.boards.some((b) => !BOARD_IDS.includes(b))) fail('Pick a board for each of the four races.'); s.opts.boards = [...a.boards]; }
      if (a.double !== undefined) s.opts.double = !!a.double;
      if (a.custom !== undefined) s.opts.custom = !!a.custom;
      return;
    }
    case 'addBot':
      if (!host || s.phase !== 'lobby') fail('Only the host can add a bot, before the game starts.');
      return addBot(s, a.level);
    case 'removeBot':
      if (!host || s.phase !== 'lobby') fail('Only the host can remove a bot, before the game starts.');
      if (!s.players[a.seat]?.bot) fail('That seat is not a bot.');
      s.players.splice(a.seat, 1);
      return;
    case 'start':
      if (!host || s.phase !== 'lobby') fail('Only the host can start the game.');
      if (s.players.length < MIN_PLAYERS) fail('You need at least 2 players.');
      return startDraft(s);
    case 'draft':
      if (s.phase !== 'draft') fail('The draft is not running.');
      return draft(s, i, a.card);
    case 'refresh':
      if (s.phase !== 'draft') fail('The draft is not running.');
      return refresh(s, i);
    case 'pick':
      if (s.phase !== 'pick') fail('It is not time to choose a racer.');
      return pick(s, i, a.ids);
    case 'answer':
      if (s.phase !== 'race') fail('No race is running.');
      s.race.fx = [];
      answer(s, i, a.v);
      if (s.race.over) closeRace(s);
      return;
    case 'callit':
      if (s.phase !== 'race') fail('No race is running.');
      if (!host) fail('Only the host can call a race off.');
      if (s.race.turnNo < CALL_AFTER) fail(`A race can only be called off after turn ${CALL_AFTER}.`);
      s.race.fx = [];
      callOff(s);
      return closeRace(s);
    case 'next':
      if (s.phase !== 'results') fail('Nothing to continue.');
      if (!host) fail('The host starts the next race.');
      if (++s.raceNo >= RACES) { s.phase = 'final'; return; }
      s.phase = 'pick';
      return;
    case 'rematch':
      if (!host || s.phase !== 'final') fail('Only the host can start a rematch, after the final scores.');
      Object.assign(s, { phase: 'lobby', deck: [], draft: null, raceNo: 0, picks: {}, race: null, results: [], winners: [], log: [] });
      s.players = s.players.map((p) => seat(p.name, p.id, p.bot));
      return;
    default:
      fail('Unknown action.');
  }
}

// Lobby settings from the hub (party.json): a board per race, double racers with three players, the custom racers.
export function partyConfigure(s, o) {
  act(s, s.host, { type: 'opts', boards: [1, 2, 3, 4].map((n) => o['board' + n] ?? SCHEDULE[n - 1]), double: !!o.double, custom: o.custom !== false });
}

// Whose move the table is waiting on (for nudges), as a player id.
export function waitingOn(s) {
  if (s.phase === 'draft') return s.players[s.draft.order[s.draft.at]].id;
  if (s.phase === 'pick') return s.players.find((_, k) => !s.picks[k])?.id ?? null;
  if (s.phase === 'race') return s.race.prompt ? s.players[s.race.prompt.who].id : null;
  if (s.phase === 'results' || s.phase === 'final') return s.host;
  return null;
}

// The counters of a racer's power that every seat may see.
const MEM = ['bingo', 'snow', 'builds', 'shifts', 'late', 'tick', 'sixes', 'objs', 'hook', 'cargo'];
function publicMem(s, r) {
  const out = Object.fromEntries(MEM.filter((k) => r.mem[k] !== undefined).map((k) => [k, r.mem[k]])), used = ONCE.filter((p) => r.mem[p]);
  if (used.length) out.used = used;
  // Professor's card shows the die that would pair up next.
  if (r.status === 'racing' && rawPowers(s, r).includes('professor')) out.prof = s.race.lastRoll;
  return out;
}
function raceView(s) {
  const race = s.race;
  if (!race) return null;
  const pr = race.prompt;
  return { no: race.no, board: race.board, specials: race.specials, stars: race.stars ?? [], tint: race.tint, map: race.map, goal: race.goal, scammed: race.scammed, traps: race.traps, round: race.roundNo, twist: race.twist, cur: race.turn.r, turnNo: race.turnNo, canCall: race.turnNo >= CALL_AFTER, dice: race.turn.dice, over: race.over, why: race.why,
    racers: race.order.map((k) => { const r = race.racers[k]; return { key: r.key, id: r.id, owner: r.owner, pos: r.pos, tripped: r.tripped, status: r.status, place: r.place, as: r.as, were: r.were, copy: r.copy, extra: r.extra, mate: r.mem.mate ?? null, predict: r.mem.predict ?? null, mem: publicMem(s, r) }; }),
    hogs: race.hogs.map((h) => ({ rider: h.rider, pos: h.rider ? race.racers[h.rider].pos : h.pos })),
    placed: race.placed, outs: race.outs, fx: race.fx,
    prompt: pr ? { who: pr.who, r: pr.r, p: pr.p, ui: pr.ui, opts: pr.opts, none: pr.none, text: pr.text } : null };
}
export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), d = s.draft;
  return { code: s.code, phase: s.phase, you, host: s.players.findIndex((p) => p.id === s.host), opts: s.opts, per: perRace(s), raceNo: s.raceNo, races: RACES,
    players: s.players.map((p, i) => ({ name: p.name, points: p.points, online: !!p.bot || online.includes(p.id), bot: p.bot ?? null, hand: p.hand, used: p.used, rerun: p.rerun, picked: !!s.picks[i] })),
    draft: d ? { line: d.line, turn: d.order[d.at], round: d.round, rounds: d.rounds, left: d.order.slice(d.at), canRefresh: canRefresh(d), refresh: d.refresh, refreshes: d.refreshes } : null,
    myPick: s.picks[you] ?? null, start: s.start, upcoming: upcoming(s), race: raceView(s), results: s.results, winners: s.winners, log: s.log.slice(-40) };
}
// Static reference data for the client: every racer card, the boards and the twist cards.
export const meta = () => ({ racers: publicRacers(), boards: BOARDS, schedule: SCHEDULE, twists: TWISTS, gold: GOLD, silver: SILVER, fin: FIN, markers: MARKERS, corners: [CORNER1, CORNER2], min: MIN_PLAYERS, max: MAX_PLAYERS });

// Party stats: places by total points after race four. Tied players share a place and the next place is skipped,
// as in the final standings the client shows.
export function result(s) {
  if (s.phase !== 'final') return null;
  return { kind: 'versus', mode: null, sides: s.players.map((p) => ({ players: [p.id], place: 1 + s.players.filter((q) => q.points > p.points).length })) };
}
