// Featherfield bird powers: one case per power code in rules.js powerText(). Powers that need a
// choice queue a prompt step (s.q) for answerPower(); everything else resolves at once.
import { BIRD, HAB_SHORT, NEST_SHORT, BONUS_BY, bonusPoints, wingUnder, wingOver, wingText, isHunter } from "../public/rules.js";
import { fail, ev, nm, fname, allBirds, span, room, nestOk, foodTotal, eggTotal, gainFood, spendFood, draw, drawTo, roll, refillFeeder, resetTray,
  dieFor, takeDie, layBest, adjacent, lineOf, hasFood, payFood, drawBonusCard, dropBonus } from "./table.js";
import * as B1 from "./powers/b1.js";
import * as B2 from "./powers/b2.js";
import * as X from "./powers/x.js";

// Group registries (see src/powers/*.js): power code -> handler, prompt effect -> handler.
const GROUPS = [B1, B2, X];
// SKIP[name] runs when a tuck, foods, bird or pick prompt is skipped (name is its `then` or `fx`).
const REG = Object.fromEntries(["RUN", "FX", "FOODS", "TUCK", "PINK", "SKIP"].map((k) => [k, Object.assign({}, ...GROUPS.map((g) => g[k]))]));

// Everything a power handler needs about the bird whose power runs (s.players[pi].board[hab][idx]).
// `step` is the queue step that started the power (step.cube: the bird was played with an action cube).
export function makeCtx(s, pi, hab, idx, rng, args = [], step = null) {
  const p = s.players[pi], x = p.board[hab]?.[idx], b = x && BIRD[x.id];
  const ctx = {
    s, pi, p, x, b, hab, idx, rng, args, step,
    // Draw new bonus cards for a player (not yet among their bonus cards). Fires the "draws a bonus card" pink.
    drawBonus: (n, who = pi) => drawBonus(s, who, n, rng),
    // Run FX[fx](ctx, { ...data }) at the end of the current turn (or of the round-end step).
    later: (fx, data = {}) => { s.after.push({ p: pi, hab, i: idx, fx, ...data }); },
    // Queue FX[fx](ctx, step) as an automatic step, ahead of what is already queued.
    then: (fx, data = {}) => { s.q.unshift({ p: pi, hab, i: idx, k: "do", fx, ...data }); },
    say: (m) => ev(s, pi, `${b?.name ?? "Power"}: ${m}`),
    ask: (o) => s.q.unshift({ p: pi, hab, i: idx, ...o }),
    hunted: () => pink(s, pi, "hunt", {}, rng),
    pink: (kind, data = {}) => pink(s, pi, kind, data, rng),
    tuckFromDeck: (n, target = x) => tuckFromDeck(s, pi, target, n, rng),
    tuckCard: (target = x) => tuckCard(s, pi, target, rng),
    run: (code) => runPower(s, pi, hab, idx, rng, code),
    pickPlayer: (fx, extra = {}) => {
      const opts = others(s, pi).filter(extra.who ?? (() => true));
      if (!opts.length) return ctx.say("no other player qualifies.");
      if (opts.length === 1) return pickEffect(s, pi, { hab, i: idx, fx, ...extra, who: undefined }, opts[0], rng);
      ctx.ask({ k: "pick", fx, ...extra, who: undefined, opts: opts.map((v) => ({ v, label: s.players[v].name })) });
    },
  };
  return ctx;
}

const isBrown = (id) => BIRD[id].color === "brown";
const copies = (code) => /^(repeat|repeatHunt|copy)/.test(code ?? "");
const others = (s, pi) => s.players.map((_, k) => k).filter((k) => k !== pi);

// Tucks fire the "when another player tucks" pink powers.
function tuckFromDeck(s, pi, x, n, rng) { let k = 0; for (; k < n && draw(s, rng); k++) x.tuck++; if (k) pink(s, pi, "tuck", { bird: x.id }, rng); return k; }
function tuckCard(s, pi, x, rng) { x.tuck++; pink(s, pi, "tuck", { bird: x.id }, rng); }
export function drawBonus(s, pi, n, rng) {
  const got = []; for (let k = 0; k < n; k++) { const c = drawBonusCard(s, rng); if (!c) break; got.push(c); }
  if (got.length) pink(s, pi, "bonus", {}, rng);
  return got;
}

