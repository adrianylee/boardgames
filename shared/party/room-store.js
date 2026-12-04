import { flushResults } from "./server.js";
import { roomExpiry, scheduleRoomAlarm } from "./idle-room.js";

const TICKET_LIFETIME = 12 * 60 * 60_000;
const REPORT_RETRY = 60_000;
const REPORT_TIMEOUT = 10_000;

export class RoomStore {
  constructor(storage, env, { storageKey = "room" } = {}) {
    this.storage = storage;
    this.env = env;
    this.storageKey = storageKey;
    this.queue = Promise.resolve();
    this.record = null;
    this.retired = [];
  }

  run(task) {
    const next = this.queue.then(task);
    this.queue = next.catch(() => {});
    return next;
  }

  async restore() {
    const saved = await this.storage.get(this.storageKey);
    if (saved?.retired) {
      this.record = saved.active;
      this.retired = saved.retired;
    } else {
      this.record = saved ?? null;
    }
  }

  rejects(match) {
    return this.retired.some((entry) => entry.match === match && entry.expiresAt > Date.now());
  }

  retireIfEmpty(online, now = Date.now()) {
    if (!this.record) return false;
    const deadline = roomExpiry(this.record, online, now);
    return deadline !== null && now >= deadline && this.retire(now);
  }

  retire(now = Date.now()) {
    if (!this.record) return false;
    const party = this.record.party;
    if (party) {
      const outbox = party.outbox?.filter((entry) => entry.result) ?? [];
      outbox.push({ match: party.m, game: party.g, seq: party.seq, table: "closed" });
      // Keep enough data to reject still-valid tickets and deliver these reports after the table is gone.
      this.retired.push({ match: party.m, expiresAt: party.expiresAt ?? now + TICKET_LIFETIME, outbox });
    }
    this.record = null;
    return true;
  }

  async save(online, now = Date.now(), timerAt = null) {
    const deadline = this.record ? roomExpiry(this.record, online, now) : null;
    const pending = [...this.retired, this.record?.party].filter((entry) => entry?.outbox?.length);
    const canReport = this.env.PLATFORM && this.env.PARTY_SECRET;
    await this.writeAndSchedule(now, deadline, timerAt, canReport && pending.length > 0);
    if (!canReport) return;

    const platform = this.env.PLATFORM;
    const env = { ...this.env, PLATFORM: { fetch: (url, init) => platform.fetch(url, { ...init, signal: AbortSignal.timeout(REPORT_TIMEOUT) }) } };
    let changed = false;
    for (const entry of pending) {
      const count = entry.outbox.length;
      await flushResults({ party: entry }, env);
      if (entry.outbox.length !== count) changed = true;
    }
    if (changed) await this.writeAndSchedule(now, deadline, timerAt, pending.some((entry) => entry.outbox.length));
  }

  async writeAndSchedule(now, deadline, timerAt, retryReports) {
    this.retired = this.retired.filter((entry) => entry.expiresAt > now || (retryReports && entry.outbox.length));
    let next = Math.min(deadline ?? Infinity, (this.record ? timerAt : null) ?? Infinity, retryReports ? now + REPORT_RETRY : Infinity);
    for (const { expiresAt } of this.retired) if (expiresAt > now) next = Math.min(next, expiresAt);
    await scheduleRoomAlarm(this.storage, next === Infinity ? null : next);
    if (this.retired.length) await this.storage.put(this.storageKey, { active: this.record, retired: this.retired });
    else if (this.record) await this.storage.put(this.storageKey, this.record);
    else await this.storage.deleteAll();
  }
}
