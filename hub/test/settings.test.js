import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultOptions, defaultCosmetics } from "../src/games.js";

const game = {
  options: [
    { key: "traders", label: "Traders", type: "toggle", default: false },
    { key: "map", label: "Map", type: "choice", default: "classic", choices: [{ value: "classic", label: "Classic" }, { value: "isles", label: "Isles" }] },
  ],
  cosmetics: [
    { key: "color", label: "Colour", type: "choice", unique: true, choices: ["red", "blue"].map((value) => ({ value, label: value })) },
    { key: "hat", label: "Hat", type: "choice", choices: ["cap", "fez"].map((value) => ({ value, label: value })) },
  ],
};

test("the ticket carries every option's default", () => {
  assert.deepEqual(defaultOptions(game), { traders: false, map: "classic" });
  assert.deepEqual(defaultOptions({}), {});
});

test("unique picks go to seats in order, then repeat the first; other picks take the first choice", () => {
  assert.deepEqual(defaultCosmetics(game, ["a", "b", "c"]), { a: { color: "red", hat: "cap" }, b: { color: "blue", hat: "cap" }, c: { color: "red", hat: "cap" } });
});
