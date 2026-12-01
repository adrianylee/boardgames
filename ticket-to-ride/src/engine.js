// Ticket to Ride (Europe + Nordic Countries): rules engine. Pure over a plain JSON state;
// randomness comes in as `rng` so tests can fix the deal. Read-only rule checks live in public/rules.js.
import {
  MAPS, COLORS, CARD_TYPES, PLAYER_COLORS, emptyHand, handCount, routeState, canTakeFace,
  paymentOptions, stationOptions, ticketDone, longestPath,
} from "../public/rules.js";

const fail = (m) => { throw Error(m); };
const MAX_SEATS = 5;
const shuffle = (a, rng) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// `only` marks an event as private to one seat; view() hides its secret fields from everyone else.
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 80) s.events.splice(0, s.events.length - 80); };
const BOT_NAMES = ["Orient Ada", "Baron Bo", "Countess Cy", "Doctor Dee", "Engineer Eli"];

const newPlayer = (id, name, bot = false) => ({
  id, name, bot, color: null, want: null, hand: emptyHand(), tickets: [], offer: null, trains: 0, stationsLeft: 0, score: 0,
});

export function createRoom(code, name, id) {
  return {
    code, host: id, phase: "lobby", map: "europe", players: [newPlayer(id, name)], games: 0,
    deck: [], discard: [], faceUp: [], ticketDeck: [], turn: 0, drawn: 0, pending: null,
    claims: {}, stations: {}, finalTurnsLeft: null, lastRoundBy: null, scores: null, seq: 0, events: [],
  };
}

const inGame = (s) => ["setup", "idle", "tunnel", "tickets"].includes(s.phase);
const seatLimit = (s) => Math.min(MAX_SEATS, MAPS[s.map].rules.players[1]);

export function join(s, name, id) {
  if (inGame(s)) fail("A game is in progress. Join between games.");
  if (s.players.length >= seatLimit(s)) fail(`The table is full (${seatLimit(s)} players on ${MAPS[s.map].name}).`);
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  s.players.push(newPlayer(id, name));
}

// Whose move the table is waiting for, for nudges. Setup waits on every human still choosing; this names the first.
export function waitingOn(s) {
  if (s.phase === "setup") return s.players.find((p) => p.offer && !p.bot)?.id ?? null;
  return inGame(s) ? s.players[s.turn].id : null;
}
export const botToMove = (s) => inGame(s) && s.phase !== "setup" && s.players[s.turn].bot;

function draw(s, rng) {
  if (!s.deck.length) {
    if (!s.discard.length) return null;
    s.deck = shuffle(s.discard, rng); s.discard = [];
    ev(s, { type: "shuffle", deck: s.deck.length });
  }
  return s.deck.pop();
}
function checkThreeLoco(s, rng) {
  for (let guard = 0; MAPS[s.map].rules.threeLocoReset && s.faceUp.filter((c) => c === "loco").length >= 3 && guard < 5; guard++) {
    s.discard.push(...s.faceUp.filter(Boolean));
    s.faceUp = [0, 1, 2, 3, 4].map(() => draw(s, rng));
    ev(s, { type: "faceReset", cards: [...s.faceUp] });
  }
}

