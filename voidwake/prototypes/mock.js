/* Voidwake prototype model. A throwaway, simplified rules model that every prototype renders.
   It follows the real turn structure (lead / surpass / pivot / copy, pips, initiative, ambitions,
   battle dice, court, chapters) closely enough to drive the screens. Map data and dice faces are
   placeholders until the full build. Load with <script src="mock.js"></script>; exposes window.VoidMock. */
(function () {
  const RES = ["alloy", "fuel", "arms", "artifact", "psi"];
  const RES_INFO = {
    alloy: { name: "Alloy", color: "#b9772f", glyph: "▣" },
    fuel: { name: "Fuel", color: "#d8b13a", glyph: "◍" },
    arms: { name: "Arms", color: "#d0483b", glyph: "✦" },
    artifact: { name: "Artifact", color: "#3fb4b0", glyph: "◈" },
    psi: { name: "Psi", color: "#c05bd6", glyph: "◉" },
  };
  const SUITS = {
    governance: { name: "Governance", color: "#4f7fd9", actions: ["tax", "repair", "influence"] },
    warfare: { name: "Warfare", color: "#d0483b", actions: ["battle", "move", "secure"] },
    industry: { name: "Industry", color: "#d98a2b", actions: ["build", "repair"] },
    transit: { name: "Transit", color: "#3aa57a", actions: ["move", "influence"] },
  };
  const AMBITIONS = {
    magnate: { name: "Magnate", counts: "Alloy + Fuel", short: "Most alloy and fuel" },
    despot: { name: "Despot", counts: "Captives", short: "Most captives" },
    conqueror: { name: "Conqueror", counts: "Trophies", short: "Most trophies" },
    curator: { name: "Curator", counts: "Artifacts", short: "Most artifacts" },
    seer: { name: "Seer", counts: "Psi", short: "Most psi" },
  };
  // Card number -> ambition it can declare (2..6). 1 = none, 7 = any.
  const NUM_AMBITION = { 2: "magnate", 3: "despot", 4: "conqueror", 5: "curator", 6: "seer" };
  const PIPS = {
    governance: { 1: 4, 2: 4, 3: 3, 4: 3, 5: 2, 6: 2, 7: 1 },
    warfare: { 1: 3, 2: 3, 3: 2, 4: 2, 5: 2, 6: 2, 7: 1 },
    industry: { 1: 4, 2: 4, 3: 3, 4: 3, 5: 2, 6: 2, 7: 1 },
    transit: { 1: 4, 2: 4, 3: 3, 4: 3, 5: 2, 6: 2, 7: 1 },
  };
  const COLORS = [
    { id: "amber", name: "Amber", hex: "#f2a531" },
    { id: "cyan", name: "Cyan", hex: "#35c1e0" },
    { id: "rose", name: "Rose", hex: "#e8577e" },
    { id: "ivory", name: "Ivory", hex: "#e9e2cf" },
  ];
  const NAMES = ["You", "Vesk", "Ondra", "Tamsin"];

  // Placeholder dice. Symbols: hit (damage a ship/then building), self (hit your own ship),
  // intercept (defender fresh ships hit you, once per battle), bhit (hit a building), key (raid point).
  const DICE = {
    skirmish: [[], [], [], ["hit"], ["hit"], ["hit"]],
    assault: [["hit"], ["hit", "self"], ["hit", "hit"], ["hit", "hit", "self"], ["hit", "intercept"], ["self", "hit", "hit"]],
    raid: [["key"], ["key", "key"], ["key", "intercept"], ["bhit", "key"], ["bhit", "self"], ["key", "self"]],
  };

  // Council (court) cards for the demo. Real deck comes in the full build.
  const COURT = [
    { id: "g01", kind: "syndicate", suit: "alloy", name: "Foundry Loyalists", raid: 2, text: "You may spend any resource as Alloy. Keep this if you provoke Infamy." },
    { id: "g02", kind: "syndicate", suit: "fuel", name: "Tanker Consortium", raid: 1, text: "Refine (Build): gain 1 Fuel." },
    { id: "g03", kind: "syndicate", suit: "arms", name: "Mercenary Wing", raid: 2, text: "Prelude: discard to place 3 ships in a system you control." },
    { id: "g04", kind: "syndicate", suit: "artifact", name: "Vault Wardens", raid: 2, text: "When scoring Curator, count 1 extra." },
    { id: "g05", kind: "syndicate", suit: "psi", name: "Choir of Static", raid: 1, text: "Prelude: Copy the lead card's action twice." },
    { id: "g06", kind: "syndicate", suit: "alloy", name: "Dockwright Union", raid: 1, text: "Prelude: place beside a played Industry card; take it into your hand at round end." },
    { id: "g07", kind: "syndicate", suit: "arms", name: "Gunline Cartel", raid: 2, text: "In battle, collect 1 extra die." },
    { id: "s01", kind: "signal", name: "Uprising Broadcast", text: "When secured: place 1 ship in each system of a sector. Discard." },
    { id: "s02", kind: "signal", name: "Census Leak", text: "When secured: each rival gives you 1 captive. Discard." },
    { id: "g08", kind: "syndicate", suit: "fuel", name: "Slipstream Pilots", raid: 1, text: "Your moves from any system you control may Slipstream." },
  ];
  const LEADERS = [
    { id: "l1", name: "The Matriarch", text: "Revered. After defending, you may influence if the attacker took trophies.", res: ["artifact", "psi"] },
    { id: "l2", name: "The Oracle", text: "Attuned. When you Copy or Pivot to tax, gain 1 Psi as well.", res: ["psi", "artifact"] },
  ];
  const LEGACIES = [
    { id: "x1", name: "Machine Clergy", text: "Summon (Build): once per turn, build a ship at any city you control." },
    { id: "x2", name: "Living Hulls", text: "Repair also readies one adjacent ship." },
  ];

  function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  function buildMap() {
    // 6 sectors in a ring around an empty core. Each sector: 1 gate (inner) + 3 planets (outer).
    const types = [
      ["arms", "fuel", "alloy"], ["artifact", "psi", "fuel"], ["alloy", "arms", "artifact"],
      ["psi", "alloy", "fuel"], ["fuel", "artifact", "arms"], ["artifact", "psi", "alloy"],
    ];
    const slots = [[2, 1, 2], [1, 2, 1], [2, 1, 1], [1, 2, 2], [2, 1, 1], [1, 1, 2]];
    const brokenBorders = new Set(["2b-2c", "4a-4b", "6b-6c"]); // thick borders: no adjacency
    const systems = [], sectors = [];
    for (let s = 0; s < 6; s++) {
      const sid = s + 1, mid = -90 + s * 60 + 30; // degrees, sector centre angle
      const gate = { id: `g${sid}`, kind: "gate", sector: sid, angle: mid, r: 0.42, x: 0, y: 0, adj: [] };
      systems.push(gate);
      const planets = ["a", "b", "c"].map((L, i) => ({
        id: `${sid}${L}`, kind: "planet", sector: sid, type: types[s][i], slots: slots[s][i],
        angle: mid - 19 + i * 19, r: 0.8, x: 0, y: 0, adj: [],
      }));
      systems.push(...planets);
      sectors.push({ id: sid, angle: mid, gate: gate.id, planets: planets.map((p) => p.id), out: false });
    }
    for (const sy of systems) { const a = (sy.angle * Math.PI) / 180; sy.x = Math.cos(a) * sy.r; sy.y = Math.sin(a) * sy.r; }
    const byId = Object.fromEntries(systems.map((s) => [s.id, s]));
    const link = (a, b) => { if (!byId[a].adj.includes(b)) byId[a].adj.push(b); if (!byId[b].adj.includes(a)) byId[b].adj.push(a); };
    for (let s = 1; s <= 6; s++) {
      const n = (s % 6) + 1;
      link(`g${s}`, `g${n}`);
      for (const L of "abc") link(`g${s}`, `${s}${L}`);
      if (!brokenBorders.has(`${s}a-${s}b`)) link(`${s}a`, `${s}b`);
      if (!brokenBorders.has(`${s}b-${s}c`)) link(`${s}b`, `${s}c`);
      link(`${s}c`, `${n}a`); // across the sector line
    }
    return { systems, sectors, byId, center: { x: 0, y: 0, r: 0.22 } };
  }

  function createGame(opts = {}) {
    const listeners = {};
    const emit = (type, data) => { (listeners[type] || []).forEach((f) => f(data)); if (type !== "change") { (listeners["*"] || []).forEach((f) => f(type, data)); (listeners.change || []).forEach((f) => f(type, data)); } };
    const game = { on(type, fn) { (listeners[type] = listeners[type] || []).push(fn); return game; }, botDelay: 700 };
    let rand;

    function deck() {
      const cards = [];
      for (const suit of Object.keys(SUITS)) for (let n = 1; n <= 7; n++) cards.push({ id: `${suit}-${n}`, suit, n, pips: PIPS[suit][n], ambition: n === 7 ? "any" : NUM_AMBITION[n] || null });
      return cards;
    }
    function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

    function reset(o = {}) {
      game.opts = { players: 4, leaders: true, ...opts, ...o };
      rand = rng(game.opts.seed || 7);
      const map = buildMap();
      if (game.opts.players < 4) { map.sectors[2].out = true; }
      if (game.opts.players < 3) { map.sectors[5].out = true; }
      const np = game.opts.players;
      const players = Array.from({ length: np }, (_, i) => ({
        id: i, name: NAMES[i], color: COLORS[i].hex, colorName: COLORS[i].name, bot: i > 0,
        renown: [0, 0, 0, 0][i], res: [], slots: 3, citiesLeft: 4, starportsLeft: 4, shipsLeft: 12, envoys: 10,
        trophies: [], captives: [], infamy: [], cards: [], hand: [], handCount: 6,
        leader: game.opts.leaders ? LEADERS[i % LEADERS.length] : null,
        legacies: game.opts.leaders ? [LEGACIES[i % LEGACIES.length]] : [],
      }));
      const pieces = {}; for (const s of map.systems) pieces[s.id] = { ships: {}, buildings: [] };
      const addShips = (sys, pid, n, dmg = 0) => { const e = (pieces[sys].ships[pid] = pieces[sys].ships[pid] || { fresh: 0, damaged: 0 }); e.fresh += n; e.damaged += dmg; };
      const addB = (sys, pid, kind, damaged = false) => pieces[sys].buildings.push({ owner: pid, kind, damaged });
      // Fixed demo opening: each player holds a home area.
      const homes = [["1a", "1c", "g1"], ["3a", "4a", "g3"], ["5b", "5c", "g5"], ["6a", "2a", "g6"]];
      players.forEach((p, i) => {
        const [A, B, C] = homes[i];
        addShips(A, i, 3); addB(A, i, "city"); addShips(B, i, 3); addB(B, i, "starport"); addShips(C, i, 2);
        p.res = [map.byId[A].type, map.byId[B].type];
      });
      // Some mid-game texture so screens are not empty.
      addShips("2b", 1, 2, 1); addShips("2b", 0, 1); addB("2b", 1, "city", true);
      addShips("g2", 0, 2); if (np > 2) addShips("g4", 2, 1, 1); addB("4b", 0, "city");
      if (np > 2) { addShips("6c", 2, 2); addB("6c", 2, "starport"); }
      players[0].citiesLeft = 3; players[0].slots = 4; players[0].res.push("fuel", "psi");
      players[1].trophies.push({ owner: 0, kind: "ship" }); players[0].captives.push(...[1, 2].filter((x) => x < np));
      players[0].cards.push({ ...COURT[1] }); players[1].cards.push({ ...COURT[6] });
      if (np > 2) players[2].infamy.push("arms");
      players.forEach((p, i) => (p.renown = [6, 9, 4, 7][i] || 0));

      const actionDeck = shuffle(deck().filter((c) => np === 4 || (c.n !== 1 && c.n !== 7)));
      players.forEach((p) => (p.hand = actionDeck.splice(0, 6)));
      players.forEach((p) => (p.handCount = p.hand.length));
      const courtDeck = shuffle(COURT.slice(2).map((c) => ({ ...c })));
      const court = courtDeck.splice(0, np === 2 ? 3 : 4).map((card, i) => ({ card, envoys: i === 0 ? { 0: 1, 1: 2 } : i === 2 && np > 2 ? { 2: 1 } : {} }));

      game.map = map;
      game.state = {
        chapter: 2, round: 1, initiative: 0, seized: null, phase: "lead", turn: 0,
        lead: null, played: [], pips: 0, pipActions: [], acting: null,
        players, pieces, court, courtDeck, actionDeck, courtDiscard: [],
        ambitions: { magnate: [], despot: [{ hi: 5, lo: 3 }], conqueror: [], curator: [], seer: [] },
        markers: [{ hi: 9, lo: 4, flipped: false }, { hi: 6, lo: 2, flipped: true }],
        zero: false, dice: null, log: [], winAt: np === 4 ? 27 : np === 3 ? 30 : 33,
      };
      log("Chapter 2 begins. You hold the initiative.");
      emit("reset", game.state);
    }

    function log(text, pid) { game.state.log.unshift({ text, pid, t: Date.now() }); if (game.state.log.length > 60) game.state.log.pop(); emit("log", { text, pid }); }
    const S = () => game.state;
    const P = (pid) => S().players[pid];
    const ctrl = (sys) => { // controller pid or null: most fresh ships, ties -> none
      const sh = S().pieces[sys].ships; let best = null, bn = 0, tie = false;
      for (const [pid, e] of Object.entries(sh)) { if (e.fresh > bn) { best = +pid; bn = e.fresh; tie = false; } else if (e.fresh === bn && bn > 0) tie = true; }
      return tie || bn === 0 ? null : best;
    };
    game.controller = ctrl;
    game.hasPiece = (sys, pid) => { const p = S().pieces[sys]; return !!(p.ships[pid] && (p.ships[pid].fresh + p.ships[pid].damaged)) || p.buildings.some((b) => b.owner === pid); };
    game.freeSlots = (sys) => (game.map.byId[sys].slots || 0) - S().pieces[sys].buildings.length;
    const inPlay = (sys) => !game.map.sectors[game.map.byId[sys].sector - 1].out;
    game.inPlay = inPlay;
    // Score preview for an ambition: [{pid, count}] sorted.
    game.ambitionCounts = (amb) => S().players.map((p) => {
      const all = [...p.res, ...p.cards.filter((c) => c.suit).map((c) => c.suit)];
      const c = amb === "magnate" ? all.filter((r) => r === "alloy" || r === "fuel").length : amb === "despot" ? p.captives.length : amb === "conqueror" ? p.trophies.length : amb === "curator" ? all.filter((r) => r === "artifact").length : all.filter((r) => r === "psi").length;
      return { pid: p.id, count: c };
    }).sort((a, b) => b.count - a.count);

    // ---- Card play --------------------------------------------------------
    // mode: lead | surpass | pivot | copy. Returns false if illegal.
    game.canPlay = (pid, card, mode) => {
      const st = S(); if (!card) return false;
      if (mode === "lead") return st.phase === "lead" && st.initiative === pid;
      if (st.phase !== "follow" || !st.lead) return false;
      if (mode === "surpass") return card.suit === st.lead.card.suit && card.n > (st.zero ? 0 : st.lead.card.n);
      if (mode === "pivot") return card.suit !== st.lead.card.suit;
      return mode === "copy";
    };
    game.playCard = (pid, cardId, mode, extra = {}) => {
      const st = S(), p = P(pid), idx = p.hand.findIndex((c) => c.id === cardId); if (idx < 0) return false;
      const card = p.hand[idx]; if (!game.canPlay(pid, card, mode)) return false;
      p.hand.splice(idx, 1); p.handCount = p.hand.length;
      const entry = { pid, card, mode, faceDown: mode === "copy" };
      if (extra.seize && st.seized == null && st.initiative !== pid && p.hand.length) {
        const sc = p.hand.shift(); p.handCount = p.hand.length; st.seized = pid; entry.seizeCard = sc; log(`${p.name} seizes the initiative.`, pid); emit("seize", { pid });
      }
      if (mode === "surpass" && card.n === 7 && st.seized == null && st.initiative !== pid) { st.seized = pid; emit("seize", { pid }); }
      st.played.push(entry);
      const actions = mode === "copy" ? st.lead.card : card;
      st.acting = { pid, suit: actions.suit, actions: SUITS[actions.suit].actions, pips: mode === "lead" || mode === "surpass" ? card.pips : 1 };
      if (mode === "lead") { st.lead = entry; st.zero = false; if (extra.declare && card.ambition) declare(extra.declare === true ? (card.ambition === "any" ? "magnate" : card.ambition) : extra.declare); }
      log(`${p.name} ${mode === "lead" ? (pid === 0 ? "lead" : "leads") : mode === "surpass" ? "surpasses with" : mode === "pivot" ? "pivots with" : "copies with"} ${mode === "copy" ? "a face-down card" : `${SUITS[card.suit].name} ${card.n}`}.`, pid);
      emit("play", entry);
      return true;
    };
    function declare(amb) {
      const st = S(); if (!st.markers.length || !st.ambitions[amb]) return false;
      st.markers.sort((a, b) => (b.flipped ? b.hi : b.lo) - (a.flipped ? a.hi : a.lo) || b.hi - a.hi);
      const m = st.markers.shift(); st.ambitions[amb].push(m); st.zero = true;
      log(`${P(st.acting ? st.acting.pid : st.initiative).name} declares ${AMBITIONS[amb].name}.`);
      emit("declare", { ambition: amb, marker: m }); return true;
    }
    game.declare = declare;

    // ---- Actions ----------------------------------------------------------
    game.legal = (type, pid = S().acting?.pid ?? 0) => {
      const st = S(), sys = game.map.systems.filter((s) => inPlay(s.id));
      switch (type) {
        case "build": return sys.filter((s) => game.hasPiece(s.id, pid) && (s.kind === "planet" && game.freeSlots(s.id) > 0)).map((s) => s.id);
        case "ship": return sys.filter((s) => st.pieces[s.id].buildings.some((b) => b.owner === pid && b.kind === "starport")).map((s) => s.id);
        case "move": return sys.filter((s) => (st.pieces[s.id].ships[pid]?.fresh || 0) + (st.pieces[s.id].ships[pid]?.damaged || 0) > 0).map((s) => s.id);
        case "battle": return sys.filter((s) => (st.pieces[s.id].ships[pid]?.fresh || 0) > 0 && (Object.keys(st.pieces[s.id].ships).some((o) => +o !== pid && st.pieces[s.id].ships[o].fresh + st.pieces[s.id].ships[o].damaged > 0) || st.pieces[s.id].buildings.some((b) => b.owner !== pid))).map((s) => s.id);
        case "tax": return sys.filter((s) => st.pieces[s.id].buildings.some((b) => b.kind === "city" && (b.owner === pid || ctrl(s.id) === pid))).map((s) => s.id);
        case "repair": return sys.filter((s) => st.pieces[s.id].ships[pid]?.damaged || st.pieces[s.id].buildings.some((b) => b.owner === pid && b.damaged)).map((s) => s.id);
        case "influence": case "secure": return st.court.map((c, i) => i).filter((i) => type === "influence" || (st.court[i].envoys[pid] || 0) > Math.max(0, ...Object.entries(st.court[i].envoys).filter(([o]) => +o !== pid).map(([, n]) => n)));
        default: return [];
      }
    };
    game.moveTargets = (from, pid = S().acting?.pid ?? 0) => {
      const st = S(), hasPort = st.pieces[from].buildings.some((b) => b.owner === pid && b.kind === "starport");
      const out = new Set(game.map.byId[from].adj.filter(inPlay));
      if (hasPort) { // Slipstream: chain through gates not controlled by others
        const q = [...out].filter((s) => game.map.byId[s].kind === "gate" && (ctrl(s) == null || ctrl(s) === pid));
        while (q.length) { const g = q.shift(); for (const n of game.map.byId[g].adj.filter(inPlay)) if (!out.has(n) && n !== from) { out.add(n); if (game.map.byId[n].kind === "gate" && (ctrl(n) == null || ctrl(n) === pid)) q.push(n); } }
      }
      // out-of-play sectors join neighbouring gates
      for (const sec of game.map.sectors.filter((x) => x.out)) { const g = game.map.byId[sec.gate]; if (g.adj.includes(from)) g.adj.filter((x) => x !== from && inPlay(x) && game.map.byId[x].kind === "gate").forEach((x) => out.add(x)); }
      out.delete(from); return [...out];
    };
    function spendPip(name) { const a = S().acting; if (!a || a.pips <= 0) return false; a.pips--; return true; }
    game.pipsLeft = () => S().acting?.pips || 0;

    game.build = (kind, sys, pid = S().acting.pid) => {
      if (!spendPip()) return false; const st = S(), p = P(pid), dmg = ctrl(sys) != null && ctrl(sys) !== pid;
      if (kind === "ship") { const e = (st.pieces[sys].ships[pid] = st.pieces[sys].ships[pid] || { fresh: 0, damaged: 0 }); dmg ? e.damaged++ : e.fresh++; p.shipsLeft--; }
      else { st.pieces[sys].buildings.push({ owner: pid, kind, damaged: dmg }); if (kind === "city") { p.citiesLeft--; p.slots = Math.min(6, p.slots + 1); } else p.starportsLeft--; }
      log(`${p.name} builds a ${kind} at ${sys}.`, pid); emit("build", { pid, kind, sys, damaged: dmg }); return true;
    };
    game.move = (from, to, n, pid = S().acting.pid) => {
      const st = S(), e = st.pieces[from].ships[pid]; if (!e || !spendPip()) return false;
      n = Math.min(n, e.fresh + e.damaged); const f = Math.min(n, e.fresh), d = n - f; e.fresh -= f; e.damaged -= d;
      const t = (st.pieces[to].ships[pid] = st.pieces[to].ships[pid] || { fresh: 0, damaged: 0 }); t.fresh += f; t.damaged += d;
      log(`${P(pid).name} moves ${n} ship${n > 1 ? "s" : ""} ${from} → ${to}.`, pid); emit("move", { pid, from, to, n, fresh: f, damaged: d }); return true;
    };
    game.tax = (sys, pid = S().acting.pid) => {
      const st = S(), b = st.pieces[sys].buildings.find((x) => x.kind === "city" && (x.owner === pid || ctrl(sys) === pid)); if (!b || !spendPip()) return false;
      const p = P(pid), type = game.map.byId[sys].type; let gained = null;
      if (p.res.length < p.slots) { p.res.push(type); gained = type; }
      if (b.owner !== pid) { const r = P(b.owner); if (r.envoys > 0) { r.envoys--; p.captives.push(b.owner); } }
      log(`${p.name} taxes ${sys}${gained ? ` for ${RES_INFO[type].name}` : ""}.`, pid); emit("tax", { pid, sys, res: gained, rival: b.owner !== pid ? b.owner : null }); return true;
    };
    game.repair = (sys, pid = S().acting.pid) => {
      const st = S(), e = st.pieces[sys].ships[pid]; if (!spendPip()) return false;
      if (e && e.damaged) { e.damaged--; e.fresh++; } else { const b = st.pieces[sys].buildings.find((x) => x.owner === pid && x.damaged); if (b) b.damaged = false; }
      log(`${P(pid).name} repairs at ${sys}.`, pid); emit("repair", { pid, sys }); return true;
    };
    game.influence = (i, pid = S().acting.pid) => {
      const st = S(), p = P(pid); if (p.envoys <= 0 || !spendPip()) return false;
      p.envoys--; st.court[i].envoys[pid] = (st.court[i].envoys[pid] || 0) + 1;
      log(`${p.name} sends an envoy to ${st.court[i].card.name}.`, pid); emit("influence", { pid, index: i }); return true;
    };
    game.secure = (i, pid = S().acting.pid) => {
      if (!game.legal("secure", pid).includes(i) || !spendPip()) return false;
      const st = S(), p = P(pid), slot = st.court[i];
      for (const [o, n] of Object.entries(slot.envoys)) { if (+o === pid) p.envoys += n; else for (let k = 0; k < n; k++) p.captives.push(+o); }
      if (slot.card.kind === "signal") st.courtDiscard.push(slot.card); else p.cards.push(slot.card);
      const taken = slot.card; st.court[i] = { card: st.courtDeck.shift() || { id: "x", kind: "signal", name: "Static", text: "Nothing." }, envoys: {} };
      log(`${p.name} secures ${taken.name}.`, pid); emit("secure", { pid, index: i, card: taken, replacement: st.court[i].card }); return true;
    };
    // dice: {skirmish, assault, raid}. Resolves fully; returns the battle report.
    game.battle = (sys, defender, dice, pid = S().acting.pid) => {
      const st = S(); if (!spendPip()) return false;
      const roll = []; for (const k of ["skirmish", "assault", "raid"]) for (let i = 0; i < (dice[k] || 0); i++) roll.push({ type: k, face: DICE[k][Math.floor(rand() * 6)] });
      const count = (sym) => roll.reduce((n, r) => n + r.face.filter((f) => f === sym).length, 0);
      const A = st.pieces[sys].ships[pid], D = st.pieces[sys].ships[defender] || { fresh: 0, damaged: 0 };
      const hitShips = (e, n, taker, owner) => { let dealt = 0; while (n-- > 0 && e.fresh + e.damaged > 0) { if (e.fresh) { e.fresh--; e.damaged++; } else { e.damaged--; P(taker).trophies.push({ owner, kind: "ship" }); } dealt++; } return n + 1; };
      const selfHits = count("self"), intercept = count("intercept") ? D.fresh : 0;
      hitShips(A, selfHits + intercept, defender, pid);
      let left = count("hit"); left = Math.max(0, hitShips(D, left, pid, defender));
      let bh = count("bhit") + left; const blds = st.pieces[sys].buildings.filter((b) => b.owner === defender), destroyed = [];
      while (bh-- > 0 && blds.length) { const b = blds[0]; if (!b.damaged) b.damaged = true; else { st.pieces[sys].buildings.splice(st.pieces[sys].buildings.indexOf(b), 1); blds.shift(); P(pid).trophies.push({ owner: defender, kind: b.kind }); destroyed.push(b.kind); } }
      let keys = count("key"); const stolen = [];
      while (keys > 0 && A.fresh + A.damaged > 0 && P(defender).res.length) { stolen.push(P(defender).res.pop()); keys--; }
      if (P(pid).res.length + stolen.length <= P(pid).slots) P(pid).res.push(...stolen);
      const report = { pid, defender, sys, roll, selfHits, intercept, hits: count("hit"), bhits: count("bhit"), keys: count("key"), destroyed, stolen };
      st.dice = report; log(`${P(pid).name} battles ${P(defender).name} at ${sys}.`, pid); emit("battle", report); return report;
    };

    // ---- Turn flow --------------------------------------------------------
    game.endTurn = async () => {
      const st = S(); if (!st.acting) return;
      const pid = st.acting.pid; st.acting = null; emit("turn-end", { pid });
      if (st.phase === "lead") st.phase = "follow";
      const order = turnOrder();
      const nextIdx = order.indexOf(pid) + 1;
      for (let i = nextIdx; i < order.length; i++) {
        const q = order[i]; if (!P(q).hand.length) continue;
        st.turn = q; emit("turn", { pid: q });
        if (!P(q).bot) return; // your turn
        await sleep(game.botDelay); botPlay(q); await sleep(game.botDelay * 0.6); st.acting = null;
      }
      endRound();
    };
    function turnOrder() { const n = S().players.length, s = S().initiative; return Array.from({ length: n }, (_, i) => (s + i) % n); }
    game.turnOrder = turnOrder;
    function botPlay(q) {
      const st = S(), p = P(q);
      if (!p.hand.length) return false;
      if (st.phase === "lead") { const c = p.hand[Math.floor(rand() * p.hand.length)]; game.playCard(q, c.id, "lead", { declare: rand() < 0.3 }); }
      else {
      let card = p.hand.find((c) => game.canPlay(q, c, "surpass")); let mode = "surpass";
      if (!card) { card = p.hand.find((c) => game.canPlay(q, c, "pivot")); mode = "pivot"; }
      if (!card) { card = p.hand[0]; mode = "copy"; }
      game.playCard(q, card.id, mode);
      }
      const a = st.acting; if (!a) return false; let guard = 8;
      while (a.pips > 0 && guard--) {
        const act = a.actions[Math.floor(rand() * a.actions.length)];
        if (act === "move") { const f = game.legal("move", q)[0]; const t = f && game.moveTargets(f, q)[0]; if (f && t) game.move(f, t, 1, q); else a.pips--; }
        else if (act === "build") { const t = game.legal("build", q)[0]; if (t && P(q).citiesLeft) game.build("city", t, q); else { const s = game.legal("ship", q)[0]; s ? game.build("ship", s, q) : a.pips--; } }
        else if (act === "tax") { const t = game.legal("tax", q)[0]; t ? game.tax(t, q) : a.pips--; }
        else if (act === "influence") game.influence(Math.floor(rand() * st.court.length), q);
        else if (act === "secure") { const t = game.legal("secure", q)[0]; t != null ? game.secure(t, q) : a.pips--; }
        else if (act === "battle") { const t = game.legal("battle", q)[0]; if (t) { const d = Object.keys(st.pieces[t].ships).map(Number).find((o) => o !== q) ?? st.pieces[t].buildings.find((b) => b.owner !== q)?.owner; d != null ? game.battle(t, d, { skirmish: 1, assault: 1 }, q) : a.pips--; } else a.pips--; }
        else if (act === "repair") { const t = game.legal("repair", q)[0]; t ? game.repair(t, q) : a.pips--; }
      }
    }
    function endRound() {
      const st = S();
      let next = st.initiative;
      if (st.seized != null) next = st.seized;
      else { const sur = st.played.filter((e) => e.mode === "surpass").sort((a, b) => b.card.n - a.card.n)[0]; if (sur) next = sur.pid; }
      const changed = next !== st.initiative; st.initiative = next;
      emit("round-end", { played: st.played, initiative: next, changed });
      st.actionDeck.push(...st.played.flatMap((e) => (e.seizeCard ? [e.card, e.seizeCard] : [e.card]))); st.played = []; st.lead = null; st.seized = null; st.zero = false; st.round++;
      if (st.players.every((p) => !p.hand.length)) return game.endChapter();
      st.phase = "lead"; st.turn = next; log(`${P(next).name} has the initiative.`);
      emit("turn", { pid: next });
      if (!P(next).hand.length) return game.pass();
      if (P(next).bot) { (async () => { await sleep(game.botDelay); botPlay(next); await sleep(game.botDelay * 0.6); game.endTurn(); })(); }
    }
    game.pass = () => { const st = S(); const order = turnOrder(); const nxt = order.slice(1).find((q) => P(q).hand.length); if (nxt != null) st.initiative = nxt; log(`${P(st.turn).name} passes the initiative.`); endRound(); };
    game.endChapter = () => {
      const st = S(), results = [];
      for (const [amb, markers] of Object.entries(st.ambitions)) {
        if (!markers.length) continue;
        const hi = markers.reduce((n, m) => n + (m.flipped ? m.hi + 0 : m.hi), 0), lo = markers.reduce((n, m) => n + m.lo, 0);
        const c = game.ambitionCounts(amb).filter((x) => x.count > 0);
        if (!c.length) { results.push({ amb, first: [], second: [] }); continue; }
        const top = c.filter((x) => x.count === c[0].count);
        let first = [], second = [];
        if (top.length > 1) second = top; else { first = top; const rest = c.filter((x) => x.count < c[0].count); const sec = rest.filter((x) => rest.length && x.count === rest[0].count); if (sec.length === 1) second = sec; }
        first.forEach((x) => (P(x.pid).renown += hi)); second.forEach((x) => (P(x.pid).renown += lo));
        results.push({ amb, hi, lo, first: first.map((x) => x.pid), second: second.map((x) => x.pid) });
      }
      for (const k of Object.keys(st.ambitions)) { st.markers.push(...st.ambitions[k]); st.ambitions[k] = []; }
      const nf = st.markers.filter((m) => !m.flipped).sort((a, b) => a.lo - b.lo)[0]; if (nf) nf.flipped = true;
      const winner = st.players.find((p) => p.renown >= st.winAt);
      log(`Chapter ${st.chapter} scored.`); emit("score", { results, winner: winner ? winner.id : null });
      st.chapter++; st.round = 1; st.phase = "lead"; st.actionDeck.push(...st.played.flatMap((e) => (e.seizeCard ? [e.card, e.seizeCard] : [e.card])), ...st.players.flatMap((p) => p.hand)); st.played = []; st.lead = null; st.acting = null; st.actionDeck = shuffle(st.actionDeck);
      st.players.forEach((p) => { p.hand = st.actionDeck.splice(0, 6); p.handCount = 6; });
      st.turn = st.initiative;
      emit("chapter", { chapter: st.chapter });
      emit("turn", { pid: st.initiative });
      if (P(st.initiative).bot) { (async () => { await sleep(game.botDelay); botPlay(st.initiative); await sleep(game.botDelay * 0.6); game.endTurn(); })(); }
    };
    // Demo helpers
    game.demo = {
      battle() { const st = S(); st.acting = st.acting || { pid: 0, suit: "warfare", actions: SUITS.warfare.actions, pips: 3 }; st.acting.pips++; return game.battle("2b", 1, { skirmish: 1, assault: 1, raid: 1 }); },
      score() { return game.endChapter(); },
      cheat() { const p = P(0); p.res = ["alloy", "fuel", "arms", "artifact", "psi"].slice(0, p.slots); emit("cheat", {}); },
      nudge(from, to) { emit("nudge", { from, to }); },
    };
    game.reset = reset;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    reset();
    return game;
  }

  window.VoidMock = { createGame, RES, RES_INFO, SUITS, AMBITIONS, COLORS, DICE, COURT, LEADERS, LEGACIES };
})();
