export async function api(path, body) {
  try {
    const r = await fetch(path, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Cannot reach the server. Check your connection." } };
  }
}

const FINAL = { 4001: "This seat was opened in another tab or window.", 4002: "The host removed you from the table." };

// One socket per seat. Reconnects with backoff; a close code in FINAL ends the session for good.
export function connect(seat, { onState, onError, onStatus, onEnd }) {
  let ws = null, tries = 0, timer = null, ping = null, stopped = false, everOpened = false;
  const open = () => {
    onStatus(tries ? "reconnecting" : "connecting");
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    ws = new WebSocket(`${proto}//${location.host}/api/${seat.code}/socket?token=${encodeURIComponent(seat.token)}`);
    ws.onopen = () => {
      tries = 0; everOpened = true; onStatus("online");
      clearInterval(ping);
      ping = setInterval(() => ws?.readyState === 1 && ws.send("ping"), 20000);
    };
    ws.onmessage = (e) => {
      if (e.data === "pong") return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === "state") onState(m.state);
      else if (m.type === "error") onError(m.message);
    };
    ws.onclose = async (e) => {
      clearInterval(ping);
      if (stopped) return;
      if (FINAL[e.code]) { stopped = true; onStatus("offline"); return onEnd(FINAL[e.code]); }
      tries++;
      // A socket refused at the handshake looks like a plain close, so ask the resume route whether the seat still exists.
      if (!everOpened || tries % 3 === 0) {
        const r = await fetch(`/api/${seat.code}/resume`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: seat.token }) }).catch(() => null);
        if (r && (r.status === 403 || r.status === 404)) { stopped = true; onStatus("offline"); return onEnd(r.status === 404 ? "That table has closed." : "This seat has expired."); }
      }
      onStatus("reconnecting");
      timer = setTimeout(open, Math.min(10000, 400 * 2 ** Math.min(tries, 5)));
    };
  };
  open();
  return {
    send(msg) { if (ws?.readyState === 1) { ws.send(JSON.stringify(msg)); return true; } return false; },
    close() { stopped = true; clearTimeout(timer); clearInterval(ping); try { ws?.close(); } catch {} },
  };
}
