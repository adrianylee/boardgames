// The table around the rules engine: seats, host settings, bots, the chronicle and per-seat frames.
// Pure functions over a JSON room record, so the Durable Object in worker.js only persists and routes.
import { createGame, applyAction, legalCommands, getPlayerView, awaitingPlayers } from './engine.js';
import { playBot } from './bots.js';

export const COLORS = ['#f1ead8', '#19c9b0', '#f0509a', '#f2a33a', '#8c9bff'];
const BOT_NAMES = ['Don Rodrigo', 'Doña Inés', 'Don Álvaro', 'Doña Leonor', 'Don Fadrique', 'Doña Urraca'];
const SEAT_IDS = ['p1', 'p2', 'p3', 'p4', 'p5'];
const KEEP_EVENTS = 80;
const SENT_EVENTS = 40;

const fail = (message) => { throw new Error(message); };
const sum = (xs, f = (x) => x) => (xs ?? []).reduce((n, x) => n + f(x), 0);
export const cleanName = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

export function createRoom(code, hostName) {
  const name = checkName(hostName);
  const room = {
    code, phase: 'lobby', host: 'p1', games: 0, seq: 0,
    settings: { seats: 4, shortGame: false, mergeStacks: false },
    seats: [{ id: 'p1', name, bot: false, away: false }],
    game: null, events: [],
  };
  return { room, id: 'p1' };
}

// A lobby party sits down as it is: seat ids are the party's player ids, the party host is the table host, and the
// table is sized to the party (at least three). The hub's options
// (ticket.o) are the house rules, and each seat's own colour pick (ticket.r[i].c.color) wins over the order default.
export function partyRoom(code, roster, bots = 0, options = {}) {
  if (roster.length + bots > 5) fail('El Grande seats 3 to 5 players.');
  const { room } = createRoom(code, 'Host');
  room.seats = roster.map((p) => ({ id: p.p, name: cleanName(p.n).slice(0, 20) || 'Player', bot: false, away: false }));
  room.host = room.seats[0].id;
  room.settings.seats = Math.max(3, roster.length + bots);
  room.settings.shortGame = options.shortGame === true;
  room.settings.mergeStacks = options.mergeStacks === true;
  for (let i = 0; i < bots; i++) handle(room, room.host, { type: 'add-bot' });
  const taken = new Set();
  roster.forEach((p, i) => { const c = p.c?.color; if (COLORS.includes(c) && !taken.has(c)) { room.seats[i].color = c; taken.add(c); } });
  for (const s of room.seats) if (!s.color) { s.color = COLORS.find((c) => !taken.has(c)); taken.add(s.color); }
  return room;
}

function checkName(v) {
  const name = cleanName(v);
  if (!name || name.length > 20) fail('Use a name of 1 to 20 characters.');
  return name;
}

export function joinRoom(room, rawName, seatId) {
  const name = checkName(rawName);
  if (room.phase === 'play') fail('This game has already started.');
  if (room.seats.length >= room.settings.seats) fail('The table is full.');
  if (room.seats.some((s) => s.name.toLowerCase() === name.toLowerCase())) fail('Someone at the table already has that name.');
  const id = seatId ?? SEAT_IDS.find((x) => !room.seats.some((s) => s.id === x));
  const seat = { id, name, bot: false, away: false };
  if (seatId) seat.color = COLORS.find((c) => !room.seats.some((s) => s.color === c));
  room.seats.push(seat);
  return id;
}
// A lobby latecomer keeps the party's player id and takes a colour nobody has.
export const partyJoin = (room, name, id) => { joinRoom(room, name, id); };

const seatOf = (room, id) => room.seats.find((s) => s.id === id);
const nameOf = (room, id) => seatOf(room, id)?.name ?? id;
const hostOnly = (room, id) => { if (room.host !== id) fail('Only the host can do that.'); };
const between = (room) => { if (room.phase === 'play') fail('Not while a game is running.'); };

