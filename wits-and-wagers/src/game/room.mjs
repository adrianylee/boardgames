import { BASE_CHIPS, BET_SECONDS, settleRound, validateWagers } from './rules.mjs';
import { roundBoard } from './mat.mjs';
import { CATEGORY_WEIGHTS, DIFFICULTY_WEIGHTS } from './deck.mjs';
import { validDrawing } from './drawings.mjs';
import { addCash, compareCash, moneyValue } from './money.mjs';
import { RULES, arenaLayout, arenaView, createArena, settleArena } from './arena.mjs';


export const MAX_PLAYERS = 20;
export const MIN_PLAYERS = 2;
export const COLOR_COUNT = 20;
export const DEFAULT_SETTINGS = Object.freeze({ rounds: 2, autoRounds: true, guessSeconds: 30, betSeconds: BET_SECONDS.classic, questionChoices: 2,
  categories: CATEGORY_WEIGHTS, difficulties: DIFFICULTY_WEIGHTS, customCategories: false, pvp: false });
const emptyWagers = () => Array(BASE_CHIPS).fill(null);

export class GameError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function requireGame(condition, message, status) {
  if (!condition) throw new GameError(message, status);
}

export function newRoom(code, now) {
  return {
    code, createdAt: now, touchedAt: now, revision: 0, hostId: null, players: [],
    settings: { ...DEFAULT_SETTINGS }, phase: 'lobby', round: 0, deadline: null,
    seatNumber: 0, pickerSeat: 0, pickerId: null, options: [], usedQuestions: [], playedQuestions: [], questionId: null,
    guesses: {}, wagers: {}, board: [], result: null, ready: {}, chat: [],
  };
}

export function addPlayer(room, { id, auth, name, color }, now) {
  requireGame(room.players.filter((p) => !p.left).length < MAX_PLAYERS, 'This room is full.', 409);
  requireGame(typeof name === 'string' && name.length > 0, 'Choose a player name.');
  color ??= Array.from({ length: COLOR_COUNT }, (_, index) => index)
    .find((index) => !room.players.some((p) => !p.left && p.color === index));
  requireGame(Number.isInteger(color) && color >= 0 && color < COLOR_COUNT, 'Choose a chip color.');
  requireGame(!room.players.some((p) => !p.left && p.color === color), 'That color was just taken. Choose another one.', 409);
  requireGame(!room.players.some((p) => !p.left && p.name.toLocaleLowerCase() === name.toLocaleLowerCase()),
    'That name is already at the table.', 409);
  const firstRound = room.round + (room.phase === 'choose' || room.phase === 'guess' ? 0 : 1);
  room.players.push({ id, auth, name, color, firstRound, bank: 0, left: false, seat: ++room.seatNumber });
  room.hostId ??= id;
  updateAutoRounds(room);
  if (room.phase === 'choose' && !room.pickerId) setPicker(room);
  changed(room, now);
}

function changed(room, now) {
  room.touchedAt = now;
  room.revision += 1;
}

export function eligible(room, player) {
  if (player.left || player.firstRound > room.round) return false;
  if (!room.roundMembers || room.phase === 'choose' || room.phase === 'guess') return true;
  return room.roundMembers.includes(player.id) || player.id in room.guesses;
}

const participants = (room) => room.players.filter((p) => eligible(room, p));

function setPicker(room, online) {
  const players = participants(room).filter((p) => !online || online.has(p.id));
  const picker = players.find((p) => p.seat > room.pickerSeat) ?? players[0];
  room.pickerId = picker?.id ?? null;
  if (picker) room.pickerSeat = picker.seat;
}

function updateAutoRounds(room) {
  if (room.phase === 'lobby' && room.settings.autoRounds) room.settings.rounds = Math.max(2, 2 * room.players.filter((p) => !p.left).length);
}

function startRound(room, now, deps, online) {
  room.players = room.players.filter((p) => !p.left);
  room.phase = 'choose';
  room.round += 1;
  room.guesses = {};
  room.guessDrafts = {};
  room.drawings = {};
  room.roundMembers = participants(room).filter((p) => !online || online.has(p.id)).map((p) => p.id);
  room.roundSeats = room.roundMembers.length;
  room.matSeats ??= Math.max(room.roundSeats, room.players.length);
  room.wagers = {};
  room.arena = null;
  room.board = [];
  room.result = null;
  room.ready = {};
  room.questionId = null;
  room.options = deps.drawQuestions(room.settings.questionChoices ?? 2, room.usedQuestions, room.playedQuestions ?? [], room.settings.categories ? room.settings : undefined);
  room.usedQuestions = [...room.usedQuestions, ...room.options].slice(-480);
  setPicker(room, online);
  room.deadline = now + room.settings.guessSeconds * 1_000;
}

