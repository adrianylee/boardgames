// Sea Salt & Paper — authoritative rules engine (base game + the Extra Salt and Extra Pepper
// expansions, each switchable in the lobby). Pure functions over a plain JSON state.

// type -> list of colours, one entry per copy. 58 cards in total.
// Colour totals match the published ColorADD chart: dark blue 9, light blue 9, black 8, yellow 8,
// green 6, white 4, purple 4, grey 4, light orange 3, pink 2, orange 1.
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
// Extra Salt: 8 cards. The chart with Extra Salt raises dark blue, light blue, black, yellow, light
// green, white, purple and light pink by one each; which card carries which colour is our choice
// (the rulebook does not say) — see README.
export const SALT_DECK = {
  jellyfish: ["purple", "sky"], lobster: ["black"], castcrabs: ["yellow"], seahorse: ["white"], starfish: ["navy", "green", "pink"],
};
// Extra Pepper: 12 event cards. `award` is who keeps the card after the round: the player with the
// most or the fewest points. PROVISIONAL: the rulebook shows this as a pictogram on each card.
export const EVENTS = {
  hermit: { name: "The Hermit Crab", group: "duo", award: "fewest", text: "A pair of crabs takes one card from each discard pile." },
  sunfish: { name: "The Sunfish", group: "duo", award: "fewest", text: "A pair of fish adds the first two cards from the deck to your hand." },
  rodeo: { name: "The Water Rodeo", group: "duo", award: "fewest", text: "New duos: a pair of swimmers lets you look at an opponent's hand and swap a card; a pair of sharks steals a pair an opponent has played." },
  shells: { name: "The Dance of the Shells", group: "points", award: "fewest", text: "Each shell scores 2 points." },
  kraken: { name: "The Kraken", group: "points", award: "most", text: "Each octopus scores 1 point." },
  tornado: { name: "The Tornado", group: "points", award: "most", text: "Mermaids score no points (four mermaids still win)." },
  mermaids3: { name: "The Dance of the Mermaids", group: "rule", award: "fewest", text: "Three mermaids win the game instantly." },
  chest: { name: "The Treasure Chest", group: "rule", award: "most", text: "You need 10 points (not 7) to end the round." },
  diodon: { name: "The Diodon Fish", group: "rule", award: "most", text: "You cannot say STOP — only LAST CHANCE." },
  angelfish: { name: "The Angelfish", group: "new", award: "fewest", text: "At the end of your turn, if both discard tops are the same colour, take one of them." },
  dolphins: { name: "The Dolphins", group: "new", award: "fewest", text: "When you discard a collection card, add the top card of the deck to your hand." },
  reef: { name: "The Coral Reef", group: "new", award: "fewest", text: "You may place a shell face down: you are immune to all attacks, but that shell scores nothing." },
};
export const TARGET = { 2: 40, 3: 35, 4: 30 };
export const END_THRESHOLD = 7;
const SHELL = [0, 0, 2, 4, 6, 8, 10], OCTO = [0, 0, 3, 6, 9, 12], PENG = [0, 1, 3, 5], SAIL = [0, 0, 5];
const MAX = { shell: 6, octopus: 5, penguin: 3, sailor: 2 };
const COLLECTION = ["shell", "octopus", "penguin", "sailor", "seahorse"];
const SEATS = ["#e2634a", "#2f8f8a", "#d79a2b", "#7a5fc0"];
const fail = (m) => { throw Error(m); };

export function shuffle(list, rng = Math.random) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
export function buildDeck(opts = {}) {
  let id = 0;
  const decks = opts.salt ? [DECK, SALT_DECK] : [DECK];
  return decks.flatMap((d) => Object.entries(d).flatMap(([t, colors]) => colors.map((c) => ({ id: ++id, t, c }))));
}

