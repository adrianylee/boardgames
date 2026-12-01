// The Estates: room and auction engine. Pure; randomness comes in as `rng` so tests can fix the deal.
// The board rules (lots, permits, scoring) live in ../public/rules.js, which the browser shares.
import {
  COMPANIES, ROWS, YARD, ROOFTOPS, newBoard, offers, targets, place, discard, ended, pieceKey, targetKey, canDiscard,
  buildingScores, rowScores, rowComplete, requirement,
} from "../public/rules.js";
import { botAction } from "./bots.js";

const fail = (m) => { throw Error(m); };
export const MIN_PLAYERS = 2, MAX_PLAYERS = 5, START_CASH = 12;
const BOT_NAMES = ["Viktor Vane", "Rosa Rebar", "Mo Mortar", "Greta Girder"];

function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 80) s.events.splice(0, s.events.length - 80); };
// `auto` hands an absent player's seat to the bot brain until they come back. `stash` is the private cash box.
const newPlayer = (id, name, bot = false) => ({ id, name, bot, auto: false, cash: 0, stash: 0 });

// s.stage walks choose -> bid -> decide -> place within one turn:
//   choose  the auctioneer (s.turn) may stash $1M once, then picks a piece
//   bid     each other player, clockwise from the auctioneer's left, bids once or passes (s.auction.next)
//   decide  the auctioneer sells to the high bidder or keeps the piece and pays them the bid
//   place   s.auction.winner places the piece, or discards it where the rules allow
export function createRoom(code, name, id) {
  return {
    code, host: id, phase: "lobby", players: [newPlayer(id, name)], board: newBoard(), roofs: [], roofN: 0,
    turn: 0, stage: "choose", stashed: false, auction: null, starter: null, games: 0, result: null, seq: 0, events: [],
  };
}
export function join(s, name, id) {
  if (s.phase === "play") fail("A game is in progress. Join between games.");
  if (s.players.length >= MAX_PLAYERS) fail(`The table is full (${MAX_PLAYERS} players).`);
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  s.players.push(newPlayer(id, name));
}
export function waitingSeat(s) {
  if (s.phase !== "play") return null;
  return s.stage === "bid" ? s.auction.next : s.stage === "place" ? s.auction.winner : s.turn;
}
export const waitingOn = (s) => s.players[waitingSeat(s)]?.id ?? null;
// The seat a bot brain should move for right now, or null when a present human is to move.
export function botSeat(s) {
  const seat = waitingSeat(s), p = s.players[seat];
  return p && (p.bot || p.auto) ? seat : null;
}