function choose(room, index, now) {
  room.questionId = room.options[index];
  room.playedQuestions = [...(room.playedQuestions ?? []), room.questionId];
  room.phase = 'guess';
  room.deadline = now + room.settings.guessSeconds * 1_000;
}

// Every round each bettor draws a fresh bay at random from a shuffle, so no two bettors ever share one.
function openArena(room, deps, liveAt) {
  const random = deps.random ?? Math.random;
  const bettors = room.players.filter((p) => !p.left && p.id in room.guesses);
  const bays = Array.from({ length: Math.max(room.matSeats ?? 0, bettors.length) }, (_, bay) => bay);
  for (let i = bays.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [bays[i], bays[j]] = [bays[j], bays[i]];
  }
  room.arena = createArena({
    round: room.round, liveAt, ground: room.groundChips ?? [],
    bettors: bettors.map((p, i) => ({ id: p.id, bank: p.bank, bay: bays[i] })),
  }, arenaLayout(room.board, bays.length), random);
}

function advance(room, now, deps, online) {
  if (room.phase === 'choose') {
    choose(room, 0, now);
  } else if (room.phase === 'guess') {
    Object.assign(room.guesses, room.guessDrafts ?? {});
    room.board = roundBoard(Object.entries(room.guesses).map(([playerId, value]) => ({ playerId, value })),
      room.matSeats ?? room.roundSeats ?? participants(room).length);
    room.phase = 'bet';
    // PVP opens with a loading stage, and the betting clock only starts once it ends.
    const liveAt = now + (room.settings.pvp ? RULES.loadMs : 0);
    room.deadline = liveAt + room.settings.betSeconds * 1_000;
    if (room.settings.pvp) openArena(room, deps, liveAt);
  } else if (room.phase === 'bet') {
    const brawl = room.arena ? settleArena(room.arena) : null;
    if (brawl) {
      room.wagers = Object.fromEntries(Object.entries(brawl.wagers).map(([id, chips]) => [id, { chips }]));
      room.groundChips = brawl.ground;
    }
    const net = (id) => brawl?.net[id] ?? 0;
    room.result = settleRound({
      board: room.board,
      answer: deps.getQuestion(room.questionId).answer,
      players: room.players.filter((p) => p.firstRound <= room.round && (!p.left || p.id in room.wagers || p.id in room.guesses))
        .map((p) => ({ id: p.id, bank: addCash(p.bank, net(p.id)), wagers: room.wagers[p.id]?.chips ?? emptyWagers() })),
    });
    if (brawl) {
      room.result.results = room.result.results.map((result) =>
        ({ ...result, brawl: net(result.id), change: addCash(result.change, net(result.id)) }));
    }
    const banks = new Map(room.result.results.map((result) => [result.id, result.bank]));
    for (const player of room.players) if (banks.has(player.id)) player.bank = banks.get(player.id);
    room.phase = room.round >= room.settings.rounds ? 'finished' : 'reveal';
    room.deadline = null;
  } else if (room.phase === 'reveal') {
    if (room.round === room.settings.rounds) room.phase = 'finished';
    else startRound(room, now, deps, online);
  }
}

function advanceIfEveryone(room, now, deps, online) {
  const connected = participants(room).filter((p) => !online || online.has(p.id));
  if (room.phase === 'finished') {
    const voters = room.players.filter((p) => !p.left && (!online || online.has(p.id)));
    if (voters.length && voters.every((p) => room.replay?.[p.id])) {
      resetGame(room);
      return true;
    }
  }
  if (room.phase === 'reveal' && connected.length && connected.every((p) => room.ready[p.id])) {
    advance(room, now, deps, online);
    return true;
  }
  return false;
}

export function updatePresence(room, online, now, deps) {
  let updated = false;
  if (room.phase === 'choose' && !online.has(room.pickerId) && online.size) {
    const picker = room.pickerId;
    setPicker(room, online);
    updated = picker !== room.pickerId;
  }
  if (advanceIfEveryone(room, now, deps, online) || updated) {
    changed(room, now);
    return true;
  }
  return false;
}

export function expirePhase(room, now, deps, online) {
  if (room.deadline === null || now < room.deadline) return false;
  advance(room, now, deps, online);
  changed(room, now);
  return true;
}

function boundedInt(n, min, max) {
  return Number.isInteger(n) && n >= min && n <= max;
}

