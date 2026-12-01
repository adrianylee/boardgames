import { COLORS, COLOR_NAME, fullDeck, suitOf, valueOf, isSub, tricksPerMission, trickWinner, legalCards, commPosition, commChoices, rng, shuffle } from "./cards.js";
import { TASKS, TASK_BY_KEY, taskDiff, evaluate, dealBlocks } from "./tasks.js";
import { MISSIONS, missionFor, ENDLESS_START } from "./missions.js";

export const MIN_PLAYERS = 3, MAX_PLAYERS = 5;
const fail = (m) => { throw new Error(m); };
const seatOf = (s, id) => s.players.findIndex((p) => p.id === id);
const emit = (s, ev) => { s.log.push({ id: ++s.logId, ...ev }); if (s.log.length > 80) s.log.splice(0, s.log.length - 80); };

export function createRoom(code, name, id, seed = Math.floor(Math.random() * 2 ** 31)) {
  return {
    code, host: id, phase: "lobby", seed, players: [{ id, name }],
    lobby: { name: null, persistent: false },
    opts: { mode: "sequence", start: null, realtime: true },
    progress: { missions: {}, totalAttempts: 0, taskDeck: null, taskDiscard: [], sessions: 0 },
    game: null, log: [], logId: 0,
  };
}

export function join(s, name, id) {
  if (s.phase !== "lobby") fail("The crew is mid-mission. Claim an existing seat instead.");
  if (s.players.length >= MAX_PLAYERS) fail("The crew is full (5 divers).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken at this table.");
  s.players.push({ id, name });
}

export const mp = (s, n) => (s.progress.missions[n] ??= { attempts: 0, distress: false, done: false, skipped: false, logged: 0 });

export function nextMission(s, mode = s.opts.mode, from = s.game?.n ?? 0) {
  const undone = [];
  for (let n = 1; n <= 32; n++) if (!s.progress.missions[n]?.done) undone.push(n);
  if (mode === "random") {
    if (undone.length) return undone[Math.floor(rng(s) * undone.length)];
    return 1 + Math.floor(rng(s) * 32);
  }
  if (!undone.length) {
    let n = ENDLESS_START;
    while (s.progress.missions[n]?.done) n++;
    return n;
  }
  return undone.find((n) => n > from) ?? undone[0];
}

// ---------- attempts
function orderFrom(s, from) { return Array.from({ length: s.players.length }, (_, i) => (from + i) % s.players.length); }

function startMission(s, n) {
  const m = missionFor(n);
  if (!m) fail("Unknown mission.");
  s.phase = "game";
  s.game = { n, stage: "briefing", rt: !!m.rt, hands: [], tasks: [], tricks: [], cur: null, result: null, comm: [], attempt: 0 };
  emit(s, { type: "mission", n });
}

function difficultyFor(g, nPlayers) {
  const m = missionFor(g.n);
  if (m.rt && !g.rt && m.rt.fallbackDiff) return m.rt.fallbackDiff;
  return m.diff;
}

function drawTasks(s, target, n, noBan = false) {
  const pr = s.progress;
  if (!pr.taskDeck) pr.taskDeck = shuffle(s, TASKS.map((t) => t.id));
  for (let tries = 0; tries < 30; tries++) {
    let sum = 0;
    const chosen = [];
    for (const id of pr.taskDeck) {
      if (noBan && TASKS[id].captainBan) continue;
      const d = taskDiff(TASKS[id], n);
      if (sum + d <= target) { chosen.push(id); sum += d; if (sum === target) break; }
    }
    if (sum === target) {
      pr.taskDeck = pr.taskDeck.filter((id) => !chosen.includes(id));
      pr.taskDiscard.push(...chosen);
      return chosen;
    }
    pr.taskDeck = shuffle(s, [...pr.taskDeck, ...pr.taskDiscard]);
    pr.taskDiscard = [];
  }
  fail("Could not draw tasks.");
}

function replacement(s, oldId, n, exclude, noBan = false) {
  const pr = s.progress, d = taskDiff(TASKS[oldId], n);
  pr.taskDiscard = pr.taskDiscard.filter((x) => x !== oldId);
  pr.taskDeck.push(oldId);
  pr.taskDeck = shuffle(s, pr.taskDeck);
  const pick = pr.taskDeck.find((id) => id !== oldId && !exclude.includes(id) && !(noBan && TASKS[id].captainBan) && taskDiff(TASKS[id], n) === d) ?? oldId;
  pr.taskDeck = pr.taskDeck.filter((id) => id !== pick);
  pr.taskDiscard.push(pick);
  return pick;
}

