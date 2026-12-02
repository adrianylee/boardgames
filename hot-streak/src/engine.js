// Hot Streak — betting on mascot races. Rules engine.
// Provisional numbers (not printed in the rulebook): deck makeup, ticket payout tiers, side-bet
// questions and track length. They live in the constants below.
const fail = (m) => { throw Error(m); };
export const SEATS = ["#c8382a", "#2f6b45", "#2d4f86", "#b07b1e", "#6b3fa0", "#1f7a8c", "#a8326e", "#5a6b2f"];
export const MASCOT_COUNT = 20;
// Track: sections of 3, 3, 4 and 3 spaces (spaces 1-13). Runners start on space 3, just behind the line
// between the first two sections. Space 14 is the star just past the finish line (reaching it = finishing).
export const SECTIONS = [3, 3, 4, 3];
export const START = 3;
export const TRACK = 14;            // the finish: reaching this space crosses the line
export const FOLDS = [4, 7, 11, 14]; // after each reshuffle the next back section folds away (lowest legal space)
export const STARS = [1, 8, 13, 14];
// Mascot ticket tiers (top/middle/bottom of each stack): [first, second, third] by side.
export const MASCOT_TIERS = [{ safe: [10, 7, 5], risky: [15, 5, 2] }, { safe: [7, 5, 3], risky: [11, 3, 1] }, { safe: [5, 3, 2], risky: [8, 2, 0] }];
// Side bet tiers: [correct, incorrect].
export const SIDE_TIERS = [{ safe: [10, 0], risky: [15, -5] }, { safe: [7, 0], risky: [11, -3] }, { safe: [5, 0], risky: [8, -2] }];
export const SIDE_BETS = [
  "Will at least 1 mascot be disqualified?", "Will 2 or more mascots be disqualified?", "Will any mascot run out of bounds?", "Will any mascot be knocked out?",
  "Will there be a collision?", "Will the deck need a reshuffle?", "Will a mascot cross the finish line facing backwards?", "Will every mascot fall down at least once?",
  "Will the winner have fallen down during the race?", "Will the race take more than 20 flipped cards?", "Will the mascot in lane 1 finish in the top 2?", "Will a mascot finish while still fallen down?",
];
// Per-mascot racing cards (lane-coloured); the first "2" is that mascot's starting card.
const PER = [{ k: "num", n: 2, start: true }, { k: "num", n: 1 }, { k: "num", n: 2 }, { k: "num", n: 3 }, { k: "num", n: -2 }, { k: "star" }, { k: "star" }, { k: "fall" }, { k: "turn" }, { k: "swerve", n: 1, dir: "L" }, { k: "swerve", n: 2, dir: "R" }, { k: "recover", n: 1 }];
const MULTI = [{ k: "multi", n: 1 }, { k: "multi", n: 2 }, { k: "multi", n: 2 }, { k: "multi", n: -1 }, { k: "multi", n: 0, recover: true }];
export function fullDeck() { const d = []; for (let m = 0; m < 4; m++) PER.forEach((c, i) => d.push({ id: `m${m}c${i}`, m, ...c })); MULTI.forEach((c, i) => d.push({ id: `x${i}`, m: null, ...c })); return d; }