function updateSettings(room, settings, deps) {
  requireGame(settings && typeof settings === 'object', 'Enter room settings.');
  requireGame(boundedInt(settings.rounds, 1, 60), 'Choose 1–60 rounds.');
  requireGame(boundedInt(settings.guessSeconds, 15, 180), 'Choose 15–180 seconds for guessing.');
  const pvp = settings.pvp === true;
  const { rounds, guessSeconds, questionChoices = room.settings.questionChoices ?? 2 } = settings;
  const betSeconds = pvp ? settings.betSeconds ?? BET_SECONDS.pvp : settings.betSeconds;
  requireGame(boundedInt(betSeconds, 15, 180), 'Choose 15–180 seconds for betting.');
  requireGame(boundedInt(questionChoices, 2, 4), 'Choose 2–4 question choices.');
  const weights = (incoming, previous, defaults) => {
    if (incoming === undefined) return previous ? { ...defaults, ...previous } : defaults;
    requireGame(incoming && typeof incoming === 'object' && Object.keys(incoming).length === Object.keys(defaults).length &&
      Object.keys(defaults).every((key) => boundedInt(incoming[key], 0, 100)) &&
      Object.keys(defaults).some((key) => incoming[key] > 0), 'Set at least one positive weight in each distribution.');
    return Object.fromEntries(Object.keys(defaults).map((key) => [key, incoming[key]]));
  };
  const categories = weights(settings.categories, room.settings.categories, CATEGORY_WEIGHTS);
  const difficulties = weights(settings.difficulties, room.settings.difficulties, DIFFICULTY_WEIGHTS);
  requireGame(!deps.hasQuestionMix || deps.hasQuestionMix(categories, difficulties), 'No questions match that mix. Enable another category or difficulty.');
  const customCategories = Object.keys(CATEGORY_WEIGHTS).some((key) => categories[key] !== CATEGORY_WEIGHTS[key]);
  room.settings = { rounds, guessSeconds, betSeconds, questionChoices, categories, difficulties, customCategories,
    autoRounds: settings.autoRounds === true, pvp };
  updateAutoRounds(room);
}

function resetGame(room) {
  Object.assign(room, { phase: 'lobby', round: 0, pickerSeat: 0, pickerId: null, questionId: null, playedQuestions: [],
    options: [], guesses: {}, guessDrafts: {}, drawings: {}, wagers: {}, board: [], result: null, ready: {},
    replay: {}, reactions: [], matSeats: null, roundSeats: null, arena: null, groundChips: [] });
  room.players = room.players.filter((p) => !p.left).map((p) => ({ ...p, bank: 0, firstRound: 1 }));
  updateAutoRounds(room);
}

function removePlayer(room, player, online) {
  if (room.phase === 'guess') {
    delete room.guesses[player.id];
    delete (room.guessDrafts ?? {})[player.id];
    delete (room.drawings ?? {})[player.id];
  }
  player.left = true;
  if (room.hostId === player.id) room.hostId = room.players.find((p) => !p.left)?.id ?? null;
  if (room.phase === 'choose' && room.pickerId === player.id) setPicker(room, online);
  if (room.phase === 'lobby' || (!(player.id in room.guesses) && !(player.id in room.wagers))) {
    room.players = room.players.filter((p) => p.id !== player.id);
  }
}

