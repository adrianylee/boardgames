import { useEffect, useRef, useState } from 'react';
import type { BotLevel } from '../game/bot.ts';
import type { GameView } from '../game/view.ts';
import type { TableControls } from '../worker/controls.ts';
import type { RoomSettings } from '../worker/game-commands.ts';

export type RoomAction = Record<string, unknown> & { type: string };

export interface Seat { id: string; name: string; online: boolean; color: number; bot?: BotLevel }
export interface ChatMessage { id: string; playerId: string; name?: string; text: string; timestamp: number }
export interface Lobby {
  type: 'room';
  self: string;
  hostId: string;
  players: Seat[];
  chat: ChatMessage[];
  settings: RoomSettings;
  game?: GameView;
  controls?: TableControls;
}

export const validRoom = /^(?:[a-z]{4}|[a-f0-9]{32})$/;
export const roomPath = /^\/room\/([a-z]{4}|[a-f0-9]{32})\/?$/i;
const credentialKey = (id: string) => `quacks-seat:${id}`;
const recentRoomKey = 'quacks-recent-room';

function storage(kind: 'local' | 'session') {
  try { return kind === 'local' ? localStorage : sessionStorage; } catch { return null; }
}

export function recentRoom() { return storage('local')?.getItem(recentRoomKey) ?? null; }

/** A party lobby opens the table at /?room=<code> inside its own page; invite links use /room/<code>. */
export function currentRoom() {
  const fromQuery = new URLSearchParams(location.search).get('room')?.toLowerCase();
  return roomPath.exec(location.pathname)?.[1]?.toLowerCase() ?? (fromQuery && validRoom.test(fromQuery) ? fromQuery : undefined);
}

export function savedSeat(roomId: string) {
  // party-embed.js leaves a lobby seat here; it replaces any older credential kept for the same room code.
  const ticketed = storage('local')?.getItem(`quacks-party-seat-${roomId}`);
  if (ticketed) {
    storage('local')?.removeItem(`quacks-party-seat-${roomId}`);
    saveSeat(roomId, ticketed);
  }
  return storage('session')?.getItem(credentialKey(roomId)) ?? storage('local')?.getItem(credentialKey(roomId)) ?? null;
}

function saveSeat(roomId: string, token: string) {
  storage('session')?.setItem(credentialKey(roomId), token);
  storage('local')?.setItem(credentialKey(roomId), token);
  storage('local')?.setItem(recentRoomKey, roomId);
}

function forgetSeat(roomId: string) {
  storage('session')?.removeItem(credentialKey(roomId));
  storage('local')?.removeItem(credentialKey(roomId));
}

export function newCredential() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function createRoom(name: string, password?: string) {
  const token = newCredential();
  const response = await fetch('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, token, password }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Could not create a room.');
  if (typeof result.roomId !== 'string' || !validRoom.test(result.roomId)) throw new Error('The server returned an invalid room code.');
  saveSeat(result.roomId, token);
  return result.roomId as string;
}

export function useRoom(roomId: string, credentials: { token: string; name?: string; password?: string } | null) {
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [status, setStatus] = useState<'connecting' | 'online' | 'offline'>('connecting');
  const [error, setError] = useState('');
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const connection = useRef<WebSocket | null>(null);
  const lobbyRef = useRef(false);

  useEffect(() => {
    if (!credentials) return;
    let disposed = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    let ping: ReturnType<typeof setInterval>;

    function connect() {
      if (disposed) return;
      setStatus('connecting');
      let authenticated = false;
      const endpoint = new URL(`/api/rooms/${roomId}`, location.href);
      endpoint.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(endpoint);
      connection.current = socket;
      socket.onopen = () => socket.send(JSON.stringify({ type: 'hello', ...credentials }));
      socket.onmessage = event => {
        const message = JSON.parse(event.data) as Lobby | { type: 'error'; message: string };
        if (message.type === 'error') {
          if (!authenticated) {
            setError(message.message);
            lobbyRef.current = false;
            setLobby(null);
            socket.onclose = null;
            socket.close();
            setStatus('offline');
          } else setToast({ id: Date.now(), text: message.message });
          return;
        }
        authenticated = true;
        attempts = 0;
        saveSeat(roomId, credentials!.token);
        setError('');
        lobbyRef.current = true;
        setLobby(message);
        setStatus('online');
      };
      socket.onclose = event => {
        if (disposed) return;
        setStatus('offline');
        if (event.code === 4003 || event.code === 4004) {
          forgetSeat(roomId);
          setLobby(null);
          setError(event.reason || 'This seat is unavailable.');
          return;
        }
        if (attempts >= 6 && !lobbyRef.current) {
          setError('This room could not be reached. Check the invite link or try again.');
          return;
        }
        timer = setTimeout(connect, Math.min(800 * 2 ** attempts++, 10000));
      };
    }

    setError('');
    connect();
    const wake = () => {
      if (document.visibilityState === 'visible' && connection.current?.readyState !== WebSocket.OPEN) {
        clearTimeout(timer);
        attempts = 0;
        connect();
      }
    };
    document.addEventListener('visibilitychange', wake);
    ping = setInterval(() => {
      if (connection.current?.readyState === WebSocket.OPEN) connection.current.send('{"type":"ping"}');
    }, 25000);
    return () => {
      disposed = true;
      clearTimeout(timer);
      clearInterval(ping);
      document.removeEventListener('visibilitychange', wake);
      connection.current?.close();
      connection.current = null;
    };
  }, [roomId, credentials]);

  function send(action: RoomAction) {
    const socket = connection.current;
    if (socket?.readyState !== WebSocket.OPEN) {
      setToast({ id: Date.now(), text: 'Reconnecting… try again in a moment.' });
      return false;
    }
    socket.send(JSON.stringify(action));
    return true;
  }

  return { lobby, status, error, send, toast };
}
