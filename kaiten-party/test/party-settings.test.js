import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, configure } from "../src/engine.js";
import { menuProblem } from "../public/cards.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";
import { addBot } from "../../shared/party/bots.js";

const DEFAULTS = { menu: "first", roll: "maki", appetizer1: "tempura", appetizer2: "sashimi", appetizer3: "miso", special1: "wasabi", special2: "tea", dessert: "greentea", rounds: 3, pass: "left", gentle: false, hideScores: false, anyCount: false };
const COLORS = ["#ff7a59", "#3f7cc9", "#43a36b", "#e5a91a", "#a45ec9", "#e0567f", "#2fa8a0", "#6b6f7d"];
const ticket = (o, colors, b = 0) => ({ m: "m1", g: "kaiten-party", c: "ABCD", r: colors.map((color, i) => ({ p: "p" + i, n: "P" + i, c: { color } })), b, bl: "hard", o: { ...DEFAULTS, ...o }, a: true });
const seat = (t) => seatRoom(t, { createRoom, join, addBot: (s) => addBot(s, join, t.bl), configure });

test("the hub's custom menu, rules and colour picks reach the table with bots, which starts by itself", () => {
  const t = ticket({ menu: "custom", roll: "uramaki", appetizer1: "eel", appetizer2: "tofu", appetizer3: "onigiri", special1: "spoon", special2: "soy", dessert: "fruit", rounds: 2, pass: "alternate", gentle: true, hideScores: true }, [COLORS[3], COLORS[0]], 2);
  const record = { state: seat(t), party: { auto: true } };
  autoStart(record, ["p0", "p1"], act);
  const s = record.state;
  assert.notEqual(s.phase, "lobby", "no second setup page: the game started");
  assert.deepEqual([...s.opts.menu].sort(), ["eel", "fruit", "nigiri", "onigiri", "soy", "spoon", "tofu", "uramaki"]);
  assert.equal(s.opts.preset, "custom");
  assert.equal(s.opts.rounds, 2);
  assert.equal(s.opts.pass, "alternate");
  assert.equal(s.opts.gentle, true);
  assert.equal(s.opts.hideScores, true);
  assert.deepEqual(s.players.slice(0, 2).map((p) => p.color), [COLORS[3], COLORS[0]], "a chosen colour wins over the seat order");
  assert.equal(new Set(s.players.map((p) => p.color)).size, 4, "bots take the colours nobody picked");
  assert.equal(s.players.filter((p) => p.bot === "hard").length, 2, "lobby bots are seated at the lobby's level");
});

test("a rulebook menu is kept as picked, and one the table size can't serve is repaired so the table can start", () => {
  const classic = seat(ticket({ menu: "classic" }, COLORS.slice(0, 2)));
  assert.equal(classic.opts.preset, "classic");
  const dinner = seat(ticket({ menu: "dinner" }, COLORS.slice(0, 2), 6));
  assert.equal(menuProblem(dinner.opts.menu, 8), null, "Dinner for Two works for eight diners after repair");
  assert.equal(dinner.opts.preset, "custom");
  const any = seat(ticket({ menu: "dinner", anyCount: true }, COLORS.slice(0, 2), 6));
  assert.equal(any.opts.preset, "dinner", "with any-count on, nothing is repaired");
  assert.equal(menuProblem(seat(ticket({ menu: "random" }, COLORS.slice(0, 3), 1)).opts.menu, 4), null);
});
