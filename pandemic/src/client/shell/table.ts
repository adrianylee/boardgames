// The seam between the shell and the table worker's `mountTable(host, deps)`.
import type { GameEvent } from '../../engine/types.ts';
import type * as Audio from '../audio/index.ts';
import type { ClientMsg, RoomState } from './model.ts';
import type { ConnStatus } from './net.ts';

export interface TableDeps {
  /** latest server state; `state.game` is non-null while the table is mounted */
  getState(): RoomState;
  onState(fn: (state: RoomState) => void): () => void;
  /** `events` frames arrive just before the `state` that contains their effects */
  onEvents(fn: (events: GameEvent[], seq: number) => void): () => void;
  onError(fn: (message: string) => void): () => void;
  onStatus(fn: (status: ConnStatus) => void): () => void;
  status(): ConnStatus;
  /** false when the socket is not open */
  send(msg: ClientMsg): boolean;
  toast(message: string): void;
  audio: typeof Audio;
  /** colour for a seat index, shared with the lobby */
  seatColour(seat: number): string;
}

export interface TableHandle {
  destroy(): void;
}

export type MountTable = (host: HTMLElement, deps: TableDeps) => TableHandle | void | Promise<TableHandle | void>;

const params = new URLSearchParams(location.search);

/** `?stub` mounts the placeholder instead of the real table, for reviewing the shell with the mock server. */
export async function loadTable(): Promise<MountTable> {
  if (params.has('stub')) return (await import('./tableStub.ts')).mountTable;
  return (await import('../table/index.ts')).mountTable;
}
