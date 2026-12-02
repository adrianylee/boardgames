import test from "node:test";
import { readFileSync } from "node:fs";
import { Room } from "../src/worker.js";
import { act, result } from "../src/engine.js";
import { botMoves } from "../src/bot.js";
import { playBotTable } from "../../shared/party/bot-table-test.mjs";

const defaults = Object.fromEntries(JSON.parse(readFileSync(new URL("../party.json", import.meta.url), "utf8")).options.map((o) => [o.key, o.default]));
test("lobby bots are seated from the ticket and play a whole game from the room's alarm", async () => {
  await playBotTable({ Room, act, result, botMoves, game: "thats-not-a-hat", people: 1, bots: 2, setup: true, options: defaults, tick: 500, extra: (s, id) => (s.phase === "roundEnd" && s.host === id ? [{ type: "next" }] : []) });
});
