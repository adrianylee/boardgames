import { botMove, view } from "../public/engine.js";
import { act, createRoom, join, result } from "./engine.js";
import { autoStart, flushResults, localRequest, seatLate, seatRoom, trackResult, verify } from "../../shared/party/server.js";

const EMPTY_TTL = 30 * 60 * 1000;
const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function seatKey(token) {
  if (!/^[\da-f-]{72}$/.test(token)) return "";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function readName(req) {
  const body = await req.text();
  if (body.length > 256) return "";
  try {
    const value = JSON.parse(body)?.name;
    return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  } catch {
    return "";
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    const origin = req.headers.get("Origin");
    if (origin && origin !== url.origin) return json({ error: "Origin rejected." }, 403);
    if (url.pathname === "/api/party/seat" && req.method === "POST") {
      let ticket;
      try {
        ticket = await verify(env.PARTY_SECRET, (await req.json())?.token);
      } catch {
        return json({ error: "This lobby ticket is invalid or expired." }, 403);
      }
      if (ticket.g !== "tideworks" || !/^[A-Z]{4}$/.test(ticket.c) || !ticket.r?.some((seat) => seat.p === ticket.you)) {
        return json({ error: "This ticket does not seat you at Tideworks." }, 403);
      }
      return env.ROOMS.getByName(ticket.c).fetch(new URL(`/api/${ticket.c}/party`, url), {
        method: "POST", body: JSON.stringify(ticket),
      });
    }
    if (/^\/api\/(create|[A-Z]{4}\/join)$/.test(url.pathname) && !localRequest(req)) {
      return json({ error: "Play this game from the hub lobby." }, 403);
    }
    if (url.pathname === "/api/create" && req.method === "POST") {
      const name = await readName(req);
      if (!name || name.length > 20) return json({ error: "Use a name of 1 to 20 characters." }, 400);
      for (let attempt = 0; attempt < 8; attempt++) {
        const code = Array.from(crypto.getRandomValues(new Uint8Array(4)),
          (value) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[value % 26]).join("");
        const result = await env.ROOMS.getByName(code).fetch(new URL(`/api/${code}/create`, url), {
          method: "POST", body: JSON.stringify({ name }),
        });
        if (result.status !== 409) return result;
      }
      return json({ error: "Try creating the table again." }, 503);
    }
    const route = url.pathname.match(/^\/api\/([A-Z]{4})\/(join|resume|socket)$/);
    if (!route) return json({ error: "Not found." }, 404);
    return env.ROOMS.getByName(route[1]).fetch(req);
  },
};

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    ctx.blockConcurrencyWhile(async () => { this.record = await ctx.storage.get("table"); });
  }

  online() {
    return [...new Set(this.ctx.getWebSockets().filter((ws) => ws.readyState === 1)
      .map((ws) => ws.deserializeAttachment().id))];
  }

  async save(record) {
    const online = this.online();
    autoStart(record, online, act);
    trackResult(record, result, { join });
    record.emptyAt = online.length ? null : record.emptyAt ?? Date.now();
    const { state, emptyAt } = record;
    const actingBot = state.phase === "play" && state.players[state.turn]?.bot;
    record.botAt = emptyAt === null && actingBot ? record.botAt ?? Date.now() + 550 : null;
    record.reportAt = record.party?.outbox.length ? record.reportAt ?? Date.now() + 10 : null;
    const deadline = Math.min(record.botAt ?? Infinity, record.reportAt ?? Infinity,
      emptyAt === null ? Infinity : emptyAt + EMPTY_TTL);
    const alarm = Number.isFinite(deadline) ? deadline : null;
    await this.ctx.storage.transaction(async (txn) => {
      await txn.put("table", record);
      if (alarm === null) await txn.deleteAlarm();
      else await txn.setAlarm(alarm);
    });
    this.record = record;
  }

  broadcast() {
    const online = this.online();
    for (const ws of this.ctx.getWebSockets()) {
      const { id } = ws.deserializeAttachment();
      const frame = { type: "state", state: { ...view(this.record.state, id, online), hosted: Boolean(this.record.party) }, chat: this.record.chat };
      try { ws.send(JSON.stringify(frame)); } catch {}
    }
  }

  async fetch(req) {
    const url = new URL(req.url);
    const [, , code, route] = url.pathname.split("/");
    if (route === "party") {
      const ticket = await req.json();
      const token = crypto.randomUUID() + crypto.randomUUID();
      const key = await seatKey(token);
      return this.ctx.blockConcurrencyWhile(async () => {
        const record = this.record ? structuredClone(this.record) : {
          state: seatRoom(ticket, {
            createRoom, join,
            addBot: (state) => act(state, state.host, { type: "addBot", level: ticket.bl }),
          }),
          sessions: {}, chat: [], emptyAt: null,
          party: { m: ticket.m, g: ticket.g, auto: ticket.a !== false, seq: 0, reported: false, outbox: [] },
        };
        if (record.party?.m !== ticket.m) return json({ error: "Room code occupied. Start a new game from the lobby." }, 409);
        if (!record.state.players.some((player) => player.id === ticket.you)) {
          const refusal = seatLate(record, ticket, { join });
          if (refusal) return json({ error: refusal }, 403);
        }
        record.sessions[key] = ticket.you;
        await this.save(record);
        this.broadcast();
        return json({ code, id: ticket.you, token });
      });
    }
    if (route === "create" || route === "join") {
      if (req.method !== "POST") return json({ error: "POST required." }, 405);
      const name = await readName(req);
      if (!name || name.length > 20) return json({ error: "Use a name of 1 to 20 characters." }, 400);
      const id = crypto.randomUUID();
      const token = crypto.randomUUID() + crypto.randomUUID();
      const key = await seatKey(token);
      return this.ctx.blockConcurrencyWhile(async () => {
        if (route === "create" && this.record) return json({ error: "Code occupied." }, 409);
        if (route === "join" && this.record?.party) return json({ error: "Join this game from the lobby." }, 403);
        if (route === "join" && !this.record) return json({ error: "This table has closed or does not exist." }, 404);
        const record = route === "create"
          ? { state: createRoom(code, name, id), sessions: {}, chat: [], emptyAt: null }
          : structuredClone(this.record);
        if (route === "join") {
          try { join(record.state, name, id); } catch (error) { return json({ error: error.message }, 409); }
        }
        record.sessions[key] = id;
        await this.save(record);
        this.broadcast();
        return json({ code, token });
      });
    }
    const key = await seatKey(url.searchParams.get("token") ?? "");
    if (route === "resume") {
      return this.record?.sessions[key] ? json({ code }) : json({ error: "This seat has expired." }, 403);
    }
    if (route !== "socket") return json({ error: "Not found." }, 404);
    if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket") return json({ error: "WebSocket required." }, 426);
    return this.ctx.blockConcurrencyWhile(async () => {
      const id = this.record?.sessions[key];
      if (!id) return json({ error: "This seat has expired." }, 403);
      for (const old of this.ctx.getWebSockets()) {
        if (old.deserializeAttachment().id === id) old.close(4001, "Seat opened in another tab");
      }
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      pair[1].serializeAttachment({ id });
      await this.save(structuredClone(this.record));
      this.broadcast();
      return new Response(null, { status: 101, webSocket: pair[0] });
    });
  }

  async webSocketMessage(ws, raw) {
    await this.ctx.blockConcurrencyWhile(async () => {
      if (ws.readyState !== 1 || !this.record) return;
      const { id } = ws.deserializeAttachment();
      const record = structuredClone(this.record);
      try {
        if (typeof raw !== "string" || raw.length > 1200) throw new Error("Action is too large.");
        const action = JSON.parse(raw);
        if (action?.type === "chat") {
          const text = typeof action.text === "string" ? action.text.trim().replace(/\s+/g, " ").slice(0, 200) : "";
          if (!text) return;
          const player = record.state.players.find((player) => player.id === id);
          record.chat = [...record.chat, { name: player.name, text }].slice(-40);
        } else {
          if (action?.revision !== record.state.revision) throw new Error("The table changed. Try again.");
          if (record.party && ["start", "addBot", "removeBot", "reset"].includes(action.type)) {
            throw new Error("The hub manages this table.");
          }
          act(record.state, id, action);
          record.botAt = null;
        }
      } catch (error) {
        ws.send(JSON.stringify({ type: "error", message: error.message }));
        return;
      }
      await this.save(record);
      this.broadcast();
    });
  }

  async webSocketClose() {
    await this.ctx.blockConcurrencyWhile(async () => {
      if (!this.record) return;
      const record = structuredClone(this.record);
      const online = this.online();
      if (!record.party && online.length && !online.includes(record.state.host)) {
        record.state.host = online[0];
        record.state.revision += 1;
      }
      await this.save(record);
      this.broadcast();
    });
  }

  async webSocketError() {
    await this.webSocketClose();
  }

  async alarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      if (!this.record) return;
      const online = this.online();
      const record = structuredClone(this.record);
      if (!online.length && record.emptyAt !== null && Date.now() >= record.emptyAt + EMPTY_TTL) {
        await this.ctx.storage.deleteAll();
        this.record = undefined;
        return;
      }
      const { state } = record;
      if (record.reportAt !== null && record.reportAt <= Date.now()) {
        await flushResults(record, this.env);
        record.reportAt = Date.now() + 60_000;
      }
      const player = state.players[state.turn];
      if (online.length && state.phase === "play" && player?.bot && record.botAt !== null && record.botAt <= Date.now()) {
        act(state, player.id, botMove(state));
        record.botAt = null;
      }
      await this.save(record);
      this.broadcast();
    });
  }
}