// ---------- scoring ----------
// Points for one player: played duos/trios plus pairs still in hand, collections, multipliers,
// mermaids. `fx` is the set of Extra Pepper effects that apply to this player.
export function scorePlayer(hand, played, fx = new Set()) {
  const all = [...hand, ...played.flat()];
  const n = (t, list = all) => list.filter((x) => x.t === t).length, lines = [];
  const add = (label, pts) => { if (pts) lines.push({ label, pts }); };
  // Played groups: 1 point each, +2 for a starfish trio.
  const trios = played.filter((g) => g.some((c) => c.t === "starfish")).length;
  add("Played duos", played.length);
  add("Starfish trios · +2 each", trios * 2);
  // Pairs still in hand.
  const h = (t) => n(t, hand);
  const lob = Math.min(h("lobster"), h("crab"));
  add("Lobster + crab in hand", lob);
  add("Crab pairs in hand", Math.floor((h("crab") - lob) / 2));
  add("Boat pairs in hand", Math.floor(h("boat") / 2));
  add("Fish pairs in hand", Math.floor(h("fish") / 2));
  const jel = Math.min(h("swimmer"), h("jellyfish"));
  const shk = Math.min(h("swimmer") - jel, h("shark"));
  add("Swimmer + jellyfish in hand", jel);
  add("Swimmer + shark in hand", shk);
  if (fx.has("rodeo")) { add("Swimmer pairs in hand", Math.floor((h("swimmer") - jel - shk) / 2)); add("Shark pairs in hand", Math.floor((h("shark") - shk) / 2)); }
  // Collections, with the seahorse filling the best gap.
  const table = { shell: fx.has("shells") ? (k) => 2 * k : (k) => SHELL[Math.min(k, 6)], octopus: fx.has("kraken") ? (k) => k : (k) => OCTO[Math.min(k, 5)],
    penguin: (k) => PENG[Math.min(k, 3)], sailor: (k) => SAIL[Math.min(k, 2)] };
  const counts = { shell: n("shell"), octopus: n("octopus"), penguin: n("penguin"), sailor: n("sailor") };
  const collect = (c) => {
    let pts = Object.entries(c).reduce((a, [t, k]) => a + table[t](k), 0);
    if (n("colony")) pts += 2 * c.penguin;
    if (n("captain")) pts += 3 * c.sailor;
    return pts;
  };
  let seahorse = null;
  if (n("seahorse")) {
    let best = collect(counts);
    for (const t of Object.keys(MAX)) if (counts[t] >= 1 && counts[t] < MAX[t]) { const v = collect({ ...counts, [t]: counts[t] + 1 }); if (v > best) { best = v; seahorse = t; } }
    if (seahorse) counts[seahorse]++;
  }
  const names = { shell: fx.has("shells") ? "Shells · Dance of the Shells" : "Shells", octopus: fx.has("kraken") ? "Octopuses · The Kraken" : "Octopuses", penguin: "Penguins", sailor: "Sailors" };
  for (const t of Object.keys(names)) add(names[t] + (seahorse === t ? " (with seahorse)" : ""), table[t](counts[t]));
  if (n("lighthouse")) add("Lighthouse · 1 per boat", n("boat"));
  if (n("shoal")) add("Shoal · 1 per fish", n("fish"));
  if (n("colony")) add("Penguin colony · 2 per penguin", 2 * counts.penguin);
  if (n("captain")) add("Captain · 3 per sailor", 3 * counts.sailor);
  if (n("castcrabs")) add("Cast of crabs · 1 per crab", n("crab"));
  // Mermaids: the first counts the largest colour, the second the next largest, and so on (the white
  // mermaids count as a colour too). Equal colours keep the order their first card was seen in;
  // which of them a mermaid names does not change the points.
  const byColor = {};
  for (const x of all) byColor[x.c] = (byColor[x.c] ?? 0) + 1;
  const ranked = Object.entries(byColor).sort((a, b) => b[1] - a[1]), sorted = ranked.map(([, k]) => k);
  const mermaids = Array.from({ length: n("mermaid") }, (_, i) => {
    const [c = null, k = 0] = ranked[i] ?? [];
    return { c, n: k, pts: fx.has("tornado") ? 0 : k };
  });
  if (!fx.has("tornado")) add("Mermaids", mermaids.reduce((a, m) => a + m.pts, 0));
  return { pts: lines.reduce((a, l) => a + l.pts, 0), lines, colorBonus: sorted[0] ?? 0, seahorse, mermaids };
}
// Base-game helper kept for tests and the client tooltip: everything counted as if held in hand.
export const scoreCards = (cards) => scorePlayer(cards, []);

