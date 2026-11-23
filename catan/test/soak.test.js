// Random play through every option combination. Answers to prompts come from `view.legal`, so any rejected
// prompt answer is an engine bug; the invariants below must hold after every action.
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, apply, view, PROGRESS } from "../src/engine.js";

const CARDS = ["brick", "lumber", "wool", "grain", "ore", "paper", "cloth", "coin"], RES = CARDS.slice(0, 5), TRACKS = ["trade", "politics", "science"];
const lcg = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const cardTotals = (s) => CARDS.map((c) => s.bank[c] + s.players.reduce((n, p) => n + p.hand[c], 0));

function invariants(s, start, label, step) {
  assert.deepEqual(cardTotals(s), start, `${label}: cards are conserved between the bank and the hands`);
  for (const v of Object.keys(s.knights)) assert.ok(!s.buildings[v], `${label}: a knight shares an intersection with a building`);
  const count = (seat, fn) => fn.filter((x) => x.owner === seat).length;
  s.players.forEach((p, i) => {
    assert.ok(count(i, Object.values(s.buildings).filter((b) => b.type === "settlement")) <= 5, `${label}: settlements`);
    assert.ok(count(i, Object.values(s.buildings).filter((b) => b.type === "city")) <= 4, `${label}: cities`);
    assert.ok(count(i, Object.values(s.roads).filter((r) => r.kind === "road")) <= 15, `${label}: roads`);
    assert.ok(count(i, Object.values(s.roads).filter((r) => r.kind === "ship")) <= 15, `${label}: ships`);
    for (const l of [1, 2, 3]) assert.ok(count(i, Object.values(s.knights).filter((k) => k.level === l)) <= 2, `${label}: knights`);
    assert.ok(Object.values(p.hand).every((n) => n >= 0), `${label}: negative hand`);
    assert.ok(p.progress.every((c) => !PROGRESS[c].vp));
    if (i !== step % s.players.length || s.phase === "over") return;
    const seen = view(s, s.players[(i + 1) % s.players.length].id).players[i];
    assert.ok(seen.hand === null && seen.dev === null && seen.progress === null, `${label}: private data leaked`);
  });
  for (const t of TRACKS) assert.equal(Object.values(s.buildings).filter((b) => b.metropolis === t).length, s.metropolis[t] == null ? 0 : 1, `${label}: one metropolis per track`);
  if (s.phase !== "over") assert.ok(view(s, "nobody").waiting.length > 0, `${label}: nobody to act`);
}

