import type { GameEvent } from '../../engine/types.ts';
import { FINAL_CLOSE, backoffMs } from './model.ts';
import type { ClientMsg, RoomState } from './model.ts';

export interface Seat {
  code: string;
  id: string;
  token: string;
}

export type ConnStatus = 'connecting' | 'online' | 'reconnecting' | 'offline';

export interface ConnHandlers {
  onState(state: RoomState): void;
  onEvents(events: GameEvent[], seq: number): void;
  onError(message: string): void;
  onStatus(status: ConnStatus): void;
  /** the session is over for good (replaced, removed, room closed, seat expired) */
  onEnd(reason: string): void;
}

export interface Conn {
  send(msg: ClientMsg): boolean;
  close(): void;
}

/** Everything the app needs from the server. The mock (`?mock`) implements the same shape. */
export interface Transport {
  create(name: string): Promise<Seat>;
  join(code: string, name: string): Promise<Seat>;
  resume(code: string, token: string): Promise<Seat>;
  connect(seat: Seat, handlers: ConnHandlers): Conn;
}

export class NetError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function post(path: string, body: unknown): Promise<Seat> {
  let res: Response;
  try {
    res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new NetError('Cannot reach the server. Check your connection.', 0);
  }
  const data = (await res.json().catch(() => ({}))) as Partial<Seat> & { error?: string };
  if (!res.ok) throw new NetError(data.error || (res.status === 404 ? 'No room with that code. Check the letters.' : 'Something went wrong. Try again.'), res.status);
  return { code: String(data.code), id: String(data.id), token: String(data.token) };
}

function connectSocket(seat: Seat, h: ConnHandlers): Conn {
  let ws: WebSocket | null = null;
  let tries = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ping: ReturnType<typeof setInterval> | undefined;
  let stopped = false;
  let everOpened = false;

  const end = (reason: string): void => {
    stopped = true;
    h.onStatus('offline');
    h.onEnd(reason);
  };

  const open = (): void => {
    h.onStatus(tries ? 'reconnecting' : 'connecting');
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${location.host}/api/${seat.code}/socket?token=${encodeURIComponent(seat.token)}`);
    ws.onopen = () => {
      tries = 0;
      everOpened = true;
      h.onStatus('online');
      clearInterval(ping);
      ping = setInterval(() => { if (ws?.readyState === 1) ws.send('ping'); }, 20000);
    };
    ws.onmessage = (e) => {
      if (e.data === 'pong') return;
      let m: { type?: string; state?: RoomState; events?: GameEvent[]; seq?: number; message?: string };
      try { m = JSON.parse(String(e.data)); } catch { return; }
      if (m.type === 'state' && m.state) h.onState(m.state);
      else if (m.type === 'events' && m.events) h.onEvents(m.events, m.seq ?? 0);
      else if (m.type === 'error') h.onError(m.message ?? 'That did not work.');
    };
    ws.onclose = async (e) => {
      clearInterval(ping);
      if (stopped) return;
      const final = FINAL_CLOSE[e.code];
      if (final) return end(final);
      tries++;
      // A socket refused at the handshake looks like a plain close, so ask resume whether the seat still exists.
      if (!everOpened || tries % 3 === 0) {
        const r = await fetch(`/api/${seat.code}/resume`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: seat.token }) }).catch(() => null);
        if (stopped) return;
        if (r && (r.status === 403 || r.status === 404)) return end(r.status === 404 ? 'That room has closed.' : 'This seat has expired.');
      }
      h.onStatus('reconnecting');
      timer = setTimeout(open, backoffMs(tries));
    };
  };
  open();
  return {
    send(msg) {
      if (ws?.readyState !== 1) return false;
      ws.send(JSON.stringify(msg));
      return true;
    },
    close() {
      stopped = true;
      clearTimeout(timer);
      clearInterval(ping);
      try { ws?.close(); } catch { /* already closed */ }
    },
  };
}

export const liveTransport: Transport = {
  create: (name) => post('/api/create', { name }),
  join: (code, name) => post(`/api/${code}/join`, { name }),
  resume: (code, token) => post(`/api/${code}/resume`, { token }),
  connect: connectSocket,
};
