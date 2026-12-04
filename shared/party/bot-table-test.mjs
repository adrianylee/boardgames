// A whole lobby game against a game's real Room, for its party test: the hub ticket seats people and bots, the game
// starts the way the hub starts it, the room's alarm plays every bot turn, and the table reaches a result.
//   const t = await playBotTable({ Room, act, result, botMoves, game: "azul", people: 1, bots: 2, setup: false });
// People are played by the same botMoves (their seat is marked a bot on a copy), plus `extra(s, id)` for moves only a
// person makes, such as a host's "next round". `tick` moves the clock on that many ms per step, for a game whose rules
// wait on real time. Returns { room, moved } with `moved` the bot ids the alarm played.
import assert from "node:assert/strict";
import { nextBotMove } from "./bots.js";

export async function playBotTable({ Room, act, result, botMoves, game, people = 1, bots = 2, level = "hard", setup = false, options = {}, start = { type: "start" }, extra = () => [], tick = 0, env = {}, limit = 20000 }) {
  if (tick) {
    const real = Date.now;
    let t = real();
    Date.now = () => (t += tick);
    try { return await playBotTable({ ...arguments[0], tick: 0 }); } finally { Date.now = real; }
  }
  globalThis.WebSocketRequestResponsePair ??= class {};
  const roster = Array.from({ length: people }, (_, i) => ({ p: "p" + i, n: "P" + i, c: {} }));
  const socket = (id, errors = []) => ({ readyState: 1, deserializeAttachment: () => ({ id }), send(m) { try { const f = JSON.parse(m); if (f.type === "error") errors.push(f.message); } catch {} }, close() {} });
  let scheduled = null;
  const room = new Room({
    storage: { async get() {}, async put() {}, async setAlarm(at) { scheduled = at; }, async getAlarm() { return scheduled; }, async deleteAlarm() { scheduled = null; }, async deleteAll() {} },
    getWebSockets: () => roster.map((x) => socket(x.p)), setWebSocketAutoResponse() {}, acceptWebSocket() {}, blockConcurrencyWhile(f) { this.ready = f(); },
  }, env);
  await room.ctx.ready;
  const says = async (id, a) => { const errors = []; room.rate?.clear?.(); await room.webSocketMessage(socket(id, errors), JSON.stringify(a)); return !errors.length; };
  const res = await room.fetch(new Request("https://x/api/ABCD/party", { method: "POST", body: JSON.stringify({ m: "m1", g: game, c: "ABCD", r: roster, b: bots, bl: level, o: options, a: !setup, you: "p0" }) }));
  assert.equal(res.status, 200, "the ticket seats the table");
  assert.deepEqual(room.s.players.map((p) => p.bot ?? null), [...roster.map(() => null), ...Array(bots).fill(level)], "people first, then the lobby's bots at the lobby's level");
  if (setup) {
    assert.equal(result(room.s), null);
    assert.equal(nextBotMove(room.s, act, botMoves), null, "bots wait on the setup screen");
    assert.ok(await says("p0", start), "the host's own Start begins the game");
  }
  const moved = new Set();
  for (let i = 0; i < limit && !result(room.s); i++) {
    if (room.record.botAt) {
      const due = nextBotMove(room.s, act, botMoves);
      room.record.botAt = 1;
      await room.alarm();
      if (due) moved.add(due.id);
      continue;
    }
    let done = false;
    for (const x of roster) {
      const as = structuredClone(room.s);
      as.players.find((p) => p.id === x.p).bot = "normal";
      for (const a of [...(botMoves(as, x.p, "normal", Math.random) ?? []), ...extra(room.s, x.p)]) if ((done = await says(x.p, a))) break;
      if (done) break;
    }
    assert.ok(done, `the table stalled in phase ${room.s.phase}: no bot is due and no person has a move`);
  }
  assert.ok(result(room.s), "the game reached a result");
  assert.equal(moved.size, bots, "every lobby bot took turns from the room's alarm");
  return { room, moved };
}
