import {
  createRoom,
  join,
  act,
  partyAct,
  partyConfigure,
  view,
  expireTimer,
  expireVotes,
  result,
} from "./engine.js";
import { verify, seatRoom, seatLate, autoStart, trackResult, flushResults, localRequest } from "../../shared/party/server.js";
const json = (v, status = 200) =>
  Response.json(v, { status, headers: { "Cache-Control": "no-store" } });
const hash = async (s) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
  )
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: new TextEncoder().encode(salt),
      iterations: 10000,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits)).join(",");
}
function cookie(req, name) {
  return req.headers
    .get("Cookie")
    ?.split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(name + "="))
    ?.slice(name.length + 1);
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    if (req.headers.get("Origin") && req.headers.get("Origin") !== url.origin)
      return json({ error: "Origin rejected" }, 403);
    try {
      if (url.pathname === "/api/party/seat" && req.method === "POST") {
        const ticket = await verify(env.PARTY_SECRET, (await req.json()).token);
        return env.ROOMS.get(env.ROOMS.idFromName(ticket.c)).fetch(
          new Request(`${url.origin}/api/${ticket.c}/party`, {
            method: "POST",
            body: JSON.stringify(ticket),
          }),
        );
      }
      if (/^\/api\/(create|[A-Z]{4}\/join)$/.test(url.pathname) && !localRequest(req)) return json({ error: "Play this game from the hub lobby." }, 403);
      if (url.pathname === "/api/create" && req.method === "POST") {
        for (let attempt = 0; attempt < 8; attempt++) {
          const code = Array.from(
            crypto.getRandomValues(new Uint8Array(4)),
            (v) => String.fromCharCode(65 + (v % 26)),
          ).join("");
          const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
          const response = await stub.fetch(
            new Request(url.origin + "/api/" + code + "/create", req.clone()),
          );
          if (response.status !== 409) return response;
        }
        return json({ error: "Please try again." }, 503);
      }
      const match = url.pathname.match(
        /^\/api\/([A-Z]{4})\/(join|resume|socket|leave)$/,
      );
      if (!match) return json({ error: "Not found" }, 404);
      return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(req);
    } catch (e) {
      if (url.pathname === "/api/party/seat") return json({ error: e.message }, 400);
      return json({ error: "Unable to open table. Please retry." }, 500);
    }
  },
};
export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.rate = new Map();
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get("room");
      this.record = saved?.chunks
        ? JSON.parse(
            (
              await Promise.all(
                Array.from({ length: saved.chunks }, (_, i) =>
                  ctx.storage.get("room-" + i),
                ),
              )
            ).join(""),
          )
        : (saved ?? null);
    });
    ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair("ping", "pong"),
    );
  }
  get s() {
    return this.record?.state;
  }
  online() {
    return [
      ...new Set(
        this.ctx
          .getWebSockets()
          .filter((w) => w.readyState === 1)
          .map((w) => w.deserializeAttachment()?.id)
          .filter(Boolean),
      ),
    ];
  }
  async persist() {
    if (this.record) {
      autoStart(this.record, this.online(), partyAct);
      trackResult(this.record, result, { join });
      await this.write();
      if (this.record.party?.outbox.length) {
        await flushResults(this.record, this.env);
        await this.write();
      }
    }
    await this.schedule();
  }
  async write() {
    const encoded = JSON.stringify(this.record),
      entries = { room: { chunks: Math.ceil(encoded.length / 24000) } };
    for (let i = 0; i < entries.room.chunks; i++)
      entries["room-" + i] = encoded.slice(i * 24000, (i + 1) * 24000);
    await this.ctx.storage.put(entries);
  }
  async schedule() {
    if (!this.record) return;
    const deadlines = [Date.now() + 30000];
    if (this.record.emptyAt) deadlines.push(this.record.emptyAt + 60000);
    if (this.s.deadline) deadlines.push(this.s.deadline);
    if (this.s.tableVote && !this.s.tableVote.resolved)
      deadlines.push(this.s.tableVote.deadline);
    await this.ctx.storage.setAlarm(
      Math.max(Date.now() + 1, Math.min(...deadlines)),
    );
  }
  broadcast() {
    const online = this.online();
    for (const w of this.ctx.getWebSockets()) {
      try {
        const v = view(this.s, w.deserializeAttachment().id, online);
        if (v) w.send(JSON.stringify({ type: "state", state: v }));
        else {
          w.send(JSON.stringify({ type: "kicked" }));
          w.close(4003, "Removed by table vote");
        }
      } catch {}
    }
  }
  async fetch(req) {
    return this.ctx.blockConcurrencyWhile(async () => {
      try {
        const url = new URL(req.url),
          parts = url.pathname.split("/"),
          code = parts[2],
          action = parts[3];
        if (action === "create") {
          if (this.record) return json({ error: "Code occupied" }, 409);
          const body = await req.json();
          const name = String(body.name ?? "").trim();
          if (
            !name ||
            name.length > 24 ||
            String(body.password ?? "").length > 80
          )
            return json(
              {
                error: "Use a name of 1–24 characters and a password up to 80.",
              },
              400,
            );
          const id = crypto.randomUUID(),
            token = crypto.randomUUID() + crypto.randomUUID(),
            salt = crypto.randomUUID();
          this.record = {
            state: createRoom(code, name, id),
            salt,
            password: body.password
              ? await passwordHash(body.password, salt)
              : null,
            sessions: { [await hash(token)]: id },
            emptyAt: Date.now(),
            failures: 0,
            blockedUntil: 0,
          };
          await this.persist();
          return this.sessionResponse(req, id, token);
        }
        if (action === "party") {
          const t = await req.json();
          if (!this.record)
            this.record = {
              state: seatRoom(t, { createRoom, join, configure: partyConfigure }),
              salt: crypto.randomUUID(),
              password: null,
              sessions: {},
              emptyAt: Date.now(),
              failures: 0,
              blockedUntil: 0,
              party: { m: t.m, g: t.g, auto: t.a !== false, seq: 0, reported: false, outbox: [] },
            };
          if (this.record.party?.m !== t.m)
            return json({ error: "That room code is busy. Return to the lobby and start again." }, 409);
          if (!this.s.players.some((p) => p.id === t.you)) {
            const no = seatLate(this.record, t, { join });
            if (no) return json({ error: no }, 403);
          }
          const token = crypto.randomUUID() + crypto.randomUUID();
          this.record.sessions[await hash(token)] = t.you;
          await this.persist();
          this.broadcast();
          return this.sessionResponse(req, t.you, token);
        }
        if (!this.record) return json({ error: "This table has closed." }, 404);
        if (action === "join" || action === "resume") {
          if (req.method !== "POST")
            return json({ error: "POST required" }, 405);
          const b = await req.json();
          let id;
          if (action === "resume") {
            id = this.record.sessions[await hash(String(b.token ?? ""))];
            if (
              !id ||
              (this.s.banned ?? []).includes(id) ||
              !this.s.players.some((p) => p.id === id)
            )
              return json({ error: "This seat expired or was removed." }, 403);
            return this.sessionResponse(req, id, b.token);
          }
          if (this.record.party)
            return json({ error: "This table belongs to a lobby. Ask the host for the lobby link." }, 403);
          if (this.record.blockedUntil > Date.now())
            return json(
              { error: "Too many incorrect passwords. Wait one minute." },
              429,
            );
          if (
            this.record.password &&
            (await passwordHash(String(b.password ?? ""), this.record.salt)) !==
              this.record.password
          ) {
            this.record.failures++;
            if (this.record.failures % 8 === 0)
              this.record.blockedUntil = Date.now() + 60000;
            await this.persist();
            return json({ error: "Incorrect password." }, 403);
          }
          const name = String(b.name ?? "").trim();
          if (!name || name.length > 24)
            return json({ error: "Use a name of 1–24 characters." }, 400);
          id = crypto.randomUUID();
          const token = crypto.randomUUID() + crypto.randomUUID();
          join(this.s, name, id);
          this.record.sessions[await hash(token)] = id;
          await this.persist();
          this.broadcast();
          return this.sessionResponse(req, id, token);
        }
        // A table inside the lobby's iframe is cross-site, so its SameSite cookie never arrives; the socket also takes the token.
        const token = url.searchParams.get("token") || cookie(req, "seat_" + code);
        const id = token && this.record.sessions[await hash(token)];
        if (!id || (this.s.banned ?? []).includes(id))
          return json({ error: "This seat expired or was removed." }, 403);
        if (action === "leave") {
          for (const w of this.ctx.getWebSockets())
            if (w.deserializeAttachment().id === id)
              w.close(1000, "Left table");
          if (!this.online().length) this.record.emptyAt = Date.now();
          expireVotes(this.s, Date.now(), this.online());
          await this.persist();
          this.broadcast();
          return json({ ok: true });
        }
        if (action === "socket") {
          if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket")
            return json({ error: "WebSocket required" }, 426);
          for (const old of this.ctx.getWebSockets())
            if (old.deserializeAttachment().id === id)
              old.close(4001, "Seat opened in another tab");
          const pair = new WebSocketPair();
          this.ctx.acceptWebSocket(pair[1]);
          pair[1].serializeAttachment({ id, seen: Date.now() });
          this.record.emptyAt = null;
          expireVotes(this.s, Date.now(), this.online());
          await this.persist();
          this.broadcast();
          return new Response(null, { status: 101, webSocket: pair[0] });
        }
        return json({ error: "Not found" }, 404);
      } catch (e) {
        return json({ error: e.message }, 400);
      }
    });
  }
  sessionResponse(req, id, token) {
    const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
    return new Response(JSON.stringify({ code: this.s.code, id, token }), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "Set-Cookie": `seat_${this.s.code}=${token}; HttpOnly; SameSite=Strict; Path=/api/${this.s.code}/; Max-Age=604800${secure}`,
      },
    });
  }
  async webSocketMessage(ws, message) {
    try {
      if (typeof message !== "string" || message.length > 5000)
        throw Error("Message too large.");
      const a = JSON.parse(message),
        attach = ws.deserializeAttachment(),
        id = attach.id,
        now = Date.now();
      const rate = this.rate.get(id) ?? { time: now, n: 0, strokes: 0 };
      if (now - rate.time > 10000) {
        rate.time = now;
        rate.n = 0;
        rate.strokes = 0;
      }
      this.rate.set(id, rate);
      attach.seen = now;
      ws.serializeAttachment(attach);
      if (!this.s) throw Error("Table closed.");
      if (a.type === "laser") {
        if (++rate.strokes > 120) throw Error("Pen is moving too fast. Try again in a moment.");
        const p = this.s.players.find((p) => p.id === id);
        if (
          !p ||
          !/^stand$|^sheet-[01]$/.test(a.surface) ||
          !Array.isArray(a.points) ||
          a.points.length > 120
        )
          return;
        const points = a.points.filter(
          (v) =>
            Array.isArray(v) &&
            v.length === 2 &&
            v.every((n) => Number.isFinite(n) && n >= 0 && n <= 1),
        );
        if (points.length < 2) return;
        for (const peer of this.ctx.getWebSockets()) {
          const q = this.s.players.find(
            (q) => q.id === peer.deserializeAttachment().id,
          );
          if (q?.team === p.team)
            peer.send(
              JSON.stringify({
                type: "laser",
                surface: a.surface,
                points,
                color: p.color,
                strokeId:
                  typeof a.strokeId === "string"
                    ? a.strokeId.slice(0, 60)
                    : null,
              }),
            );
        }
        return;
      }
      if (++rate.n > 80) throw Error("Please slow down.");
      const online = this.online();
      if (expireTimer(this.s, now) | expireVotes(this.s, now, online)) {
        await this.persist();
        this.broadcast();
      }
      const next = structuredClone(this.s);
      act(next, id, a, online);
      this.record.state = next;
      await this.persist();
      this.broadcast();
    } catch (e) {
      try {
        ws.send(JSON.stringify({ type: "error", message: e.message }));
      } catch {}
    }
  }
  async webSocketClose(ws) {
    try {
      ws.close();
    } catch {}
    if (!this.record) return;
    if (!this.online().length) this.record.emptyAt ??= Date.now();
    const online = this.online();
    if (!online.includes(this.s.host) && online.length) this.s.host = online[0];
    expireVotes(this.s, Date.now(), online);
    await this.persist();
    this.broadcast();
  }
  async webSocketError(ws) {
    return this.webSocketClose(ws);
  }
  async alarm() {
    if (!this.record) return;
    const now = Date.now();
    for (const w of this.ctx.getWebSockets()) {
      const last =
        this.ctx.getWebSocketAutoResponseTimestamp(w)?.getTime() ?? 0;
      if (now - Math.max(last, w.deserializeAttachment().seen) > 65000)
        w.close(4000, "Connection timed out");
    }
    if (!this.online().length) this.record.emptyAt ??= now;
    if (this.record.emptyAt && now - this.record.emptyAt >= 60000) {
      for (const w of this.ctx.getWebSockets())
        w.close(1000, "Empty table expired");
      this.record = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    const changed = expireTimer(this.s, now) | expireVotes(this.s, now, this.online());
    await this.persist();
    if (changed) this.broadcast();
  }
}
