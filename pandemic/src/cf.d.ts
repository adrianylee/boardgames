// Minimal Cloudflare Workers typings for src/worker.ts (the full @cloudflare/workers-types package is not a dependency).
interface DoSocket extends WebSocket {
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): { id: string } | null;
}
interface DoStorage {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  deleteAll(): Promise<void>;
  getAlarm(): Promise<number | null>;
  setAlarm(at: number): Promise<void>;
  deleteAlarm(): Promise<void>;
}
interface DoState {
  storage: DoStorage;
  blockConcurrencyWhile<T>(fn: () => Promise<T>): Promise<T>;
  acceptWebSocket(ws: WebSocket): void;
  getWebSockets(): DoSocket[];
  setWebSocketAutoResponse(pair: unknown): void;
}
interface DoStub {
  fetch(req: Request): Promise<Response>;
}
interface DoNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): DoStub;
}
declare class WebSocketRequestResponsePair {
  constructor(request: string, response: string);
}
declare class WebSocketPair {
  0: WebSocket;
  1: WebSocket;
}
