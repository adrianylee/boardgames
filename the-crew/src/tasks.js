import { COLORS, COLOR_NAME, suitOf, valueOf, isSub } from "./cards.js";

// d = [3 players, 4 players, 5 players] difficulty. Values in task text refer to colour cards only
// (submarines are always named explicitly), matching the rulebook's multicolour-card note.
export const TASKS = [];
const add = (d, text, group, spec, extra = {}) => TASKS.push({ id: TASKS.length, d, text, group, ...spec, ...extra });
const cn = (s) => COLOR_NAME[s];
const SUBSET = { sum: "everyone else together" };

// --- trick counts compared with other crew members
add([2, 3, 3], "Win more tricks than everyone else", "compare", { kind: "cmp", vs: "each", op: "more" });
add([3, 4, 5], "Win more tricks than everyone else together", "compare", { kind: "cmp", vs: "sum", op: "more" });
add([2, 2, 3], "Win fewer tricks than everyone else", "compare", { kind: "cmp", vs: "each", op: "fewer" });
add([2, 2, 3], "Win more tricks than the captain", "compare", { kind: "cmp", vs: "captain", op: "more" }, { captainBan: true });
add([2, 2, 2], "Win fewer tricks than the captain", "compare", { kind: "cmp", vs: "captain", op: "fewer" }, { captainBan: true });
add([4, 3, 3], "Win the same number of tricks as the captain", "compare", { kind: "cmp", vs: "captain", op: "same" }, { captainBan: true });

// --- win one trick that has a property
add([2, 3, 3], "Win a trick where every card is below 7, no submarines", "trick", { kind: "trick", pred: "allLow" });
add([2, 3, 4], "Win a trick where every card is above 5", "trick", { kind: "trick", pred: "allHigh" });
for (const [d, v] of [[[2, 3, 3], 6], [[2, 3, 4], 5], [[3, 4, 5], 3]]) add(d, `Win a trick with a ${v}`, "trick", { kind: "trick", pred: "winVal", v });
add([1, 2, 2], "Win a 5 with a 7", "trick", { kind: "trick", pred: "beat", win: 7, has: 5 });
add([3, 4, 5], "Win an 8 with a 4", "trick", { kind: "trick", pred: "beat", win: 4, has: 8 });
add([2, 3, 4], "Win any 6 with another 6", "trick", { kind: "trick", pred: "beat", win: 6, has: 6 });
add([3, 4, 5], "Win a trick with a 2", "trick", { kind: "trick", pred: "winVal", v: 2 });

// --- single named cards
for (const [s, v] of [["p", 3], ["y", 1], ["b", 4], ["g", 6]]) add([1, 1, 1], `Win the ${cn(s)} ${v}`, "cards", { kind: "cards", cards: [s + v] });

// --- counts of one value
add([3, 4, 5], "Win all four 3s", "count", { kind: "value", v: 3, op: "atleast", n: 4 });
add([3, 4, 5], "Win at least three 5s", "count", { kind: "value", v: 5, op: "atleast", n: 3 });
add([3, 4, 5], "Win at least three 9s", "count", { kind: "value", v: 9, op: "atleast", n: 3 });
add([2, 2, 2], "Win at least two 7s", "count", { kind: "value", v: 7, op: "atleast", n: 2 });
add([4, 5, 6], "Win all four 9s", "count", { kind: "value", v: 9, op: "atleast", n: 4 });
add([3, 4, 4], "Win exactly three 6s", "count", { kind: "value", v: 6, op: "exact", n: 3 });
add([2, 3, 3], "Win exactly two 9s", "count", { kind: "value", v: 9, op: "exact", n: 2 });

// --- named card sets
const sets = [
  [[2, 3, 3], ["b1", "b2", "b3"]], [[2, 2, 3], ["b6", "y7"]], [[2, 2, 3], ["p5", "y6"]], [[2, 2, 3], ["g5", "b8"]],
  [[2, 2, 3], ["b5", "p8"]], [[2, 2, 3], ["p9", "y8"]], [[2, 2, 2], ["p1", "g7"]], [[2, 3, 3], ["y9", "b7"]], [[3, 4, 4], ["g3", "y4", "y5"]],
];
const label = (c) => `${cn(suitOf(c))} ${valueOf(c)}`;
for (const [d, cards] of sets) {
  const t = cards.length === 3 && cards[0] === "b1" ? "Win the blue 1, 2 and 3" : cards.length === 3 ? "Win the green 3, the yellow 4 and the yellow 5" : `Win the ${label(cards[0])} and the ${label(cards[1])}`;
  add(d, t, "cards", { kind: "cards", cards });
}
add([3, 4, 5], "Win the green 2 in the last trick", "position", { kind: "cardsLast", cards: ["g2"] });