function start(s, rng) {
  const n = s.players.length;
  if (n < MIN_PLAYERS) fail(`The Estates needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
  const cubes = shuffle(COMPANIES.flatMap((_, c) => [1, 2, 3, 4, 5, 6].map((v) => ({ c, v }))), rng);
  s.board = newBoard();
  s.board.yard = Array.from({ length: ROWS }, (_, y) => cubes.slice(y * YARD, (y + 1) * YARD));
  s.roofs = shuffle([...ROOFTOPS], rng);
  s.roofN = 0;
  for (const p of s.players) { p.cash = START_CASH; p.stash = 0; p.auto = false; }
  // The rulebook picks the starting player at random. Each rematch moves one seat left.
  s.starter = s.starter == null ? Math.floor(rng() * n) : (s.starter + 1) % n;
  s.turn = s.starter; s.stage = "choose"; s.stashed = false; s.auction = null;
  s.phase = "play"; s.result = null; s.games++;
  ev(s, { t: "start", by: s.turn });
}

function finish(s, why) {
  const n = s.players.length, built = buildingScores(s.board, n);
  const rows = s.players.map((p, i) => ({ seat: i, buildings: built[i], stash: p.stash, score: built[i] + p.stash, cash: p.cash, checks: p.cash + p.stash }));
  const best = Math.max(...rows.map((r) => r.score)), top = rows.filter((r) => r.score === best);
  // Ties go to the tied player with the most checks, cash box included. A tie that survives that is shared.
  const most = Math.max(...top.map((r) => r.checks));
  s.phase = "over"; s.auction = null; s.stage = "choose";
  s.result = {
    why, rows, winners: top.filter((r) => r.checks === most).map((r) => r.seat),
    board: s.board.rows.map((row, r) => ({ complete: rowComplete(row), req: requirement(row), scores: rowScores(s.board, r, n) })),
  };
  ev(s, { t: "over", why, winners: s.result.winners });
}

function endTurn(s) {
  const why = ended(s.board);
  if (why) return finish(s, why);
  s.turn = (s.turn + 1) % s.players.length;
  s.stage = "choose"; s.stashed = false; s.auction = null;
  ev(s, { t: "turn", by: s.turn });
}
function toPlace(s, winner) {
  s.auction.winner = winner; s.stage = "place";
  if (targets(s.board, s.auction.piece).length) return;
  discard(s.board, s.auction.piece);
  ev(s, { t: "discard", by: winner, piece: s.auction.piece, forced: true });
  endTurn(s);
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id), p = s.players[pi];
  if (!p) fail("You are not at this table.");
  const host = s.host === id, n = s.players.length;
  const inPlay = () => { if (s.phase !== "play") fail("The game is not running."); };
  const mine = (stage, seat) => { inPlay(); if (s.stage !== stage || pi !== seat) fail("It is not your move."); };
  switch (a?.type) {
    case "start":
      if (!host) fail("Only the host can start.");
      if (s.phase === "play") fail("A game is in progress.");
      return start(s, rng);
    case "addBot": {
      if (!host) fail("Only the host can add bots.");
      if (s.phase === "play") fail("Bots join between games.");
      if (n >= MAX_PLAYERS) fail(`The table is full (${MAX_PLAYERS} players).`);
      const name = BOT_NAMES.find((b) => !s.players.some((q) => q.name === b)) ?? `Bot ${n}`;
      let k = 1; while (s.players.some((q) => q.id === `bot:${k}`)) k++;
      s.players.push(newPlayer(`bot:${k}`, name, true));
      return;
    }
    case "kick": {
      if (!host) fail("Only the host can remove players.");
      if (s.phase !== "lobby") fail("Players can only be removed between games, in the lobby.");
      if (!Number.isInteger(a.seat) || !s.players[a.seat] || a.seat === pi) fail("Pick another player to remove.");
      s.players.splice(a.seat, 1);
      s.starter = null;
      return;
    }
    // The host can hand an absent player's seat to a bot so the auctions keep moving. It ends when they return.
    case "cover": {
      inPlay();
      if (!host) fail("Only the host can do that.");
      const q = Number.isInteger(a.seat) ? s.players[a.seat] : null;
      if (!q || q.bot || a.seat === pi) fail("Pick an absent player.");
      q.auto = !!a.on;
      return;
    }
    case "stash":
      mine("choose", s.turn);
      if (s.stashed) fail("You can stash $1M once, at the start of your turn.");
      if (p.cash < 1) fail("You have no check to stash.");
      p.cash--; p.stash++; s.stashed = true;
      return ev(s, { t: "stash", by: pi });
    case "pick": {
      mine("choose", s.turn);
      const piece = offers(s.board).find((o) => pieceKey(o) === a.key) ?? fail("That piece cannot be auctioned now.");
      if (piece.k === "roof") { piece.v = s.roofs.pop(); piece.n = s.roofN++; }
      s.auction = { piece, bids: [], next: (pi + 1) % n, high: null, winner: null };
      s.stage = "bid";
      return ev(s, { t: "pick", by: pi, piece });
    }
    case "bid":
    case "pass": {
      mine("bid", s.auction.next);
      const au = s.auction;
      if (a.type === "bid") {
        const amount = Number(a.amount);
        if (!Number.isInteger(amount) || amount < 1) fail("Bid a whole number of millions.");
        if (au.high && amount <= au.high.amount) fail(`Bid more than $${au.high.amount}M or pass.`);
        if (amount > p.cash) fail("You cannot bid more money than you have.");
        au.bids.push({ seat: pi, amount });
        au.high = { seat: pi, amount };
        ev(s, { t: "bid", by: pi, amount });
      } else {
        au.bids.push({ seat: pi, amount: 0 });
        ev(s, { t: "pass", by: pi });
      }
      au.next = (pi + 1) % n;
      if (au.next !== s.turn) return;
      au.next = null;
      if (au.high) { s.stage = "decide"; return; }
      ev(s, { t: "free", by: s.turn });
      return toPlace(s, s.turn);
    }
    case "sell":
    case "keep": {
      mine("decide", s.turn);
      const { seat, amount } = s.auction.high, bidder = s.players[seat];
      if (a.type === "sell") {
        bidder.cash -= amount; p.cash += amount;
        ev(s, { t: "sold", by: pi, to: seat, amount });
        return toPlace(s, seat);
      }
      if (p.cash < amount) fail(`Keeping it costs $${amount}M, which you do not have.`);
      p.cash -= amount; bidder.cash += amount;
      ev(s, { t: "kept", by: pi, to: seat, amount });
      return toPlace(s, pi);
    }
    case "place": {
      mine("place", s.auction.winner);
      const piece = s.auction.piece, t = targets(s.board, piece).find((x) => targetKey(x) === targetKey(a.target)) ?? fail("That is not a legal spot.");
      const res = place(s.board, piece, t, pi);
      ev(s, { t: "place", by: pi, piece, target: t, ...res });
      return endTurn(s);
    }
    case "discard": {
      mine("place", s.auction.winner);
      if (!canDiscard(s.auction.piece)) fail("That piece must be placed.");
      discard(s.board, s.auction.piece);
      ev(s, { t: "discard", by: pi, piece: s.auction.piece, forced: false });
      return endTurn(s);
    }
    default:
      fail("Unknown action.");
  }
}

// One move for whichever bot-minded seat is up. Returns false when a present human is to move.
export function stepBot(s, rng = Math.random) {
  const seat = botSeat(s);
  if (seat == null) return false;
  act(s, s.players[seat].id, botAction(s, seat, rng), rng);
  return true;
}

// Money is private: "players are never required to reveal the amount of money they have", and a cash box
// "may never be inspected by other players". Both are shown to everyone once the game is over.
export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), over = s.phase === "over";
  return {
    code: s.code, phase: s.phase, you, isHost: s.host === id, games: s.games,
    board: s.board, turn: s.turn, stage: s.stage, stashed: s.stashed, auction: s.auction,
    result: s.result, seq: s.seq, events: s.events,
    players: s.players.map((p, i) => ({
      name: p.name, online: p.bot || online.includes(p.id), host: p.id === s.host, bot: p.bot, auto: p.auto,
      cash: i === you || over ? p.cash : null, stash: i === you || over ? p.stash : null,
    })),
  };
}

// Party stats: one side per player; the engine's winners (score, then checks) share 1st, the rest rank by score.
export function result(s) {
  if (s.phase !== "over") return null;
  const { rows, winners } = s.result;
  return { kind: "versus", mode: null, sides: rows.map((r) => ({ players: [s.players[r.seat].id], place: winners.includes(r.seat) ? 1 : Math.max(2, 1 + rows.filter((q) => q.score > r.score).length) })), scores: Object.fromEntries(rows.map((r) => [s.players[r.seat].id, r.score])) };
}
