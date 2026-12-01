import { test } from "node:test";
import assert from "node:assert/strict";
import { validValue, resolveOptions, resolveCosmetics, optionsMisfit } from "../src/games.js";

const game = {
  options: [
    { key: "traders", label: "Traders", type: "toggle", default: false },
    { key: "rounds", label: "Rounds", type: "number", min: 1, max: 5, default: 3 },
    { key: "map", label: "Map", type: "choice", default: "classic", choices: [{ value: "classic", label: "Classic" }, { value: "isles", label: "Isles" }] },
  ],
  cosmetics: [{ key: "color", label: "Colour", type: "choice", unique: true, choices: ["red", "blue", "green"].map((value) => ({ value, label: value })) }],
};

test("options keep valid host choices and fall back to defaults", () => {
  assert.deepEqual(resolveOptions(game, { traders: true, rounds: 9, map: "isles", extra: 1 }), { traders: true, rounds: 3, map: "isles" }, "out-of-range and unknown values are dropped");
  assert.deepEqual(resolveOptions(game), { traders: false, rounds: 3, map: "classic" });
  assert.equal(validValue(game.options[0], "yes"), false, "a toggle takes only true or false");
});

test("colours: first chooser keeps a colour, everyone else gets the next free one", () => {
  const out = resolveCosmetics(game, [{ pid: "a", picks: { color: "blue" } }, { pid: "b", picks: { color: "blue" } }, { pid: "c" }]);
  assert.deepEqual([out.get("a").color, out.get("b").color, out.get("c").color], ["blue", "red", "green"]);
});

test("a setting that doesn't suit the table size stops Start with a reason", () => {
  const g = { options: [{ key: "mode", label: "Mode", type: "choice", default: "coop", choices: [{ value: "coop", label: "Co-op" }, { value: "versus", label: "Teams", minPlayers: 4 }] }, { key: "map", label: "Nordic map", type: "toggle", default: false, maxPlayers: 3 }] };
  assert.equal(optionsMisfit(g, { mode: "coop", map: false }, 2), null);
  assert.match(optionsMisfit(g, { mode: "versus", map: false }, 3), /Teams needs at least 4 players/);
  assert.match(optionsMisfit(g, { mode: "coop", map: true }, 4), /Nordic map is for at most 3 players/);
});
