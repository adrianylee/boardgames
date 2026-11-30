// Egyptian Rat Screw rules. Pure functions over a plain state object; the Worker owns time and storage.
// Hands: hand[0] is the next card to flip. Pile: pile.at(-1) is the face-up top, pile[0] the bottom.
// While the pile is held (s.hold) nobody can flip:
//   window: a correct slap landed; later slaps are timed until `until`
//   reveal: the slapped stack is shown to everyone, then goes to `winner`
//   collect: a face-card challenge was won; a correct slap can still steal it

export const RULES = {
  doubles: ["Doubles", "Two cards of the same rank in a row (5-5)."],
  sandwich: ["Sandwich", "Same rank with one card between (5-K-5)."],
  topbottom: ["Top & bottom", "The top card matches the bottom card of the pile."],
  tens: ["Tens", "Two cards in a row add to 10. Ace = 1 (3-7, A-9)."],
  jokers: ["Jokers", "Adds 2 Jokers per deck. A Joker on top is an instant slap."],
  four: ["Four in a row", "Four ranks in sequence, up or down (5-6-7-8). No wrapping."],
  flush: ["Flush", "Five cards in a row of the same suit."],
  marriage: ["Marriage", "A King and a Queen next to each other."],
  divorce: ["Divorce", "King-anything-Queen, or Queen-anything-King."],
  gaydivorce: ["Gay divorce", "K-anything-K or Q-anything-Q."],
  six9: ["69", "A 6 and a 9 next to each other."],
  six9s: ["69 sandwich", "6-anything-9 or 9-anything-6."],
  affair: ["Affair", "A Jack and a Queen next to each other."],
};
const DEFAULT_RULES = Object.fromEntries(Object.keys(RULES).map((k) => [k, k === "doubles" || k === "sandwich"]));
export const COLORS = ["#e5484d", "#2f80ed", "#30a46c", "#f2994a", "#8e4ec6", "#12a5b8", "#d6409f", "#c9a400", "#6e56cf", "#8d5b3a", "#3e63dd", "#5b6b7a"];
const FACE = { 11: 1, 12: 2, 13: 3, 1: 4 };
export const MAX_PLAYERS = 12, FLIP_GAP = 600, SLAP_WINDOW = 3000, REVEAL = 7000, COLLECT_GRACE = 1200, FACE_WIN_TOTAL = 5000, AWAY_GRACE = 11000, VOTE = 10000;

const emit = (s, e) => { s.events.push({ ...e, seq: ++s.seq }); if (s.events.length > 60) s.events.splice(0, s.events.length - 60); };
const bump = (s, now) => { s.pv++; s.pvAt = now; };
const idx = (s, id) => s.players.findIndex((p) => p.id === id);

export function createRoom(code, name, id) {
  const s = {
    code, host: id, phase: "lobby", round: 0, players: [],
    settings: { rules: { ...DEFAULT_RULES }, twoDecks: false, noHover: false, farAway: false, chances: 2, burn: 1 },
    pile: [], pv: 0, pvAt: 0, turn: -1, challenge: null, hold: null, vote: null, lastFlipAt: 0, dealer: -1,
    slaps: [], slapId: 0, winner: null, events: [], seq: 0,
  };
  join(s, name, id);
  return s;
}

export function join(s, name, id) {
  if (s.players.length >= MAX_PLAYERS) throw Error(`This table is full (${MAX_PLAYERS} players).`);
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw Error("That name is already taken at this table.");
  const used = new Set(s.players.map((p) => p.color));
  // Joining mid-round: you start with no cards and slap back in like anyone who is out.
  s.players.push({ id, name, color: COLORS.find((c) => !used.has(c)), hand: [], chances: s.settings.chances, out: s.phase !== "lobby", elim: false, wins: 0, awayAt: null });
  emit(s, { t: "join", p: s.players.length - 1 });
}