function start(s, rng) {
  const R = MAPS[s.map].rules, n = s.players.length;
  if (n < R.players[0] || n > R.players[1]) fail(`${MAPS[s.map].name} is for ${R.players[0]}–${R.players[1]} players.`);
  s.deck = [];
  for (const c of COLORS) for (let i = 0; i < 12; i++) s.deck.push(c);
  for (let i = 0; i < 14; i++) s.deck.push("loco");
  shuffle(s.deck, rng);
  s.discard = []; s.claims = {}; s.stations = {}; s.pending = null; s.drawn = 0;
  s.finalTurnsLeft = null; s.lastRoundBy = null; s.scores = null; s.events = [];
  s.ticketDeck = shuffle(MAPS[s.map].tickets.map((t) => ({ ...t })), rng);
  const longs = shuffle(MAPS[s.map].longTickets.map((t) => ({ ...t })), rng);
  // A colour picked in the lobby wins; the others take the remaining colours in seat order.
  const free = PLAYER_COLORS.filter((c) => !s.players.some((p) => p.want === c));
  const colors = s.players.map((p) => p.want ?? free.shift());
  s.players.forEach((p, i) => {
    Object.assign(p, { color: colors[i], hand: emptyHand(), tickets: [], trains: R.trains, stationsLeft: R.stations, score: 0 });
    for (let k = 0; k < R.startHand; k++) p.hand[draw(s, rng)]++;
    p.offer = [...longs.splice(0, R.deal.long), ...s.ticketDeck.splice(0, R.deal.short)];
  });
  s.faceUp = [0, 1, 2, 3, 4].map(() => draw(s, rng));
  checkThreeLoco(s, rng);
  s.turn = s.games % n; s.games++;
  s.phase = "setup";
  ev(s, { type: "start", map: s.map, first: s.turn });
  for (const p of s.players) if (p.bot) keepSetup(s, s.players.indexOf(p), p.offer.slice(0, R.keep).map((t) => t.id));
}

function keepSetup(s, pi, ids) {
  const p = s.players[pi], R = MAPS[s.map].rules;
  if (s.phase !== "setup" || !p.offer) fail("You have already chosen your tickets.");
  const kept = p.offer.filter((t) => ids.includes(t.id));
  if (kept.length < R.keep) fail(`Keep at least ${R.keep} tickets.`);
  p.tickets.push(...kept); p.offer = null;
  ev(s, { type: "ticketsKept", player: pi, count: kept.length });
  if (s.players.every((q) => !q.offer)) { s.phase = "idle"; ev(s, { type: "turn", player: s.turn }); }
}

function endTurn(s) {
  const p = s.players[s.turn];
  s.drawn = 0; s.pending = null; s.phase = "idle";
  if (s.finalTurnsLeft !== null) {
    if (--s.finalTurnsLeft <= 0) return finish(s);
  } else if (p.trains <= 2) {
    s.lastRoundBy = s.turn; s.finalTurnsLeft = s.players.length;
    ev(s, { type: "lastRound", player: s.turn });
  }
  s.turn = (s.turn + 1) % s.players.length;
  ev(s, { type: "turn", player: s.turn });
}

function markDone(s, pi) {
  const p = s.players[pi];
  for (const t of p.tickets) if (!t.done && ticketDone(s, pi, t)) { t.done = true; ev(s, { type: "ticketDone", player: pi, only: pi, ticket: t }); }
}

function takeFace(s, rng, slot) {
  if (!canTakeFace(s, slot)) fail(s.faceUp[slot] === "loco" && s.drawn ? "A face-up locomotive must be your only card this turn." : "You cannot take that card now.");
  const pi = s.turn, card = s.faceUp[slot];
  s.players[pi].hand[card]++;
  ev(s, { type: "draw", player: pi, source: "face", slot, card });
  s.drawn++;
  s.faceUp[slot] = draw(s, rng);
  ev(s, { type: "refill", slot, card: s.faceUp[slot] });
  checkThreeLoco(s, rng);
  if ((card === "loco" && MAPS[s.map].rules.faceUpLocoLimit) || s.drawn >= 2) endTurn(s);
}
function takeDeck(s, rng) {
  if (s.phase !== "idle") fail("You cannot draw now.");
  const pi = s.turn, card = draw(s, rng);
  if (!card) fail("The draw pile is empty.");
  s.players[pi].hand[card]++;
  ev(s, { type: "draw", player: pi, source: "deck", card, only: pi });
  s.drawn++;
  if (s.drawn >= 2 || (!s.deck.length && !s.discard.length)) endTurn(s);
}

function pay(s, p, cost) {
  for (const c of CARD_TYPES) { p.hand[c] -= cost[c]; for (let i = 0; i < cost[c]; i++) s.discard.push(c); }
}
function place(s, pi, route, cost) {
  const p = s.players[pi], pts = MAPS[s.map].rules.scoring[route.len] || 0;
  s.claims[route.id] = pi; p.trains -= route.len; p.score += pts;
  ev(s, { type: "claim", player: pi, route: route.id, cost, pts });
  markDone(s, pi);
}