/* ---------------- once between turns (pink) ---------------- */
// Kinds: eggs, food (data.gained), cards (the three actions), play (data.hab, data.bird), hunt, tuck (data.bird: the bird
// tucked behind), gain (data.gained: food gained by any means), cache, reset (birdfeeder), bonus (bonus card drawn),
// upgrade (data.what: "food" with data.f, "egg", or "card" with data.card).
// A pink power never fires on its owner's own turn. Prompts a pink power raises wait in s.pend until the step in hand is done.
export function pink(s, actor, kind, data, rng) {
  const n = s.players.length;
  if (kind === "hunt") s.hunts = (s.hunts ?? 0) + 1;
  for (let k = 1; k < n; k++) {
    const qi = (actor + k) % n, q = s.players[qi];
    if (s.inTurn !== false && qi === s.turn) continue;
    for (const { x, h, i } of allBirds(q)) {
      const b = BIRD[x.id]; if (x.pk || b.color !== "pink") continue;
      const [c, a, bb] = b.power.split(":"), say = (m) => ev(s, qi, `${b.name}: ${m}`);
      let used = true;
      if (c === "pLay" && kind === "eggs") { const t = layBest(q, (o) => (bb !== "other" || o !== x) && [...a].some((nc) => nestOk(o, nc))); if (t) say(`laid 1 egg on ${nm(t.id)}.`); else used = false; }
      else if (c === "pPlay" && kind === "play" && HAB_SHORT[a] === data.hab) { gainFood(q, bb); say(`gained 1 ${fname(bb)}.`); }
      else if (c === "pPlayTuck" && kind === "play" && HAB_SHORT[a] === data.hab && q.hand.length) { x.pk = true; q.hand.pop(); say("tucked a card from hand."); tuckCard(s, qi, x, rng); }
      else if (c === "pHunt" && kind === "hunt") { const f = takeDie(s, q, null, rng); if (f) say(`took 1 ${fname(f)} from the feeder.`); else used = false; }
      else if (c === "pFoodCache" && kind === "food" && data.gained?.includes(a)) { x.cache++; say(`cached 1 ${fname(a)}.`); }
      else if (c === "pFoodFeeder" && kind === "food") s.after.push({ p: qi, hab: h, i, fx: "die", foods: a });
      else if (c === "pTuck" && kind === "tuck") { if (draw(s, rng)) { x.tuck++; say("tucked a card from the deck."); } else used = false; }
      else used = !!REG.PINK[c]?.(Object.assign(makeCtx(s, qi, h, i, rng, [a, bb]), { actor, ask: (o) => { (s.pend ??= []).push({ p: qi, hab: h, i, ...o }); } }), kind, data);
      if (used) x.pk = true;
    }
  }
}

/* ---------------- when activated, when played, round end, game end ---------------- */
// End-of-turn effects queued in s.after: a die from the birdfeeder (fx "die"), or a group FX handler.
export function later(s, e, rng) {
  if (!e.fx || e.fx === "die") s.q.unshift({ p: e.p, hab: e.hab, i: e.i, k: "food", n: 1, only: e.foods ?? null, cache: !!e.cache });
  else REG.FX[e.fx]?.(makeCtx(s, e.p, e.hab, e.i, rng), e, null);
}
// An automatic "do" step: a group FX handler queued with ctx.then().
export const doStep = (s, it, rng) => pickEffect(s, it.p, it, it.v, rng);