function dealHands(s, g) {
  const n = s.players.length, deck = shuffle(s, fullDeck());
  const hands = Array.from({ length: n }, () => []);
  const off = Math.floor(rng(s) * n);
  deck.forEach((c, i) => hands[(i + off) % n].push(c));
  g.hands = hands;
  g.captain = hands.findIndex((h) => h.includes("s4"));
  g.T = tricksPerMission(n);
}

function newAttempt(s, keepTasks) {
  const g = s.game, m = missionFor(g.n), n = s.players.length;
  if (n < MIN_PLAYERS) fail("Three to five divers are needed.");
  g.attempt++;
  g.tricks = []; g.cur = { lead: 0, plays: [] }; g.result = null; g.timer = null;
  g.comm = Array.from({ length: n }, () => []);
  g.distress = { used: false, dir: null, picks: Array(n).fill(null) };
  g.passedOn = false; g.redeals = 0;
  const diff = difficultyFor(g, n);
  if (m.assign === "none") g.tasks = [];
  else if (keepTasks && g.tasks.length) g.tasks = g.tasks.map((t) => ({ id: t.id, owner: null, status: "pending", x: null }));
  else {
    const ids = m.assign === "fixed" ? m.fixed.map((k) => TASK_BY_KEY[k]) : drawTasks(s, diff, n, ["allToOne", "captainOrPass", "volunteer"].includes(m.assign));
    g.tasks = ids.map((id) => ({ id, owner: null, status: "pending", x: null }));
  }
  for (let i = 0; i < 60; i++) {
    dealHands(s, g);
    if (!g.tasks.some((t) => dealBlocks(TASKS[t.id], g.hands))) break;
    g.redeals++;
  }
  if (g.redeals) emit(s, { type: "redeal", reason: "sub alignment" });
  g.cur.lead = g.captain;
  g.turn = g.captain;
  g.commMode = m.comm;
  g.unfamiliar = null;
  if (m.comm === "unfamiliar") {
    const nonSub = fullDeck().filter((c) => !isSub(c)), c = nonSub[Math.floor(rng(s) * nonSub.length)], v = valueOf(c);
    g.unfamiliar = c;
    g.commMode = v <= 3 ? "normal" : v <= 6 ? "currents" : "rapture";
  }
  if (m.rt && !g.rt) {
    if (m.rt.fallback) g.commMode = m.rt.fallback;
  }
  g.tokens = g.commMode === "rapture" ? n - 2 : null;
  emit(s, { type: "deal", attempt: g.attempt, captain: g.captain });
  startAssign(s, g, m);
}

function startAssign(s, g, m) {
  const n = s.players.length;
  const mode = g.tasks.length ? (m.assign === "fixed" ? "clockwise" : m.assign) : "none";
  const order = orderFrom(s, g.captain).filter((i) => !(mode === "captainSkipped" && i === g.captain));
  g.assign = { mode, order, turn: 0, round: 0, ready: Array(n).fill(false), canPassFirstRound: g.tasks.length < order.length, asked: [], yes: [] };
  if (mode === "volunteer") g.assign.order = orderFrom(s, (g.captain + 1) % n);
  g.stage = mode === "none" ? "ready" : "assign";
  if (mode === "none") return afterAssign(s, g);
  if (mode === "volunteer" && !g.assign.order.length) fail("No volunteers");
}

function afterAssign(s, g) {
  if (g.tasks.some((t) => TASKS[t.id].kind === "predict")) { g.stage = "predict"; return; }
  g.stage = "prep";
}

// ---------- trick evaluation
function taskContext(s, g) {
  const n = s.players.length, over = g.tricks.length === g.T;
  const wins = Array.from({ length: n }, () => []), cards = Array.from({ length: n }, () => []);
  g.tricks.forEach((tr, i) => { wins[tr.winner].push(i); cards[tr.winner].push(...tr.plays.map((x) => x.card)); });
  const unplayed = new Set(over ? [] : g.hands.flat());
  const leads = g.tricks.map((tr) => ({ p: tr.plays[0].p, card: tr.plays[0].card }));
  if (g.cur.plays.length) leads.push({ p: g.cur.plays[0].p, card: g.cur.plays[0].card });
  return { n, T: g.T, resolved: g.tricks.length, over, captain: g.captain, tricks: g.tricks, wins, cards, unplayed, leads };
}