function claim(s, rng, routeId, optIndex) {
  if (s.phase !== "idle" || s.drawn) fail("Finish drawing cards first.");
  const route = MAPS[s.map].routeById[routeId], pi = s.turn, p = s.players[pi];
  if (!route) fail("Unknown route.");
  const state = routeState(s, route, pi);
  if (state === "claimed") fail("That route is already taken.");
  if (state === "ownTwin") fail("You already own the parallel route.");
  if (state === "closed") fail(`Double routes need ${MAPS[s.map].rules.doublesNeed}+ players.`);
  if (p.trains < route.len) fail("You do not have enough trains left.");
  const opt = paymentOptions(s, route, pi)[optIndex | 0];
  if (!opt) fail("You do not have the cards for this route.");
  if (!route.tunnel) { pay(s, p, opt.cost); place(s, pi, route, opt.cost); return endTurn(s); }
  const revealed = [draw(s, rng), draw(s, rng), draw(s, rng)].filter(Boolean);
  const match = (c) => (opt.color === "loco" ? c === "loco" : c === opt.color || c === "loco");
  const extra = revealed.filter(match).length, left = { ...p.hand }, extraCost = emptyHand();
  for (const c of CARD_TYPES) left[c] -= opt.cost[c];
  let need = extra;
  if (opt.color !== "loco") { const u = Math.min(left[opt.color], need); extraCost[opt.color] += u; need -= u; }
  const u = Math.min(left.loco, need); extraCost.loco += u; need -= u;
  s.phase = "tunnel";
  s.pending = { route: route.id, opt, revealed, extra, extraCost, canPay: need === 0 };
  ev(s, { type: "tunnelReveal", player: pi, route: route.id, revealed, extra, canPay: need === 0, extraCost });
  if (extra === 0) resolveTunnel(s, true);
}
function resolveTunnel(s, accept) {
  if (s.phase !== "tunnel") fail("No tunnel is waiting.");
  const pd = s.pending, pi = s.turn, p = s.players[pi], route = MAPS[s.map].routeById[pd.route];
  s.discard.push(...pd.revealed);
  if (accept && pd.canPay) {
    const total = { ...pd.opt.cost };
    for (const c of CARD_TYPES) total[c] += pd.extraCost[c];
    pay(s, p, total); s.phase = "idle"; place(s, pi, route, total);
  } else ev(s, { type: "tunnelFail", player: pi, route: route.id });
  endTurn(s);
}

function drawTickets(s) {
  if (s.phase !== "idle" || s.drawn) fail("You cannot draw tickets now.");
  if (!s.ticketDeck.length) fail("No destination tickets are left.");
  const pi = s.turn, p = s.players[pi];
  p.offer = s.ticketDeck.splice(0, 3);
  s.phase = "tickets";
  ev(s, { type: "ticketsOffer", player: pi, count: p.offer.length, tickets: p.offer, only: pi });
}
function keepTickets(s, ids) {
  const pi = s.turn, p = s.players[pi];
  if (s.phase !== "tickets") fail("You are not choosing tickets.");
  const kept = p.offer.filter((t) => ids.includes(t.id)), back = p.offer.filter((t) => !ids.includes(t.id));
  if (!kept.length) fail("Keep at least one ticket.");
  p.tickets.push(...kept);
  if (MAPS[s.map].rules.returnTickets) s.ticketDeck.push(...back);
  p.offer = null;
  ev(s, { type: "ticketsKept", player: pi, count: kept.length });
  markDone(s, pi);
  endTurn(s);
}

function buildStation(s, cityId, optIndex) {
  if (s.phase !== "idle" || s.drawn) fail("You cannot build now.");
  if (!MAPS[s.map].rules.stations) fail("There are no stations on this map.");
  if (!MAPS[s.map].cities[cityId]) fail("Unknown city.");
  if (s.stations[cityId] !== undefined) fail("That city already has a station.");
  const pi = s.turn, p = s.players[pi], opt = stationOptions(s, pi)[optIndex | 0];
  if (!opt) fail(p.stationsLeft ? "You do not have the cards for a station." : "You have no stations left.");
  pay(s, p, opt.cost); p.stationsLeft--; s.stations[cityId] = pi;
  ev(s, { type: "station", player: pi, city: cityId, cost: opt.cost });
  markDone(s, pi);
  endTurn(s);
}

