import { test } from "node:test";
import assert from "node:assert/strict";
import { groupItems, statusLine, backoff } from "../public/helpers.js";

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
