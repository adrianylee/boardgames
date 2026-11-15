// Sea Salt & Paper — authoritative rules engine (base game, official Bombyx rulebook).
// Pure functions over a plain JSON state.

// type -> list of colours, one entry per copy. 58 cards in total.
// Counts per type are from the rulebook. Colour totals match the published ColorADD chart:
// dark blue 9, light blue 9, black 8, yellow 8, green 6, white 4, purple 4, grey 4,
// light orange 3, pink 2, orange 1. Which type carries each colour is from the printed deck — see README.
export const DECK = {
  crab: ["navy", "navy", "sky", "sky", "yellow", "yellow", "black", "green", "grey"],
  boat: ["navy", "navy", "sky", "sky", "black", "black", "yellow", "yellow"],
  fish: ["navy", "navy", "black", "black", "sky", "yellow", "green"],
  swimmer: ["navy", "sky", "black", "yellow", "lorange"],
  shark: ["navy", "sky", "black", "green", "purple"],
  shell: ["navy", "sky", "black", "yellow", "green", "grey"],
  octopus: ["sky", "yellow", "green", "purple", "grey"],
  penguin: ["pink", "lorange", "purple"],
  sailor: ["pink", "orange"],
  lighthouse: ["purple"], shoal: ["grey"], colony: ["green"], captain: ["lorange"],
  mermaid: ["white", "white", "white", "white"],
};
export const TARGET = { 2: 40, 3: 35, 4: 30 };
export const END_THRESHOLD = 7;
const SHELL = [0, 0, 2, 4, 6, 8, 10], OCTO = [0, 0, 3, 6, 9, 12], PENG = [0, 1, 3, 5], SAIL = [0, 0, 5];
const SEATS = ["#e2634a", "#2f8f8a", "#d79a2b", "#7a5fc0"];
const fail = (m) => { throw Error(m); };

export function shuffle(list, rng = Math.random) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
export function buildDeck() {
  let id = 0;
  return Object.entries(DECK).flatMap(([t, colors]) => colors.map((c) => ({ id: ++id, t, c })));
}

// Points for a set of cards (hand + played together), with a readable breakdown.
export function scoreCards(cards) {
  const n = (t) => cards.filter((x) => x.t === t).length, lines = [];
  const add = (label, pts) => { if (pts) lines.push({ label, pts }); };
  add("Crab pairs", Math.floor(n("crab") / 2));
  add("Boat pairs", Math.floor(n("boat") / 2));
  add("Fish pairs", Math.floor(n("fish") / 2));
  add("Swimmer + shark", Math.min(n("swimmer"), n("shark")));
  add("Shells", SHELL[n("shell")]);
  add("Octopuses", OCTO[n("octopus")]);
  add("Penguins", PENG[n("penguin")]);
  add("Sailors", SAIL[n("sailor")]);
  if (n("lighthouse")) add("Lighthouse · 1 per boat", n("boat"));
  if (n("shoal")) add("Shoal · 1 per fish", n("fish"));
  if (n("colony")) add("Penguin colony · 2 per penguin", 2 * n("penguin"));
  if (n("captain")) add("Captain · 3 per sailor", 3 * n("sailor"));
  const byColor = {};
  for (const x of cards) byColor[x.c] = (byColor[x.c] ?? 0) + 1;
  const sorted = Object.values(byColor).sort((a, b) => b - a);
  add("Mermaids", sorted.slice(0, n("mermaid")).reduce((a, b) => a + b, 0));
  return { pts: lines.reduce((a, l) => a + l.pts, 0), lines, colorBonus: sorted[0] ?? 0 };
}
const allCards = (p) => [...p.hand, ...p.played.flat()];
export const points = (p) => scoreCards(allCards(p)).pts;

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", players: [{ id, name, color: SEATS[0], hand: [], played: [], score: 0, revealed: false }],
    deck: [], discards: [[], []], turn: 0, step: "draw", drawn: [], extraTurns: 0, crab: null, steal: null, lastChance: null,
    round: 0, starter: 0, result: null, winners: null, seq: 0, events: [] };
}
export function join(s, name, id) {
  if (s.phase !== "lobby") fail("This game has already started.");
  if (s.players.length >= 4) fail("This table is full (4 players).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken at this table.");
  s.players.push({ id, name, color: SEATS[s.players.length], hand: [], played: [], score: 0, revealed: false });
}
function emit(s, e) { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 60) s.events.splice(0, s.events.length - 60); }

