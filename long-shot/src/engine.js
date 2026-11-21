// Long Shot: The Dice Game: rules engine. Pure; randomness comes in as `rng` so tests can fix the dice.
// Every function here also runs on a seat's `view`, which carries the same public fields as the state,
// so the test bots and the server bots share `legal` and `botMove`.
const fail = (m) => { throw Error(m); };

export const TRACK = 20, NOBET = 15, START_MONEY = 12, MIN_PLAYERS = 2, MAX_PLAYERS = 8, WILDS = 3;
export const PURSE = [35, 25, 15];
export const ODDS = [[5, 4, 3], [5, 4, 3], [6, 5, 4], [6, 5, 4], [7, 6, 5], [7, 6, 5], [9, 8, 7], [9, 8, 7]];
export const COSTS = [10, 10, 8, 8, 6, 6, 4, 4];
// The concession grid printed on every player board. Each horse number appears twice.
export const GRID = [8, 3, 5, 6, 4, 7, 1, 2, 2, 8, 6, 3, 7, 1, 4, 5];
export const LINES = {
  r0: [0, 1, 2, 3], r1: [4, 5, 6, 7], r2: [8, 9, 10, 11], r3: [12, 13, 14, 15],
  c0: [0, 4, 8, 12], c1: [1, 5, 9, 13], c2: [2, 6, 10, 14], c3: [3, 7, 11, 15],
};
export const BONUSES = [
  { id: "cash1", kind: "cash", label: "$7" }, { id: "cash2", kind: "cash", label: "$7" }, { id: "cash3", kind: "cash", label: "$7" },
  { id: "back22", kind: "move", d: -2, count: 2, label: "−2 −2" }, { id: "back3", kind: "move", d: -3, count: 1, label: "−3" },
  { id: "fwd22", kind: "move", d: 2, count: 2, label: "+2 +2" }, { id: "fwd3", kind: "move", d: 3, count: 1, label: "+3" },
  { id: "freebet", kind: "freebet", label: "Free $3 bet" }, { id: "helmet", kind: "helmet", label: "Helmet" },
  { id: "jersey", kind: "jersey", label: "Jersey" }, { id: "horse", kind: "horse", label: "Free horse" },
];
// Starting cards: four concession circles (one in each row and column, so no line starts complete) and two free bets.
export const START_CARDS = [
  { cells: [1, 6, 8, 15], bets: [[4, 2], [8, 4]] }, { cells: [0, 7, 9, 14], bets: [[1, 3], [6, 3]] },
  { cells: [2, 4, 11, 13], bets: [[2, 2], [7, 4]] }, { cells: [3, 5, 10, 12], bets: [[3, 3], [5, 3]] },
  { cells: [0, 5, 10, 15], bets: [[1, 2], [8, 4]] }, { cells: [3, 6, 9, 12], bets: [[2, 3], [5, 3]] },
  { cells: [1, 4, 11, 14], bets: [[4, 2], [7, 4]] }, { cells: [2, 7, 8, 13], bets: [[3, 3], [6, 3]] },
];
// Pre-printed X marks on each horse card's secondary movement bar. Low numbers sit on more cards, which is
// what makes them the favourites: horses 1 and 2 are on three bars, horses 7 and 8 on one each.
const BARS = [[2, 6], [1, 4], [1, 7], [2, 5], [3, 8], [2, 5], [1, 3], [4, 6]];