function finish(s) {
  const R = MAPS[s.map].rules;
  s.phase = "over";
  const rows = s.players.map((p, i) => {
    const done = p.tickets.filter((t) => ticketDone(s, i, t));
    return {
      player: i, routes: p.score, tickets: p.tickets.reduce((sum, t) => sum + (ticketDone(s, i, t) ? t.pts : -t.pts), 0),
      completed: done.length, stations: p.stationsLeft * 4, longest: longestPath(s, i), bonus: 0,
    };
  });
  const award = (key, pts) => { const m = Math.max(...rows.map((r) => r[key])); if (pts && m > 0) rows.forEach((r) => { if (r[key] === m) r.bonus += pts; }); };
  award("longest", R.longestBonus);
  award("completed", R.globetrotter);
  rows.forEach((r) => { r.total = r.routes + r.tickets + r.stations + r.bonus; });
  s.scores = rows;
  ev(s, { type: "gameOver", scores: rows });
}

// Hub lobby settings: the map goes through act() so its rules run; each roster seat's colour pick goes to its player.
// A map too small for the party falls back to Europe rather than leaving the table unable to start.
export function configure(s, o, roster) {
  const map = MAPS[o.map] && s.players.length <= Math.min(MAX_SEATS, MAPS[o.map].rules.players[1]) ? o.map : "europe";
  act(s, s.host, { type: "map", map });
  roster.forEach((r, i) => { if (r.c?.color) act(s, s.players[i].id, { type: "color", color: r.c.color }); });
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id);
  if (pi < 0) fail("You are not at this table.");
  const host = s.host === id;
  const mine = () => { if (!inGame(s) || s.phase === "setup") fail("The game is not running."); if (pi !== s.turn) fail("It is not your turn."); };
  switch (a?.type) {
    case "map":
      if (!host) fail("Only the host can pick the map.");
      if (inGame(s)) fail("The map is fixed during a game.");
      if (!MAPS[a.map]) fail("Unknown map.");
      if (s.players.length > Math.min(MAX_SEATS, MAPS[a.map].rules.players[1])) fail(`${MAPS[a.map].name} seats at most ${MAPS[a.map].rules.players[1]}. Remove a player first.`);
      s.map = a.map; s.phase = "lobby";
      return;
    case "addBot": {
      if (!host) fail("Only the host can add bots.");
      if (inGame(s)) fail("Add bots between games.");
      if (s.players.length >= seatLimit(s)) fail("The table is full.");
      const name = BOT_NAMES.find((n) => !s.players.some((p) => p.name === n));
      s.players.push(newPlayer("bot-" + crypto.randomUUID(), name, true));
      s.phase = "lobby";
      return;
    }
    case "color": {
      if (inGame(s)) fail("Colours are fixed during a game.");
      if (!PLAYER_COLORS.includes(a.color)) fail("Unknown colour.");
      if (s.players.some((p) => p !== s.players[pi] && p.want === a.color)) fail("That colour is taken.");
      s.players[pi].want = a.color;
      return;
    }
    case "kick":
      if (!host) fail("Only the host can remove players.");
      if (inGame(s)) fail("Players can only be removed between games.");
      if (!s.players[a.seat] || a.seat === pi) fail("Pick another player to remove.");
      s.players.splice(a.seat, 1);
      s.phase = "lobby";
      return;
    case "start":
      if (!host) fail("Only the host can start.");
      if (inGame(s)) fail("A game is in progress.");
      return start(s, rng);
    case "keepSetup":
      return keepSetup(s, pi, Array.isArray(a.ids) ? a.ids : []);
    case "takeFace": mine(); return takeFace(s, rng, a.slot | 0);
    case "takeDeck": mine(); return takeDeck(s, rng);
    case "claim": mine(); return claim(s, rng, String(a.route), a.opt);
    case "tunnel": mine(); return resolveTunnel(s, !!a.pay);
    case "drawTickets": mine(); return drawTickets(s);
    case "keepTickets": mine(); return keepTickets(s, Array.isArray(a.ids) ? a.ids : []);
    case "station": mine(); return buildStation(s, String(a.city), a.opt);
    default:
      fail("Unknown action.");
  }
}