export function startRound(s, rng = Math.random) {
  s.deck = shuffle(buildDeck(), rng);
  s.discards = [[s.deck.pop()], [s.deck.pop()]];
  for (const p of s.players) Object.assign(p, { hand: [], played: [], revealed: false });
  Object.assign(s, { phase: "play", step: "draw", drawn: [], extraTurns: 0, crab: null, steal: null, lastChance: null, result: null, turn: s.starter });
  s.round++;
  emit(s, { t: "round", n: s.round });
}
function startGame(s, rng = Math.random) {
  if (s.players.length < 2) fail("Sea Salt & Paper needs at least 2 players.");
  for (const p of s.players) p.score = 0;
  s.round = 0; s.winners = null;
  s.starter = Math.floor(rng() * s.players.length);
  startRound(s, rng);
}

function gain(s, pi, card) {
  const p = s.players[pi];
  p.hand.push(card);
  if (allCards(p).filter((x) => x.t === "mermaid").length === 4) {
    for (const q of s.players) q.revealed = true;
    s.winners = [pi]; s.phase = "over";
    s.result = { type: "mermaids", caller: pi, rows: s.players.map((q) => ({ ...scoreCards(allCards(q)), gained: 0 })) };
    emit(s, { t: "mermaids", by: pi });
    return true;
  }
  return false;
}
function finishRound(s, type, caller, success) {
  const rows = s.players.map((p, i) => {
    const sc = scoreCards(allCards(p));
    let gained = sc.pts;
    if (type === "void") gained = 0;
    else if (type === "lastChance") gained = i === caller ? (success ? sc.pts + sc.colorBonus : sc.colorBonus) : success ? sc.colorBonus : sc.pts;
    p.score += gained; p.revealed = true;
    return { ...sc, gained };
  });
  s.result = { type, caller, success, rows };
  s.lastChance = null; s.drawn = []; s.crab = null;
  emit(s, { t: "roundEnd", type, by: caller, success });
  const target = TARGET[s.players.length], top = Math.max(...s.players.map((p) => p.score));
  if (top >= target) {
    let w = s.players.map((_, i) => i).filter((i) => s.players[i].score === top);
    if (w.length > 1) { const best = Math.max(...w.map((i) => rows[i].gained)); w = w.filter((i) => rows[i].gained === best); }
    s.winners = w; s.phase = "over";
  } else s.phase = "roundEnd";
  // The player to the left of whoever ended the round starts the next one.
  s.starter = ((type === "void" ? s.starter : caller) + 1) % s.players.length;
}
function endTurn(s) {
  const pi = s.turn, n = s.players.length;
  if (!s.deck.length) return finishRound(s, "void", pi, false);
  s.step = "draw";
  if (s.extraTurns > 0) { s.extraTurns--; emit(s, { t: "extraTurn", by: pi }); return; }
  if (s.lastChance) {
    s.players[pi].revealed = true;
    const next = (pi + 1) % n;
    if (next === s.lastChance.caller) {
      const mine = points(s.players[next]);
      const success = s.players.every((p, i) => i === next || points(p) <= mine);
      return finishRound(s, "lastChance", next, success);
    }
    s.turn = next;
    return;
  }
  s.turn = (pi + 1) % n;
}
const DUO = { crab: "crab", boat: "boat", fish: "fish" };
function duoKind(a, b) {
  if (a.t === b.t && DUO[a.t]) return a.t;
  if ((a.t === "shark" && b.t === "swimmer") || (a.t === "swimmer" && b.t === "shark")) return "shark";
  return null;
}
// Who the table is waiting on (for nudges).
export function waitingOn(s) {
  if (s.phase === "play") return s.players[s.turn]?.id;
  if (s.phase === "roundEnd") return s.host;
  return null;
}
export function stealTargets(s, pi) {
  return s.players.map((_, i) => i).filter((i) => i !== pi && s.players[i].hand.length && i !== s.lastChance?.caller);
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id);
  if (pi < 0) fail("You are not seated at this table.");
  const p = s.players[pi], isHost = s.host === id;
  if (a.type === "start") { if (s.phase !== "lobby" || !isHost) fail("Only the host can start the game."); return startGame(s, rng); }
  if (a.type === "nextRound") { if (s.phase !== "roundEnd" || !isHost) fail("The host starts the next round."); return startRound(s, rng); }
  if (a.type === "rematch") {
    if (s.phase !== "over" || !isHost) fail("Only the host can set up a new game.");
    for (const q of s.players) Object.assign(q, { hand: [], played: [], score: 0, revealed: false });
    Object.assign(s, { phase: "lobby", result: null, winners: null, round: 0 });
    return;
  }
  if (a.type === "shuffleHand") {
    if (s.phase !== "play" || s.step !== "stealPick" || s.steal?.target !== pi) fail("Nobody is choosing from your hand.");
    s.steal.order = shuffle(s.steal.order, rng); s.steal.shuffles++;
    emit(s, { t: "shuffle", by: pi });
    return;
  }
  if (s.phase !== "play") fail("That is not possible right now.");
  if (s.turn !== pi) fail("It is not your turn.");
  switch (a.type) {
    case "drawDeck": {
      if (s.step !== "draw") fail("You have already taken a card this turn.");
      if (!s.deck.length) fail("The deck is empty.");
      const cards = [s.deck.pop()];
      if (s.deck.length) cards.push(s.deck.pop());
      emit(s, { t: "drawDeck", by: pi, n: cards.length });
      if (cards.length === 1) { s.step = "play"; gain(s, pi, cards[0]); return; }
      s.drawn = cards; s.step = "keep";
      return;
    }
    case "keep": {
      if (s.step !== "keep") fail("Draw from the deck first.");
      const keep = s.drawn.find((c) => c.id === a.id), other = s.drawn.find((c) => c.id !== a.id), pile = Number(a.pile);
      if (!keep) fail("Choose one of the two drawn cards.");
      if (pile !== 0 && pile !== 1) fail("Choose a discard pile.");
      if (s.discards[pile].length && !s.discards[1 - pile].length) fail("One discard pile is empty — the card must go there.");
      s.discards[pile].push(other); s.drawn = []; s.step = "play";
      emit(s, { t: "keep", by: pi, pile, card: other });
      gain(s, pi, keep);
      return;
    }
    case "takeDiscard": {
      if (s.step !== "draw") fail("You have already taken a card this turn.");
      const pile = s.discards[Number(a.pile)];
      if (!pile?.length) fail("That discard pile is empty.");
      const card = pile.pop();
      s.step = "play";
      emit(s, { t: "takeDiscard", by: pi, pile: Number(a.pile), card });
      gain(s, pi, card);
      return;
    }
    case "duo": {
      if (s.step !== "play") fail("Take a card first.");
      const [x, y] = (a.ids ?? []).map((cid) => p.hand.find((c) => c.id === cid));
      if (!x || !y || x === y) fail("Choose two cards from your hand.");
      const kind = duoKind(x, y);
      if (!kind) fail("Those two cards do not form a duo.");
      p.hand = p.hand.filter((c) => c !== x && c !== y);
      p.played.push([x, y]);
      emit(s, { t: "duo", by: pi, kind, cards: [x, y] });
      if (kind === "boat") s.extraTurns++;
      else if (kind === "fish") { if (s.deck.length) { emit(s, { t: "fishDraw", by: pi }); gain(s, pi, s.deck.pop()); } }
      else if (kind === "crab") { if (s.discards.some((d) => d.length)) { s.step = "crab"; s.crab = { pile: null }; } }
      else if (stealTargets(s, pi).length) s.step = "steal";
      return;
    }
    case "crabPile": {
      if (s.step !== "crab" || s.crab.pile != null) fail("Not now.");
      const pile = Number(a.pile);
      if (!s.discards[pile]?.length) fail("Choose a discard pile that has cards.");
      s.crab.pile = pile;
      emit(s, { t: "crabLook", by: pi, pile });
      return;
    }
    case "crabTake": {
      if (s.step !== "crab" || s.crab.pile == null) fail("Choose a discard pile first.");
      const pile = s.discards[s.crab.pile], k = pile.findIndex((c) => c.id === a.id);
      if (k < 0) fail("That card is not in the pile.");
      const [card] = pile.splice(k, 1);
      emit(s, { t: "crabTake", by: pi, pile: s.crab.pile });
      s.crab = null; s.step = "play";
      gain(s, pi, card);
      return;
    }
    case "steal": {
      if (s.step !== "steal") fail("Not now.");
      const ti = Number(a.target);
      if (!stealTargets(s, pi).includes(ti)) fail("You cannot steal from that player.");
      // The thief now points at one of the victim's face-down cards (in a shuffled order).
      s.steal = { target: ti, order: shuffle(s.players[ti].hand.map((_, k) => k), rng), shuffles: 0 };
      s.step = "stealPick";
      emit(s, { t: "stealAim", by: pi, from: ti });
      return;
    }
    case "stealPick": {
      if (s.step !== "stealPick") fail("Choose who to steal from first.");
      const slot = Number(a.slot), t = s.players[s.steal.target];
      if (!Number.isInteger(slot) || slot < 0 || slot >= s.steal.order.length) fail("Choose one of their cards.");
      const [card] = t.hand.splice(s.steal.order[slot], 1);
      const from = s.steal.target;
      s.steal = null; s.step = "play";
      emit(s, { t: "steal", by: pi, from, slot });
      gain(s, pi, card);
      return;
    }
    case "endTurn":
      if (s.step !== "play") fail(s.step === "draw" ? "You must take a card first." : "Finish your current action first.");
      return endTurn(s);
    case "stop":
    case "lastChance": {
      if (s.step !== "play") fail("Finish your current action first.");
      if (s.lastChance) fail("The round is already ending.");
      if (points(p) < END_THRESHOLD) fail(`You need at least ${END_THRESHOLD} points to end the round.`);
      p.revealed = true;
      if (a.type === "stop") { emit(s, { t: "stop", by: pi }); return finishRound(s, "stop", pi, true); }
      emit(s, { t: "lastChance", by: pi });
      s.lastChance = { caller: pi }; s.extraTurns = 0;
      if (!s.deck.length) return finishRound(s, "void", pi, false);
      s.turn = (pi + 1) % s.players.length; s.step = "draw";
      return;
    }
  }
  fail("Unknown action.");
}

