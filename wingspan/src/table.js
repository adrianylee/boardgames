// Featherfield table helpers shared by the turn flow (engine.js) and the bird powers (powers.js).
import { BIRD, HABS, DICE, FOOD, NEST_SHORT, CUBES, cachedFood } from "../public/rules.js";

export const fail = (m) => { throw Error(m); };
export function shuffle(list, rng = Math.random) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
export const ev = (s, p, msg, extra = {}) => { s.events.push({ seq: ++s.seq, p, msg, ...extra }); if (s.events.length > 120) s.events.splice(0, s.events.length - 120); };
export const nm = (id) => BIRD[id].name;
export const fname = (k) => FOOD[k].name.toLowerCase();

export const allBirds = (p) => HABS.flatMap((h) => p.board[h].map((x, i) => ({ x, h, i })));
// Spaces a row fills: a sideways bird covers two.
export const span = (row) => row.reduce((a, x) => a + (x.wide ? 2 : 1), 0);
export const room = (x) => x.eggs < BIRD[x.id].eggs;
// `n` is a nest name or short code. "any" asks for a wild-nest bird; other nests also accept wild nests.
export const nestOk = (x, n) => { const want = NEST_SHORT[n] ?? n, has = BIRD[x.id].nest; return want === "any" ? has === "any" : has === want || has === "any"; };
export const eggTotal = (p) => allBirds(p).reduce((a, { x }) => a + x.eggs, 0);
export const foodTotal = (p) => Object.values(p.food).reduce((a, n) => a + n, 0);
export const cacheTotal = (p) => allBirds(p).reduce((a, { x }) => a + x.cache, 0);
// p.gains lists food gained since the engine last looked, for the "when another player gains food" pink powers.
export const gainFood = (p, f, n = 1) => { p.food[f] += n; for (let k = 0; k < n; k++) { p.turnFood?.push(f); (p.gains ??= []).push(f); } };
// Does p hold food to discard: one of `only` (a string of kinds, or null for any) in the supply or in a cache they may spend for `why`?
export const hasFood = (p, only, why) => Object.keys(p.food).some((f) => p.food[f] > 0 && (!only || only.includes(f))) || (!!why && cachedFood(p, why).some((t) => !only || only.includes(t.f)));
// Spend one `f`: from the cache on the bird at `from` ([habitat, index]) when given, otherwise from the supply.
export function payFood(p, f, why, from) {
  if (!from) { if (!(p.food[f] > 0)) fail("Pick a food you have."); p.food[f]--; return; }
  const t = cachedFood(p, why).find((o) => o.h === from[0] && o.i === +from[1] && o.f === f); if (!t) fail("That cached food cannot be spent here.");
  takeCached(p, t);
}
export function takeCached(p, t) { const x = p.board[t.h][t.i]; x.cache--; if (x.held) x.held = x.held.replace(t.f, ""); }
// Turns each player takes this round: one more for every earlier round whose goal tile was cached on a bird.
export const turnsIn = (s) => (CUBES[s.round - 1] ?? 0) + (s.goalGone ?? []).filter((r) => r < s.round).length;
export function drawBonusCard(s, rng) {
  if (!s.bonusDeck.length && s.bonusDiscard?.length) { s.bonusDeck = shuffle(s.bonusDiscard, rng); s.bonusDiscard = []; }
  return s.bonusDeck.pop() ?? null;
}
export const dropBonus = (s, ...ids) => { (s.bonusDiscard ??= []).push(...ids); };
// Take one of the player's foods of kind `f`, or their most plentiful food for "*". Returns the kind taken.
export function spendFood(p, f) {
  const k = f === "*" ? Object.keys(p.food).sort((a, b) => p.food[b] - p.food[a])[0] : f;
  if (!(p.food[k] > 0)) return null;
  p.food[k]--; return k;
}