// --- counts of colours
add([4, 4, 4], "Win exactly one pink and one green card", "count", { kind: "multi", parts: [["p", 1], ["g", 1]] });
add([3, 3, 3], "Win at least seven yellow cards", "count", { kind: "suit", s: "y", op: "atleast", n: 7 });
add([2, 3, 3], "Win at least five pink cards", "count", { kind: "suit", s: "p", op: "atleast", n: 5 });
add([3, 4, 4], "Win exactly two green cards", "count", { kind: "suit", s: "g", op: "exact", n: 2 });
add([3, 4, 4], "Win exactly two blue cards", "count", { kind: "suit", s: "b", op: "exact", n: 2 });
add([3, 3, 4], "Win exactly one pink card", "count", { kind: "suit", s: "p", op: "exact", n: 1 });
add([2, 2, 2], "Win no pink cards", "avoid", { kind: "suit", s: "p", op: "exact", n: 0 });
add([2, 3, 4], "Win at least one card of each colour", "count", { kind: "eachColor" });
add([3, 4, 5], "Win every card of at least one colour", "count", { kind: "allOfColor" });

// --- trick shape and value
add([2, 5, 6], "Win a trick with only even numbers", "trick", { kind: "trick", pred: "even" });
add([2, 4, 5], "Win a trick with only odd numbers", "trick", { kind: "trick", pred: "odd" });
add([3, 3, 4], "Win a trick worth more than 23 / 28 / 31 (3 / 4 / 5 crew), no submarines", "trick", { kind: "trick", pred: "sumHi", table: { 3: 23, 4: 28, 5: 31 } });
add([3, 3, 4], "Win a trick worth less than 8 / 12 / 16 (3 / 4 / 5 crew), no submarines", "trick", { kind: "trick", pred: "sumLo", table: { 3: 8, 4: 12, 5: 16 } });
add([3, 3, 4], "Win a trick worth exactly 22 or 23", "trick", { kind: "trick", pred: "sum2223" });

// --- submarines. redeal: hands that make the task impossible (sets of sub values one player holds)
add([3, 3, 3], "Win exactly one submarine", "subs", { kind: "suit", s: "s", op: "exact", n: 1 }, { redeal: [[1, 2, 3, 4]] });
add([3, 3, 3], "Win the 1 submarine and no other", "subs", { kind: "subOnly", v: 1 }, { redeal: [[1, 4], [1, 2, 3]] });
add([3, 3, 3], "Win the 2 submarine and no other", "subs", { kind: "subOnly", v: 2 }, { redeal: [[2, 4], [1, 2, 3]] });
add([1, 1, 1], "Win the 3 submarine", "subs", { kind: "cards", cards: ["s3"] });
add([3, 3, 4], "Win exactly two submarines", "subs", { kind: "suit", s: "s", op: "exact", n: 2 }, { redeal: [[2, 3, 4]] });
add([3, 4, 4], "Win exactly three submarines", "subs", { kind: "suit", s: "s", op: "exact", n: 3 }, { redeal: [[1, 2, 3, 4]] });
add([1, 1, 1], "Win no submarines", "subs", { kind: "suit", s: "s", op: "exact", n: 0 });
add([3, 3, 3], "Win the pink 7 with a submarine", "subs", { kind: "trick", pred: "subWins", card: "p7" });
add([3, 3, 3], "Win the green 9 with a submarine", "subs", { kind: "trick", pred: "subWins", card: "g9" });

// --- do not open
add([4, 3, 3], "Don't open a trick with a pink, yellow or blue card", "lead", { kind: "noLead", suits: ["p", "y", "b"] });
add([2, 1, 1], "Don't open a trick with a pink or green card", "lead", { kind: "noLead", suits: ["p", "g"] });

