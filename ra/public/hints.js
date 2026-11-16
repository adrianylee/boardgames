// What each space on a player board is worth, for the score badges. One entry per board
// space: given the players and a seat, it returns the epoch-end and/or game-end score that
// space would earn right now, the stakes when it depends on the other players, and the rule
// text. test/hints.test.js checks every `now` against scoreEpoch in src/engine.js.
(() => {
  const CIV = ["art", "religion", "writing", "agriculture", "astronomy"];
  const MON = ["sphinx", "pyramids", "obelisks", "statues", "mortuary", "shrine", "temple", "steppyramid"];
  const count = (p, t) => p.tiles?.[t] ?? 0;
  const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
  const sunTotal = (p) => p.suns.reduce((n, x) => n + x.v, 0);

  // Most / fewest against the table. Ties at the top all win; if everyone ties nobody scores.
  function versus(players, i, measure, hi, lo, what) {
    const v = players.map(measure), max = Math.max(...v), min = Math.min(...v), mine = v[i];
    const now = max === min ? 0 : mine === max ? hi : mine === min ? lo : 0;
    const stakes = [{ v: hi, when: "most", on: max !== min && mine === max }, { v: lo, when: "fewest", on: max !== min && mine === min }];
    const note = max === min ? `Everyone has ${what(mine)}, so nobody scores.` : `You have ${what(mine)}; the most is ${max} and the fewest is ${min}.`;
    return { now, stakes, note };
  }

  const SPACES = {
    pharaoh: (P, i) => {
      const r = versus(P, i, (p) => count(p, "pharaoh"), 5, -2, (n) => plural(n, "Pharaoh"));
      return { epoch: { ...r, rule: "Every epoch: most Pharaohs +5, fewest −2. Kept all game." } };
    },
    river: (P, i) => {
      const f = count(P[i], "flood"), n = count(P[i], "nile");
      const note = f ? `${plural(f, "Flood")} and ${plural(n, "Nile")} score ${f + n}.` : n ? `No Flood, so your ${plural(n, "Nile")} score nothing this epoch.` : "No Floods or Niles yet.";
      return { epoch: { now: f + (f ? n : 0), note, rule: "Every epoch: each Flood +1, and each Nile +1 only if you hold a Flood. Floods are lost after the epoch; Niles are kept." } };
    },
    gods: (P, i) => {
      const g = count(P[i], "god");
      return { epoch: { now: 2 * g, note: `${plural(g, "God")} unspent.`, rule: "Every epoch: each unspent God +2. Lost after the epoch." } };
    },
    gold: (P, i) => {
      const g = count(P[i], "gold");
      return { epoch: { now: 3 * g, note: `${plural(g, "Gold tile")}.`, rule: "Every epoch: each Gold +3. Lost after the epoch." } };
    },
    civ: (P, i) => {
      const k = CIV.filter((t) => count(P[i], t)).length;
      const now = k === 0 ? -5 : k >= 3 ? (k - 2) * 5 : 0;
      const next = k < 5 ? ` One more type: ${(k + 1) >= 3 ? "+" + (k - 1) * 5 : "0"}.` : "";
      return { epoch: { now, note: `${plural(k, "different type")}.${next}`, rule: "Every epoch, by different Civilization types: none −5, 1–2 0, 3 +5, 4 +10, 5 +15. Lost after the epoch." } };
    },
    trade: (P, i) => {
      const t = count(P[i], "trader"), c = P[i].crates ?? 0;
      return { epoch: { now: t + c, note: `${plural(t, "Trader")} and ${plural(c, "crate")}.`, rule: "Every epoch: each Trader and each Goods Crate +1. Lost after the epoch." } };
    },
    mon: (P, i) => {
      const owned = MON.filter((t) => count(P[i], t)), k = owned.length;
      const variety = k >= 8 ? 15 : k === 7 ? 10 : k;
      const sets = owned.reduce((n, t) => n + (count(P[i], t) >= 3 ? (Math.min(count(P[i], t), 5) - 2) * 5 : 0), 0);
      return { game: { now: variety + sets, note: `${plural(k, "type")} → ${variety}; sets of 3+ → ${sets}.`, rule: "End of game only: 1 per different Monument (7 types 10, all 8 15), plus 5 / 10 / 15 for 3 / 4 / 5 of one kind. Kept all game." } };
    },
    sun: (P, i) => {
      const r = versus(P, i, sunTotal, 5, -5, (n) => `a sun total of ${n}`);
      return { game: { ...r, rule: "End of game only: highest total of sun disk values +5, lowest −5." } };
    },
  };
  // Which column of scoreEpoch's result each space feeds.
  const ROW = { pharaoh: "pharaoh", river: "nile", gods: "gods", gold: "gold", civ: "civ", trade: "traders", mon: "mon", sun: "suns" };

  const hints = (space, players, i) => SPACES[space](players, i);
  globalThis.RaHints = { hints, spaces: Object.keys(SPACES), ROW };
})();