export const CARDS = {
  A1: { n: 1, set: "A", name: "Biscuit Thunder", on: "roll", die: 1, text: "Gain $2." },
  A2: { n: 2, set: "A", name: "Lady Longshot", on: "bet", text: "Your $3 bets cost $2." },
  A3: { n: 3, set: "A", name: "Blue Bayou Betty", on: "jersey", text: "You may move any one horse forward 1." },
  A4: { n: 4, set: "A", name: "Pink Lemonade", on: "concession", text: "Gain $1." },
  A5: { n: 5, set: "A", name: "Clover Comet", on: "bought", text: "Place a free $3 bet on any horse." },
  A6: { n: 6, set: "A", name: "Tidal Tuesday", on: "helmet", text: "Also place a free $1 bet on that horse." },
  A7: { n: 7, set: "A", name: "Marmalade Express", on: "scoring", text: "Gain $1 for each helmet you marked." },
  A8: { n: 8, set: "A", name: "Velvet Rumor", on: "roll", die: 8, text: "You may move any one horse backward 2." },
  B1: { n: 1, set: "B", name: "Copper Kettle", on: "scoring", text: "Gain $5 if you hold bets on 4 or more horses." },
  B2: { n: 2, set: "B", name: "Sunday Driver", on: "roll", die: 2, text: "You may mark any one concession circle." },
  B3: { n: 3, set: "B", name: "Paper Tiger", on: "bought", text: "Take the Jersey action for any horse." },
  B4: { n: 4, set: "B", name: "Midnight Snack", on: "concession", text: "Gain $3 for each row or column you complete." },
  B5: { n: 5, set: "B", name: "Gravy Train", on: "bet", text: "You may move the horse you bet on forward 1." },
  B6: { n: 6, set: "B", name: "Second Wind", on: "helmet", text: "Gain $2." },
  B7: { n: 7, set: "B", name: "Loose Change", on: "roll", die: 7, text: "Place a free $2 bet on any horse." },
  B8: { n: 8, set: "B", name: "Dark Horse Dan", on: "jersey", text: "Mark a second X on that card's movement bar." },
};
// What each ability does when its trigger fires. `q` collects the choices it hands the owner.
const RUN = {
  A1: (s, seat) => gain(s, seat, 2, "A1"),
  A3: (s, seat, c, q) => q.push({ k: "move", d: 1, left: 1, done: [], optional: true, src: "A3" }),
  A4: (s, seat) => gain(s, seat, 1, "A4"),
  A5: (s, seat, c, q) => q.push({ k: "freebet", amt: 3, optional: true, src: "A5" }),
  A6: (s, seat, c) => { if (bettable(s, seat, c.n)) freeBet(s, seat, c.n, 1, "A6"); },
  A8: (s, seat, c, q) => q.push({ k: "move", d: -2, left: 1, done: [], optional: true, src: "A8" }),
  B2: (s, seat, c, q) => q.push({ k: "cell", optional: true, src: "B2" }),
  B3: (s, seat, c, q) => q.push({ k: "jersey", optional: true, src: "B3" }),
  B4: (s, seat, c) => { if (c.lines) gain(s, seat, 3 * c.lines, "B4"); },
  B5: (s, seat, c, q) => q.push({ k: "move", d: 1, left: 1, done: [], only: [c.n], optional: true, src: "B5" }),
  B6: (s, seat) => gain(s, seat, 2, "B6"),
  B7: (s, seat, c, q) => q.push({ k: "freebet", amt: 2, optional: true, src: "B7" }),
  B8: (s, seat, c, q) => q.push({ k: "bar", card: c.n, optional: true, src: "B8" }),
};
const AT_SCORING = {
  A7: (p) => p.helmets.filter(Boolean).length,
  B1: (p) => (p.bets.filter((b) => b > 0).length >= 4 ? 5 : 0),
};

const NUMS = [1, 2, 3, 4, 5, 6, 7, 8];
const BOT_NAMES = ["Dot", "Rex", "Mabel", "Gus", "Pearl", "Otis", "Hattie", "Sol"];
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 120) s.events.splice(0, s.events.length - 120); };
function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const newPlayer = (id, name, bot = false) => ({
  id, name, bot, away: false, money: 0, helmets: Array(8).fill(false), jerseys: Array(8).fill(false), bets: Array(8).fill(0),
  grid: Array(16).fill(false), lines: [], bonuses: [], wilds: 0, start: null,
});
const owns = (s, seat, id) => s.cards.some((c, i) => c === id && s.horses[i].owner === seat);

