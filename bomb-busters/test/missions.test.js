// Randomised bot games across every mission: each must end in a win or a loss, never get stuck.
import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, live, value, MISSIONS, waitingOn } from "../src/engine.js";

let seed = 1;
const rng = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 2 ** 32; };
const pick = (a) => a[Math.floor(rng() * a.length)];
const tryAct = (s, id, a) => { const c = structuredClone(s); try { act(c, id, a, rng); return c; } catch { return null; } };

function candidates(s, pi) {
  const p = s.players[pi], out = [], pd = s.pending;
  const own = live(p), others = s.players.flatMap((q, qi) => (qi === pi ? [] : live(q).map((t) => ({ t, qi }))));
  if (pd && pd.by === pi) {
    if (pd.type === "pickC") for (const l of pd.options) out.push({ type: "pickC", letter: l });
    if (pd.type === "pickEnd" || pd.type === "seqEnd") out.push({ type: pd.type, end: pick(["L", "R"]) });
    if (pd.type === "designate") { const good = s.players.findIndex((q) => live(q).some((t) => t.kind === "blue" && t.n === pd.v)); out.push({ type: "designate", to: good >= 0 ? good : pi }); s.players.forEach((_, i) => out.push({ type: "designate", to: i })); }
    if (pd.type === "volunteer") { out.push({ type: "snip" }); s.players.forEach((_, i) => out.push({ type: "designate", to: i })); }
    if (pd.type === "walkie") for (const t of own) out.push({ type: "walkieGive", tile: t.id });
    if (pd.type === "chooseCut") for (const id of pd.ids) out.push({ type: "chooseCut", id });
    if (pd.type === "guess") for (const v of p.hand) out.push({ type: "guess", card: v });
    if (pd.type === "give") for (const x of p.numbers.filter((x) => x.up)) s.players.forEach((_, i) => out.push({ type: "give", card: x.v, to: i }));
    if (pd.type === "draft") out.push({ type: "draftPick", i: 0 });
    if (pd.type === "shift") out.push({ type: "shift", dir: pick([0, 1, -1]) });
    return out;
  }
  if (pd?.type === "volunteer") { out.push({ type: "snip" }); return out; }
  if (s.phase === "setup") {
    for (const t of own) { out.push({ type: "info", tile: t.id }); for (let v = 1; v <= 12; v++) out.push({ type: "info", tile: t.id, value: v }); }
    for (let v = 1; v <= 12; v++) out.push({ type: "info", value: v }); out.push({ type: "info", value: "Y" });
    return out;
  }
  out.push({ type: "reveal" });
  const m = s.m, extra = {};
  if (s.cfg.pickNumber) extra.pick = m.up?.find((v) => own.some((t) => value(t) === v)) ?? m.up?.[0];
  if (s.cfg.calc) { const av = m.avail ?? []; outer: for (const x of av) for (const y of av) for (const op of ["+", "-"]) { const v = op === "+" ? x + y : Math.abs(x - y); if (x !== y && own.some((t) => value(t) === v)) { extra.calc = [x, y]; extra.op = op; break outer; } } }
  if (s.cfg.nano === "line") { for (let i = 0; i < 12; i++) { if ((i - m.idx) * m.dir < 0) continue; const v = m.line[i]; if (!m.lineDown.includes(v) && own.some((t) => value(t) === v)) { extra.nanoTo = i; break; } } }
  if (s.cfg.oxygen === "give") extra.oxyTo = (pi + 1) % s.players.length;
  for (const mine of own.filter((t) => t.kind !== "red")) {
    const v = mine.flip ? (mine.n ?? 1) : value(mine);
    const goods = others.filter((o) => value(o.t) === v), any = others.filter((o) => o.t.kind !== "red");
    for (const o of [...goods.slice(0, 2), ...any]) out.push({ type: "dual", mine: mine.id, value: mine.flip ? v : undefined, targets: [o.t.id], ...extra });
    const vals = [...new Set(own.map(value))];
    for (const vv of vals) out.push({ type: "solo", value: vv, ...extra });
  }
  // special actions
  const all = s.players.flatMap((q) => live(q));
  if (s.cfg.redSpecial) out.unshift({ type: "special", kind: "reds", targets: all.filter((t) => t.kind === "red").map((t) => t.id).slice(0, 3) });
  if (s.cfg.yellowSpecial) out.unshift({ type: "special", kind: "yellows", targets: all.filter((t) => t.kind === "yellow").map((t) => t.id).slice(0, 3) });
  if (s.cfg.sevens) out.unshift({ type: "special", kind: "sevens", targets: all.filter((t) => value(t) === 7).map((t) => t.id) });
  if ((s.cfg.fordwich || s.cfg.noble) && !m.done) out.unshift({ type: "special", kind: "four", targets: all.filter((t) => value(t) === m.noble).map((t) => t.id) });
  if (s.cfg.tripwires) for (const o of others.filter((o) => o.t.kind === "yellow")) out.unshift({ type: "special", kind: "trip", targets: [o.t.id] });
  for (const t of own) out.push({ type: "lack", tile: t.id });
  out.push({ type: "skip" }, { type: "decline" });
  return out;
}

