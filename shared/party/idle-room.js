export const ROOM_IDLE_MS = 2 * 60_000;

export function roomExpiry(record, online, now = Date.now()) {
  record.emptyAt = online.length ? null : record.emptyAt ?? now;
  return record.emptyAt === null ? null : record.emptyAt + ROOM_IDLE_MS;
}

export async function scheduleRoomAlarm(storage, expiresAt, retryAt = null) {
  const next = expiresAt === null ? retryAt : retryAt === null ? expiresAt : Math.min(expiresAt, retryAt);
  const current = await storage.getAlarm();
  if (current === next) return;
  if (next === null) await storage.deleteAlarm();
  else await storage.setAlarm(next);
}
