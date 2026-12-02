// @ts-check
export const INPUT_HZ = 30;
export const RENDER_DELAY_MS = 100;
const KEEPALIVE_MS = 20000;
const BACKOFF_MS = [500, 1000, 2000, 4000, 8000];

/** @param {string} path @param {object} body */
export async function post(path, body) {
  const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || data.message || `Request failed (${res.status}).`), { status: res.status });
  return data;
}

/**
 * Keeps snapshots and answers which two bracket "server now minus 100 ms".
 * Server time is local time plus the largest recent (serverMs - arrival) offset: the least-delayed
 * packet is the best clock sample, and the 1 ms decay per snapshot lets it follow clock drift.
 */
export class SnapBuffer {
  constructor() { this.clear(); }
  clear() {
    /** @type {{serverMs: number, tick: number, game: any}[]} */
    this.snaps = [];
    /** @type {number | null} */
    this.offset = this.offset ?? null;
  }
  /** Feeds one server clock reading (a snapshot or a room frame) into the offset estimate. */
  observe(/** @type {number} */ serverMs, /** @type {number} */ localMs) {
    if (typeof serverMs !== "number") return;
    const off = serverMs - localMs;
    this.offset = this.offset === null ? off : Math.max(off, this.offset - 1);
  }
  /** @param {{serverMs: number, tick: number, game: any}} snap @param {number} localMs */
  push(snap, localMs) {
    const last = this.snaps[this.snaps.length - 1];
    if (last && snap.tick <= last.tick) return;
    this.observe(snap.serverMs, localMs);
    this.snaps.push(snap);
    if (this.snaps.length > 40) this.snaps.splice(0, this.snaps.length - 40);
  }
  get latest() { return this.snaps[this.snaps.length - 1] || null; }
  /** Server clock estimate in ms; falls back to the local clock before any snapshot. */
  serverNow(localMs = Date.now()) { return localMs + (this.offset ?? 0); }
  /** @returns {{prev: any, next: any, alpha: number, latest: any} | null} */
  frame(localMs = Date.now()) {
    const n = this.snaps.length;
    if (!n) return null;
    const at = this.serverNow(localMs) - RENDER_DELAY_MS;
    let i = n - 1;
    while (i > 0 && this.snaps[i - 1].serverMs > at) i--;
    const next = this.snaps[i], prev = this.snaps[Math.max(0, i - 1)];
    const span = next.serverMs - prev.serverMs;
    const alpha = span > 0 ? Math.min(1, Math.max(0, (at - prev.serverMs) / span)) : 1;
    return { prev: prev.game, next: next.game, alpha, latest: this.latest.game };
  }
}

/**
 * One websocket per seat. Resumes the seat token over HTTP before every reconnect.
 * @param {{code: string, token: string,
 *   onRoom: (frame: any) => void, onSnap: (frame: any) => void, onErr: (message: string) => void,
 *   onStatus: (state: "online" | "wait" | "off", text: string) => void,
 *   onLost: (reason: "expired" | "replaced") => void}} o
 */
export function connect(o) {
  /** @type {WebSocket | null} */
  let ws = null;
  let attempt = 0, closed = false;
  /** @type {any} */
  let retryTimer = 0, keepTimer = 0, inputTimer = 0;
  let seq = 0;
  /** @type {number[]} */
  let taps = [];
  const socketUrl = () => `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/${o.code}/socket?token=${encodeURIComponent(o.token)}`;

  function open() {
    if (closed) return;
    o.onStatus("wait", attempt ? "Reconnecting…" : "Connecting…");
    const sock = new WebSocket(socketUrl());
    ws = sock;
    sock.onopen = () => {
      attempt = 0;
      o.onStatus("online", "Connected");
      clearInterval(keepTimer);
      keepTimer = setInterval(() => { if (sock.readyState === 1) sock.send("ping"); }, KEEPALIVE_MS);
    };
    sock.onmessage = (e) => {
      if (typeof e.data !== "string" || e.data === "pong") return;
      let msg; try { msg = JSON.parse(e.data); } catch { return; }
      if (msg.t === "snap") o.onSnap(msg);
      else if (msg.t === "room") o.onRoom(msg);
      else if (msg.t === "err") o.onErr(msg.message || "Something went wrong.");
    };
    sock.onclose = (e) => {
      clearInterval(keepTimer);
      if (ws !== sock || closed) return;
      ws = null;
      if (e.code === 4001) { closed = true; o.onStatus("off", "Open in another tab"); o.onLost("replaced"); return; }
      o.onStatus("wait", "Reconnecting…");
      retryTimer = setTimeout(resume, BACKOFF_MS[Math.min(attempt++, BACKOFF_MS.length - 1)]);
    };
  }

  async function resume() {
    if (closed) return;
    try { await post(`/api/${o.code}/resume`, { token: o.token }); open(); }
    catch (err) {
      const status = /** @type {any} */ (err).status;
      if (status === 403 || status === 404) { closed = true; o.onStatus("off", "Seat expired"); o.onLost("expired"); return; }
      retryTimer = setTimeout(resume, BACKOFF_MS[Math.min(attempt++, BACKOFF_MS.length - 1)]);
    }
  }

  /** @param {object} msg */
  const send = (msg) => { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(msg)); return true; } return false; };

  open();
  return {
    send,
    /** @param {string} op @param {object} [payload] */
    cmd: (op, payload = {}) => send({ t: "cmd", op, ...payload }),
    sync: () => send({ t: "sync" }),
    /**
     * Samples at 30 Hz. pressed bits become monotonic per-button tap counters.
     * @param {() => {axes: {x: number, y: number}[], aim: number | null, held: number, pressed: number} | null} sample
     * @param {number} buttons
     */
    startInput(sample, buttons) {
      clearInterval(inputTimer);
      taps = Array.from({ length: buttons }, () => 0);
      inputTimer = setInterval(() => {
        const s = sample();
        if (!s) return;
        for (let b = 0; b < taps.length; b++) if (s.pressed & (1 << b)) taps[b]++;
        send({ t: "in", seq: ++seq, axes: s.axes, aim: s.aim, held: s.held, taps: taps.slice() });
      }, 1000 / INPUT_HZ);
    },
    stopInput() { clearInterval(inputTimer); inputTimer = 0; },
    close() { closed = true; clearTimeout(retryTimer); clearInterval(keepTimer); clearInterval(inputTimer); ws?.close(1000); ws = null; },
  };
}