export function runPower(s, pi, hab, idx, rng, code, step = null) {
  const p = s.players[pi], x = p.board[hab][idx]; if (!x) return;
  const b = BIRD[x.id]; code ??= b.power; if (!code) return;
  const [c, a, bb, cc, dd] = code.split(":");
  const say = (m) => ev(s, pi, `${b.name}: ${m}`);
  const ask = (o) => s.q.unshift({ p: pi, hab, i: idx, ...o });
  const hunted = () => pink(s, pi, "hunt", {}, rng);
  const pickPlayer = (fx, extra = {}) => {
    const opts = others(s, pi).filter(extra.who ?? (() => true));
    if (!opts.length) return say("no other player qualifies.");
    if (opts.length === 1) return pickEffect(s, pi, { hab, i: idx, fx, ...extra }, opts[0], rng);
    ask({ k: "pick", fx, ...extra, who: undefined, opts: opts.map((v) => ({ v, label: s.players[v].name })) });
  };
  const rolled = () => Array.from({ length: 5 - s.feeder.length }, () => roll(s, rng));
  switch (c) {
    case "huntDie": case "huntDieAll": {
      const dice = rolled(), hits = dice.filter((f) => f.split("/").includes(a)).length;
      const n = c === "huntDie" ? Math.min(hits, 1) : hits;
      x.cache += n; if (n) hunted();
      say(dice.length ? `rolled ${dice.length} ${dice.length > 1 ? "dice" : "die"} and ${n ? `cached ${n} ${fname(a)}` : "missed"}.` : "no dice outside the feeder to roll.");
      break;
    }
    case "huntCard": case "huntBig": {
      const t = draw(s, rng); if (!t) break;
      const ok = c === "huntCard" ? wingUnder(BIRD[t], +a) : wingOver(BIRD[t], +a);
      if (ok) { say(`caught ${nm(t)} (${wingText(BIRD[t])}).`); if (c === "huntBig") x.cache++; tuckCard(s, pi, x, rng); hunted(); }
      else { s.discard.push(t); say(`missed ${nm(t)} (${wingText(BIRD[t])}).`); }
      break;
    }
    case "tuckDraw": case "tuckEgg": case "tuckFood": case "tuckAllGain": case "tuckMiner": if (p.hand.length) ask({ k: "tuck", then: c, f: a }); break;
    case "tuckUpTo": if (p.hand.length) ask({ k: "tuck", then: "upTo", left: +a, f: bb, count: 0 }); break;
    case "tuckRow": {
      const row = bb ? HAB_SHORT[bb] : hab, order = p.board[row].map((_, k) => k).sort((u, v) => (row === hab) * ((v === idx) - (u === idx)));
      if (p.hand.length) ask({ k: "tuck", then: "row", row, targets: order.slice(0, +a), draw: !!cc, count: 0 });
      break;
    }
    case "payTuck": if (hasFood(p, a === "*" ? null : a, "power")) ask({ k: "foods", fx: "payTuck", only: a === "*" ? null : a, max: 1, n: +bb, optional: true }); break;
    case "drawDiscard": { const n = drawTo(s, p, +a, rng); if (n) { p.endDiscard += +bb; say(`drew ${n}; discard ${bb} at the end of the turn.`); } break; }
    case "feederCache": if (dieFor(s, a, rng) >= 0) ask({ k: "pick", fx: "feederCache", f: a, opts: [{ v: "cache", label: `Cache the ${fname(a)} here` }, { v: "keep", label: `Keep the ${fname(a)}` }] }); else say(`no ${fname(a)} in the feeder.`); break;
    case "feeder": ask({ k: "food", n: 1, only: a }); break;
    case "eggFood": if (allBirds(p).some((o) => o.x !== x && o.x.eggs)) ask({ k: "eggOff", other: true, food: +a }); break;
    case "eggDraw": if (eggTotal(p)) ask({ k: "eggOff", other: false, draw: +a }); break;
    case "move": {
      if (idx !== p.board[hab].length - 1) { say("is not the rightmost bird in its row."); break; }
      const to = b.hab.filter((h) => h !== hab && span(p.board[h]) + (x.wide ? 2 : 1) <= 5);
      if (to.length === 1) pickEffect(s, pi, { hab, i: idx, fx: "move" }, to[0], rng);
      else if (to.length) ask({ k: "pick", fx: "move", optional: true, opts: to.map((v) => ({ v, label: `Move to ${v === "forest" ? "Woodland" : v === "grassland" ? "Meadow" : "Wetland"}` })) });
      break;
    }
    case "allDraw": for (const q of s.players) drawTo(s, q, 1, rng); say("every player drew 1 card."); break;
    case "allGain": for (const q of s.players) gainFood(q, a); say(`every player gained 1 ${fname(a)}.`); break;
    case "steal": pickPlayer("steal", { f: a, keep: bb === "keep", who: (k) => (a === "*" ? foodTotal(s.players[k]) : s.players[k].food[a]) > 0 }); break;
    case "allLay": {
      s.players.forEach((q, k) => { const t = layBest(q, (o) => nestOk(o, a)); if (t) ev(s, k, `laid 1 egg on ${nm(t.id)} (${b.name}).`); });
      const t2 = layBest(p, (o) => nestOk(o, a)); if (t2) say(`laid 1 more egg on ${nm(t2.id)}.`);
      break;
    }
    case "layThis": if (room(x)) { x.eggs++; say("laid 1 egg on itself."); } break;
    case "layAny": if (allBirds(p).some((o) => room(o.x))) ask({ k: "layOn" }); break;
    case "layAdjacent": { const only = adjacent(p, hab, idx).filter(([h, i]) => room(p.board[h][i])); if (only.length) ask({ k: "layOn", only }); break; }
    case "fewest": {
      const counts = s.players.map((q) => q.board[HAB_SHORT[a]].length), low = Math.min(...counts);
      s.players.forEach((q, k) => { if (counts[k] === low) drawTo(s, q, 1, rng); });
      say(`players with ${low} birds there drew 1 card.`); break;
    }
    case "repeat": case "repeatHunt": {
      const opts = p.board[hab].map((_, k) => k).filter((k) => k !== idx && isBrown(p.board[hab][k].id) && !copies(BIRD[p.board[hab][k].id].power) && (c === "repeat" || isHunter(BIRD[p.board[hab][k].id])));
      if (opts.length) ask({ k: "repeat", opts }); break;
    }
    case "resetGain": refillFeeder(s, rng); say("reset the birdfeeder."); ask({ k: "food", n: 1, only: a === "*" ? null : a }); break;
    case "resetCache": refillFeeder(s, rng); say("reset the birdfeeder."); ask({ k: "food", n: 1, only: a, cache: true }); break;
    case "gain": gainFood(p, a, +bb); say(`gained ${bb} ${fname(a)}.`); break;
    case "cache": x.cache++; say(`cached 1 ${fname(a)}.`); break;
    case "eachFeeder": s.q.unshift(...s.players.map((_, k) => ({ p: (pi + k) % s.players.length, k: "food", n: 1, hab, i: idx }))); break;
    case "tradeFood": if (hasFood(p, null, "power")) ask({ k: "foods", fx: "trade", max: 1, optional: true }); break;
    case "draw": { const n = drawTo(s, p, +a, rng); say(`drew ${n} card${n === 1 ? "" : "s"}.`); break; }
    case "sameFood": { const kinds = [...new Set(p.turnFood)].join(""); if (kinds) ask({ k: "chooseFood", n: 1, only: kinds }); break; }
    case "refreshTray": resetTray(s, rng); say("refreshed the bird tray."); if (s.tray.length) ask({ k: "trayPick" }); break;
    case "emptyDraw": { const n = drawTo(s, p, 5 - span(p.board[hab]), rng); if (n > 1) p.endDiscard += n - 1; say(`drew ${n}; keep 1 at the end of the turn.`); break; }
    case "discardPlay": if (hasFood(p, a === "*" ? null : a, "power") && p.hand.length) ask({ k: "foods", fx: "discardPlay", only: a === "*" ? null : a, max: 1, optional: true, target: HAB_SHORT[bb] }); break;
    case "nectarFeeder": if (p.food.n > 0) { p.food.n--; p.spent[HAB_SHORT[a]]++; say("spent 1 nectar."); ask({ k: "food", n: +bb }); } break;
    case "galah": pickPlayer("galah", { f: a, n: +bb }); break;
    case "smallestTray": {
      if (!s.tray.length) break;
      const t = [...s.tray].sort((u, v) => (BIRD[u].len ?? 0) - (BIRD[v].len ?? 0))[0];
      s.tray.splice(s.tray.indexOf(t), 1); say(`tucked ${nm(t)} from the tray.`); tuckCard(s, pi, x, rng); break;
    }
    case "copy": {
      const n = s.players.length; if (n < 2) break;
      const qi = a === "L" ? (pi + 1) % n : (pi - 1 + n) % n, row = s.players[qi].board[HAB_SHORT[bb]];
      const opts = row.map((o, k) => ({ v: k, label: nm(o.id) })).filter(({ v }) => isBrown(row[v].id) && !copies(BIRD[row[v].id].power));
      if (opts.length) ask({ k: "pick", fx: "copy", from: qi, row: HAB_SHORT[bb], optional: true, opts }); else say("nothing to copy.");
      break;
    }
    case "emu": {
      const before = s.feeder.length; s.feeder = s.feeder.filter((f) => !f.split("/").includes(a));
      const n = before - s.feeder.length, keep = Math.ceil(n / 2), rest = others(s, pi);
      gainFood(p, a, keep);
      for (let k = 0; k < n - keep && rest.length; k++) gainFood(s.players[rest[k % rest.length]], a);
      say(`took ${n} ${fname(a)}, kept ${keep} and shared the rest.`); break;
    }
    case "brolga": pickPlayer("brolga", { n: +a }); break;
    case "penguin": {
      let n = 0; for (let k = 0; k < +a; k++) { const t = draw(s, rng); if (!t) break; n += BIRD[t].cost.filter((f) => f === bb).length; s.discard.push(t); }
      x.cache += n; say(`cached ${n} ${fname(bb)}.`); break;
    }
    case "neighbor": {
      const n = s.players.length, sides = { L: [(pi + 1) % n], R: [(pi - 1 + n) % n], LR: [(pi + 1) % n, (pi - 1 + n) % n] }[a];
      if (n < 2 || !sides.some((k) => k !== pi && s.players[k].food[bb] > 0)) { say(`no ${fname(bb)} next door.`); break; }
      if (cc === "tuck") tuckFromDeck(s, pi, x, 1, rng); else gainFood(p, bb);
      say(cc === "tuck" ? "tucked a card from the deck." : `gained 1 ${fname(bb)}.`); break;
    }
    case "bothGain": pickPlayer("bothGain", { f: a }); break;
    case "allChoose": ask({ k: "chooseFood", n: 1, all: true }); break;
    case "trayNest": {
      const fits = () => s.tray.filter((t) => BIRD[t].nest === NEST_SHORT[a] || BIRD[t].nest === "any");
      if (!fits().length) { resetTray(s, rng); say("reset the bird tray."); }
      if (fits().length) ask({ k: "trayPick", only: fits() });
      break;
    }
    case "rDiscardTuck": if (hasFood(p, a === "*" ? null : a, "power")) ask({ k: "foods", fx: "roundTuck", max: +bb, only: a === "*" ? null : a, optional: true, count: 0 }); break;
    case "rAllActions": if (p.cubes.forest && p.cubes.grassland && p.cubes.wetland && p.cubes.play && p.hand.length) ask({ k: "playExtra", target: null }); break;
    case "rMagpie": pickPlayer("magpie", { row: HAB_SHORT[a] }); break;
    case "gCache": { let n = 0; while (n < +bb && spendFood(p, a)) n++; x.cache += n; say(`cached ${n} food from the supply.`); break; }
    case "gLayNest": case "wLayNest": { let n = 0; for (const o of allBirds(p)) if (nestOk(o.x, a) && room(o.x)) { o.x.eggs++; n++; } say(`laid ${n} egg${n === 1 ? "" : "s"}.`); break; }
    case "gBonus": {
      const drawn = drawBonus(s, pi, +a, rng);
      drawn.sort((u, v) => bonusPoints(BONUS_BY[v], p) - bonusPoints(BONUS_BY[u], p));
      p.bonus.push(...drawn.slice(0, +bb)); dropBonus(s, ...drawn.slice(+bb)); say(`kept ${Math.min(+bb, drawn.length)} bonus card.`); break;
    }
    case "gMagpie": {
      let n = 0;
      for (const { x: o } of lineOf(p, hab, idx)) if (o.eggs) { o.eggs--; n++; }
      x.cache += n * +bb; say(`collected ${n} egg${n === 1 ? "" : "s"} and cached ${n * +bb} ${fname(a)}.`); break;
    }
    case "gLayBig": { let n = 0; for (const o of allBirds(p)) if (wingOver(BIRD[o.x.id], +a) && room(o.x)) { o.x.eggs++; n++; } say(`laid ${n} egg${n === 1 ? "" : "s"}.`); break; }
    case "wPlay": { const t = a === "here" ? hab : HAB_SHORT[a]; if (p.hand.length && span(p.board[t]) < 5) ask({ k: "playExtra", target: t }); break; }
    case "wBonus": { const drawn = drawBonus(s, pi, +a, rng); if (drawn.length) ask({ k: "bonusPick", opts: drawn, keep: +bb }); break; }
    case "wFeederAll": { let n = 0; s.feeder = s.feeder.filter((f) => { if (f.split("/").includes(a)) { n++; return false; } return true; }); gainFood(p, a, n); say(`took ${n} ${fname(a)} from the feeder.`); break; }
    case "wKea": {
      const drawn = drawBonus(s, pi, 1, rng); if (!drawn.length) break;
      if (hasFood(p, null, "power")) ask({ k: "foods", fx: "kea", max: 99, optional: true, drawn }); else ask({ k: "bonusPick", opts: drawn, keep: 1 });
      break;
    }
    case "wSwapBonus": if (p.bonus.length) ask({ k: "pick", fx: "swapBonus", n: +a, keep: +bb, optional: true, opts: p.bonus.map((v) => ({ v, label: `Swap ${BONUS_BY[v].name}` })) }); break;
    case "wSmallGain": { const n = p.board[HAB_SHORT[cc]].filter((o) => wingUnder(BIRD[o.id], +bb)).length; gainFood(p, a, n); say(`gained ${n} ${fname(a)}.`); break; }
    case "wLapwing": { refillFeeder(s, rng); const kinds = [...new Set(s.feeder.flatMap((f) => f.split("/")))]; for (const f of kinds) gainFood(p, f); say(`reset the feeder and gained ${kinds.map(fname).join(", ")}.`); break; }
    case "wTuckRow": for (const o of p.board[hab]) tuckFromDeck(s, pi, o, 1, rng); say("tucked a card behind each bird in this habitat."); break;
    default: REG.RUN[c]?.(makeCtx(s, pi, hab, idx, rng, [a, bb, cc, dd], step)); break; // wCardPay, wSideways, wOnTop, wReplace: see playBird().
  }
}

