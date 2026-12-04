// One SQLite Durable Object per table (Room) plus one global Registry that enforces the
// three-saved-lobbies limit. Rules live in ./engine.js. See PROTOCOL.md for the wire format.
import { createRoom, join, act, configure, partyAct, view, waitingOn, result } from "./engine.js";
import { verify, seatRoom, autoStart, trackResult, flushResults, seatLate, localRequest } from "../../shared/party/server.js";

const MAX_SAVED = 3;
const json = (v, status = 200) => Response.json(v, { status, headers: { "Cache-Control": "no-store" } });
const hash = async (s) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))))
    .map((x) => x.toString(16).padStart(2, "0")).join("");
import { roomExpiry } from "../../shared/party/idle-room.js";
const HOST_GRACE = 45000;
const cleanName = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const cleanLobby = (v) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 28);
const validPin = (v) => /^\d{4}$/.test(String(v ?? ""));
const newToken = () => crypto.randomUUID() + crypto.randomUUID();
// Party rosters can repeat a display name, which this engine refuses, so later seats get a number.
const partyJoin = (s, name, id) => {
  let n = name, k = 1;
  while (s.players.some((p) => p.name.toLowerCase() === n.toLowerCase())) n = `${name.slice(0, 17)} ${++k}`;
  join(s, n, id);
};
const registry = (env) => env.REGISTRY.get(env.REGISTRY.idFromName("saved-lobbies"));
const call = (stub, path, body) => stub.fetch(new Request("https://registry.internal" + path, { method: "POST", body: JSON.stringify(body ?? {}) }));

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
      if (url.pathname === "/api/lobbies" && req.method === "GET") return registry(env).fetch(new Request("https://registry.internal/list"));
      // The hub's admin lists or wipes saved campaigns with a request signed by this game's key.
      if (url.pathname === "/api/admin/saves" && req.method === "POST") {
        const t = await verify(env.PARTY_SECRET, (await req.json()).token).catch(() => null);
        if (t?.game !== "the-crew") return json({ error: "Not allowed" }, 403);
        const { lobbies } = await (await registry(env).fetch(new Request("https://registry.internal/list"))).json();
        if (t.action === "list") return json({ saves: lobbies.map((l) => ({ id: l.code, name: l.name, players: l.players, lastPlayed: l.lastPlayed, detail: `${l.completed} missions completed, best mission ${l.highest}` })) });
        if (t.action !== "wipe") return json({ error: "Unknown action" }, 400);
        const codes = Array.isArray(t.ids) ? t.ids.filter((c) => lobbies.some((l) => l.code === c)) : lobbies.map((l) => l.code);
        for (const code of codes) {
          await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(`${url.origin}/api/${code}/wipe`, { method: "POST" }));
          await call(registry(env), "/remove", { code });
        }
        return json({ wiped: codes.length });
      }
      if (/^\/api\/(create|[A-Z]{4}\/(join|claim))$/.test(url.pathname) && !localRequest(req)) return json({ error: "Play this game from the hub lobby." }, 403);
      if (url.pathname === "/api/create" && req.method === "POST") {
        const body = await req.clone().json().catch(() => ({}));
        for (let attempt = 0; attempt < 8; attempt++) {
          const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (v) => String.fromCharCode(65 + (v % 26))).join("");
          const res = await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(`${url.origin}/api/${code}/create`, { method: "POST", body: JSON.stringify({ ...body, _registry: true }), headers: { "Content-Type": "application/json" } }));
          if (res.status !== 409 || !(await res.clone().json()).retry) return res;
        }
        return json({ error: "Please try again." }, 503);
      }
      const m = url.pathname.match(/^\/api\/([A-Z]{4})\/(join|resume|socket|claim)$/);
      if (!m) return json({ error: "Not found" }, 404);
      return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
    } catch {
      return json({ error: "Unable to open the table. Please retry." }, 500);
    }
  },
};