// Messages from a seated client. Returns { removed } when seats left the table, so their sockets can close.
export function handle(room, id, msg, { online = new Set(), random = Math.random } = {}) {
  if (!seatOf(room, id)) fail('You are not seated at this table.');
  switch (msg?.type) {
    case 'settings': {
      hostOnly(room, id); between(room);
      const next = { ...room.settings };
      if (msg.seats !== undefined) {
        if (![3, 4, 5].includes(msg.seats)) fail('El Grande seats 3 to 5 players.');
        if (msg.seats < room.seats.length) fail('Remove a seat before making the table smaller.');
        next.seats = msg.seats;
      }
      for (const key of ['shortGame', 'mergeStacks']) if (msg[key] !== undefined) next[key] = msg[key] === true;
      room.settings = next;
      return {};
    }
    case 'add-bot': {
      hostOnly(room, id); between(room);
      if (room.seats.length >= room.settings.seats) fail('Every seat is taken.');
      room.seats.push({ id: SEAT_IDS.find((x) => !room.seats.some((s) => s.id === x)), name: BOT_NAMES.find((n) => !room.seats.some((s) => s.name === n)), bot: true, away: false });
      return {};
    }
    case 'fill-bots': {
      hostOnly(room, id); between(room);
      while (room.seats.length < room.settings.seats) handle(room, id, { type: 'add-bot' });
      return {};
    }
    case 'remove': {
      hostOnly(room, id); between(room);
      const target = seatOf(room, msg.seat);
      if (!target || target.id === id) fail('Pick another seat to remove.');
      room.seats = room.seats.filter((s) => s !== target);
      return { removed: [target.id] };
    }
    case 'leave': {
      between(room);
      if (room.host === id) fail('The host stays with the table.');
      room.seats = room.seats.filter((s) => s.id !== id);
      return { removed: [id] };
    }
    case 'cover': {
      hostOnly(room, id);
      if (room.phase !== 'play') fail('Seats are only covered during a game.');
      const target = seatOf(room, msg.seat);
      if (!target || target.bot) fail('Pick a player seat.');
      if (msg.on && online.has(target.id)) fail('That player is here.');
      target.away = msg.on === true;
      return {};
    }
    case 'start': {
      hostOnly(room, id); between(room);
      if (room.seats.length !== room.settings.seats) fail(`Fill all ${room.settings.seats} seats with players or bots first.`);
      startGame(room, random);
      return {};
    }
    case 'lobby': {
      hostOnly(room, id);
      if (room.phase !== 'over') fail('The game is still running.');
      room.phase = 'lobby'; room.game = null;
      return {};
    }
    case 'act': return act(room, id, msg.command), {};
    default: return fail('Unknown message.');
  }
}

function startGame(room, random) {
  const ids = room.seats.map((s) => s.id);
  const three = ids.length === 3;
  room.game = createGame(ids, {
    seed: Math.floor(random() * 2 ** 31),
    firstPlayer: ids[Math.floor(random() * ids.length)],
    shortGame: room.settings.shortGame,
    mergeStacks: three && room.settings.mergeStacks,
  });
  room.phase = 'play';
  room.games += 1;
  for (const s of room.seats) s.away = false;
  room.events = [];
  const g = room.game;
  push(room, [
    { t: 'start', game: room.games, text: `Game ${room.games} begins${room.settings.shortGame ? ' (short game, six rounds)' : ''}. The King stands in ${regionName(g, g.king)}.` },
    roundEvent(room, g),
  ]);
}

export function act(room, id, command) {
  if (room.phase !== 'play') fail('No game is running.');
  if (!command || typeof command !== 'object') fail('Command required.');
  const before = room.game;
  const after = applyAction(before, id, command);
  room.game = after;
  push(room, describe(room, before, after, id, command));
  if (after.phase === 'finished') room.phase = 'over';
}

// The seat a bot should play next: a bot seat, or a human the host asked a bot to cover.
export function botToMove(room) {
  if (room.phase !== 'play') return null;
  return awaitingPlayers(room.game).find((id) => { const s = seatOf(room, id); return s?.bot || s?.away; }) ?? null;
}
export function botMove(room, random = Math.random) {
  const id = botToMove(room);
  if (!id) return false;
  act(room, id, playBot(room.game, id, { random }));
  return true;
}

function push(room, events) {
  for (const e of events) room.events.push({ seq: ++room.seq, ...e });
  if (room.events.length > KEEP_EVENTS) room.events = room.events.slice(-KEEP_EVENTS);
}

export function frame(room, viewer, online = new Set()) {
  const live = room.game && room.phase !== 'lobby';
  return {
    type: 'state',
    seq: room.seq,
    room: {
      code: room.code, phase: room.phase, games: room.games, settings: room.settings,
      you: viewer, host: room.host,
      seats: room.seats.map((s, i) => ({ id: s.id, name: s.name, color: s.color ?? COLORS[i], bot: s.bot, away: s.away, online: s.bot || online.has(s.id) })),
    },
    view: live ? getPlayerView(room.game, viewer) : null,
    legal: room.phase === 'play' ? legalCommands(room.game, viewer) : [],
    events: room.events.slice(-SENT_EVENTS).map((e) => redact(e, viewer)),
  };
}