// ---------- room ----------
const newPlayer = (id, name, k) => ({ id, name, color: SEATS[k], hand: [], played: [], reef: [], score: 0, revealed: false, event: null });
export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", options: { salt: false, pepper: false }, players: [newPlayer(id, name, 0)],
    deck: [], discards: [[], []], turn: 0, step: "draw", drawn: [], extraTurns: 0, crab: null, steal: null, lastChance: null,
    stung: [], lobster: null, swap: null, event: null, eventDeck: [], eventChoice: null,
    round: 0, starter: 0, result: null, winners: null, seq: 0, events: [] };
}
export function join(s, name, id) {
  if (s.phase !== "lobby") fail("This game has already started.");
  if (s.players.length >= 4) fail("This table is full (4 players).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken at this table.");
  s.players.push(newPlayer(id, name, s.players.length));
}
function emit(s, e) { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 80) s.events.splice(0, s.events.length - 80); }

// Extra Pepper effects that apply to player i: the round's event plus any event card they hold.
export function effects(s, i) {
  if (!s.options?.pepper) return new Set();
  return new Set([s.event, s.players[i]?.event].filter(Boolean));
}
const allCards = (p) => [...p.hand, ...p.played.flat()];
export const points = (s, i) => scorePlayer(s.players[i].hand, s.players[i].played, effects(s, i)).pts;
const threshold = (s, i) => (effects(s, i).has("chest") ? 10 : END_THRESHOLD);
const immune = (s, i) => s.players[i].reef.length > 0;

export function startRound(s, rng = Math.random) {
  s.deck = shuffle(buildDeck(s.options), rng);
  s.discards = [[s.deck.pop()], [s.deck.pop()]];
  for (const p of s.players) Object.assign(p, { hand: [], played: [], reef: [], revealed: false });
  Object.assign(s, { phase: "play", step: "draw", drawn: [], extraTurns: 0, crab: null, steal: null, lastChance: null, result: null,
    turn: s.starter, stung: [], lobster: null, swap: null, eventChoice: null });
  s.round++;
  if (s.options.pepper) {
    if (!s.eventDeck.length) s.eventDeck = shuffle(Object.keys(EVENTS).filter((k) => !s.players.some((p) => p.event === k)), rng);
    s.event = s.eventDeck.pop() ?? null;
  } else s.event = null;
  emit(s, { t: "round", n: s.round, event: s.event });
}
function startGame(s, rng = Math.random) {
  if (s.players.length < 2) fail("Sea Salt & Paper needs at least 2 players.");
  for (const p of s.players) { p.score = 0; p.event = null; }
  s.round = 0; s.winners = null;
  s.eventDeck = s.options.pepper ? shuffle(Object.keys(EVENTS), rng) : [];
  s.starter = Math.floor(rng() * s.players.length);
  startRound(s, rng);
}