// Resolve a "pick" prompt's choice.
function pickEffect(s, pi, it, v, rng) {
  const p = s.players[pi], x = p.board[it.hab]?.[it.i], name = x ? nm(x.id) : "Power", say = (m) => ev(s, pi, `${name}: ${m}`);
  switch (it.fx) {
    case "usePower": runPower(s, pi, it.hab, it.i, rng); return;
    case "feederCache": {
      const f = takeDie(s, p, it.f, rng); if (!f) return;
      if (v === "cache") { p.food[f]--; x.cache++; say(`cached 1 ${fname(f)} from the feeder.`); } else say(`took 1 ${fname(f)} from the feeder.`);
      return;
    }
    case "move": { const row = p.board[it.hab]; row.splice(it.i, 1); p.board[v].push(x); say(`moved to another habitat.`); return; }
    case "steal": {
      const q = s.players[v], f = spendFood(q, it.f); if (!f) return;
      if (it.keep) gainFood(p, f); else x.cache++;
      const g = takeDie(s, q, null, rng);
      say(`took 1 ${fname(f)} from ${q.name}${g ? `, who took 1 ${fname(g)} from the feeder` : ""}.`); return;
    }
    case "galah": { refillFeeder(s, rng); const q = s.players[v], g = takeDie(s, q, it.f, rng); const n = tuckFromDeck(s, pi, x, it.n, rng); say(`${q.name} reset the feeder${g ? ` and took 1 ${fname(g)}` : ""}; tucked ${n}.`); return; }
    case "brolga": { const q = s.players[v], t = layBest(q); const n = drawTo(s, p, it.n, rng); say(`${q.name} ${t ? `laid 1 egg on ${nm(t.id)}` : "had no room for an egg"}; drew ${n}.`); return; }
    case "bothGain": gainFood(p, it.f); gainFood(s.players[v], it.f); say(`you and ${s.players[v].name} gained 1 ${fname(it.f)}.`); return;
    case "magpie": { const n = s.players[v].cubes[it.row]; x.cache += n; say(`cached ${n} food.`); return; }
    case "copy": { const src = s.players[it.from].board[it.row][v]; if (!src) return; say(`copies ${nm(src.id)}.`); runPower(s, pi, it.hab, it.i, rng, BIRD[src.id].power); return; }
    case "swapBonus": {
      const k = p.bonus.indexOf(v); if (k < 0) fail("Pick one of your bonus cards.");
      p.bonus.splice(k, 1); dropBonus(s, v);
      const drawn = drawBonus(s, pi, it.n, rng);
      if (drawn.length) s.q.unshift({ p: pi, hab: it.hab, i: it.i, k: "bonusPick", opts: drawn, keep: it.keep });
      return;
    }
    default: if (!REG.FX[it.fx]) fail("Unknown choice."); REG.FX[it.fx](makeCtx(s, pi, it.hab, it.i, rng), it, v);
  }
}

