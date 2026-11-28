import { act, view, TASKS } from "../src/engine.js";

// Drives one attempt of the current mission to its result with random legal choices.
export function playAttempt(s, { distress = false, comm = true, rand = Math.random, now = Date.now() } = {}) {
  const ids = s.players.map((p) => p.id), host = s.host;
  const go = (i, a) => act(s, ids[i], a, { now });
  const pickRand = (list) => list[Math.floor(rand() * list.length)];
  for (let guard = 0; guard < 2000; guard++) {
    const g = s.game;
    if (g.stage === "result") return g.result;
    const hostSeat = ids.indexOf(host);
    switch (g.stage) {
      case "briefing": go(hostSeat, { type: "begin", realtime: false }); break;
      case "assign": {
        const A = g.assign, free = g.tasks.map((t, i) => [t, i]).filter(([t]) => t.owner == null).map(([, i]) => i);
        if (["clockwise", "captainSkipped", "captainHardest"].includes(A.mode)) {
          const chooser = A.order[A.turn % A.order.length];
          const tried = [];
          let ok = false;
          for (const i of free.sort(() => rand() - 0.5)) {
            try { go(chooser, { type: "pick", task: i }); ok = true; break; } catch (e) { tried.push(e.message); }
          }
          if (!ok) go(chooser, { type: "pass" });
        } else if (A.mode === "allToOne") go(hostSeat, { type: "assignAll", to: Math.floor(rand() * ids.length) });
        else if (A.mode === "captainOrPass") go(g.captain, { type: "assignAll", to: rand() < 0.5 ? g.captain : (g.captain + 1) % ids.length });
        else if (A.mode === "volunteer") go(A.asking ?? A.order[A.asked.length], { type: "volunteer", yes: rand() < 0.4 });
        else if (A.mode === "free" || A.mode === "split") {
          const allowed = A.allowed ?? ids.map((_, i) => i);
          if (free.length) {
            const owner = pickRand(allowed);
            try { go(0, { type: "claim", task: free[0], to: owner }); } catch { go(0, { type: "claim", task: free[0], to: allowed.find((p) => p !== g.captain) ?? allowed[0] }); }
          } else {
            const need = A.mode !== "split" ? [] : allowed.filter((p) => !g.tasks.some((t) => t.owner === p));
            if (need.length) {
              const donor = g.tasks.findIndex((t) => g.tasks.filter((x) => x.owner === t.owner).length > 1);
              go(0, { type: "claim", task: donor, to: need[0] });
            } else for (const p of allowed) go(p, { type: "ready" });
          }
        } else throw new Error("unknown assign mode " + A.mode);
        break;
      }
      case "predict": {
        const t = g.tasks.findIndex((x) => TASKS[x.id].kind === "predict" && x.x == null);
        go(g.tasks[t].owner, { type: "predict", task: t, x: Math.floor(rand() * (g.T + 1)) });
        break;
      }
      case "prep": {
        if (distress && !g.distress.used) { go(hostSeat, { type: "distress", dir: "next" }); break; }
        go(hostSeat, { type: "go" });
        break;
      }
      case "pass": {
        for (let i = 0; i < ids.length; i++) if (!g.distress.picks[i]) go(i, { type: "passCard", card: g.hands[i].find((c) => c[0] !== "s") });
        break;
      }
      case "play": {
        if (comm && !g.cur.plays.length) {
          for (let i = 0; i < ids.length; i++) {
            const v = view(s, ids[i], []).game;
            if (v.commOpen && v.commChoices.length && rand() < 0.5) { try { go(i, { type: "comm", card: pickRand(v.commChoices) }); } catch {} }
          }
        }
        const v = view(s, ids[g.turn], []).game;
        const prefer = v.legal.filter((c) => !(g.n === 12 && !g.cur.plays.length && (c[0] === "p" || c[0] === "s")));
        go(g.turn, { type: "play", card: pickRand(prefer.length ? prefer : v.legal) });
        break;
      }
      default: throw new Error("stuck at " + g.stage);
    }
  }
  throw new Error("attempt did not finish");
}
