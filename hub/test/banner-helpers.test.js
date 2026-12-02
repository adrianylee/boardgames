import { test } from "node:test";
import assert from "node:assert/strict";
import { groupItems, segmented, percent, statusLine, backoff } from "../public/helpers.js";

const items = (...labels) => labels.map((label, i) => ({ i, label, pressed: null }));
const labels = (list) => list.map((it) => it.label);

test("the banner's ? button takes the game's rules control, by any of the names games use", () => {
  for (const label of ["Rules", "How to play", "How to Play", "Rules and legal", "?", "Help"]) assert.equal(groupItems(items("Sound", label)).rules?.label, label);
  assert.equal(groupItems(items("Sound", "Undo")).rules, null, "no rules control: the button shows disabled");
  const g = groupItems(items("Rules", "Close rules", "How to play"));
  assert.equal(g.rules.i, 0, "the first one wins");
  assert.deepEqual(labels(g.game), ["Close rules", "How to play"], "and the rest stay reachable under Game");
});

test("sound, music and theme controls go under their Settings headings; the rest stay under Game", () => {
  const g = groupItems(items("Sound", "Sound effects", "Mute sounds", "Sound and music", "Music", "Theme", "Switch to dark mode", "Toggle light theme", "Dark theme", "Undo", "Highlight moves", "Standings"));
  assert.deepEqual(labels(g.sound), ["Sound", "Sound effects", "Mute sounds", "Sound and music"]);
  assert.deepEqual(labels(g.music), ["Music"]);
  assert.deepEqual(labels(g.theme), ["Theme", "Switch to dark mode", "Toggle light theme", "Dark theme"]);
  assert.deepEqual(labels(g.game), ["Undo", "Highlight moves", "Standings"]);
  assert.equal(g.sound[1].i, 1, "each keeps the index the game's frame clicks by");
});

test("a game's declared settings go under the heading they name, or by label, and never take the ? button", () => {
  const g = groupItems([
    { i: 0, label: "Table theme", group: "theme", kind: "choice", value: "1", options: [] },
    { i: 1, label: "Tavern ambience", group: "sound", kind: "range", value: 0.5, min: 0, max: 1, step: 0.05 },
    { i: 2, label: "Music", group: "", kind: "range", value: 70, min: 0, max: 100, step: 1 },
    { i: 3, label: "Animations", group: "", kind: "toggle", value: true },
    { i: 4, label: "Show help tips", group: "", kind: "toggle", value: true },
    { i: 5, label: "Dark mode", group: "", kind: "toggle", value: false },
    { i: 6, label: "Rules", kind: "action" },
    { i: 7, label: "Sound", kind: "toggle", value: true },
  ]);
  assert.deepEqual(labels(g.theme), ["Table theme", "Dark mode"]);
  assert.deepEqual(labels(g.sound), ["Tavern ambience", "Sound"], "a declared heading wins over the label");
  assert.deepEqual(labels(g.music), ["Music"]);
  assert.deepEqual(labels(g.game), ["Animations", "Show help tips"], "a declared setting named like help stays a setting");
  assert.equal(g.rules.i, 6, "the ? button is the bar's own rules button");
});

test("a frame from before settings still sorts: its pressed buttons become switches", () => {
  const g = groupItems([{ i: 0, label: "Sound", pressed: "true" }, { i: 1, label: "Music", pressed: "false" }, { i: 2, label: "Undo", pressed: null }]);
  assert.deepEqual([g.sound[0].kind, g.sound[0].value, g.music[0].value, g.game[0].kind], ["toggle", true, false, "action"]);
});

test("a choice is a row of buttons while its labels are short, and a slider reads as a share of its range", () => {
  const opts = (...names) => names.map((label, i) => ({ value: String(i), label }));
  assert.equal(segmented(opts("Low", "Medium", "High")), true);
  assert.equal(segmented(opts("Auto", "High", "Medium", "Low")), true);
  assert.equal(segmented(opts("Diorama", "Painted Papyrus", "Basalt")), false, "long names go in a dropdown");
  assert.equal(segmented(opts("1", "2", "3", "4", "5")), false);
  assert.equal(percent({ value: 0.45, min: 0, max: 1 }), "45%");
  assert.equal(percent({ value: 70, min: 0, max: 100 }), "70%");
  assert.equal(percent({ value: 75, min: 50, max: 100 }), "50%");
});

test("the lobby's line about a running game: its name, its status chips and the minutes since it started", () => {
  const start = 1_000_000;
  assert.equal(statusLine("Azul", ["Round 3"], start, start + 12 * 60000 + 5000), "Azul, Round 3, 12 minutes in");
  assert.equal(statusLine("Azul", [], start, start + 61000), "Azul, 1 minute in");
  assert.equal(statusLine("Azul", ["Round 1", "Bag 80"], start, start + 20000), "Azul, Round 1, Bag 80, just started");
  assert.equal(statusLine("Azul", [], undefined, start), "Azul", "an older lobby frame without a start time");
});

test("the lobby socket backs off 1.5s, 3s, 6s, 12s, then stays at 15s", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 9].map(backoff), [1500, 3000, 6000, 12000, 15000, 15000]);
});
