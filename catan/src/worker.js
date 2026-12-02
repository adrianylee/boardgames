// Room plumbing shared by the vanilla tables in this monorepo (see faraway/src/worker.js).
// One SQLite Durable Object per room; the rules live in ./engine.js. The protocol is written down in CONTRACT.md.
import { createGame, apply, view, boardView, waitingOn, normalizeOpts, seatRange, RULES, result } from "./engine.js";
import { verify, seatLate, trackResult, flushResults, localRequest } from "../../shared/party/server.js";

const json = (v, status = 200) => Response.json(v, { status, headers: { "Cache-Control": "no-store" } });
const hash = async (s) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))))
    .map((x) => x.toString(16).padStart(2, "0")).join("");
const EMPTY_TTL = 30 * 60 * 1000, MAX_SEATS = 6, NUDGE_WINDOW = 1500, DICE_SETTLE = 100;
export const COLORS = ["#d6392f", "#2f6fd6", "#ee8f22", "#f3efe4", "#8a4fd0", "#7a4a2a"];
const cleanName = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const fail = (m) => { throw Error(m); };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    if (req.headers.get("Origin") && req.headers.get("Origin") !== url.origin) return json({ error: "Origin rejected" }, 403);
    try {
      if (url.pathname === "/api/party/seat" && req.method === "POST") {
        const ticket = await verify(env.PARTY_SECRET, (await req.json()).token);
        return env.ROOMS.get(env.ROOMS.idFromName(ticket.c)).fetch(new Request(`${url.origin}/api/${ticket.c}/party`, { method: "POST", body: JSON.stringify(ticket) }));
      }
      if (/^\/api\/(create|[A-Z]{4}\/join)$/.test(url.pathname) && !localRequest(req)) return json({ error: "Play this game from the hub lobby." }, 403);
      if (url.pathname === "/api/create" && req.method === "POST") {
        for (let attempt = 0; attempt < 8; attempt++) {
          const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (v) => String.fromCharCode(65 + (v % 26))).join("");
          const res = await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(`${url.origin}/api/${code}/create`, req.clone()));
          if (res.status !== 409) return res;
        }
        return json({ error: "Please try again." }, 503);
      }
      const m = url.pathname.match(/^\/api\/([A-Z]{4})\/(join|resume|socket|dev)$/);
      if (!m || (m[2] === "dev" && env.CATAN_DEV !== "1")) return json({ error: "Not found" }, 404);
      return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
    } catch {
      return json({ error: "Unable to open the table. Please retry." }, 500);
    }
  },
};