function gain(s, pi, card) {
  const p = s.players[pi];
  p.hand.push(card);
  const mermaids = allCards(p).filter((x) => x.t === "mermaid").length;
  if (mermaids === 4 || (mermaids === 3 && effects(s, pi).has("mermaids3"))) {
    for (const q of s.players) q.revealed = true;
    s.winners = [pi]; s.phase = "over";
    s.result = { type: "mermaids", caller: pi, rows: s.players.map((q, i) => ({ ...scorePlayer(q.hand, q.played, effects(s, i)), gained: 0 })) };
    emit(s, { t: "mermaids", by: pi, n: mermaids });
    return true;
  }
  return false;
}
function finishRound(s, type, caller, success) {
  const rows = s.players.map((p, i) => {
    const sc = scorePlayer(p.hand, p.played, effects(s, i));
    let gained = sc.pts;
    if (type === "void") gained = 0;
    else if (type === "lastChance") gained = i === caller ? (success ? sc.pts + sc.colorBonus : sc.colorBonus) : success ? sc.colorBonus : sc.pts;
    p.score += gained; p.revealed = true;
    return { ...sc, gained };
  });
  s.result = { type, caller, success, rows };
  s.lastChance = null; s.drawn = []; s.crab = null; s.stung = []; s.lobster = null; s.swap = null;
  emit(s, { t: "roundEnd", type, by: caller, success });
  if (s.options.pepper) awardEvent(s);
  const target = TARGET[s.players.length], top = Math.max(...s.players.map((p) => p.score));
  if (top >= target) {
    let w = s.players.map((_, i) => i).filter((i) => s.players[i].score === top);
    if (w.length > 1) { const best = Math.max(...w.map((i) => rows[i].gained)); w = w.filter((i) => rows[i].gained === best); }
    s.winners = w; s.phase = "over"; s.eventChoice = null;
  } else s.phase = "roundEnd";
  s.starter = ((type === "void" ? s.starter : caller) + 1) % s.players.length;
}
// Extra Pepper: holders lose cards whose condition no longer holds; the round's card goes to the
// single player with the most / fewest points (a tie discards it).
function awardEvent(s) {
  const scores = s.players.map((p) => p.score);
  const unique = (val) => { const who = scores.map((v, i) => (v === val ? i : -1)).filter((i) => i >= 0); return who.length === 1 ? who[0] : -1; };
  const most = unique(Math.max(...scores)), fewest = unique(Math.min(...scores));
  s.players.forEach((p, i) => {
    if (!p.event) return;
    const keep = EVENTS[p.event].award === "most" ? most === i : fewest === i;
    if (!keep) { emit(s, { t: "eventLost", by: i, event: p.event }); p.event = null; }
  });
  const ev = s.event; s.event = null;
  if (!ev) return;
  const to = EVENTS[ev].award === "most" ? most : fewest;
  if (to < 0) { emit(s, { t: "eventDiscard", event: ev }); return; }
  const p = s.players[to];
  if (p.event && p.event !== ev) { s.eventChoice = { player: to, cards: [p.event, ev] }; emit(s, { t: "eventChoice", by: to, event: ev }); return; }
  p.event = ev; emit(s, { t: "eventWon", by: to, event: ev });
}
function endTurn(s) {
  const pi = s.turn, n = s.players.length;
  s.stung = s.stung.filter((i) => i !== pi);
  if (!s.deck.length) return finishRound(s, "void", pi, false);
  s.step = "draw";
  if (s.extraTurns > 0) { s.extraTurns--; emit(s, { t: "extraTurn", by: pi }); return; }
  if (s.lastChance) {
    s.players[pi].revealed = true;
    const next = (pi + 1) % n;
    if (next === s.lastChance.caller) {
      const mine = points(s, next);
      const success = s.players.every((_, i) => i === next || points(s, i) <= mine);
      return finishRound(s, "lastChance", next, success);
    }
    s.turn = next;
    return;
  }
  s.turn = (pi + 1) % n;
}
// Angelfish: before passing the turn, matching discard tops let the player take one.
function tryEndTurn(s, pi) {
  const tops = s.discards.map((d) => d[d.length - 1]);
  if (effects(s, pi).has("angelfish") && tops[0] && tops[1] && tops[0].c === tops[1].c) { s.step = "angel"; emit(s, { t: "angelOffer", by: pi }); return; }
  return endTurn(s);
}