// --- do not win
add([2, 2, 2], "Don't win any green cards", "avoid", { kind: "avoid", suits: ["g"] });
add([2, 2, 2], "Don't win any yellow cards", "avoid", { kind: "avoid", suits: ["y"] });
add([3, 3, 3], "Don't win any pink or blue cards", "avoid", { kind: "avoid", suits: ["p", "b"] });
add([3, 3, 3], "Don't win any yellow or green cards", "avoid", { kind: "avoid", suits: ["y", "g"] });
add([3, 3, 2], "Don't win any 8s or 9s", "avoid", { kind: "avoid", values: [8, 9] });
add([1, 1, 1], "Don't win any 9s", "avoid", { kind: "avoid", values: [9] });
add([1, 2, 2], "Don't win any 5s", "avoid", { kind: "avoid", values: [5] });
add([2, 2, 2], "Don't win any 1s", "avoid", { kind: "avoid", values: [1] });
add([3, 3, 3], "Don't win any 1s, 2s or 3s", "avoid", { kind: "avoid", values: [1, 2, 3] });

// --- trick positions
add([1, 2, 3], "Don't win any of the first four tricks", "position", { kind: "noFirst", n: 4 });
add([1, 2, 2], "Don't win any of the first three tricks", "position", { kind: "noFirst", n: 3 });
add([2, 3, 3], "Don't win any of the first five tricks", "position", { kind: "noFirst", n: 5 });
add([4, 3, 3], "Don't win any tricks", "tricks", { kind: "noTricks", key: "noTricks" });
add([3, 2, 2], "Do not win two tricks in a row", "tricks", { kind: "noRow" });
add([2, 3, 3], "Win the last trick", "position", { kind: "last" });
add([2, 3, 4], "Win the first three tricks", "position", { kind: "first", n: 3 });
add([1, 1, 2], "Win the first two tricks", "position", { kind: "first", n: 2 });
add([1, 1, 1], "Win the first trick", "position", { kind: "first", n: 1 });
add([3, 4, 4], "Win the first and the last trick", "position", { kind: "firstLast", key: "firstLast" });
add([4, 4, 4], "Win only the last trick", "position", { kind: "onlyLast" });
add([4, 3, 3], "Win only the first trick", "position", { kind: "onlyFirst" });
add([3, 2, 2], "Win exactly one trick", "tricks", { kind: "exactTricks", n: 1 });
add([2, 2, 2], "Win exactly two tricks", "tricks", { kind: "exactTricks", n: 2 });
add([1, 1, 1], "Win two tricks in a row", "tricks", { kind: "row", n: 2, key: "twoRow" });
add([2, 3, 4], "Win three tricks in a row", "tricks", { kind: "row", n: 3 });
add([2, 3, 5], "Win exactly four tricks", "tricks", { kind: "exactTricks", n: 4 });
add([3, 3, 4], "Win exactly three tricks, all in a row", "tricks", { kind: "exactRow", n: 3, key: "threeRow" });
add([3, 3, 3], "Win exactly two tricks, in a row", "tricks", { kind: "exactRow", n: 2 });
add([3, 2, 2], "Win X tricks (state X openly)", "predict", { kind: "predict", hidden: false });
add([4, 3, 3], "Win X tricks (keep X secret)", "predict", { kind: "predict", hidden: true });

// --- colour balance
add([4, 4, 4], "Win as many pink as yellow cards (at least one each)", "balance", { kind: "balance", a: "p", b: "y" });
add([2, 3, 3], "Win as many green as yellow cards in one trick (at least one each)", "trick", { kind: "trick", pred: "equal", a: "g", b: "y" });
add([2, 3, 3], "Win as many pink as blue cards in one trick (at least one each)", "trick", { kind: "trick", pred: "equal", a: "p", b: "b" });
add([1, 1, 1], "Win more yellow cards than blue cards", "balance", { kind: "more", a: "y", b: "b" });
add([1, 1, 1], "Win more pink cards than green cards", "balance", { kind: "more", a: "p", b: "g" });

export const TASK_BY_KEY = Object.fromEntries(TASKS.filter((t) => t.key).map((t) => [t.key, t.id]));
export const taskDiff = (t, n) => t.d[n - 3];
export const taskText = (t) => t.text;

const winCardOf = (tr) => tr.plays.find((x) => x.p === tr.winner).card;
const colorsOnly = (cards) => cards.filter((c) => !isSub(c));