// Answers to prompts raised by powers. Returns false when `it` is not a power prompt.
export function answerPower(s, pi, p, it, a, rng) {
  const skip = a.type === "skip", x = p.board[it.hab]?.[it.i];
  switch (it.k) {
    case "tuck": {
      if (skip) { s.q.shift(); REG.SKIP[it.then]?.(makeCtx(s, pi, it.hab, it.i, rng), it); return true; }
      const c = p.hand.indexOf(a.card); if (c < 0 || (it.only && !it.only.includes(a.card))) fail(it.only ? "Pick one of the lit cards in your hand." : "Pick a card from your hand.");
      const target = it.then === "row" ? p.board[it.row][it.targets[it.count]] : x;
      p.hand.splice(c, 1); tuckCard(s, pi, target, rng);
      const say = (m) => ev(s, pi, `${nm(x.id)}: ${m}`);
      if (it.then === "upTo" || it.then === "row") {
        it.count++;
        if (it.count === 1 && it.f) { gainFood(p, it.f); say(`tucked a card and gained 1 ${fname(it.f)}.`); } else say(`tucked a card behind ${nm(target.id)}.`);
        if (it.count === 1 && it.draw) drawTo(s, p, 1, rng);
        if (it.count >= (it.left ?? it.targets.length) || !p.hand.length) s.q.shift();
        return true;
      }
      s.q.shift();
      if (REG.TUCK[it.then]) REG.TUCK[it.then](makeCtx(s, pi, it.hab, it.i, rng), it, target, a.card);
      else if (it.then === "tuckDraw") { drawTo(s, p, 1, rng); say("tucked a card and drew 1."); }
      else if (it.then === "tuckEgg") { if (room(x)) x.eggs++; say("tucked a card and laid an egg."); }
      else if (it.then === "tuckFood") { gainFood(p, it.f); say(`tucked a card and gained 1 ${fname(it.f)}.`); }
      else if (it.then === "tuckAllGain") { for (const q of s.players) gainFood(q, it.f); say(`tucked a card; every player gained 1 ${fname(it.f)}.`); }
      else if (it.then === "tuckMiner") {
        const n = Math.min(2, BIRD[x.id].eggs - x.eggs); x.eggs += n;
        s.players.forEach((q, k) => { if (k !== pi) layBest(q); });
        say(`tucked a card and laid ${n}; everyone else laid 1.`);
      }
      return true;
    }
    case "card": {
      // With `fx`, FX[fx](ctx, it, count) runs once the discarding is over; `optional` lets the player stop early.
      const done = () => { s.q.shift(); if (it.fx) pickEffect(s, pi, it, it.count ?? 0, rng); };
      if (skip) { if (!it.optional) fail("Discard a card."); done(); return true; }
      const c = p.hand.indexOf(a.card); if (c < 0) fail("Pick a card from your hand.");
      s.discard.push(p.hand.splice(c, 1)[0]); ev(s, pi, "discarded a card."); it.count = (it.count ?? 0) + 1;
      if (--it.n <= 0 || !p.hand.length) done();
      return true;
    }
    case "bird": {
      // Click one of your own birds: FX[fx](ctx, it, [habitat, index]). `only` lists the birds that may be chosen.
      if (skip) { if (!it.optional) fail("Choose a bird."); s.q.shift(); REG.SKIP[it.fx]?.(makeCtx(s, pi, it.hab, it.i, rng), it); return true; }
      if (!it.only.some(([h, i]) => h === a.hab && i === a.i)) fail("Pick one of the lit birds.");
      s.q.shift(); pickEffect(s, pi, it, [a.hab, a.i], rng); return true;
    }
    case "eggOff": {
      s.q.shift(); if (skip) return true;
      const t = p.board[a.hab]?.[a.i]; if (!t || !t.eggs || (it.other && t === x)) fail(it.other ? "Pick another bird with an egg." : "Pick a bird with an egg.");
      t.eggs--; ev(s, pi, `${nm(x.id)}: discarded an egg from ${nm(t.id)}.`);
      if (it.food) s.q.unshift({ p: pi, k: "chooseFood", n: it.food });
      if (it.draw) drawTo(s, p, it.draw, rng);
      return true;
    }
    case "repeat": {
      s.q.shift(); if (skip) return true;
      if (!it.opts.includes(a.i)) fail("Pick another brown power in this row.");
      ev(s, pi, `${nm(x.id)} repeats ${nm(p.board[it.hab][a.i].id)}.`);
      runPower(s, pi, it.hab, a.i, rng); return true;
    }
    case "pick": {
      if (skip) { if (!it.optional) fail("Choose one."); s.q.shift(); REG.SKIP[it.fx]?.(makeCtx(s, pi, it.hab, it.i, rng), it); return true; }
      const opt = it.opts.find((o) => String(o.v) === String(a.v)); if (!opt) fail("Choose one of the options.");
      s.q.shift(); pickEffect(s, pi, it, opt.v, rng); return true;
    }
    case "foods": {
      // `supply`: cached food may not pay. `unspent`: the food is moved, not spent, so nectar is not counted as spent.
      if (skip) { if (it.optional === false) fail("Choose a food."); s.q.shift(); if (it.fx === "kea") s.q.unshift({ p: pi, k: "bonusPick", opts: it.drawn, keep: 1 }); REG.SKIP[it.fx]?.(makeCtx(s, pi, it.hab, it.i, rng), it); return true; }
      const f = a.f; if (it.only && !it.only.includes(f)) fail("Pick one of the foods asked for.");
      if (a.from && it.supply) fail("This food must come from your supply.");
      payFood(p, f, "power", a.from); if (f === "n" && !it.unspent && p.spent[it.hab] != null) p.spent[it.hab]++;
      if (it.fx === "trade") { s.q.shift(); s.q.unshift({ p: pi, k: "chooseFood", n: 1, not: f }); }
      else if (it.fx === "discardPlay") { s.q.shift(); ev(s, pi, `${nm(x.id)}: discarded 1 ${fname(f)}.`); s.q.unshift({ p: pi, hab: it.hab, i: it.i, k: "playExtra", target: it.target }); }
      else if (it.fx === "roundTuck") { it.count++; tuckFromDeck(s, pi, x, 1, rng); if (it.count >= it.max || !hasFood(p, it.only, "power")) s.q.shift(); }
      else if (it.fx === "payTuck") { s.q.shift(); const n = tuckFromDeck(s, pi, x, it.n, rng); ev(s, pi, `${nm(x.id)}: discarded 1 ${fname(f)} and tucked ${n}.`); }
      else if (REG.FOODS[it.fx]) REG.FOODS[it.fx](makeCtx(s, pi, it.hab, it.i, rng), it, f);
      else if (it.fx === "kea") { const more = drawBonus(s, pi, 1, rng); it.drawn.push(...more); if (!hasFood(p, null, "power") || !more.length) { s.q.shift(); s.q.unshift({ p: pi, k: "bonusPick", opts: it.drawn, keep: 1 }); } }
      return true;
    }
    case "trayPick": {
      const t = s.tray[a.from]; if (!t || (it.only && !it.only.includes(t))) fail("Pick a card in the tray that fits.");
      s.tray.splice(a.from, 1); p.hand.push(t); s.q.shift(); ev(s, pi, `took ${nm(t)} from the tray.`); return true;
    }
    default: return false;
  }
}