function choose(v, seat, r) {
  const pick = (a) => a[Math.floor(r() * a.length)], L = v.legal, me = v.players[seat], flat = Object.entries(me.hand).flatMap(([k, n]) => Array(n).fill(k)).sort(() => r() - 0.5);
  const foe = pick(v.players.filter((p) => p.seat !== seat)).seat;
  switch (v.phase) {
    case "setup": {
      if (L.settlement) return { type: "build", kind: "settlement", at: pick(L.settlement) };
      const kind = L.ship.length && r() < 0.3 ? "ship" : "road";
      return { type: "build", kind, at: pick(L[kind]) };
    }
    case "roll": return me.progress?.includes("alchemist") && r() < 0.5 ? { type: "playProgress", card: "alchemist", dice: [1 + Math.floor(r() * 6), 1 + Math.floor(r() * 6)] } : { type: "roll" };
    case "discard": return { type: "discard", cards: flat.slice(0, v.prompt.need[seat]) };
    case "give": return { type: "give", cards: flat.slice(0, v.prompt.need[seat]) };
    case "robber": { const piece = pick(Object.keys(L.robber)), h = pick(L.robber[piece]); return { type: "moveRobber", piece, hex: h.hex }; }
    case "stealAim": return { type: "stealAim", victim: pick(L.stealAim) };
    case "stealPick": return { type: "stealPick", slot: pick(L.stealPick) };
    case "pick": { const stock = RES.flatMap((k) => Array(Math.min(2, v.bank[k])).fill(k)).sort(() => r() - 0.5); return { type: "pick", cards: stock.slice(0, v.prompt.need[seat]) }; }
    case "pillage": return { type: "pillage", at: pick(L.pillage) };
    case "defender": return { type: "drawProgress", track: pick(TRACKS.filter((t) => v.progressDecks[t])) };
    case "progressDiscard": return { type: "discardProgress", card: pick(me.progress) };
    case "displaced": case "deserterPlace": return { type: "placeKnight", to: pick(L.placeKnight) };
    case "deserterRemove": return { type: "removeKnight", at: pick(L.removeKnight) };
    case "spy": return { type: "take", card: pick(v.prompt.cards) };
    case "masterMerchant": return { type: "take", cards: Object.entries(v.prompt.hand).flatMap(([k, n]) => Array(n).fill(k)).slice(0, 2) };
    case "harbor": { const give = RES.find((k) => me.hand[k]), left = v.players.filter((p) => p.seat !== seat && !v.prompt.done.includes(p.seat)); return give && left.length ? { type: "harborGive", target: left[0].seat, resource: give } : { type: "harborDone" }; }
    case "harborReply": return { type: "harborReply", commodity: ["paper", "cloth", "coin"].find((k) => me.hand[k]) };
    case "special": case "main": {
      const c = [];
      for (const k of ["city", "settlement", "knight", "wall", "road", "ship"]) if (L[k]?.length && (v.afford[k] || (v.phase === "main" && (v.turn.free.any || v.turn.free[k])))) c.push({ type: "build", kind: k, at: pick(L[k]) });
      if (v.opts.ck) {
        for (const t of TRACKS) c.push({ type: "improve", track: t, city: L.metropolisCities[0] });
        if (L.activate.length && v.afford.activate) c.push({ type: "activate", at: pick(L.activate) });
        if (L.promote.length && (v.afford.promote || v.turn.freePromote)) c.push({ type: "promote", at: pick(L.promote) });
      } else if (v.afford.dev && v.devDeck) c.push({ type: "buyDev" });
      if (v.phase === "special") return c.length && r() < 0.7 ? pick(c) : { type: "pass" };
      for (const [from, m] of Object.entries(L.moveKnight ?? {})) for (const to of [...m.move.slice(0, 1), ...m.displace]) c.push({ type: "moveKnight", from: Number(from), to });
      for (const at of L.chase ?? []) c.push({ type: "chase", at });
      for (const [from, to] of Object.entries(L.moveShip ?? {})) if (r() < 0.3) c.push({ type: "moveShip", from: Number(from), to: pick(to) });
      const dev = me.dev.find((d) => d.playable);
      if (dev && !v.turn.devPlayed) c.push({ type: "playDev", card: dev.type, resources: [pick(RES), pick(RES)], resource: pick(RES) });
      for (const card of me.progress) if (card !== "alchemist") c.push({ type: "playProgress", card, target: foe, track: pick(TRACKS), at: pick([...(L.city ?? []), ...Object.keys(v.board.knights).map(Number), 0]), edge: Number(pick(Object.keys(v.board.roads))), hex: Math.floor(r() * v.board.numbers.length), hexes: [Math.floor(r() * v.board.numbers.length), Math.floor(r() * v.board.numbers.length)], item: pick(CARDS), resource: pick(RES), commodity: pick(["paper", "cloth", "coin"]), city: L.metropolisCities?.[0] });
      for (const k of v.opts.ck ? CARDS : RES) if (me.hand[k] >= me.rates[k] + 1) c.push({ type: "bankTrade", give: k, want: pick(RES.filter((x) => x !== k)) });
      return c.length && r() < 0.85 ? pick(c) : { type: "endTurn" };
    }
    default: throw Error("no bot move for phase " + v.phase);
  }
}

for (const seafarers of [false, true]) for (const ck of [false, true]) for (const players56 of [false, true]) {
  test(`random play holds every invariant: seafarers=${seafarers} ck=${ck} players56=${players56}`, () => {
    const n = players56 ? 5 + (ck ? 1 : 0) : 3 + (seafarers ? 1 : 0), r = lcg(99 + n);
    let s = createGame({ players: Array.from({ length: n }, (_, i) => ({ id: "p" + i, name: "P" + i, color: "#" + i })), opts: { seafarers, ck, players56, target: 8 }, seed: 1000 + n });
    const start = cardTotals(s), phases = new Set();
    let guesses = 0;
    for (let step = 0; step < 1200 && s.phase !== "over"; step++) {
      const seat = view(s, "nobody").waiting[0], v = view(s, "p" + seat), a = choose(v, seat, r);
      phases.add(v.phase);
      try { s = apply(s, "p" + seat, a).state; }
      catch (e) {
        // Main-phase guesses (card parameters, unaffordable improvements) may be refused; prompt answers may not.
        assert.ok(["main", "special"].includes(v.phase), `${v.phase} answer ${JSON.stringify(a)} refused: ${e.message}`);
        if (++guesses % 3 === 0) s = apply(s, "p" + seat, { type: v.phase === "main" ? "endTurn" : "pass" }).state;
        continue;
      }
      invariants(s, start, `${a.type} at step ${step}`, step);
      if (step % 20 === 0) assert.deepEqual(JSON.parse(JSON.stringify(s)), s, "state stays plain JSON");
    }
    assert.ok(s.turnNo > 20, "the game progressed");
    assert.ok(phases.has("main") && phases.has("roll"));
  });
}