export function draw(s, rng) {
  if (!s.deck.length) { s.deck = shuffle(s.discard, rng); s.discard = []; }
  return s.deck.pop() ?? null;
}
export function drawTo(s, p, n, rng) { let k = 0; for (; k < n; k++) { const c = draw(s, rng); if (!c) break; p.hand.push(c); } return k; }
const face = (s, rng) => { const faces = DICE[s.dice]; return faces[Math.floor(rng() * faces.length)]; };
// Every die thrown is logged in s.rolls so clients can show the throw. Dice thrown together by one power (within ROLL_GROUP_MS) share a throw.
export const ROLL_KEEP = 6, ROLL_GROUP_MS = 250, ROLL_MAX_DICE = 6;
// The seed is hashed from the roll id and the faces the game rng produced, so logging never draws from the rng and scripted rngs in tests stay aligned.
const hashSeed = (text) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
function logRoll(s, kind, faces) {
  const at = Date.now(), last = (s.rolls ??= []).at(-1);
  if (kind === "outside" && last?.kind === "outside" && at - last.at < ROLL_GROUP_MS && last.faces.length + faces.length <= ROLL_MAX_DICE) { last.faces.push(...faces); return; }
  s.rollId = (s.rollId ?? 0) + 1;
  const seed = hashSeed(`${s.rollId}|${faces.join(",")}`);
  s.rolls.push({ id: s.rollId, faces, kind, at, duration: 3000 + seed % 2001, seed });
  if (s.rolls.length > ROLL_KEEP) s.rolls.splice(0, s.rolls.length - ROLL_KEEP);
}
// A die thrown outside the birdfeeder (hunting powers and the like). Returns the face.
export const roll = (s, rng) => { const f = face(s, rng); logRoll(s, "outside", [f]); return f; };
// s.didReset tells the engine to fire the "when another player resets the birdfeeder" pink powers.
export function refillFeeder(s, rng) { s.feeder = Array.from({ length: 5 }, () => face(s, rng)); logRoll(s, "feeder", [...s.feeder]); s.didReset = true; }
export const feederSame = (s) => s.feeder.length > 0 && s.feeder.every((f) => f === s.feeder[0]);
export function refillTray(s, rng) { while (s.tray.length < 3) { const c = draw(s, rng); if (!c) break; s.tray.push(c); } }
export function resetTray(s, rng) { s.discard.push(...s.tray); s.tray = []; refillTray(s, rng); }
// Index of a die showing one of `foods` (any die when foods is empty), rerolling an empty feeder first.
export function dieFor(s, foods, rng) {
  if (!s.feeder.length) refillFeeder(s, rng);
  return s.feeder.findIndex((face) => !foods || face.split("/").some((f) => foods.includes(f)));
}
// Take a die for `p` (first one showing one of `foods`). Returns the food gained, or null.
export function takeDie(s, p, foods, rng) {
  const d = dieFor(s, foods, rng); if (d < 0) return null;
  const f = s.feeder[d].split("/").find((k) => !foods || foods.includes(k));
  s.feeder.splice(d, 1); gainFood(p, f); return f;
}
// Lay one egg on the bird of `p` with the most room that passes `ok`. Returns that bird.
export function layBest(p, ok = () => true) {
  const t = allBirds(p).map((o) => o.x).filter((o) => room(o) && ok(o)).sort((u, v) => (BIRD[v.id].eggs - v.eggs) - (BIRD[u.id].eggs - u.eggs))[0];
  if (t) t.eggs++;
  return t ?? null;
}
// Columns each bird in a row covers, as [first, last].
export const colsOf = (row) => { let c = 0; return row.map((x) => { const r = [c, c + (x.wide ? 1 : 0)]; c = r[1] + 1; return r; }); };
// Every other bird in the row and column of p.board[hab][idx], as { x, h, i }.
export function lineOf(p, hab, idx) {
  const [lo, hi] = colsOf(p.board[hab])[idx];
  return allBirds(p).filter(({ x, h, i }) => h === hab ? i !== idx : colsOf(p.board[h])[i][0] <= hi && colsOf(p.board[h])[i][1] >= lo);
}
// Birds orthogonally next to p.board[hab][idx], as [habitat, index] pairs. Sideways birds cover two spaces.
export function adjacent(p, hab, idx) {
  const cols = (h) => colsOf(p.board[h]);
  const [lo, hi] = cols(hab)[idx], r = HABS.indexOf(hab), out = [];
  if (idx > 0) out.push([hab, idx - 1]);
  if (idx < p.board[hab].length - 1) out.push([hab, idx + 1]);
  for (const h of [HABS[r - 1], HABS[r + 1]].filter(Boolean)) cols(h).forEach(([a, b], i) => { if (a <= hi && b >= lo) out.push([h, i]); });
  return out;
}
