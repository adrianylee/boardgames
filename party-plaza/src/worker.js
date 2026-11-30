// @ts-check
// The Cloudflare shell: a router and a Durable Object that adapts its sockets, storage, alarm and
// timers to a HostPort. No rules live here. local-server.mjs is the same shell over node.
import { RoomHost } from "./host.js";

/** @param {object} body @param {number} [status] */
const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export default {
  /** @param {Request} req @param {any} env */
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    if (req.headers.get("Origin") && req.headers.get("Origin") !== url.origin) return json({ error: "Origin rejected." }, 403);
    try {
      if (url.pathname === "/api/health") return json({ ok: true, game: "party-plaza" });
      if (url.pathname === "/api/create") {
        if (req.method !== "POST") return json({ error: "POST required." }, 405);
        for (let attempt = 0; attempt < 8; attempt++) {
          const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (v) => String.fromCharCode(65 + (v % 26))).join("");
          const res = await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(`${url.origin}/api/${code}/create`, req.clone()));
          if (res.status !== 409) return res;
        }
        return json({ error: "Please try again." }, 503);
      }
      const m = url.pathname.match(/^\/api\/([A-Z]{4})\/(join|resume|socket)$/);
      if (!m) return json({ error: "Not found." }, 404);
      return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
    } catch {
      return json({ error: "Unable to open the room. Please retry." }, 500);
    }
  },
};

/** @param {any} ctx  DurableObjectState @returns {HostPort} */
function cloudflarePort(ctx) {
  /** @returns {WebSocket[]} */
  const open = () => ctx.getWebSockets().filter((/** @type {WebSocket} */ ws) => ws.readyState === 1);
  /** @param {SeatId} seat */
  const socketsOf = (seat) => open().filter((ws) => ws.deserializeAttachment()?.seat === seat);
  return {
    now: () => Date.now(),
    connected: () => [...new Set(open().map((ws) => ws.deserializeAttachment()?.seat).filter(Boolean))],
    send(seat, data) {
      for (const ws of socketsOf(seat)) try { ws.send(data); } catch {}
    },
    close(seat, code, reason) {
      for (const ws of socketsOf(seat)) try { ws.close(code, reason); } catch {}
    },
    // Not awaited: the Durable Object's output gate holds outgoing messages until the write lands.
    save(record) {
      if (record) ctx.storage.put("room", record);
      else ctx.storage.deleteAll();
    },
    wakeAt(at) {
      if (at === null) ctx.storage.deleteAlarm();
      else ctx.storage.setAlarm(at);
    },
    every(fn, ms) {
      const id = setInterval(fn, ms);
      return () => clearInterval(id);
    },
  };
}

export class Room {
  /** @param {any} ctx  DurableObjectState */
  constructor(ctx) {
    this.ctx = ctx;
    /** @type {RoomHost} */
    this.host = /** @type {any} */ (null);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    ctx.blockConcurrencyWhile(async () => {
      this.host = RoomHost.restore(await ctx.storage.get("room"), cloudflarePort(ctx));
    });
  }

  /** @param {Request} req */
  async fetch(req) {
    const url = new URL(req.url), [, , code, action] = url.pathname.split("/");
    if (action === "socket") {
      if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket") return json({ error: "WebSocket required." }, 426);
      const seat = await this.host.authorize(url.searchParams.get("token"));
      if (!seat) return json({ error: "This seat has expired." }, 403);
      for (const old of this.ctx.getWebSockets()) {
        if (old.deserializeAttachment()?.seat === seat) old.close(4001, "Seat opened in another tab");
      }
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      pair[1].serializeAttachment({ seat });
      this.host.connected(seat);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (req.method !== "POST") return json({ error: "POST required." }, 405);
    const { status, body } = await this.host.http(action, code, await req.json().catch(() => ({})));
    return json(body, status);
  }

  /** @param {WebSocket} ws @param {string | ArrayBuffer} data */
  webSocketMessage(ws, data) {
    this.host.message(ws.deserializeAttachment().seat, data);
  }

  /** @param {WebSocket} ws */
  webSocketClose(ws) {
    try { ws.close(); } catch {}
    this.host.disconnected(ws.deserializeAttachment().seat);
  }

  /** @param {WebSocket} ws */
  webSocketError(ws) {
    this.webSocketClose(ws);
  }

  alarm() {
    this.host.wake();
  }
}