// Per-player view: other hands, the deck and buried discards stay hidden.
export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), open = s.phase === "roundEnd" || s.phase === "over";
  const myTurn = s.phase === "play" && s.turn === you;
  return {
    code: s.code, phase: s.phase, turn: s.turn, step: s.step, round: s.round, extraTurns: s.extraTurns, lastChance: s.lastChance,
    result: s.result, winners: s.winners, seq: s.seq, events: s.events, you, isHost: s.host === id,
    target: TARGET[s.players.length] ?? null, threshold: END_THRESHOLD, deckCount: s.deck.length,
    discards: s.discards.map((d) => ({ n: d.length, top: d[d.length - 1] ?? null })),
    drawn: myTurn ? s.drawn : [],
    crab: s.crab ? { pile: s.crab.pile, cards: myTurn && s.crab.pile != null ? s.discards[s.crab.pile] : null } : null,
    stealTargets: myTurn && s.step === "steal" ? stealTargets(s, you) : [],
    steal: s.steal ? { target: s.steal.target, n: s.steal.order.length, shuffles: s.steal.shuffles } : null,
    players: s.players.map((p, i) => {
      const show = i === you || open || p.revealed;
      return { name: p.name, color: p.color, score: p.score, played: p.played, handCount: p.hand.length, hand: show ? p.hand : null,
        revealed: p.revealed, pts: show ? points(p) : scoreCards(p.played.flat()).pts, online: online.includes(p.id), host: p.id === s.host };
    }),
  };
}
