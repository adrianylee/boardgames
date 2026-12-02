import { DurableObject } from "cloudflare:workers";
import INDEX_HTML from "../public/index.html";
import CLIENT_JS from "../public/client.js.txt";
import SOUND_JS from "../public/sound.js.txt";
import SOUNDS_HTML from "../public/sounds.html";
import PARTY_EMBED from "../public/party-embed.js";
import { act, join, nudgeTargets, view, ensureDeck, cleanName, newGame } from "./rules.js";
import { seatRoute, seatTable, claimSeat, seatOf, settle, flush } from "./party.js";
import { localRequest } from "../../shared/party/server.js";

const LOBBY_ONLY = "Play this game from the hub lobby.";

// One Durable Object per table code. It holds the whole game and sends each
// player a personal view, so nobody's browser ever receives other hidden cards.

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/ws\/([A-Z0-9]{4,8})$/);
    if (m) {
      if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
      return env.GAMES.get(env.GAMES.idFromName(m[1])).fetch(req);
    }
    if (url.pathname === "/api/party/seat" && req.method === "POST") return seatRoute(req, env).catch((e) => Response.json({ error: e.message }, { status: 400 }));
    if (url.pathname === "/party-embed.js") return new Response(PARTY_EMBED, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
    if (url.pathname === "/client.js") return new Response(CLIENT_JS, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
    if (url.pathname === "/sound.js") return new Response(SOUND_JS, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
    if (url.pathname === "/sounds") return new Response(SOUNDS_HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" } });
    if (url.pathname === "/" || url.pathname === "/index.html") return new Response(INDEX_HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" } });
    return new Response("Not found", { status: 404 });
  },
};


export class Game extends DurableObject {
  async load() {
    if (this.s === undefined) {
      this.s = (await this.ctx.storage.get("s")) ?? null;
      this.party = (await this.ctx.storage.get("party")) ?? null;
    }
    return this.s;
  }

  online() { return new Set(this.ctx.getWebSockets().map((w) => w.deserializeAttachment()?.pid).filter(Boolean)); }

  async save() {
    if (this.party) settle(this.s, this.party, this.online());
    await this.ctx.storage.put(this.party ? { s: this.s, party: this.party } : { s: this.s });
  }

  async report() {
    if (!this.party?.outbox.length) return;
    await flush(this.party, this.env);
    await this.ctx.storage.put("party", this.party);
  }

  async seatParty(t) {
    if (!(await this.load())) {
      ({ s: this.s, party: this.party } = seatTable(t));
      await this.ctx.storage.put("code", t.c);
    }
    const seat = claimSeat(this.s, this.party, t);
    if (seat.error) return Response.json({ error: seat.error }, { status: seat.status });
    await this.save();
    return Response.json({ code: t.c, token: seat.pid });
  }

  async fetch(req) {
    const path = new URL(req.url).pathname, code = path.split("/").pop();
    if (path.startsWith("/party/")) return this.seatParty(await req.json());
    await this.ctx.storage.put("code", code);
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ local: localRequest(req) });
    return new Response(null, { status: 101, webSocket: client });
  }

  nudgeTimes = new Map(); // pid -> accepted nudge timestamps in the last second (flood cap); in memory only, fine to lose on hibernation

  send(ws, obj) { try { ws.send(JSON.stringify(obj)); } catch {} }

  broadcast(closing) {
    const socks = this.ctx.getWebSockets().filter((w) => w !== closing);
    const online = new Set(socks.map((w) => w.deserializeAttachment()?.pid).filter(Boolean));
    for (const w of socks) this.send(w, { type: "state", state: view(this.s, w.deserializeAttachment()?.pid, online) });
  }

  async webSocketMessage(ws, raw) {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== "object") return;
    const s = await this.load();

    if (m.type === "hello") {
      const pid = typeof m.pid === "string" && /^[a-z0-9]{12,40}$/.test(m.pid) ? m.pid : null;
      if (!pid) return this.send(ws, { type: "error", msg: "Bad player id. Reload the page." });
      const local = ws.deserializeAttachment()?.local;
      ws.serializeAttachment({ local, pid: seatOf(this.party, pid) });
      if (!s) {
        if (!m.create) return this.send(ws, { type: "missing" });
        if (!local) return this.send(ws, { type: "error", msg: LOBBY_ONLY });
        const name = cleanName(m.name) || "Host";
        this.s = newGame({ code: await this.ctx.storage.get("code"), hostId: pid, name });
      }
      if (!s || this.party) await this.save();
      this.broadcast();
      return this.report();
    }

    if (!s) return this.send(ws, { type: "missing" });
    const pid = ws.deserializeAttachment()?.pid;
    if (!pid) return;

    // Test-only: `wrangler dev --var TEST_HOOKS:1` lets the e2e suite stack the deck and hands. Never set in production.
    if (m.type === "rig") {
      if (this.env.TEST_HOOKS !== "1") return;
      if (Array.isArray(m.next)) s.deck = [...s.deck.filter((c) => !m.next.includes(c)), ...[...m.next].reverse()];
      if (m.hands) for (const [idx, cards] of Object.entries(m.hands)) if (s.players[idx]) s.players[idx].hand = cards;
      if (Array.isArray(m.discard)) s.discard = m.discard;
      await this.ctx.storage.put("s", s);
      return this.broadcast();
    }
    // Ephemeral: no state change, no storage write, no broadcast of state.
    if (m.type === "nudge") {
      const socks = this.ctx.getWebSockets();
      const online = new Set(socks.map((w) => w.deserializeAttachment()?.pid).filter(Boolean));
      const to = nudgeTargets(s, pid, online);
      if (typeof to === "string") return this.send(ws, { type: "error", msg: to });
      const now = Date.now();
      const recent = (this.nudgeTimes.get(pid) ?? []).filter((t) => now - t < 1000);
      if (recent.length >= 10) return; // over the flood cap: drop silently
      recent.push(now);
      this.nudgeTimes.set(pid, recent);
      const from = s.players.findIndex((p) => p.id === pid);
      for (const w of socks) this.send(w, { type: "nudge", from, to });
      return;
    }
    if (m.type === "join") {
      if (this.party && !s.players.some((p) => p.id === pid)) return this.send(ws, { type: "error", msg: "This table belongs to a lobby. Ask the host for the lobby link." });
      if (!ws.deserializeAttachment()?.local && !s.players.some((p) => p.id === pid)) return this.send(ws, { type: "error", msg: LOBBY_ONLY });
      const err = join(s, pid, m.name);
      if (err) return this.send(ws, { type: "error", msg: err });
    } else {
      const online = new Set(this.ctx.getWebSockets().map((w) => w.deserializeAttachment()?.pid).filter(Boolean));
      const r = act(s, pid, m, online);
      if (s.status === "play" && !s.deck.length) ensureDeck(s);
      if (typeof r === "string") return this.send(ws, { type: "error", msg: r });
      if (r?.reveal) this.send(ws, { type: "reveal", ...r.reveal });
    }
    await this.save();
    this.broadcast();
    await this.report();
  }

  async webSocketClose(ws) { await this.load(); if (this.s) this.broadcast(ws); }
  async webSocketError(ws) { await this.load(); if (this.s) this.broadcast(ws); }
}