function trickOk(task, tr, c) {
  const cards = tr.plays.map((x) => x.card), wc = winCardOf(tr), subs = cards.some(isSub);
  const vals = cards.map(valueOf);
  switch (task.pred) {
    case "allLow": return !subs && vals.every((v) => v < 7);
    case "allHigh": return vals.every((v) => v > 5);
    case "winVal": return !isSub(wc) && valueOf(wc) === task.v;
    case "beat": return !isSub(wc) && valueOf(wc) === task.win && cards.some((x) => x !== wc && !isSub(x) && valueOf(x) === task.has);
    case "even": return !subs && vals.every((v) => v % 2 === 0);
    case "odd": return !subs && vals.every((v) => v % 2 === 1);
    case "sumHi": return !subs && vals.reduce((a, b) => a + b, 0) > task.table[c.n];
    case "sumLo": return !subs && vals.reduce((a, b) => a + b, 0) < task.table[c.n];
    case "sum2223": return !subs && [22, 23].includes(vals.reduce((a, b) => a + b, 0));
    case "subWins": return cards.includes(task.card) && isSub(wc);
    case "equal": {
      const a = cards.filter((x) => suitOf(x) === task.a).length, b = cards.filter((x) => suitOf(x) === task.b).length;
      return a > 0 && a === b;
    }
  }
  return false;
}

const count = (cards, f) => cards.filter(f).length;
function counted(c, have, need, op, avail) {
  if (op === "atleast") return have >= need ? "done" : have + avail < need ? "failed" : "pending";
  if (have > need || have + avail < need) return "failed";
  return c.over ? "done" : "pending";
}
const longestRun = (idx) => {
  let best = 0, run = 0, prev = -2;
  for (const i of idx) { run = i === prev + 1 ? run + 1 : 1; prev = i; best = Math.max(best, run); }
  return best;
};

