// A client-side policy that sees only what a real player sees (the socket state) and picks the next action for its seat.
export function decide(state, { autoHost = true, rand = Math.random } = {}) {
  const me = state.you, host = state.host === me, g = state.game;
  const pick = (list) => list[Math.floor(rand() * list.length)];
  if (state.phase === "lobby") return host && autoHost && state.players.length >= state.limits.min ? { type: "start" } : null;
  if (!g) return null;
  switch (g.stage) {
    case "briefing": return host && autoHost ? { type: "begin", realtime: false } : null;
    case "assign": {
      const A = g.assign;
      if (["clockwise", "captainSkipped", "captainHardest"].includes(A.mode)) {
        if (A.chooser !== me) return null;
        const free = g.tasks.filter((t) => t.owner == null && !(t.captainBan && me === g.captain));
        const top = Math.max(...g.tasks.filter((t) => t.owner == null).map((t) => t.d));
        const ok = A.hardestFirst ? free.filter((t) => t.d === top) : free;
        if (!ok.length || (A.canPass && rand() < 0.3)) return A.canPass ? { type: "pass" } : { type: "replaceTask", task: g.tasks.find((t) => t.owner == null).i };
        return { type: "pick", task: pick(ok).i };
      }
      if (A.mode === "allToOne") return host ? { type: "assignAll", to: Math.floor(rand() * state.players.length) } : null;
      if (A.mode === "captainOrPass") return me === g.captain ? { type: "assignAll", to: rand() < 0.5 ? me : (me + 1) % state.players.length } : null;
      if (A.mode === "volunteer") return A.asking === me ? { type: "volunteer", yes: rand() < 0.4 } : null;
      const allowed = A.allowed ?? state.players.map((_, i) => i), open = g.tasks.filter((t) => t.owner == null);
      if (host && open.length) {
        const to = pick(allowed.filter((p) => !(g.tasks[open[0].i].captainBan && p === g.captain)));
        return { type: "claim", task: open[0].i, to };
      }
      if (host && A.mode === "split") {
        const starved = allowed.find((p) => !g.tasks.some((t) => t.owner === p));
        const donor = g.tasks.find((t) => g.tasks.filter((x) => x.owner === t.owner).length > 1);
        if (starved != null && donor) return { type: "claim", task: donor.i, to: starved };
      }
      if (!open.length && allowed.includes(me) && !A.ready[me]) return { type: "ready" };
      return null;
    }
    case "predict": {
      const mine = g.tasks.find((t) => t.kind === "predict" && t.owner === me && t.x == null);
      return mine ? { type: "predict", task: mine.i, x: Math.floor(rand() * (g.T + 1)) } : null;
    }
    case "prep": return host && autoHost ? { type: "go" } : null;
    case "pass": return g.distress.picked[me] ? null : { type: "passCard", card: g.hand.find((c) => c[0] !== "s") };
    case "play": {
      if (g.commOpen && g.commChoices.length && !g.comm[me].length && g.commMode !== "none" && rand() < 0.15) return { type: "comm", card: pick(g.commChoices) };
      if (g.turn !== me || g.cur.plays.length === g.n_players) return null;
      const lead = !g.cur.plays.length;
      const safe = g.legal.filter((c) => !(g.n === 12 && lead && (c[0] === "p" || c[0] === "s")));
      return { type: "play", card: pick(safe.length ? safe : g.legal) };
    }
    case "result": return host && autoHost ? (g.result.outcome === "success" ? { type: "next" } : { type: "retry", newTasks: true }) : null;
  }
  return null;
}
