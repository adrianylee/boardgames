// The Great Dalmuti: pure rules. State is plain JSON; the only randomness is the seeded generator kept in `s.rng`.
// Seat order is class order: players[0] is the Greater Dalmuti, players[1] the Lesser Dalmuti, the last seat the
// Greater Peon and the one before it the Lesser Peon. Turn order runs up the array and wraps ("to the left").

export const JESTER = 13;
export const MIN_PLAYERS = 4, MAX_PLAYERS = 8;
export const RANK_NAMES = { 1: "Dalmuti", 2: "Archbishop", 3: "Earl Marshal", 4: "Baroness", 5: "Abbess", 6: "Knight", 7: "Seamstress", 8: "Mason", 9: "Cook", 10: "Shepherdess", 11: "Stonecutter", 12: "Peasants", 13: "Jester" };
export const HAND_CHOICES = [3, 5, 10, 15, 20];
export const BOT_LEVELS = ["normal", "hard"];
const BOT_NAMES = ["Bot Ada", "Bot Bruno", "Bot Cleo", "Bot Dax", "Bot Edda", "Bot Finn", "Bot Gwen", "Bot Hugo"];
export const DEFAULT_OPTS = { stripped: true, firstRevolution: false, scoring: true, hands: 5, exchange: false };

const fail = (m) => { throw Error(m); };