export function slapRule(pile, R) {
  const n = pile.length;
  if (!n) return null;
  const c = (k) => (k < n ? pile[n - 1 - k] : null), t0 = c(0), t1 = c(1), t2 = c(2);
  const pair = (a, b, x, y) => !!(a && b && ((a.r === x && b.r === y) || (a.r === y && b.r === x)));
  if (R.jokers && t0.r === 0) return "jokers";
  if (R.doubles && t1 && t0.r > 0 && t0.r === t1.r) return "doubles";
  if (R.sandwich && t2 && t0.r > 0 && t0.r === t2.r) return "sandwich";
  if (R.gaydivorce && t2 && t0.r === t2.r && (t0.r === 12 || t0.r === 13)) return "gaydivorce";
  if (R.marriage && pair(t0, t1, 12, 13)) return "marriage";
  if (R.divorce && pair(t0, t2, 12, 13)) return "divorce";
  if (R.affair && pair(t0, t1, 11, 12)) return "affair";
  if (R.six9 && pair(t0, t1, 6, 9)) return "six9";
  if (R.six9s && pair(t0, t2, 6, 9)) return "six9s";
  if (R.tens && t1 && t0.r >= 1 && t0.r <= 10 && t1.r >= 1 && t1.r <= 10 && t0.r + t1.r === 10) return "tens";
  if (R.four && n >= 4) {
    const r = [0, 1, 2, 3].map((k) => c(k).r), d = r[1] - r[0];
    if (r.every((x) => x > 0) && (d === 1 || d === -1) && r[2] - r[1] === d && r[3] - r[2] === d) return "four";
  }
  if (R.flush && n >= 5) {
    const su = [0, 1, 2, 3, 4].map((k) => c(k).s);
    if (su.every((x) => x !== "J" && x === su[0])) return "flush";
  }
  if (R.topbottom && n >= 2 && t0.r > 0 && t0.r === pile[0].r) return "topbottom";
  return null;
}

function buildDeck(s) {
  const cards = [];
  for (let d = 0; d < (s.settings.twoDecks ? 2 : 1); d++) {
    for (const su of "SHDC") for (let r = 1; r <= 13; r++) cards.push({ r, s: su });
    if (s.settings.rules.jokers) cards.push({ r: 0, s: "J" }, { r: 0, s: "J" });
  }
  const rnd = new Uint32Array(cards.length);
  crypto.getRandomValues(rnd);
  for (let i = cards.length - 1; i > 0; i--) { const j = rnd[i] % (i + 1); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  return cards.map((c, i) => ({ ...c, id: i }));
}

const nextHolder = (s, from) => {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) { const i = (from + k + n) % n; if (s.players[i].hand.length) return i; }
  return -1;
};

function goOut(s, pi) {
  const p = s.players[pi];
  p.out = true;
  if (p.chances <= 0) { p.elim = true; emit(s, { t: "elim", p: pi }); } else emit(s, { t: "out", p: pi, left: p.chances });
}

function start(s, now) {
  const deck = buildDeck(s), n = s.players.length;
  s.dealer = (s.dealer + 1) % n;
  for (const p of s.players) Object.assign(p, { hand: [], out: false, elim: false, chances: s.settings.chances });
  deck.forEach((c, i) => s.players[(s.dealer + 1 + i) % n].hand.push(c));
  Object.assign(s, { phase: "play", round: s.round + 1, pile: [], turn: (s.dealer + 1) % n, challenge: null, hold: null, vote: null, lastFlipAt: now, slaps: [], winner: null });
  bump(s, now);
  emit(s, { t: "start", round: s.round, cards: deck.length });
}

function award(s, to, now, how) {
  const p = s.players[to], n = s.pile.length;
  p.hand.push(...s.pile); // the pile keeps its order and goes under the winner's deck
  s.pile = [];
  bump(s, now);
  emit(s, { t: "take", p: to, n, how });
  if (p.out) { p.out = false; emit(s, { t: "back", p: to }); }
  Object.assign(s, { challenge: null, hold: null, turn: to, lastFlipAt: now });
  checkOver(s);
}