// ---------- what a seat may do ----------
export const pastNoBet = (h) => !h.place && h.pos >= NOBET;
export function bettable(s, seat, n) {
  const h = s.horses[n - 1];
  return !h.place && (h.pos < NOBET || s.players[seat].helmets[n - 1]);
}
export const betCost = (s, seat, amt) => (amt === 3 && owns(s, seat, "A2") ? 2 : amt);
function mainOptions(s, seat, n) {
  const p = s.players[seat], h = s.horses[n - 1];
  return {
    concession: GRID.flatMap((v, i) => (v === n && !p.grid[i] ? [i] : [])),
    helmet: !p.helmets[n - 1], jersey: !p.jerseys[n - 1],
    bet: bettable(s, seat, n) ? [1, 2, 3].filter((a) => p.money >= betCost(s, seat, a)) : [],
    buy: h.owner == null && !h.place && p.money >= COSTS[n - 1],
  };
}
const anyOf = (o) => !!(o.concession.length || o.helmet || o.jersey || o.bet.length || o.buy);
function options(s, seat, it) {
  const p = s.players[seat], live = NUMS.filter((n) => !s.horses[n - 1].place);
  switch (it.k) {
    case "bonus": return BONUSES.filter((b) => !p.bonuses.includes(b.id)).map((b) => b.id);
    case "move": return (it.only ?? live).filter((n) => !s.horses[n - 1].place && !it.done.includes(n));
    case "freebet": return live.filter((n) => bettable(s, seat, n));
    case "helmet": return NUMS.filter((n) => !p.helmets[n - 1]);
    case "jersey": return NUMS.filter((n) => !p.jerseys[n - 1]);
    case "bar": return NUMS.filter((n) => !s.horses[it.card - 1].bar[n - 1]);
    case "horse": return live.filter((n) => s.horses[n - 1].owner == null);
    case "cell": return GRID.flatMap((v, i) => (p.grid[i] ? [] : [i]));
    default: return [];
  }
}
// The one thing `seat` can do right now: roll, answer the choice at the head of the queue, or take the turn's action.
export function legal(s, seat) {
  if (s.phase !== "play" || seat < 0) return null;
  if (s.step === "roll") return s.active === seat ? { roll: true } : null;
  if (s.turn !== seat) return null;
  if (s.pending.length) return { pending: { ...s.pending[0], options: options(s, seat, s.pending[0]) } };
  const p = s.players[seat], rolled = s.roll.h, acts = { [rolled]: mainOptions(s, seat, rolled) };
  const canRolled = anyOf(acts[rolled]);
  let canWild = false;
  if (p.wilds < WILDS) for (const n of NUMS) if (n !== rolled) { acts[n] = mainOptions(s, seat, n); canWild ||= anyOf(acts[n]); }
  return { main: { rolled, acts, wild: canWild, unwild: !canRolled && p.wilds > 0, pass: !canRolled && !canWild && p.wilds === 0 } };
}
export const waitingSeat = (s) => (s.phase !== "play" ? -1 : s.step === "roll" ? s.active : s.turn);
export const waitingOn = (s) => s.players[waitingSeat(s)]?.id ?? null;
export const botToMove = (s) => { const p = s.players[waitingSeat(s)]; return !!p && (p.bot || p.away); };