export function applyAction(room, player, action, now, deps, online) {
  requireGame(player && !player.left, 'Your seat is no longer active.', 401);
  requireGame(action && typeof action === 'object', 'Invalid action.');
  if (['settings', 'start'].includes(action.type)) {
    requireGame(player.id === room.hostId, 'Only the host can do that.', 403);
  }
  if (action.type === 'leave') {
    removePlayer(room, player, online);
    updateAutoRounds(room);
    advanceIfEveryone(room, now, deps, online);
  } else if (action.type === 'settings') {
    requireGame(room.phase === 'lobby', 'Settings can be changed in the lobby.', 409);
    updateSettings(room, action.settings, deps);
  } else if (action.type === 'start') {
    requireGame(room.phase === 'lobby', 'The game has already started.', 409);
    requireGame(room.players.filter((p) => !p.left).length >= MIN_PLAYERS, 'Two players are needed to start.', 409);
    startRound(room, now, deps, online);
  } else if (action.type === 'choose') {
    requireGame(room.phase === 'choose' && action.round === room.round, 'Question selection has closed.', 409);
    requireGame(player.id === room.pickerId, 'It is another player’s turn to choose.', 403);
    requireGame(boundedInt(action.index, 0, room.options.length - 1), 'Choose one of the offered questions.');
    choose(room, action.index, now);
  } else if (action.type === 'color') {
    requireGame(room.phase === 'lobby', 'Colors are locked once the game starts.', 409);
    requireGame(boundedInt(action.color, 0, COLOR_COUNT - 1), 'Choose a chip color.');
    requireGame(!room.players.some((p) => p.id !== player.id && !p.left && p.color === action.color),
      'That color was just taken. Choose another one.', 409);
    player.color = action.color;
  } else if (action.type === 'slogan') {
    requireGame(typeof action.text === 'string' && [...action.text].length <= 48, 'Use up to 48 characters.');
    player.slogan = action.text.trim();
  } else if (action.type === 'chat') {
    requireGame(typeof action.text === 'string' && [...action.text].length <= 240 && action.text.trim(),
      'Enter a message of up to 240 characters.');
    room.chat ??= [];
    const last = room.chat.findLast((entry) => entry.playerId === player.id);
    requireGame(!last || now - last.time >= 650, 'Wait a moment before sending another message.', 429);
    room.chat = [...room.chat.slice(-39), { playerId: player.id, name: player.name, color: player.color,
      text: action.text.trim(), time: now }];
  } else if (action.type === 'draw') {
    requireGame(room.phase === 'guess' && action.round === room.round, 'Drawing has closed.', 409);
    requireGame(player.id in room.guesses && validDrawing(action.drawing), 'Submit an estimate before drawing.');
    room.drawings ??= {};
    room.drawings[player.id] = action.drawing;
  } else if (action.type === 'guess' || action.type === 'guessDraft') {
    requireGame(room.phase === 'guess' && action.round === room.round, 'Guessing has closed.', 409);
    requireGame(eligible(room, player), 'You can play in the next round.', 409);
    room.guessDrafts ??= {};
    if (action.type === 'guessDraft' && action.value === null) {
      delete room.guessDrafts[player.id];
      return;
    }
    requireGame(typeof action.value === 'number' && Number.isFinite(action.value) && Math.abs(action.value) <= 10 ** 15,
      'Enter a finite numeric guess.');
    const guess = action.value === 0 ? 0 : action.value;
    room.guessDrafts[player.id] = guess;
    if (action.type === 'guess') room.guesses[player.id] = guess;
    else return;
  } else if (action.type === 'wagers') {
    requireGame(room.phase === 'bet' && action.round === room.round, 'Betting has closed.', 409);
    requireGame(!room.arena, 'Your workers place the bets in PVP.', 409);
    requireGame(eligible(room, player), 'You can play in the next round.', 409);
    requireGame(player.id in room.guesses, 'Submit a guess to bet this round.', 403);
    try {
      validateWagers(room.board, player.bank, action.chips);
    } catch (error) {
      throw new GameError(error.message);
    }
    room.wagers[player.id] = {
      chips: action.chips.map((chip) => chip ? { slotId: chip.slotId, extra: moneyValue(chip.extra),
        ...(Number.isFinite(chip.x) && Number.isFinite(chip.y) ? { x: Math.max(0, Math.min(1, chip.x)), y: Math.max(0, Math.min(1, chip.y)) } : {}) } : null),
    };
  } else if (action.type === 'nudge' || action.type === 'congratulate') {
    const nudge = action.type === 'nudge';
    requireGame(room.phase === (nudge ? 'reveal' : 'finished') && action.round === room.round,
      'This action is unavailable right now.', 409);
    const targets = nudge ? participants(room).filter((p) => p.id !== player.id && !room.ready[p.id] && (!online || online.has(p.id)))
      .map((p) => p.id) : [];
    requireGame(!nudge || targets.length, 'Everyone else is ready.');
    room.reactions ??= [];
    const previous = room.reactions.findLast((event) => event.senderId === player.id && event.type === action.type && event.round === room.round);
    requireGame(!previous || now - previous.at >= 150, 'Give it a moment.', 429);
    const priorPress = nudge ? previous : room.reactions.findLast((event) => event.type === 'congratulate' && event.round === room.round);
    const count = priorPress && now - priorPress.at < 2000 ? priorPress.count + 1 : 1;
    room.reactions = [...room.reactions.filter((event) => now - event.at < 4500).slice(-39), {
      id: room.revision + 1, type: action.type, round: room.round, senderId: player.id, name: player.name, targets, at: now,
      count, clip: (room.revision + 1) % 2,
    }];
  } else if (action.type === 'ready') {
    requireGame(room.phase === 'reveal' && action.round === room.round, 'Wait until the answer is revealed.', 409);
    requireGame(eligible(room, player), 'You can play in the next round.', 409);
    room.ready[player.id] = true;
    advanceIfEveryone(room, now, deps, online);
  } else if (action.type === 'replay' || action.type === 'reset') {
    requireGame(room.phase === 'finished', 'Finish the current game first.', 409);
    requireGame(action.round === undefined || action.round === room.round, 'This game has ended.', 409);
    room.replay ??= {};
    room.replay[player.id] = true;
    advanceIfEveryone(room, now, deps, online);
  } else {
    throw new GameError('Unknown action.');
  }
  changed(room, now);
}

