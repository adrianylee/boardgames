// Long Shot: The Dice Game: rules engine. Pure; randomness comes in as `rng` so tests can fix the dice.
// Every function here also runs on a seat's `view`, which carries the same public fields as the state,
// so the test bots and the server bots share `legal` and `botMove`.
// The horse cards and track events are data in ../public/horses.js, which the browser reads too.
import { SETS, CARDS as CARD_LIST, EVENTS, BARS, COSTS, ODDS } from "../public/horses.js";
export { SETS, EVENTS, BARS, COSTS, ODDS };
const fail = (m) => { throw Error(m); };

export const TRACK = 20, NOBET = 15, START_MONEY = 12, MIN_PLAYERS = 2, MAX_PLAYERS = 8, WILDS = 3;
export const PURSE = [35, 25, 15];
export const CARDS = Object.fromEntries(CARD_LIST.map((c) => [c.id, c]));
export const SET_CHOICES = ["random", "mix", ...SETS.map((x) => x.id)];
export const EVENT_CHOICES = ["off", "random", ...EVENTS.map((x) => x.id)];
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
// The kinds of action a horse number can offer. `legal` lists each as cells, amounts, horses or a yes/no.
const ACTION_KEYS = ["concession", "helmet", "jersey", "bet", "buy", "erase", "jerseyAlt", "unbar", "betBelow", "scoop"];

const NUMS = [1, 2, 3, 4, 5, 6, 7, 8];
const BOT_NAMES = ["Dot", "Rex", "Mabel", "Gus", "Pearl", "Otis", "Hattie", "Sol"];
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 120) s.events.splice(0, s.events.length - 120); };
function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const newPlayer = (id, name, bot = false) => ({
  id, name, bot, away: false, money: 0, helmets: Array(8).fill(false), jerseys: Array(8).fill(false), bets: Array(8).fill(0),
  grid: Array(16).fill(false), lines: [], bonuses: [], wilds: 0, start: null, circled: Array(8).fill(false), lucky: null, luckyPot: 0,
});

// ---------- reading the table ----------
const cardAt = (s, n) => CARDS[s.cards[n - 1]];
// A horse's ability only exists while somebody owns the horse, and only for that owner.
const ownerOf = (s, name) => { const i = s.horses.findIndex((h, k) => h.owner != null && cardAt(s, k + 1).name === name); return i < 0 ? null : { seat: s.horses[i].owner, n: i + 1, id: s.cards[i] }; };
const has = (s, seat, name) => s.horses.some((h, i) => h.owner === seat && CARDS[s.cards[i]].name === name);
const ownedBy = (s, seat) => NUMS.filter((n) => s.horses[n - 1].owner === seat);
const running = (s) => NUMS.filter((n) => !s.horses[n - 1].place);
// Last place and the lead are judged among the horses still running, as the rulebook defines them.
export const isLast = (s, n) => !s.horses[n - 1].place && s.horses[n - 1].pos === Math.min(...running(s).map((k) => s.horses[k - 1].pos));
export const isLead = (s, n) => !s.horses[n - 1].place && s.horses[n - 1].pos === Math.max(...running(s).map((k) => s.horses[k - 1].pos));
export const pastNoBet = (h) => !h.place && h.pos >= NOBET;
export function bettable(s, seat, n) {
  const h = s.horses[n - 1];
  return !h.place && (h.pos < NOBET || s.players[seat].helmets[n - 1]);
}
// The number this seat is acting on: the die, or the number a wild changed it to.
const rolledN = (s) => s.actN ?? s.roll.h;
export const betCost = (s, seat, n, amt) => (has(s, seat, "Early Bird Special") && !s.players[seat].bets[n - 1] ? 0 : amt);
const betAmounts = (s, seat, n) => (bettable(s, seat, n) ? [1, 2, 3].filter((a) => s.players[seat].money >= betCost(s, seat, n, a)) : []);
// What buying horse n costs this seat. Tollbooth Tina's owner is paid first when it would be the buyer's second horse.
export function price(s, seat, n, half = false) {
  const cost = cardAt(s, n).cost / (half ? 2 : 1), tina = ownerOf(s, "Tollbooth Tina");
  const toll = tina && tina.seat !== seat && ownedBy(s, seat).length === 1 ? 2 : 0;
  return { cost, toll, to: toll ? tina.seat : null };
}
const canBuy = (s, seat, n, half = false) => { const h = s.horses[n - 1], pr = price(s, seat, n, half); return h.owner == null && !h.place && s.players[seat].money >= pr.cost + pr.toll; };
const scoopTargets = (s, seat, not, done = []) => running(s).filter((n) => n !== not && !done.includes(n) && bettable(s, seat, n) && s.players[seat].money >= betCost(s, seat, n, 1));
function canScoop(s, seat, n) {
  const costs = scoopTargets(s, seat, n).map((k) => betCost(s, seat, k, 1)).sort((a, b) => a - b);
  return costs.length >= 2 && costs[0] + costs[1] <= s.players[seat].money;
}
function mainOptions(s, seat, n) {
  const p = s.players[seat], near = has(s, seat, "Scatter Shot") ? [n - 1, n, n + 1] : [n];
  const o = {
    concession: GRID.flatMap((v, i) => (near.includes(v) && !p.grid[i] ? [i] : [])),
    helmet: !p.helmets[n - 1], jersey: !p.jerseys[n - 1],
    bet: betAmounts(s, seat, n), buy: canBuy(s, seat, n), price: price(s, seat, n),
  };
  if (has(s, seat, "Lemonade Stan")) o.erase = GRID.flatMap((v, i) => (v === n && p.grid[i] ? [i] : []));
  if (has(s, seat, "Dirty Laundry")) o.jerseyAlt = NUMS.filter((k) => k !== n && p.bets[k - 1] > 0 && !p.jerseys[k - 1]);
  if (has(s, seat, "Into Thin Air")) o.unbar = NUMS.filter((k) => s.horses[n - 1].bar[k - 1]);
  if (has(s, seat, "Bettor Butter") && n > 1) o.betBelow = betAmounts(s, seat, n - 1);
  if (has(s, seat, "Triple Scoop")) o.scoop = canScoop(s, seat, n);
  return o;
}
export const anyOf = (o) => !!o && ACTION_KEYS.some((k) => (Array.isArray(o[k]) ? o[k].length : o[k]));
function menuOptions(s, seat, it) {
  const p = s.players[seat];
  if (it.id === "miracle") return [p.grid.includes(false) && "cell", p.helmets.includes(false) && "helmet", p.jerseys.includes(false) && "jersey"].filter(Boolean);
  if (it.id === "rain") return ["even", "odd"];
  return ["cash", "circle"];
}
function options(s, seat, it) {
  const p = s.players[seat], live = running(s);
  switch (it.k) {
    case "bonus": return BONUSES.filter((b) => !p.bonuses.includes(b.id)).map((b) => b.id);
    case "move": return live.filter((n) => !it.done.includes(n) && (!it.only || it.only.includes(n)) && (!it.notLead || !isLead(s, n)));
    case "freebet": return live.filter((n) => bettable(s, seat, n));
    case "helmet": return NUMS.filter((n) => !p.helmets[n - 1]);
    case "jersey": case "mark": return NUMS.filter((n) => !p.jerseys[n - 1]);
    case "bar": return NUMS.filter((n) => !s.horses[it.card - 1].bar[n - 1]);
    case "horse": return live.filter((n) => s.horses[n - 1].owner == null);
    case "cell": return GRID.flatMap((v, i) => (p.grid[i] ? [] : [i]));
    case "menu": return menuOptions(s, seat, it);
    case "paybet": return bettable(s, seat, it.n) ? [1, 2, 3].filter((a) => a <= it.max && a <= p.money) : [];
    case "buyhalf": return live.filter((n) => canBuy(s, seat, n, true));
    case "unbonus": return [...p.bonuses];
    case "unbet": return NUMS.filter((n) => p.bets[n - 1] > 0);
    case "scoop": return scoopTargets(s, seat, it.not, it.done);
    default: return [];
  }
}
// What `seat` can do right now: set up a track event, roll, answer the choice at the head of the queue, or take
// the turn's action.
export function legal(s, seat) {
  if (s.phase !== "play" || seat < 0) return null;
  if (s.step === "setup") {
    if (s.setup.k === "mud") return s.active === seat ? { setup: { k: "mud", options: Array.from({ length: NOBET - 3 }, (_, i) => i + 3) } } : null;
    return s.setup.todo.includes(seat) ? { setup: { k: "lucky", options: NUMS } } : null;
  }
  if (s.step === "roll") return s.active === seat ? { roll: true } : null;
  if (s.turn !== seat) return null;
  if (s.pending.length) return { pending: { ...s.pending[0], options: options(s, seat, s.pending[0]) } };
  const p = s.players[seat], rolled = s.roll.h, acts = { [rolled]: mainOptions(s, seat, rolled) };
  const canRolled = anyOf(acts[rolled]);
  let canWild = false;
  if (p.wilds < WILDS) for (const n of NUMS) if (n !== rolled) { acts[n] = mainOptions(s, seat, n); canWild ||= anyOf(acts[n]); }
  // Alternate actions stand apart from the rolled number: Kick the Tires sells the horse back, the bank pays the movement die.
  const tires = ownerOf(s, "Kick the Tires"), sell = tires?.seat === seat && !s.finish.length ? tires.n : null, bank = s.event === "bank" ? s.roll.m : null;
  return { main: { rolled, acts, wild: canWild, unwild: !canRolled && p.wilds > 0, pass: !canRolled && !canWild && p.wilds === 0 && sell == null && bank == null, sell, bank } };
}
export function waitingSeat(s) {
  if (s.phase !== "play") return -1;
  if (s.step === "setup" && s.setup.k === "lucky") return s.setup.todo.find((i) => s.players[i].bot || s.players[i].away) ?? s.setup.todo[0];
  return s.step === "act" ? s.turn : s.active;
}
export const waitingOn = (s) => s.players[waitingSeat(s)]?.id ?? null;
export const botToMove = (s) => { const p = s.players[waitingSeat(s)]; return !!p && (p.bot || p.away); };