// ---------- effects ----------
function gain(s, seat, amt, why) { const p = s.players[seat]; p.money += amt; ev(s, { t: "gain", by: seat, amt, why, money: p.money }); }
function freeBet(s, seat, n, amt, why) { const p = s.players[seat]; p.bets[n - 1] += amt; ev(s, { t: "bet", by: seat, n, amt, free: true, why, total: p.bets[n - 1], money: p.money }); }
// Only the dice and the secondary movement bar carry a horse over the line, and only three horses finish.
// Anything else stops on the last space. Nothing moves behind the start.
function moveHorse(s, n, d, why, by = null) {
  const h = s.horses[n - 1];
  if (h.place) return;
  const from = h.pos;
  let to = Math.max(0, from + d);
  if (to >= TRACK) {
    if ((why === "die" || why === "bar") && s.finish.length < 3) {
      h.pos = TRACK; s.finish.push(n); h.place = s.finish.length;
      ev(s, { t: "move", n, from, to: TRACK, d, why, by });
      ev(s, { t: "finish", n, place: h.place });
      return;
    }
    to = TRACK - 1;
  }
  h.pos = to;
  ev(s, { t: "move", n, from, to, d, why, by });
}
function trigger(s, seat, on, ctx, q) {
  s.horses.forEach((h, i) => {
    const id = s.cards[i], c = CARDS[id];
    if (h.owner !== seat || c.on !== on || !RUN[id]) return;
    if (on === "roll" && c.die !== s.roll.h) return;
    if (on === "bought" && ctx.n !== i + 1) return;
    ev(s, { t: "ability", by: seat, card: id, n: i + 1 });
    RUN[id](s, seat, ctx, q);
  });
}
function markCell(s, seat, cell, q) {
  const p = s.players[seat];
  p.grid[cell] = true;
  ev(s, { t: "cell", by: seat, cell, n: GRID[cell] });
  let lines = 0;
  for (const [id, cells] of Object.entries(LINES)) {
    if (p.lines.includes(id) || !cells.every((i) => p.grid[i])) continue;
    p.lines.push(id); lines++;
    ev(s, { t: "line", by: seat, line: id });
    q.push({ k: "bonus" });
  }
  return lines;
}
function doHelmet(s, seat, n, q) {
  s.players[seat].helmets[n - 1] = true;
  ev(s, { t: "helmet", by: seat, n });
  trigger(s, seat, "helmet", { n }, q);
}
function doJersey(s, seat, n, q) {
  s.players[seat].jerseys[n - 1] = true;
  ev(s, { t: "jersey", by: seat, n });
  q.push({ k: "bar", card: n });
  trigger(s, seat, "jersey", { n }, q);
}
function takeHorse(s, seat, n, cost, q) {
  const p = s.players[seat];
  p.money -= cost; s.horses[n - 1].owner = seat;
  ev(s, { t: "own", by: seat, n, cost, money: p.money });
  trigger(s, seat, "bought", { n }, q);
}

