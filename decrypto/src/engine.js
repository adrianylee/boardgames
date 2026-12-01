import { WORDS } from "./words.js";
export const COLORS = [
  "#ef786d",
  "#71b7ff",
  "#f5c65d",
  "#8cdb9a",
  "#c4a1ff",
  "#ff9ad2",
  "#56d7d5",
  "#ffac6b",
  "#b9d976",
  "#b7bfff",
  "#e0b1a0",
  "#e7e7ef",
];
export const CATEGORIES = [
  "A movie title",
  "A song title",
  "A book title",
  "A fictional character",
  "A famous person",
  "A place you can visit",
  "Something found in a kitchen",
  "Something in nature",
  "Something you can wear",
  "A job or profession",
  "A sport or game",
  "Something that moves",
  "Something that makes noise",
  "Something associated with water",
  "Something associated with space",
  "Something from history",
  "A food or drink",
  "Something you can buy",
  "Something used at school",
  "Something in a city",
  "An animal",
  "Something associated with a celebration",
  "Something dangerous",
  "Something tiny",
  "Something enormous",
  "Something with wheels",
  "Something found outdoors",
  "Something associated with winter",
  "Something associated with summer",
  "A tool or instrument",
  "Something that can fly",
  "A myth or legend",
  "Something red",
  "Something that gives light",
  "Something used to communicate",
  "A television show",
  "Something made of metal",
  "Something soft",
  "Something with a strong smell",
  "Something in an office",
];
const fail = (m) => {
  throw Error(m);
};
const need = (b, m = "That action is not available.") => {
  if (!b) fail(m);
};
export const shuffle = (a) => {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    let j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
export const codes = () =>
  [1, 2, 3, 4].flatMap((a) =>
    [1, 2, 3, 4]
      .filter((b) => b !== a)
      .flatMap((b) =>
        [1, 2, 3, 4].filter((c) => c !== a && c !== b).map((c) => [a, b, c]),
      ),
  );
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const norm = (s) => s.trim().toLocaleLowerCase();
const code = (v) =>
  Array.isArray(v) &&
  v.length === 3 &&
  v.every((x) => Number.isInteger(x) && x >= 1 && x <= 4) &&
  new Set(v).size === 3;
const words = (v) =>
  Array.isArray(v) &&
  v.length === 4 &&
  v.every((x) => typeof x === "string" && x.trim() && x.length <= 50);
export const members = (s, t) =>
  s.players.filter((p) => p.team === t).sort((a, b) => a.order - b.order);
export const giver = (s, t) => s.current?.[t]?.giver;
export const allowed = (s, p, kind) =>
  kind === "own" ? p.id !== giver(s, p.team) : true;
const canUseTeamChat = (s, p) =>
  !!s.privateChat && (
    s.phase === "intercept" || s.phase === "final" || p.id !== giver(s, p.team)
  );
const activeTeams = (s) => (s.three ? [0] : [0, 1]);
function team() {
  return {
    words: [],
    deck: shuffle(codes()),
    white: 0,
    black: 0,
    laser: 0,
    known: {},
    history: [],
  };
}
export function createRoom(code, name, id) {
  return {
    code,
    phase: "lobby",
    host: id,
    capacity: 12,
    three: false,
    laser: false,
    players: [{ id, name, team: 0, order: 0, color: COLORS[0], ready: false }],
    teams: [team(), team()],
    teamNames: ["White team", "Black team"],
    turnQueues: [[], []],
    // Retired seat IDs prevent stale credentials from acting; they do not ban fresh joins.
    banned: [],
    notices: [],
    tableVote: null,
    round: 0,
    chat: [],
    notes: [{}, {}],
    votes: {},
    wordDone: [false, false],
    categoryDeck: shuffle(CATEGORIES),
    event: "",
  };
}
export function join(s, name, id) {
  need(s.players.length < 12, "This lobby has reached its 12-player limit.");
  need(
    !s.players.some((p) => p.id === id) && !(s.banned ?? []).includes(id),
    "This seat was removed.",
  );
  const counts = [members(s, 0).length, members(s, 1).length];
  const t =
    counts[0] === counts[1]
      ? shuffle([0, 1])[0]
      : counts[0] < counts[1]
        ? 0
        : 1;
  const used = s.players.map((p) => p.color);
  s.players.push({
    id,
    name,
    team: t,
    order: Math.max(-1, ...s.players.map((p) => p.order)) + 1,
    color: COLORS.find((c) => !used.includes(c)),
    ready: false,
  });
  if (s.phase === "lobby") {
    if (s.players.length !== 3) s.three = false;
    resetReady(s);
  } else {
    s.turnQueues ??= [[], []];
    const currentIndex = s.turnQueues[t].indexOf(giver(s, t));
    if (currentIndex < 0) s.turnQueues[t].push(id);
    else s.turnQueues[t].splice(currentIndex, 0, id);
    if (s.three && s.players.length > 3) s.pendingStandard = true;
    if (s.final && s.final.guesses[t]) {
      /* A sealed team decision stays sealed. */
    }
    reconcile(s);
  }
}
export const teamLabel = (s, t) =>
  s.teamNames?.[t] ?? (t === 0 ? "White team" : "Black team");
function notice(s, text, team = null, token = null) {
  s.notices ??= [];
  s.notices.push({
    id: crypto.randomUUID(),
    text,
    team,
    token,
    at: Date.now(),
  });
  s.notices = s.notices.slice(-30);
}
function award(s, t, kind) {
  if (kind === "black") {
    s.missedThisRound ??= [false, false];
    if (s.missedThisRound[t]) return;
    s.missedThisRound[t] = true;
  }
  s.teams[t][kind]++;
  notice(
    s,
    `${teamLabel(s, t)} has received ${kind === "white" ? "an Intercept" : "a Miscommunication"} token`,
    t,
    kind,
  );
}
function nextEncryptor(s, t, advance = false) {
  s.turnQueues ??= [[], []];
  let q = s.turnQueues[t].filter((id) =>
    members(s, t).some((p) => p.id === id),
  );
  if (!q.length) q = members(s, t).map((p) => p.id);
  const id = q[0] ?? null;
  if (advance && id) q.push(q.shift());
  s.turnQueues[t] = q;
  return id;
}
function finishWordVotes(s) {
  const voters = s.players.filter((p) => !s.three || p.team === 0);
  if (!voters.every((p) => p.id in s.votes)) return;
  for (const t of activeTeams(s)) {
    const ps = members(s, t);
    for (let i = 0; i < 4; i++)
      if (ps.filter((p) => s.votes[p.id] === i).length > ps.length / 2)
        s.teams[t].words[i] = s.wordPool.pop();
  }
  s.wordDone = [true, true];
  begin(s);
}
function finalizeCategory(s) {
  if (
    !activeTeams(s).every((t) => s.categoryClaims[t]) ||
    s.contests.some((c) => c.second && !c.resolved) ||
    !s.players.every((p) => s.categoryReady[p.id])
  )
    return;
  for (const t of activeTeams(s)) {
    const n = s.categoryClaims[t].filter(Boolean).length;
    if (n === 0) award(s, s.three ? 1 : t, s.three ? "white" : "black");
    if (n === 3) s.teams[t].laser = Math.min(3, s.teams[t].laser + 1);
  }
  score(s);
  if (s.three) s.phase = "review";
}
function revealFinal(s) {
  const f = s.final;
  const teams = s.three ? [1] : [0, 1];
  if (teams.every((t) => f.guesses[t])) {
    f.revealed = true;
    f.stage = s.provisional === "tie" ? "tie" : "challenger";
    f.turn = s.provisional === "tie" ? 0 : 1 - s.provisional;
    f.verifiers = [nextEncryptor(s, 0), nextEncryptor(s, 1)];
    s.event = "Both guesses revealed. Verify the challenger first.";
  }
}
function removePlayer(s, id) {
  const victim = s.players.find((p) => p.id === id);
  if (!victim) return;
  s.banned ??= [];
  s.banned.push(id);
  s.players = s.players.filter((p) => p.id !== id);
  if (s.host === id) s.host = s.players[0]?.id;
  for (const obj of [
    s.votes,
    s.guesses?.own,
    s.guesses?.intercept,
    s.categoryReady,
    s.continue,
    s.final?.drafts,
  ])
    if (obj) delete obj[id];
  for (const t of [0, 1]) {
    if (s.turnQueues) s.turnQueues[t] = s.turnQueues[t].filter((x) => x !== id);
    if (s.final?.accepted[t])
      s.final.accepted[t] = s.final.accepted[t].filter((v) => v.id !== id);
    if (s.current?.[t]?.giver === id) {
      const replacement = nextEncryptor(s, t, true);
      s.current[t].giver = replacement;
      // Discard the substitute's earlier own-code ballot; they now know the code.
      if (s.guesses?.own) delete s.guesses.own[replacement];
      if (s.phase === "clues" && !s.current[t].done) {
        s.current[t].clues = ["", "", ""];
        notice(
          s,
          `${teamLabel(s, t)} has a new encryptor.`,
        );
      }
    }
    if (s.final?.verifiers?.[t] === id)
      s.final.verifiers[t] = nextEncryptor(s, t);
  }
  for (const c of s.contests ?? []) {
    delete c.votes[id];
    if (!c.resolved && c.second) {
      const yes = Object.values(c.votes).filter(Boolean).length;
      if (
        yes > s.players.length / 2 ||
        Object.keys(c.votes).length === s.players.length
      ) {
        c.resolved = true;
        c.valid = yes > s.players.length / 2;
        s.categoryClaims[c.team][c.index] = c.valid;
      }
    }
  }
  if (s.phase === "lobby") {
    if (s.players.length !== 3) s.three = false;
    resetReady(s);
  }
  reconcile(s);
}
function reconcile(s) {
  if (["lobby", "ended"].includes(s.phase)) {
    s.rosterPause = false;
    return;
  }
  const minimum = s.three && !s.pendingStandard ? [2, 1] : [2, 2];
  s.rosterPause = [0, 1].some((t) => members(s, t).length < minimum[t]);
  if (s.rosterPause) {
    if (s.deadline) s.pausedTimerMs = Math.max(0, s.deadline - Date.now());
    s.deadline = null;
    return;
  }
  if (s.pausedTimerMs != null) {
    if (s.phase === "clues") s.deadline = Date.now() + s.pausedTimerMs;
    s.pausedTimerMs = null;
  }
  for (const t of activeTeams(s))
    if (s.current?.[t] && !s.current[t].giver)
      s.current[t].giver = nextEncryptor(s, t, true);
  if (s.final?.revealed)
    for (const t of [0, 1])
      if (!s.final.verifiers[t]) s.final.verifiers[t] = nextEncryptor(s, t);
  if (s.phase === "words") finishWordVotes(s);
  if (s.phase === "clues") {
    for (const t of activeTeams(s))
      if (!s.current[t].giver) s.current[t].giver = nextEncryptor(s, t, true);
    afterClues(s);
  }
  if (s.phase === "own") {
    for (const t of activeTeams(s))
      if (!members(s, t).some((p) => p.id !== giver(s, t))) {
        s.current[t].own = null;
        s.locked.own[t] = true;
      }
    advanceOwn(s);
  }
  if (s.phase === "category") finalizeCategory(s);
  if (s.phase === "review" && s.players.every((p) => s.continue[p.id]))
    endRound(s);
  if (s.phase === "final" && !s.final.revealed) {
    for (const t of s.three ? [1] : [0, 1]) {
      if (s.final.guesses[t]) continue;
      const approvals = s.final.accepted[t] ?? [];
      for (const a of approvals)
        if (
          members(s, t).every((p) =>
            approvals.some((v) => v.id === p.id && eq(v.words, a.words)),
          )
        )
          s.final.guesses[t] = a.words;
    }
    revealFinal(s);
  }
}
function settleTableVote(s, now, online) {
  const v = s.tableVote;
  if (!v || v.resolved) return false;
  const electorate = s.players.filter((p) => online.includes(p.id)).map((p) => p.id);
  const changed = !eq(electorate, v.electorate);
  v.electorate = electorate;
  const yes = electorate.filter((id) => v.votes[id] === true).length;
  if (yes <= electorate.length / 2 && now < v.deadline) return changed;
  for (const id of v.electorate) if (!(id in v.votes)) v.votes[id] = false;
  v.resolved = true;
  v.passed = yes > v.electorate.length / 2;
  if (v.passed && v.kind === "draw") {
    s.phase = "ended";
    s.winner = "tie";
    s.deadline = null;
    s.event = "The table agreed to a draw.";
    notice(s, s.event);
  } else if (v.passed) {
    const name = s.players.find((p) => p.id === v.target)?.name ?? "Player";
    removePlayer(s, v.target);
    notice(s, `${name} was removed from this lobby.`);
  } else notice(s, `${v.kind === "kick" ? "Kick" : "Draw"} vote did not pass.`);
  return true;
}
export function expireVotes(s, now = Date.now(), online = s.tableVote?.electorate ?? []) {
  return settleTableVote(s, now, online);
}
function resetReady(s) {
  s.players.forEach((p) => (p.ready = false));
}
function begin(s) {
  if (s.pendingStandard) {
    s.three = false;
    s.pendingStandard = false;
    if (!s.teams[1].words.length)
      s.teams[1].words = Array.from({ length: 4 }, () => s.wordPool.pop());
  }
  s.missedThisRound = [false, false];
  s.round++;
  s.phase = "clues";
  s.deadline = null;
  s.firstDone = null;
  s.timerUsed = false;
  s.category = s.categoryDeck.pop();
  s.current = [null, null];
  s.guesses = { own: {}, intercept: {} };
  s.locked = { own: [false, s.three], intercept: [false, false] };
  s.privateChat = [[], []];
  s.categoryClaims = [null, null];
  s.contests = [];
  s.categoryReady = {};
  s.discChoices = [null, null];
  s.discGuesses = [null, null];
  for (const t of activeTeams(s)) {
    const ps = members(s, t);
    s.current[t] = {
      giver: nextEncryptor(s, t, true),
      code: s.teams[t].deck.pop(),
      clues: ["", "", ""],
      done: false,
      own: null,
      intercept: null,
    };
  }
  s.event = `Round ${s.round}: encryptors prepare their clues.`;
}
function afterClues(s) {
  if (activeTeams(s).every((t) => s.current[t].done)) {
    s.deadline = null;
    s.phase = "own";
    s.event = "Clues locked. Teammates may decode.";
  }
}
function advanceOwn(s) {
  if (activeTeams(s).every((t) => s.locked.own[t])) {
    if (s.round === 1) {
      resolve(s);
    } else {
      s.phase = "intercept";
      s.event = "Both teams are ready. Opponent clues are now available.";
    }
  }
}
function resolve(s) {
  s.phase = s.laser ? "category" : "review";
  s.event = s.laser
    ? "Review the category claims. Contest, second, and vote before continuing."
    : "Round complete. Review the sheet, then continue.";
  if (!s.laser) score(s);
}
function score(s) {
  for (const t of activeTeams(s)) {
    const r = s.current[t];
    if (!eq(r.own, r.code)) {
      if (s.three) award(s, 1, "white");
      else award(s, t, "black");
    }
    if (s.round > 1 && eq(r.intercept, r.code)) award(s, 1 - t, "white");
    s.teams[t].history.push({
      round: s.round,
      clues: r.clues,
      code: r.code,
      own: r.own,
      intercept: r.intercept,
    });
  }
  s.phase = s.laser ? "disc" : "review";
  s.continue = {};
}
function outcome(s) {
  if (s.three) {
    if (s.teams[1].white >= 2) return 1;
    if (s.round >= 5) return 0;
    return null;
  }
  const [a, b] = s.teams;
  const aw = a.white >= 2 || b.black >= 2,
    bw = b.white >= 2 || a.black >= 2;
  if (!aw && !bw && s.round < 8) return null;
  if (aw && !bw) return 0;
  if (bw && !aw) return 1;
  const points = s.teams.map((t) => t.white - t.black);
  return points[0] === points[1] ? "tie" : points[0] > points[1] ? 0 : 1;
}
function endRound(s) {
  const win = outcome(s);
  if (win === null) return begin(s);
  if (s.three && win === 1) {
    s.phase = "ended";
    s.winner = 1;
    s.event = "The interceptor wins.";
    return;
  }
  s.phase = "final";
  s.provisional = win;
  s.final = {
    stage: "guessing",
    revealed: false,
    verifiers: [null, null],
    turn: win === "tie" ? null : 1 - win,
    guesses: [null, null],
    judgments: [null, null],
    drafts: {},
    accepted: {},
  };
  s.event =
    win === "tie"
      ? "Tie-break: both teams guess the opposing words."
      : "Final chance: both teams prepare their four guesses simultaneously.";
}
function finishFinal(s) {
  const f = s.final;
  const count = (t) => f.judgments[t]?.filter(Boolean).length ?? 0;
  if (s.provisional === "tie") {
    if (f.judgments.some((x) => !x)) {
      f.turn = 1;
      return;
    }
    const a = count(0),
      b = count(1);
    s.winner = a === b ? "tie" : a > b ? 0 : 1;
  } else if (!f.judgments[f.turn]) return;
  else if (f.stage === "challenger") {
    if (count(f.turn) < 4) {
      s.winner = s.provisional;
    } else if (s.three) {
      s.winner = f.turn;
    } else {
      f.stage = "counter";
      f.turn = s.provisional;
      s.event =
        "The challenger succeeded. Verify the other team’s sealed guesses.";
      return;
    }
  } else s.winner = count(f.turn) === 4 ? s.provisional : 1 - s.provisional;
  s.phase = "ended";
  s.event =
    s.winner === "tie"
      ? "A shared victory."
      : `${teamLabel(s, s.winner)} wins.`;
}
function consensus(s, p, kind, value) {
  const roster = members(s, p.team).filter((q) => allowed(s, q, kind));
  need(
    roster.some((q) => q.id === p.id),
    "The encryptor cannot decode their own code.",
  );
  need(code(value), "Choose three different numbers, 1–4.");
  need(!s.locked[kind][p.team], "This guess is locked.");
  s.guesses[kind][p.id] = value;
}
function sharedNote(entries) {
  if (!entries?.length) return null;
  const contributors = new Map();
  for (const entry of entries) {
    for (const author of entry.contributors ?? [entry])
      contributors.set(author.by, { by: author.by, color: author.color });
  }
  return {
    id: entries[0].id,
    text: entries.map((entry) => entry.text).join("\n\n"),
    contributors: [...contributors.values()],
  };
}
export function act(s, id, a, online = s.players.map((p) => p.id)) {
  const p = s.players.find((p) => p.id === id);
  need(p, "Seat not found.");
  const t = p.team,
    other = 1 - t;
  const host = () => need(s.host === id, "Only the host can do that.");
  const phase = (x) => need(s.phase === x);
  need(
    !s.rosterPause ||
      ["chat", "proposeVote", "tableBallot", "note"].includes(a.type),
    "Game paused: waiting for enough players on each team. You can still propose a draw.",
  );
  switch (a.type) {
    case "teamName":
      phase("lobby");
      need(a.team === t || s.host === id);
      need(a.team === 0 || a.team === 1);
      need(
        typeof a.name === "string" &&
          a.name.trim() &&
          a.name.trim().length <= 28,
        "Use a team name of 1–28 characters.",
      );
      s.teamNames ??= ["White team", "Black team"];
      s.teamNames[a.team] = a.name.trim();
      break;
    case "proposeVote": {
      need(online.includes(id), "Reconnect before starting a vote.");
      need(
        !s.tableVote || s.tableVote.resolved,
        "A table vote is already in progress.",
      );
      need(a.kind === "kick" || a.kind === "draw");
      if (a.kind === "draw")
        need(
          !["lobby", "ended"].includes(s.phase),
          "Draw votes are available during a game.",
        );
      else
        need(
          a.target !== id && s.players.some((q) => q.id === a.target),
          "Select another player.",
        );
      s.tableVote = {
        id: crypto.randomUUID(),
        kind: a.kind,
        target: a.target ?? null,
        by: id,
        electorate: [],
        votes: { [id]: true },
        deadline: Date.now() + 30000,
        resolved: false,
      };
      notice(
        s,
        `${p.name} started ${a.kind === "kick" ? "a vote to kick " + s.players.find((q) => q.id === a.target).name : "a draw vote"}. You have 30 seconds to vote.`,
      );
      settleTableVote(s, Date.now(), online);
      break;
    }
    case "tableBallot":
      need(
        s.tableVote && !s.tableVote.resolved && s.tableVote.id === a.vote,
        "That vote has ended.",
      );
      need(
        s.tableVote.deadline > Date.now() &&
          online.includes(id),
      );
      need(typeof a.yes === "boolean");
      s.tableVote.votes[id] = a.yes;
      settleTableVote(s, Date.now(), online);
      break;
    case "settings":
      phase("lobby");
      host();
      need(
        !a.three || s.players.length === 3,
        "Three-player mode requires exactly three players in the lobby.",
      );
      s.capacity = 12;
      s.three = !!a.three;
      s.laser = !!a.laser;
      resetReady(s);
      break;
    case "move": {
      phase("lobby");
      need(a.id === id || s.host === id);
      need(a.team === 0 || a.team === 1);
      const target = s.players.find((q) => q.id === a.id);
      need(target);
      target.team = a.team;
      target.order = a.first
        ? Math.min(...s.players.map((q) => q.order)) - 1
        : Math.max(...s.players.map((q) => q.order)) + 1;
      resetReady(s);
      break;
    }
    case "shuffle": {
      phase("lobby");
      host();
      shuffle(s.players).forEach((q, i) => {
        q.team = s.three ? (i < 2 ? 0 : 1) : i % 2;
        q.order = i;
      });
      resetReady(s);
      break;
    }
    case "ready":
      phase("lobby");
      p.ready = !p.ready;
      break;
    case "start": {
      phase("lobby");
      host();
      need(
        s.players.every((q) => q.ready),
        "Everyone must be ready.",
      );
      need(
        s.three
          ? s.players.length === 3 &&
              members(s, 0).length === 2 &&
              members(s, 1).length === 1
          : members(s, 0).length >= 2 && members(s, 1).length >= 2,
        "Use two players per team, or 2 white + 1 black in three-player mode.",
      );
      const w = shuffle(WORDS);
      s.wordPool = w.slice(8);
      s.teams[0].words = w.slice(0, 4);
      s.teams[1].words = s.three ? [] : w.slice(4, 8);
      s.phase = "words";
      if (s.three) s.wordDone[1] = true;
      break;
    }
    case "wordVote": {
      phase("words");
      need(!s.three || t === 0);
      need(Number.isInteger(a.word) && a.word >= -1 && a.word < 4);
      s.votes[id] = a.word;
      finishWordVotes(s);
      break;
    }
    case "draft":
    case "clues": {
      phase("clues");
      need(giver(s, t) === id && !s.current[t].done);
      need(
        Array.isArray(a.clues) &&
          a.clues.length === 3 &&
          a.clues.every((c) => typeof c === "string" && c.length <= 50),
        "Each clue must be 50 characters or fewer.",
      );
      s.current[t].clues = a.clues;
      if (a.type === "clues") {
        need(
          a.clues.every((c) => c.trim()),
          "Fill all three clues, or let the timer submit incomplete clues.",
        );
        s.current[t].done = true;
        if (!s.firstDone) s.firstDone = id;
        s.event = `${p.name} has finished giving clues.`;
        afterClues(s);
      }
      break;
    }
    case "timer":
      if (s.timerUsed || s.deadline || s.pausedTimerMs != null) return s;
      phase("clues");
      need(
        s.firstDone === id && s.current[t]?.giver === id && s.current[t].done,
        "Only the first finished encryptor can start the timer.",
      );
      s.timerUsed = true;
      s.deadline = Date.now() + 35000;
      s.event = "Hourglass turned: 35 seconds.";
      break;
    case "guess":
      phase(a.kind);
      need(["own", "intercept"].includes(a.kind));
      need(!(s.three && a.kind === "intercept" && t === 0));
      consensus(s, p, a.kind, a.code);
      break;
    case "lock": {
      phase(a.kind);
      need(["own", "intercept"].includes(a.kind));
      need(!(s.three && a.kind === "intercept" && t === 0));
      need(!s.locked[a.kind][t]);
      const ps = members(s, t).filter((q) => allowed(s, q, a.kind));
      need(ps.some((q) => q.id === id));
      const direct = Object.hasOwn(a, "code");
      need(!direct || ps.length === 1, "Share your guess so teammates can agree.");
      const v = direct ? a.code : s.guesses[a.kind][id];
      need(
        code(v),
        direct ? "Choose three different numbers, 1–4." : "Every eligible teammate must submit the same code.",
      );
      if (direct) s.guesses[a.kind][id] = v;
      else
        need(ps.every((q) => eq(s.guesses[a.kind][q.id], v)), "Every eligible teammate must submit the same code.");
      s.locked[a.kind][t] = true;
      if (a.kind === "own") {
        s.current[t].own = v;
        advanceOwn(s);
      } else {
        s.current[other].intercept = v;
        if (s.three || s.locked.intercept.every(Boolean)) resolve(s);
      }
      break;
    }
    case "claim":
      phase("category");
      need(
        s.current[a.team] &&
          Number.isInteger(a.index) &&
          a.index >= 0 &&
          a.index < 3,
      );
      need(a.team === t && giver(s, t) === id);
      need(
        !Object.keys(s.categoryReady).length,
        "Category claims are frozen after the first ready vote.",
      );
      need(
        !s.contests.some(
          (c) => c.team === t && c.index === a.index && c.resolved,
        ),
        "A resolved vote is final.",
      );
      s.categoryClaims[t] ??= [false, false, false];
      s.categoryClaims[t][a.index] = !!a.valid;
      break;
    case "contest": {
      phase("category");
      need(
        s.current[a.team] &&
          Number.isInteger(a.index) &&
          a.index >= 0 &&
          a.index < 3,
      );
      need(
        !s.contests.some((c) => c.team === a.team && c.index === a.index),
        "That clue already has a contest.",
      );
      need(s.categoryClaims[a.team]);
      s.contests.push({
        team: a.team,
        index: a.index,
        by: id,
        second: null,
        votes: {},
        resolved: false,
      });
      s.categoryReady = {};
      break;
    }
    case "second": {
      phase("category");
      const c = s.contests[a.contest];
      need(c && !c.second && !c.resolved && c.by !== id);
      c.second = id;
      s.categoryReady = {};
      break;
    }
    case "vote": {
      phase("category");
      const c = s.contests[a.contest];
      need(c?.second && !c.resolved);
      c.votes[id] = !!a.valid;
      const votes = Object.values(c.votes),
        yes = votes.filter(Boolean).length,
        no = votes.length - yes;
      if (
        yes > s.players.length / 2 ||
        no > s.players.length / 2 ||
        votes.length === s.players.length
      ) {
        c.resolved = true;
        c.valid = yes > s.players.length / 2;
        s.categoryClaims[c.team][c.index] = c.valid;
      }
      s.categoryReady = {};
      break;
    }
    case "categoryReady": {
      phase("category");
      need(
        activeTeams(s).every((i) => s.categoryClaims[i]),
        "Encryptors must declare the category matches first.",
      );
      need(
        !s.contests.some((c) => c.second && !c.resolved),
        "Finish all seconded votes first.",
      );
      s.categoryReady[id] = true;
      finalizeCategory(s);
      break;
    }
    case "discChoice": {
      phase("disc");
      need(s.discChoices[t] === null);
      need(!a.spend || s.teams[t].laser >= 2, "Two laser tokens required.");
      s.discChoices[t] = !!a.spend;
      if (a.spend) s.teams[t].laser -= 2;
      if (
        s.discChoices.every((x) => x !== null) &&
        s.discChoices.every((x) => !x)
      ) {
        s.phase = "review";
      }
      break;
    }
    case "discGuess": {
      phase("disc");
      need(
        s.discChoices.every((x) => x !== null) &&
          s.discChoices[t] &&
          !s.discGuesses[t],
      );
      need(
        Number.isInteger(a.index) &&
          a.index >= 0 &&
          a.index < 4 &&
          typeof a.word === "string" &&
          a.word.trim() &&
          a.word.length <= 50,
      );
      s.discGuesses[t] = {
        index: a.index,
        word: a.word,
        correct: norm(a.word) === norm(s.teams[other].words[a.index]),
      };
      if (s.discGuesses[t].correct && !s.teams[t].known[a.index]) {
        award(s, t, "white");
        s.teams[t].known[a.index] = s.teams[other].words[a.index];
      }
      if (s.discChoices.every((x, i) => !x || s.discGuesses[i]))
        s.phase = "review";
      break;
    }
    case "continue":
      phase("review");
      s.continue[id] = true;
      if (s.players.every((q) => s.continue[q.id])) endRound(s);
      break;
    case "finalDraft":
      phase("final");
      need((!s.three || t === 1) && !s.final.revealed && !s.final.guesses[t]);
      need(
        words(a.words),
        "Enter all four guesses (up to 50 characters each).",
      );
      s.final.drafts[id] = a.words;
      s.final.accepted[t] = [];
      break;
    case "finalAgree": {
      phase("final");
      const f = s.final;
      need((!s.three || t === 1) && !f.revealed && !f.guesses[t]);
      const draft = f.drafts[a.player];
      need(words(draft) && members(s, t).some((q) => q.id === a.player));
      f.accepted[t] ??= [];
      f.accepted[t] = f.accepted[t].filter((v) => v.id !== id);
      f.accepted[t].push({ id, words: draft });
      if (
        members(s, t).every((q) =>
          f.accepted[t].some((v) => v.id === q.id && eq(v.words, draft)),
        )
      ) {
        f.guesses[t] = draft;
        revealFinal(s);
      }
      break;
    }
    case "judge": {
      phase("final");
      const f = s.final;
      need(
        f.revealed && f.turn === other && f.verifiers[t] === id,
        "Only the next encryptor of the judging team can verify this set.",
      );
      need(f.guesses[other] && !f.judgments[other]);
      need(
        Array.isArray(a.accept) &&
          a.accept.length === 4 &&
          a.accept.every((v) => typeof v === "boolean"),
      );
      f.judgments[other] = a.accept;
      finishFinal(s);
      break;
    }
    case "chat": {
      need(typeof a.text === "string" && a.text.trim() && a.text.length <= 500);
      const entry = {
        id: crypto.randomUUID(),
        player: id,
        name: p.name,
        color: p.color,
        text: a.text,
        round: s.round,
      };
      if (a.private) {
        need(
          canUseTeamChat(s, p),
          "Team chat is unavailable to your seat in this phase.",
        );
        s.privateChat[t].push(entry);
        s.privateChat[t] = s.privateChat[t].slice(-80);
      } else {
        s.chat.push(entry);
        s.chat = s.chat.slice(-100);
      }
      break;
    }
    case "note": {
      need(s.phase !== "lobby");
      need(
        typeof a.key === "string" &&
          /^(stand-[0-3]|sheet-[01]-[1-8]-[0-2])$/.test(a.key),
        "Choose a stand or clue cell.",
      );
      const existing = sharedNote(s.notes[t][a.key]);
      need(typeof a.text === "string" && a.text.length <= Math.max(300, existing?.text.length ?? 0));
      if (!a.text.trim()) {
        s.notes[t][a.key] = [];
        break;
      }
      if (existing?.text === a.text) break;
      const contributors = existing?.contributors ?? [];
      if (!contributors.some((author) => author.by === id))
        contributors.push({ by: id, color: p.color });
      s.notes[t][a.key] = [{
        id: existing?.id ?? crypto.randomUUID(),
        text: a.text,
        contributors,
      }];
      break;
    }
    case "rematch":
      phase("ended");
      {
        const fresh = createRoom(s.code, p.name, id);
        fresh.players = s.players.map((q) => ({ ...q, ready: false }));
        fresh.capacity = 12;
        fresh.teamNames = s.teamNames;
        fresh.banned = s.banned;
        fresh.three = s.three;
        fresh.laser = s.laser;
        for (const key of Object.keys(s)) delete s[key];
        Object.assign(s, fresh);
      }
      break;
    default:
      fail("Unknown action.");
  }
  reconcile(s);
  // Only public, completed actions enter the table log. Never store clue drafts,
  // guesses, private chat, word votes, or note contents here.
  const labels = {
    teamName: "renamed a team",
    settings: "updated table options",
    move: "changed the seating",
    shuffle: "shuffled teams",
    ready: "updated their ready status",
    start: "started the game",
    clues: "submitted their clues",
    timer: "started the hourglass",
    lock: "confirmed a team answer",
    contest: "raised a category contest",
    second: "seconded a category contest",
    categoryReady: "confirmed category review",
    continue: "is ready for the next round",
    finalAgree: "confirmed final guesses",
    judge: "verified final guesses",
    proposeVote: "started a table vote",
    tableBallot: "cast a table vote",
    rematch: "returned the table to the lobby",
  };
  if (labels[a.type]) {
    s.activity ??= [];
    s.activity.push({
      id: crypto.randomUUID(),
      at: Date.now(),
      player: id,
      name: p.name,
      color: p.color,
      text: labels[a.type],
    });
    s.activity = s.activity.slice(-60);
  }
  return s;
}
// Lobby settings from the hub (party.json): the Laser Drive expansion and how teams form. Exactly three players can only
// play the 2 + 1 variant, so that is chosen for them; otherwise the lobby's balanced random teams stand unless the
// host asked for alternate seating (1st white, 2nd black, ...).
export function partyConfigure(s, o, roster) {
  s.laser = !!o.laser;
  const three = s.players.length === 3;
  act(s, s.host, { type: "settings", three, laser: s.laser });
  if (o.teams === "seating") {
    roster.forEach((m, i) => act(s, s.host, { type: "move", id: m.p, team: three ? (i < 2 ? 0 : 1) : i % 2 }));
  } else if (three) act(s, s.host, { type: "shuffle" });
}
// The lobby's Start is the only Start, so the table's ready check is answered for everyone.
export function partyAct(s, id, a, online) {
  if (a.type === "start") s.players.forEach((p) => (p.ready = true));
  return act(s, id, a, online);
}
export function expireTimer(s, now = Date.now()) {
  if (s.phase === "clues" && s.deadline && s.deadline <= now) {
    for (const t of activeTeams(s)) s.current[t].done = true;
    s.event = "Time expired: all draft clues submitted as written.";
    afterClues(s);
    return true;
  }
  return false;
}
export function view(s, id, online = []) {
  const p = s.players.find((p) => p.id === id);
  if (!p) return null;
  const t = p.team;
  const v = structuredClone(s);
  v.serverNow = Date.now();
  delete v.banned;
  delete v.wordPool;
  delete v.categoryDeck;
  v.me = id;
  v.players.forEach((q) => (q.online = online.includes(q.id)));
  v.teams.forEach((team, i) => {
    delete team.deck;
    if (i !== t && s.phase !== "ended") delete team.words;
  });
  v.notes = Object.fromEntries(
    Object.entries(s.notes[t]).map(([key, entries]) => {
      const note = sharedNote(entries);
      return [key, note ? [note] : []];
    }),
  );
  v.votes = Object.fromEntries(
    Object.entries(s.votes).filter(([pid]) =>
      members(s, t).some((q) => q.id === pid),
    ),
  );
  if (v.current)
    v.current.forEach((r, i) => {
      if (!r) return;
      if (
        r.giver !== id &&
        !["disc", "review", "final", "ended"].includes(s.phase)
      )
        delete r.code;
      if (s.phase === "clues" && r.giver !== id) r.clues = ["", "", ""];
      if (s.phase === "own" && i !== t) r.clues = ["", "", ""];
      if (!["disc", "review", "final", "ended"].includes(s.phase)) {
        delete r.own;
        delete r.intercept;
      }
    });
  if (v.guesses)
    for (const kind of ["own", "intercept"])
      v.guesses[kind] =
        id === giver(s, t) && kind === "own"
          ? {}
          : Object.fromEntries(
              Object.entries(s.guesses[kind]).filter(([pid]) =>
                members(s, t).some((q) => q.id === pid),
              ),
            );
  v.privateChat = canUseTeamChat(s, p) ? s.privateChat[t] : null;
  if (v.final) {
    if (!s.final.revealed) v.final.guesses[1 - t] = null;
    v.final.drafts = Object.fromEntries(
      Object.entries(s.final.drafts).filter(([pid]) =>
        members(s, t).some((q) => q.id === pid),
      ),
    );
    v.final.accepted = { [t]: s.final.accepted[t] ?? [] };
    v.final.judgeVotes = Object.fromEntries(
      Object.entries(s.final.judgeVotes ?? {}).filter(([pid]) =>
        members(s, t).some((q) => q.id === pid),
      ),
    );
  }
  if (v.discGuesses && s.phase === "disc") v.discGuesses[1 - t] = null;
  return v;
}
// Party stats: one side per team, from the engine's winner (a shared victory or an agreed draw puts both teams first).
// Three-player (one interceptor) and Laser games rank separately from the standard game.
export function result(s) {
  if (s.phase !== "ended") return null;
  const mode = [s.three && "three", s.laser && "laser"].filter(Boolean).join("-") || null;
  return {
    kind: "versus",
    mode,
    sides: [0, 1].map((t) => ({
      players: members(s, t).map((p) => p.id),
      place: s.winner === "tie" || s.winner === t ? 1 : 2,
    })),
  };
}