// ---------- effects ----------
function gain(s, seat, amt, why) { const p = s.players[seat]; p.money += amt; ev(s, { t: "gain", by: seat, amt, why, money: p.money }); }
// Money never goes below zero: a player loses what they have.
function lose(s, seat, amt, why) { const p = s.players[seat], d = Math.min(amt, p.money); p.money -= d; if (d) ev(s, { t: "lose", by: seat, amt: d, why, money: p.money }); return d; }
function freeBet(s, seat, n, amt, why) { const p = s.players[seat]; p.bets[n - 1] += amt; ev(s, { t: "bet", by: seat, n, amt, free: true, why, total: p.bets[n - 1], money: p.money }); }
function paidBet(s, seat, n, amt, cost) { const p = s.players[seat]; p.money -= cost; p.bets[n - 1] += amt; ev(s, { t: "bet", by: seat, n, amt, cost, total: p.bets[n - 1], money: p.money }); }
const ability = (s, name) => { const o = ownerOf(s, name); ev(s, { t: "ability", by: o.seat, card: o.id, n: o.n }); };
function eraseWild(s, seat, k = 1) { const p = s.players[seat]; p.wilds = Math.max(0, p.wilds - k); ev(s, { t: "unwild", by: seat, wilds: p.wilds, free: true }); }
// Only the dice and the secondary movement bar carry a horse over the line, and only three horses finish.
// Anything a player moves stops on the last space. Nothing moves behind the start.
// Track events bend this: a horse stops in the mud pit it would pass, and on a narrow track it keeps going while
// the space it lands on already holds two others, over the line if need be.
function moveHorse(s, n, d, why, by = null) {
  const h = s.horses[n - 1];
  if (h.place || !d) return;
  const from = h.pos, dir = Math.sign(d);
  let to = Math.max(0, from + d), note = null, home = false;
  if (s.mud != null && (from - s.mud) * (to - s.mud) < 0) { to = s.mud; note = "mud"; }
  if (to >= TRACK) { if ((why === "die" || why === "bar") && s.finish.length < 3) home = true; else to = TRACK - 1; }
  if (s.event === "narrow" && !home && to !== from) {
    // The start box holds the whole field, so it never counts as crowded.
    const crowded = (sp) => sp > 0 && s.horses.filter((x, i) => i !== n - 1 && !x.place && x.pos === sp).length >= 2;
    while (crowded(to)) {
      if (to + dir >= TRACK) { if (s.finish.length < 3) { home = true; note = "narrow"; } break; }
      to += dir; note = "narrow";
    }
  }
  if (home) {
    h.pos = TRACK; s.finish.push(n); h.place = s.finish.length;
    ev(s, { t: "move", n, from, to: TRACK, d, why, by, note });
    ev(s, { t: "finish", n, place: h.place });
    return;
  }
  h.pos = to;
  ev(s, { t: "move", n, from, to, d, why, by, note });
}