// One bot action: claim the most useful affordable route, else draw. Called by the room on a timer.
export function botStep(s, rng = Math.random) {
  if (!botToMove(s)) return false;
  const pi = s.turn, p = s.players[pi];
  if (s.phase === "tunnel") { resolveTunnel(s, s.pending.canPay); return true; }
  if (s.phase === "tickets") { keepTickets(s, [p.offer[0].id]); return true; }
  if (s.drawn === 0) {
    const wanted = new Set(p.tickets.filter((t) => !t.done).flatMap((t) => [t.a, t.b]));
    const cands = MAPS[s.map].routes.map((r) => ({ r, o: paymentOptions(s, r, pi) })).filter((x) => x.o.length)
      .map((x) => ({ ...x, v: x.r.len + (wanted.has(x.r.a) || wanted.has(x.r.b) ? 3 : 0) + rng() * 2 - x.o[0].cost.loco - x.o[0].any / 2 }));
    cands.sort((x, y) => y.v - x.v);
    if (cands.length && (cands[0].v > 3 || handCount(p.hand) > 10)) { claim(s, rng, cands[0].r.id, 0); return true; }
    if (p.tickets.every((t) => t.done) && s.ticketDeck.length && p.trains > 12) { drawTickets(s); return true; }
  }
  const best = COLORS.slice().sort((a, b) => p.hand[b] - p.hand[a]).slice(0, 3);
  const slot = s.faceUp.findIndex((c) => c && c !== "loco" && best.includes(c));
  if (slot >= 0 && canTakeFace(s, slot)) takeFace(s, rng, slot);
  else if (s.deck.length || s.discard.length) takeDeck(s, rng);
  else if (s.drawn) endTurn(s);
  else { const any = s.faceUp.findIndex((c, i) => canTakeFace(s, i)); if (any >= 0) takeFace(s, rng, any); else endTurn(s); }
  return true;
}

const secretFields = ["card", "tickets", "ticket"];
export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), over = s.phase === "over";
  return {
    code: s.code, phase: s.phase, map: s.map, you, isHost: s.host === id, games: s.games,
    turn: s.turn, drawn: s.drawn, faceUp: s.faceUp, deck: s.deck.length, discard: s.discard.length, ticketDeck: s.ticketDeck.length,
    claims: s.claims, stations: s.stations, pending: s.pending, finalTurnsLeft: s.finalTurnsLeft, lastRoundBy: s.lastRoundBy,
    scores: s.scores, seq: s.seq,
    events: s.events.map((e) => {
      if (e.only === undefined || e.only === you) return e;
      const r = { ...e };
      for (const k of secretFields) delete r[k];
      return r;
    }),
    players: s.players.map((p, i) => {
      const own = i === you;
      return {
        name: p.name, bot: p.bot, color: p.color, online: p.bot || online.includes(p.id), host: p.id === s.host,
        trains: p.trains, stationsLeft: p.stationsLeft, score: p.score, cards: handCount(p.hand),
        hand: own ? p.hand : null,
        tickets: own || over ? p.tickets : null,
        ticketCount: p.tickets.length, ticketsDone: own || over ? p.tickets.filter((t) => t.done).length : null,
        offer: own ? p.offer : null, choosing: !!p.offer,
      };
    }),
  };
}

// Party stats: one side per player, ranked by the final total; equal totals share a place, as the results screen shows them.
export function result(s) {
  if (s.phase !== "over") return null;
  return { kind: "versus", mode: null, sides: s.scores.map((r) => ({ players: [s.players[r.player].id], place: 1 + s.scores.filter((q) => q.total > r.total).length })) };
}
