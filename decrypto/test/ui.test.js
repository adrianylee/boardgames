import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { createRoom, join, act, view, members } from "../src/engine.js";
function page(s, id, expression = 'state=data;sheetSide=state?me().team:null;state?(state.phase==="lobby"?lobby():game()):home()') {
  const element = {
    addEventListener() {},
    querySelectorAll() {
      return [];
    },
    style: {},
  };
  const document = {
    querySelector() {
      return element;
    },
  };
  const context = vm.createContext({
    document,
    URLSearchParams,
    performance,
    setInterval() {},
    setTimeout() {},
    clearTimeout() {},
    localStorage: {
      getItem() {
        return "[]";
      },
    },
    console,
  });
  let source = readFileSync(
    new URL("../public/app.js", import.meta.url),
    "utf8",
  );
  source = source.replace(/\nrender\(\);/, "");
  vm.runInContext(source, context);
  context.data = s ? view(s, id) : null;
  return vm.runInContext(
    expression,
    context,
  );
}
test("chat alerts only the inactive channel with a new teammate message", () => {
  const s = init();
  const result = page(s, "a", `
    state=data;
    const previous={...state, chat:[], privateChat:[]};
    state.chat=[{id:"table",player:"b"}];
    state.privateChat=[{id:"team",player:"c"}];
    markUnreadChat(previous);
    const initial=Array.from(unreadChat);
    chatTab="log";
    unreadChat.clear();
    state.privateChat.push({id:"mine",player:"a"});
    markUnreadChat(previous);
    JSON.stringify([initial, Array.from(unreadChat), chat().includes("unread-dot")]);
  `);
  assert.deepEqual(JSON.parse(result), [["private"], ["table"], true]);
});
function init() {
  const s = createRoom("TEST", "A", "a");
  for (const id of ["b", "c", "d"]) join(s, id, id);
  return s;
}
test("home and all standard play screens render for all seats", () => {
  assert.match(page(), /Create a table/);
  const s = init();
  assert.match(page(s, "a"), /Shuffle teams/);
  for (const p of s.players) act(s, p.id, { type: "ready" });
  act(s, "a", { type: "start" });
  for (const p of s.players) assert.match(page(s, p.id), /replace/);
  for (const p of s.players) act(s, p.id, { type: "wordVote", word: -1 });
  for (const p of s.players) assert.match(page(s, p.id), /Field notes/);
  for (const r of s.current)
    act(s, r.giver, { type: "clues", clues: ["Text!", "Two", "Three"] });
  for (const p of s.players) page(s, p.id);
  for (const t of [0, 1]) {
    const p = members(s, t).find((p) => p.id !== s.current[t].giver);
    act(s, p.id, { type: "guess", kind: "own", code: s.current[t].code });
    act(s, p.id, { type: "lock", kind: "own" });
  }
  for (const p of s.players) assert.match(page(s, p.id), /debrief/);
});
test("category, token-spending, finale, and result screens render", () => {
  const s = init();
  for (const p of s.players) act(s, p.id, { type: "ready" });
  act(s, "a", { type: "start" });
  for (const p of s.players) act(s, p.id, { type: "wordVote", word: -1 });
  s.phase = "category";
  for (const p of s.players) assert.match(page(s, p.id), /human review/);
  s.phase = "disc";
  for (const p of s.players) assert.match(page(s, p.id), /Spend two/);
  s.phase = "final";
  s.provisional = 0;
  s.final = {
    stage: "challenger",
    turn: 1,
    guesses: [null, null],
    judgments: [null, null],
    drafts: {},
    accepted: {},
  };
  for (const p of s.players) assert.match(page(s, p.id), /Final chance/);
  s.phase = "ended";
  s.winner = 1;
  assert.match(page(s, "a"), /Black team wins/);
});

test("lobby gates three-player mode and puts invite and exit in the header", () => {
  const s = init();
  const html = page(s, "a");
  assert.ok(!html.includes('id="capacity"'));
  assert.doesNotMatch(html, /Copy invite link/);
  const index = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  assert.match(index, /<header>[\s\S]*id="copy-invite"[\s\S]*id="how-to-play"[\s\S]*id="leave-room"[\s\S]*<\/header>/);
  assert.doesNotMatch(index, /id="connection"/);
  assert.match(html, /id="three"[^>]*disabled/);
  assert.match(html, /team-name-form/);
  assert.ok(!html.includes("Comms channel"));
  assert.match(html, />Chat<\/button>[\s\S]*>Team<\/button>[\s\S]*>Log<\/button>/);
  assert.match(html, /kick-target/);
});
test("final verifier alone gets controls and four guesses remain in a single row container", () => {
  const s = init();
  for (const p of s.players) act(s, p.id, { type: "ready" });
  act(s, "a", { type: "start" });
  for (const p of s.players) act(s, p.id, { type: "wordVote", word: -1 });
  s.phase = "final";
  s.provisional = 0;
  s.final = {
    stage: "challenger",
    turn: 1,
    revealed: true,
    guesses: [
      ["a", "b", "c", "d"],
      ["w", "x", "y", "z"],
    ],
    judgments: [null, null],
    drafts: {},
    accepted: {},
    verifiers: [members(s, 0)[1].id, members(s, 1)[1].id],
  };
  const verifier = s.final.verifiers[0],
    other = members(s, 0).find((p) => p.id !== verifier).id;
  assert.match(page(s, verifier), /id="judge"/);
  assert.ok(!page(s, other).includes('id="judge"'));
  assert.match(page(s, other), /is verifying words/);
  assert.match(page(s, verifier), /final-words/);
});
test("countdown uses server anchor and monotonic elapsed time, independent of client wall clock", () => {
  let mono = 500;
  const timer = { textContent: "" };
  const document = {
    querySelector(q) {
      return q === "#timer" ? timer : { addEventListener() {} };
    },
  };
  const ctx = vm.createContext({
    document,
    URLSearchParams,
    performance: { now: () => mono },
    setInterval() {},
    setTimeout() {},
    clearTimeout() {},
    localStorage: {
      getItem() {
        return "[]";
      },
    },
  });
  let source = readFileSync(
    new URL("../public/app.js", import.meta.url),
    "utf8",
  ).replace(/\nrender\(\);/, "");
  vm.runInContext(source, ctx);
  vm.runInContext(
    "state={deadline:135000};clockAnchor={server:100000,local:500};updateTimer()",
    ctx,
  );
  assert.equal(timer.textContent, "35s");
  mono += 10000;
  vm.runInContext("updateTimer()", ctx);
  assert.equal(timer.textContent, "25s");
  mono += 25000;
  vm.runInContext("updateTimer()", ctx);
  assert.equal(timer.textContent, "0s");
});