// ---------- round flow ----------
function startTurn(s) {
  s.acted = false; s.pending = [];
  ev(s, { t: "turn", seat: s.turn });
  const q = [];
  trigger(s, s.turn, "roll", {}, q);
  s.pending.push(...q);
  settle(s);
}
// Drops choices that have nothing to choose from, then moves on once the turn's action and its choices are done.
function settle(s) {
  while (s.pending.length && !options(s, s.turn, s.pending[0]).length) s.pending.shift();
  if (s.pending.length || !s.acted) return;
  const n = s.players.length;
  if (++s.count < n) { s.turn = (s.turn + 1) % n; return startTurn(s); }
  if (s.finish.length >= 3) return finish(s);
  s.active = (s.active + 1) % n; s.round++; s.step = "roll"; s.turn = s.active;
  ev(s, { t: "round", round: s.round, active: s.active });
}
function roll(s, rng) {
  const h = 1 + Math.floor(rng() * 8), m = 1 + Math.floor(rng() * 3);
  s.roll = { h, m };
  ev(s, { t: "roll", by: s.active, h, m, round: s.round });
  moveHorse(s, h, m, "die");
  s.horses[h - 1].bar.forEach((x, j) => { if (x) moveHorse(s, j + 1, 1, "bar"); });
  s.step = "act"; s.turn = s.active; s.count = 0;
  startTurn(s);
}
function mainAction(s, seat, a) {
  const p = s.players[seat], rolled = s.roll.h, kind = a.kind, q = [];
  if (s.acted) fail("You have already taken your action.");
  if (kind === "unwild") {
    if (!p.wilds) fail("You have no marked wild to erase.");
    if (anyOf(mainOptions(s, seat, rolled))) fail("You can only erase a wild when the rolled number gives you no action.");
    p.wilds--;
    ev(s, { t: "unwild", by: seat, wilds: p.wilds });
  } else if (kind === "pass") {
    if (!legal(s, seat).main.pass) fail("You still have an action you can take.");
    ev(s, { t: "pass", by: seat });
  } else {
    const n = a.wild ? Number(a.n) : rolled;
    if (!NUMS.includes(n)) fail("Pick a horse number.");
    if (a.wild) {
      if (p.wilds >= WILDS) fail("All three of your wild numbers are marked.");
      if (n === rolled) fail("A wild is for a number other than the one rolled.");
    }
    const o = mainOptions(s, seat, n), h = s.horses[n - 1];
    const amt = Number(a.amt), cell = a.cell == null ? (o.concession.length === 1 ? o.concession[0] : -1) : Number(a.cell);
    switch (kind) {
      case "concession": if (!o.concession.length) fail(`No open ${n} circle on your concession grid.`); if (!o.concession.includes(cell)) fail("Pick which circle to mark."); break;
      case "helmet": if (!o.helmet) fail(`You already have helmet ${n}.`); break;
      case "jersey": if (!o.jersey) fail(`You already have jersey ${n}.`); break;
      case "bet":
        if (![1, 2, 3].includes(amt)) fail("Bet $1, $2 or $3.");
        if (h.place) fail("That horse has finished.");
        if (!bettable(s, seat, n)) fail("That horse is past the No Bet line and you have no helmet for it.");
        if (!o.bet.includes(amt)) fail("You cannot afford that bet.");
        break;
      case "buy":
        if (h.owner != null) fail("That horse is already owned.");
        if (h.place) fail("That horse has finished.");
        if (!o.buy) fail("You cannot afford that horse.");
        break;
      default: fail("Unknown action.");
    }
    if (a.wild) { p.wilds++; ev(s, { t: "wild", by: seat, n, wilds: p.wilds }); }
    if (kind === "concession") { const lines = markCell(s, seat, cell, q); trigger(s, seat, "concession", { n, lines }, q); }
    else if (kind === "helmet") doHelmet(s, seat, n, q);
    else if (kind === "jersey") doJersey(s, seat, n, q);
    else if (kind === "bet") {
      const cost = betCost(s, seat, amt);
      p.money -= cost; p.bets[n - 1] += amt;
      if (cost < amt) ev(s, { t: "ability", by: seat, card: "A2", n: 2 });
      ev(s, { t: "bet", by: seat, n, amt, cost, total: p.bets[n - 1], money: p.money });
      trigger(s, seat, "bet", { n, amt }, q);
    } else takeHorse(s, seat, n, COSTS[n - 1], q);
  }
  s.acted = true;
  s.pending.push(...q);
  settle(s);
}
function choose(s, seat, a) {
  const it = s.pending[0], p = s.players[seat];
  if (!it) fail("There is nothing to choose.");
  const q = [];
  if (a.skip) {
    if (!it.optional) fail("This choice is not optional.");
    s.pending.shift();
    ev(s, { t: "skip", by: seat });
    return settle(s);
  }
  const v = it.k === "bonus" ? String(a.value) : Number(a.value);
  if (!options(s, seat, it).includes(v)) fail("That is not one of the choices.");
  const why = it.src ?? "bonus";
  let done = true;
  switch (it.k) {
    case "bonus": {
      const b = BONUSES.find((x) => x.id === v);
      p.bonuses.push(v);
      ev(s, { t: "bonus", by: seat, id: v });
      if (b.kind === "cash") gain(s, seat, 7, "bonus");
      else if (b.kind === "move") q.push({ k: "move", d: b.d, left: b.count, done: [], src: v });
      else if (b.kind === "freebet") q.push({ k: "freebet", amt: 3, src: v });
      else q.push({ k: b.kind, src: v });
      break;
    }
    case "move": moveHorse(s, v, it.d, "effect", seat); it.done.push(v); done = --it.left === 0; break;
    case "freebet": freeBet(s, seat, v, it.amt, why); break;
    case "helmet": doHelmet(s, seat, v, q); break;
    case "jersey": doJersey(s, seat, v, q); break;
    case "bar": s.horses[it.card - 1].bar[v - 1] = true; ev(s, { t: "bar", by: seat, card: it.card, n: v }); break;
    case "horse": takeHorse(s, seat, v, 0, q); break;
    case "cell": markCell(s, seat, v, q); break;
  }
  // New choices go ahead of the ones already waiting, so a bonus finishes before the next bonus is picked.
  s.pending.splice(0, done ? 1 : 0, ...q);
  settle(s);
}

