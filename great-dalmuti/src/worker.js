// Room plumbing shared by the vanilla tables in this monorepo (see no-thanks/src/worker.js).
// One SQLite Durable Object per room; the rules live in ./engine.js.
// A seat the table is waiting on whose player is offline is played automatically (a pass, or the worst cards),
// so the table keeps moving; the player gets their seat back by reconnecting with the same token.
import { createRoom, join, leave, act, view, waitingOn, autoMove, result } from "./engine.js";
import { botMoves } from "./bot.js";
import { configure } from "./party-settings.js";
import { verify, seatRoom, seatLate, autoStart, trackResult, flushResults, localRequest } from "../../shared/party/server.js";
import { addBot, nextBotMove, BOT_DELAY } from "../../shared/party/bots.js";

const json = (v, status = 200) => Response.json(v, { status, headers: { "Cache-Control": "no-store" } });
const hash = async (s) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))))
    .map((x) => x.toString(16).padStart(2, "0")).join("");
const EMPTY_TTL = 30 * 60 * 1000;
const AWAY_WAIT = 2600, AWAY_CHAIN = 1100;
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
    ctx.blockConcurrencyWhile(async () => { this.record = (await ctx.storage.get("room")) ?? null; });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }
  get s() { return this.record?.state; }
  online() {
    return [...new Set(this.ctx.getWebSockets().filter((w) => w.readyState === 1).map((w) => w.deserializeAttachment()?.id).filter(Boolean))];
  }
  known(id) { return this.s.players.some((p) => p.id === id) || this.s.pending.some((p) => p.id === id); }
  // Ids the table waits on whose players are offline. Nobody is auto-played while the whole room is empty.
  awayWaiting() {
    const online = this.online();
    if (!online.length || !this.s || this.s.phase === "lobby" || this.s.phase === "over") return [];
    return waitingOn(this.s).filter((id) => !online.includes(id) && !this.s.players.some((p) => p.id === id && p.bot));
  }
  async persist() {
    if (!this.record) return;
    const r = this.record, now = Date.now();
    autoStart(r, this.online(), act);
    trackResult(r, result, { join });
    if (this.awayWaiting().length) r.autoAt ??= now + (r.chain ? AWAY_CHAIN : AWAY_WAIT);
    else r.autoAt = null;
    await this.ctx.storage.put("room", r);
    await flushResults(r, this.env);
    await this.ctx.storage.put("room", r);
    // A bot owes a move: book it, unless nobody is watching (bots wait for people, never the other way round).
    r.botAt = this.online().length && nextBotMove(this.s, act, botMoves) ? (r.botAt ?? now + BOT_DELAY) : null;
    const due = [r.autoAt, r.botAt].filter(Boolean);
    await this.ctx.storage.setAlarm(due.length ? Math.max(Math.min(...due), now + 10) : now + 60000);
  }
  broadcast() {
    const online = this.online();
    for (const w of this.ctx.getWebSockets()) {
      try { w.send(this.frame(w.deserializeAttachment().id, online)); } catch {}
    }
  }
  // The game view plus the latest nudge, which lives outside the rules engine.
  frame(id, online = this.online()) {
    const idx = (pid) => this.s.players.findIndex((p) => p.id === pid), n = this.record.nudge;
    return JSON.stringify({ type: "state", state: {
      ...view(this.s, id, online),
      nudge: n ? { id: n.id, from: idx(n.from), to: n.to.map(idx), count: n.count } : null,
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
        const seed = crypto.getRandomValues(new Uint32Array(1))[0];
        this.record = { state: createRoom(code, name, id, seed), sessions: { [await hash(token)]: id }, emptyAt: Date.now() };
        await this.persist();
        return this.seat(id, token);
      }
      if (action === "party") {
        const t = await req.json();
        if (!this.record) this.record = { state: seatRoom(t, { createRoom, join, addBot: (s) => addBot(s, join, t.bl), configure }), sessions: {}, emptyAt: Date.now(), party: { m: t.m, g: t.g, auto: t.a !== false, seq: 0, reported: false, outbox: [] } };
        if (this.record.party?.m !== t.m) return json({ error: "That room code is busy. Return to the lobby and start again." }, 409);
        if (!this.known(t.you)) { const no = seatLate(this.record, t, { join }); if (no) return json({ error: no }, 403); }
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
          if (!id || !this.known(id)) return json({ error: "This seat has expired." }, 403);
          return this.seat(id, b.token);
        }
        const name = cleanName(b.name);
        if (!name || name.length > 20) return json({ error: "Use a name of 1–20 characters." }, 400);
        const id = crypto.randomUUID(), token = crypto.randomUUID() + crypto.randomUUID();
        if (this.record.party) return json({ error: "This table belongs to a lobby. Ask the host for the lobby link." }, 403);
        const next = structuredClone(this.s);
        join(next, name, id);
        this.record.state = next;
        this.record.sessions[await hash(token)] = id;
        await this.persist();
        this.broadcast();
        return this.seat(id, token);
      }
      if (action === "socket") {
        if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket") return json({ error: "WebSocket required" }, 426);
        const id = this.record.sessions[await hash(url.searchParams.get("token") ?? "")];
        if (!id || !this.known(id)) return json({ error: "This seat has expired." }, 403);
        for (const old of this.ctx.getWebSockets()) if (old.deserializeAttachment().id === id) old.close(4001, "Seat opened in another tab");
        const pair = new WebSocketPair();
        this.ctx.acceptWebSocket(pair[1]);
        pair[1].serializeAttachment({ id });
        this.record.emptyAt = null;
        this.record.autoAt = null;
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
      // Congratulations are table chatter: not stored, never replayed on reload, one press per 150 ms per player.
      if (a?.type === "congrats") {
        if (this.s.phase !== "over" || now - (this.cheer.by.get(id) ?? 0) < 150) return;
        this.cheer.by.set(id, now);
        this.cheer.n = now - this.cheer.at < 2000 ? this.cheer.n + 1 : 1;
        this.cheer.at = now;
        const out = JSON.stringify({ type: "congrats", n: this.cheer.n, from: this.s.players.findIndex((p) => p.id === id) });
        for (const w of this.ctx.getWebSockets()) try { w.send(out); } catch {}
        return;
      }
      const rate = this.rate.get(id) ?? { time: now, n: 0 };
      if (now - rate.time > 10000) { rate.time = now; rate.n = 0; }
      this.rate.set(id, rate);
      if (++rate.n > 60) throw Error("Please slow down.");
      if (a?.type === "sync") return ws.send(this.frame(id));
      if (a?.type === "nudge") {
        // Nudge everyone the table waits on who is online; an away player cannot feel it and is auto-played soon anyway.
        const online = this.online(), waiting = this.waitingOn(), to = waiting.filter((pid) => pid !== id && online.includes(pid));
        if (!to.length) throw Error(waiting.includes(id) ? "It is your move." : "Nobody to nudge right now.");
        const prev = this.record.nudge;
        this.record.nudge = { id: (prev?.id ?? 0) + 1, from: id, to, at: now, count: prev && prev.from === id && prev.to.join() === to.join() && now - prev.at < 2000 ? prev.count + 1 : 1 };
        await this.persist();
        return this.broadcast();
      }
      if (a?.type === "leave") {
        const next = structuredClone(this.s);
        if (!leave(next, id)) throw Error("You can only leave from the lobby.");
        this.record.state = next;
        for (const [k, v] of Object.entries(this.record.sessions)) if (v === id) delete this.record.sessions[k];
        await this.persist();
        for (const w of this.ctx.getWebSockets()) if (w.deserializeAttachment()?.id === id) w.close(4002, "Left the table");
        return this.broadcast();
      }
      const next = structuredClone(this.s);
      act(next, id, a);
      this.record.state = next;
      this.record.chain = false;
      this.record.autoAt = null;
      await this.persist();
      const here = (pid) => next.players.some((p) => p.id === pid) || next.pending.some((p) => p.id === pid);
      for (const w of this.ctx.getWebSockets()) if (!here(w.deserializeAttachment()?.id)) w.close(4002, "Removed from the table");
      this.broadcast();
    } catch (e) {
      try { ws.send(JSON.stringify({ type: "error", message: e.message })); } catch {}
    }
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
    const now = Date.now(), r = this.record;
    if (!this.online().length) r.emptyAt ??= now;
    if (r.emptyAt && now - r.emptyAt >= EMPTY_TTL) {
      this.record = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    if (r.botAt && now >= r.botAt - 20) {
      r.botAt = null;
      const move = nextBotMove(this.s, act, botMoves);
      if (move) r.state = move.next;
      await this.persist();
      return this.broadcast();
    }
    if (r.autoAt && now >= r.autoAt - 20) {
      r.autoAt = null;
      const [away] = this.awayWaiting();
      if (away) {
        try {
          const next = structuredClone(this.s);
          act(next, away, autoMove(next, away));
          r.state = next;
          r.chain = true;
          await this.persist();
          return this.broadcast();
        } catch { r.chain = false; }
      }
    }
    await this.persist();
  }
}