// Duo kinds available to player pi.
export function duoKind(s, pi, a, b) {
  const pair = (x, y) => (a.t === x && b.t === y) || (a.t === y && b.t === x);
  if (a.t === b.t && ["crab", "boat", "fish"].includes(a.t)) return a.t;
  if (pair("swimmer", "shark")) return "shark";
  if (s.options.salt && pair("swimmer", "jellyfish")) return "jellyfish";
  if (s.options.salt && pair("lobster", "crab")) return "lobster";
  if (effects(s, pi).has("rodeo") && a.t === b.t && (a.t === "swimmer" || a.t === "shark")) return a.t === "swimmer" ? "rodeoSwim" : "rodeoShark";
  return null;
}
// Who can be attacked (stolen from, swapped with, stung): not the player themselves, not a Last
// Chance caller, not anyone protected by the Coral Reef.
export function stealTargets(s, pi) {
  return s.players.map((_, i) => i).filter((i) => i !== pi && s.players[i].hand.length && i !== s.lastChance?.caller && !immune(s, i));
}
const pairTargets = (s, pi) => s.players.map((_, i) => i).filter((i) => i !== pi && s.players[i].played.some((g) => g.length === 2) && i !== s.lastChance?.caller && !immune(s, i));
export function waitingOn(s) {
  if (s.phase === "play") return s.players[s.turn]?.id;
  if (s.phase === "roundEnd") return s.eventChoice ? s.players[s.eventChoice.player]?.id : s.host;
  return null;
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id);
  if (pi < 0) fail("You are not seated at this table.");
  const p = s.players[pi], isHost = s.host === id;
  if (a.type === "option") {
    if (s.phase !== "lobby" || !isHost) fail("Only the host can change expansions before the game.");
    if (a.key !== "salt" && a.key !== "pepper") fail("Unknown option.");
    s.options[a.key] = !!a.value; return;
  }
  if (a.type === "start") { if (s.phase !== "lobby" || !isHost) fail("Only the host can start the game."); return startGame(s, rng); }
  if (a.type === "keepEvent") {
    if (s.phase !== "roundEnd" || s.eventChoice?.player !== pi) fail("You have no event card to choose.");
    if (!s.eventChoice.cards.includes(a.event)) fail("Choose one of the two event cards.");
    p.event = a.event; emit(s, { t: "eventWon", by: pi, event: a.event }); s.eventChoice = null; return;
  }
  if (a.type === "nextRound") {
    if (s.phase !== "roundEnd" || !isHost) fail("The host starts the next round.");
    if (s.eventChoice) fail(`Waiting for ${s.players[s.eventChoice.player].name} to choose an event card.`);
    return startRound(s, rng);
  }
  if (a.type === "rematch") {
    if (s.phase !== "over" || !isHost) fail("Only the host can set up a new game.");
    for (const q of s.players) Object.assign(q, { hand: [], played: [], reef: [], score: 0, revealed: false, event: null });
    Object.assign(s, { phase: "lobby", result: null, winners: null, round: 0, event: null, eventChoice: null });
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
  const stung = s.stung.includes(pi), fx = effects(s, pi);
  if (stung && !["drawDeck", "endTurn"].includes(a.type)) fail("You were stung by a jellyfish: this turn you can only draw the top card of the deck.");
  switch (a.type) {
    case "drawDeck": {
      if (s.step !== "draw") fail("You have already taken a card this turn.");
      if (!s.deck.length) fail("The deck is empty.");
      if (stung) { s.step = "play"; emit(s, { t: "drawTop", by: pi }); gain(s, pi, s.deck.pop()); return; }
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
      if (gain(s, pi, keep)) return;
      if (fx.has("dolphins") && COLLECTION.includes(other.t) && s.deck.length) { emit(s, { t: "dolphins", by: pi }); gain(s, pi, s.deck.pop()); }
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
      const picked = (a.ids ?? []).map((cid) => p.hand.find((c) => c.id === cid));
      if (picked.some((c) => !c) || new Set(picked).size !== picked.length || (picked.length !== 2 && picked.length !== 3)) fail("Choose two cards (or two plus a starfish) from your hand.");
      let star = null, pair = picked;
      if (picked.length === 3) {
        if (!s.options.salt) fail("Trios need the Extra Salt expansion.");
        star = picked.find((c) => c.t === "starfish");
        if (!star) fail("A trio is a duo plus a starfish.");
        pair = picked.filter((c) => c !== star);
      }
      const kind = duoKind(s, pi, pair[0], pair[1]);
      if (!kind) fail("Those cards do not form a duo.");
      p.hand = p.hand.filter((c) => !picked.includes(c));
      p.played.push(picked);
      emit(s, { t: "duo", by: pi, kind, cards: picked, trio: !!star });
      if (star) return; // the starfish cancels the duo's effect
      return duoEffect(s, pi, kind, rng);
    }
    case "reef": {
      if (s.step !== "play") fail("Take a card first.");
      if (!fx.has("reef")) fail("Only the Coral Reef allows that.");
      if (p.reef.length) fail("You already have a shell in your reef.");
      const k = p.hand.findIndex((c) => c.id === a.id && c.t === "shell");
      if (k < 0) fail("Choose a shell from your hand.");
      p.reef.push(...p.hand.splice(k, 1));
      emit(s, { t: "reef", by: pi });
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
      emit(s, { t: "steal", by: pi, from, slot, secret: { to: [pi, from], card } });
      gain(s, pi, card);
      return;
    }
    case "lobsterPick": {
      if (s.step !== "lobster") fail("Not now.");
      const k = s.lobster.findIndex((c) => c.id === a.id);
      if (k < 0) fail("Choose one of the five cards.");
      const [card] = s.lobster.splice(k, 1);
      s.deck.push(...s.lobster); shuffle(s.deck, rng); s.lobster = null; s.step = "play";
      emit(s, { t: "lobsterTake", by: pi });
      gain(s, pi, card);
      return;
    }
    case "swapTarget": {
      if (s.step !== "swap" || s.swap.target != null) fail("Not now.");
      const ti = Number(a.target);
      if (!stealTargets(s, pi).includes(ti)) fail("You cannot look at that player's hand.");
      s.swap.target = ti; emit(s, { t: "swapLook", by: pi, from: ti }); return;
    }
    case "swapPick": {
      if (s.step !== "swap" || s.swap.target == null) fail("Not now.");
      const t = s.players[s.swap.target];
      if (a.skip) { s.swap = null; s.step = "play"; emit(s, { t: "swapSkip", by: pi }); return; }
      const mi = p.hand.findIndex((c) => c.id === a.mine), ti = t.hand.findIndex((c) => c.id === a.theirs);
      if (mi < 0 || ti < 0) fail("Choose one of your cards and one of theirs.");
      const mine = p.hand[mi], theirs = t.hand[ti];
      p.hand.splice(mi, 1); t.hand.splice(ti, 1); t.hand.push(mine);
      const from = s.swap.target; s.swap = null; s.step = "play";
      emit(s, { t: "swapDone", by: pi, from });
      gain(s, pi, theirs);
      return;
    }
    case "pairSteal": {
      if (s.step !== "pairSteal") fail("Not now.");
      const ti = Number(a.target), t = s.players[ti];
      if (!pairTargets(s, pi).includes(ti)) fail("You cannot take a pair from that player.");
      const g = t.played[Number(a.index)];
      if (!g || g.length !== 2) fail("Choose a pair they have played.");
      t.played.splice(Number(a.index), 1); p.played.push(g); s.step = "play";
      emit(s, { t: "pairSteal", by: pi, from: ti });
      return;
    }
    case "angelPick": {
      if (s.step !== "angel") fail("Not now.");
      const pile = s.discards[Number(a.pile)];
      if (!pile?.length) fail("Choose a discard pile.");
      const card = pile.pop(); emit(s, { t: "angelTake", by: pi, pile: Number(a.pile) });
      if (gain(s, pi, card)) return;
      return endTurn(s);
    }
    case "endTurn":
      if (s.step !== "play") fail(s.step === "draw" ? "You must take a card first." : "Finish your current action first.");
      return stung ? endTurn(s) : tryEndTurn(s, pi);
    case "stop":
    case "lastChance": {
      if (s.step !== "play") fail("Finish your current action first.");
      if (s.lastChance) fail("The round is already ending.");
      if (points(s, pi) < threshold(s, pi)) fail(`You need at least ${threshold(s, pi)} points to end the round.`);
      if (a.type === "stop" && fx.has("diodon")) fail("The Diodon Fish: you cannot say STOP — only LAST CHANCE.");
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
function duoEffect(s, pi, kind, rng) {
  const fx = effects(s, pi);
  switch (kind) {
    case "boat": s.extraTurns++; return;
    case "fish": {
      const k = fx.has("sunfish") ? 2 : 1;
      for (let i = 0; i < k && s.deck.length; i++) { emit(s, { t: "fishDraw", by: pi }); if (gain(s, pi, s.deck.pop())) return; }
      return;
    }
    case "crab":
      if (fx.has("hermit")) { for (const d of s.discards) if (d.length) { emit(s, { t: "hermitTake", by: pi }); if (gain(s, pi, d.pop())) return; } return; }
      if (s.discards.some((d) => d.length)) { s.step = "crab"; s.crab = { pile: null }; }
      return;
    case "shark": if (stealTargets(s, pi).length) s.step = "steal"; return;
    case "jellyfish": {
      const who = s.players.map((_, i) => i).filter((i) => i !== pi && !immune(s, i) && i !== s.lastChance?.caller);
      s.stung = [...new Set([...s.stung, ...who])];
      emit(s, { t: "sting", by: pi, who });
      return;
    }
    case "lobster":
      if (!s.deck.length) return;
      s.lobster = s.deck.splice(Math.max(0, s.deck.length - 5)).reverse(); s.step = "lobster";
      return;
    case "rodeoSwim": if (stealTargets(s, pi).length) { s.step = "swap"; s.swap = { target: null }; } return;
    case "rodeoShark": if (pairTargets(s, pi).length) s.step = "pairSteal"; return;
  }
}

// Per-player view: other hands, the deck and buried discards stay hidden.
export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), open = s.phase === "roundEnd" || s.phase === "over";
  const myTurn = s.phase === "play" && s.turn === you;
  return {
    code: s.code, phase: s.phase, options: s.options, turn: s.turn, step: s.step, round: s.round, extraTurns: s.extraTurns, lastChance: s.lastChance,
    result: s.result, winners: s.winners, seq: s.seq, events: s.events.map(({ secret, ...e }) => (secret?.to.includes(you) ? { ...e, ...secret, to: undefined } : e)), you, isHost: s.host === id,
    target: TARGET[s.players.length] ?? null, threshold: you >= 0 ? threshold(s, you) : END_THRESHOLD, deckCount: s.deck.length,
    discards: s.discards.map((d) => ({ n: d.length, top: d[d.length - 1] ?? null })),
    drawn: myTurn ? s.drawn : [],
    crab: s.crab ? { pile: s.crab.pile, cards: myTurn && s.crab.pile != null ? s.discards[s.crab.pile] : null } : null,
    stealTargets: myTurn && (s.step === "steal" || s.step === "swap") ? stealTargets(s, you) : [],
    pairTargets: myTurn && s.step === "pairSteal" ? pairTargets(s, you) : [],
    steal: s.steal ? { target: s.steal.target, n: s.steal.order.length, shuffles: s.steal.shuffles } : null,
    lobster: myTurn ? s.lobster : null,
    swap: s.swap ? { target: s.swap.target, hand: myTurn && s.swap.target != null ? s.players[s.swap.target].hand : null } : null,
    stung: s.stung, event: s.event, eventInfo: EVENTS, eventChoice: s.eventChoice, myEffects: you >= 0 ? [...effects(s, you)] : [],
    players: s.players.map((p, i) => {
      const show = i === you || open || p.revealed, fx = effects(s, i), sc = show ? scorePlayer(p.hand, p.played, fx) : null;
      // What each held mermaid scores now, and what one more mermaid would score for you.
      const mermaidNext = i === you ? scorePlayer([...p.hand, { t: "mermaid", c: "white" }], p.played, fx).mermaids.at(-1) : undefined;
      // Which collection a held seahorse fills in the scoring (null: none), and for you, which one a
      // seahorse would fill if it joined your hand.
      const seahorseNext = i === you ? scorePlayer([...p.hand.filter((x) => x.t !== "seahorse"), { t: "seahorse", c: "white" }], p.played, fx).seahorse : undefined;
      return { name: p.name, color: p.color, score: p.score, played: p.played, handCount: p.hand.length, hand: show ? p.hand : null, reef: p.reef.length,
        revealed: p.revealed, event: p.event, pts: show ? sc.pts : scorePlayer([], p.played, fx).pts, mermaids: sc?.mermaids ?? null, mermaidNext, seahorse: show ? sc.seahorse : null, seahorseNext,
        online: online.includes(p.id), host: p.id === s.host };
    }),
  };
}

// Party stats: every player is their own side. The engine's winners share 1st; the rest are placed by score.
export function result(s) {
  if (s.phase !== "over") return null;
  const place = (p, i) => (s.winners.includes(i) ? 1 : 1 + s.winners.length + s.players.filter((q, j) => !s.winners.includes(j) && q.score > p.score).length);
  return { kind: "versus", mode: null, sides: s.players.map((p, i) => ({ players: [p.id], place: place(p, i) })) };
}