// ---------- scoring ----------
export function scoreSeat(s, seat) {
  const p = s.players[seat];
  let purse = 0, bets = 0, bonus = 0;
  const lines = [];
  s.horses.forEach((h, i) => {
    if (h.owner === seat && h.place) purse += PURSE[h.place - 1];
    if (p.bets[i]) {
      const mult = h.place ? ODDS[i][h.place - 1] : h.pos >= NOBET ? 1 : 0;
      bets += p.bets[i] * mult;
      lines.push({ n: i + 1, bet: p.bets[i], mult });
    }
    const f = AT_SCORING[s.cards[i]];
    if (f && h.owner === seat) bonus += f(p);
  });
  const sets = 5 * NUMS.filter((n) => p.helmets[n - 1] && p.jerseys[n - 1]).length;
  return { seat, purse, bets, sets, money: p.money, bonus, total: purse + bets + sets + p.money + bonus, lines };
}
function finish(s) {
  s.phase = "over"; s.pending = [];
  const rows = s.players.map((_, i) => scoreSeat(s, i)), best = Math.max(...rows.map((r) => r.total));
  s.result = { rows, winners: rows.filter((r) => r.total === best).map((r) => r.seat), finish: [...s.finish] };
  ev(s, { t: "over", winners: s.result.winners });
}

// ---------- rooms ----------
export function createRoom(code, name, id) {
  return {
    code, host: id, phase: "lobby", players: [newPlayer(id, name)], options: { set: "A", quickBots: false },
    cards: [], horses: [], finish: [], active: 0, round: 0, step: "roll", roll: null, turn: 0, count: 0, acted: false, pending: [],
    starter: null, games: 0, result: null, seq: 0, events: [],
  };
}
export function join(s, name, id) {
  if (s.phase === "play") fail("A race is running. Join between races.");
  if (s.players.length >= MAX_PLAYERS) fail(`The table is full (${MAX_PLAYERS} players).`);
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  s.players.push(newPlayer(id, name));
}
function start(s, rng) {
  const n = s.players.length;
  if (n < MIN_PLAYERS) fail(`Long Shot needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players. Add a bot to play alone.`);
  s.cards = NUMS.map((k) => (s.options.set === "mix" ? (rng() < 0.5 ? "A" : "B") : s.options.set) + k);
  s.horses = NUMS.map((k) => ({ pos: 0, place: null, owner: null, bar: NUMS.map((j) => BARS[k - 1].includes(j)) }));
  const deal = shuffle(START_CARDS.map((_, i) => i), rng);
  s.players.forEach((p, i) => {
    const c = START_CARDS[deal[i]];
    Object.assign(p, { ...newPlayer(p.id, p.name, p.bot), away: p.away, money: START_MONEY, start: deal[i] });
    for (const cell of c.cells) p.grid[cell] = true;
    for (const [h, amt] of c.bets) p.bets[h - 1] = amt;
  });
  // The rulebook starts with whoever last made a bet. Online the first race picks at random and each rematch moves one seat left.
  s.starter = s.starter == null ? Math.floor(rng() * n) : (s.starter + 1) % n;
  Object.assign(s, { finish: [], active: s.starter, turn: s.starter, round: 1, step: "roll", roll: null, count: 0, acted: false, pending: [], phase: "play", result: null });
  s.games++;
  ev(s, { t: "start", active: s.active });
}

