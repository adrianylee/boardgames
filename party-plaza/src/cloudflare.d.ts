// The few Workers runtime names src/worker.js uses that lib.dom does not declare. Types only.

declare class WebSocketPair {
  0: WebSocket;
  1: WebSocket;
}
declare class WebSocketRequestResponsePair {
  constructor(request: string, response: string);
}
interface WebSocket {
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): any;
}
interface ResponseInit {
  webSocket?: WebSocket;
}
