// Room plumbing shared by the vanilla tables in this monorepo (see spot-it/src/worker.js).
// One SQLite Durable Object per room; the rules live in ./engine.js. Timers (the slap window, the
// reveal, the challenge grace, the disconnect grace) run on the Durable Object alarm.
import { createRoom, join, act, view, waitingOn, tick, nextDue, setAway } from "./engine.js";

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
  constructor(ctx) {
    this.ctx = ctx;
    this.rate = new Map();
    this.curAt = new Map();
    ctx.blockConcurrencyWhile(async () => { this.record = (await ctx.storage.get("room")) ?? null; });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }
  get s() { return this.record?.state; }
  online() {
    return [...new Set(this.ctx.getWebSockets().filter((w) => w.readyState === 1).map((w) => w.deserializeAttachment()?.id).filter(Boolean))];
  }
  async persist() {
    if (!this.record) return;
    await this.ctx.storage.put("room", this.record);
    const due = nextDue(this.s);
    await this.ctx.storage.setAlarm(Math.min(Date.now() + 60000, due ?? Infinity));
  }
  broadcast() {
    const online = this.online();
    for (const w of this.ctx.getWebSockets()) {
      const id = w.deserializeAttachment().id;
      if (!this.s.players.some((p) => p.id === id)) { try { w.close(4002, "Removed from the table"); } catch {} continue; }
      try { w.send(this.frame(id, online)); } catch {}
    }
  }
  frame(id, online = this.online()) {
    const idx = (pid) => this.s.players.findIndex((p) => p.id === pid), n = this.record.nudge;
    return JSON.stringify({ type: "state", state: {
      ...view(this.s, id, online, Date.now()),
      chat: (this.record.chat ?? []).map((m) => ({ id: m.id, p: idx(m.from), name: m.name, text: m.text })),
      nudge: n ? { id: n.id, from: idx(n.from), to: idx(n.to), count: n.count } : null,
    } });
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
        this.record = { state: createRoom(code, name, id), sessions: { [await hash(token)]: id }, emptyAt: Date.now() };
        await this.persist();
        return this.seat(id, token);
      }
      if (!this.record) return json({ error: "That table does not exist or has closed." }, 404);
      if (action === "join" || action === "resume") {
        if (req.method !== "POST") return json({ error: "POST required" }, 405);
        const b = await req.json();
        if (action === "resume") {
          const id = this.record.sessions[await hash(String(b.token ?? ""))];
          if (!id || !this.s.players.some((p) => p.id === id)) return json({ error: "This seat has expired." }, 403);
          return this.seat(id, b.token);
        }
        const name = cleanName(b.name);
        if (!name || name.length > 20) return json({ error: "Use a name of 1–20 characters." }, 400);
        const id = crypto.randomUUID(), token = crypto.randomUUID() + crypto.randomUUID();
        join(this.s, name, id);
        this.record.sessions[await hash(token)] = id;
        await this.persist();
        this.broadcast();
        return this.seat(id, token);
      }
      if (action === "socket") {
        if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket") return json({ error: "WebSocket required" }, 426);
        const id = this.record.sessions[await hash(url.searchParams.get("token") ?? "")];
        if (!id || !this.s.players.some((p) => p.id === id)) return json({ error: "This seat has expired." }, 403);
        for (const old of this.ctx.getWebSockets()) if (old.deserializeAttachment().id === id) old.close(4001, "Seat opened in another tab");
        const pair = new WebSocketPair();
        this.ctx.acceptWebSocket(pair[1]);
        pair[1].serializeAttachment({ id });
        this.record.emptyAt = null;
        setAway(this.s, id, null);
        await this.persist();
        this.broadcast();
        return new Response(null, { status: 101, webSocket: pair[0] });
      }
      return json({ error: "Not found" }, 404);
    } catch (e) {
      return json({ error: e.message }, 400);
    }
  }
  // Cursor positions are relayed straight to the other sockets and never stored.
  relayCursor(ws, id, a) {
    const now = Date.now();
    if (now - (this.curAt.get(id) ?? 0) < 30) return;
    this.curAt.set(id, now);
    const p = this.s.players.findIndex((q) => q.id === id);
    const num = (v, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null);
    const ang = num(a.a, -10, 10), k = num(a.k, 0, 4);
    const msg = JSON.stringify({ type: "cur", p, a: ang, k });
    for (const w of this.ctx.getWebSockets()) if (w !== ws) { try { w.send(msg); } catch {} }
  }
  async webSocketMessage(ws, message) {
    try {
      if (typeof message !== "string" || message.length > 2000) throw Error("Message too large.");
      if (!this.s) throw Error("Table closed.");
      const a = JSON.parse(message), id = ws.deserializeAttachment().id, now = Date.now();
      if (a?.type === "cur") return this.relayCursor(ws, id, a);
      const rate = this.rate.get(id) ?? { time: now, n: 0 };
      if (now - rate.time > 10000) { rate.time = now; rate.n = 0; }
      this.rate.set(id, rate);
      if (++rate.n > 120) throw Error("Please slow down.");
      if (a?.type === "sync") return ws.send(this.frame(id));
      if (a?.type === "chat") {
        const text = String(a.text ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
        if (!text) return;
        const chat = (this.record.chat ??= []);
        const name = this.s.players.find((p) => p.id === id)?.name ?? "?";
        chat.push({ id: (chat.at(-1)?.id ?? 0) + 1, from: id, name, text });
        if (chat.length > 120) chat.splice(0, chat.length - 120);
        await this.persist();
        return this.broadcast();
      }
      if (a?.type === "nudge") {
        const to = waitingOn(this.s);
        if (!to) throw Error("Nobody to nudge right now.");
        if (to === id) throw Error("It's your turn!");
        const prev = this.record.nudge;
        this.record.nudge = { id: (prev?.id ?? 0) + 1, from: id, to, at: now, count: prev && prev.from === id && prev.to === to && now - prev.at < 1500 ? prev.count + 1 : 1 };
        await this.persist();
        return this.broadcast();
      }
      const next = structuredClone(this.s);
      tick(next, now);
      act(next, id, a, now);
      this.record.state = next;
      await this.persist();
      this.broadcast();
    } catch (e) {
      try { ws.send(JSON.stringify({ type: "error", message: e.message })); } catch {}
    }
  }
  async webSocketClose(ws) {
    try { ws.close(); } catch {}
    if (!this.record) return;
    const online = this.online(), id = ws.deserializeAttachment()?.id;
    if (id && !online.includes(id)) setAway(this.s, id, Date.now());
    if (!online.length) this.record.emptyAt ??= Date.now();
    else if (!online.includes(this.s.host)) this.s.host = online[0];
    await this.persist();
    this.broadcast();
  }
  async webSocketError(ws) { return this.webSocketClose(ws); }
  async alarm() {
    if (!this.record) return;
    const now = Date.now(), online = this.online();
    let changed = false;
    for (let i = 0; i < 16 && tick(this.s, now); i++) changed = true;
    if (!online.length) this.record.emptyAt ??= now;
    if (this.record.emptyAt && now - this.record.emptyAt >= EMPTY_TTL) {
      this.record = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.persist();
    if (changed) this.broadcast();
  }
}