export function act(s, id, a, rng = Math.random) {
  const seat = s.players.findIndex((p) => p.id === id), p = s.players[seat];
  if (!p) fail("You are not at this table.");
  const host = s.host === id, playing = s.phase === "play";
  switch (a?.type) {
    case "start":
      if (!host) fail("Only the host can start.");
      if (playing) fail("A race is already running.");
      return start(s, rng);
    case "options":
      if (!host) fail("Only the host can change options.");
      if (playing) fail("Options are fixed during a race.");
      if (a.set != null) { if (!["A", "B", "mix"].includes(a.set)) fail("Unknown horse set."); s.options.set = a.set; }
      if (a.quickBots != null) s.options.quickBots = !!a.quickBots;
      return;
    case "addBot": {
      if (!host) fail("Only the host can add bots.");
      if (playing) fail("Add bots between races.");
      if (s.players.length >= MAX_PLAYERS) fail(`The table is full (${MAX_PLAYERS} players).`);
      const name = BOT_NAMES.find((b) => !s.players.some((x) => x.name.toLowerCase() === b.toLowerCase())) ?? `Bot ${s.players.length + 1}`;
      s.players.push(newPlayer("bot-" + Math.floor(rng() * 1e12).toString(36) + s.seq + s.players.length, name, true));
      return;
    }
    case "kick": {
      if (!host) fail("Only the host can remove players.");
      if (playing) fail("Players can only be removed between races.");
      if (!Number.isInteger(a.seat) || !s.players[a.seat] || a.seat === seat) fail("Pick another player to remove.");
      s.players.splice(a.seat, 1);
      s.starter = null;
      if (s.phase === "over") { s.phase = "lobby"; s.result = null; }
      return;
    }
    // The host can hand an absent player's seat to a bot. The seat is theirs again the moment they come back.
    case "away": {
      if (!host) fail("Only the host can do that.");
      const t = Number.isInteger(a.seat) ? s.players[a.seat] : null;
      if (!t || t.bot || a.seat === seat) fail("Pick an absent player.");
      t.away = !!a.on;
      return;
    }
    case "roll":
      if (!playing) fail("No race is running.");
      if (s.step !== "roll") fail("The dice have been rolled.");
      if (seat !== s.active) fail("It is not your roll.");
      return roll(s, rng);
    case "act":
    case "choose":
      if (!playing) fail("No race is running.");
      if (s.step !== "act" || seat !== s.turn) fail("It is not your turn.");
      if (a.type === "choose") return choose(s, seat, a);
      if (s.pending.length) fail("Finish your current choice first.");
      return mainAction(s, seat, a);
    default:
      fail("Unknown action.");
  }
}

export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), actor = waitingSeat(s);
  return {
    code: s.code, phase: s.phase, you, isHost: s.host === id, options: s.options, games: s.games,
    rules: { TRACK, NOBET, PURSE, ODDS, COSTS, GRID, LINES, BONUSES, WILDS },
    cards: s.cards, deck: s.cards.map((c) => CARDS[c]),
    horses: s.horses, finish: s.finish, active: s.active, round: s.round, step: s.step, roll: s.roll, turn: s.turn,
    pending: s.pending, waiting: actor, legal: you >= 0 && you === actor ? legal(s, you) : null,
    result: s.result, seq: s.seq, events: s.events,
    players: s.players.map((p) => ({
      name: p.name, bot: p.bot, away: p.away, online: p.bot || online.includes(p.id), host: p.id === s.host,
      money: p.money, helmets: p.helmets, jerseys: p.jerseys, bets: p.bets, grid: p.grid, lines: p.lines, bonuses: p.bonuses, wilds: p.wilds, start: p.start,
    })),
  };
}

