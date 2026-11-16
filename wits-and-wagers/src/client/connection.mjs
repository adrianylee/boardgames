const WS_PROTOCOL = 'wits.v1';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function api(path, options) {
  const response = await fetch(path, { signal: AbortSignal.timeout(12_000), ...options });
  let data;
  try { data = await response.json(); } catch { throw new ApiError('The table could not respond.', response.status); }
  if (!response.ok) throw new ApiError(data.error || 'The table could not respond.', response.status);
  return data;
}

function post(path, body) {
  return api(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
}

export const normalizeCode = (value) => value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
export const validCode = (value) => /^[A-Z]{4}$/.test(value);
export const createRoom = (entry) => post('/api/rooms', entry);
export const joinRoom = (code, entry) => post('/api/rooms/' + code + '/join', entry);
export const getRoomInfo = (code, signal) => api('/api/rooms/' + code, signal ? { signal } : {});

export function connectRoom({ code, token }, { onState, onStatus, onArena }) {
  const url = new URL('/api/rooms/' + code + '/live', location.href);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  let stopped = false;
  let socket = null;
  let retryTimer = null;
  let heartbeat = null;
  let attempts = 0;
  let lastRevision = -1;
  let sequence = 0;
  const pending = new Map();
  const status = (value) => { if (!stopped) onStatus(value); };

  function failPending() {
    for (const entry of [...pending.values()]) entry.fail(new Error('Connection lost. Reconnecting to the table.'));
  }

  function connect() {
    if (stopped) return;
    status(attempts ? 'reconnecting' : 'connecting');
    const current = new WebSocket(url, [WS_PROTOCOL, 'seat.' + token]);
    socket = current;
    heartbeat = setTimeout(() => {
      if (current.readyState === WebSocket.CONNECTING) current.close();
    }, 10_000);
    current.addEventListener('open', () => {
      if (stopped || current !== socket) return;
      clearTimeout(heartbeat);
    });
    current.addEventListener('message', ({ data }) => {
      if (stopped || current !== socket) return;
      let message;
      try { message = JSON.parse(data); } catch { return; }
      if (message.type === 'arena') {
        onArena(message.frame);
        return;
      }
      if (message.type === 'state') {
        attempts = 0;
        status('connected');
        if (message.state.revision >= lastRevision) {
          lastRevision = message.state.revision;
          onState(message.state);
        }
        return;
      }
      const entry = pending.get(message.id);
      if (message.type === 'ack') entry?.done();
      if (message.type === 'error') entry?.fail(new Error(message.message));
    });
    current.addEventListener('close', ({ code: closeCode }) => {
      if (current !== socket || stopped) return;
      clearTimeout(heartbeat);
      failPending();
      if (closeCode === 4001) {
        status('replaced');
        return;
      }
      if (closeCode === 1008) {
        status('closed');
        return;
      }
      status('reconnecting');
      const delay = Math.min(12_000, 600 * 2 ** attempts++) + Math.floor(Math.random() * 200);
      retryTimer = setTimeout(connect, delay);
    });
  }

  connect();
  return {
    action(action) {
      if (stopped || !socket || socket.readyState !== WebSocket.OPEN) {
        return Promise.reject(new Error('Wait for the connection before trying again.'));
      }
      const id = ++sequence;
      return new Promise((resolve, reject) => {
        const complete = (callback, value) => {
          clearTimeout(timer);
          pending.delete(id);
          callback(value);
        };
        const done = () => complete(resolve);
        const fail = (error) => complete(reject, error);
        const timer = setTimeout(() => fail(new Error('The table did not confirm that action.')), 10_000);
        pending.set(id, { done, fail });
        try { socket.send(JSON.stringify({ id, action })); } catch (error) { fail(error); }
      });
    },
    // Arena input is a stream: nothing is acknowledged, and a dropped message is replaced by the next.
    arenaInput(input) {
      if (stopped || socket?.readyState !== WebSocket.OPEN) return;
      try { socket.send(JSON.stringify({ arena: input })); } catch { /* The next input replaces it. */ }
    },
    disconnect() {
      stopped = true;
      clearTimeout(retryTimer);
      clearTimeout(heartbeat);
      failPending();
      socket?.close();
    },
  };
}