function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 200) s.events.splice(0, s.events.length - 200); };
const newPlayer = (id, name, k, bot = null) => ({ id, name, color: SEATS[k % SEATS.length], money: 10, hand: [], tickets: [], submitted: null, bot });
const BOT_NAMES = ["Clover", "Dash", "Biscuit", "Pepper", "Rusty", "Ziggy", "Maple", "Juno"];

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", players: [newPlayer(id, name, 0)], mascots: [], race: 0, firstDrafter: 0, stacks: [], sides: [], sideBet: null, draft: null, deck: [], raceDeck: [], burned: [], discard: [], flipped: [], runners: [], podium: [], back: 1, stats: null, payouts: null, seq: 0, events: [] };
}
export function join(s, name, id) {
  if (s.phase !== "lobby" && s.phase !== "over") fail("A game is in progress. Join between games.");
  if (s.players.length >= 8) fail("The table is full (8 players).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  s.players.push(newPlayer(id, name, s.players.length));
}
const ticketsEach = (n) => (n === 2 ? 3 : 2);
export const addEach = (n) => (n === 2 ? 2 : 1);
export const waitingOn = (s) => {
  if (s.phase === "draft") return s.players[s.draft.order[0]]?.id ?? null;
  if (s.phase === "double") return s.players.find((p) => p.tickets.length && !p.tickets.some((t) => t.double))?.id ?? null;
  if (s.phase === "submit") return s.players.find((p) => !p.submitted)?.id ?? null;
  if (s.phase === "race" || s.phase === "payout") return s.host;
  return null;
};

function startGame(s, rng) {
  if (s.players.length < 2) fail("Hot Streak needs at least 2 players.");
  s.mascots = shuffle(Array.from({ length: MASCOT_COUNT }, (_, i) => i), rng).slice(0, 4);
  const n = s.players.length, deck = shuffle(fullDeck(), rng);
  const starts = deck.filter((c) => c.start), rest = deck.filter((c) => !c.start);
  for (const p of s.players) { p.money = 10; p.hand = rest.splice(0, n === 2 ? 4 : 3); p.tickets = []; }
  const random = Math.max(0, 14 - n * addEach(n));
  s.raceDeck = [...starts, ...rest.splice(0, random)];
  s.race = 0; s.firstDrafter = Math.floor(rng() * n);
  s.sides = shuffle(SIDE_BETS.map((_, i) => i), rng);
  s.prev = null; s.payouts = null;
  newRace(s, rng);
}
function newRace(s, rng) {
  // Remember the race just run, for the "previous race standings" panel.
  if (s.payouts) s.prev = { race: s.race, places: s.payouts.places, yes: s.payouts.yes, sideBet: s.sideBet, dq: s.runners.filter((r) => r.done === "dq").map((r) => r.id), cheers: s.cheers };
  s.race++; s.cheers = [0, 0, 0, 0];
  // Six ticket stacks: one per mascot, plus YES and NO side bets (top tier first).
  s.stacks = [0, 1, 2, 3].map((m) => ({ kind: "mascot", m, tiers: [0, 1, 2] })).concat([{ kind: "side", yes: true, tiers: [0, 1, 2] }, { kind: "side", yes: false, tiers: [0, 1, 2] }]);
  s.sideBet = s.sides.shift(); s.sides.push(s.sideBet);
  for (const p of s.players) { p.tickets = []; p.submitted = null; }
  const n = s.players.length, order = [], pattern = [];
  const seats = s.players.map((_, k) => (s.firstDrafter + k) % n);
  for (let r = 0; r < ticketsEach(n); r++) pattern.push(...(r % 2 ? [...seats].reverse() : seats));
  if (n === 2) { const a = seats[0], b = seats[1]; pattern.splice(0, pattern.length, a, b, b, a, a, b); }
  order.push(...pattern);
  s.draft = { order };
  s.runners = [0, 1, 2, 3].map((lane) => ({ id: lane, lane, pos: START, face: 1, fallen: false, done: null, everFell: false }));
  s.podium = []; s.back = 1; s.flipped = []; s.burned = []; s.discard = []; s.payouts = null;
  s.stats = { dq: 0, oob: 0, ko: 0, collisions: 0, reshuffles: 0, backwardFinish: false, flips: 0, finishFallen: false };
  s.phase = "draft"; ev(s, { t: "race", n: s.race, sideBet: s.sideBet });
}

// ---------- racing ----------
const active = (s) => s.runners.filter((r) => r.done == null);
function place(s, r, how) {
  if (how === "finish") { s.podium.splice(s.podium.findIndex((x) => x == null) === -1 ? s.podium.length : s.podium.findIndex((x) => x == null), 0); }
  r.done = how;
}
function finishRunner(s, r) {
  const placeIdx = s.podium.filter((x) => x.how === "finish").length;
  s.podium.push({ m: r.id, how: "finish" }); r.done = "finish"; r.order = placeIdx;
  if (r.face < 0) s.stats.backwardFinish = true; if (r.fallen) s.stats.finishFallen = true;
  ev(s, { t: "finish", m: r.id });
}
function dq(s, r, why) {
  r.done = "dq"; r.why = why; s.stats.dq++; if (why === "oob") s.stats.oob++; if (why === "ko") s.stats.ko++;
  s.podium.push({ m: r.id, how: "dq" }); ev(s, { t: "dq", m: r.id, why });
}
function fallDown(s, r) { if (r.done) return; if (r.fallen) return dq(s, r, "ko"); r.fallen = true; r.everFell = true; ev(s, { t: "fall", m: r.id }); }
// Move one runner `steps` spaces (signed, relative to the track), colliding with stationary runners.
function move(s, r, steps) {
  const dir = Math.sign(steps);
  for (let k = 0; k < Math.abs(steps) && !r.done; k++) {
    r.pos += dir;
    if (r.pos >= TRACK) return finishRunner(s, r);
    if (r.pos < s.back) return dq(s, r, "oob");
    for (const o of active(s)) if (o !== r && o.lane === r.lane && o.pos === r.pos) { s.stats.collisions++; ev(s, { t: "collide", m: r.id, hit: o.id }); fallDown(s, o); }
  }
}
function resolve(s, c) {
  s.stats.flips++;
  if (c.k === "multi") {
    for (const r of active(s)) {
      if (c.recover) { r.fallen = false; r.face = 1; continue; }
      let steps = r.fallen ? Math.sign(c.n * r.face) : c.n * r.face;
      if (r.pos + steps >= TRACK) steps = TRACK - 1 - r.pos;
      if (r.pos + steps < s.back) { r.pos += steps; dq(s, r, "oob"); continue; }
      r.pos += steps;
    }
    ev(s, { t: "multi", n: c.n, recover: !!c.recover }); return;
  }
  const r = s.runners[c.m];
  if (r.done) { ev(s, { t: "skipCard", m: c.m }); return; }
  switch (c.k) {
    case "num": move(s, r, r.fallen ? Math.sign(c.n * r.face) : c.n * r.face); break;
    case "star": {
      if (r.fallen) { move(s, r, r.face); break; }
      const ahead = r.face > 0 ? STARS.find((x) => x > r.pos) : [...STARS].reverse().find((x) => x < r.pos);
      if (ahead == null) { ev(s, { t: "noStar", m: c.m }); break; }
      move(s, r, ahead - r.pos); break;
    }
    case "fall": fallDown(s, r); break;
    case "turn": r.face = -r.face; ev(s, { t: "turn", m: c.m }); break;
    case "recover": r.fallen = false; r.face = 1; ev(s, { t: "recover", m: c.m }); move(s, r, c.n); break;
    case "swerve": {
      move(s, r, r.fallen ? Math.sign(c.n * r.face) : c.n * r.face);
      if (r.done) break;
      const d = (c.dir === "R" ? 1 : -1) * r.face; r.lane += d;
      if (r.lane < 0 || r.lane > 3) { dq(s, r, "oob"); break; }
      ev(s, { t: "swerve", m: c.m, lane: r.lane });
      for (const o of active(s)) if (o !== r && o.lane === r.lane && o.pos === r.pos) { s.stats.collisions++; ev(s, { t: "collide", m: c.m, hit: o.id }); fallDown(s, o); }
      break;
    }
  }
}
function burn(s) { s.burned.push(...s.deck.splice(0, 3)); }
function flip(s, rng) {
  if (!s.deck.length) {
    s.stats.reshuffles++;
    const fold = FOLDS.find((f) => f > s.back); if (fold != null) s.back = fold;
    for (const r of active(s)) if (r.pos < s.back) dq(s, r, "oob");
    s.deck = shuffle([...s.discard, ...s.burned], rng); s.discard = []; s.burned = [];
    ev(s, { t: "reshuffle", back: s.back });
    if (endCheck(s)) return;
    burn(s);
    if (!s.deck.length) { for (const r of active(s)) dq(s, r, "oob"); endCheck(s); return; }
  }
  const c = s.deck.shift(); s.discard.push(c); s.flipped.push(c);
  ev(s, { t: "flip", card: c });
  resolve(s, c);
  endCheck(s);
}
function endCheck(s) {
  if (active(s).length > 1) return false;
  for (const r of active(s)) { s.podium.push({ m: r.id, how: "last" }); r.done = "last"; }
  // Order: finishers in finishing order fill places from 1st; DQs fill from the bottom.
  const fin = s.podium.filter((x) => x.how === "finish"), dqs = s.podium.filter((x) => x.how === "dq"), last = s.podium.filter((x) => x.how === "last");
  const places = [...fin, ...last, ...dqs.reverse()].map((x) => x.m);
  s.result = places;
  payout(s);
  return true;
}
export function sideAnswer(s, places) {
  const st = s.stats, r = s.runners;
  switch (s.sideBet) {
    case 0: return st.dq >= 1; case 1: return st.dq >= 2; case 2: return st.oob >= 1; case 3: return st.ko >= 1; case 4: return st.collisions >= 1;
    case 5: return st.reshuffles >= 1; case 6: return st.backwardFinish; case 7: return r.every((x) => x.everFell); case 8: return r[places[0]].everFell;
    case 9: return st.flips > 20; case 10: return places.indexOf(0) <= 1; // the mascot that started in lane 1
    case 11: return st.finishFallen;
  }
  return false;
}
function payout(s) {
  const places = s.result, yes = sideAnswer(s, places), pays = [];
  s.players.forEach((p, pi) => {
    let total = 0; const lines = [];
    for (const t of p.tickets) {
      let v;
      if (t.kind === "mascot") { const at = places.indexOf(t.m); v = at < 3 ? MASCOT_TIERS[t.tier][t.side][at] : 0; }
      else v = SIDE_TIERS[t.tier][t.side][t.yes === yes ? 0 : 1];
      if (t.double) v *= 2;
      total += v; lines.push({ t, v });
    }
    p.money = Math.max(0, p.money + total);
    pays.push({ pi, total, lines });
  });
  s.payouts = { places, yes, pays };
  s.phase = "payout"; ev(s, { t: "payout", places, yes });
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id), p = s.players[pi];
  if (!p) fail("You are not at this table.");
  const host = s.host === id, n = s.players.length, inLobby = s.phase === "lobby" || s.phase === "over";
  switch (a?.type) {
    case "addBot": {
      if (!host) fail("Only the host can add bots.");
      if (!inLobby) fail("Add bots between games.");
      if (n >= 8) fail("The table is full (8 players).");
      if (a.level !== "normal" && a.level !== "hard") fail("Choose a Normal or Hard bot.");
      const name = BOT_NAMES.find((b) => !s.players.some((x) => x.name.toLowerCase() === b.toLowerCase())) ?? `Bot ${n + 1}`;
      s.players.push(newPlayer("bot-" + Math.floor(rng() * 1e12).toString(36) + n, name, n, a.level));
      return;
    }
    case "removeBot": {
      if (!host) fail("Only the host can remove bots.");
      if (!inLobby) fail("Remove bots between games.");
      if (!s.players[Number(a.seat)]?.bot) fail("Pick a bot to remove.");
      s.players.splice(Number(a.seat), 1);
      s.players.forEach((q, k) => { q.color = SEATS[k % SEATS.length]; });
      return;
    }
    case "start": if (!host) fail("Only the host can start."); if (!["lobby", "over"].includes(s.phase)) fail("A game is running."); return startGame(s, rng);
    case "draft": {
      if (s.phase !== "draft") fail("Not drafting now.");
      if (s.draft.order[0] !== pi) fail("Wait for your turn to draft.");
      const st = s.stacks[Number(a.stack)]; if (!st?.tiers.length) fail("That stack is empty.");
      if (st.kind === "mascot" && p.tickets.some((t) => t.kind === "mascot" && t.m === st.m) && false) fail("");
      const side = a.side === "risky" ? "risky" : "safe";
      const t = { kind: st.kind, m: st.m, yes: st.yes, tier: st.tiers.shift(), side };
      p.tickets.push(t); s.draft.order.shift(); ev(s, { t: "drafted", by: pi, ticket: t });
      if (!s.draft.order.length) { s.phase = s.race === 3 ? "double" : "submit"; ev(s, { t: "phase", phase: s.phase }); }
      return;
    }
    case "double": {
      if (s.phase !== "double") fail("Not now.");
      const k = Number(a.ticket); if (!p.tickets[k]) fail("Choose one of your tickets.");
      if (p.tickets.some((t) => t.double)) fail("You already chose.");
      p.tickets[k].double = true; ev(s, { t: "doubled", by: pi });
      if (s.players.every((q) => q.tickets.some((t) => t.double))) { s.phase = "submit"; ev(s, { t: "phase", phase: "submit" }); }
      return;
    }
    case "submit": {
      if (s.phase !== "submit") fail("Not now.");
      if (p.submitted) fail("You already added your card(s).");
      const ids = [].concat(a.cards ?? a.card).map(String), need = addEach(n);
      if (ids.length !== need || new Set(ids).size !== need) fail(`Choose ${need} card${need > 1 ? "s" : ""} from your hand.`);
      const picked = ids.map((cid) => p.hand.find((c) => c.id === cid)); if (picked.some((c) => !c)) fail("Choose cards from your hand.");
      p.hand = p.hand.filter((c) => !ids.includes(c.id)); p.submitted = picked; ev(s, { t: "submitted", by: pi });
      if (s.players.every((q) => q.submitted)) {
        s.deck = shuffle([...s.raceDeck, ...s.players.flatMap((q) => q.submitted)], rng); s.raceDeck = [];
        burn(s); s.phase = "race"; ev(s, { t: "go", size: s.deck.length + 3 });
      }
      return;
    }
    case "flipTicket": {
      if (!["draft", "double", "submit"].includes(s.phase)) fail("Tickets are locked once the race starts.");
      if (p.submitted) fail("Your tickets are locked once your secret card is in.");
      const t = p.tickets[Number(a.ticket)]; if (!t) fail("Choose one of your tickets.");
      t.side = t.side === "safe" ? "risky" : "safe"; ev(s, { t: "flipTicket", by: pi, ticket: t }); return;
    }
    case "cheer": {
      if (s.phase !== "race") fail("Cheer while the race is running.");
      const k = Number(a.m); if (!(k >= 0 && k < 4)) fail("Cheer for one of the racers.");
      s.cheers[k]++; ev(s, { t: "cheer", by: pi, m: k }); return;
    }
    case "congrats": if (s.phase !== "over") fail("Not now."); ev(s, { t: "congrats", by: pi }); return;
    case "flip": if (s.phase !== "race") fail("No race is running."); return flip(s, rng);
    case "next": {
      if (s.phase !== "payout") fail("Nothing to continue.");
      if (s.race >= 3) { s.phase = "over"; ev(s, { t: "over" }); return; }
      // Shuffle the race deck and deal back to the players.
      const all = shuffle([...s.deck, ...s.discard, ...s.burned], rng); s.deck = []; s.discard = []; s.burned = [];
      for (const q of s.players) q.hand.push(...all.splice(0, addEach(n)));
      s.raceDeck = all; s.firstDrafter = (s.firstDrafter + 1) % n;
      return newRace(s, rng);
    }
  }
  fail("Unknown action.");
}

