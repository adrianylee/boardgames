// Room plumbing in the shape of no-thanks/src/worker.js: one SQLite Durable Object per room, rules in ./engine.js.
// Presence is the worker's job: a seat with no open socket for GRACE ms counts as away, and the engine skips it.
import { createRoom, join, act, settle, view, waitingOn, result } from "./engine.js";
import { verify, seatRoom, autoStart, trackResult, flushResults, seatLate, localRequest } from "../../shared/party/server.js";

const json = (v, status = 200) => Response.json(v, { status, headers: { "Cache-Control": "no-store" } });
const hash = async (s) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))))
    .map((x) => x.toString(16).padStart(2, "0")).join("");
const EMPTY_TTL = 30 * 60 * 1000;
const GRACE = 6000;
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
    this.cheer = { n: 0, at: 0, by: new Map() };
    this.inkAt = new Map();
    ctx.blockConcurrencyWhile(async () => { this.record = (await ctx.storage.get("room")) ?? null; });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }
  get s() { return this.record?.state; }
  online() {
    return [...new Set(this.ctx.getWebSockets().filter((w) => w.readyState === 1).map((w) => w.deserializeAttachment()?.id).filter(Boolean))];
  }
  away(online = this.online()) {
    const on = new Set(online), now = Date.now(), off = this.record.offAt ?? {};
    return new Set(this.s.players.filter((p) => !on.has(p.id) && now - (off[p.id] ?? 0) >= GRACE).map((p) => p.id));
  }
  async persist() {
    if (!this.record) return;
    autoStart(this.record, this.online(), act);
    trackResult(this.record, result, { join: join });
    await this.ctx.storage.put("room", this.record);
    await flushResults(this.record, this.env);
    await this.ctx.storage.put("room", this.record);
    const now = Date.now(), pending = Object.values(this.record.offAt ?? {}).map((t) => t + GRACE + 100).filter((t) => t > now);
    await this.ctx.storage.setAlarm(Math.min(now + 60000, ...pending));
  }
  sendAll(text) { for (const w of this.ctx.getWebSockets()) try { w.send(text); } catch {} }
  broadcast() {
    const online = this.online(), away = this.away(online);
    for (const w of this.ctx.getWebSockets()) {
      try { w.send(this.frame(w.deserializeAttachment().id, online, away)); } catch {}
    }
  }
  frame(id, online = this.online(), away = this.away(online)) {
    const n = this.record.nudge;
    return JSON.stringify({ type: "state", state: { ...view(this.s, id, online, away), nudge: n ? { id: n.id, from: n.from, to: n.to, count: n.count } : null } });
  }
  seat(id, token) { return json({ code: this.s.code, id, token }); }
  settle() { settle(this.s, this.away()); }
  async fetch(req) {
    try {
      const url = new URL(req.url), [, , code, action] = url.pathname.split("/");
      if (action === "create") {
        if (this.record) return json({ error: "Code occupied" }, 409);
        const name = cleanName((await req.json()).name);
        if (!name || name.length > 20) return json({ error: "Use a name of 1–20 characters." }, 400);
        const id = crypto.randomUUID(), token = crypto.randomUUID() + crypto.randomUUID();
        this.record = { state: createRoom(code, name, id), sessions: { [await hash(token)]: id }, offAt: { [id]: Date.now() }, emptyAt: Date.now() };
        await this.persist();
        return this.seat(id, token);
      }
      if (action === "party") {
        const t = await req.json();
        if (!this.record) {
          const state = seatRoom(t, { createRoom, join, configure: (s, o) => act(s, s.host, { type: "opts", target: o.target }) });
          this.record = { state, sessions: {}, offAt: Object.fromEntries(state.players.map((p) => [p.id, Date.now()])), emptyAt: Date.now(), party: { m: t.m, g: t.g, auto: t.a !== false, seq: 0, reported: false, outbox: [] } };
        }
        if (this.record.party?.m !== t.m) return json({ error: "That room code is busy. Return to the lobby and start again." }, 409);
        if (!this.s.players.some((p) => p.id === t.you)) { const no = seatLate(this.record, t, { join: join }); if (no) return json({ error: no }, 403); }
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
          if (!id || !this.s.players.some((p) => p.id === id)) return json({ error: "This seat has expired." }, 403);
          return this.seat(id, b.token);
        }
        const name = cleanName(b.name);
        if (!name || name.length > 20) return json({ error: "Use a name of 1–20 characters." }, 400);
        const id = crypto.randomUUID(), token = crypto.randomUUID() + crypto.randomUUID();
        if (this.record.party) return json({ error: "This table belongs to a lobby. Ask the host for the lobby link." }, 403);
        join(this.s, name, id);
        this.record.sessions[await hash(token)] = id;
        (this.record.offAt ??= {})[id] = Date.now();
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
        delete this.record.offAt?.[id];
        this.settle();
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
      if (typeof message !== "string" || message.length > 40000) throw Error("Message too large.");
      if (!this.s) throw Error("Table closed.");
      const a = JSON.parse(message), id = ws.deserializeAttachment().id, now = Date.now();
      // Congratulations and the "is drawing" pen are table chatter: relayed, never stored.
      if (a?.type === "congrats") {
        if (this.s.phase !== "over" || now - (this.cheer.by.get(id) ?? 0) < 150) return;
        this.cheer.by.set(id, now);
        this.cheer.n = now - this.cheer.at < 2000 ? this.cheer.n + 1 : 1;
        this.cheer.at = now;
        return this.sendAll(JSON.stringify({ type: "congrats", n: this.cheer.n, from: id }));
      }
      if (a?.type === "ink") {
        const r = this.s.round;
        if (r?.stage !== "draw" || r.order[r.turn] !== id) return;
        if (now - (this.inkAt.get(id) ?? 0) < 200) return;
        this.inkAt.set(id, now);
        return this.sendAll(JSON.stringify({ type: "ink", from: id, on: !!a.on }));
      }
      const rate = this.rate.get(id) ?? { time: now, n: 0 };
      if (now - rate.time > 10000) { rate.time = now; rate.n = 0; }
      this.rate.set(id, rate);
      if (++rate.n > 60) throw Error("Please slow down.");
      if (a?.type === "sync") return ws.send(this.frame(id));
      if (a?.type === "nudge") {
        const to = waitingOn(this.s, this.away());
        if (!to.length) throw Error("Nobody to nudge right now.");
        if (to.includes(id)) throw Error("The table is waiting on you.");
        const prev = this.record.nudge, same = prev && prev.from === id && prev.to.join() === to.join() && now - prev.at < 2000;
        this.record.nudge = { id: (prev?.id ?? 0) + 1, from: id, to, at: now, count: same ? prev.count + 1 : 1 };
        await this.persist();
        return this.broadcast();
      }
      const next = structuredClone(this.s);
      act(next, id, a, { away: this.away() });
      this.record.state = next;
      await this.persist();
      for (const w of this.ctx.getWebSockets()) if (!next.players.some((p) => p.id === w.deserializeAttachment()?.id)) w.close(4002, "Removed from the table");
      this.broadcast();
    } catch (e) {
      try { ws.send(JSON.stringify({ type: "error", message: e.message })); } catch {}
    }
  }
  async webSocketClose(ws) {
    try { ws.close(); } catch {}
    if (!this.record) return;
    const online = this.online(), id = ws.deserializeAttachment()?.id;
    if (id && !online.includes(id)) (this.record.offAt ??= {})[id] = Date.now();
    if (!online.length) this.record.emptyAt ??= Date.now();
    else if (!online.includes(this.s.host)) this.s.host = online.find((pid) => this.s.players.some((p) => p.id === pid)) ?? this.s.host;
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
    this.settle();
    await this.persist();
    this.broadcast();
  }
}
