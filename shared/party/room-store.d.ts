interface Storage {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  deleteAll(): Promise<void>;
  getAlarm(): Promise<number | null>;
  setAlarm(at: number): Promise<void>;
  deleteAlarm(): Promise<void>;
}

interface RoomEnv {
  PARTY_SECRET?: string;
  PLATFORM?: { fetch(url: string, init: RequestInit): Promise<Response> };
}

export class RoomStore<Record extends { emptyAt?: number | null }> {
  constructor(storage: Storage, env: RoomEnv, options?: { storageKey?: string });
  record: Record | null;
  run<T>(task: () => Promise<T> | T): Promise<T>;
  restore(): Promise<void>;
  rejects(match: string): boolean;
  retire(now?: number): boolean;
  retireIfEmpty(online: readonly unknown[], now?: number): boolean;
  save(online: readonly unknown[], now?: number, timerAt?: number | null): Promise<void>;
}