function ruleStatus(s, g) {
  const rule = missionFor(g.n).rule;
  if (!rule) return null;
  const c = taskContext(s, g), n = s.players.length;
  const lastDone = g.tricks.length ? g.tricks.at(-1) : null;
  const balance = (v) => {
    const cnt = c.cards.map((cs) => cs.filter((x) => !isSub(x) && valueOf(x) === v).length);
    return Math.max(...cnt) - Math.min(...cnt) >= 2 ? `Someone is two ${v}s ahead of another diver.` : null;
  };
  if (rule === "nineBalance") return balance(9);
  if (rule === "oneBalance") return balance(1);
  if (rule === "noOpenPinkSub") return c.leads.some((l) => suitOf(l.card) === "p" || isSub(l.card)) ? "A trick was opened with a pink card or a submarine." : null;
  if (rule === "leader" && lastDone) {
    const w = g.tricks[0].winner, mine = c.wins[w].length;
    return c.wins.some((x, i) => i !== w && x.length >= mine) ? "The first-trick winner no longer leads in tricks." : null;
  }
  if (rule === "yellow5Last") {
    const idx = g.tricks.findIndex((tr) => tr.plays.some((x) => x.card === "y5"));
    if (idx >= 0 && idx !== g.T - 1) return "The yellow 5 was played before the last trick.";
    if (c.over && idx < 0) return "The yellow 5 never reached the last trick.";
  }
  return null;
}

function finish(s, g, outcome, reason) {
  if (g.stage === "result") return;
  g.stage = "result"; g.result = { outcome, reason };
  if (g.timer) g.timer.running = false;
  const rec = mp(s, g.n);
  rec.attempts++; s.progress.totalAttempts++;
  if (outcome === "success") {
    rec.done = true;
    rec.logged = rec.attempts + (rec.distress ? 1 : 0);
  }
  emit(s, { type: outcome === "success" ? "success" : "fail", reason, n: g.n });
}

function check(s, g) {
  const c = taskContext(s, g);
  for (const t of g.tasks) {
    if (t.status === "done") continue;
    const def = { ...TASKS[t.id], x: t.x };
    t.status = evaluate(def, { ...c, owner: t.owner });
    if (t.status === "failed") { t.status = "failed"; emit(s, { type: "task", task: t.id, status: "failed" }); return finish(s, g, "fail", `Task failed: ${TASKS[t.id].text}`); }
    if (t.status === "done") emit(s, { type: "task", task: t.id, status: "done", owner: t.owner });
  }
  const rule = ruleStatus(s, g);
  if (rule) return finish(s, g, "fail", rule);
  if (g.tasks.length && g.tasks.every((t) => t.status === "done")) return finish(s, g, "success", "Every task is complete.");
  if (c.over) finish(s, g, "success", "All tricks played.");
}

function tick(s, now) {
  const g = s.game;
  if (g?.stage === "play" && g.timer?.running && now >= g.timer.deadline) finish(s, g, "fail", "Time ran out.");
}

// ---------- actions
export function act(s, id, a, ctx = {}) {
  const now = ctx.now ?? Date.now(), me = seatOf(s, id);
  if (me < 0) fail("You are not at this table.");
  if (!a || typeof a.type !== "string") fail("Invalid action.");
  const host = s.host === id;
  tick(s, now);
  const g = s.game;
  if (a.type === "tick") return;
  if (s.phase === "lobby") return lobbyAct(s, id, me, host, a, ctx);
  if (a.type === "makeHost") {
    if (!host) fail("Only the host can hand over the table.");
    if (!Number.isInteger(a.seat) || !s.players[a.seat]) fail("Pick a diver.");
    s.host = s.players[a.seat].id;
    return;
  }
  if (a.type === "toLobby") { if (!host) fail("Only the host can do that."); s.phase = "lobby"; return; }
  if (!g) fail("No mission.");
  if (a.type === "giveup") {
    if (!["play", "prep", "pass"].includes(g.stage)) fail("Nothing to give up yet.");
    if (g.tricks.length === 0 && g.cur.plays.length === 0 && g.stage !== "play") fail("Use reshuffle before the first trick.");
    return finish(s, g, "fail", `${s.players[me].name} called the attempt off.`);
  }
  if (a.type === "reshuffle") {
    if (!host) fail("Only the host can do that.");
    if (!["assign", "predict", "prep", "pass"].includes(g.stage) && !(g.stage === "play" && !g.tricks.length && !g.cur.plays.length)) fail("Too late to reshuffle.");
    const keep = !a.newTasks;
    g.attempt--;
    g.timer = null;
    newAttempt(s, keep);
    emit(s, { type: "reshuffle" });
    return;
  }
  const h = STAGES[g.stage];
  if (!h) fail("Not now.");
  return h(s, g, me, host, a, now);
}