function publicQuestion(question) {
  return { prompt: question.prompt, category: question.category, unit: question.unit };
}

// The players who score at the end of the game, and the bank that wins it.
function standings(room) {
  const scores = room.players.filter((p) => !p.left && p.firstRound <= room.round);
  return { scores, top: scores.reduce((best, p) => compareCash(p.bank, best) > 0 ? p.bank : best, 0) };
}

// Party stats: every player is their own side, placed by bank; the winners the table shows share 1st. PVP brawl games
// rank apart from classic betting. The hub rejects a result with fewer than two sides, so a lone finisher reports nothing.
export function result(room) {
  if (room.phase !== 'finished') return null;
  const { scores, top } = standings(room);
  if (scores.length < 2) return null;
  const place = (p) => (compareCash(p.bank, top) === 0 ? 1 : Math.max(2, 1 + scores.filter((q) => compareCash(q.bank, p.bank) > 0).length));
  return { kind: 'versus', mode: room.settings.pvp ? 'pvp' : null, sides: scores.map((p) => ({ players: [p.id], place: place(p) })), scores: Object.fromEntries(scores.map((p) => [p.id, Number(p.bank)])) };
}

export function roomView(room, player, deps, online, now) {
  const question = room.questionId ? deps.getQuestion(room.questionId) : null;
  const revealed = room.phase === 'reveal' || room.phase === 'finished';
  const { scores, top } = standings(room);
  return {
    code: room.code, revision: room.revision, me: player.id, hostId: room.hostId, pickerId: room.pickerId,
    phase: room.phase, round: room.round, deadline: room.deadline, serverNow: now,
    settings: { ...DEFAULT_SETTINGS, autoRounds: false, ...room.settings }, question: question ? publicQuestion(question) : null,
    choices: room.phase === 'choose' && player.id === room.pickerId
      ? room.options.map((id) => publicQuestion(deps.getQuestion(id))) : [],
    players: room.players.filter((p) => !p.left || p.id in room.guesses || p.id in room.wagers).map((p) => ({
      id: p.id, name: p.name, slogan: p.slogan ?? '', color: p.color, bank: p.bank, left: p.left,
      active: eligible(room, p), online: online.has(p.id), guessed: p.id in room.guesses,
      ready: room.ready[p.id] === true, replay: room.replay?.[p.id] === true,
      risk: room.phase === 'bet' && room.arena ? room.arena.players[p.id]?.loaded ?? 0
        : room.wagers[p.id]?.chips.reduce((sum, chip) => addCash(sum, chip?.extra ?? 0), 0) ?? 0,
    })),
    myGuess: room.phase === 'guess' ? room.guesses[player.id] ?? null : null,
    myWagers: room.wagers[player.id]?.chips ?? emptyWagers(),
    myDraft: room.phase === 'guess' ? room.guessDrafts?.[player.id] ?? null : null,
    myDrawing: room.phase === 'guess' ? room.drawings?.[player.id] ?? '' : '',
    drawings: revealed || room.phase === 'bet' ? room.drawings ?? {} : {}, chat: room.chat ?? [],
    reactions: (room.reactions ?? []).filter((event) => event.round === room.round && now - event.at < 4500 &&
      (event.type === 'nudge' ? room.phase === 'reveal' && (event.senderId === player.id || event.targets.includes(player.id)) : room.phase === 'finished')),
    roundSeats: room.matSeats ?? room.roundSeats ?? room.players.filter((p) => !p.left).length,
    board: room.board,
    arena: room.arena ? arenaView(room.arena, now) : null,
    placed: Object.fromEntries(Object.entries(room.wagers).map(([id, entry]) => [id, entry.chips])),
    result: revealed ? { ...room.result, answer: question.answer, source: question.source } : null,
    winners: room.phase === 'finished' ? scores.filter((p) => compareCash(p.bank, top) === 0).map((p) => p.id) : [],
  };
}
