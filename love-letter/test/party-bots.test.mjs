import test from "node:test";
import { Room } from "../src/worker.js";
import { act, result } from "../src/engine.js";
import { botMoves } from "../src/bot.js";
import { playBotTable } from "../../shared/party/bot-table-test.mjs";

test("lobby bots are seated from the ticket and play a whole game from the room's alarm", async () => {
  await playBotTable({ Room, act, result, botMoves, game: "love-letter", people: 1, bots: 2, setup: false, extra: (s, id) => (s.phase === "roundEnd" && s.host === id ? [{ type: "next" }] : []) });
});