// ---------- horse abilities ----------
// One entry per card name (a few cards are printed in two sets). Each hook names the moment it fires at:
//   roll     the start of the owner's turn when the horse die shows the card's `die`
//   concession, helmet, jersey, bet   after the owner takes that action; ctx.n is the horse it was taken on
//   line     the owner completes a concession row (ctx.row) or column
//   set      the owner completes a helmet + jersey pair on horse ctx.n
//   bought   the owner has just taken this very horse (ctx.via is "bonus" for the free horse bonus)
// `when` says whether the ability applies, `run` does it and may push choices for the owner onto `q`.
// The rulebook makes every ability optional, so each one that could ever work against its owner is a choice with
// "No thanks" (`push` marks it optional). The ones applied outright can only help: money, free bets, erased wilds,
// costs to other players, and Numbers Game's die, which the buyer chose by buying.
// Abilities that change what an action is (Scatter Shot, Lemonade Stan, Tollbooth Tina and the like) are
// read where that action is offered and resolved, through `has`.
const push = (make) => (s, seat, c, q, me) => q.push({ src: me.id, optional: true, ...make(s, c, me) });
const pay = (amt) => (s, seat, c, q, me) => gain(s, seat, typeof amt === "function" ? amt(s, seat, c) : amt, me.id);
const beforeNoBet = (s, seat, c) => !s.horses[c.n - 1].place && s.horses[c.n - 1].pos < NOBET;
const anyMove = (d, extra = {}) => push(() => ({ k: "move", d, left: 1, done: [], ...extra }));
// Moves the horse the ability names (ctx.n unless `pick` says otherwise).
const moveThis = (d, pick = (s, c) => c.n) => push((s, c, me) => ({ k: "move", d, left: 1, done: [], only: [pick(s, c, me)] }));
const ABILITY = {
  "Chain Reaction": { line: { when: (s, seat, c) => !c.row, run: push(() => ({ k: "cell" })) } },
  "Too Lucky": { roll: { run: pay(2) } },
  "Charley Horse": { line: { when: (s, seat, c) => c.row, run: anyMove(-1) } },
  "Miracle Worker": { bought: { run: push(() => ({ k: "menu", id: "miracle" })) } },
  "Nitro Nellie": { helmet: { when: (s, seat, c, me) => c.n === me.n, run: anyMove(1) } },
  "Row Your Boat": { line: { when: (s, seat, c) => c.row, run: pay(2) } },
  // Free bets only add to what the owner can win, so the even-or-odd choice has no "No thanks".
  "Make It Rain": { bought: { run: push(() => ({ k: "menu", id: "rain", optional: false })) } },
  "Cook the Books": { bet: { when: (s, seat, c) => c.first, run: push(() => ({ k: "freebet", amt: 1 })) } },
  "Mint Condition": { helmet: { run: push((s) => ({ k: "paybet", n: rolledN(s), max: 2 })) } },
  "Penny Saved": { line: { when: (s, seat, c) => !c.row, run: pay(2) } },
  "Double Down": { bet: { when: (s, seat, c) => c.had > 0 && bettable(s, seat, c.n), run: (s, seat, c, q, me) => freeBet(s, seat, c.n, 1, me.id) } },
  "Slow and Steady": { helmet: { when: (s, seat, c) => isLast(s, c.n), run: moveThis(2) } },
  "Kick Start": { jersey: { when: (s, seat, c) => c.action && beforeNoBet(s, seat, { n: rolledN(s) }), run: moveThis(1, (s) => rolledN(s)) } },
  "Mud Lark": { concession: { when: (s, seat, c) => isLast(s, c.n), run: moveThis(1) } },
  "Hold Your Horses": { line: { when: (s, seat, c) => !c.row, run: anyMove(-2) } },
  "Catch Up Kate": { bet: { when: (s, seat, c) => !isLead(s, c.n), run: moveThis(1) } },
  "Cheer Up Buttercup": { bet: { when: (s, seat, c) => c.rolled && isLast(s, c.n), run: moveThis(3) } },
  "Rocket Boots": { helmet: { when: beforeNoBet, run: moveThis(1) } },
  "Polished Spurs": { jersey: { when: beforeNoBet, run: moveThis(1) } },
  "Lucky Horseshoe": { roll: { when: (s, seat) => s.players[seat].wilds > 0, run: (s, seat) => eraseWild(s, seat) } },
  "Muddy Hooves": { roll: { run: anyMove(-1) } },
  "Saddle Up": { helmet: { when: (s, seat, c) => s.players[seat].bets[c.n - 1] > 0, run: pay(2) } },
  "Fair Play": { roll: { run: anyMove(2, { notLead: true }) } },
  "Magic Hate Ball": { roll: { run: (s, seat, c, q, me) => s.players.forEach((_, i) => { if (i !== seat) lose(s, i, 2, me.id); }) } },
  "Numbers Game": { bought: { run: (s, seat) => { s.nextDie = 1; ev(s, { t: "fixdie", by: seat, h: 1 }); } } },
  "Half Off Sale": { bought: { run: push(() => ({ k: "buyhalf" })) } },
  "Loosey Goosey": { bought: { when: (s, seat) => s.players[seat].wilds > 0, run: (s, seat) => eraseWild(s, seat, 2) } },
  "Clip 'n Save": { bought: { run: pay((s, seat) => 2 * ownedBy(s, seat).length) } },
  "Inventory Check": { bought: { run: push(() => ({ k: "mark", left: 2 })) } },
  "Capital Gains": { roll: { run: pay((s, seat) => ownedBy(s, seat).length) } },
  "Favorite Snack": { set: { when: (s, seat) => s.players[seat].bonuses.length > 0, run: push(() => ({ k: "unbonus" })) } },
  "Spur of the Moment": { set: { run: moveThis(2) } },
  "Photo Finish": { helmet: { when: (s, seat, c) => pastNoBet(s.horses[c.n - 1]), run: pay(2) } },
  "Sticky Fingers": { jersey: {
    when: (s, seat, c) => c.action && s.horses[c.n - 1].owner != null && s.horses[c.n - 1].owner !== seat && s.players[s.horses[c.n - 1].owner].money > 0,
    run: (s, seat, c, q, me) => gain(s, seat, lose(s, s.horses[c.n - 1].owner, 2, me.id), me.id),
  } },
  "Product Placement": { set: { when: (s, seat, c) => bettable(s, seat, c.n), run: (s, seat, c, q, me) => freeBet(s, seat, c.n, 3, me.id) } },
  "Out of Alignment": { line: { run: pay(1) } },
  "Five Leaf Clover": { line: { when: (s, seat, c) => c.row && s.players[seat].wilds > 0, run: (s, seat) => eraseWild(s, seat) } },
  "Equestrian Inception": { bought: { when: (s, seat, c) => c.via === "bonus", run: pay(6) } },
  "You Bettor, You Bet": { line: { when: (s, seat) => s.players[seat].bets.some((b) => b > 0), run: push(() => ({ k: "unbet" })) } },
  "Double Crosser": { jersey: { when: (s, seat, c) => c.action, run: push((s, c) => ({ k: "bar", card: c.n })) } },
  "Fancy Hat": { bet: { when: (s, seat, c) => s.players[seat].helmets[c.n - 1], run: pay(1) } },
  "Partner in Crime": { bought: { run: (s, seat, c, q, me) => { moveThis(2)(s, seat, c, q, me); anyMove(2, { done: [me.n] })(s, seat, c, q, me); } } },
};
// What an "at scoring" card pays its owner. `n` is the card's own horse.
const pairs = (p) => NUMS.filter((n) => p.helmets[n - 1] && p.jerseys[n - 1]);
const SCORE = {
  "Better Safe Than Sorry": (s, seat, p) => 2 * p.bets.filter((b) => b > 0).length,
  "Bottom Dollar": (s, seat, p) => s.horses.reduce((t, h, i) => t + (!h.place && h.pos < NOBET ? p.bets[i] : 0), 0),
  "Golden Corral": (s, seat) => (ownedBy(s, seat).length >= 3 ? 10 : 0),
  "Show Me the Money": (s, seat) => (ownedBy(s, seat).some((n) => s.horses[n - 1].place === 3) ? 10 : 0),
  "Marks the Spot": (s, seat, p, n) => s.horses[n - 1].bar.filter(Boolean).length,
  "Lone Ranger": (s, seat, p) => 2 * NUMS.filter((n) => p.helmets[n - 1] !== p.jerseys[n - 1]).length,
  "Bread Line": (s, seat, p) => 3 * ["r0", "r1", "r2", "r3"].filter((id) => LINES[id].every((i) => p.grid[i])).length,
  "Laundry Day": (s, seat, p) => (pairs(p).length ? 0 : 10),
};
function fire(s, seat, hook, ctx, q) {
  s.horses.forEach((h, i) => {
    if (h.owner !== seat) return;
    const c = cardAt(s, i + 1), f = ABILITY[c.name]?.[hook], me = { id: c.id, n: i + 1 };
    if (!f || (hook === "roll" && c.die !== s.roll.h) || (hook === "bought" && ctx.n !== i + 1)) return;
    if (f.when && !f.when(s, seat, ctx, me)) return;
    ev(s, { t: "ability", by: seat, card: c.id, n: i + 1 });
    f.run(s, seat, ctx, q, me);
  });
}
// Cards whose ability is read where an action is offered or resolved, not fired from a hook.
const INLINE = ["Scatter Shot", "Early Bird Special", "Dirty Laundry", "Second Wind", "Donut Dollie", "Lemonade Stan", "Tollbooth Tina", "Kick the Tires",
  "Pie in the Sky", "Dance Card", "Great Appreciation", "Into Thin Air", "Silver Spoon", "Receding Mare Line", "Three Four Five", "Jack Pot", "Bettor Butter", "Triple Scoop"];
