// Room plumbing shared by the vanilla tables in this monorepo (see ra/src/worker.js).
// One SQLite Durable Object per room; the rules live in ./engine.js.
// While a game runs the room ticks the world 20 times a second and streams a small snapshot to every seat.
// The original turn-based board game lives at /board/ with its own rooms (BoardRoom, /api/b/...).
import * as REALTIME from "./engine.js";
import * as BOARD from "./board/engine.js";
import { verify, seatRoom, autoStart, trackResult, flushResults, seatLate, localRequest } from "../../shared/party/server.js";

const json = (v, status = 200) => Response.json(v, { status, headers: { "Cache-Control": "no-store" } });
const hash = async (s) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))))
    .map((x) => x.toString(16).padStart(2, "0")).join("");
const EMPTY_TTL = 30 * 60 * 1000;
const TICK_MS = 50, SAVE_MS = 2000;
const running = (s) => s?.phase === "ready" || s?.phase === "play";
const cleanName = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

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
      const board = url.pathname.startsWith("/api/b/"), rooms = board ? env.BOARDS : env.ROOMS, path = board ? "/api" + url.pathname.slice(6) : url.pathname;
      if (/^\/api\/(create|[A-Z]{4}\/join)$/.test(path) && !localRequest(req)) return json({ error: "Play this game from the hub lobby." }, 403);
      if (path === "/api/create" && req.method === "POST") {
        for (let attempt = 0; attempt < 8; attempt++) {
          const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (v) => String.fromCharCode(65 + (v % 26))).join("");
          const res = await rooms.get(rooms.idFromName(code)).fetch(new Request(`${url.origin}/api/${code}/create`, req.clone()));
          if (res.status !== 409) return res;
        }
        return json({ error: "Please try again." }, 503);
      }
      const m = path.match(/^\/api\/([A-Z]{4})\/(join|resume|socket)$/);
      if (!m) return json({ error: "Not found" }, 404);
      return rooms.get(rooms.idFromName(m[1])).fetch(board ? new Request(`${url.origin}${path}${url.search}`, req) : req);
    } catch {
      return json({ error: "Unable to open the table. Please retry." }, 500);
    }
  },
};

