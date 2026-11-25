// Voidwake shared helpers: randomness, the in-play map, pieces, control, resources, Infamy and the Council.
// Every function works on plain JSON state so the room can structuredClone it.
import {
  RESOURCES, RESOURCE_NAMES, SETUPS, SYNDICATES, SIGNALS, LEADERS, LEGACIES, PIECES, LOYAL_AS, CARTEL_RES,
  SLOT_RAID_COST, buildMap,
} from "./data.js";

export const fail = (m) => { throw Error(m); };
export const nm = (g, p) => g.names[p] ?? "Someone";
export function log(g, text) { g.logs.push(text); if (g.logs.length > 120) g.logs.splice(0, g.logs.length - 120); }

// ---------- random ----------
export function rand(s) {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function shuffle(s, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const pick = (s, list) => list[Math.floor(rand(s) * list.length)];

// ---------- lookups ----------
export const COUNCIL = Object.fromEntries([...SYNDICATES.map((c) => [c.id, { ...c, kind: "syndicate" }]), ...SIGNALS.map((c) => [c.id, { ...c, kind: "signal" }])]);
export const LEADER = Object.fromEntries(LEADERS.map((l) => [l.id, l]));
export const LEGACY = Object.fromEntries(LEGACIES.map((l) => [l.id, l]));
export const SETUP = Object.fromEntries(SETUPS.map((x) => [x.id, x]));
export const cardName = (id) => COUNCIL[id]?.name ?? LEGACY[id]?.name ?? LEADER[id]?.name ?? id;
export const resName = (r) => RESOURCE_NAMES[r] ?? r;

// Action cards are "suit-number", e.g. "industry-4".
export const cardSuit = (c) => c.split("-")[0];
export const cardNum = (c) => +c.split("-")[1];

// ---------- the in-play map ----------
// Systems in out-of-play sectors are removed; the gates either side of a run of covered sectors become adjacent.
export function makeMap(out) {
  const all = buildMap();
  const map = {};
  for (const [id, sys] of Object.entries(all)) if (!out.includes(sys.sector)) map[id] = { ...sys, adj: sys.adj.filter((a) => !out.includes(all[a].sector)) };
  const ring = [1, 2, 3, 4, 5, 6].filter((x) => !out.includes(x));
  for (let i = 0; i < ring.length; i++) {
    const a = `g${ring[i]}`, b = `g${ring[(i + 1) % ring.length]}`;
    if (a !== b && !map[a].adj.includes(b)) { map[a].adj.push(b); map[b].adj.push(a); }
  }
  return map;
}
export const sysOf = (g, id) => g.map[id] ?? fail("No such system.");
export const adjacent = (g, a, b) => !!g.map[a]?.adj.includes(b);
export const planetType = (g, id) => g.planetType[id] ?? g.map[id]?.type;

// ---------- pieces on the map ----------
// g.board[sys] = { ships: { [seat]: [fresh, damaged] }, buildings: [{ p, kind, fresh, extra }] }
export const shipsOf = (g, sys, p) => g.board[sys].ships[p] ?? [0, 0];
export const freshShips = (g, sys, p) => shipsOf(g, sys, p)[0];
export const allShips = (g, sys, p) => { const [f, d] = shipsOf(g, sys, p); return f + d; };
export function addShips(g, sys, p, fresh, damaged = 0) {
  const cur = g.board[sys].ships[p] ?? [0, 0];
  g.board[sys].ships[p] = [cur[0] + fresh, cur[1] + damaged];
  if (!g.board[sys].ships[p][0] && !g.board[sys].ships[p][1]) delete g.board[sys].ships[p];
}
// Place up to n ships from the seat's supply. Returns how many were placed.
export function placeShips(g, p, sys, n, fresh = true) {
  const k = Math.min(n, g.players[p].ships);
  if (k <= 0) return 0;
  g.players[p].ships -= k;
  addShips(g, sys, p, fresh ? k : 0, fresh ? 0 : k);
  return k;
}
export const shipsOnMap = (g, p) => Object.keys(g.board).reduce((n, sys) => n + allShips(g, sys, p), 0);
export const buildingsOf = (g, p) => Object.entries(g.board).flatMap(([sys, b]) => b.buildings.map((x, i) => ({ sys, i, ...x })).filter((x) => x.p === p));
export const piecesIn = (g, sys, p) => allShips(g, sys, p) + g.board[sys].buildings.filter((b) => b.p === p).length;
export const seatsIn = (g, sys) => {
  const set = new Set(Object.keys(g.board[sys].ships).map(Number));
  for (const b of g.board[sys].buildings) set.add(b.p);
  return [...set];
};

// You control a system if you have more fresh ships there than each rival.
export function controller(g, sys) {
  let best = -1, top = 0, tie = false;
  for (const [p, [f]] of Object.entries(g.board[sys].ships)) {
    if (f > top) { top = f; best = +p; tie = false; } else if (f === top && f > 0) tie = true;
  }
  return top > 0 && !tie ? best : null;
}
export const controls = (g, sys, p) => controller(g, sys) === p;

// Free building slots on a planet (extra buildings from Legacies don't use slots).
export const usedSlots = (g, sys) => g.board[sys].buildings.filter((b) => !b.extra).length;
export const freeSlots = (g, sys) => (g.map[sys].kind === "planet" ? g.map[sys].slots - usedSlots(g, sys) : 0);

// ---------- player board ----------
// cityBoard: five slots, true = city still on the board. Cities leave from the left and return to the right.
export const citiesBuilt = (P) => P.cityBoard.filter((c) => !c).length;
export function openSlots(P) {
  const gone = (i) => !P.cityBoard[i];
  let n = 2;
  if (gone(0)) n++;
  if (gone(1)) n++;
  if (gone(2)) n += 2;
  return n;
}
export const cityBonus = (P) => (!P.cityBoard[3] ? 2 : 0) + (!P.cityBoard[3] && !P.cityBoard[4] ? 3 : 0);
export function takeCity(P) {
  const i = P.cityBoard.indexOf(true);
  if (i < 0) return false;
  P.cityBoard[i] = false;
  return true;
}
export function returnCity(g, p) {
  const P = g.players[p];
  for (let k = 4; k >= 0; k--) if (!P.cityBoard[k] && !P.scrapped.includes(k)) { P.cityBoard[k] = true; break; }
  trimResources(g, p);
}

// Resources live in P.res[0..5]; only the first openSlots() may hold anything.
export const heldResources = (P) => P.res.filter(Boolean);
export const countRes = (P, r) => P.res.filter((x) => x === r).length + (P.vault === r ? 1 : 0);
export const hasCard = (P, id) => P.cards.includes(id);
export const hasLegacy = (P, id) => P.legacies.includes(id);
export const hasAbility = (P, key) => !!P.leader && LEADER[P.leader].abilities.some((a) => a.key === key);

export function supplyLeft(g, r) {
  let n = 5 - (g.ambitionRes ? Object.values(g.ambitionRes).flat().filter((x) => x === r).length : 0);
  for (const P of g.players) n -= countRes(P, r) + (P.over ?? []).filter((x) => x === r).length;
  // Tokens spent in a prelude come back to the supply only when the prelude ends.
  n -= (g.turn?.returns ?? []).filter((x) => x === r).length;
  return n;
}
// The Monopoly cards hold a resource's supply: nobody can gain it from the supply while one is held.
export const cartelHolder = (g, r) => g.players.findIndex((P) => P.cards.some((c) => CARTEL_RES[c] === r));

// Gain one resource from the supply. Returns true if gained. Overflow is resolved by a discard decision.
export function gainRes(g, p, r, why = "") {
  if (!RESOURCES.includes(r)) return false;
  if (supplyLeft(g, r) <= 0 || cartelHolder(g, r) >= 0) return false;
  putRes(g, p, r);
  if (why) log(g, `${nm(g, p)} gains ${resName(r)}${why}.`);
  return true;
}
// Put a token into a seat's slots (from the supply or stolen). If every open slot is full, it waits as overflow.
export function putRes(g, p, r) {
  const P = g.players[p], open = openSlots(P);
  const i = P.res.findIndex((x, k) => k < open && !x);
  if (i >= 0) P.res[i] = r;
  else if (P.legacies.includes("x13") && !P.vault) P.vault = r;
  else { P.over = P.over ?? []; P.over.push(r); queueOverflow(g, p); }
}
// Covered slots lose what they held; overflow then asks the owner what to keep.
export function trimResources(g, p) {
  const P = g.players[p], open = openSlots(P);
  for (let k = open; k < 6; k++) if (P.res[k]) { P.over = P.over ?? []; P.over.push(P.res[k]); P.res[k] = null; }
  // Compact toward the left so open slots fill first.
  const kept = P.res.slice(0, open).filter(Boolean);
  while ((P.over?.length ?? 0) && kept.length < open) kept.push(P.over.shift());
  P.res = [...kept, ...Array(6 - kept.length).fill(null)];
  if (P.over?.length) queueOverflow(g, p);
}
function queueOverflow(g, p) {
  if (!g.stack.some((d) => d.kind === "overflow" && d.p === p)) g.stack.push({ kind: "overflow", p });
}
// Remove one token of type r (from the vault last). Returns true if removed.
export function loseRes(P, r) {
  const i = P.res.lastIndexOf(r);
  if (i >= 0) { P.res[i] = null; return true; }
  if (P.vault === r) { P.vault = null; return true; }
  return false;
}
export function discardAllRes(P, types) {
  let n = 0;
  P.res = P.res.map((x) => (x && types.includes(x) ? (n++, null) : x));
  if (P.vault && types.includes(P.vault)) { P.vault = null; n++; }
  return n;
}
export const raidCostOfSlot = (i) => SLOT_RAID_COST[i];

// Icons toward an ambition: resources of that type plus Syndicate cards of that suit.
export function icons(g, p, r) {
  const P = g.players[p];
  let n = countRes(P, r) + P.cards.filter((c) => COUNCIL[c]?.suit === r).length;
  if (P.cards.some((c) => CARTEL_RES[c] === r)) n += supplyLeft(g, r);
  return n;
}
export const armsIcons = (g, p) => icons(g, p, "arms");

// ---------- envoys, captives, trophies ----------
export const envoyCount = (g, p) => g.players[p].envoys;
export function captureEnvoy(g, by, owner, n = 1) {
  const O = g.players[owner];
  const k = Math.min(n, O.envoys);
  O.envoys -= k;
  const C = g.players[by].captives;
  C[owner] = (C[owner] ?? 0) + k;
  return k;
}
export const captiveCount = (P) => Object.values(P.captives).reduce((a, b) => a + b, 0);
export function returnEnvoys(g, owner, n) {
  const O = g.players[owner];
  O.envoys += n;
  // An Infamy slot waiting for an envoy takes it as soon as one comes home.
  while (O.owedInfamy > 0 && O.envoys > 0) { O.envoys--; O.owedInfamy--; }
}

// ---------- Infamy ----------
// Destroying a city (or any rule that says so) makes you discard that type and cover its Infamy slot.
export function provokeInfamy(g, p, types) {
  const P = g.players[p];
  for (const r of types) {
    discardAllRes(P, [r]);
    const drop = P.cards.filter((c) => COUNCIL[c]?.suit === r && LOYAL_AS[c] !== r);
    for (const c of drop) discardCouncil(g, p, c);
    if (!P.infamy[r]) {
      P.infamy[r] = true;
      if (P.envoys > 0) P.envoys--; else P.owedInfamy = (P.owedInfamy ?? 0) + 1;
    }
    log(g, `${nm(g, p)} takes Infamy for ${resName(r)}.`);
  }
}
export function clearInfamy(g, p, r) {
  const P = g.players[p];
  if (!P.infamy[r]) return false;
  P.infamy[r] = false;
  returnEnvoys(g, p, 1);
  return true;
}

// ---------- the Council ----------
// g.council = [{ card, envoys: { [seat]: n } }]; g.councilDeck top = end of array; g.councilDiscard face up.
export function refillCouncil(g, at) {
  const card = g.councilDeck.pop();
  if (card) g.council.splice(at, 0, { card, envoys: {} });
}
export function discardCouncil(g, p, c) {
  const P = g.players[p];
  P.cards = P.cards.filter((x) => x !== c);
  g.councilDiscard.push(c);
}
export function buryCouncil(g, c) { g.councilDeck.unshift(c); }
export const rivalEnvoysOn = (slot, p) => Object.entries(slot.envoys).reduce((n, [q, k]) => (+q === p ? n : n + k), 0);
