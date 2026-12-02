// Runs the real shared/party/embed.js against a small stand-in for the page: what a direct visitor gets, what the game's
// frame offers the hub's banner, and what a change sent back from the hub's Settings menu does to the game's controls.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const source = fs.readFileSync(path.resolve(import.meta.dirname, "../../shared/party/embed.js"), "utf8");
const HUB = "https://boardgames.beancryptomogul.workers.dev";
const camel = (name) => name.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase());

// An element as the embed sees it. `children` are a choice's buttons; `onclick` stands for the game's own handler.
function el(tagName, attrs = {}, props = {}) {
  const node = {
    tagName, attrs: { ...attrs }, events: [], clicks: 0, textContent: "", title: "", children: [], ...props,
    get dataset() { return Object.fromEntries(Object.entries(node.attrs).filter(([k]) => k.startsWith("data-")).map(([k, v]) => [camel(k), v])); },
    getAttribute: (k) => node.attrs[k] ?? null,
    hasAttribute: (k) => k in node.attrs,
    setAttribute: (k, v) => { node.attrs[k] = String(v); },
    closest: (selector) => (selector.split(", ").some((s) => s.slice(1, -1) in node.attrs) ? node : null),
    querySelectorAll: (selector) => node.children.filter((c) => selector !== "[data-party-option]" || "data-party-option" in c.attrs),
    click() { node.clicks++; if (tagName === "INPUT") node.checked = !node.checked; props.onclick?.(node); },
    dispatchEvent(e) { node.events.push(e.type); },
  };
  return node;
}
const button = (label, attrs = {}, props = {}) => el("BUTTON", attrs, { textContent: label, ...props });
// A game's own toggle: its handler flips aria-pressed, as the games' sound buttons do.
const toggle = (label, pressed, attrs = {}) => button(label, { "aria-pressed": String(pressed), ...attrs }, { onclick: (b) => b.setAttribute("aria-pressed", b.attrs["aria-pressed"] !== "true") });

const nativeTag = { game: "hot-streak", app: "/app.js", seat: "local:seat-{code}" };

async function page({ hostname = "azul.beancryptomogul.workers.dev", framed = true, search = "?ticket=T", tag = { game: "azul", app: "/app.js", seat: "local:azul-seat-{code}" }, declared = [], bar = [], status = [], initial = {} } = {}) {
  const seen = { messages: [], redirects: [], scripts: [], stored: { ...initial }, listeners: {} };
  const parent = { postMessage: (msg) => seen.messages.push(msg) };
  const window = framed ? {} : parent;
  const document = {
    querySelector: () => ({ dataset: tag }),
    querySelectorAll: (selector) => (selector === "[data-party-setting]" ? declared : selector.startsWith(":is(") ? bar : status),
    createElement: (name) => ({ name }),
    head: { append() {} },
    body: { append: (node) => { if (node.name === "script") seen.scripts.push(node.src); } },
    referrer: "https://hub.example/",
  };
  const storage = { getItem: (k) => seen.stored[k] ?? null, setItem: (k, v) => { seen.stored[k] = v; } };
  vm.runInNewContext(source, {
    document, window, parent, URL, URLSearchParams, Event,
    location: { hostname, search, replace: (url) => seen.redirects.push(url) },
    fetch: async () => ({ ok: true, json: async () => ({ code: "ABCD", token: "seat-token" }) }),
    localStorage: storage, sessionStorage: storage, history: { replaceState() {} },
    MutationObserver: class { constructor(fn) { seen.mutated = fn; } observe() {} },
    addEventListener: (type, fn) => { seen.listeners[type] = fn; },
  });
  await new Promise(setImmediate);
  // Messages are built inside the vm; JSON brings them into this realm for deepEqual.
  seen.items = () => JSON.parse(JSON.stringify(seen.messages.findLast((m) => m.type === "bar").items));
  seen.hub = (data) => seen.listeners.message({ source: parent, data: { source: "party-banner", ...data } });
  return seen;
}

