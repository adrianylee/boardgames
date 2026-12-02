// Faraway — authoritative rules engine. Pure functions over plain JSON; the worker persists and broadcasts.
import { CARDS, SPIRITS, COLORS, WONDERS, isRegion } from "../public/cards.js";

const SEATS = ["#e0703a", "#3b82c4", "#3f9a5a", "#c8a227", "#9b5fc0", "#d4507a", "#4aa8a0"];
export const ROUNDS = 8;
// The final reveal flips one position for everyone at a time: 8 Regions from the right, then all Sanctuaries.
export const REVEAL_STEPS = ROUNDS + 1;
export const column = (st) => (st.at == null ? ROUNDS : ROUNDS - 1 - st.at);
const fail = (m) => { throw Error(m); };
const card = (id) => CARDS[id];

export function shuffle(list, rng = Math.random) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 120) s.events.splice(0, s.events.length - 120); };
const newPlayer = (id, name, n, bot = null) => ({ id, name, color: SEATS[n], ...(bot && { bot }), hand: [], played: [], sanct: [], under: {}, choice: null, offer: [], kept: null, score: null });
export const maxPlayers = (opts) => (opts.below ? 7 : 6);

// A Meteor shares its duration with a base Region but counts as the higher of the two.
export const rank = (id) => card(id).n * 2 + (card(id).meteor ? 1 : 0);

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", opts: { below: false, stars: false, veil: false, advanced: false }, players: [newPlayer(id, name, 0)],
    deck: [], market: [], sdeck: [], vdeck: [], spirits: [], vbase: {}, round: 0, order: [], turn: 0, summary: null, winners: null, seq: 0, events: [] };
}
const BOT_NAMES = ["Ada", "Bram", "Cleo", "Dov", "Esme", "Finn", "Gus", "Hana", "Ivo", "Juno"];
export function join(s, name, id) {
  if (s.phase !== "lobby") fail("This game has already started.");
  if (s.players.length >= maxPlayers(s.opts)) fail(`This table is full (${maxPlayers(s.opts)} players).`);
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken at this table.");
  s.players.push(newPlayer(id, name, s.players.length));
}

// ---------- counting what a player shows ----------
// A unit is one card in front of a player: a Region (with any Spirit tucked under it) or a Sanctuary.
export function units(p, { regions = p.played.map((_, i) => i), sanct = p.sanct } = {}) {
  return [...regions.map((i) => ({ id: p.played[i], spirit: p.under[i] ?? null })), ...sanct.map((id) => ({ id, spirit: null }))];
}
const has = (u, key) => (card(u.id).w?.[key] ?? 0) + (u.spirit ? card(u.spirit).w?.[key] ?? 0 : 0);
const flag = (u, key) => (card(u.id)[key] ? 1 : 0) + (u.spirit && card(u.spirit)[key] ? 1 : 0);
export function count(key, us) {
  const sum = (fn) => us.reduce((a, u) => a + fn(u), 0);
  if (WONDERS.includes(key)) return sum((u) => has(u, key));
  if (key === "clue" || key === "night") return sum((u) => flag(u, key));
  if (key === "colorSet") return Math.min(...COLORS.map((c) => count(c, us)));
  if (key === "wonderSet") return Math.min(...WONDERS.map((w) => count(w, us)));
  if (key === "noRes") return us.filter((u) => WONDERS.every((w) => !has(u, w))).length;
  if (key === "spirit") return us.filter((u) => u.spirit).length;
  if (key === "short") return us.filter((u) => isRegion(u.id) && card(u.id).n < 20).length;
  return us.filter((u) => card(u.id).b === key).length;
}
export function fame(f, us) {
  if (!f) return 0;
  const per = f.per ? [].concat(f.per).reduce((a, k) => a + count(k, us), 0) : 0;
  return (f.flat ?? 0) + per * (f.pts ?? 0);
}
const meets = (q, us) => Object.entries(q ?? {}).every(([k, n]) => k === "destroy" || count(k, us) >= n);
const clues = (p) => count("clue", units(p));

