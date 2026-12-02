// The table's shell: ids the hub embed (party-embed.js), the dice code and the client script all look up by name.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../public/style.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
const has = (id) => new RegExp(`id="${id}"`).test(html);

test("the ids that other code looks up by name are all present", () => {
  for (const id of ["stage", "throwZone", "roundTag", "rulesBtn", "soundBtn", "lobby", "lobbyCode", "startBtn", "feeder", "supply", "prompt", "tray", "mat", "hand", "bonus", "players", "goals", "log", "peek", "tip"]) assert.ok(has(id), `#${id}`);
  assert.match(html, /<header class="bar">/);
  assert.match(html, /<section class="top">/);
});

test("the throw zone is the first child of the stage and the feeder leads the top row", () => {
  assert.match(html, /<div id="stage">\s*<div id="throwZone"/);
  assert.match(html, /<section class="top">\s*<div id="feeder"/);
});

test("the instruction box sits in the top row, the round goals in the side column", () => {
  const top = html.slice(html.indexOf('<section class="top">'), html.indexOf("</section>", html.indexOf('<section class="top">')));
  const side = html.slice(html.indexOf('<aside class="side">'), html.indexOf("</aside>"));
  assert.ok(top.includes('id="prompt"') && top.includes('id="tray"') && !top.includes('id="goals"'));
  assert.ok(side.indexOf('id="players"') < side.indexOf('id="goals"') && side.indexOf('id="goals"') < side.indexOf('id="log"'));
});

test("the hand never scrolls vertically and Bonus shares the In hand line", () => {
  assert.match(css, /\.hand \{[^}]*overflow-x:auto; overflow-y:hidden/);
  assert.match(html, /<div class="hand-head"><h4>In hand[^<]*<small id="handCount"><\/small><\/h4><h4 class="bonus-h">Bonus<\/h4><\/div>/);
});

test("the stage fills the window: fit() sizes it from the scale instead of a fixed page", () => {
  assert.match(app, /Math\.min\(innerWidth \/ 1280, innerHeight \/ 720, 2\.2\)/);
  assert.match(app, /width: innerWidth \/ k/);
  assert.doesNotMatch(css, /width:1440px; height:900px/);
});

test("every card carries its id for the shared hover preview, and the old modals are gone", () => {
  assert.match(app, /data-card="\$\{id\}"/);
  assert.doesNotMatch(app, /function viewBoard|function peek\(/);
});