// c: { n, T, resolved, over, owner, captain, tricks, wins[i], cards[i], unplayed:Set, leads:[{p,card}] }
// Returns "done" | "failed" | "pending". When c.over, never returns "pending".
export function evaluate(task, c) {
  const me = c.owner, w = c.wins[me], mine = c.cards[me], r = c.T - c.resolved;
  const unplayed = [...c.unplayed];
  const rest = (f) => count(unplayed, f);
  const out = (s) => (s === "pending" && c.over ? "failed" : s);
  switch (task.kind) {
    case "cmp": {
      const others = c.wins.map((x, i) => [i, x.length]).filter(([i]) => i !== me).map(([, x]) => x);
      const mw = w.length;
      let max, min, status;
      if (task.vs === "sum") {
        const sum = others.reduce((a, b) => a + b, 0);
        if (mw + r <= sum) return "failed";
        return c.over ? (mw > sum ? "done" : "failed") : "pending";
      }
      const ref = task.vs === "captain" ? [c.wins[c.captain].length] : others;
      if (task.op === "more") { max = Math.max(...ref); status = mw + r <= max ? "failed" : "pending"; if (c.over) status = mw > max ? "done" : "failed"; return status; }
      if (task.op === "fewer") { min = Math.min(...ref); status = ref.some((o) => mw >= o + r) ? "failed" : "pending"; if (c.over) status = ref.every((o) => mw < o) ? "done" : "failed"; return status; }
      status = ref.some((o) => Math.abs(mw - o) > r) ? "failed" : "pending";
      if (c.over) status = mw === ref[0] ? "done" : "failed";
      return status;
    }
    case "trick": {
      if (c.tricks.some((tr) => tr.winner === me && trickOk(task, tr, c))) return "done";
      return c.over ? "failed" : "pending";
    }
    case "cards": {
      let all = true;
      for (const card of task.cards) {
        const tr = c.tricks.find((t) => t.plays.some((x) => x.card === card));
        if (!tr) { all = false; continue; }
        if (tr.winner !== me) return "failed";
      }
      return all ? "done" : out("pending");
    }
    case "cardsLast": {
      const card = task.cards[0], idx = c.tricks.findIndex((t) => t.plays.some((x) => x.card === card));
      if (idx < 0) return out("pending");
      return idx === c.T - 1 && c.tricks[idx].winner === me ? "done" : "failed";
    }
    case "value": {
      const f = (x) => !isSub(x) && valueOf(x) === task.v;
      return counted(c, count(mine, f), task.n, task.op, c.over ? 0 : rest(f));
    }
    case "suit": {
      const f = (x) => suitOf(x) === task.s;
      return counted(c, count(mine, f), task.n, task.op, c.over ? 0 : rest(f));
    }
    case "multi": {
      let pending = false;
      for (const [s, n] of task.parts) {
        const f = (x) => suitOf(x) === s, st = counted(c, count(mine, f), n, "exact", c.over ? 0 : rest(f));
        if (st === "failed") return "failed";
        if (st === "pending") pending = true;
      }
      return pending ? "pending" : "done";
    }
    case "eachColor": {
      let missing = false;
      for (const s of COLORS) {
        if (mine.some((x) => suitOf(x) === s)) continue;
        missing = true;
        if (c.over || !rest((x) => suitOf(x) === s)) return "failed";
      }
      return missing ? "pending" : "done";
    }
    case "allOfColor": {
      const possible = COLORS.filter((s) => {
        const wonByOthers = c.cards.some((cs, i) => i !== me && cs.some((x) => suitOf(x) === s));
        return !wonByOthers;
      });
      if (COLORS.some((s) => count(mine, (x) => suitOf(x) === s) === 9)) return "done";
      return possible.length && !c.over ? "pending" : "failed";
    }
    case "subOnly": {
      const sub = "s" + task.v;
      const other = (x) => isSub(x) && x !== sub;
      if (mine.some(other)) return "failed";
      const holder = c.tricks.find((t) => t.plays.some((x) => x.card === sub));
      if (holder && holder.winner !== me) return "failed";
      if (holder && !rest(other)) return "done";
      return out("pending");
    }
    case "avoid": {
      const bad = (x) => !isSub(x) && (task.suits ? task.suits.includes(suitOf(x)) : task.values.includes(valueOf(x)));
      if (mine.some(bad)) return "failed";
      return c.over ? "done" : "pending";
    }
    case "noLead": return c.leads.some((l) => l.p === me && task.suits.includes(suitOf(l.card))) ? "failed" : c.over ? "done" : "pending";
    case "noFirst": {
      if (w.some((i) => i < task.n)) return "failed";
      return c.resolved >= task.n || c.over ? "done" : "pending";
    }
    case "noTricks": return w.length ? "failed" : c.over ? "done" : "pending";
    case "noRow": return w.some((i, k) => k && w[k - 1] === i - 1) ? "failed" : c.over ? "done" : "pending";
    case "last": return c.over ? (w.includes(c.T - 1) ? "done" : "failed") : "pending";
    case "first": {
      for (let i = 0; i < Math.min(task.n, c.resolved); i++) if (c.tricks[i].winner !== me) return "failed";
      return c.resolved >= task.n ? "done" : "pending";
    }
    case "firstLast": {
      if (c.resolved >= 1 && c.tricks[0].winner !== me) return "failed";
      return c.over ? (w.includes(c.T - 1) ? "done" : "failed") : "pending";
    }
    case "onlyLast": {
      if (w.some((i) => i !== c.T - 1)) return "failed";
      return c.over ? (w.length === 1 ? "done" : "failed") : "pending";
    }
    case "onlyFirst": {
      if (w.some((i) => i !== 0) || (c.resolved >= 1 && c.tricks[0].winner !== me)) return "failed";
      return c.over ? "done" : "pending";
    }
    case "exactTricks": return counted(c, w.length, task.n, "exact", r);
    case "predict": {
      if (task.x == null) return "pending";
      return counted(c, w.length, task.x, "exact", r);
    }
    case "exactRow": {
      if (w.length > task.n || (w.length > 1 && longestRun(w) !== w.length)) return "failed";
      return counted(c, w.length, task.n, "exact", r);
    }
    case "row": return longestRun(w) >= task.n ? "done" : c.over ? "failed" : "pending";
    case "balance": {
      if (!c.over) return "pending";
      const a = count(mine, (x) => suitOf(x) === task.a), b = count(mine, (x) => suitOf(x) === task.b);
      return a > 0 && a === b ? "done" : "failed";
    }
    case "more": {
      if (!c.over) return "pending";
      return count(mine, (x) => suitOf(x) === task.a) > count(mine, (x) => suitOf(x) === task.b) ? "done" : "failed";
    }
  }
  throw new Error("Unknown task kind " + task.kind);
}

// Does a deal make this task unwinnable no matter who owns it?
export function dealBlocks(task, hands) {
  if (!task.redeal) return false;
  return hands.some((h) => {
    const subs = h.filter(isSub).map(valueOf);
    return task.redeal.some((set) => set.every((v) => subs.includes(v)));
  });
}