export const IMPLEMENTED = new Set([...Object.keys(ABILITY), ...Object.keys(SCORE), ...INLINE]);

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
    fire(s, seat, "line", { id, row: id[0] === "r" }, q);
  }
  return lines;
}
function checkSet(s, seat, n, q) {
  const p = s.players[seat];
  if (!p.helmets[n - 1] || !p.jerseys[n - 1]) return;
  ev(s, { t: "set", by: seat, n });
  fire(s, seat, "set", { n }, q);
  if (s.event === "convention") q.push({ k: "menu", id: "convention", n, src: "convention" });
}
function doHelmet(s, seat, n, q) {
  s.players[seat].helmets[n - 1] = true;
  ev(s, { t: "helmet", by: seat, n });
  fire(s, seat, "helmet", { n }, q);
  checkSet(s, seat, n, q);
}
// The Jersey action marks the jersey, then an X on that horse's card. Inventory Check marks the jersey alone.
function doJersey(s, seat, n, q, action = true) {
  s.players[seat].jerseys[n - 1] = true;
  ev(s, { t: "jersey", by: seat, n });
  if (action) q.push({ k: "bar", card: n });
  fire(s, seat, "jersey", { n, action }, q);
  checkSet(s, seat, n, q);
}
function takeHorse(s, seat, n, cost, q, via = "buy") {
  const p = s.players[seat];
  p.money -= cost; s.horses[n - 1].owner = seat;
  ev(s, { t: "own", by: seat, n, cost, money: p.money });
  fire(s, seat, "bought", { n, via }, q);
}
function buyHorse(s, seat, n, q, half = false) {
  const pr = price(s, seat, n, half), p = s.players[seat];
  if (pr.toll) {
    ability(s, "Tollbooth Tina");
    p.money -= pr.toll; s.players[pr.to].money += pr.toll;
    ev(s, { t: "toll", by: seat, to: pr.to, amt: pr.toll, money: p.money, toMoney: s.players[pr.to].money });
  }
  takeHorse(s, seat, n, pr.cost, q, half ? "half" : "buy");
}