function checkOver(s) {
  if (s.phase !== "play" || (s.hold && s.hold.kind !== "collect")) return;
  const holders = s.players.map((p, i) => (p.hand.length ? i : -1)).filter((i) => i >= 0);
  const contenders = s.players.filter((p) => p.out && !p.elim).length;
  if (holders.length === 1 && (!s.pile.length || !contenders)) {
    const w = holders[0], p = s.players[w];
    p.hand.push(...s.pile);
    s.pile = [];
    for (const [i, q] of s.players.entries()) if (i !== w && !q.elim) { q.out = true; q.elim = true; }
    p.wins++;
    Object.assign(s, { phase: "over", winner: w, challenge: null, hold: null, vote: null });
    emit(s, { t: "over", p: w });
  }
}

// Keep the turn on someone who can flip; if nobody holds cards the pile goes to whoever should win it.
function fixTurn(s, now, flipper) {
  if (s.hold || s.phase !== "play") return;
  if (s.turn >= 0 && s.players[s.turn]?.hand.length) return;
  const nx = nextHolder(s, s.turn >= 0 ? s.turn : flipper);
  if (nx >= 0) s.turn = nx;
  else s.hold = { kind: "collect", to: s.challenge ? s.challenge.by : flipper, face: s.challenge?.r ?? null, until: now + COLLECT_GRACE };
}

// Every collection pauses play so everyone can read the stack and how it was won (a slap rule or a face card).
// A face-card win already waited COLLECT_GRACE for steal slaps, so its reveal is cut to keep the whole pause at FACE_WIN_TOTAL.
function reveal(s, now, winner, how) {
  const ms = how.face ? FACE_WIN_TOTAL - COLLECT_GRACE : REVEAL;
  s.hold = { kind: "reveal", winner, rule: how.rule ?? null, face: how.face ?? null, entries: how.entries ?? null, cards: s.pile.slice(-20), count: s.pile.length, ms, until: now + ms };
  emit(s, { t: "reveal", p: winner, rule: how.rule ?? null, face: how.face ?? null });
}

function endAsDraw(s) {
  Object.assign(s, { phase: "lobby", hold: null, challenge: null, vote: null });
  emit(s, { t: "draw" });
}

// Anyone can call for a draw. It passes the moment a simple majority of connected players say yes.
function vote(s, id, on, online, now) {
  if (!s.vote) {
    if (!on) return;
    s.vote = { by: idx(s, id), yes: [], no: [], until: now + VOTE };
    emit(s, { t: "voteStart", p: s.vote.by });
  }
  const v = s.vote;
  v.yes = v.yes.filter((x) => x !== id);
  v.no = v.no.filter((x) => x !== id);
  (on ? v.yes : v.no).push(id);
  const voters = s.players.filter((p) => online.includes(p.id)).map((p) => p.id);
  if (v.yes.filter((x) => voters.includes(x)).length * 2 > voters.length) endAsDraw(s);
}

function flip(s, pi, now) {
  if (s.hold) throw Error("Wait for the pile to be collected.");
  if (s.turn !== pi) throw Error("It's not your turn.");
  const p = s.players[pi];
  if (!p.hand.length) throw Error("You have no cards.");
  if (now - s.lastFlipAt < FLIP_GAP) return;
  const card = p.hand.shift();
  s.pile.push(card);
  bump(s, now);
  s.lastFlipAt = now;
  emit(s, { t: "flip", p: pi, card });
  if (FACE[card.r]) { s.challenge = { by: pi, left: FACE[card.r], r: card.r }; s.turn = nextHolder(s, pi); }
  else if (s.challenge) {
    if (--s.challenge.left <= 0) { s.hold = { kind: "collect", to: s.challenge.by, face: s.challenge.r, until: now + COLLECT_GRACE }; emit(s, { t: "challengeWon", p: s.challenge.by }); }
  } else s.turn = nextHolder(s, pi);
  if (!p.hand.length) goOut(s, pi);
  fixTurn(s, now, pi);
  checkOver(s);
}