// ---------- bots ----------
// How fast a horse travels: its own die face plus every card bar it is marked on.
const speed = (s, n) => 2 + s.horses.reduce((t, h) => t + (h.bar[n - 1] ? 1 : 0), 0);
// Chance of a top-three finish, from where the horse stands among those still running.
function chance(s, n) {
  const h = s.horses[n - 1];
  if (h.place) return 1;
  const val = (k) => s.horses[k - 1].pos + 1.6 * speed(s, k);
  const rank = NUMS.filter((k) => !s.horses[k - 1].place && val(k) > val(n)).length, slots = 3 - s.finish.length;
  return slots <= 0 ? 0 : rank < slots ? 0.72 : rank < slots + 2 ? 0.3 : 0.08;
}
// What a top-three finish by horse n is worth to this seat.
const stake = (s, seat, n) => s.players[seat].bets[n - 1] * ODDS[n - 1][1] + (s.horses[n - 1].owner === seat ? 25 : 0);
const best = (list, f) => list.reduce((a, b) => (f(b) > f(a) ? b : a), list[0]);
function botChoice(s, seat, it, rng) {
  const p = s.players[seat], o = it.options, noise = () => rng() * 0.5;
  const want = (n) => stake(s, seat, n) * (0.4 + chance(s, n)) + noise();
  switch (it.k) {
    case "bonus": {
      const unowned = NUMS.some((n) => s.horses[n - 1].owner == null && !s.horses[n - 1].place);
      const order = ["horse", "cash1", "cash2", "cash3", "freebet", "fwd3", "fwd22", "jersey", "helmet", "back3", "back22"];
      return order.find((id) => o.includes(id) && (id !== "horse" || unowned)) ?? o[0];
    }
    case "move": {
      if (it.d > 0) {
        const n = best(o, (k) => want(k) - (s.horses[k - 1].pos >= TRACK - 1 ? 99 : 0));
        return it.optional && stake(s, seat, n) === 0 ? null : n;
      }
      const n = best(o, (k) => s.horses[k - 1].pos * 0.4 - stake(s, seat, k) * 2 - (s.horses[k - 1].pos === 0 ? 50 : 0) + noise());
      return it.optional && stake(s, seat, n) > 0 ? null : n;
    }
    case "freebet": return best(o, (n) => chance(s, n) * ODDS[n - 1][1] + (s.horses[n - 1].pos >= NOBET - 3 ? 1 : 0) + noise());
    case "helmet": return best(o, (n) => (p.jerseys[n - 1] ? 3 : 0) + (p.bets[n - 1] ? 0.5 : 0) + noise());
    case "jersey": return best(o, (n) => (p.helmets[n - 1] ? 3 : 0) + stake(s, seat, n) * 0.05 + noise());
    case "bar": return best(o, (n) => (s.horses[n - 1].place ? -5 : 0) + want(n));
    case "horse": return best(o, (n) => chance(s, n) * 30 + s.horses[n - 1].pos + noise());
    case "cell": return best(o, (i) => cellValue(p, i) + noise());
    default: return o[0];
  }
}
function cellValue(p, i) {
  let v = 0;
  for (const cells of Object.values(LINES)) if (cells.includes(i)) { const k = cells.filter((c) => p.grid[c]).length; v += k === 3 ? 4 : k * 0.5; }
  return v;
}
// Picks a move for `seat` from `legal`, so it works on the state and on that seat's view alike.
export function botMove(s, seat, rng = Math.random) {
  const L = legal(s, seat);
  if (!L) return null;
  if (L.roll) return { type: "roll" };
  if (L.pending) {
    const v = botChoice(s, seat, L.pending, rng);
    return v == null ? { type: "choose", skip: true } : { type: "choose", value: v };
  }
  const { rolled, acts, unwild, pass } = L.main, p = s.players[seat], all = [];
  for (const [key, o] of Object.entries(acts)) {
    const n = Number(key), h = s.horses[n - 1], wild = n !== rolled, ch = chance(s, n);
    const add = (c, score) => all.push({ ...c, n, wild, score: score - (wild ? 1.8 : 0) + rng() * 0.7 });
    for (const cell of o.concession) add({ kind: "concession", cell }, 1.2 + cellValue(p, cell) * 0.6);
    if (o.helmet) add({ kind: "helmet" }, 0.8 + (p.jerseys[n - 1] ? 1.5 : 0) + (!h.place && h.pos >= NOBET - 4 && ch > 0.2 ? 0.6 : 0));
    if (o.jersey) add({ kind: "jersey" }, 0.9 + (p.helmets[n - 1] ? 1.5 : 0));
    if (o.bet.length) {
      const amt = o.bet.at(-1), ret = ch * ODDS[n - 1][1] + (1 - ch) * (h.pos >= NOBET - 3 ? 0.7 : 0.15);
      add({ kind: "bet", amt }, (ret - 1) * amt * 0.45 + 0.4);
    }
    if (o.buy) add({ kind: "buy" }, (ch * 30 - COSTS[n - 1]) / 3 + 1);
  }
  if (!all.length) return { type: "act", kind: unwild ? "unwild" : "pass" };
  const c = best(all, (x) => x.score);
  // A wild is only worth marking for a clearly better action; otherwise a stuck bot gets its wild back.
  if (unwild && c.score < 0.4) return { type: "act", kind: "unwild" };
  const { score, ...a } = c;
  return { type: "act", ...a };
}