test("opened on its own address, a game sends the player to its page on the hub", async () => {
  const direct = await page({ framed: false, search: "" });
  assert.deepEqual(direct.redirects, [`${HUB}/#game/azul`]);
  assert.deepEqual(direct.scripts, [], "the game itself never loads");
  const invite = await page({ framed: false, search: "?room=WXYZ" });
  assert.deepEqual(invite.redirects, [`${HUB}/#game/azul`], "the game's own invite links go to the hub too");
  const second = await page({ framed: false, search: "?room=WXYZ", tag: { game: "shadows-in-the-forest", app: "/board/app.js" } });
  assert.deepEqual(second.redirects, [`${HUB}/#game/shadows-in-the-forest`], "a second page of the game does the same");
});

test("localhost and the hub's iframe still load the game", async () => {
  for (const hostname of ["localhost", "127.0.0.1"]) {
    const local = await page({ hostname, framed: false, search: "" });
    assert.deepEqual([local.redirects, local.scripts], [[], ["/app.js"]], `${hostname} loads the game for development`);
  }
  const seated = await page();
  assert.deepEqual([seated.redirects, seated.scripts], [[], ["/app.js"]]);
  assert.equal(seated.stored["azul-seat-ABCD"], "seat-token", "the ticket became a seat where the game looks for it");
  const second = await page({ search: "?room=ABCD", tag: { game: "shadows-in-the-forest", app: "/board/app.js" } });
  assert.deepEqual([second.redirects, second.scripts, second.messages], [[], ["/board/app.js"], []], "a second page inside the iframe just loads");
});

test("declared settings reach the banner as switches, sliders and choices, ahead of the bar's own buttons", async () => {
  const theme = el("DIV", { "data-party-setting": "Table theme", "data-party-group": "Theme" }, { children: [toggle("Papyrus", false, { "data-party-option": "Papyrus" }), toggle("Basalt", true, { "data-party-option": "Basalt" })] });
  const pace = el("DIV", { "data-party-setting": "Pace" }, { children: [toggle("Calm", true), toggle("Brisk", false)] });
  const p = await page({
    tag: nativeTag,
    declared: [
      el("INPUT", { "data-party-setting": "Music volume", "data-party-group": "Music" }, { type: "range", value: "70", min: "0", max: "100", step: "1" }),
      el("INPUT", { "data-party-setting": "Animations" }, { type: "checkbox", checked: true }),
      toggle("♪", true, { "data-party-setting": "Sound" }),
      toggle("Mute sounds", true, { "data-party-setting": "Sound effects", "data-party-invert": "" }),
      el("SELECT", { "data-party-setting": "Graphics" }, { value: "high", options: [{ value: "low", textContent: "Low" }, { value: "high", textContent: " High " }] }),
      theme, pace,
      button("2x", { "data-party-setting": "Animation speed", "data-party-group": "Game" }),
    ],
    bar: [button("Rules"), button("⚙", { "aria-label": "Settings" }), button("Copy invite"), button("Leave table"), toggle("Chat", false), button("Hidden", { hidden: "" }), button("Standings", { "data-party-skip": "" })],
  });
  assert.deepEqual(p.items(), [
    { i: 0, label: "Music volume", group: "music", kind: "range", value: 70, min: 0, max: 100, step: 1, disabled: false },
    { i: 1, label: "Animations", group: "", kind: "toggle", value: true, disabled: false },
    { i: 2, label: "Graphics", group: "", kind: "choice", value: "high", options: [{ value: "low", label: "Low" }, { value: "high", label: "High" }], disabled: false },
    { i: 3, label: "Table theme", group: "theme", kind: "choice", value: "1", options: [{ value: "0", label: "Papyrus" }, { value: "1", label: "Basalt" }], disabled: false },
    { i: 4, label: "Pace", group: "", kind: "choice", value: "0", options: [{ value: "0", label: "Calm" }, { value: "1", label: "Brisk" }], disabled: false },
    { i: 5, label: "Animation speed", group: "game", kind: "action", value: "2x", disabled: false },
    { i: 6, label: "Rules", kind: "action" },
    { i: 7, label: "Chat", kind: "toggle", value: false },
  ], "the Settings opener, invite, leave, hidden and skipped buttons stay out");
});