function slap(s, pi, a, now) {
  const p = s.players[pi];
  if (p.elim) throw Error("You're out of chances. Enjoy the show!");
  if (!s.pile.length || s.hold?.kind === "reveal") return;
  if (p.out && !a.fromBox) throw Error("To slap back in, start with your cursor inside your box.");
  const elapsed = now - s.pvAt;
  const rt = Math.round(a.pv === s.pv ? Math.max(50, Math.min(Number(a.rt) || elapsed, elapsed)) : elapsed);
  if (s.hold?.kind === "window") {
    const w = s.hold;
    if (w.entries.some((e) => e.p === pi)) return;
    w.entries.push({ p: pi, rt });
    w.entries.sort((x, y) => x.rt - y.rt);
    emit(s, { t: "slapLate", p: pi, rt });
    return;
  }
  const rule = slapRule(s.pile, s.settings.rules);
  if (rule) {
    s.hold = { kind: "window", rule, until: now + SLAP_WINDOW, entries: [{ p: pi, rt }], id: ++s.slapId };
    emit(s, { t: "slap", p: pi, rule, rt });
    return;
  }
  if (p.out) {
    p.chances--;
    emit(s, { t: "miss", p: pi, left: p.chances });
    if (p.chances <= 0) { p.elim = true; emit(s, { t: "elim", p: pi }); }
    checkOver(s);
    return;
  }
  const burned = p.hand.splice(0, Math.min(s.settings.burn, p.hand.length));
  s.pile.unshift(...burned.reverse());
  bump(s, now);
  emit(s, { t: "burn", p: pi, n: burned.length });
  if (!p.hand.length) goOut(s, pi);
  fixTurn(s, now, pi);
  checkOver(s);
}

// A player who stays disconnected past the grace has their cards dealt one at a time, clockwise,
// to the players still in, starting with whoever holds the fewest.
function heirs(s, gi) {
  const n = s.players.length, others = s.players.map((_, i) => i).filter((i) => i !== gi && s.players[i].awayAt == null);
  const clockwise = (list) => list.sort((x, y) => ((x - gi + n) % n) - ((y - gi + n) % n));
  const inPlay = others.filter((i) => s.players[i].hand.length && !s.players[i].out);
  return clockwise(inPlay.length ? inPlay : others.filter((i) => !s.players[i].elim));
}

function redistribute(s, gi, now) {
  const g = s.players[gi], to = heirs(s, gi);
  const first = to.reduce((b, i) => (s.players[i].hand.length < s.players[b].hand.length ? i : b), to[0]);
  const order = to.slice(to.indexOf(first)).concat(to.slice(0, to.indexOf(first)));
  const cards = g.hand.splice(0);
  cards.forEach((c, k) => {
    const q = s.players[order[k % order.length]];
    q.hand.push(c);
    q.out = false;
  });
  emit(s, { t: "gone", p: gi, n: cards.length, to: order.slice(0, Math.min(order.length, cards.length)) });
  goOut(s, gi);
  if (s.turn === gi) s.turn = -1;
  fixTurn(s, now, gi);
  checkOver(s);
}

const awayDue = (s) => s.players.map((p, i) => [i, p]).filter(([i, p]) => p.awayAt != null && p.hand.length && heirs(s, i).length).map(([i, p]) => [i, p.awayAt + AWAY_GRACE]);

// Advance timers. Returns true if anything changed.
export function tick(s, now) {
  if (s.phase !== "play") return false;
  if (s.vote && now >= s.vote.until) {
    s.vote = null;
    emit(s, { t: "voteFailed" });
    return true;
  }
  const h = s.hold;
  if (h && now >= h.until) {
    if (h.kind === "window") {
      s.slaps.push({ id: h.id, rule: h.rule, entries: h.entries });
      if (s.slaps.length > 12) s.slaps.shift();
      reveal(s, now, h.entries[0].p, { rule: h.rule, entries: h.entries });
    } else if (h.kind === "collect") reveal(s, now, h.to, { face: h.face });
    else award(s, h.winner, now, h.rule ?? "challenge");
    return true;
  }
  const due = awayDue(s).find(([, at]) => now >= at);
  if (due) { redistribute(s, due[0], now); return true; }
  return false;
}