// ---------- end-game scoring ----------
// Regions flip back one by one from the last played; each sees the Regions to its right, Meteor-lit Regions and every Sanctuary.
export function score(p) {
  const lit = new Set(), meteorUnits = p.played.filter((id) => card(id).meteor).map((id) => card(id).n % 10);
  p.played.forEach((id, i) => { if (card(id).meteor || meteorUnits.includes(card(id).n % 10)) lit.add(i); });
  const n = p.played.length;
  // A Starry Skies quest may destroy Sanctuaries, so search every choice and keep the best total.
  function from(i, sanct) {
    if (i < 0) {
      const us = units(p, { regions: [...Array(n).keys()], sanct });
      const steps = sanct.map((id) => ({ id, pts: fame(card(id).f, us), ok: true }));
      return { total: steps.reduce((a, x) => a + x.pts, 0), steps, kept: sanct };
    }
    const regions = [...Array(n).keys()].filter((k) => k >= i || lit.has(k));
    const us = units(p, { regions, sanct }), c = card(p.played[i]), sp = p.under[i];
    const spirit = sp ? fame(card(sp).f, us) : 0;
    const base = (pts, ok, destroyed = []) => {
      const rest = from(i - 1, sanct.filter((x) => !destroyed.includes(x)));
      const step = { id: p.played[i], at: i, pts, ok, spirit: sp ?? null, spiritPts: spirit, destroyed, lit: lit.has(i) };
      return { total: rest.total + pts + spirit, steps: [step, ...rest.steps], kept: rest.kept };
    };
    const ok = meets(c.q, us), pts = ok ? fame(c.f, us) : 0, k = c.q?.destroy ?? 0;
    if (!k || !ok || !pts) return base(pts, ok && !k);
    let best = base(0, false);
    for (const combo of combos(sanct, k)) { const r = base(pts, true, combo); if (r.total > best.total) best = r; }
    return best;
  }
  const r = from(n - 1, p.sanct);
  return { total: r.total, steps: r.steps, destroyed: p.sanct.filter((x) => !r.kept.includes(x)), tiebreak: p.played.reduce((a, id) => a + card(id).n, 0) };
}
function combos(list, k) {
  if (!k) return [[]];
  return list.flatMap((x, i) => combos(list.slice(i + 1), k - 1).map((c) => [x, ...c]));
}

// ---------- Beyond the Veil ----------
const condCount = (p, sp) => count(card(sp).cond.key, units(p));
// You may claim a Spirit only once you meet its condition with a card played since it was revealed.
export function canClaim(s, p, sp) {
  if (!s.spirits.includes(sp)) return false;
  const now = condCount(p, sp);
  return now >= card(sp).cond.n && now > (s.vbase[sp]?.[p.id] ?? 0);
}
function revealSpirits(s) {
  while (s.spirits.length < 2 && s.vdeck.length) {
    const sp = s.vdeck.shift();
    s.spirits.push(sp);
    s.vbase[sp] = Object.fromEntries(s.players.map((p) => [p.id, condCount(p, sp)]));
  }
}

// ---------- flow ----------
function revealMarket(s) {
  s.market = s.deck.splice(0, s.players.length + 1);
  ev(s, { t: "market", round: s.round + 1, cards: s.market });
}
const drafting = (s) => s.round < ROUNDS;
const cur = (s) => s.players[s.order[s.turn]];
// What the drafting player still has to do this turn, in order: take a Region, keep a Sanctuary, maybe claim a Spirit.
export function pending(s, p) {
  if (s.phase !== "draft" || cur(s) !== p) return null;
  if (drafting(s) && p.hand.length < 3 && s.market.length) return "region";
  if (p.offer.length) return "sanct";
  if (s.opts.veil && !p.vdone && s.spirits.some((sp) => canClaim(s, p, sp))) return "spirit";
  return null;
}
function advance(s) {
  while (s.phase === "draft" && !pending(s, cur(s))) {
    cur(s).vdone = false;
    if (++s.turn < s.order.length) continue;
    s.market = [];
    if (s.round === ROUNDS) return finish(s);
    if (s.opts.veil) revealSpirits(s);
    if (drafting(s) && s.round + 1 < ROUNDS) revealMarket(s);
    s.round++; s.phase = "choose";
    ev(s, { t: "round", round: s.round });
  }
}
function reveal(s) {
  const plays = s.players.map((p, i) => {
    const id = p.choice, prev = p.played.at(-1);
    p.hand.splice(p.hand.indexOf(id), 1);
    p.played.push(id); p.choice = null;
    const found = prev != null && rank(id) > rank(prev) ? Math.min(1 + clues(p), s.sdeck.length) : 0;
    return { by: i, id, found };
  });
  for (const pl of [...plays].sort((a, b) => rank(a.id) - rank(b.id))) s.players[pl.by].offer = s.sdeck.splice(0, pl.found);
  s.order = plays.map((pl) => pl.by).sort((a, b) => rank(s.players[a].played.at(-1)) - rank(s.players[b].played.at(-1)));
  s.turn = 0; s.phase = "draft";
  ev(s, { t: "reveal", round: s.round, plays });
  advance(s);
}
function finish(s) {
  const results = s.players.map((p) => { const r = score(p); p.score = r.total; return r; });
  const best = Math.max(...results.map((r) => r.total));
  const low = Math.min(...results.filter((r) => r.total === best).map((r) => r.tiebreak));
  s.winners = results.map((r, i) => (r.total === best && r.tiebreak === low ? i : -1)).filter((i) => i >= 0);
  s.summary = { players: results.map((r) => ({ ...r, lit: r.steps.filter((x) => x.lit).map((x) => x.at) })) };
  s.reveal = { step: 0, ready: [] };
  s.phase = "over";
  ev(s, { t: "scored" });
}

