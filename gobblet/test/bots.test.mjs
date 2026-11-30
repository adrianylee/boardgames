import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, legal, view } from "../src/engine.js";
import { botMove, botToMove } from "../src/bot.js";

const lcg = (seed) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

function botGame(levelA, levelB, seed) {
  const rng = lcg(seed), s = createRoom("ABCD", "Host", "h");
  s.players = [];
  for (const [i, level] of [levelA, levelB].entries()) s.players.push({ id: `bot-${i}`, name: level, bot: true, level });
  s.host = "bot-0";
  act(s, "bot-0", { type: "start" });
  let moves = 0;
  while (s.phase === "play" && moves < 600) {
    assert.ok(botToMove(s));
    const a = botMove(s, s.turn, rng);
    assert.ok(legal(s).some((m) => m[0] === a.from[0] && m[1] === a.from[1] && m[2] === a.to), "bot move is legal");
    act(s, s.players[s.turn].id, a);
    moves++;
  }
  return s;
}

test("host adds and removes bots, and view shows them online", () => {
  const s = createRoom("ABCD", "Ann", "a");
  assert.throws(() => act(s, "a", { type: "addBot", level: "insane" }), /Normal or Hard/);
  act(s, "a", { type: "addBot", level: "hard" });
  assert.throws(() => act(s, "a", { type: "addBot", level: "normal" }), /full/);
  const p = view(s, "a", ["a"]).players[1];
  assert.deepEqual([p.bot, p.level, p.online], [true, "hard", true]);
  assert.match(s.players[1].id, /^bot-/);
  act(s, "a", { type: "start" });
  assert.throws(() => act(s, "a", { type: "removeBot", seat: 1 }), /between games/);
  s.phase = "over";
  act(s, "a", { type: "removeBot", seat: 1 });
  assert.equal(s.players.length, 1);
  assert.throws(() => act(s, "a", { type: "removeBot", seat: 0 }), /not a bot/);
});

test("only the host may add a bot", () => {
  const s = createRoom("ABCD", "Ann", "a");
  join(s, "Bo", "b");
  assert.throws(() => act(s, "b", { type: "addBot", level: "hard" }), /Only the host/);
});

test("a bot plays a human to completion with only legal moves", () => {
  const s = createRoom("ABCD", "Ann", "a"), rng = lcg(7);
  act(s, "a", { type: "addBot", level: "hard" });
  act(s, "a", { type: "start" });
  for (let k = 0; k < 400 && s.phase === "play"; k++) {
    if (botToMove(s)) act(s, s.players[s.turn].id, botMove(s, s.turn, rng));
    else { const ms = legal(s), [kind, i, to] = ms[Math.floor(rng() * ms.length)]; act(s, "a", { type: "move", from: [kind, i], to }); }
  }
  assert.equal(s.phase, "over");
  assert.equal(s.winner, 1, "hard bot beats a random player");
});

test("bot-only games reach the end at every level pairing", () => {
  for (const [a, b] of [["normal", "normal"], ["normal", "hard"], ["hard", "normal"], ["hard", "hard"]]) {
    for (let seed = 1; seed <= 2; seed++) {
      const s = botGame(a, b, seed * 31);
      assert.equal(s.phase, "over", `${a} vs ${b} seed ${seed} ended`);
    }
  }
});

test("hard beats normal more often than not", () => {
  let hard = 0, n = 6;
  for (let seed = 1; seed <= n; seed++) {
    const asFirst = seed % 2 === 0, s = botGame(asFirst ? "hard" : "normal", asFirst ? "normal" : "hard", seed * 17);
    if (s.winner === (asFirst ? 0 : 1)) hard++;
  }
  assert.ok(hard > n / 2, `hard won ${hard}/${n}`);
});