test("a game that declares nothing still has its bar mirrored, its own Settings button included", async () => {
  const p = await page({ bar: [button("Settings"), toggle("Sound", true)] });
  assert.deepEqual(p.items(), [{ i: 0, label: "Effects volume", group: "sound", kind: "range", value: 100, min: 0, max: 100, step: 1 }, { i: 1, label: "Settings", kind: "action" }]);
});

test("a change from the hub's menu is made the way a player would make it", async () => {
  const volume = el("INPUT", { "data-party-setting": "Music volume" }, { type: "range", value: "70", min: "0", max: "100", step: "1" });
  const motion = el("INPUT", { "data-party-setting": "Animations" }, { type: "checkbox", checked: true });
  const sound = toggle("♪", true, { "data-party-setting": "Sound" });
  const mute = toggle("Mute", false, { "data-party-setting": "Sound effects", "data-party-invert": "" });
  const quality = el("SELECT", { "data-party-setting": "Graphics" }, { value: "high", options: [{ value: "low", textContent: "Low" }, { value: "high", textContent: "High" }] });
  const pace = el("DIV", { "data-party-setting": "Pace" }, { children: [toggle("Calm", true), toggle("Brisk", false)] });
  const rules = button("Rules");
  const p = await page({ tag: nativeTag, declared: [volume, motion, sound, mute, quality, pace], bar: [rules] });

  p.hub({ type: "set", i: 0, label: "Music volume", value: 35 });
  assert.deepEqual([volume.value, volume.events], ["35", ["input", "change"]], "a slider gets the value, then input and change for the game's handlers");
  assert.equal(p.items()[0].value, 35, "and the new state is reported back");

  p.hub({ type: "set", i: 1, label: "Animations", value: true });
  assert.equal(motion.clicks, 0, "already on: nothing is pressed");
  p.hub({ type: "set", i: 1, label: "Animations", value: false });
  assert.deepEqual([motion.clicks, motion.checked, p.items()[1].value], [1, false, false]);

  p.hub({ type: "set", i: 2, label: "Graphics", value: "low" });
  assert.deepEqual([quality.value, quality.events], ["low", ["input", "change"]]);
  p.hub({ type: "set", i: 3, label: "Pace", value: "1" });
  assert.deepEqual(pace.children.map((c) => c.clicks), [0, 1], "a choice presses the option picked");

  p.hub({ type: "click", i: 4, label: "Rules" });
  assert.equal(rules.clicks, 1);
  p.hub({ type: "click", i: 4 });
  assert.equal(rules.clicks, 2, "an older hub page presses by position alone");
  p.hub({ type: "set", i: 2, label: "Music volume", value: true });
  assert.equal(sound.clicks, 0, "a control that moved since the menu was drawn is left alone");
});

test("the hub's menu asks for the settings as it opens, catching values the game set from script", async () => {
  const volume = el("INPUT", { "data-party-setting": "Music volume" }, { type: "range", value: "50" });
  const p = await page({ tag: nativeTag, declared: [volume] });
  volume.value = "80";
  p.hub({ type: "sync" });
  assert.equal(p.items()[0].value, 80);
});

test("legacy mute becomes a granular slider, survives reload, and stays player-local", async () => {
  const mute = toggle("Mute sounds", true, { "data-party-setting": "Sound", "data-party-invert": "" });
  const p = await page({ declared: [mute] });
  assert.equal(p.items()[0].value, 0);
  p.hub({ type: "set", i: 0, label: "Effects volume", value: 41 });
  assert.deepEqual([mute.clicks, p.items()[0].value, p.stored["party-volume:azul"]], [1, 41, "41"]);
  p.hub({ type: "set", i: 0, label: "Effects volume", value: 101 });
  assert.equal(p.items()[0].value, 41);
  assert.equal((await page({ initial: p.stored })).items()[0].value, 41);
  assert.equal((await page()).items()[0].value, 100);
});

test("games without audio do not get a pretend volume control", async () => {
  const p = await page({ tag: { game: "the-mind", app: "/app.js", seat: "local:seat" }, bar: [button("Rules")] });
  assert.deepEqual(p.items(), [{ i: 0, label: "Rules", kind: "action" }]);
});
