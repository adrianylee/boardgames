// Voidwake room engine: lobby, seats, bots and the per-seat view. Rules live in ./game.js.
// Interface used by ./worker.js: createRoom, join, leave, act, view, waitingOn, autoMove.
import { SETUPS, BASE_LEADERS, PACK_LEADERS, BASE_LEGACIES, PACK_LEGACIES, PIPS, SUITS, AMBITIONS, MARKERS, WIN_AT, RESOURCES } from "./data.js";
import { fail, rand, shuffle, COUNCIL, openSlots, cityBonus, controller, captiveCount, icons } from "./state.js";
import {
  newGame, draftPick, playCard, doAction, useCard, decide, endTurn, passTurn, actor, arm, declareOptions, leadSuit, leadNumber,
  pipActions, diceLimits, raidOptions, NEW_ACTIONS, draftPicker,
} from "./game.js";
import { botMove } from "./bot.js";

export const MIN_PLAYERS = 2, MAX_PLAYERS = 4;
export const COLORS = ["#e0a43a", "#4fb3d9", "#d9534f", "#8fca5a"];
export const COLOR_NAMES = ["Amber", "Azure", "Crimson", "Verdant"];
const BOT_NAMES = ["Vesper", "Orrin", "Kaya", "Tamsin"];
export const DEFAULT_OPTS = { leaders: "all", legacies: "all", setup: "random", expert: false };

export const seatOf = (s, id) => s.players.findIndex((p) => p.id === id);
const logLine = (s, text) => { s.log.push(text); if (s.log.length > 80) s.log.splice(0, s.log.length - 80); };

export function createRoom(code, name, id, seed = (Math.random() * 2 ** 32) >>> 0) {
  return { code, host: id, rng: seed >>> 0, phase: "lobby", players: [{ id, name, bot: false }], pending: [], opts: { ...DEFAULT_OPTS }, game: null, log: [], seq: 0 };
}

export function join(s, name, id) {
  if (s.phase !== "lobby") fail("This game has already started.");
  if (s.players.length >= MAX_PLAYERS) fail(`The table is full (${MAX_PLAYERS} players).`);
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken at this table.");
  s.players.push({ id, name, bot: false });
}

export function leave(s, id) {
  if (s.phase !== "lobby") return false;
  const humans = s.players.filter((p) => !p.bot);
  if (humans.length < 2) return false;
  s.players = s.players.filter((p) => p.id !== id);
  if (s.host === id) s.host = s.players.find((p) => !p.bot).id;
  return true;
}

function setOpts(s, id, o) {
  if (s.phase !== "lobby") fail("Settings are locked once the game starts.");
  if (id !== s.host) fail("Only the host can change settings.");
  const n = { ...s.opts };
  for (const k of ["leaders", "legacies"]) if (k in o) { if (!["off", "base", "all"].includes(o[k])) fail("Pick off, base or all."); n[k] = o[k]; }
  if ("setup" in o) { if (o.setup !== "random" && !SETUPS.some((x) => x.id === o.setup)) fail("Unknown setup card."); n.setup = o.setup; }
  if ("expert" in o) n.expert = !!o.expert;
  s.opts = n;
}

function start(s, id) {
  if (s.phase !== "lobby") fail("The game has already started.");
  if (id !== s.host) fail("Only the host starts the game.");
  const n = s.players.length;
  if (n < MIN_PLAYERS) fail(`You need at least ${MIN_PLAYERS} players (add a bot to play solo).`);
  let setup = s.opts.setup;
  if (setup !== "random" && SETUPS.find((x) => x.id === setup).players !== n) fail("That setup card is for a different number of players.");
  if (setup === "random") {
    const fits = SETUPS.filter((x) => x.players === n && (s.opts.expert || !x.expert));
    setup = fits[Math.floor(rand(s) * fits.length)].id;
  }
  // Seats are shuffled so turn order is random; the initiative is drawn inside the game.
  const used = new Set(s.players.map((p) => p.color));
  for (const p of s.players) if (p.color === undefined) { let c = 0; while (used.has(c)) c++; used.add(c); p.color = c; }
  s.players = shuffle(s, s.players);
  const pool = {
    leaders: s.opts.leaders === "off" ? [] : s.opts.leaders === "base" ? BASE_LEADERS : [...BASE_LEADERS, ...PACK_LEADERS],
    legacies: s.opts.legacies === "off" ? [] : s.opts.legacies === "base" ? BASE_LEGACIES : [...BASE_LEGACIES, ...PACK_LEGACIES],
  };
  newGame(s, s.players.map((p) => p.name), { leaders: pool.leaders.length > 0, legacies: pool.legacies.length > 0, setup, pool });
  s.phase = "play";
  s.seq++;
}