// An event with a `secret` part shows the full version only to its owner.
function redact(e, viewer) {
  if (!e.secret) return e;
  const { secret, ...rest } = e;
  if (secret.owner === viewer) return rest;
  for (const key of secret.drop) delete rest[key];
  return { ...rest, text: secret.text };
}

// ---------- chronicle ----------

const regionName = (g, id) => (id === 'castillo' ? 'the Castillo' : g.regions.find((r) => r.id === id)?.name ?? id);
const cardOf = (g, id) => g.openCards.find((c) => c.id === id);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const listJoin = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const tileLabel = (t) => t.scores.filter((v, i) => v || i === 0).join('/');

function roundEvent(room, g) {
  const cards = g.openCards.map((c) => c.name);
  return { t: 'round', round: g.round, cards: g.openCards.map((c) => c.id), text: `Round ${g.round}. On offer: ${listJoin(cards)}.` };
}

function placementText(g, placements) {
  const parts = placements.filter((m) => m.count > 0).map((m) => `${m.count} in ${regionName(g, m.to)}`);
  return parts.length ? listJoin(parts) : 'nothing';
}

function moveText(room, g, actor, moves) {
  const parts = moves.filter((m) => m.count > 0).map((m) => {
    const whose = m.player === actor ? 'own' : `${nameOf(room, m.player)}'s`;
    return `${m.count} ${whose} from ${regionName(g, m.from)} to ${regionName(g, m.to)}`;
  });
  return parts.length ? `moves ${listJoin(parts)}` : 'moves nobody';
}

function specialText(room, g, actor, card, c) {
  const kind = card.effect.kind === 'either' ? card.effect.options[c.option]?.kind : card.effect.kind;
  switch (kind) {
    case 'move': return moveText(room, g, actor, c.moves ?? []);
    case 'place-own': return `adds ${placementText(g, c.placements ?? [])}`;
    case 'king': return `sends the King to ${regionName(g, c.region)}`;
    case 'move-grande': return `moves their Grande to ${regionName(g, c.region)}`;
    case 'score-region': return `scores ${regionName(g, c.region)}`;
    case 'eviction': return `evicts every rival from ${regionName(g, c.region)}`;
    case 'scoring-tile': {
      const tile = g.tiles.find((t) => t.id === c.tileId);
      return `sets the ${tile ? tileLabel(tile) : ''} mobile scoreboard on ${regionName(g, c.region)}`;
    }
    case 'return-each': return `sends back ${listJoin((c.removals ?? []).map((m) => `${nameOf(room, m.player)}'s Caballero from ${regionName(g, m.region)}`)) || 'nobody'}`;
    case 'recover-power': return `takes back Power ${c.value}`;
    case 'court-gain': return 'brings Caballeros to Court';
    case 'veto': return 'holds a Veto';
    case 'decay': return 'strips the rivals\' Courts';
    case 'withdrawal': return 'has every rival return 3 Caballeros';
    case 'secret-withdrawal': return 'forces a secret withdrawal';
    case 'secret-scoring': return 'calls for secret discs';
    case 'score-castillo': return 'scores the Castillo';
    default: return 'scores the board';
  }
}