export function nextDue(s) {
  if (s.phase !== "play") return null;
  const t = [s.hold?.until, s.vote?.until, ...awayDue(s).map(([, at]) => at)].filter((x) => x != null);
  return t.length ? Math.min(...t) : null;
}

export function setAway(s, id, at) {
  const p = s.players.find((q) => q.id === id);
  if (!p || p.awayAt === at) return false;
  if (at != null && p.awayAt != null) return false;
  p.awayAt = at;
  if (s.phase === "play" && p.hand.length) emit(s, { t: at == null ? "returned" : "left", p: s.players.indexOf(p) });
  return true;
}

export function act(s, id, a, now) {
  const pi = idx(s, id);
  if (pi < 0) throw Error("You are not seated here.");
  const host = s.host === id, setup = s.phase !== "play";
  const needHost = () => { if (!host) throw Error("Only the host can change that."); if (!setup) throw Error("Change settings between rounds."); };
  switch (a?.type) {
    case "flip": if (s.phase !== "play") return; return flip(s, pi, now);
    case "slap": if (s.phase !== "play") return; return slap(s, pi, a, now);
    case "rule": needHost(); if (!(a.key in RULES)) throw Error("Unknown rule."); s.settings.rules[a.key] = !!a.on; return;
    case "opt": needHost(); if (!["twoDecks", "noHover", "farAway"].includes(a.key)) throw Error("Unknown option."); s.settings[a.key] = !!a.on; return;
    case "chances": needHost(); s.settings.chances = Math.max(1, Math.min(5, Math.round(Number(a.n)) || 1)); return;
    case "burn": needHost(); s.settings.burn = Math.max(1, Math.min(3, Math.round(Number(a.n)) || 1)); return;
    case "start":
      if (!host) throw Error("Only the host can start.");
      if (!setup) throw Error("A round is already running.");
      if (s.players.length < 2) throw Error("You need at least 2 players.");
      return start(s, now);
    case "lobby": if (!host) throw Error("Only the host can do that."); s.phase = "lobby"; emit(s, { t: "lobby" }); return;
    case "vote": if (s.phase !== "play") return; return vote(s, id, !!a.on, a.online ?? [], now);
    case "kick": {
      if (!host || s.phase === "play") throw Error("The host can remove players between rounds.");
      const k = Number(a.p);
      if (!s.players[k] || s.players[k].id === id) throw Error("Can't remove that player.");
      s.players.splice(k, 1);
      if (s.dealer >= s.players.length) s.dealer = -1;
      return;
    }
  }
  throw Error("Unknown action.");
}

export function waitingOn(s) {
  return s.phase === "play" && !s.hold && s.players[s.turn] ? s.players[s.turn].id : null;
}

export function view(s, id, online, now) {
  const you = idx(s, id);
  return {
    code: s.code, phase: s.phase, round: s.round, you, isHost: s.host === id, now, settings: s.settings, rules: RULES,
    players: s.players.map((p) => ({ name: p.name, color: p.color, count: p.hand.length, out: p.out, elim: p.elim, chances: p.chances, wins: p.wins, online: online.includes(p.id), host: p.id === s.host, awayAt: p.awayAt })),
    pile: { count: s.pile.length, top: s.pile.at(-1) ?? null },
    pv: s.pv, turn: s.turn, challenge: s.challenge, hold: s.hold, slaps: s.slaps, winner: s.winner,
    vote: s.vote ? { by: s.vote.by, until: s.vote.until, yes: s.vote.yes.map((x) => idx(s, x)), no: s.vote.no.map((x) => idx(s, x)), need: Math.floor(online.length / 2) + 1 } : null,
    events: s.events, seq: s.seq, timing: { window: SLAP_WINDOW, reveal: REVEAL, away: AWAY_GRACE, vote: VOTE },
  };
}

// Party stats: the last player holding cards wins. The engine does not rank the rest, so they share second place.
// A draw vote returns to the lobby without a winner and reports nothing.
export function result(s) {
  if (s.phase !== "over" || s.winner == null) return null;
  return { kind: "versus", mode: null, sides: s.players.map((p, i) => ({ players: [p.id], place: i === s.winner ? 1 : 2 })) };
}