export class Registry {
  constructor(ctx) {
    this.ctx = ctx;
    ctx.blockConcurrencyWhile(async () => { this.lobbies = (await ctx.storage.get("lobbies")) ?? {}; });
  }
  async save() { await this.ctx.storage.put("lobbies", this.lobbies); }
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === "/list") return json({ max: MAX_SAVED, lobbies: Object.values(this.lobbies).sort((a, b) => b.lastPlayed - a.lastPlayed) });
    const b = await req.json();
    if (path === "/reserve") {
      const taken = Object.values(this.lobbies);
      if (this.lobbies[b.code]) return json({ ok: true });
      if (taken.length >= MAX_SAVED) return json({ error: `All ${MAX_SAVED} saved lobbies are in use. Delete one first.`, lobbies: taken }, 409);
      if (taken.some((l) => l.name.toLowerCase() === b.name.toLowerCase())) return json({ error: "A saved lobby already has that name." }, 409);
      this.lobbies[b.code] = { code: b.code, name: b.name, players: [], completed: 0, totalAttempts: 0, loggedTotal: 0, highest: 0, inGame: false, lastPlayed: Date.now(), createdAt: Date.now() };
      await this.save();
      return json({ ok: true });
    }
    if (path === "/update") {
      if (!this.lobbies[b.code]) return json({ ok: false });
      this.lobbies[b.code] = { ...this.lobbies[b.code], ...b.summary, code: b.code };
      await this.save();
      return json({ ok: true });
    }
    if (path === "/remove") { delete this.lobbies[b.code]; await this.save(); return json({ ok: true }); }
    return json({ error: "Not found" }, 404);
  }
}

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env;
    this.rate = new Map();
    ctx.blockConcurrencyWhile(async () => { this.record = (await ctx.storage.get("room")) ?? null; });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }
  get s() { return this.record?.state; }
  online() {
    return [...new Set(this.ctx.getWebSockets().filter((w) => w.readyState === 1).map((w) => w.deserializeAttachment()?.id).filter(Boolean))];
  }
  summary() {
    const s = this.s, p = view(s, null, []).progress;
    return { name: s.lobby.name, players: s.players.map((x) => x.name), completed: p.completed, totalAttempts: p.totalAttempts, loggedTotal: p.loggedTotal, highest: p.highest, inGame: !!(s.game && s.game.stage !== "result" && s.game.attempt > 0), lastPlayed: Date.now() };
  }
  async persist() {
    if (!this.record) return;
    const online = this.online();
    if (online.length) this.record.parked = false;
    const closesAt = roomExpiry(this.record, online);
    autoStart(this.record, online, partyAct);
    trackResult(this.record, result, { join: partyJoin });
    await this.ctx.storage.put("room", this.record);
    await flushResults(this.record, this.env);
    await this.ctx.storage.put("room", this.record);
    const g = this.s.game, deadline = g?.stage === "play" && g.timer?.running ? g.timer.deadline : null;
    const parked = this.record.parked && this.s.lobby.persistent;
    const hostGone = online.length && this.record.hostLeftAt ? this.record.hostLeftAt + HOST_GRACE + 1000 : null;
    const retryAt = this.record.party?.outbox?.length ? Date.now() + 60_000 : null;
    const next = [parked ? null : deadline, parked ? null : closesAt, hostGone, retryAt].filter(Boolean);
    if (next.length) await this.ctx.storage.setAlarm(Math.min(...next));
    if (this.s.lobby.persistent) {
      const sum = this.summary(), key = JSON.stringify({ ...sum, lastPlayed: 0 });
      if (key !== this.lastSummary) { this.lastSummary = key; try { await call(registry(this.env), "/update", { code: this.s.code, summary: sum }); } catch {} }
    }
  }
  broadcast() {
    const online = this.online();
    for (const w of this.ctx.getWebSockets()) {
      try { w.send(this.frame(w.deserializeAttachment().id, online)); } catch {}
    }
  }
  frame(id, online = this.online()) {
    return JSON.stringify({ type: "state", state: { ...view(this.s, id, online), serverNow: Date.now(), waitingOn: waitingOn(this.s) === id } });
  }
  seat(id, token) { return json({ code: this.s.code, id, token }); }
  async mint(id) {
    const token = newToken();
    this.record.sessions[await hash(token)] = id;
    await this.persist();
    return token;
  }
  async fetch(req) {
    try {
      const url = new URL(req.url), [, , code, action] = url.pathname.split("/");
      if (action === "wipe") {
        for (const w of this.ctx.getWebSockets()) try { w.close(4004, "This saved lobby was reset"); } catch {}
        this.record = null;
        await this.ctx.storage.deleteAll();
        return json({ ok: true });
      }
      if (action === "create") {
        if (this.record) return json({ error: "Code occupied", retry: true }, 409);
        const b = await req.json(), name = cleanName(b.name);
        if (!name || name.length > 20) return json({ error: "Use a name of 1–20 characters." }, 400);
        const save = b.save ?? null;
        let lobbyName = null, pinHash = null;
        if (save) {
          lobbyName = cleanLobby(save.name);
          if (!lobbyName) return json({ error: "Give the saved lobby a name." }, 400);
          if (!validPin(save.pin)) return json({ error: "The lobby PIN is 4 digits." }, 400);
          const r = await call(registry(this.env), "/reserve", { code, name: lobbyName });
          if (r.status !== 200) return r;
          pinHash = await hash(code + ":" + save.pin);
        }
        const id = crypto.randomUUID(), token = newToken();
        const state = createRoom(code, name, id);
        state.lobby = { name: lobbyName, persistent: !!save };
        this.record = { state, sessions: { [await hash(token)]: id }, emptyAt: Date.now(), pinHash, pinFails: { n: 0, until: 0 } };
        await this.persist();
        return this.seat(id, token);
      }
      if (action === "party") {
        const t = await req.json();
        if (!this.record) {
          const state = seatRoom(t, { createRoom, join: partyJoin, configure });
          this.record = { state, sessions: {}, emptyAt: Date.now(), pinHash: null, pinFails: { n: 0, until: 0 }, party: { m: t.m, g: t.g, auto: t.a !== false, seq: 0, reported: false, outbox: [] } };
        }
        if (this.record.party?.m !== t.m) return json({ error: "That room code is busy. Return to the lobby and start again." }, 409);
        if (!this.s.players.some((p) => p.id === t.you)) { const no = seatLate(this.record, t, { join: partyJoin }); if (no) return json({ error: no }, 403); }
        const token = await this.mint(t.you);
        return this.seat(t.you, token);
      }
      if (!this.record) return json({ error: "That table does not exist or has closed." }, 404);
      if (action === "join" || action === "resume" || action === "claim") {
        if (req.method !== "POST") return json({ error: "POST required" }, 405);
        const b = await req.json();
        if (action === "resume") {
          const id = this.record.sessions[await hash(String(b.token ?? ""))];
          if (!id || !this.s.players.some((p) => p.id === id)) return json({ error: "This seat has expired." }, 403);
          return this.seat(id, b.token);
        }
        if (action === "claim") {
          if (!this.s.lobby.persistent) return json({ error: "This table is not a saved lobby." }, 400);
          const f = this.record.pinFails, now = Date.now();
          if (f.until > now) return json({ error: `Too many wrong PINs. Try again in ${Math.ceil((f.until - now) / 1000)}s.` }, 429);
          if ((await hash(this.s.code + ":" + String(b.pin ?? ""))) !== this.record.pinHash) {
            f.n++;
            if (f.n >= 5) { f.n = 0; f.until = now + 60000; }
            await this.persist();
            return json({ error: "Wrong PIN." }, 403);
          }
          f.n = 0;
          if (Number.isInteger(b.seat) && this.s.players[b.seat]) {
            const token = await this.mint(this.s.players[b.seat].id);
            return this.seat(this.s.players[b.seat].id, token);
          }
          const name = cleanName(b.name);
          if (!name || name.length > 20) return json({ error: "Pick a seat or enter a name of 1–20 characters." }, 400);
          const id = crypto.randomUUID();
          join(this.s, name, id);
          const token = await this.mint(id);
          this.broadcast();
          return this.seat(id, token);
        }
        const name = cleanName(b.name);
        if (!name || name.length > 20) return json({ error: "Use a name of 1–20 characters." }, 400);
        if (this.s.lobby.persistent) return json({ error: "This is a saved lobby. Claim a seat with the PIN." }, 403);
        if (this.record.party) return json({ error: "This table belongs to a lobby. Ask the host for the lobby link." }, 403);
        const id = crypto.randomUUID();
        join(this.s, name, id);
        const token = await this.mint(id);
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
        if (id === this.s.host) this.record.hostLeftAt = null;
        else this.promoteIfHostGone(id);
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
      if (a?.type === "congrats") return;
      const rate = this.rate.get(id) ?? { time: now, n: 0 };
      if (now - rate.time > 10000) { rate.time = now; rate.n = 0; }
      this.rate.set(id, rate);
      if (++rate.n > 80) throw Error("Please slow down.");
      if (a?.type === "sync") return ws.send(this.frame(id));
      if (a?.type === "ping") return;
      if (a?.type === "save" || a?.type === "forget") return await this.saveOrForget(a, id);
      const next = structuredClone(this.s);
      act(next, id, a, { now, online: new Set(this.online()) });
      this.record.state = next;
      await this.persist();
      for (const w of this.ctx.getWebSockets()) if (!next.players.some((p) => p.id === w.deserializeAttachment()?.id)) w.close(4002, "Removed from the table");
      this.broadcast();
    } catch (e) {
      try { ws.send(JSON.stringify({ type: "error", message: e.message })); } catch {}
    }
  }
  async saveOrForget(a, id) {
    if (this.s.host !== id) throw Error("Only the host can do that.");
    if (this.record.party) throw Error("Lobby tables are kept by the lobby, not saved here.");
    if (a.type === "save") {
      if (this.s.lobby.persistent) throw Error("This lobby is already saved.");
      const name = cleanLobby(a.name);
      if (!name) throw Error("Give the saved lobby a name.");
      if (!validPin(a.pin)) throw Error("The lobby PIN is 4 digits.");
      const r = await call(registry(this.env), "/reserve", { code: this.s.code, name });
      if (r.status !== 200) throw Error((await r.json()).error);
      this.s.lobby = { name, persistent: true };
      this.record.pinHash = await hash(this.s.code + ":" + a.pin);
      this.record.pinFails = { n: 0, until: 0 };
    } else {
      if (!this.s.lobby.persistent) throw Error("This lobby is not saved.");
      await call(registry(this.env), "/remove", { code: this.s.code });
      this.s.lobby = { name: null, persistent: false };
      this.record.pinHash = null;
      this.record.emptyAt = this.online().length ? null : Date.now();
    }
    await this.persist();
    this.broadcast();
  }
  async webSocketClose(ws) {
    try { ws.close(); } catch {}
    if (!this.record) return;
    const online = this.online();
    if (!online.length) this.record.emptyAt ??= Date.now();
    else if (!online.includes(this.s.host)) this.record.hostLeftAt ??= Date.now();
    await this.persist();
    this.broadcast();
  }
  promoteIfHostGone(candidate) {
    const r = this.record;
    if (this.online().includes(this.s.host)) { r.hostLeftAt = null; return; }
    r.hostLeftAt ??= Date.now();
    if (Date.now() - r.hostLeftAt >= HOST_GRACE && candidate) { this.s.host = candidate; r.hostLeftAt = null; }
  }
  async webSocketError(ws) { return this.webSocketClose(ws); }
  async alarm() {
    if (!this.record) return;
    const now = Date.now(), on = this.online();
    const closesAt = roomExpiry(this.record, on, now);
    if (closesAt !== null && closesAt <= now) {
      if (!this.s.lobby.persistent) {
        this.record = null;
        await this.ctx.storage.deleteAll();
        return;
      }
      // Keep explicitly saved progress while taking the inactive table off its live timers.
      if (!this.record.parked || this.record.party?.outbox?.length) {
        this.record.parked = true;
        await this.persist();
      }
      return;
    }
    const g = this.s.game;
    if (g?.stage === "play" && g.timer?.running && now >= g.timer.deadline) {
      const next = structuredClone(this.s);
      act(next, next.players[0].id, { type: "tick" }, { now });
      this.record.state = next;
      this.broadcast();
    }
    if (on.length && !on.includes(this.s.host)) this.promoteIfHostGone(on[0]);
    if (on.length) this.broadcast();
    await this.persist();
  }
}

