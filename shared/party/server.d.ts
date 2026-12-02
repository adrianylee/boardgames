// Types for server.js, for game Workers written in TypeScript.

export interface PartyTicket {
  m: string;
  g: string;
  c: string;
  r: Array<{ p: string; n: string; c?: Record<string, unknown> }>;
  b?: number;
  bl?: string;
  o?: Record<string, unknown>;
  a?: boolean;
  you: string;
  exp: number;
}
export interface PartyRecord<S = any> {
  state: S;
  party?: { m: string; g: string; auto?: boolean; seq: number; reported: boolean; outbox: unknown[]; table?: string };
}
type Join<S> = (state: S, name: string, id: string) => unknown;

export function sign(secret: string, payload: unknown): Promise<string>;
export function gameKey(master: string, game: string): Promise<string>;
export function localRequest(req: Request): boolean;
export function peek(token: string): any;
export function verify(secret: string | undefined, token: unknown): Promise<any>;
export function seatRoom<S>(ticket: PartyTicket, game: { createRoom: (code: string, name: string, id: string) => S; join: Join<S>; addBot?: (state: S) => unknown; configure?: (state: S, options: Record<string, unknown>, roster: PartyTicket["r"]) => unknown }): S;
export function autoStart<S>(record: PartyRecord<S>, online: string[], act: (state: S, id: string, action: unknown) => unknown): void;
export function inSetup(state: any): boolean;
export function seatLate<S>(record: PartyRecord<S>, ticket: PartyTicket, table: { join: Join<S>; open?: (state: S) => boolean }): string | null;
export function trackResult<S>(record: PartyRecord<S>, result: (state: S) => unknown, table?: { join?: Join<S>; open?: (state: S) => boolean }): void;
export function flushResults(record: { party?: PartyRecord["party"] }, env: unknown): Promise<void>;
