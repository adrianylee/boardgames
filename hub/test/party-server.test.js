import { test } from "node:test";
import assert from "node:assert/strict";
import { sign, verify, gameKey, peek, seatRoom, autoStart } from "../../shared/party/server.js";
import * as mind from "../../the-mind/src/engine.js";

const ticket = { m: "match1", g: "the-mind", c: "ABCD", r: [{ p: "h", n: "Host" }, { p: "g", n: "Guest" }], a: true };
const table = (auto = true) => ({ state: seatRoom(ticket, mind), party: { auto } });

test("the game starts by itself once everyone on the roster has the table open", () => {
  const record = table();
  autoStart(record, ["h"], mind.act);
  assert.equal(record.state.phase, "lobby", "waits for the guest");
  autoStart(record, ["h", "g"], mind.act);
  assert.notEqual(record.state.phase, "lobby", "started without a second Start press");
});

test("a game flagged for setup keeps its own Start", () => {
  const record = table(false);
  autoStart(record, ["h", "g"], mind.act);
  assert.equal(record.state.phase, "lobby");
});

test("a game key opens only that game's tickets and reports", async () => {
  const master = "master-secret", mindKey = await gameKey(master, "the-mind"), azulKey = await gameKey(master, "azul");
  const token = await sign(mindKey, { game: "the-mind", exp: Date.now() + 60000 });
  assert.equal((await verify(await gameKey(master, peek(token).game), token)).game, "the-mind");
  await assert.rejects(verify(azulKey, token));
  const forged = await sign(azulKey, { game: "the-mind", exp: Date.now() + 60000 });
  await assert.rejects(verify(await gameKey(master, peek(forged).game), forged), "azul's key cannot report for the-mind");
});