function lobbyAct(s, id, me, host, a, ctx) {
  switch (a.type) {
    case "opts": {
      if (!host) fail("Only the host can change the table.");
      if (a.mode != null) { if (!["sequence", "random"].includes(a.mode)) fail("Bad mode."); s.opts.mode = a.mode; }
      if (a.realtime != null) s.opts.realtime = !!a.realtime;
      if ("start" in a) {
        if (a.start !== null && !(Number.isInteger(a.start) && a.start >= 1 && a.start <= 32)) fail("Pick mission 1 to 32.");
        s.opts.start = a.start;
      }
      return;
    }
    case "remove": {
      if (!host) fail("Only the host can remove a diver.");
      const t = a.seat;
      if (!Number.isInteger(t) || t < 0 || t >= s.players.length || t === me) fail("Pick another diver.");
      if (s.game && s.game.stage !== "result" && s.game.stage !== "briefing") fail("Finish or abandon the mission before removing a diver.");
      s.players.splice(t, 1);
      s.game = null;
      return;
    }
    case "leave": {
      if (host) fail("The host hands over the table before leaving.");
      s.players.splice(me, 1);
      s.game = null;
      return;
    }
    case "rename": {
      const name = String(a.name ?? "").replace(/\s+/g, " ").trim();
      if (!name || name.length > 20) fail("Use a name of 1 to 20 characters.");
      if (s.players.some((p, i) => i !== me && p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
      s.players[me].name = name;
      return;
    }
    case "start": {
      if (!host) fail("Only the host can start.");
      if (s.players.length < MIN_PLAYERS) fail("Three to five divers are needed.");
      if (ctx.online && s.players.some((p) => !ctx.online.has(p.id))) fail("Every diver must be online to dive.");
      const wanted = a.mission ?? null;
      if (wanted != null) {
        if (!(Number.isInteger(wanted) && wanted >= 1 && wanted <= 32) && wanted < ENDLESS_START) fail("Pick mission 1 to 32.");
        return startMission(s, wanted);
      }
      if (s.game && s.game.attempt != null) { s.phase = "game"; return; }
      return startMission(s, s.opts.start ?? nextMission(s));
    }
    default: fail("Not in the lobby.");
  }
}

// Hub lobby settings go through the opts action, so its checks run. The lobby's Start is the only Start, so a party
// table also presses Begin on the first mission's briefing (real time follows the hub's choice). Later missions keep
// their briefing. The party's progress is never saved, so these options cannot touch a campaign save.
export function configure(s, o) {
  act(s, s.host, { type: "opts", mode: o.mode ?? "sequence", start: o.start == null || o.start === "auto" ? null : Number(o.start), realtime: o.realtime !== false });
}
export function partyAct(s, id, a, ctx) {
  act(s, id, a, ctx);
  if (a.type === "start" && s.phase === "game" && s.game.stage === "briefing") act(s, id, { type: "begin", realtime: s.opts.realtime !== false }, ctx);
}

const STAGES = {
  briefing(s, g, me, host, a) {
    if (a.type === "begin") {
      if (!host) fail("Only the host can begin.");
      g.rt = !!(missionFor(g.n).rt && a.realtime !== false);
      return newAttempt(s, false);
    }
    if (a.type === "jump") return jump(s, host, a);
    fail("Not now.");
  },
  assign(s, g, me, host, a) {
    const A = g.assign, m = missionFor(g.n), n = s.players.length;
    const free = (t) => g.tasks[t] ?? fail("No such task.");
    const give = (t, to) => { free(t).owner = to; };
    if (a.type === "replaceTask") {
      const t = free(a.task);
      if (t.owner != null) fail("That task is already taken.");
      if (m.assign === "fixed") fail("These tasks are fixed.");
      t.id = replacement(s, t.id, n, g.tasks.map((x) => x.id), ["allToOne", "captainOrPass", "volunteer"].includes(m.assign));
      emit(s, { type: "replace", task: t.id });
      if (g.tasks.some((x) => dealBlocks(TASKS[x.id], g.hands))) dealHands(s, g), g.cur.lead = g.captain, g.turn = g.captain;
      return;
    }
    const left = () => g.tasks.filter((t) => t.owner == null);
    const done = () => { if (!left().length) { A.turn = -1; afterAssign(s, g); } };
    switch (A.mode) {
      case "clockwise": case "captainSkipped": case "captainHardest": {
        const chooser = A.order[A.turn % A.order.length];
        if (me !== chooser) fail("It is not your turn to choose.");
        if (a.type === "pass") {
          if (A.round > 0 || !A.canPassFirstRound) fail("You must take a task.");
          emit(s, { type: "pass", p: me });
        } else if (a.type === "pick") {
          const t = free(a.task);
          if (t.owner != null) fail("That task is taken.");
          const def = TASKS[t.id];
          if (def.captainBan && me === g.captain) fail("The captain cannot take that task.");
          if (A.mode === "captainHardest" && !A.picked) {
            const top = Math.max(...left().map((x) => taskDiff(TASKS[x.id], n)));
            if (taskDiff(def, n) !== top) fail("The captain must take the hardest task first.");
          }
          give(a.task, me); A.picked = true;
          emit(s, { type: "pick", p: me, task: t.id });
        } else fail("Choose a task or pass.");
        A.turn++;
        if (A.turn % A.order.length === 0) A.round++;
        if (!left().length) return done();
        // auto-resolve a stuck chooser: nothing legal to take and no passing
        const nxt = A.order[A.turn % A.order.length];
        if (nxt === g.captain && left().every((t) => TASKS[t.id].captainBan) && !(A.round === 0 && A.canPassFirstRound)) {
          for (const t of left()) t.id = replacement(s, t.id, n, g.tasks.map((x) => x.id));
          emit(s, { type: "replace", auto: true });
        }
        return;
      }
      case "allToOne": {
        if (a.type !== "assignAll") fail("Choose who carries every task.");
        if (!host) fail("The host records the table's decision.");
        if (!Number.isInteger(a.to) || a.to < 0 || a.to >= n) fail("Pick a diver.");
        g.tasks.forEach((t) => (t.owner = a.to));
        return done();
      }
      case "captainOrPass": {
        if (a.type !== "assignAll") fail("Take every task or hand them on.");
        if (me !== g.captain) fail("Only the captain decides.");
        if (!Number.isInteger(a.to) || a.to < 0 || a.to >= n) fail("Pick a diver.");
        if (g.tasks.some((t) => TASKS[t.id].captainBan && a.to === g.captain)) fail("The captain cannot take that task.");
        g.tasks.forEach((t) => (t.owner = a.to));
        g.passedOn = a.to !== g.captain;
        return done();
      }
      case "free": case "split": {
        const allowed = A.allowed ?? [...Array(n).keys()];
        if (a.type === "claim") {
          const t = free(a.task);
          if (!allowed.includes(a.to)) fail("That diver is not taking tasks.");
          if (TASKS[t.id].captainBan && a.to === g.captain) fail("The captain cannot take that task.");
          give(a.task, a.to); A.ready.fill(false);
          return;
        }
        if (a.type === "unclaim") { free(a.task).owner = null; A.ready.fill(false); return; }
        if (a.type === "ready") {
          if (left().length) fail("Every task must be assigned.");
          if (A.mode === "split" && allowed.some((p) => !g.tasks.some((t) => t.owner === p))) fail("Each volunteer needs at least one task.");
          A.ready[me] = !A.ready[me];
          if (allowed.every((p) => A.ready[p]) && A.ready.filter(Boolean).length >= allowed.length) return done();
          return;
        }
        fail("Claim tasks, then press ready.");
      }
      case "volunteer": {
        const need = m.volunteers ?? 1, asking = A.order[A.asked.length];
        if (a.type !== "volunteer") fail("Say yes or no.");
        if (me !== asking) fail("It is not your turn to answer.");
        const remaining = A.order.length - A.asked.length - 1;
        let yes = !!a.yes;
        if (!yes && A.yes.length + remaining < need) yes = true;
        A.asked.push(me);
        if (yes) A.yes.push(me);
        emit(s, { type: "volunteer", p: me, yes });
        const unasked = A.order.slice(A.asked.length);
        if (A.yes.length < need && A.yes.length + unasked.length <= need) {
          for (const p of unasked) { A.asked.push(p); A.yes.push(p); emit(s, { type: "volunteer", p, yes: true, forced: true }); }
        }
        if (A.yes.length >= need || A.asked.length === A.order.length) {
          if (A.yes.length === 1) { g.tasks.forEach((t) => (t.owner = A.yes[0])); return done(); }
          if (g.tasks.length < A.yes.length) fail("Not enough tasks for two volunteers; reshuffle.");
          A.mode = "split"; A.allowed = [...A.yes]; A.ready.fill(false);
        }
        return;
      }
    }
    fail("Not now.");
  },
  predict(s, g, me, host, a) {
    if (a.type !== "predict") fail("Enter your prediction.");
    const t = g.tasks[a.task];
    if (!t || t.owner !== me || TASKS[t.id].kind !== "predict") fail("That is not your prediction.");
    if (!Number.isInteger(a.x) || a.x < 0 || a.x > g.T) fail(`Pick 0 to ${g.T} tricks.`);
    t.x = a.x;
    emit(s, { type: "predict", p: me, hidden: TASKS[t.id].hidden, x: TASKS[t.id].hidden ? null : a.x });
    if (g.tasks.filter((x) => TASKS[x.id].kind === "predict").every((x) => x.x != null)) g.stage = "prep";
  },
  prep(s, g, me, host, a, now) {
    if (a.type === "distress") {
      if (!host) fail("Only the host sends the signal.");
      if (g.distress.used) fail("Already used this attempt.");
      if (!["next", "prev", "none"].includes(a.dir)) fail("Pick a direction.");
      g.distress.used = true;
      emit(s, { type: "distress", dir: a.dir });
      if (a.dir === "none") return;
      mp(s, g.n).distress = true;
      g.distress.dir = a.dir; g.stage = "pass";
      return;
    }
    if (a.type === "go") {
      if (!host) fail("Only the host starts the mission.");
      g.stage = "play";
      const m = missionFor(g.n);
      if (g.rt && m.rt) g.timer = { secs: m.rt.secs, running: true, deadline: now + m.rt.secs * 1000 };
      emit(s, { type: "go" });
      return;
    }
    fail("Send a distress signal or begin.");
  },
  ready(s, g) { fail("Not now."); },
  pass(s, g, me, host, a) {
    if (a.type !== "passCard") fail("Pick a card to pass.");
    if (!g.hands[me].includes(a.card) || isSub(a.card)) fail("Pick a colour card from your hand.");
    g.distress.picks[me] = a.card;
    if (g.distress.picks.every(Boolean)) {
      const n = s.players.length, step = g.distress.dir === "next" ? 1 : n - 1;
      const picks = g.distress.picks;
      picks.forEach((c, i) => { const h = g.hands[i]; h.splice(h.indexOf(c), 1); });
      picks.forEach((c, i) => g.hands[(i + step) % n].push(c));
      g.distress.picks = Array(n).fill(null);
      g.stage = "prep";
      emit(s, { type: "passed" });
    }
  },
  play(s, g, me, host, a, now) {
    const n = s.players.length, m = missionFor(g.n);
    if (a.type === "comm") return doComm(s, g, me, a, m);
    if (a.type !== "play") fail("Play a card.");
    if (g.rt && !g.timer?.running) fail("The timer is not running.");
    if (g.turn !== me) fail("It is not your turn.");
    const hand = g.hands[me];
    if (!hand.includes(a.card)) fail("You do not hold that card.");
    const lead = g.cur.plays[0]?.card;
    if (!legalCards(hand, lead).includes(a.card)) fail("You must follow suit.");
    hand.splice(hand.indexOf(a.card), 1);
    g.cur.plays.push({ p: me, card: a.card });
    const spent = g.comm[me].find((x) => x.card === a.card);
    if (spent) spent.spent = true;
    emit(s, { type: "play", p: me, card: a.card });
    if (g.cur.plays.length === n) {
      const winner = trickWinner(g.cur.plays);
      g.tricks.push({ lead: g.cur.plays[0].p, plays: g.cur.plays, winner });
      g.cur = { lead: winner, plays: [] };
      g.turn = winner;
      emit(s, { type: "trick", winner, idx: g.tricks.length - 1 });
    } else g.turn = (me + 1) % n;
    check(s, g);
  },
  result(s, g, me, host, a) {
    if (!host) fail("Only the host chooses what happens next.");
    if (a.type === "retry") {
      if (g.result.outcome === "success") fail("Mission complete. Pick the next one.");
      return newAttempt(s, !a.newTasks);
    }
    if (a.type === "next" || a.type === "jump") return jump(s, host, a);
    if (a.type === "skip") {
      if (g.result.outcome === "success") fail("Mission complete.");
      const rec = mp(s, g.n); rec.done = true; rec.skipped = true; rec.logged = 10;
      return jump(s, host, { mission: null });
    }
    fail("Retry, continue or go to the lobby.");
  },
};

function jump(s, host, a) {
  if (!host) fail("Only the host chooses the next mission.");
  const prev = s.game?.n ?? 0;
  const n = a.mission === "random" ? nextMission(s, "random", prev) : a.mission != null ? a.mission : nextMission(s, s.opts.mode, prev);
  if (!(Number.isInteger(n) && n >= 1)) fail("Pick a mission.");
  startMission(s, n);
}

function doComm(s, g, me, a, m) {
  const n = s.players.length;
  if (g.commMode === "none") fail("Communication is not allowed in this mission attempt.");
  if (g.cur.plays.length) fail("Communicate before a trick, never during one.");
  if (g.rt && !g.timer?.running) fail("The timer is not running.");
  if (m.rule === "leader" && g.tricks.length < 1) fail("No communication until just before the second trick.");
  if (g.passedOn && g.tricks.length) fail("Everyone had to communicate before the first trick.");
  const mine = g.comm[me], hand = g.hands[me];
  if (g.commMode !== "rapture" && mine.length) fail("You already communicated this attempt.");
  if (g.commMode === "rapture" && g.tokens <= 0) fail("No sonar tokens left.");
  if (isSub(a.card)) fail("Submarines can never be communicated.");
  if (mine.some((x) => x.card === a.card)) fail("That card is already out.");
  const pos = commPosition(hand, a.card);
  if (!pos) fail("Choose your highest, lowest or only card of a colour.");
  if (g.commMode === "rapture") g.tokens--;
  mine.push({ card: a.card, pos: g.commMode === "currents" ? null : pos, spent: false });
  emit(s, { type: "comm", p: me, card: a.card, pos: g.commMode === "currents" ? null : pos });
}

export function waitingOn(s) {
  const g = s.game;
  if (!g || s.phase !== "game") return null;
  if (g.stage === "play") return s.players[g.turn]?.id ?? null;
  if (g.stage === "assign") {
    const A = g.assign;
    if (["clockwise", "captainSkipped", "captainHardest"].includes(A.mode)) return s.players[A.order[A.turn % A.order.length]]?.id ?? null;
    if (A.mode === "volunteer") return s.players[A.order[A.asked.length]]?.id ?? null;
    if (A.mode === "captainOrPass") return s.players[g.captain].id;
  }
  return s.host;
}

// ---------- views
const commView = (g, i) => g.comm[i].map((x) => ({ ...x }));

export function view(s, id, online = []) {
  const me = seatOf(s, id), g = s.game, n = s.players.length;
  const base = {
    code: s.code, phase: s.phase, you: me, host: seatOf(s, s.host), lobby: s.lobby, opts: s.opts,
    players: s.players.map((p, i) => ({ name: p.name, online: online.includes(p.id), seat: i })),
    progress: progressView(s), log: s.log, limits: { min: MIN_PLAYERS, max: MAX_PLAYERS },
    hasGame: !!(g && g.attempt != null), nextMission: nextMission(s),
  };
  if (!g) return { ...base, game: null };
  const m = missionFor(g.n), c = g.stage === "briefing" ? null : taskContext(s, g);
  const over = g.stage === "result";
  const gv = {
    n: g.n, mission: { n: m.n, title: m.title, blurb: m.blurb, diff: difficultyFor(g, n), assign: m.assign, comm: m.comm, rule: m.rule, rt: m.rt ? { secs: m.rt.secs, fallback: m.rt.fallback, fallbackDiff: m.rt.fallbackDiff ?? null } : null, volunteers: m.volunteers ?? null },
    stage: g.stage, rt: g.rt, attempt: g.attempt, record: { ...(s.progress.missions[g.n] ?? { attempts: 0, distress: false, done: false, skipped: false, logged: 0 }) }, result: g.result,
    n_players: n, T: g.T ?? tricksPerMission(n),
  };
  if (g.stage !== "briefing") {
    gv.captain = g.captain; gv.turn = g.turn; gv.commMode = g.commMode; gv.unfamiliar = g.unfamiliar; gv.tokens = g.tokens; gv.passedOn = g.passedOn; gv.redeals = g.redeals;
    gv.timer = g.timer;
    gv.tasks = g.tasks.map((t, i) => {
      const d = TASKS[t.id];
      const secret = d.kind === "predict" && d.hidden && t.owner !== me && !over;
      return { i, id: t.id, text: d.text, group: d.group, kind: d.kind, d: taskDiff(d, n), owner: t.owner, status: t.status, captainBan: !!d.captainBan, x: secret ? (t.x == null ? null : "?") : t.x, hidden: !!d.hidden };
    });
    gv.assign = g.stage === "assign" ? { mode: g.assign.mode, chooser: ["clockwise", "captainSkipped", "captainHardest"].includes(g.assign.mode) ? g.assign.order[g.assign.turn % g.assign.order.length] : null, canPass: g.assign.round === 0 && g.assign.canPassFirstRound, ready: g.assign.ready, allowed: g.assign.allowed ?? null, asking: g.assign.mode === "volunteer" ? g.assign.order[g.assign.asked.length] : null, asked: g.assign.asked, yes: g.assign.yes, hardestFirst: g.assign.mode === "captainHardest" && !g.assign.picked } : null;
    gv.hand = me >= 0 ? g.hands[me] : [];
    gv.counts = g.hands.map((h) => h.length);
    gv.legal = me >= 0 && g.stage === "play" && g.turn === me ? legalCards(g.hands[me], g.cur.plays[0]?.card) : [];
    gv.commChoices = me >= 0 ? commChoices(g.hands[me]) : [];
    gv.comm = g.comm.map((_, i) => commView(g, i));
    gv.cur = g.cur;
    gv.wins = c.wins.map((x) => x.length);
    gv.lastTrick = g.tricks.length ? { ...g.tricks.at(-1), idx: g.tricks.length - 1 } : null;
    gv.trickNo = g.tricks.length;
    gv.distress = { used: g.distress.used, dir: g.distress.dir, active: !!s.progress.missions[g.n]?.distress, picked: g.distress.picks.map(Boolean), mine: g.distress.picks[me] ?? null };
    gv.commOpen = g.stage === "play" && !g.cur.plays.length && g.commMode !== "none" && !(g.rt && !g.timer?.running) && !(m.rule === "leader" && g.tricks.length < 1) && !(g.passedOn && g.tricks.length);
    if (over) gv.history = g.tricks;
  }
  return { ...base, game: gv };
}

function progressView(s) {
  const done = Object.entries(s.progress.missions).filter(([, r]) => r.done);
  return {
    missions: s.progress.missions, totalAttempts: s.progress.totalAttempts,
    completed: done.length,
    loggedTotal: done.reduce((a, [, r]) => a + r.logged, 0),
    highest: done.length ? Math.max(...done.map(([k]) => Number(k))) : 0,
  };
}

// Party stats: a campaign never ends, so each mission attempt is one game. It reports when the attempt resolves and
// stays reported through the lobby and back (the same attempt resumes); Retry, Next or a new mission re-arm it.
export function result(s) {
  const g = s.game;
  if (g?.stage !== "result") return null;
  const done = g.tasks.filter((t) => t.status === "done").length;
  return { kind: "coop", mode: null, players: s.players.map((p) => p.id), success: g.result.outcome === "success", reached: g.result.outcome === "success" ? g.n : 0, unit: "mission", goal: done, of: g.tasks.length };
}

export { MISSIONS, TASKS, COLOR_NAME };