function rematch(s, id) {
  if (s.phase !== "over") fail("The game isn't over.");
  if (id !== s.host) fail("Only the host can start a rematch.");
  s.phase = "lobby"; s.game = null; s.seq++;
}

export function act(s, id, a) {
  const me = seatOf(s, id);
  if (me < 0) fail("You are not at this table.");
  switch (a?.type) {
    case "opts": return setOpts(s, id, a.opts ?? {});
    case "kick": {
      if (s.phase !== "lobby" || id !== s.host) fail("Only the host can remove players in the lobby.");
      const t = s.players[a.seat];
      if (!t || t.id === id) fail("Pick another player.");
      s.players.splice(a.seat, 1); return;
    }
    case "addBot": {
      if (s.phase !== "lobby" || id !== s.host) fail("Only the host can add bots in the lobby.");
      if (s.players.length >= MAX_PLAYERS) fail("The table is full.");
      const name = BOT_NAMES.find((x) => !s.players.some((p) => p.name === x)) ?? `Bot ${s.players.length + 1}`;
      s.players.push({ id: `bot-${s.seq}-${Math.floor(rand(s) * 1e9)}`, name, bot: true });
      return;
    }
    case "start": return start(s, id);
    case "rematch": return rematch(s, id);
  }
  if (s.phase !== "play" || !s.game) fail("The game isn't running.");
  const g = s.game, p = me;
  const before = g.logs.length;
  switch (a?.type) {
    case "pick": draftPick(s, g, p, a.card); break;
    case "play": playCard(s, g, p, a); break;
    case "pass": passTurn(s, g, p); break;
    case "act": doAction(s, g, p, a); break;
    case "arm": arm(g, p, a.src); break;
    case "use": useCard(s, g, p, a); break;
    case "choose": decide(s, g, p, a); break;
    case "arrange": arrange(g, p, a.res); break;
    case "end": endTurn(s, g, p); break;
    default: fail("Unknown action.");
  }
  autoEnd(s, g);
  if (g.phase === "over") s.phase = "over";
  s.seq++;
}

// A turn with no pips, no prelude and no bonus left ends by itself.
function autoEnd(s, g) {
  for (let i = 0; i < 4; i++) {
    const T = g.turn;
    if (!T || T.stage !== "act" || g.stack.length) return;
    const bonus = Object.values(T.bonus ?? {}).some((v) => v > 0);
    if (T.pips > 0 || T.prelude || bonus) return;
    endTurn(s, g, T.p);
  }
}

function arrange(g, p, list) {
  const P = g.players[p];
  if (actor(g) !== p) fail("Rearrange on your own turn.");
  const now = P.res.filter(Boolean).sort().join(), want = (list ?? []).filter(Boolean);
  if (want.slice().sort().join() !== now || want.length > openSlots(P)) fail("Rearrange only what you hold.");
  P.res = [...(list ?? []).slice(0, openSlots(P)).map((x) => x || null)];
  while (P.res.length < 6) P.res.push(null);
}

// Party stats: every seat (bots included) is its own side, placed by renown; the engine's winner (initiative breaks a
// tie for most renown) is alone in 1st.
export function result(s) {
  const r = s.phase === "over" && s.game?.result;
  if (!r) return null;
  const place = (i) => (i === r.winner ? 1 : Math.max(2, 1 + r.renown.filter((x) => x > r.renown[i]).length));
  return { kind: "versus", mode: null, sides: s.players.map((p, i) => ({ players: [p.id], place: place(i) })) };
}

export function waitingOn(s) {
  if (s.phase !== "play" || !s.game) return [];
  const p = actor(s.game);
  return p === null || p === undefined ? [] : [s.players[p].id];
}

// Away players and bots: bots play a simple plan; away humans make the quietest legal move.
export function autoMove(s, id) {
  const p = seatOf(s, id);
  if (p < 0 || !s.game) return null;
  return botMove(s, s.game, p, !s.players[p].bot);
}