function play(n, mission, s0) {
  seed = s0;
  const s = createRoom("ABCD", "P0", "id0");
  for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
  act(s, "id0", { type: "mission", n: mission });
  act(s, "id0", { type: "start" }, rng);
  let st = s, guard = 0;
  while (!["won", "lost"].includes(st.phase) && guard++ < 4000) {
    if (st.phase === "play" && st.cfg.constraints === "captain" && st.m.fresh && !st.pending && st.turn != null && !st.players[st.turn].stands.flat().some((t) => !t.cut && t.kind !== "red")) { const n2 = tryAct(st, st.players[st.captain].id, { type: "replaceC" }); if (n2) { st = n2; continue; } }
    if (st.phase === "play" && st.cfg.freeOrder && st.turn == null && !st.pending) {
      const pi = st.players.findIndex((p, i) => live(p).length && (st.players.length <= 2 || st.m.lastActor !== i));
      st = tryAct(st, st.players[pi].id, { type: "snip" }) ?? st; continue;
    }
    let id = waitingOn(st);
    if (st.pending?.type === "volunteer") id = st.players.find((p) => live(p).length)?.id ?? id;
    const pi = st.players.findIndex((p) => p.id === id);
    let next = null;
    for (const a of candidates(st, pi)) { next = tryAct(st, id, a); if (next) break; }
    if (!next) { if (process.env.DBG) { const p = st.players[pi]; console.log("STUCK", st.mission, "visible", st.m.visible, "cap", st.captain, "pi", pi, "hand", live(p).map((t) => (t.flip ? "F" : "") + value(t)).join(","), "others", st.players.filter((_, i) => i !== pi).map((q) => live(q).length).join("/")); for (const a of candidates(st, pi).slice(0, 4)) { try { act(structuredClone(st), id, a, rng); } catch (e) { console.log(a.type, e.message); } } } return { st, stuck: true, pi }; }
    st = next;
  }
  return { st, stuck: !["won", "lost"].includes(st.phase) };
}

test("every mission plays to a win or a loss with 2–5 experts", () => {
  const stuck = [];
  for (const m of MISSIONS.filter((x) => !process.env.ONLY || String(x.n) === process.env.ONLY)) {
    if (m.unavailable) continue;
    for (let n = Math.max(2, m.min ?? 2); n <= 5; n++) for (let g = 0; g < 3; g++) {
      const r = play(n, m.n, 1000 + m.n * 31 + n * 7 + g);
      if (r.stuck) stuck.push(`#${m.n} n=${n} g=${g} phase=${r.st.phase} pending=${r.st.pending?.type} turn=${r.st.turn}`);
    }
  }
  assert.deepEqual(stuck, []);
});
