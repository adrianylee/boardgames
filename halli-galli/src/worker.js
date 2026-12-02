// Room plumbing shared by the vanilla tables in this monorepo (see spot-it/src/worker.js).
// One SQLite Durable Object per room; the rules live in ./engine.js.
// Added for Halli Galli: the server measures each seat's round trip, stamps every message on arrival,
// and closes the bell's decision window on a timer (with the storage alarm as the durable fallback).
import { createRoom, join, act, view, waitingOn, settleBell, pushRtt, rttOf, result } from "./engine.js";
import { verify, seatRoom, autoStart, trackResult, flushResults, seatLate, localRequest } from "../../shared/party/server.js";

const json = (v, status = 200) => Response.json(v, { status, headers: { "Cache-Control": "no-store" } });
const hash = async (s) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))))
    .map((x) => x.toString(16).padStart(2, "0")).join("");
const EMPTY_TTL = 30 * 60 * 1000;
const cleanName = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
// A pointer arrives as up to 3 table landmarks (b = bell, dN / pN = seat N's deck / pile), each [key, weight, dx, dy]
// with the offset in card widths (see public/app.js). Anything else is dropped.
const MARK = /^(b|[dp][0-5])$/;
const num = (v, lim) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= lim;
function parseCursor(a) {
  if (a.off) return { off: 1 };
  if (!Array.isArray(a.a) || !a.a.length || a.a.length > 3) return null;
  const marks = [];
  for (const m of a.a) {
    if (!Array.isArray(m) || m.length !== 4 || !MARK.test(m[0]) || !num(m[1], 1) || m[1] < 0 || !num(m[2], 40) || !num(m[3], 40)) return null;
    marks.push([m[0], m[1], m[2], m[3]]);
  }
  return { a: marks };
}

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

// The hub lobby's variant goes through the engine's own settings action, so its check still runs.
const configure = (s, o) => act(s, s.host, { type: "settings", variant: o.variant });

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.rate = new Map();
    this.curRate = new Map();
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
    trackResult(this.record, result, { join: join });
    await this.ctx.storage.put("room", this.record);
    await flushResults(this.record, this.env);
    await this.ctx.storage.put("room", this.record);
    await this.ctx.storage.setAlarm(this.s?.bell ? this.s.bell.closeAt : Date.now() + 60000);
  }
  sockets() { return this.ctx.getWebSockets().map((w) => [w, w.deserializeAttachment() ?? {}]); }
  rtts() { return Object.fromEntries(this.sockets().filter(([, a]) => a.rtt?.length).map(([, a]) => [a.id, rttOf(a.rtt)])); }
  arm() { if (this.s?.bell) setTimeout(() => this.settle(), Math.max(0, this.s.bell.closeAt - Date.now()) + 1); }
  async settle() {
    if (!this.s?.bell) return;
    const next = structuredClone(this.s);
    if (!settleBell(next, Date.now())) return this.arm();
    this.record.state = next;
    await this.persist();
    this.broadcast();
  }
  broadcast() {
    const online = this.online();
    for (const w of this.ctx.getWebSockets()) {
      try { w.send(this.frame(w.deserializeAttachment().id, online)); } catch {}
    }
  }
  // The game view plus table talk (chat and the latest nudge), which live outside the rules engine.
  frame(id, online = this.online()) {
    const idx = (pid) => this.s.players.findIndex((p) => p.id === pid), n = this.record.nudge, rtt = this.rtts();
    return JSON.stringify({ type: "state", state: {
      ...view(this.s, id, online, Date.now()),
      pings: this.s.players.map((p) => (rtt[p.id] == null ? null : Math.round(rtt[p.id]))),
      chat: (this.record.chat ?? []).map((m) => ({ id: m.id, p: idx(m.from), text: m.text })),
      nudge: n ? { id: n.id, from: idx(n.from), to: idx(n.to), count: n.count } : null,
    } });
  }
  waitingOn() { return waitingOn(this.s); }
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
      if (action === "party") {
        const t = await req.json();
        if (!this.record) this.record = { state: seatRoom(t, { createRoom, join, configure }), sessions: {}, emptyAt: Date.now(), party: { m: t.m, g: t.g, auto: t.a !== false, seq: 0, reported: false, outbox: [] } };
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
      const now = Date.now(), a = JSON.parse(message), att = ws.deserializeAttachment(), id = att.id;
      if (a?.type === "cur") return this.relayCursor(ws, id, a, now);
      const rate = this.rate.get(id) ?? { time: now, n: 0 };
      if (now - rate.time > 10000) { rate.time = now; rate.n = 0; }
      this.rate.set(id, rate);
      if (++rate.n > 200) throw Error("Please slow down.");
      if (a?.type === "sync") return ws.send(this.frame(id));
      // Round trip, measured here: the client asks, we stamp and send a probe, the client echoes it straight back.
      if (a?.type === "rt") { const k = (att.k ?? 0) + 1; ws.serializeAttachment({ ...att, k, kAt: now }); return ws.send(JSON.stringify({ type: "rt", k })); }
      if (a?.type === "rtack") {
        if (a.k === att.k && att.kAt) ws.serializeAttachment({ ...att, kAt: 0, rtt: pushRtt(att.rtt, now - att.kAt) });
        return;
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
        const to = this.waitingOn();
        if (!to) throw Error("Nobody to nudge right now.");
        if (to === id) throw Error("It is your move.");
        const prev = this.record.nudge;
        this.record.nudge = { id: (prev?.id ?? 0) + 1, from: id, to, at: now, count: prev && prev.from === id && prev.to === to && now - prev.at < 2000 ? prev.count + 1 : 1 };
        await this.persist();
        return this.broadcast();
      }
      const next = structuredClone(this.s);
      const outcome = act(next, id, a, { now, rtt: this.rtts(), online: this.online() });
      // A flip or ring that was not accepted changes nothing, unless handling it closed an overdue bell window.
      const refused = (a.type === "flip" && outcome !== "flipped") || (a.type === "ring" && outcome !== "rang");
      if (refused) ws.send(JSON.stringify({ type: a.type, result: outcome }));
      if (refused && next.version === this.s.version) return;
      this.record.state = next;
      await this.persist();
      for (const [w, o] of this.sockets()) if (!next.players.some((p) => p.id === o.id)) w.close(4002, "Removed from the table");
      this.broadcast();
      this.arm();
    } catch (e) {
      try { ws.send(JSON.stringify({ type: "error", message: e.message })); } catch {}
    }
  }
  // Pointers are table chatter: passed straight to the other seats, never stored, and kept off the game's move budget.
  relayCursor(ws, id, a, now) {
    const p = this.s.players.findIndex((x) => x.id === id), cur = parseCursor(a);
    if (p < 0 || !cur || this.s.phase === "lobby") return;
    const r = this.curRate.get(id) ?? { time: now, n: 0 };
    if (now - r.time > 1000) { r.time = now; r.n = 0; }
    this.curRate.set(id, r);
    if (++r.n > 40) return;
    const out = JSON.stringify({ type: "cur", p, ...cur });
    for (const w of this.ctx.getWebSockets()) if (w !== ws) try { w.send(out); } catch {}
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
    await this.settle();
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