export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id);
  return {
    code: s.code, phase: s.phase, you, isHost: s.host === id, mascots: s.mascots, race: s.race, track: TRACK, start: START, sections: SECTIONS, folds: FOLDS, stars: STARS,
    mascotTiers: MASCOT_TIERS, sideTiers: SIDE_TIERS, sideBets: SIDE_BETS, sideBet: s.sideBet, stacks: s.stacks, draft: s.draft,
    raceDeck: s.phase === "draft" || s.phase === "submit" || s.phase === "double" ? s.raceDeck : null, deckLeft: s.deck.length, burned: s.burned.length,
    flipped: s.flipped.slice(-12), runners: s.runners, podium: s.podium, back: s.back, payouts: s.payouts, stats: s.stats, cheers: s.cheers ?? [0, 0, 0, 0], prev: s.prev ?? null, seq: s.seq, events: s.events,
    players: s.players.map((p, i) => ({ name: p.name, color: p.color, bot: p.bot ?? null, online: !!p.bot || online.includes(p.id), host: p.id === s.host, money: p.money, tickets: p.tickets, submitted: !!p.submitted,
      hand: i === you ? p.hand : null, handCount: p.hand.length })),
  };
}

// Party stats: the meeting is won on money, as the final standings screen ranks it; ties share a place.
export function result(s) {
  if (s.phase !== "over") return null;
  return { kind: "versus", mode: null, sides: s.players.map((p) => ({ players: [p.id], place: 1 + s.players.filter((q) => q.money > p.money).length })), scores: Object.fromEntries(s.players.map((p) => [p.id, p.money])) };
}