export function waitingOn(s) {
  if (s.phase === "keep") return s.players.filter((p) => !p.kept).map((p) => p.id);
  if (s.phase === "choose") return s.players.filter((p) => !p.choice).map((p) => p.id);
  if (s.phase === "draft") return [cur(s).id];
  if (revealing(s)) return s.players.filter((p) => !s.reveal.ready.includes(p.id)).map((p) => p.id);
  return [];
}
const revealing = (s) => s.phase === "over" && s.reveal.step < REVEAL_STEPS;
// The next tile flips once everyone still connected has pressed ready; a player who leaves is not waited on.
export function settleReveal(s, online) {
  const here = s.players.filter((p) => online.includes(p.id));
  if (!revealing(s) || !here.length || !here.every((p) => s.reveal.ready.includes(p.id))) return false;
  s.reveal = { step: s.reveal.step + 1, ready: [] };
  ev(s, { t: "step", step: s.reveal.step });
  return true;
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id), p = s.players[pi];
  if (!p) fail("You are not seated at this table.");
  switch (a?.type) {
    case "opts": {
      if (s.host !== id || s.phase !== "lobby") fail("Only the host can change the setup.");
      for (const k of Object.keys(s.opts)) if (typeof a.opts?.[k] === "boolean") s.opts[k] = a.opts[k];
      if (s.players.length > maxPlayers(s.opts)) s.opts.below = true;
      return;
    }
    case "addBot": {
      if (s.host !== id || s.phase !== "lobby") fail("Only the host can add bots in the lobby.");
      if (a.level !== "normal" && a.level !== "hard") fail("Choose a Normal or Hard bot.");
      if (s.players.length >= maxPlayers(s.opts)) fail(`This table is full (${maxPlayers(s.opts)} players).`);
      const taken = (n) => s.players.some((q) => q.name.toLowerCase() === n.toLowerCase());
      const base = BOT_NAMES.map((n) => `Bot ${n}`).find((n) => !taken(n)) ?? "Bot";
      let name = base;
      for (let k = 2; taken(name); k++) name = `${base} ${k}`;
      s.players.push(newPlayer(`bot-${Math.floor(rng() * 36 ** 8).toString(36).padStart(8, "0")}`, name, s.players.length, a.level));
      return;
    }
    case "removeBot": {
      if (s.host !== id || s.phase !== "lobby") fail("Only the host can remove bots in the lobby.");
      const at = s.players.findIndex((q) => q.id === a.id && q.bot);
      if (at < 0) fail("That bot is not at this table.");
      s.players.splice(at, 1);
      s.players.forEach((q, i) => { q.color = SEATS[i]; });
      return;
    }
    case "start": {
      if (s.host !== id) fail("Only the host can start.");
      if (s.phase !== "lobby") fail("The game has already started.");
      if (s.players.length < 2) fail("Faraway needs at least 2 players.");
      const sets = new Set(["base", s.opts.below && "below", s.opts.stars && "stars"]);
      const all = Object.values(CARDS).filter((c) => sets.has(c.set));
      s.deck = shuffle(all.filter((c) => isRegion(c.id)).map((c) => c.id), rng);
      s.sdeck = shuffle(all.filter((c) => c.id[0] === "s").map((c) => c.id), rng);
      s.vdeck = s.opts.veil ? shuffle(SPIRITS.map((c) => c.id), rng) : [];
      s.spirits = []; s.vbase = {}; s.round = 1; s.summary = null; s.winners = null;
      for (const q of s.players) Object.assign(q, { hand: s.deck.splice(0, s.opts.advanced ? 5 : 3), played: [], sanct: [], under: {}, choice: null, offer: [], kept: null, score: null });
      if (s.opts.veil) revealSpirits(s);
      ev(s, { t: "start", opts: { ...s.opts } });
      if (s.opts.advanced) { s.phase = "keep"; return; }
      revealMarket(s); s.phase = "choose";
      ev(s, { t: "round", round: 1 });
      return;
    }
    case "keep": {
      if (s.phase !== "keep") fail("Nothing to keep right now.");
      const keep = [...new Set(a.cards ?? [])];
      if (keep.length !== 3 || !keep.every((c) => p.hand.includes(c))) fail("Keep exactly three of your five Regions.");
      p.kept = keep;
      if (s.players.some((q) => !q.kept)) return;
      for (const q of s.players) { s.deck.push(...q.hand.filter((c) => !q.kept.includes(c))); q.hand = q.kept; q.kept = null; }
      shuffle(s.deck, rng);
      revealMarket(s); s.phase = "choose";
      ev(s, { t: "round", round: 1 });
      return;
    }
    case "choose": {
      if (s.phase !== "choose") fail("You cannot explore right now.");
      if (!p.hand.includes(a.card)) fail("Choose a Region from your hand.");
      p.choice = a.card;
      ev(s, { t: "ready", by: pi });
      if (s.players.every((q) => q.choice)) reveal(s);
      return;
    }
    case "unchoose": {
      if (s.phase !== "choose") fail("The Regions are already revealed.");
      p.choice = null;
      return;
    }
    case "take": {
      if (pending(s, p) !== "region") fail("You cannot take a Region now.");
      const i = s.market.indexOf(a.card);
      if (i < 0) fail("That Region is not on offer.");
      s.market.splice(i, 1); p.hand.push(a.card);
      ev(s, { t: "take", by: pi, id: a.card });
      return advance(s);
    }
    case "sanct": {
      if (pending(s, p) !== "sanct") fail("You cannot keep a Sanctuary now.");
      if (!p.offer.includes(a.card)) fail("Keep one of the Sanctuaries you found.");
      p.sanct.push(a.card);
      s.sdeck.push(...p.offer.filter((c) => c !== a.card));
      ev(s, { t: "sanct", by: pi, id: a.card, of: p.offer.length });
      p.offer = [];
      return advance(s);
    }
    case "spirit": {
      if (pending(s, p) !== "spirit") fail("You cannot claim a Spirit now.");
      p.vdone = true;
      if (a.card != null) {
        if (!canClaim(s, p, a.card)) fail("You do not meet that Spirit's condition.");
        const at = p.played.length - 1;
        p.under[at] = a.card;
        s.spirits = s.spirits.filter((x) => x !== a.card);
        ev(s, { t: "spirit", by: pi, id: a.card, at });
      }
      return advance(s);
    }
    case "ready": {
      if (!revealing(s)) fail("The reveal is finished.");
      if (!s.reveal.ready.includes(id)) s.reveal.ready.push(id);
      return;
    }
    case "rematch": {
      if (s.phase !== "over") fail("The game is not over.");
      if (revealing(s)) fail("Finish the reveal first.");
      if (s.host !== id) fail("Only the host can set up a new game.");
      s.players = s.players.map((q, i) => newPlayer(q.id, q.name, i, q.bot ?? null));
      Object.assign(s, { phase: "lobby", deck: [], market: [], sdeck: [], vdeck: [], spirits: [], vbase: {}, round: 0, order: [], turn: 0, summary: null, winners: null, reveal: null });
      ev(s, { t: "lobby" });
      return;
    }
    default: fail("Unknown action.");
  }
}