// ---------- view ----------
export function view(s, id, online = []) {
  const you = seatOf(s, id), g = s.game;
  const base = {
    code: s.code, phase: s.phase, host: seatOf(s, s.host), you, opts: s.opts, seq: s.seq,
    players: s.players.map((p, i) => { const c = p.color ?? i; return { name: p.name, bot: p.bot, online: p.bot || online.includes(p.id), color: COLORS[c], colorName: COLOR_NAMES[c] }; }),
    setups: SETUPS.map((x) => ({ id: x.id, name: x.name, players: x.players, expert: !!x.expert, out: x.out })),
    minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS, log: s.log.slice(-20),
  };
  if (!g) return base;
  const act = actor(g);
  const top = g.stack[g.stack.length - 1] ?? null;
  const T = g.turn;
  const mine = you >= 0 ? g.players[you] : null;
  const decision = top && top.p === you ? decisionView(g, top, you) : top ? { kind: top.kind, p: top.p } : null;
  return {
    ...base,
    game: {
      phase: g.phase, n: g.n, setup: g.setup, out: g.out, chapter: g.chapter, initiative: g.initiative, actor: act, winAt: WIN_AT[g.n],
      map: Object.fromEntries(Object.entries(g.map).map(([k, m]) => [k, { kind: m.kind, sector: m.sector, index: m.index, type: g.planetType[k] ?? m.type, slots: m.slots, adj: m.adj, reshaped: !!g.planetType[k] }])),
      board: Object.fromEntries(Object.entries(g.board).map(([k, b]) => [k, { ships: b.ships, buildings: b.buildings, control: controller(g, k) }])),
      markers: g.markers.map((m, i) => ({ ...m, value: MARKERS[i][m.flipped ? "back" : "front"] })),
      ambitionRes: g.ambitionRes,
      council: g.council, councilDeck: g.councilDeck.length, councilDiscard: g.councilDiscard,
      deck: g.deck.length, discard: g.discard.length,
      round: g.round && {
        lead: g.round.lead, seized: g.round.seized, declared: g.round.declared, unions: g.round.unions,
        plays: g.round.plays.map((x) => ({ p: x.p, mode: x.mode, card: x.faceUp || x.p === you ? x.card : null })),
        seizeCards: g.round.seizeCards.length, done: g.round.done,
      },
      leadNumber: leadNumber(g), leadSuit: leadSuit(g),
      turn: T && { p: T.p, stage: T.stage, lead: T.lead, mode: T.mode ?? null, suit: T.suit ?? null, pips: T.pips ?? 0, prelude: !!T.prelude, armed: !!T.armed, bonus: T.bonus ?? {}, pledge: T.pledge ?? null, actions: T.stage === "act" ? pipActions(g) : [], taxed: T.taxed ?? [], builtFrom: T.builtFrom ?? [], used: T.used ?? {} },
      players: g.players.map((P, i) => ({
        leader: P.leader, legacies: P.legacies, res: P.res, vault: P.vault, cityBoard: P.cityBoard, scrapped: P.scrapped, open: openSlots(P), bonus: cityBonus(P),
        starports: P.starports, ships: P.ships, envoys: P.envoys, captives: P.captives, captiveCount: captiveCount(P), trophies: P.trophies,
        infamy: P.infamy, cards: P.cards, hand: i === you ? P.hand : P.hand.length, renown: P.renown,
        counts: { magnate: icons(g, i, "alloy") + icons(g, i, "fuel"), despot: captiveCount(P), conqueror: P.trophies.length, curator: icons(g, i, "artifact"), seer: icons(g, i, "psi") },
      })),
      draft: g.phase === "draft" && g.draft ? { leaders: g.draft.leaders, legacies: g.draft.legacies, picker: draftPicker(g) } : null,
      decision,
      declarable: mine && T && T.p === you && T.stage === "play" ? Object.fromEntries(mine.hand.map((c) => [c, { lead: T.lead ? declareOptions(g, you, c, "lead") : [], surpass: !T.lead ? declareOptions(g, you, c, "surpass") : [], pivot: !T.lead ? declareOptions(g, you, c, "pivot") : [] }])) : null,
      battle: g.battle && { att: g.battle.att, def: g.battle.def, sys: g.battle.sys, rolls: g.battle.rolls ?? null, keys: g.battle.keys ?? 0, faces: g.battle.faces ?? null },
      lastRoll: g.lastRoll, logs: g.logs.slice(-60), result: g.result, scores: g.scores,
    },
  };
}
function decisionView(g, d, you) {
  const v = { kind: d.kind, p: d.p };
  if (d.kind === "learned") v.offer = d.offer;
  if (d.kind === "generous") v.to = d.to;
  if (d.kind === "far-listen" && d.target !== undefined) { v.target = d.target; v.theirHand = g.players[d.target].hand; }
  if (d.kind === "ransack") v.victim = d.victim;
  if (d.kind === "b-dice") v.limits = diceLimits(g);
  if (d.kind === "b-reroll") v.budget = d.budget;
  if (d.kind === "b-raid") v.options = raidOptions(g);
  if (d.kind === "overflow") { const P = g.players[you]; v.pool = [...P.res.filter(Boolean), ...P.over]; v.open = openSlots(P); }
  return v;
}
