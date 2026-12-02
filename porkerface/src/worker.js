// Room plumbing in the house pattern (see long-shot/src/worker.js): one SQLite Durable Object per room, server bots,
// and two relays that are never stored: emotes and where each pig is looking.
import { createRoom, join, act, view, waitingSeat, botToMove, botMove, deadline, tick, result, MAX } from "./engine.js";
import { configure } from "./party-settings.js";
import { verify, seatRoom, autoStart, trackResult, flushResults, seatLate, localRequest } from "../../shared/party/server.js";

const json = (v, status = 200) => Response.json(v, { status, headers: { "Cache-Control": "no-store" } });
const hash = async (s) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))))
    .map((x) => x.toString(16).padStart(2, "0")).join("");
const EMPTY_TTL = 30 * 60 * 1000;
const EMOTES = new Set(["laugh", "angry", "shock", "love", "cry", "smug", ...["cockroach", "mosquito", "fly", "lice", "rat", "scorpion", "spider", "stinkbug"].map((k) => "pest:" + k)]);
const GESTURES = new Set(["point", "shake", "nod", "wave", "roll"]);
const cleanName = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
// Roughly how long each event plays on screen, so a bot never moves before people have seen the last move.
const SCREEN_MS = { start: 2600, place: 900, bid: 900, pass: 600, challenge: 1400, flip: 1300, spice: 3600, discard: 1600,
  eliminated: 6500, success: 2600, round: 1800, offer: 1900, peek: 1300, call: 4200, penalty: 1300, special: 1600, placed: 1500, over: 0,
  hsplay: 1100, hspass: 600, hogshit: 3200, binned: 1400, lastcards: 600, finished: 1500, vote: 0, voted: 600, ballot: 0 };
const screenMs = (e) => SCREEN_MS[e.t] ?? 300;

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
    this.relay = new Map();
    this.holds = new Map();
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
    await this.ctx.storage.setAlarm(Math.min(this.record.botAt ?? Infinity, deadline(this.record.state) ?? Infinity, Date.now() + 60000));
  }
  planBot(sinceSeq = this.s.seq) {
    if (!botToMove(this.s) || !this.online().length) { this.record.botAt = null; return; }
    const shown = this.s.events.filter((e) => e.seq > sinceSeq).reduce((t, e) => t + screenMs(e), 0);
    this.record.botAt = Math.max(Date.now() + Math.min(12000, 700 + shown + Math.random() * 700), (this.s.game?.lockUntil ?? 0) + 60);
  }
  send(out) { for (const w of this.ctx.getWebSockets()) try { w.send(out); } catch {} }
  broadcast() {
    const online = this.online();
    for (const w of this.ctx.getWebSockets()) {
      try { w.send(JSON.stringify({ type: "state", now: Date.now(), state: view(this.s, w.deserializeAttachment().id, online) })); } catch {}
    }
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
        this.record = { state: createRoom(code, name, id), sessions: { [await hash(token)]: id }, emptyAt: Date.now(), botAt: null };
        await this.persist();
        return this.seat(id, token);
      }
      if (action === "party") {
        const t = await req.json();
        // Pepper (the default game) seats six, so a bigger party opens on Hogshit, which seats ten.
        const open = (c, name, id) => { const s = createRoom(c, name, id); if (t.r.length + (t.b ?? 0) > MAX.pepper) s.options.mode = "hs"; return s; };
        if (!this.record) this.record = { state: seatRoom(t, { createRoom: open, join, addBot: (s) => act(s, s.host, { type: "addBot" }), configure }), sessions: {}, emptyAt: Date.now(), botAt: null, party: { m: t.m, g: t.g, auto: t.a !== false, seq: 0, reported: false, outbox: [] } };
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
        this.s.seq++;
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
        const me = this.s.players.find((p) => p.id === id);
        if (me) me.away = false;
        if (!this.record.botAt) this.planBot();
        await this.persist();
        this.broadcast();
        for (const [pid, up] of this.holds) {
          const from = this.s.players.findIndex((p) => p.id === pid);
          if (from >= 0 && up) pair[1].send(JSON.stringify({ type: "hold", from, up }));
        }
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
      const from = this.s.players.findIndex((p) => p.id === id);
      if (["emote", "gesture", "look", "hold"].includes(a?.type)) {
        const last = this.relay.get(id + a.type) ?? 0;
        if (now - last < (a.type === "look" ? 90 : a.type === "hold" ? 150 : 600)) return;
        this.relay.set(id + a.type, now);
        const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));
        const yaw = clamp(a.yaw, -1.6, 1.6), pitch = clamp(a.pitch, -0.8, 0.8);
        let out;
        if (a.type === "emote") { if (!EMOTES.has(a.e)) return; out = { type: "emote", from, e: a.e }; }
        if (a.type === "gesture") { if (!GESTURES.has(a.g)) return; out = { type: "gesture", from, g: a.g, yaw, pitch }; }
        if (a.type === "look") out = { type: "look", from, yaw, pitch, zoom: clamp(a.zoom, 0, 1) };
        // Whether a pig is holding its cards up is part of the table picture, so a late joiner gets it too.
        if (a.type === "hold") { this.holds.set(id, !!a.up); out = { type: "hold", from, up: !!a.up }; }
        const text = JSON.stringify(out);
        for (const w of this.ctx.getWebSockets()) if (w !== ws || a.type === "emote") try { w.send(text); } catch {}
        return;
      }
      const rate = this.rate.get(id) ?? { time: now, n: 0 };
      if (now - rate.time > 10000) { rate.time = now; rate.n = 0; }
      this.rate.set(id, rate);
      if (++rate.n > 80) throw Error("Please slow down.");
      if (a?.type === "sync") return ws.send(JSON.stringify({ type: "state", now: Date.now(), state: view(this.s, id, this.online()) }));
      if (a?.type === "away" && a.on && this.online().includes(this.s.players[a.seat]?.id)) throw Error("That pig is here.");
      const next = structuredClone(this.s), seq = next.seq;
      act(next, id, a, now);
      this.record.state = next;
      this.planBot(seq);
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
    const online = this.online();
    if (!online.length) { this.record.emptyAt ??= Date.now(); this.record.botAt = null; }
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
    if ((deadline(this.s) ?? Infinity) <= now + 20) {
      const next = structuredClone(this.s), seq = next.seq;
      if (tick(next, now + 20)) {
        this.record.state = next;
        this.planBot(seq);
        await this.persist();
        return this.broadcast();
      }
    }
    if (this.record.botAt && now >= this.record.botAt - 20) {
      this.record.botAt = null;
      if (botToMove(this.s)) {
        const next = structuredClone(this.s), seq = next.seq, seat = waitingSeat(next);
        try { act(next, next.players[seat].id, botMove(next, seat), now); } catch { this.planBot(seq); await this.persist(); return; }
        this.record.state = next;
        this.planBot(seq);
        await this.persist();
        return this.broadcast();
      }
    }
    await this.persist();
  }
}