export function describe(room, b, a, actor, c) {
  const N = nameOf(room, actor);
  const out = [];
  switch (c.type) {
    case 'play-power':
      out.push({ t: 'bid', player: actor, value: c.value, text: `${N} plays Power ${c.value}.` });
      if (a.phase !== 'power') {
        const order = a.turnOrder.map((i) => a.players[i].id);
        out.push({ t: 'order', order, text: `Turn order: ${order.map((id) => nameOf(room, id)).join(', ')}.` });
      }
      break;
    case 'recruit': {
      const fromMap = sum(c.fallback, (m) => m.count);
      out.push({ t: 'recruit', player: actor, count: c.count, fallback: c.fallback ?? [], text: `${N} recruits ${plural(c.count, 'Caballero')} to Court${fromMap ? ` (${fromMap} called back from the map)` : ''}.` });
      break;
    }
    case 'choose-action': {
      const card = cardOf(b, c.cardId);
      out.push({ t: 'choose', player: actor, cardId: c.cardId, order: c.order, text: `${N} takes ${card.name} and will ${c.order === 'place-first' ? 'place first' : 'use the action first'}.` });
      break;
    }
    case 'place': {
      const placements = c.placements ?? [];
      const castillo = sum(placements.filter((m) => m.to === 'castillo'), (m) => m.count);
      out.push({ t: 'place', player: actor, placements, castillo, text: `${N} places ${placementText(b, placements)}.` });
      if (castillo) out.push({ t: 'castillo', player: actor, count: castillo, text: `${N} throws ${plural(castillo, 'Caballero')} into the Castillo.` });
      break;
    }
    case 'special': {
      const card = cardOf(b, b.turn.cardId);
      if (c.skip) { out.push({ t: 'skip', player: actor, cardId: card.id, text: `${N} forgoes the ${card.name} action.` }); break; }
      const e = { t: 'special', player: actor, cardId: card.id, kind: card.effect.kind, command: c, text: `${N} plays ${card.name} and ${specialText(room, b, actor, card, c)}.` };
      if (card.effect.kind === 'recover-power') e.secret = { owner: actor, drop: ['command'], text: `${N} plays ${card.name} and takes back a Power card.` };
      out.push(e);
      if (a.phase === 'veto') out.push({ t: 'veto-ask', player: actor, text: `A Veto may stop it. ${nameOf(room, a.pending.queue[0].player)} decides.` });
      break;
    }
    case 'veto':
      out.push({ t: 'veto', player: actor, prevent: c.prevent, after: c.after ?? 0, text: c.prevent ? `${N} plays the Veto${c.after ? ` and stops the action after ${plural(c.after, 'part')}` : ' and stops the action'}!` : `${N} lets the action stand.` });
      break;
    case 'respond': {
      const parts = (c.removals ?? []).filter((m) => m.count).map((m) => `${m.count} from ${m.from === 'court' ? 'Court' : regionName(b, m.from)}`);
      out.push({ t: 'return', player: actor, removals: c.removals ?? [], text: `${N} returns ${listJoin(parts)} to the Province.` });
      break;
    }
    case 'secret':
      out.push({ t: 'disc', player: actor, text: `${N} sets a secret disc.` });
      break;
  }
  if (c.type === 'secret' && !(a.phase === 'secret' && a.pending && Object.hasOwn(a.pending.choices, actor))) {
    const r = a.lastReveal;
    const shown = Object.entries(r.choices).map(([id, loc]) => `${nameOf(room, id)} ${loc ? regionName(b, loc) : 'Court'}`);
    out.push({ t: 'reveal', kind: r.kind, choices: r.choices, text: `Discs revealed: ${shown.join(', ')}.` });
  }
  if (a.king !== b.king) out.push({ t: 'king', from: b.king, to: a.king, text: `The King moves to ${regionName(a, a.king)}.` });
  for (const p of a.players) {
    const old = b.players.find((q) => q.id === p.id);
    if (old.grande !== p.grande) out.push({ t: 'grande', player: p.id, from: old.grande, to: p.grande, text: `${nameOf(room, p.id)}'s Grande moves to ${regionName(a, p.grande)}.` });
  }
  for (const t of a.tiles) {
    const old = b.tiles.find((x) => x.id === t.id);
    if (old.location !== t.location) out.push({ t: 'tile', tileId: t.id, from: old.location, to: t.location, text: `The ${tileLabel(t)} scoreboard now sits on ${regionName(a, t.location)}.` });
  }
  const scored = JSON.stringify(a.lastScoring) !== JSON.stringify(b.lastScoring) || a.players.some((p, i) => p.score !== b.players[i].score);
  if (scored) {
    const general = c.type === 'secret' && b.pending?.kind === 'general';
    for (const s of a.lastScoring) {
      const pts = Object.entries(s.points).filter(([, n]) => n > 0).map(([id, n]) => `${nameOf(room, id)} ${n}`);
      out.push({ t: 'score', location: s.location, points: s.points, general, text: `${s.location === 'castillo' ? 'The Castillo' : regionName(a, s.location)} scores${pts.length ? `: ${pts.join(', ')}` : ' nothing'}.` });
    }
  }
  if (a.phase === 'secret' && a.pending.kind === 'general' && b.pending?.kind !== 'general') {
    out.push({ t: 'general', round: a.round, text: `General scoring after round ${a.round}. Everyone secretly picks where their Castillo Caballeros go.` });
  }
  if (a.phase === 'finished') {
    out.push({ t: 'end', winners: a.winners, text: `${listJoin(a.winners.map((id) => nameOf(room, id)))} ${a.winners.length > 1 ? 'share' : 'wins'} the crown of Spain.` });
  } else if (a.round !== b.round) {
    out.push(roundEvent(room, a));
  }
  if (a.phase === 'recruit' && (b.phase !== 'recruit' || a.turn.player !== b.turn?.player)) {
    out.push({ t: 'turn', player: a.turn.player, text: `${nameOf(room, a.turn.player)}'s turn.` });
  }
  return out;
}