// The lobby is the room before (and between) games: seats in join order, colours, and the host's options.
const newLobby = (code, id, name) => ({ code, host: id, opts: normalizeOpts({}), players: [{ id, name, color: COLORS[0] }] });
function joinLobby(lobby, id, name) {
  if (lobby.players.length >= MAX_SEATS) fail(`This table is full (${MAX_SEATS} players).`);
  if (lobby.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken at this table.");
  lobby.players.push({ id, name, color: COLORS.find((c) => lobby.players.every((p) => p.color !== c)) });
}
// The lobby the hub's ticket describes: the host's options and each seat's colour pick. The table size follows the
// roster (the 5-6 board is the only one that seats 5 or 6), so a roster that cannot start never gets built.
export function partyLobby(t) {
  const [host, ...rest] = t.r, lobby = newLobby(t.c, host.p, host.n), o = t.o ?? {};
  for (const p of rest) joinLobby(lobby, p.p, p.n);
  const big = t.r.length > 4, board = !o.seafarers && !big && !!o.fixedBoard;
  lobby.opts = normalizeOpts({ seafarers: o.seafarers, ck: o.ck, players56: big, fixedBoard: board, target: o.target || null });
  const used = new Set();
  const want = t.r.map((m) => { const c = m.c?.color; return COLORS.includes(c) && !used.has(c) ? (used.add(c), c) : null; });
  lobby.players.forEach((p, i) => { p.color = want[i] ?? COLORS.find((c) => !used.has(c) && used.add(c)); });
  return lobby;
}
// The shared party helpers work on one state object; this table keeps its setup in `lobby` and its game in `state`.
// The view carries the same party record and the same lobby, so a seat added through it lands in the real table.
export const SETUP = { join: (s, name, id) => joinLobby(s.lobby, id, name), open: (s) => !s.started };
export const setupView = (r) => ({ party: r.party, state: { lobby: r.lobby, started: !!r.state } });
export const LOBBY = {
  color(r, id, a) {
    if (!COLORS.includes(a.color)) fail("Unknown colour.");
    if (r.lobby.players.some((p) => p.color === a.color && p.id !== id)) fail("That colour is taken.");
    r.lobby.players.find((p) => p.id === id).color = a.color;
  },
  opts(r, id, a) {
    if (r.lobby.host !== id) fail("Only the host sets the options.");
    r.lobby.opts = normalizeOpts({ ...r.lobby.opts, target: null, ...a.opts });
  },
  leave(r, id) {
    if (r.lobby.players.length < 2) fail("The last player cannot leave.");
    r.lobby.players = r.lobby.players.filter((p) => p.id !== id);
    if (r.lobby.host === id) r.lobby.host = r.lobby.players[0].id;
  },
  start(r, id) {
    if (r.lobby.host !== id) fail("Only the host starts the game.");
    const [min, max] = seatRange(r.lobby.opts), n = r.lobby.players.length;
    if (n < min || n > max) fail(r.lobby.opts.players56 ? "The 5-6 player board needs 5 or 6 players." : n > max ? "Turn on 5-6 players for more than 4 players." : "Wait for another player.");
    r.state = createGame({ players: r.lobby.players, opts: r.lobby.opts, seed: crypto.getRandomValues(new Uint32Array(1))[0] });
    r.game = (r.game ?? 0) + 1;
    r.dice = r.held = r.cheer = null;
  },
};

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.rate = new Map();
    ctx.blockConcurrencyWhile(async () => { this.record = (await ctx.storage.get("room")) ?? null; });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }
  get players() { return this.record.lobby.players; }
  seatOf(id) { return this.players.findIndex((p) => p.id === id); }
  online() {
    return [...new Set(this.ctx.getWebSockets().filter((w) => w.readyState === 1).map((w) => w.deserializeAttachment()?.id).filter(Boolean))];
  }
  // While the dice are in the air everyone keeps seeing the table as it was before the roll.
  shown(now = Date.now()) {
    const r = this.record;
    if (r.held && now >= r.holdUntil) r.held = null;
    return r.held ?? r.state;
  }
  // A lobby table starts itself once everyone on the roster has it open (unless the game is flagged for setup first).
  // Returns true when it did, so the caller sends every screen the new board.
  autoStart() {
    const r = this.record, online = this.online();
    if (!r.party?.auto || r.state || !r.lobby.players.every((p) => online.includes(p.id))) return false;
    try { LOBBY.start(r, r.lobby.host); return true; } catch { return false; }
  }
  async persist() {
    if (!this.record) return false;
    const started = this.autoStart();
    trackResult(setupView(this.record), () => result(this.record.state), SETUP);
    await this.ctx.storage.put("room", this.record);
    await flushResults(this.record, this.env);
    await this.ctx.storage.put("room", this.record);
    const now = Date.now();
    await this.ctx.storage.setAlarm(this.record.held ? Math.min(this.record.holdUntil, now + 60000) : now + 60000);
    return started;
  }
  send(ws, message) { try { ws.send(JSON.stringify(message)); } catch {} }
  broadcast(board = false) {
    const online = this.online();
    for (const w of this.ctx.getWebSockets()) {
      const id = w.deserializeAttachment().id;
      if (board && this.record.state) this.send(w, this.boardFrame());
      this.send(w, this.frame(id, online));
    }
  }
  boardFrame() { return { type: "board", game: this.record.game, board: boardView(this.record.state), rules: RULES }; }
  frame(id, online = this.online()) {
    const r = this.record, now = Date.now(), s = this.shown(now), n = r.nudge, c = r.cheer, seat = (pid) => this.seatOf(pid);
    return { type: "state", state: {
      code: r.lobby.code, serverNow: now, you: seat(id), host: seat(r.lobby.host), online: online.map(seat).filter((i) => i >= 0),
      lobby: { players: this.players.map((p) => ({ name: p.name, color: p.color })), opts: r.lobby.opts, colors: COLORS, seats: seatRange(r.lobby.opts), maxSeats: MAX_SEATS },
      game: s ? { id: r.game, ...view(s, id) } : null,
      dice: r.dice && r.state ? { ...r.dice, rolling: !!r.held } : null,
      chat: (r.chat ?? []).map((m) => ({ id: m.id, p: seat(m.from), name: m.name, text: m.text })),
      nudge: n ? { id: n.id, from: seat(n.from), to: n.to.map(seat), count: n.count } : null,
      cheer: c ? { id: c.id, from: seat(c.from), count: c.count } : null,
    } };
  }
  waitingOn() {
    const r = this.record, online = this.online();
    return (r.state ? waitingOn(r.state) : [r.lobby.host]).filter((id) => online.includes(id));
  }
  seat(id, token) { return json({ code: this.record.lobby.code, id, token }); }
  async fetch(req) {
    try {
      const url = new URL(req.url), [, , code, action] = url.pathname.split("/");
      if (action === "create") {
        if (this.record) return json({ error: "Code occupied" }, 409);
        const name = cleanName((await req.json()).name);
        if (!name || name.length > 20) return json({ error: "Use a name of 1–20 characters." }, 400);
        const id = crypto.randomUUID(), token = crypto.randomUUID() + crypto.randomUUID();
        this.record = { lobby: newLobby(code, id, name), state: null, game: 0, sessions: { [await hash(token)]: id }, emptyAt: Date.now() };
        await this.persist();
        return this.seat(id, token);
      }
      if (action === "party") {
        const t = await req.json();
        if (!this.record) {
          this.record = { lobby: partyLobby(t), state: null, game: 0, sessions: {}, emptyAt: Date.now(), party: { m: t.m, g: t.g, auto: t.a !== false, seq: 0, reported: false, outbox: [] } };
        }
        if (this.record.party?.m !== t.m) return json({ error: "That room code is busy. Return to the lobby and start again." }, 409);
        if (this.seatOf(t.you) < 0) { const no = seatLate(setupView(this.record), t, SETUP); if (no) return json({ error: no }, 403); }
        const token = crypto.randomUUID() + crypto.randomUUID();
        this.record.sessions[await hash(token)] = t.you;
        if (await this.persist()) this.broadcast(true);
        return this.seat(t.you, token);
      }
      if (!this.record) return json({ error: "That table does not exist or has closed." }, 404);
      if (action === "join" || action === "resume") {
        if (req.method !== "POST") return json({ error: "POST required" }, 405);
        const b = await req.json();
        if (action === "resume") {
          const id = this.record.sessions[await hash(String(b.token ?? ""))];
          if (!id || this.seatOf(id) < 0) return json({ error: "This seat has expired." }, 403);
          return this.seat(id, b.token);
        }
        const name = cleanName(b.name);
        if (!name || name.length > 20) return json({ error: "Use a name of 1–20 characters." }, 400);
        if (this.record.party) return json({ error: "This table belongs to a lobby. Ask the host for the lobby link." }, 403);
        if (this.record.state) return json({ error: "This game has already started." }, 400);
        const id = crypto.randomUUID(), token = crypto.randomUUID() + crypto.randomUUID();
        joinLobby(this.record.lobby, id, name);
        this.record.sessions[await hash(token)] = id;
        await this.persist();
        this.broadcast();
        return this.seat(id, token);
      }
      // Test harness only: read or replace the game state. Off unless the dev server runs with --var CATAN_DEV:1.
      if (action === "dev" && this.env?.CATAN_DEV === "1") {
        if (req.method === "GET") return json({ state: this.record.state, ids: this.players.map((p) => p.id) });
        const b = await req.json();
        this.record.state = b.state;
        this.record.held = null;
        if (b.dice !== undefined) this.record.dice = b.dice;
        await this.persist();
        this.broadcast(true);
        return json({ ok: true });
      }
      if (action === "socket") {
        if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket") return json({ error: "WebSocket required" }, 426);
        const id = this.record.sessions[await hash(url.searchParams.get("token") ?? "")];
        if (!id || this.seatOf(id) < 0) return json({ error: "This seat has expired." }, 403);
        for (const old of this.ctx.getWebSockets()) if (old.deserializeAttachment().id === id) old.close(4001, "Seat opened in another tab");
        const pair = new WebSocketPair();
        this.ctx.acceptWebSocket(pair[1]);
        pair[1].serializeAttachment({ id });
        this.record.emptyAt = null;
        // The table's creator takes the host role back after a refresh hands it on.
        if (this.players[0]?.id === id) this.record.lobby.host = id;
        const started = await this.persist();
        if (this.record.state && !started) this.send(pair[1], this.boardFrame());
        this.broadcast(started);
        return new Response(null, { status: 101, webSocket: pair[0] });
      }
      return json({ error: "Not found" }, 404);
    } catch (e) {
      return json({ error: e.message }, 400);
    }
  }
  // Table talk lives outside the rules engine. Each handler returns true when it changed the record.
  talk(a, id, now) {
    const r = this.record;
    if (a.type === "chat") {
      const text = String(a.text ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
      if (!text) return false;
      const chat = (r.chat ??= []);
      chat.push({ id: (chat.at(-1)?.id ?? 0) + 1, from: id, name: this.players[this.seatOf(id)].name, text });
      if (chat.length > 120) chat.splice(0, chat.length - 120);
      return true;
    }
    // A nudge goes to the seat named in `to`, or to everyone the table is waiting on; repeats within 1.5 s stack into a count.
    if (a.type === "nudge") {
      const online = this.online(), named = this.players[a.to]?.id;
      const to = a.to == null ? this.waitingOn().filter((w) => w !== id) : named && named !== id && online.includes(named) ? [named] : [];
      if (!to.length) fail(a.to == null && this.waitingOn().length ? "It is your move." : "Nobody to nudge right now.");
      const prev = r.nudge, same = prev && prev.from === id && prev.to.join() === to.join() && now - prev.at < NUDGE_WINDOW;
      r.nudge = { id: (prev?.id ?? 0) + 1, from: id, to, at: now, count: same ? prev.count + 1 : 1 };
      return true;
    }
    // The streak count lives here so every screen plays the same clip and shows the same badge.
    if (a.type === "congratulate") {
      if (r.state?.phase !== "over") fail("Save the cheering for the end.");
      if (now - (this.cheerAt?.get(id) ?? 0) < 150) return false;
      (this.cheerAt ??= new Map()).set(id, now);
      const prev = r.cheer;
      r.cheer = { id: (prev?.id ?? 0) + 1, from: id, at: now, count: prev && now - prev.at < 2000 ? prev.count + 1 : 1 };
      return true;
    }
    return null;
  }
  // The server rolls first; clients replay the throw from the seed and see the outcome when the dice land.
  throwDice(before, events, now) {
    const roll = events.find((e) => e.type === "roll"), r = this.record;
    if (!roll) return;
    r.dice = {
      values: roll.dice, total: roll.total, event: roll.event, player: roll.player, rollVersion: r.state.dice.n,
      colors: r.state.opts.ck ? ["yellow", "red"] : ["pink", "green"],
      presentation: { startedAt: now, duration: 3000 + Math.floor(Math.random() * 2001), seed: crypto.getRandomValues(new Uint32Array(1))[0] },
    };
    r.held = before;
    r.holdUntil = now + r.dice.presentation.duration + DICE_SETTLE;
  }
  async webSocketMessage(ws, message) {
    try {
      if (typeof message !== "string" || message.length > 2000) throw Error("Message too large.");
      if (!this.record) throw Error("Table closed.");
      const a = JSON.parse(message), id = ws.deserializeAttachment().id, now = Date.now(), r = this.record;
      const rate = this.rate.get(id) ?? { time: now, n: 0 };
      if (now - rate.time > 10000) { rate.time = now; rate.n = 0; }
      this.rate.set(id, rate);
      if (++rate.n > 60) throw Error("Please slow down.");
      if (a?.type === "sync") {
        if (r.state) this.send(ws, this.boardFrame());
        return this.send(ws, this.frame(id));
      }
      const talked = this.talk(a ?? {}, id, now);
      if (talked === false) return;
      let board = false;
      if (talked === null) {
        if (a?.type === "rematch") {
          if (r.lobby.host !== id) fail("Only the host can return to the lobby.");
          if (r.state?.phase !== "over") fail("The game is still going.");
          r.state = r.dice = r.held = r.cheer = null;
        } else if (!r.state) {
          if (!LOBBY[a?.type]) fail("The game has not started.");
          LOBBY[a.type](r, id, a);
          board = a.type === "start";
        } else {
          if (this.shown(now) !== r.state) fail("The dice are still rolling.");
          const before = r.state, out = apply(before, id, a);
          r.state = out.state;
          this.throwDice(before, out.events, now);
        }
      }
      const started = await this.persist();
      this.broadcast(board || started);
    } catch (e) {
      this.send(ws, { type: "error", message: e.message });
    }
  }
  async webSocketClose(ws) {
    try { ws.close(); } catch {}
    if (!this.record) return;
    const online = this.online(), lobby = this.record.lobby;
    if (!online.length) this.record.emptyAt ??= Date.now();
    else if (!online.includes(lobby.host)) lobby.host = online.find((id) => this.seatOf(id) >= 0) ?? lobby.host;
    await this.persist();
    this.broadcast();
  }
  async webSocketError(ws) { return this.webSocketClose(ws); }
  async alarm() {
    if (!this.record) return;
    const now = Date.now(), landed = this.record.held && now >= this.record.holdUntil;
    if (!this.online().length) this.record.emptyAt ??= now;
    if (this.record.emptyAt && now - this.record.emptyAt >= EMPTY_TTL) {
      this.record = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    if (landed) this.record.held = null;
    await this.persist();
    if (landed) this.broadcast();
  }
}