// ---------- random ----------
export function rand(s) {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function shuffle(s, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------- deck ----------
export function fullDeck() {
  const d = [];
  for (let r = 1; r <= 12; r++) for (let k = 0; k < r; k++) d.push(r);
  d.push(JESTER, JESTER);
  return d;
}
// Four players strip the Peasants and Stonecutters (57 cards); five strip the Peasants (68 cards).
export function deckFor(n, opts) {
  let d = fullDeck();
  if (opts.stripped && n === 4) d = d.filter((c) => c !== 11 && c !== 12);
  else if (opts.stripped && n === 5) d = d.filter((c) => c !== 12);
  return d;
}

// ---------- classes ----------
export function classOf(i, n) {
  if (i === 0) return "Greater Dalmuti";
  if (i === 1) return "Lesser Dalmuti";
  if (i === n - 1) return "Greater Peon";
  if (i === n - 2) return "Lesser Peon";
  return "Merchant";
}
export const seatOf = (s, id) => s.players.findIndex((p) => p.id === id);
const nameOf = (s, id) => s.players.find((p) => p.id === id)?.name ?? "Someone";
const count = (hand, r) => hand.reduce((k, c) => k + (c === r ? 1 : 0), 0);
const sortHand = (h) => h.sort((a, b) => a - b);
const take = (hand, r, k = 1) => { for (let i = 0; i < k; i++) { const at = hand.indexOf(r); if (at < 0) fail("You do not hold those cards."); hand.splice(at, 1); } };
const setText = (n, rank, jesters) => {
  if (rank === JESTER) return n === 1 ? "a Jester" : "two Jesters";
  const nm = RANK_NAMES[rank], plural = rank === 12 ? nm : /s$/.test(nm) ? nm + "es" : nm + "s";
  return `${n === 1 ? "one " + nm : `${n} ${plural}`}${jesters ? (jesters === 1 ? " with a Jester" : " with both Jesters") : ""}`;
};
const logLine = (s, text) => { s.log.push(text); if (s.log.length > 80) s.log.splice(0, s.log.length - 80); };

// ---------- rooms ----------
export function createRoom(code, name, id, seed = (Math.random() * 2 ** 32) >>> 0) {
  return {
    code, host: id, rng: seed >>> 0, phase: "lobby", players: [{ id, name }], pending: [], opts: { ...DEFAULT_OPTS },
    hand: 0, scores: { [id]: 0 }, hands: {}, inHand: [], out: [], table: null, turn: 0, lead: 0, passes: 0, lastBy: null,
    seq: 0, roundSeq: 0, event: null, log: [], draw: null, results: null, final: null,
    tax: null, taxLog: null, revo: null, revolution: null, placing: null,
  };
}

export function join(s, name, id) {
  if (s.phase === "over") fail("This game has finished.");
  if (s.players.length + s.pending.length >= MAX_PLAYERS) fail(`The table is full (${MAX_PLAYERS} players).`);
  if ([...s.players, ...s.pending].some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken at this table.");
  s.scores[id] = 0;
  if (s.phase === "lobby") { s.players.push({ id, name }); return; }
  s.pending.push({ id, name });
  logLine(s, `${name} is waiting to join as a Merchant.`);
  if (s.phase === "deal" && !s.placing) settle(s);
}

export function setOpts(s, id, o) {
  if (s.phase !== "lobby") fail("Settings are locked once the game starts.");
  if (id !== s.host) fail("Only the host can change settings.");
  const n = { ...s.opts };
  for (const k of ["stripped", "firstRevolution", "scoring", "exchange"]) if (k in o) n[k] = !!o[k];
  if ("hands" in o) { if (!HAND_CHOICES.includes(o.hands)) fail("Pick 3, 5, 10, 15 or 20 hands."); n.hands = o.hands; }
  s.opts = n;
}

export function addBot(s, id, level) {
  if (s.phase !== "lobby") fail("Bots can only be added in the lobby.");
  if (id !== s.host) fail("Only the host can add a bot.");
  if (!BOT_LEVELS.includes(level)) fail("Pick a Normal or Hard bot.");
  if (s.players.length + s.pending.length >= MAX_PLAYERS) fail(`The table is full (${MAX_PLAYERS} players).`);
  const taken = new Set([...s.players, ...s.pending].map((p) => p.name.toLowerCase()));
  const name = BOT_NAMES.find((n) => !taken.has(n.toLowerCase())) ?? fail("That name is taken at this table.");
  let bid;
  do bid = "bot-" + Math.floor(rand(s) * 2 ** 32).toString(36); while (s.players.some((p) => p.id === bid));
  s.players.push({ id: bid, name, bot: level });
  s.scores[bid] = 0;
}

export function kick(s, id, target) {
  if (s.phase !== "lobby") fail("Players cannot be removed after the game starts.");
  if (id !== s.host) fail("Only the host can remove a player.");
  if (target === id) fail("You cannot remove yourself.");
  s.players = s.players.filter((p) => p.id !== target);
  delete s.scores[target];
}

export function leave(s, id) {
  if (s.phase !== "lobby") return false;
  if (s.players.length < 2) return false;
  const rest = s.players.filter((p) => p.id !== id);
  if (!rest.some((p) => !p.bot)) return false;
  s.players = rest;
  delete s.scores[id];
  if (s.host === id) s.host = rest.find((p) => !p.bot).id;
  return true;
}

// ---------- the opening draw ----------
// Everyone draws a card; best card takes the best seat, Jesters are worst, ties draw again among themselves.
function drawSeating(s) {
  let pool = shuffle(s, fullDeck());
  const rounds = [];
  const sortGroup = (ids) => {
    if (ids.length === 1) return ids;
    if (pool.length < ids.length) pool = shuffle(s, fullDeck());
    const picks = ids.map((id) => ({ id, card: pool.pop() }));
    rounds.push(picks);
    picks.sort((a, b) => a.card - b.card);
    const out = [];
    for (let i = 0; i < picks.length;) {
      let j = i;
      while (j < picks.length && picks[j].card === picks[i].card) j++;
      out.push(...sortGroup(picks.slice(i, j).map((p) => p.id)));
      i = j;
    }
    return out;
  };
  const order = sortGroup(s.players.map((p) => p.id));
  return { order, rounds };
}

export function start(s, id) {
  if (s.phase !== "lobby") fail("The game has already started.");
  if (id !== s.host) fail("Only the host starts the game.");
  if (s.players.length < MIN_PLAYERS) fail(`You need at least ${MIN_PLAYERS} players.`);
  const { order, rounds } = drawSeating(s);
  s.players = order.map((pid) => s.players.find((p) => p.id === pid));
  s.draw = { rounds: rounds.map((r) => r.map((x) => ({ seat: seatOf(s, x.id), card: x.card }))) };
  s.hand = 1;
  s.scores = Object.fromEntries(s.players.map((p) => [p.id, 0]));
  s.phase = "deal";
  logLine(s, `${s.players[0].name} drew the best card and is the Greater Dalmuti.`);
}

// ---------- joining a game in progress ----------
// A newcomer sits among the Merchants. With one gap there is no choice; with several, the Greater Dalmuti picks.
export function placeOptions(n) {
  const o = [];
  for (let i = 2; i <= n - 2; i++) o.push(i);
  return o;
}
function settle(s) {
  s.placing = null;
  while (s.pending.length) {
    const j = s.pending[0], opts = placeOptions(s.players.length);
    if (opts.length === 1) { s.players.splice(opts[0], 0, s.pending.shift()); logLine(s, `${j.name} sits down as a Merchant.`); }
    else { s.placing = { id: j.id, options: opts }; return; }
  }
}
function place(s, id, a) {
  if (!s.placing) fail("Nobody is waiting for a seat.");
  if (id !== s.players[0].id) fail("The Greater Dalmuti picks the newcomer's seat.");
  const i = a.index;
  if (!s.placing.options.includes(i)) fail("That is not a Merchant seat.");
  const j = s.pending.shift();
  s.players.splice(i, 0, j);
  logLine(s, `${s.players[0].name} seats ${j.name} among the Merchants.`);
  settle(s);
}

// ---------- the deal ----------
function deal(s, id) {
  if (s.phase !== "deal") fail("It is not time to deal.");
  if (s.placing) fail("A newcomer still needs a seat.");
  const n = s.players.length;
  if (id !== s.players[n - 1].id) fail("The Greater Peon deals.");
  const deck = shuffle(s, deckFor(n, s.opts));
  s.hands = Object.fromEntries(s.players.map((p) => [p.id, []]));
  deck.forEach((c, i) => s.hands[s.players[i % n].id].push(c));
  for (const p of s.players) sortHand(s.hands[p.id]);
  s.inHand = s.players.map((p) => p.id);
  s.out = []; s.table = null; s.passes = 0; s.lastBy = null; s.taxLog = null; s.revolution = null; s.tax = null; s.revo = null;
  s.deckSize = deck.length;
  s.dealSeq = (s.dealSeq ?? 0) + 1;
  logLine(s, `${s.players[n - 1].name} shuffles and deals ${deck.length} cards.`);
  const skipTax = s.hand === 1 && s.opts.firstRevolution;
  const holder = s.inHand.find((pid) => count(s.hands[pid], JESTER) === 2);
  // On a first-deal revolution only the Greater Peon still has a choice to make: a greater revolution.
  if (holder && (!skipTax || seatOf(s, holder) === n - 1)) {
    s.phase = "revolution"; s.revo = { id: holder };
  } else if (skipTax) {
    s.revolution = "first";
    logLine(s, "First deal revolution: no taxes this hand.");
    beginPlay(s);
  } else beginTax(s);
}

function revolution(s, id, a) {
  if (s.phase !== "revolution") fail("There is no revolution to call.");
  if (id !== s.revo.id) fail("Only the player holding both Jesters decides.");
  const n = s.players.length, i = seatOf(s, id), skipTax = s.hand === 1 && s.opts.firstRevolution;
  const call = !!a.call;
  s.revo = null;
  if (!call) {
    if (skipTax) { s.revolution = "first"; logLine(s, "First deal revolution: no taxes this hand."); return beginPlay(s); }
    return beginTax(s);
  }
  if (i === n - 1) {
    s.players.reverse();
    s.revolution = "greater";
    logLine(s, `${nameOf(s, id)} calls a GREATER REVOLUTION. Every seat swaps with its opposite.`);
  } else {
    s.revolution = "revolution";
    logLine(s, `${nameOf(s, id)} calls a REVOLUTION. No taxes this hand.`);
  }
  beginPlay(s);
}

// ---------- taxation ----------
function beginTax(s) {
  const n = s.players.length, ids = s.players.map((p) => p.id);
  s.phase = "tax";
  s.tax = {
    pairs: [
      { kind: "greater", from: ids[0], to: ids[n - 1], n: 2, give: null },
      { kind: "lesser", from: ids[1], to: ids[n - 2], n: 1, give: null },
    ],
    merchant: s.opts.exchange && n >= 6 ? { from: ids[2], done: false, target: null, card: null } : null,
  };
}
export const bestCards = (hand, k) => [...hand].sort((a, b) => a - b).slice(0, k);
export const worstCards = (hand, k) => [...hand].sort((a, b) => b - a).slice(0, k);

function taxAct(s, id, a) {
  if (s.phase !== "tax") fail("It is not tax time.");
  const t = s.tax;
  if (a.type === "tax") {
    const pair = t.pairs.find((p) => p.from === id);
    if (!pair) fail("You do not give a tax this hand.");
    if (pair.give) fail("You have already chosen.");
    const cards = Array.isArray(a.cards) ? a.cards.map(Number) : [];
    if (cards.length !== pair.n) fail(`Choose exactly ${pair.n} card${pair.n > 1 ? "s" : ""}.`);
    const probe = [...s.hands[id]];
    for (const c of cards) { if (!Number.isInteger(c) || c < 1 || c > 13) fail("Bad card."); take(probe, c); }
    pair.give = sortHand(cards);
  } else {
    const m = t.merchant;
    if (!m || m.from !== id) fail("You cannot exchange a card this hand.");
    if (m.done) fail("You have already chosen.");
    if (a.target == null) { m.done = true; }
    else {
      // The target is a seat index: clients never see other players' ids.
      const ti = Number.isInteger(a.target) ? a.target : -1, n = s.players.length;
      if (ti < 2 || ti > n - 3 || s.players[ti].id === id) fail("Pick another Merchant.");
      if (!s.hands[id].includes(Number(a.card))) fail("You do not hold that card.");
      Object.assign(m, { done: true, target: s.players[ti].id, card: Number(a.card) });
    }
  }
  if (t.pairs.every((p) => p.give) && (!t.merchant || t.merchant.done)) resolveTax(s);
}

function resolveTax(s) {
  const t = s.tax, log = [];
  // Both exchanges use the hands as dealt: the Peons hand over their best cards at the same moment.
  const plans = t.pairs.map((p) => ({ ...p, back: bestCards(s.hands[p.to], p.n) }));
  for (const p of plans) {
    for (const c of p.give) take(s.hands[p.from], c);
    for (const c of p.back) take(s.hands[p.to], c);
    s.hands[p.from].push(...p.back);
    s.hands[p.to].push(...p.give);
    log.push({ kind: p.kind, from: seatOf(s, p.from), to: seatOf(s, p.to), give: p.give, back: p.back });
    logLine(s, `${nameOf(s, p.from)} passes ${p.n} card${p.n > 1 ? "s" : ""} to ${nameOf(s, p.to)} and receives their best.`);
  }
  const m = t.merchant;
  if (m?.target) {
    const other = s.hands[m.target], at = Math.floor(rand(s) * other.length), got = other[at];
    other.splice(at, 1);
    take(s.hands[m.from], m.card);
    s.hands[m.from].push(got);
    other.push(m.card);
    log.push({ kind: "merchant", from: seatOf(s, m.from), to: seatOf(s, m.target), give: [m.card], back: [got] });
    logLine(s, `${nameOf(s, m.from)} swaps a card with ${nameOf(s, m.target)}.`);
  }
  for (const p of s.players) sortHand(s.hands[p.id]);
  s.taxLog = log; s.taxSeq = (s.taxSeq ?? 0) + 1; s.tax = null;
  beginPlay(s);
}

// ---------- play ----------
function beginPlay(s) {
  s.phase = "play";
  s.turn = s.lead = 0;
  s.table = null; s.passes = 0; s.lastBy = null;
  s.seq++;
  s.event = { type: "begin" };
  logLine(s, `${s.players[0].name} leads.`);
}
const active = (s) => s.players.filter((p) => s.hands[p.id].length > 0).length;
const nextActive = (s, from) => {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (s.hands[s.players[i].id].length) return i; }
  return from;
};

// Every way a hand can play: `natural` cards of one rank, plus up to two Jesters standing in for that rank.
// Jesters alone play as rank 13. On a table set, only a same-sized, better-ranked set may top it.
export function legalPlays(hand, table) {
  const out = [], jest = count(hand, JESTER);
  const fits = (n, rank) => !table || (n === table.n && rank < table.rank);
  for (let r = 1; r <= 12; r++) {
    const have = count(hand, r);
    for (let nat = 1; nat <= have; nat++) for (let j = 0; j <= jest; j++) if (fits(nat + j, r)) out.push({ rank: r, natural: nat, jesters: j });
  }
  for (let j = 1; j <= jest; j++) if (fits(j, JESTER)) out.push({ rank: JESTER, natural: 0, jesters: j });
  return out;
}

function play(s, id, a) {
  if (s.phase !== "play") fail("The cards are not in play.");
  if (s.players[s.turn].id !== id) fail("It is not your turn.");
  const rank = Number(a.rank), natural = Number(a.natural), jesters = Number(a.jesters ?? 0), hand = s.hands[id];
  if (![rank, natural, jesters].every(Number.isInteger) || natural < 0 || jesters < 0 || jesters > 2) fail("That is not a set.");
  if (natural === 0 ? rank !== JESTER || jesters < 1 : rank < 1 || rank > 12) fail("Jesters stand in for another card, or play alone as rank 13.");
  const n = natural + jesters;
  if (natural > count(hand, rank) || jesters > count(hand, JESTER)) fail("You do not hold those cards.");
  if (s.table) {
    if (n !== s.table.n) fail(`Play exactly ${s.table.n} card${s.table.n > 1 ? "s" : ""} to top this.`);
    if (rank >= s.table.rank) fail("That does not top the cards on the table.");
  }
  take(hand, rank, natural);
  take(hand, JESTER, jesters);
  s.table = { rank, n, natural, jesters, seat: s.turn };
  s.lastBy = id; s.passes = 0;
  const wentOut = hand.length === 0;
  if (wentOut) s.out.push(id);
  s.seq++;
  s.event = { type: "play", seat: s.turn, rank, n, natural, jesters, out: wentOut ? s.out.length : 0 };
  logLine(s, `${nameOf(s, id)} plays ${setText(n, rank, rank === JESTER ? 0 : jesters)}${wentOut ? ` and goes out in place ${s.out.length}` : ""}.`);
  if (active(s) <= 1) return finishHand(s);
  s.turn = nextActive(s, s.turn);
}

function pass(s, id) {
  if (s.phase !== "play") fail("The cards are not in play.");
  if (s.players[s.turn].id !== id) fail("It is not your turn.");
  if (!s.table) fail("You have the lead and must play.");
  s.passes++;
  const holdsLast = s.hands[s.lastBy].length > 0, need = active(s) - (holdsLast ? 1 : 0);
  s.seq++;
  s.event = { type: "pass", seat: s.turn };
  logLine(s, `${nameOf(s, id)} passes.`);
  if (s.passes >= need) {
    const from = seatOf(s, s.lastBy);
    s.lead = holdsLast ? from : nextActive(s, from);
    s.event.cleared = true; s.event.lead = s.lead;
    s.table = null; s.passes = 0; s.roundSeq++;
    s.turn = s.lead;
    logLine(s, `Everyone passed. ${s.players[s.lead].name} leads${holdsLast ? "" : " (the last player went out)"}.`);
  } else s.turn = nextActive(s, s.turn);
}

// ---------- the end of a hand ----------
function finishHand(s) {
  const last = s.players.find((p) => s.hands[p.id].length > 0);
  if (last) s.out.push(last.id);
  const n = s.out.length, points = {};
  s.out.forEach((id, k) => { points[id] = n - 1 - k; s.scores[id] = (s.scores[id] ?? 0) + points[id]; });
  s.results = { hand: s.hand, order: s.out.map((id) => ({ id, name: nameOf(s, id), points: points[id], total: s.scores[id] })) };
  s.event = { ...s.event, handEnd: true };
  s.table = null; s.passes = 0;
  const byId = Object.fromEntries(s.players.map((p) => [p.id, p]));
  s.players = s.out.map((id) => byId[id]);
  logLine(s, `${s.players[0].name} is out first and will be the Greater Dalmuti. ${s.players[n - 1].name} is the Greater Peon.`);
  if (s.opts.scoring && s.hand >= s.opts.hands) return endGame(s);
  s.hand++;
  s.phase = "deal";
  s.turn = s.lead = 0;
  settle(s);
}

function endGame(s) {
  const order = [...s.players].sort((a, b) => (s.scores[b.id] - s.scores[a.id]) || (seatOf(s, a.id) - seatOf(s, b.id)));
  const best = s.scores[order[0].id];
  s.final = { order: order.map((p) => ({ id: p.id, name: p.name, total: s.scores[p.id] })), winners: s.opts.scoring ? order.filter((p) => s.scores[p.id] === best).map((p) => p.id) : [s.players[0].id] };
  s.phase = "over";
  s.pending = []; s.placing = null;
  logLine(s, `The game is over. ${s.final.winners.map((id) => nameOf(s, id)).join(" and ")} win${s.final.winners.length > 1 ? "" : "s"}.`);
}

function finish(s, id) {
  if (id !== s.host) fail("Only the host can end the game.");
  if (s.phase !== "deal") fail("Finish the hand first.");
  endGame(s);
}

function rematch(s, id) {
  if (id !== s.host) fail("Only the host can return to the lobby.");
  if (s.phase !== "over") fail("The game is still going.");
  s.players.push(...s.pending); s.pending = [];
  s.phase = "lobby"; s.hand = 0; s.hands = {}; s.inHand = []; s.out = []; s.table = null; s.results = null; s.final = null; s.draw = null;
  s.taxLog = null; s.tax = null; s.revo = null; s.revolution = null; s.placing = null; s.event = null; s.log = [];
  s.scores = Object.fromEntries(s.players.map((p) => [p.id, 0]));
}

// ---------- dispatcher ----------
export function act(s, id, a) {
  if (seatOf(s, id) < 0) {
    if (s.pending.some((p) => p.id === id)) fail("You will be seated at the next deal.");
    fail("You are not at this table.");
  }
  switch (a?.type) {
    case "opts": return setOpts(s, id, a.opts ?? {});
    case "addBot": return addBot(s, id, a.level);
    case "kick": return kick(s, id, s.players[a.seat]?.id);
    case "start": return start(s, id);
    case "deal": return deal(s, id);
    case "revolution": return revolution(s, id, a);
    case "tax": case "exchange": return taxAct(s, id, a);
    case "place": return place(s, id, a);
    case "play": return play(s, id, a);
    case "pass": return pass(s, id);
    case "finish": return finish(s, id);
    case "rematch": return rematch(s, id);
    default: fail("Unknown action.");
  }
}

// ---------- who is the table waiting on ----------
export function waitingOn(s) {
  switch (s.phase) {
    case "deal": return s.placing ? [s.players[0].id] : [s.players[s.players.length - 1].id];
    case "revolution": return [s.revo.id];
    case "tax": {
      const w = s.tax.pairs.filter((p) => !p.give).map((p) => p.from);
      if (s.tax.merchant && !s.tax.merchant.done) w.push(s.tax.merchant.from);
      return w;
    }
    case "play": return [s.players[s.turn].id];
    default: return [];
  }
}

// What a seat does when its player is away: pass, hand over the worst cards, decline revolutions, deal.
export function autoMove(s, id) {
  switch (s.phase) {
    case "deal": return s.placing ? { type: "place", index: s.placing.options[Math.floor(s.placing.options.length / 2)] } : { type: "deal" };
    case "revolution": return { type: "revolution", call: false };
    case "tax": {
      const pair = s.tax.pairs.find((p) => p.from === id && !p.give);
      if (pair) return { type: "tax", cards: worstCards(s.hands[id], pair.n) };
      return { type: "exchange", target: null };
    }
    case "play": {
      if (s.table) return { type: "pass" };
      const hand = s.hands[id], worst = Math.max(0, ...hand.filter((c) => c !== JESTER));
      return worst ? { type: "play", rank: worst, natural: 1, jesters: 0 } : { type: "play", rank: JESTER, natural: 0, jesters: 1 };
    }
    default: return null;
  }
}

// ---------- what one seat may see ----------
export function view(s, id, online = []) {
  const you = seatOf(s, id), n = s.players.length, inHand = s.phase === "play" || s.phase === "tax" || s.phase === "revolution";
  const hasCards = (p) => inHand && (s.hands[p.id]?.length ?? 0) > 0;
  const outPlace = (p) => { const k = s.out.indexOf(p.id); return k < 0 ? null : k + 1; };
  const t = s.tax;
  const taxView = t && {
    pairs: t.pairs.map((p) => ({ kind: p.kind, from: seatOf(s, p.from), to: seatOf(s, p.to), n: p.n, chosen: !!p.give })),
    merchant: t.merchant && { from: seatOf(s, t.merchant.from), done: t.merchant.done },
  };
  return {
    code: s.code, phase: s.phase, host: seatOf(s, s.host), you, pendingYou: s.pending.some((p) => p.id === id),
    n, opts: s.opts, hand: s.hand,
    players: s.players.map((p, i) => ({
      name: p.name, bot: p.bot ?? null, cls: s.phase === "lobby" ? null : classOf(i, n), cards: inHand ? s.hands[p.id]?.length ?? 0 : null,
      out: outPlace(p), online: !!p.bot || online.includes(p.id), score: s.scores[p.id] ?? 0,
    })),
    pending: s.pending.map((p) => ({ name: p.name, you: p.id === id })),
    placing: s.placing ? { name: s.pending.find((p) => p.id === s.placing.id)?.name ?? "", options: s.placing.options } : null,
    myHand: you >= 0 && s.hands[id] && inHand ? [...s.hands[id]] : [],
    table: s.table, turn: s.phase === "play" ? s.turn : null, lead: s.lead, passes: s.passes, lastBy: s.lastBy ? seatOf(s, s.lastBy) : null,
    seq: s.seq, roundSeq: s.roundSeq, event: s.event, dealSeq: s.dealSeq ?? 0, taxSeq: s.taxSeq ?? 0,
    tax: taxView, taxLog: s.phase === "play" && s.taxLog ? s.taxLog.map((e) => (e.kind === "merchant" && e.from !== you && e.to !== you ? { ...e, give: e.give.map(() => 0), back: e.back.map(() => 0) } : e)) : null,
    revo: s.revo ? seatOf(s, s.revo.id) : null, revolution: s.revolution,
    draw: s.hand === 1 ? s.draw : null,
    results: s.results && { hand: s.results.hand, order: s.results.order.map((o) => ({ name: o.name, points: o.points, total: o.total })) },
    final: s.final && { order: s.final.order.map((o) => ({ name: o.name, total: o.total })), winners: s.final.order.filter((o) => s.final.winners.includes(o.id)).map((o) => o.name) }, deckSize: s.deckSize ?? null,
    log: s.log.slice(-40), waiting: s.phase === "lobby" || s.phase === "over" ? [] : waitingOn(s).map((pid) => seatOf(s, pid)),
    maxPlayers: MAX_PLAYERS, minPlayers: MIN_PLAYERS,
  };
}

// Party stats: winners come from the game's own final (highest total, or the first seat when scoring is off). The rest
// rank behind them by total, ties sharing a place.
export function result(s) {
  if (s.phase !== "over" || !s.final) return null;
  const won = new Set(s.final.winners);
  const rest = s.final.order.filter((o) => !won.has(o.id));
  return {
    kind: "versus", mode: null,
    sides: s.final.order.map((o) => ({ players: [o.id], place: won.has(o.id) ? 1 : 1 + won.size + rest.filter((r) => r.total > o.total).length })),
  };
}