// ---------- round flow ----------
function startTurn(s) {
  s.acted = false; s.pending = []; s.actN = null;
  ev(s, { t: "turn", seat: s.turn });
  const q = [];
  fire(s, s.turn, "roll", {}, q);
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
  // Numbers Game sets the horse die to 1 for one round, so only the movement die is thrown.
  const fixed = s.nextDie; s.nextDie = null;
  const h = fixed ?? 1 + Math.floor(rng() * 8), m = 1 + Math.floor(rng() * 3), hh = s.horses[h - 1];
  s.roll = { h, m };
  ev(s, { t: "roll", by: s.active, h, m, round: s.round, fixed: fixed != null });
  let extra = 0;
  if (isLast(s, h)) {
    if (s.event === "comeback") { extra++; ev(s, { t: "rule", id: "comeback", n: h }); }
    if (hh.owner != null && cardAt(s, h).name === "Second Wind") { extra++; ability(s, "Second Wind"); }
  }
  moveHorse(s, h, m + extra, "die");
  hh.bar.forEach((x, j) => { if (x) moveHorse(s, j + 1, 1, "bar"); });
  // Lucky Number winnings go into a sealed pot paid at scoring, so a seat's money never gives its number away.
  if (s.event === "lucky") s.players.forEach((p, i) => { if (p.lucky === h) { p.luckyPot++; ev(s, { t: "lucky", by: i, pot: p.luckyPot, only: i }); } });
  s.step = "act"; s.turn = s.active; s.count = 0;
  startTurn(s);
}
function setup(s, seat, a) {
  const v = Number(a.value), L = legal(s, seat)?.setup;
  if (!L) fail("There is nothing for you to set up.");
  if (!L.options.includes(v)) fail(L.k === "mud" ? `Put the mud pit on a space from 3 to ${NOBET - 1}.` : "Pick a number from 1 to 8.");
  if (L.k === "mud") { s.mud = v; ev(s, { t: "mud", by: seat, space: v }); }
  else {
    s.players[seat].lucky = v;
    s.setup.todo = s.setup.todo.filter((i) => i !== seat);
    ev(s, { t: "picked", by: seat });
    if (s.setup.todo.length) return;
  }
  s.setup = null; s.step = "roll";
  ev(s, { t: "ready", active: s.active });
}
function mainAction(s, seat, a) {
  const p = s.players[seat], rolled = s.roll.h, kind = a.kind, q = [], L = legal(s, seat).main;
  if (s.acted) fail("You have already taken your action.");
  if (kind === "unwild") {
    if (!p.wilds) fail("You have no marked wild to erase.");
    if (!L.unwild) fail("You can only erase a wild when the rolled number gives you no action.");
    p.wilds--;
    ev(s, { t: "unwild", by: seat, wilds: p.wilds });
  } else if (kind === "pass") {
    if (!L.pass) fail("You still have an action you can take.");
    ev(s, { t: "pass", by: seat });
  } else if (kind === "sell") {
    if (L.sell == null) fail(has(s, seat, "Kick the Tires") ? "A horse has finished, so it cannot be sold back." : "You have no horse you can sell back.");
    ability(s, "Kick the Tires");
    s.horses[L.sell - 1].owner = null; p.money += cardAt(s, L.sell).cost;
    ev(s, { t: "sell", by: seat, n: L.sell, amt: cardAt(s, L.sell).cost, money: p.money });
  } else if (kind === "bank") {
    if (L.bank == null) fail("The bank is not open in this race.");
    ev(s, { t: "rule", id: "bank", by: seat });
    gain(s, seat, L.bank, "bank");
  } else {
    const n = a.wild ? Number(a.n) : rolled;
    if (!NUMS.includes(n)) fail("Pick a horse number.");
    if (a.wild) {
      if (p.wilds >= WILDS) fail("All three of your wild numbers are marked.");
      if (n === rolled) fail("A wild is for a number other than the one rolled.");
    }
    const o = mainOptions(s, seat, n), h = s.horses[n - 1], amt = Number(a.amt);
    const cells = kind === "erase" ? o.erase ?? [] : o.concession, cell = a.cell == null ? (cells.length === 1 ? cells[0] : -1) : Number(a.cell);
    const target = kind === "jersey" && a.target != null ? Number(a.target) : kind === "bet" && a.below ? n - 1 : n, x = Number(a.x);
    switch (kind) {
      case "concession": if (!cells.length) fail(`No open ${n} circle on your concession grid.`); if (!cells.includes(cell)) fail("Pick which circle to mark."); break;
      case "erase": if (!o.erase) fail("You cannot erase a concession mark."); if (!cells.includes(cell)) fail(`Pick one of your marked ${n} circles to erase.`); break;
      case "helmet": if (!o.helmet) fail(`You already have helmet ${n}.`); break;
      case "jersey":
        if (target === n ? !o.jersey : !o.jerseyAlt?.includes(target)) fail(target === n ? `You already have jersey ${n}.` : "You cannot mark that jersey.");
        break;
      case "unbar": if (!o.unbar?.includes(x)) fail("Pick a mark on that horse's card to erase."); break;
      case "bet": {
        const amts = target === n ? o.bet : o.betBelow ?? [], th = s.horses[target - 1];
        if (target !== n && !o.betBelow) fail("You can only bet on the rolled horse.");
        if (![1, 2, 3].includes(amt)) fail("Bet $1, $2 or $3.");
        if (th.place) fail("That horse has finished.");
        if (!bettable(s, seat, target)) fail("That horse is past the No Bet line and you have no helmet for it.");
        if (!amts.includes(amt)) fail("You cannot afford that bet.");
        break;
      }
      case "scoop": if (!o.scoop) fail("You cannot place two $1 bets on other horses."); break;
      case "buy":
        if (h.owner != null) fail("That horse is already owned.");
        if (h.place) fail("That horse has finished.");
        if (!o.buy) fail(o.price.toll ? "You cannot afford that horse and the $2 toll." : "You cannot afford that horse.");
        break;
      default: fail("Unknown action.");
    }
    if (a.wild) { p.wilds++; ev(s, { t: "wild", by: seat, n, wilds: p.wilds }); }
    s.actN = n;
    if (kind === "concession") {
      if (GRID[cell] !== n) ability(s, "Scatter Shot");
      const lines = markCell(s, seat, cell, q);
      fire(s, seat, "concession", { n, lines }, q);
    } else if (kind === "erase") {
      // The lines through an erased circle are open again, so completing one a second time earns another bonus.
      ability(s, "Lemonade Stan");
      p.grid[cell] = false; p.lines = p.lines.filter((id) => !LINES[id].includes(cell));
      ev(s, { t: "uncell", by: seat, cell, n, lines: [...p.lines] });
    } else if (kind === "helmet") doHelmet(s, seat, n, q);
    else if (kind === "jersey") { if (target !== n) ability(s, "Dirty Laundry"); doJersey(s, seat, target, q); }
    else if (kind === "unbar") { ability(s, "Into Thin Air"); h.bar[x - 1] = false; ev(s, { t: "unbar", by: seat, card: n, n: x }); }
    else if (kind === "bet") {
      const cost = betCost(s, seat, target, amt), had = p.bets[target - 1];
      if (target !== n) ability(s, "Bettor Butter");
      if (cost < amt) ability(s, "Early Bird Special");
      paidBet(s, seat, target, amt, cost);
      fire(s, seat, "bet", { n: target, amt, had, first: true, rolled: target === n }, q);
    } else if (kind === "scoop") { ability(s, "Triple Scoop"); q.push({ k: "scoop", left: 2, done: [], not: n, src: ownerOf(s, "Triple Scoop").id }); }
    else buyHorse(s, seat, n, q);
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
  const v = ["bonus", "menu", "unbonus"].includes(it.k) ? String(a.value) : Number(a.value);
  if (!options(s, seat, it).includes(v)) fail("That is not one of the choices.");
  const why = it.src ?? "bonus";
  let done = true;
  switch (it.k) {
    case "bonus": {
      const b = BONUSES.find((x) => x.id === v);
      p.bonuses.push(v);
      ev(s, { t: "bonus", by: seat, id: v });
      if (b.kind === "cash") {
        const spoon = has(s, seat, "Silver Spoon");
        if (spoon) ability(s, "Silver Spoon");
        gain(s, seat, spoon ? 9 : 7, "bonus");
        if (has(s, seat, "Jack Pot") && BONUSES.every((x) => x.kind !== "cash" || p.bonuses.includes(x.id))) { ability(s, "Jack Pot"); gain(s, seat, 7, ownerOf(s, "Jack Pot").id); }
      } else if (b.kind === "move") {
        const dollie = has(s, seat, "Donut Dollie");
        if (dollie) ability(s, "Donut Dollie");
        q.push({ k: "move", d: b.d + (dollie ? Math.sign(b.d) : 0), left: b.count, done: [], src: v, recede: b.d < 0 && has(s, seat, "Receding Mare Line") });
      } else if (b.kind === "freebet") {
        const big = has(s, seat, "Three Four Five");
        if (big) ability(s, "Three Four Five");
        q.push({ k: "freebet", amt: big ? 5 : 3, src: v });
      } else q.push({ k: b.kind, src: v });
      break;
    }
    case "move":
      moveHorse(s, v, it.d, "effect", seat); it.done.push(v); done = --it.left === 0;
      if (it.recede && has(s, seat, "Receding Mare Line")) ability(s, "Receding Mare Line"), q.push({ k: "move", d: -1, left: 1, done: [], only: [v], optional: true, src: ownerOf(s, "Receding Mare Line").id });
      break;
    case "freebet": freeBet(s, seat, v, it.amt, why); break;
    case "helmet": doHelmet(s, seat, v, q); break;
    case "jersey": doJersey(s, seat, v, q); break;
    case "mark": doJersey(s, seat, v, q, false); done = --it.left === 0; break;
    case "bar": s.horses[it.card - 1].bar[v - 1] = true; ev(s, { t: "bar", by: seat, card: it.card, n: v }); break;
    case "horse": takeHorse(s, seat, v, 0, q, "bonus"); break;
    case "cell": markCell(s, seat, v, q); break;
    case "menu":
      // Miracle Worker's answer changes only the queue, so this event is what tells clients the state moved on.
      ev(s, { t: "menu", by: seat, id: it.id, v });
      if (it.id === "miracle") q.push({ k: v, src: it.src });
      else if (it.id === "rain") { for (const n of NUMS) if (n % 2 === (v === "odd" ? 1 : 0) && bettable(s, seat, n)) freeBet(s, seat, n, 1, why); }
      else if (v === "cash") gain(s, seat, 5, "convention");
      else { p.circled[it.n - 1] = true; ev(s, { t: "circle", by: seat, n: it.n }); }
      break;
    case "paybet": paidBet(s, seat, it.n, v, v); break;
    case "buyhalf": buyHorse(s, seat, v, q, true); break;
    case "unbonus": p.bonuses = p.bonuses.filter((id) => id !== v); ev(s, { t: "unbonus", by: seat, id: v }); break;
    case "unbet": { const amt = p.bets[v - 1]; p.bets[v - 1] = 0; p.money += amt; ev(s, { t: "unbet", by: seat, n: v, amt, money: p.money }); break; }
    case "scoop": {
      const cost = betCost(s, seat, v, 1), had = p.bets[v - 1];
      if (!cost) ability(s, "Early Bird Special");
      paidBet(s, seat, v, 1, cost);
      fire(s, seat, "bet", { n: v, amt: 1, had, first: !it.done.length, rolled: false }, q);
      it.done.push(v); done = --it.left === 0;
      break;
    }
  }
  // New choices go ahead of the ones already waiting, so a bonus finishes before the next bonus is picked.
  s.pending.splice(0, done ? 1 : 0, ...q);
  settle(s);
}

// ---------- scoring ----------
// Every seat's final count. `notes` lists what each "at scoring" card and track event added, for the results table.
export function scoreAll(s) {
  const up = ownerOf(s, "Great Appreciation"), raise = up && s.horses[up.n - 1].place ? 10 : 0;
  const rows = s.players.map((p, seat) => {
    let purse = 0, bets = 0, bonus = 0;
    const lines = [], notes = [];
    s.horses.forEach((h, i) => {
      if (h.owner === seat && h.place) purse += PURSE[h.place - 1] + raise;
      if (p.bets[i]) {
        const mult = h.place ? ODDS[i][h.place - 1] : h.pos >= NOBET ? 1 : 0;
        bets += p.bets[i] * mult;
        lines.push({ n: i + 1, bet: p.bets[i], mult });
      }
      const name = cardAt(s, i + 1).name, f = h.owner === seat && SCORE[name];
      if (f) { const amt = f(s, seat, p, i + 1); bonus += amt; notes.push({ name, n: i + 1, amt }); }
    });
    if (raise && purse) notes.push({ name: "Great Appreciation", n: up.n, amt: 0, text: "purses raised by $10" });
    // Jockey Convention: a set was either cashed for $5 when it was completed, or circled to score $7 now.
    const sets = s.event === "convention" ? 7 * pairs(p).filter((n) => p.circled[n - 1]).length : 5 * pairs(p).length;
    if (p.luckyPot) { bonus += p.luckyPot; notes.push({ name: "Lucky Number", n: p.lucky, amt: p.luckyPot }); }
    return { seat, purse, bets, sets, money: p.money, bonus, lines, notes };
  });
  const dance = ownerOf(s, "Dance Card");
  if (dance) s.horses[dance.n - 1].bar.forEach((x, j) => {
    const o = s.horses[j].owner;
    if (x && o != null) { rows[o].bonus += 4; rows[o].notes.push({ name: "Dance Card", n: j + 1, amt: 4 }); }
  });
  for (const r of rows) r.total = r.purse + r.bets + r.sets + r.money + r.bonus;
  // Pie in the Sky comes off last, and cannot take a total below zero.
  const pie = ownerOf(s, "Pie in the Sky");
  if (pie && !s.horses[pie.n - 1].place) {
    const r = rows[pie.seat], amt = Math.min(10, r.total);
    r.bonus -= amt; r.total -= amt; r.notes.push({ name: "Pie in the Sky", n: pie.n, amt: -amt });
  }
  return rows;
}
export const scoreSeat = (s, seat) => scoreAll(s)[seat];
function finish(s) {
  s.phase = "over"; s.pending = [];
  const rows = scoreAll(s), best = Math.max(...rows.map((r) => r.total));
  s.result = { rows, winners: rows.filter((r) => r.total === best).map((r) => r.seat), finish: [...s.finish] };
  ev(s, { t: "over", winners: s.result.winners });
}

// ---------- rooms ----------
export function createRoom(code, name, id) {
  return {
    code, host: id, phase: "lobby", players: [newPlayer(id, name)], options: { set: "random", event: "off", quickBots: false },
    race: null, event: null, mud: null, setup: null, nextDie: null, actN: null,
    cards: [], horses: [], finish: [], active: 0, round: 0, step: "roll", roll: null, turn: 0, count: 0, acted: false, pending: [],
    starter: null, games: 0, result: null, seq: 0, events: [],
  };
}
// A room stored before the real card sets arrived holds cards that no longer exist. It goes back to the lobby.
export function upgrade(s) {
  if (!s || "race" in s) return s;
  return Object.assign(s, {
    phase: "lobby", result: null, options: { set: "random", event: "off", quickBots: !!s.options?.quickBots },
    race: null, event: null, mud: null, setup: null, nextDie: null, actN: null, cards: [], horses: [], finish: [], pending: [], roll: null, step: "roll",
  });
}
export function join(s, name, id) {
  if (s.phase === "play") fail("A race is running. Join between races.");
  if (s.players.length >= MAX_PLAYERS) fail(`The table is full (${MAX_PLAYERS} players).`);
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  s.players.push(newPlayer(id, name));
}
const oneOf = (list, rng) => list[Math.floor(rng() * list.length)];
function start(s, rng) {
  const n = s.players.length;
  if (n < MIN_PLAYERS) fail(`Long Shot needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players. Add a bot to play alone.`);
  // A random mix draws each horse number's card from any set. Otherwise all eight cards come from one set.
  const set = s.options.set === "random" ? oneOf(SETS, rng).id : s.options.set;
  s.cards = NUMS.map((k) => (set === "mix" ? oneOf(SETS, rng).id : set) + k);
  s.event = s.options.event === "off" ? null : s.options.event === "random" ? oneOf(EVENTS, rng).id : s.options.event;
  s.race = { set, event: s.event };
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
  // Muddy Track and Lucky Number open with a choice before the first roll.
  const setupFor = s.event === "mud" ? { k: "mud" } : s.event === "lucky" ? { k: "lucky", todo: s.players.map((_, i) => i) } : null;
  Object.assign(s, { finish: [], active: s.starter, turn: s.starter, round: 1, step: setupFor ? "setup" : "roll", setup: setupFor, mud: null, nextDie: null, actN: null, roll: null, count: 0, acted: false, pending: [], phase: "play", result: null });
  s.games++;
  ev(s, { t: "start", active: s.active, set, event: s.event });
}

// Hub lobby settings go through the options action, so the engine's own checks run. Lobby bots are already seated.
export function configure(s, o) {
  act(s, s.host, { type: "options", set: o.set, event: o.event, quickBots: !!o.quickBots });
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
      if (a.set != null) { if (!SET_CHOICES.includes(a.set)) fail("Unknown horse set."); s.options.set = a.set; }
      if (a.event != null) { if (!EVENT_CHOICES.includes(a.event)) fail("Unknown track event."); s.options.event = a.event; }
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
    case "setup":
      if (!playing) fail("No race is running.");
      if (s.step !== "setup") fail("The race is already under way.");
      return setup(s, seat, a);
    case "roll":
      if (!playing) fail("No race is running.");
      if (s.step === "setup") fail("The track event is still being set up.");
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

// What a card shows at the table. Where its text came from and how it was read stay in horses.js.
const publicCard = ({ id, set, n, name, on, die, text, cost }) => ({ id, set, n, name, on, die, text, cost });
export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), over = s.phase === "over";
  return {
    code: s.code, phase: s.phase, you, isHost: s.host === id, options: s.options, games: s.games,
    rules: { TRACK, NOBET, PURSE, ODDS, COSTS: s.cards.length ? s.cards.map((c) => CARDS[c].cost) : COSTS, GRID, LINES, BONUSES, WILDS },
    race: s.race, event: s.event, mud: s.mud, setup: s.setup, nextDie: s.nextDie, actN: s.actN,
    cards: s.cards, deck: s.cards.map((c) => publicCard(CARDS[c])),
    horses: s.horses, finish: s.finish, active: s.active, round: s.round, step: s.step, roll: s.roll, turn: s.turn,
    pending: s.pending, waiting: waitingSeat(s), legal: you >= 0 ? legal(s, you) : null,
    // A seat's Lucky Number and its winnings are its own until the race is scored.
    result: s.result, seq: s.seq, events: s.events.filter((e) => e.only == null || e.only === you),
    players: s.players.map((p, i) => ({
      name: p.name, bot: p.bot, away: p.away, online: p.bot || online.includes(p.id), host: p.id === s.host,
      money: p.money, helmets: p.helmets, jerseys: p.jerseys, bets: p.bets, grid: p.grid, lines: p.lines, bonuses: p.bonuses, wilds: p.wilds, start: p.start,
      circled: p.circled, lucky: i === you || over ? p.lucky : null, luckyPot: i === you || over ? p.luckyPot : 0,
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
function cellValue(p, i) {
  let v = 0;
  for (const cells of Object.values(LINES)) if (cells.includes(i)) { const k = cells.filter((c) => p.grid[c]).length; v += k === 3 ? 4 : k * 0.5; }
  return v;
}
const BONUS_ORDER = ["horse", "cash1", "cash2", "cash3", "freebet", "fwd3", "fwd22", "jersey", "helmet", "back3", "back22"];
// Answers a choice. `null` skips one that is optional.
function botChoice(s, seat, it, rng) {
  const p = s.players[seat], o = it.options, noise = () => rng() * 0.5;
  const want = (n) => stake(s, seat, n) * (0.4 + chance(s, n)) + noise();
  const betOn = (n) => chance(s, n) * ODDS[n - 1][1] + (s.horses[n - 1].pos >= NOBET - 3 ? 1 : 0) + noise();
  const unowned = NUMS.some((n) => s.horses[n - 1].owner == null && !s.horses[n - 1].place);
  switch (it.k) {
    case "bonus": return BONUS_ORDER.find((id) => o.includes(id) && (id !== "horse" || unowned)) ?? o[0];
    case "move": {
      if (it.d > 0) {
        const n = best(o, (k) => want(k) - (s.horses[k - 1].pos >= TRACK - 1 ? 99 : 0));
        return it.optional && stake(s, seat, n) === 0 ? null : n;
      }
      const n = best(o, (k) => s.horses[k - 1].pos * 0.4 - stake(s, seat, k) * 2 - (s.horses[k - 1].pos === 0 ? 50 : 0) + noise());
      return it.optional && stake(s, seat, n) > 0 ? null : n;
    }
    case "freebet": case "scoop": return best(o, betOn);
    case "helmet": return best(o, (n) => (p.jerseys[n - 1] ? 3 : 0) + (p.bets[n - 1] ? 0.5 : 0) + noise());
    case "jersey": case "mark": return best(o, (n) => (p.helmets[n - 1] ? 3 : 0) + stake(s, seat, n) * 0.05 + noise());
    case "bar": return best(o, (n) => (s.horses[n - 1].place ? -5 : 0) + want(n));
    case "horse": return best(o, (n) => chance(s, n) * 30 + s.horses[n - 1].pos + noise());
    case "cell": return best(o, (i) => cellValue(p, i) + noise());
    case "menu":
      if (it.id === "miracle") return o.includes("cell") && p.grid.some((x, i) => !x && cellValue(p, i) >= 4) ? "cell" : ["jersey", "helmet", "cell"].find((k) => o.includes(k));
      if (it.id === "rain") { const sum = (r) => NUMS.filter((n) => n % 2 === r && bettable(s, seat, n)).reduce((t, n) => t + betOn(n), 0); return sum(0) > sum(1) ? "even" : "odd"; }
      return p.money < 4 ? "cash" : "circle";
    case "paybet": return chance(s, it.n) >= 0.3 ? o.at(-1) : null;
    case "buyhalf": { const n = best(o, (k) => chance(s, k) * 30 - CARDS[s.cards[k - 1]].cost / 2 + noise()); return chance(s, n) * 30 > CARDS[s.cards[n - 1]].cost / 2 ? n : null; }
    case "unbonus": return BONUS_ORDER.find((id) => o.includes(id) && (id !== "horse" || unowned)) ?? o[0];
    case "unbet": { const n = best(o, (k) => -chance(s, k) - (s.horses[k - 1].pos >= NOBET ? 1 : 0) + noise() * 0.1); return chance(s, n) <= 0.08 && s.horses[n - 1].pos < NOBET ? n : null; }
    default: return o[0];
  }
}
// Picks a move for `seat` from `legal`, so it works on the state and on that seat's view alike.
export function botMove(s, seat, rng = Math.random) {
  const L = legal(s, seat);
  if (!L) return null;
  if (L.setup) return { type: "setup", value: oneOf(L.setup.options, rng) };
  if (L.roll) return { type: "roll" };
  if (L.pending) {
    const v = botChoice(s, seat, L.pending, rng);
    return v == null ? { type: "choose", skip: true } : { type: "choose", value: v };
  }
  const { rolled, acts, unwild, pass, sell, bank } = L.main, p = s.players[seat], all = [];
  for (const [key, o] of Object.entries(acts)) {
    const n = Number(key), h = s.horses[n - 1], wild = n !== rolled, ch = chance(s, n);
    const add = (c, score) => all.push({ ...c, n, wild, score: score - (wild ? 1.8 : 0) + rng() * 0.7 });
    const jersey = (k) => 0.9 + (p.helmets[k - 1] ? 1.5 : 0);
    const bet = (k, amts, extra) => {
      if (!amts?.length) return;
      const c = chance(s, k), ret = c * ODDS[k - 1][1] + (1 - c) * (s.horses[k - 1].pos >= NOBET - 3 ? 0.7 : 0.15), amt = amts.at(-1);
      add({ kind: "bet", amt, ...extra }, (ret - 1) * amt * 0.45 + 0.4);
    };
    for (const cell of o.concession) add({ kind: "concession", cell }, 1.2 + cellValue(p, cell) * 0.6);
    if (o.helmet) add({ kind: "helmet" }, 0.8 + (p.jerseys[n - 1] ? 1.5 : 0) + (!h.place && h.pos >= NOBET - 4 && ch > 0.2 ? 0.6 : 0));
    if (o.jersey) add({ kind: "jersey" }, jersey(n));
    bet(n, o.bet);
    bet(n - 1, o.betBelow, { below: true });
    if (o.buy) add({ kind: "buy" }, (ch * 30 - o.price.cost - o.price.toll) / 3 + 1);
    // Erasing a circle pays when it reopens a finished line while bonuses are still left to take.
    for (const cell of o.erase ?? []) add({ kind: "erase", cell }, p.bonuses.length < BONUSES.length && p.lines.some((id) => LINES[id].includes(cell)) ? 0.7 : -1.5);
    for (const k of o.jerseyAlt ?? []) add({ kind: "jersey", target: k }, jersey(k) - 0.1);
    for (const x of o.unbar ?? []) add({ kind: "unbar", x }, stake(s, seat, x) ? -2 : chance(s, x) * 0.9 - 0.2);
    if (o.scoop) add({ kind: "scoop" }, 0.5);
  }
  if (sell != null) all.push({ kind: "sell", score: (CARDS[s.cards[sell - 1]].cost - chance(s, sell) * 25) / 3 + rng() * 0.3 });
  if (bank != null) all.push({ kind: "bank", score: 0.2 + bank * 0.4 + rng() * 0.5 });
  if (!all.length) return { type: "act", kind: unwild ? "unwild" : "pass" };
  const c = best(all, (x) => x.score);
  // A wild is only worth marking for a clearly better action; otherwise a stuck bot gets its wild back.
  if (unwild && c.score < 0.4) return { type: "act", kind: "unwild" };
  const { score, ...a } = c;
  return { type: "act", ...a };
}

// Party stats: one side per player, ranked by the engine's own totals; the engine's winners share 1st.
export function result(s) {
  if (s.phase !== "over") return null;
  const { rows, winners } = s.result;
  return { kind: "versus", mode: null, sides: rows.map((r) => ({ players: [s.players[r.seat].id], place: winners.includes(r.seat) ? 1 : 1 + rows.filter((q) => q.total > r.total).length })), scores: Object.fromEntries(rows.map((r) => [s.players[r.seat].id, r.total])) };
}