// What one seat may see: its own hand and offer, everyone's tableau, the market and the top Spirit.
export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), hidden = revealing(s), over = s.phase === "over" && !hidden;
  const players = s.players.map((p, i) => {
    const mine = i === you;
    return { name: p.name, color: p.color, played: p.played, sanct: p.sanct, under: p.under, score: over ? p.score : null,
      hand: mine ? p.hand : null, handCount: p.hand.length, choice: mine ? p.choice : null, ready: !!p.choice || !!p.kept || !!s.reveal?.ready.includes(p.id) || (hidden && !!p.bot), kept: mine ? p.kept : null,
      offer: mine ? p.offer : null, offerCount: p.offer.length, clues: clues(p), online: !!p.bot || online.includes(p.id), host: p.id === s.host, bot: p.bot ?? null };
  });
  const me = s.players[you];
  return { code: s.code, phase: s.phase, opts: s.opts, round: s.round, rounds: ROUNDS, market: s.market, spirits: s.spirits, vtop: s.vdeck[0] ?? null,
    claimable: me && s.opts.veil ? s.spirits.filter((sp) => canClaim(s, me, sp)) : [],
    deckCount: s.deck.length, sdeckCount: s.sdeck.length, order: s.order, turn: s.phase === "draft" ? s.order[s.turn] : -1, pending: me ? pending(s, me) : null,
    reveal: s.reveal ? { step: s.reveal.step, of: REVEAL_STEPS } : null,
    summary: hidden ? { players: s.summary.players.map((r) => ({ lit: r.lit, steps: r.steps.filter((st) => column(st) < s.reveal.step), total: null })) } : s.summary,
    winners: hidden ? null : s.winners, seq: s.seq, events: s.events, players, you, isHost: s.host === id, max: maxPlayers(s.opts) };
}

// Party stats: every player is their own side; the engine's winners (score, then fewest days) share 1st.
export function result(s) {
  if (s.phase !== "over") return null;
  const place = (p, i) => (s.winners.includes(i) ? 1 : Math.max(2, 1 + s.players.filter((q) => q.score > p.score).length));
  return { kind: "versus", mode: null, sides: s.players.map((p, i) => ({ players: [p.id], place: place(p, i) })) };
}
