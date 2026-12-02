// Room plumbing shared by the vanilla tables in this monorepo (see no-thanks/src/worker.js).
// One SQLite Durable Object per room; the lobby and rules live in ./room.js and ../src/engine.js.
import { createRoom, join, act, view, waitingOn, builtMonuments, seated, removed, housekeep, startKick, castVote, kickView, botMoves, configure } from "./room.js";
import { result } from "../src/engine.js";
import { verify, seatRoom, seatLate, autoStart, trackResult, flushResults, localRequest } from "../../shared/party/server.js";
import { addBot, nextBotMove, BOT_DELAY } from "../../shared/party/bots.js";

const json = (v, status = 200) => Response.json(v, { status, headers: { "Cache-Control": "no-store" } });
const hash = async (s) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))))
    .map((x) => x.toString(16).padStart(2, "0")).join("");
const EMPTY_TTL = 30 * 60 * 1000;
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
      if (/^\/api\/(create|[A-Z]{4}\/join)$/.test(url.pathname) && !localRequest(req)) return json({ error: "Play this game from the hub lobby." }, 403);
      if (url.pathname === "/api/create" && req.method === "POST") {
        for (let attempt = 0; attempt < 8; attempt++) {
          const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (v) => String.fromCharCode(65 + (v % 26))).join("");
          const res = await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(`${url.origin}/api/${code}/create`, req.clone()));
          if (res.status !== 409) return res;
        }
        return json({ error: "Please try again." }, 503);
      }
      const m = url.pathname.match(/^\/api\/([A-Z]{4})\/(join|resume|socket)$/);
      if (!m) return json({ error: "Not found" }, 404);
      return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
    } catch {
      return json({ error: "Unable to open the table. Please retry." }, 500);
    }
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
  get s() { return this.record?.state; }
  online() {
    return [...new Set(this.ctx.getWebSockets().filter((w) => w.readyState === 1).map((w) => w.deserializeAttachment()?.id).filter(Boolean))];
  }
  async persist() {
    if (!this.record) return;
    autoStart(this.record, this.online(), act);
    trackResult(this.record, (s) => result(s.game), { join });
    await this.ctx.storage.put("room", this.record);
    await flushResults(this.record, this.env);
    await this.ctx.storage.put("room", this.record);
    // A bot owes a move: book it, unless nobody is watching (bots wait for people, never the other way round).
    this.record.botAt = this.online().length && nextBotMove(this.s, act, botMoves) ? (this.record.botAt ?? Date.now() + BOT_DELAY) : null;
    await this.ctx.storage.setAlarm(Math.min(this.record.botAt ?? Infinity, Date.now() + 60000));
  }
  broadcast() {
    const online = this.online();
    for (const w of this.ctx.getWebSockets()) {
      try { w.send(this.frame(w.deserializeAttachment().id, online)); } catch {}
    }
  }
  // One-off table events (a monument going up). They are not part of the state frame, so a reconnecting seat never sees them replayed.
  announce(events) {
    const text = JSON.stringify({ type: "event", events });
    for (const w of this.ctx.getWebSockets()) { try { w.send(text); } catch {} }
  }
  // The game view plus table talk (chat and the latest nudge), which live outside the rules engine.
  frame(id, online = this.online()) {
    const idx = (pid) => this.s.players.findIndex((p) => p.id === pid), n = this.record.nudge;
    const kick = kickView(this.record, id, online, Date.now()), v = view(this.s, id, online);
    v.players.forEach((p, i) => { p.awayMs = kick.away[i]; });
    return JSON.stringify({ type: "state", state: {
      ...v,
      kick: { vote: kick.vote, notice: kick.notice },
      chat: (this.record.chat ?? []).map((m) => ({ id: m.id, p: idx(m.from), text: m.text })),
      nudge: n ? { id: n.id, from: idx(n.from), to: n.to.map(idx), count: n.count } : null,
    } });
  }
  seat(id, token) { return json({ code: this.s.code, id, token }); }
  async fetch(req) {
    try {
      const url = new URL(req.url), [, , , action] = url.pathname.split("/"), code = url.pathname.split("/")[2];
      if (action === "create") {
        if (this.record) return json({ error: "Code occupied" }, 409);
        const name = cleanName((await req.json()).name);
        if (!name || name.length > 20) return json({ error: "Use a name of 1–20 characters." }, 400);
        const id = crypto.randomUUID(), token = crypto.randomUUID() + crypto.randomUUID();
        this.record = { state: createRoom(code, name, id), sessions: { [await hash(token)]: id }, emptyAt: Date.now() };
        await this.persist();
        return this.seat(id, token);
      }
      if (action === "party") {
        const t = await req.json();
        if (!this.record) this.record = { state: seatRoom(t, { createRoom, join, addBot: (s) => addBot(s, join, t.bl), configure }), sessions: {}, emptyAt: Date.now(), party: { m: t.m, g: t.g, auto: t.a !== false, seq: 0, reported: false, outbox: [] } };
        if (this.record.party?.m !== t.m) return json({ error: "That room code is busy. Return to the lobby and start again." }, 409);
        if (!seated(this.s, t.you)) { const no = seatLate(this.record, t, { join }); if (no) return json({ error: no }, 403); }
        const token = crypto.randomUUID() + crypto.randomUUID();
        this.record.sessions[await hash(token)] = t.you;
        await this.persist();
        return this.seat(t.you, token);
      }
      if (!this.record) return json({ error: "That table does not exist or has closed." }, 404);
      if (action === "join" || action === "resume") {
        if (req.method !== "POST") return json({ error: "POST required" }, 405);
        const b = await req.json();
        if (action === "resume") {
          const id = this.record.sessions[await hash(String(b.token ?? ""))];
          if (!id || !seated(this.s, id)) return json({ error: "This seat has expired." }, 403);
          return this.seat(id, b.token);
        }
        const name = cleanName(b.name);
        if (!name || name.length > 20) return json({ error: "Use a name of 1–20 characters." }, 400);
        const id = crypto.randomUUID(), token = crypto.randomUUID() + crypto.randomUUID();
        if (this.record.party) return json({ error: "This table belongs to a lobby. Ask the host for the lobby link." }, 403);
        join(this.s, name, id);
        this.record.sessions[await hash(token)] = id;
        await this.persist();
        this.broadcast();
        return this.seat(id, token);
      }
      if (action === "socket") {
        if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket") return json({ error: "WebSocket required" }, 426);
        const id = this.record.sessions[await hash(url.searchParams.get("token") ?? "")];
        if (!id || !seated(this.s, id)) return json({ error: "This seat has expired." }, 403);
        for (const old of this.ctx.getWebSockets()) if (old.deserializeAttachment().id === id) old.close(4001, "Seat opened in another tab");
        const pair = new WebSocketPair();
        this.ctx.acceptWebSocket(pair[1]);
        pair[1].serializeAttachment({ id });
        this.record.emptyAt = null;
        housekeep(this.record, this.online(), Date.now());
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
      if (typeof message !== "string" || message.length > 4000) throw Error("Message too large.");
      if (!this.s) throw Error("Table closed.");
      const a = JSON.parse(message), id = ws.deserializeAttachment().id, now = Date.now();
      const rate = this.rate.get(id) ?? { time: now, n: 0 };
      if (now - rate.time > 10000) { rate.time = now; rate.n = 0; }
      this.rate.set(id, rate);
      if (++rate.n > 80) throw Error("Please slow down.");
      if (a?.type === "sync") return ws.send(this.frame(id));
      if (removed(this.s, id)) throw Error("You were removed from this game.");
      if (a?.type === "kick" || a?.type === "kickvote") {
        const online = this.online();
        if (a.type === "kick") startKick(this.record, id, this.s.players.find((p) => p.id === a.target)?.id, online, now);
        else castVote(this.record, id, a.vote, a.choice, online, now);
        await this.persist();
        return this.broadcast();
      }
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
        const online = this.online(), to = waitingOn(this.s).filter((w) => w !== id && online.includes(w));
        if (!to.length) throw Error(waitingOn(this.s).includes(id) ? "It is your move." : "Nobody to nudge right now.");
        const prev = this.record.nudge, same = prev && prev.from === id && prev.to.join() === to.join() && now - prev.at < 2000;
        this.record.nudge = { id: (prev?.id ?? 0) + 1, from: id, to, at: now, count: same ? prev.count + 1 : 1 };
        await this.persist();
        return this.broadcast();
      }
      const prev = this.s, next = structuredClone(prev);
      act(next, id, a);
      this.record.state = next;
      housekeep(this.record, this.online(), now);
      await this.persist();
      for (const w of this.ctx.getWebSockets()) if (!seated(next, w.deserializeAttachment()?.id)) w.close(4002, "Removed from the table");
      this.broadcast();
      const events = builtMonuments(prev, next);
      if (events.length) this.announce(events);
    } catch (e) {
      try { ws.send(JSON.stringify({ type: "error", message: e.message })); } catch {}
    }
  }
  async webSocketClose(ws) {
    try { ws.close(); } catch {}
    if (!this.record) return;
    const online = this.online();
    if (!online.length) this.record.emptyAt ??= Date.now();
    else if (!online.includes(this.s.host) && this.s.phase === "lobby") this.s.host = online[0];
    housekeep(this.record, online, Date.now());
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
    if (this.record.botAt && now >= this.record.botAt - 20) {
      this.record.botAt = null;
      const move = nextBotMove(this.s, act, botMoves);
      if (move) this.record.state = move.next;
      await this.persist();
      return this.broadcast();
    }
    await this.persist();
  }
}