export class Room {
  get E() { return REALTIME; }
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.rate = new Map();
    this.loop = null;
    ctx.blockConcurrencyWhile(async () => { this.record = (await ctx.storage.get("room")) ?? null; this.syncLoop(); });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }
  get s() { return this.record?.state; }
  online() {
    return [...new Set(this.ctx.getWebSockets().filter((w) => w.readyState === 1).map((w) => w.deserializeAttachment()?.id).filter(Boolean))];
  }
  async persist() {
    if (!this.record) return;
    autoStart(this.record, this.online(), this.E.act);
    this.syncLoop();
    trackResult(this.record, this.E.result, { join: this.E.join });
    await this.ctx.storage.put("room", this.record);
    await flushResults(this.record, this.env);
    await this.ctx.storage.put("room", this.record);
    await this.ctx.storage.setAlarm(Date.now() + 60000);
  }
  broadcast() {
    const online = this.online();
    for (const w of this.ctx.getWebSockets()) {
      try { w.send(this.frame(w.deserializeAttachment().id, online)); } catch {}
    }
  }
  // The game view plus table talk (chat and the latest nudge), which live outside the rules engine.
  frame(id, online = this.online()) {
    const idx = (pid) => this.s.players.findIndex((p) => p.id === pid), n = this.record.nudge;
    return JSON.stringify({ type: "state", state: {
      ...this.E.view(this.s, id, online),
      chat: (this.record.chat ?? []).map((m) => ({ id: m.id, p: idx(m.from), text: m.text })),
      nudge: n ? { id: n.id, from: idx(n.from), to: idx(n.to), count: n.count } : null,
    } });
  }
  waitingOn() { return this.E.waitingOn(this.s); }
  syncLoop() {
    if (running(this.s) && !this.loop) { this.last = Date.now(); this.savedAt = this.last; this.loop = setInterval(() => this.step(), TICK_MS); }
    else if (!running(this.s) && this.loop) { clearInterval(this.loop); this.loop = null; }
  }
  step() {
    const s = this.s; if (!s) return this.syncLoop();
    const now = Date.now(), dt = Math.min(0.1, (now - this.last) / 1000), online = this.online(), phase = s.phase;
    this.last = now;
    this.E.tick(s, dt, s.players.filter((p) => !online.includes(p.id)).map((p) => p.id));
    if (s.phase !== phase) { this.broadcast(); this.persist(); this.syncLoop(); return; }
    for (const w of this.ctx.getWebSockets()) {
      try { const a = w.deserializeAttachment(); w.send(JSON.stringify({ type: "tick", state: this.E.snap(s, a.id, s.seq - 12) })); } catch {}
    }
    if (now - this.savedAt > SAVE_MS) { this.savedAt = now; this.persist(); }
  }
  seat(id, token) { return json({ code: this.s.code, id, token }); }
  async fetch(req) {
    try {
      const url = new URL(req.url), [, , code, action] = url.pathname.split("/");
      if (action === "create") {
        if (this.record) return json({ error: "Code occupied" }, 409);
        const name = cleanName((await req.json()).name);
        if (!name || name.length > 20) return json({ error: "Use a name of 1–20 characters." }, 400);
        const id = crypto.randomUUID(), token = crypto.randomUUID() + crypto.randomUUID();
        this.record = { state: this.E.createRoom(code, name, id), sessions: { [await hash(token)]: id }, emptyAt: Date.now() };
        await this.persist();
        return this.seat(id, token);
      }
      if (action === "party") {
        const t = await req.json();
        if (!this.record) this.record = { state: seatRoom(t, { createRoom: this.E.createRoom, join: this.E.join, addBot: (s) => this.E.act(s, s.host, { type: "addBot", level: t.bl }), configure: (s, o) => { this.E.act(s, s.host, { type: "mode", mode: o.mode }); this.E.act(s, s.host, { type: "settings", lampRatio: o.lampSpeed / 100 }); } }), sessions: {}, emptyAt: Date.now(), party: { m: t.m, g: t.g, auto: t.a !== false, seq: 0, reported: false, outbox: [] } };
        if (this.record.party?.m !== t.m) return json({ error: "That room code is busy. Return to the lobby and start again." }, 409);
        if (this.record.moved) return this.forwardToBoard(t);
        if (!this.s.players.some((p) => p.id === t.you)) { const no = seatLate(this.record, t, { join: this.E.join }); if (no) return json({ error: no }, 403); }
        const token = crypto.randomUUID() + crypto.randomUUID();
        this.record.sessions[await hash(token)] = t.you;
        await this.persist();
        return this.seat(t.you, token);
      }
      // Only another room of this Worker reaches "adopt" (the router never forwards it): a table moving to the board game.
      if (action === "adopt") {
        if (this.record) return json({ error: "A board game table already has this code. Start again from the lobby." }, 409);
        this.record = await req.json();
        await this.persist();
        return json({ ok: true });
      }
      if (!this.record) return json({ error: "That table does not exist or has closed." }, 404);
      if (action === "join" || action === "resume") {
        if (req.method !== "POST") return json({ error: "POST required" }, 405);
        const b = await req.json();
        if (action === "resume") {
          const id = this.record.sessions[await hash(String(b.token ?? ""))];
          if (!id || !(this.record.moved || this.s.players.some((p) => p.id === id))) return json({ error: "This seat has expired." }, 403);
          return this.seat(id, b.token);
        }
        const name = cleanName(b.name);
        if (!name || name.length > 20) return json({ error: "Use a name of 1–20 characters." }, 400);
        const id = crypto.randomUUID(), token = crypto.randomUUID() + crypto.randomUUID();
        if (this.record.party) return json({ error: "This table belongs to a lobby. Ask the host for the lobby link." }, 403);
        this.E.join(this.s, name, id);
        this.record.sessions[await hash(token)] = id;
        await this.persist();
        this.broadcast();
        return this.seat(id, token);
      }
      if (action === "socket") {
        if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket") return json({ error: "WebSocket required" }, 426);
        const id = this.record.sessions[await hash(url.searchParams.get("token") ?? "")];
        if (!id || !(this.record.moved || this.s.players.some((p) => p.id === id))) return json({ error: "This seat has expired." }, 403);
        for (const old of this.ctx.getWebSockets()) if (old.deserializeAttachment().id === id) old.close(4001, "Seat opened in another tab");
        const pair = new WebSocketPair();
        this.ctx.acceptWebSocket(pair[1]);
        pair[1].serializeAttachment({ id });
        this.record.emptyAt = null;
        if (this.record.moved) { pair[1].send(JSON.stringify({ type: "moved", code: this.s.code })); return new Response(null, { status: 101, webSocket: pair[0] }); }
        await this.persist();
        this.broadcast();
        return new Response(null, { status: 101, webSocket: pair[0] });
      }
      return json({ error: "Not found" }, 404);
    } catch (e) {
      return json({ error: e.message }, 400);
    }
  }
  async webSocketMessage(ws, message) {
    try {
      if (typeof message !== "string" || message.length > 2000) throw Error("Message too large.");
      if (!this.s) throw Error("Table closed.");
      const a = JSON.parse(message), id = ws.deserializeAttachment().id, now = Date.now();
      const rate = this.rate.get(id) ?? { time: now, n: 0 };
      if (now - rate.time > 10000) { rate.time = now; rate.n = 0; }
      this.rate.set(id, rate);
      if (++rate.n > 400) throw Error("Please slow down.");
      if (a?.type === "sync") return ws.send(this.frame(id));
      if (a?.type === "board") return await this.moveToBoard(id);
      if (a?.type === "chat") {
        const text = String(a.text ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
        if (!text) return;
        const chat = (this.record.chat ??= []);
        chat.push({ id: (chat.at(-1)?.id ?? 0) + 1, from: id, text });
        if (chat.length > 120) chat.splice(0, chat.length - 120);
        await this.persist();
        return this.broadcast();
      }
      if (a?.type === "nudge") {
        const to = this.waitingOn();
        if (!to) throw Error("Nobody to nudge right now.");
        if (to === id) throw Error("It is your move.");
        const prev = this.record.nudge;
        this.record.nudge = { id: (prev?.id ?? 0) + 1, from: id, to, at: now, count: prev && prev.from === id && prev.to === to && now - prev.at < 1500 ? prev.count + 1 : 1 };
        await this.persist();
        return this.broadcast();
      }
      // act() validates before it changes anything, so it runs on the live state the loop is ticking.
      const phase = this.s.phase;
      this.E.act(this.s, id, a);
      if (a?.type === "input") return;
      this.syncLoop();
      if (this.s.phase !== phase || a?.type !== "shove") { await this.persist(); this.broadcast(); }
    } catch (e) {
      try { ws.send(JSON.stringify({ type: "error", message: e.message })); } catch {}
    }
  }
  // The host picks the original board game at the table's setup: the same people (with the same seats and session
  // tokens) move to a board game room under this code, and every screen follows. This room then only points there.
  async moveToBoard(id) {
    const s = this.s;
    if (this.E !== REALTIME || this.record.moved) throw Error("This table is already the board game.");
    if (id !== s.host) throw Error("Only the host picks the game.");
    if (s.phase !== "lobby") throw Error("Pick the board game before the night starts.");
    if (s.bots?.length) throw Error("The board game has no bots. Remove the bots first.");
    const order = [s.players.find((p) => p.id === s.host), ...s.players.filter((p) => p.id !== s.host)];
    const board = BOARD.createRoom(s.code, order[0].name, order[0].id);
    for (const p of order.slice(1)) BOARD.join(board, p.name, p.id);
    const party = this.record.party;
    const record = { state: board, sessions: this.record.sessions, emptyAt: Date.now(), ...(party ? { party: { m: party.m, g: party.g, auto: false, seq: 0, reported: false, outbox: [] } } : {}) };
    const res = await this.env.BOARDS.get(this.env.BOARDS.idFromName(s.code)).fetch(new Request(`https://room/api/${s.code}/adopt`, { method: "POST", body: JSON.stringify(record) }));
    if (!res.ok) throw Error((await res.json()).error);
    this.record.moved = true;
    if (party) this.record.party = { m: party.m };
    await this.persist();
    for (const w of this.ctx.getWebSockets()) try { w.send(JSON.stringify({ type: "moved", code: s.code })); } catch {}
  }
  // A lobby latecomer's ticket still arrives here after the move; the board game room seats them.
  async forwardToBoard(t) {
    const res = await this.env.BOARDS.get(this.env.BOARDS.idFromName(this.s.code)).fetch(new Request(`https://room/api/${this.s.code}/party`, { method: "POST", body: JSON.stringify(t) }));
    const seat = await res.json();
    if (res.ok) { this.record.sessions[await hash(seat.token)] = seat.id; await this.persist(); }
    return json(seat, res.status);
  }
  async webSocketClose(ws) {
    try { ws.close(); } catch {}
    if (!this.record) return;
    const online = this.online();
    if (!online.length) this.record.emptyAt ??= Date.now();
    else if (!online.includes(this.s.host)) this.s.host = online.find((id) => this.s.players.some((p) => p.id === id && !p.bot)) ?? this.s.host;
    await this.persist();
    this.broadcast();
  }
  async webSocketError(ws) { return this.webSocketClose(ws); }
  async alarm() {
    if (!this.record) return;
    const now = Date.now();
    if (!this.online().length) this.record.emptyAt ??= now;
    if (this.record.emptyAt && now - this.record.emptyAt >= EMPTY_TTL) {
      this.record = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.persist();
  }
}

// The original board game: same room plumbing, its own rules, no tick loop (its phases never run it).
export class BoardRoom extends Room {
  get E() { return BOARD; }
}
