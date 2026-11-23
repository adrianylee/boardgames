// Shared throwaway game model for the Catan prototypes. Base game with optional Seafarers and Cities & Knights.
// Geometry is in hex-size units (pointy-top, circumradius 1); consumers scale x/y to pixels or world units.
(function () {
  const RES = ["brick", "lumber", "wool", "grain", "ore"];
  const COMM = ["paper", "cloth", "coin"];
  const TERRAIN = { F: "forest", P: "pasture", W: "fields", H: "hills", M: "mountains", D: "desert", G: "gold", S: "sea" };
  const YIELD = { forest: "lumber", pasture: "wool", fields: "grain", hills: "brick", mountains: "ore" };
  const CITY_COMM = { forest: "paper", pasture: "cloth", mountains: "coin" };
  const TRACKS = { trade: "cloth", politics: "coin", science: "paper" };
  const TRACK_COLOR = { trade: "yellow", politics: "blue", science: "green" };
  const TRACK_NAMES = {
    trade: ["Market", "Trading House", "Merchant Guild", "Bank", "Great Exchange"],
    politics: ["Town Hall", "Church", "Fortress", "Cathedral", "High Assembly"],
    science: ["Abbey", "Library", "Aqueduct", "Theater", "University"],
  };
  const COST = {
    road: { brick: 1, lumber: 1 }, ship: { lumber: 1, wool: 1 },
    settlement: { brick: 1, lumber: 1, wool: 1, grain: 1 }, city: { grain: 2, ore: 3 },
    knight: { wool: 1, ore: 1 }, activate: { grain: 1 }, promote: { wool: 1, ore: 1 },
    wall: { brick: 2 }, dev: { ore: 1, wool: 1, grain: 1 },
  };
  const EVENT_FACES = ["ship", "ship", "ship", "trade", "politics", "science"];
  const PROGRESS = {
    science: [["Alchemist", "Choose the result of both production dice."], ["Inventor", "Swap two number tokens."], ["Crane", "Build a city improvement for one commodity less."], ["Irrigation", "Take 2 grain for each fields hex you border."], ["Medicine", "Upgrade to a city for 2 ore and 1 grain."], ["Mining", "Take 2 ore for each mountains hex you border."], ["Engineer", "Build a city wall for free."], ["Printer", "1 victory point. Play at once."], ["Road Building", "Build 2 roads (or ships) for free."], ["Smith", "Promote 2 knights for free."]],
    trade: [["Merchant", "Place the merchant. Trade that resource 2:1. Worth 1 VP while held."], ["Merchant Fleet", "Trade one resource or commodity 2:1 this turn."], ["Resource Monopoly", "Each player gives you up to 2 of one resource."], ["Trade Monopoly", "Each player gives you 1 of one commodity."], ["Commercial Harbor", "Swap a resource for a commodity with each player."], ["Master Merchant", "Take 2 cards from a player with more VP."]],
    politics: [["Bishop", "Move the robber and steal from each player on the hex."], ["Diplomat", "Move an open road."], ["Deserter", "An opponent removes a knight; you place one of equal strength."], ["Intrigue", "Displace an opponent's knight on your road."], ["Saboteur", "Players with as many VP as you discard half."], ["Spy", "Take a progress card from an opponent."], ["Warlord", "Activate all your knights for free."], ["Wedding", "Players with more VP give you 2 cards."], ["Constitution", "1 victory point. Play at once."]],
  };
  const DEV = ["Knight", "Knight", "Knight", "Victory Point", "Road Building", "Year of Plenty", "Monopoly"];
  // Odd-r offset rows. Main island on the left (the classic 19); two small islands to the east appear with Seafarers.
  const MAP = [
    "SSSSSSSSSSS",
    "SSFPWSSSMWS",
    "SSHMFPSSSGS",
    "SPWDFHSSSSS",
    "SSMWPFSSSHS",
    "SSFHWSSSWPS",
    "SSSSSSSSSSS",
  ];
  const NUMS = [10, 2, 9, 12, 6, 4, 10, 9, 11, 3, 8, 8, 3, 4, 5, 5, 6, 11, 4, 9, 6, 5, 10, 8, 3];
  const HARBORS = ["3:1", "brick", "3:1", "lumber", "wool", "3:1", "grain", "ore", "3:1"];
  // CATAN 5-6 Player Extension (options.players > 4): 30 land hexes in rows of 3-4-5-6-5-4-3 (6 forest, 6 pasture,
  // 6 fields, 5 hills, 5 mountains, 2 deserts), 28 number tokens, 11 harbors. Seafarers adds three small islands to the east.
  const MAP6 = [
    "SSSSSSSSSSSSS",
    "SSFPWSSSSMWSS",
    "SSHMFPSSSSGPS",
    "SPWDFHSSSSSSS",
    "SFPWHMWSSHFSS",
    "SMWPFDSSSWSSS",
    "SSHFWPSSSSSSS",
    "SSMHMSSSSPHWS",
    "SSSSSSSSSSSSS",
  ];
  const NUMS6 = [11, 8, 5, 8, 3, 2, 8, 4, 10, 3, 9, 9, 2, 6, 4, 5, 12, 5, 4, 10, 3, 11, 6, 12, 11, 9, 10, 6];
  const NUMS6_ISLANDS = [4, 10, 5, 9, 8, 3, 6, 11, 5, 9];
  const HARBORS6 = ["3:1", "brick", "wool", "3:1", "lumber", "3:1", "grain", "wool", "3:1", "ore", "3:1"];
  const PLAYERS = [
    { name: "You", color: "#d6392f", human: true },
    { name: "Mara", color: "#2f6fd6" },
    { name: "Teo", color: "#ee8f22" },
    { name: "Ines", color: "#f3efe4" },
  ];
  const PLAYERS6 = [...PLAYERS, { name: "Noor", color: "#8a4fd0" }, { name: "Kai", color: "#7a4a2a" }];
  const pips = (n) => (n ? 6 - Math.abs(7 - n) : 0);

  function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  function buildBoard(opts) {
    const six = opts.players > 4;
    const rows = (six ? MAP6 : MAP).map((r) => (opts.seafarers ? r : r.slice(0, six ? 8 : 7)));
    const S3 = Math.sqrt(3);
    const hexes = [];
    rows.forEach((row, r) => [...row].forEach((ch, c) => {
      hexes.push({ id: hexes.length, row: r, col: c, x: S3 * (c + 0.5 * (r & 1)), y: 1.5 * r, terrain: TERRAIN[ch], land: ch !== "S", number: null, island: null, corners: [], edges: [], nbrs: [] });
    }));
    let ni = 0;
    if (!six) hexes.forEach((h) => { if (h.land && h.terrain !== "desert") h.number = NUMS[ni++ % NUMS.length]; });
    const at = (r, c) => hexes.find((h) => h.row === r && h.col === c);
    hexes.forEach((h) => {
      const odd = h.row & 1;
      const d = odd ? [[0, 1], [0, -1], [-1, 0], [-1, 1], [1, 0], [1, 1]] : [[0, 1], [0, -1], [-1, -1], [-1, 0], [1, -1], [1, 0]];
      h.nbrs = d.map(([dr, dc]) => at(h.row + dr, h.col + dc)).filter(Boolean).map((n) => n.id);
    });
    let isl = 0;
    hexes.forEach((h) => {
      if (!h.land || h.island !== null) return;
      const stack = [h]; h.island = isl;
      while (stack.length) { const cur = stack.pop(); cur.nbrs.forEach((id) => { const n = hexes[id]; if (n.land && n.island === null) { n.island = isl; stack.push(n); } }); }
      isl++;
    });
    const vmap = {}, emap = {};
    const vkey = (x, y) => Math.round(x * 100) + "," + Math.round(y * 100);
    hexes.forEach((h) => {
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 180) * (60 * i - 30);
        const x = h.x + Math.cos(a), y = h.y + Math.sin(a), k = vkey(x, y);
        if (!vmap[k]) vmap[k] = { id: k, x, y, hexes: [], edges: [], nbrs: [] };
        vmap[k].hexes.push(h.id); h.corners.push(k);
      }
      for (let i = 0; i < 6; i++) {
        const a = h.corners[i], b = h.corners[(i + 1) % 6], k = a < b ? a + "|" + b : b + "|" + a;
        if (!emap[k]) {
          const va = vmap[a], vb = vmap[b];
          emap[k] = { id: k, a, b, x: (va.x + vb.x) / 2, y: (va.y + vb.y) / 2, angle: Math.atan2(vb.y - va.y, vb.x - va.x), hexes: [] };
          va.edges.push(k); vb.edges.push(k); va.nbrs.push(b); vb.nbrs.push(a);
        }
        emap[k].hexes.push(h.id); h.edges.push(k);
      }
    });
    const vertices = Object.values(vmap), edges = Object.values(emap);
    vertices.forEach((v) => { v.land = v.hexes.some((id) => hexes[id].land); v.coast = v.land && v.hexes.some((id) => !hexes[id].land); v.island = v.land ? hexes[v.hexes.find((id) => hexes[id].land)].island : null; });
    edges.forEach((e) => {
      e.land = e.hexes.some((id) => hexes[id].land);
      e.sea = e.hexes.length === 2 && e.hexes.some((id) => !hexes[id].land);
    });
    const main = at(3, 3).island;
    const mains = hexes.filter((h) => h.island === main);
    if (six) { let a = 0, b = 0; hexes.forEach((h) => { if (h.land && h.terrain !== "desert") h.number = h.island === main ? NUMS6[a++ % NUMS6.length] : NUMS6_ISLANDS[b++ % NUMS6_ISLANDS.length]; }); }
    const cx = mains.reduce((s, h) => s + h.x, 0) / mains.length, cy = six ? mains.reduce((s, h) => s + h.y, 0) / mains.length : 4.5;
    const coast = edges.filter((e) => e.hexes.length === 2 && e.hexes.some((id) => hexes[id].island === main) && e.hexes.some((id) => !hexes[id].land))
      .map((e) => ({ e, ang: Math.atan2(e.y - cy, e.x - cx) })).sort((p, q) => p.ang - q.ang);
    const harborTypes = six ? HARBORS6 : HARBORS;
    const harbors = harborTypes.map((type, i) => {
      const e = coast[Math.floor((i * coast.length) / harborTypes.length)].e;
      return { edge: e.id, type, sea: e.hexes.find((id) => !hexes[id].land), land: e.hexes.find((id) => hexes[id].land), vertices: [e.a, e.b], x: e.x, y: e.y };
    });
    const xs = vertices.map((v) => v.x), ys = vertices.map((v) => v.y);
    return { hexes, vertices, edges, vmap, emap, harbors, mainIsland: main, bounds: { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) } };
  }

  function createGame(options) {
    const listeners = {};
    const game = { RES, COMM, COST, TRACKS, TRACK_COLOR, TRACK_NAMES, PROGRESS, YIELD, CITY_COMM, pips, botDelay: 900 };
    let rand, geo, state, epoch = 0, specialDone = null, buildCount = 0;
    const emit = (type, data) => { (listeners[type] || []).forEach((f) => f(data)); (listeners["*"] || []).forEach((f) => f(type, data)); if (type !== "change") (listeners.change || []).forEach((f) => f(type, data)); };
    game.on = (type, f) => { (listeners[type] = listeners[type] || []).push(f); return () => game.off(type, f); };
    game.off = (type, f) => { listeners[type] = (listeners[type] || []).filter((g) => g !== f); };
    const log = (text, pid = null) => { const entry = { t: Date.now(), text, pid }; state.log.push(entry); if (state.log.length > 80) state.log.shift(); emit("log", entry); };
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const d6 = () => 1 + Math.floor(rand() * 6);
    const P = (pid) => state.players[pid];
    const ck = () => state.opts.citiesKnights;
    const sea = () => state.opts.seafarers;

    game.reset = (opts = {}) => {
      rand = rng(opts.seed || 7);
      const o = { seafarers: opts.seafarers ?? true, citiesKnights: opts.citiesKnights ?? true, players: opts.players > 4 ? 6 : 4 };
      epoch++;
      if (specialDone) { const done = specialDone; specialDone = null; done(); }
      geo = buildBoard(o);
      game.geo = geo;
      state = game.state = {
        opts: o, turn: 0, phase: "roll", dice: null, log: [], round: 4,
        buildings: {}, roads: {}, knights: {},
        robber: geo.hexes.find((h) => h.terrain === "desert").id,
        pirate: o.seafarers ? geo.hexes.find((h) => h.row === 3 && h.col === 7).id : null,
        special: null, winner: null,
        barbarian: { pos: 4, length: 7, attacks: 0 },
        longestRoad: 1, largestArmy: null, merchant: null,
        players: (o.players > 4 ? PLAYERS6 : PLAYERS).map((p, id) => ({
          id, ...p, res: Object.fromEntries(RES.map((r) => [r, 0])), comm: Object.fromEntries(COMM.map((c) => [c, 0])),
          improvements: { trade: 0, politics: 0, science: 0 }, progress: [], dev: [], army: 0, bonusVp: 0, bonus: [],
        })),
      };
      setup();
      emit("reset", state);
      return game;
    };

    function setup() {
      const seats = state.players.map((p) => p.id), order = [...seats, ...seats.slice().reverse()];
      const score = (v) => v.hexes.reduce((s, id) => s + pips(geo.hexes[id].number), 0) + (v.coast ? 0.5 : 0);
      order.forEach((pid, i) => {
        const cands = geo.vertices.filter((v) => v.island === geo.mainIsland && freeForSettlement(v.id) && (!(pid === 0 && i === 0 && sea()) || v.coast));
        cands.sort((a, b) => score(b) - score(a) + (rand() - 0.5) * 2);
        const v = cands[0];
        state.buildings[v.id] = { type: i >= seats.length && ck() ? "city" : "settlement", owner: pid, wall: false, metropolis: null };
        const e = v.edges.map((id) => geo.emap[id]).filter((e) => e.land && !state.roads[e.id] && !state.buildings[otherEnd(e, v.id)]).sort((a, b) => score(geo.vmap[otherEnd(b, v.id)]) - score(geo.vmap[otherEnd(a, v.id)]))[0];
        if (e) state.roads[e.id] = { owner: pid, kind: "road" };
        if (pid === 0 && i === 0 && sea()) {
          const s = v.edges.map((id) => geo.emap[id]).find((e) => e.sea && !state.roads[e.id]);
          if (s) state.roads[s.id] = { owner: 0, kind: "ship" };
        }
      });
      const myRoad = Object.entries(state.roads).find(([, r]) => r.owner === 0 && r.kind === "road");
      if (myRoad) {
        const e0 = geo.emap[myRoad[0]], mid = state.buildings[e0.a] ? e0.b : e0.a;
        const ext = geo.vmap[mid].edges.map((id) => geo.emap[id]).find((e) => e.land && !state.roads[e.id] && freeForSettlement(otherEnd(e, mid)));
        if (ext) state.roads[ext.id] = { owner: 0, kind: "road" };
      }
      if (!ck()) state.players.forEach((p, i) => { if (i < 2) { const sv = Object.keys(state.buildings).find((k) => state.buildings[k].owner === i); state.buildings[sv].type = "city"; } });
      if (ck()) {
        state.players.forEach((p) => {
          const end = Object.entries(state.roads).filter(([, r]) => r.owner === p.id && r.kind === "road").map(([id]) => geo.emap[id]).flatMap((e) => [e.a, e.b]).find((vid) => !state.buildings[vid] && geo.vmap[vid].land && !state.knights[vid]);
          if (end) state.knights[end] = { owner: p.id, level: p.id === 1 ? 2 : 1, active: p.id === 1 || p.id === 3 };
        });
      }
      const me = P(0);
      Object.assign(me.res, { brick: 3, lumber: 4, wool: 3, grain: 4, ore: 4 });
      if (ck()) {
        Object.assign(me.comm, { paper: 3, cloth: 1, coin: 2 });
        me.improvements = { trade: 1, politics: 0, science: 2 };
        me.progress = [card("politics", "Warlord"), card("science", "Irrigation")];
        P(1).improvements = { trade: 0, politics: 2, science: 0 }; P(2).improvements = { trade: 2, politics: 0, science: 1 };
        P(1).progress = [card("politics", "Spy")]; P(2).progress = [card("trade", "Merchant"), card("science", "Crane")];
      } else {
        me.dev = ["Knight", "Year of Plenty"]; P(2).army = 2; P(1).dev = ["Knight"];
      }
      state.players.slice(1).forEach((p) => RES.forEach((r) => { p.res[r] = Math.floor(rand() * 3); }));
      log(`Round ${state.round}. ${ck() ? "Cities & Knights" : "Base"}${sea() ? " + Seafarers" : ""}${state.players.length > 4 ? " + 5-6 players" : ""}. Your turn.`);
    }
    const card = (track, name) => ({ track, color: TRACK_COLOR[track], name, text: PROGRESS[track].find((c) => c[0] === name)[1] });
    const otherEnd = (e, vid) => (e.a === vid ? e.b : e.a);
    const freeForSettlement = (vid) => geo.vmap[vid].land && !state.buildings[vid] && !state.knights[vid] && geo.vmap[vid].nbrs.every((n) => !state.buildings[n]);

    game.handSize = (pid) => { const p = P(pid); return RES.reduce((s, r) => s + p.res[r], 0) + COMM.reduce((s, c) => s + p.comm[c], 0); };
    game.handLimit = (pid) => 7 + 2 * Object.values(state.buildings).filter((b) => b.owner === pid && b.wall).length;
    game.vp = (pid) => {
      let vp = P(pid).bonusVp;
      Object.values(state.buildings).forEach((b) => { if (b.owner === pid) vp += b.type === "city" ? 2 + (b.metropolis ? 2 : 0) : 1; });
      if (state.longestRoad === pid) vp += 2;
      if (!ck() && state.largestArmy === pid) vp += 2;
      if (ck() && state.merchant && state.merchant.owner === pid) vp += 1;
      return vp;
    };
    game.knightStrength = (pid) => Object.values(state.knights).filter((k) => (pid == null || k.owner === pid) && k.active).reduce((s, k) => s + k.level, 0);
    game.barbarianStrength = () => Object.values(state.buildings).filter((b) => b.type === "city").length;
    game.vpTarget = () => (ck() ? 13 : 10);
    // The model never ends the game by itself; a UI that wants a victory screen calls this once someone reaches vpTarget().
    game.declareWinner = (pid) => {
      if (state.winner != null) return;
      state.winner = pid; state.phase = "over";
      if (specialDone) { const done = specialDone; specialDone = null; done(); }
      log(`${P(pid).name} ${P(pid).human ? "win" : "wins"} with ${game.vp(pid)} victory points!`, pid);
      emit("win", { player: pid, vp: game.vp(pid) });
    };
    game.canAfford = (type, pid = state.turn) => Object.entries(COST[type]).every(([r, n]) => P(pid).res[r] >= n);
    const pay = (type, pid) => Object.entries(COST[type]).forEach(([r, n]) => { P(pid).res[r] -= n; });

    const hasOwnLink = (vid, pid, kind) => geo.vmap[vid].edges.some((id) => state.roads[id] && state.roads[id].owner === pid && (!kind || state.roads[id].kind === kind));
    const blocked = (vid, pid) => state.buildings[vid] && state.buildings[vid].owner !== pid;
    const ownsAt = (vid, pid) => state.buildings[vid] && state.buildings[vid].owner === pid;

    game.legal = (type, pid = state.turn) => {
      switch (type) {
        case "settlement": return geo.vertices.filter((v) => freeForSettlement(v.id) && hasOwnLink(v.id, pid)).map((v) => v.id);
        case "city": return Object.keys(state.buildings).filter((k) => state.buildings[k].owner === pid && state.buildings[k].type === "settlement");
        case "wall": return ck() ? Object.keys(state.buildings).filter((k) => state.buildings[k].owner === pid && state.buildings[k].type === "city" && !state.buildings[k].wall) : [];
        case "road": return geo.edges.filter((e) => e.land && !state.roads[e.id] && [e.a, e.b].some((v) => ownsAt(v, pid) || (!blocked(v, pid) && hasOwnLink(v, pid, "road")))).map((e) => e.id);
        case "ship": return sea() ? geo.edges.filter((e) => e.sea && !state.roads[e.id] && !e.hexes.includes(state.pirate) && [e.a, e.b].some((v) => ownsAt(v, pid) || (!blocked(v, pid) && hasOwnLink(v, pid, "ship")))).map((e) => e.id) : [];
        case "knight": return ck() ? geo.vertices.filter((v) => v.land && !state.buildings[v.id] && !state.knights[v.id] && hasOwnLink(v.id, pid, "road")).map((v) => v.id) : [];
        case "activate": return Object.keys(state.knights).filter((k) => state.knights[k].owner === pid && !state.knights[k].active);
        case "promote": return Object.keys(state.knights).filter((k) => state.knights[k].owner === pid && state.knights[k].level < (P(pid).improvements.politics >= 3 ? 3 : 2));
        case "robber": return geo.hexes.filter((h) => h.land && h.id !== state.robber).map((h) => h.id);
        case "pirate": return geo.hexes.filter((h) => !h.land && h.id !== state.pirate && h.edges.some((e) => geo.emap[e].sea)).map((h) => h.id);
        default: return [];
      }
    };

    game.build = (type, id, { free = false } = {}) => {
      const pid = state.turn, p = P(pid);
      const costKey = type;
      if (!game.legal(type, pid).includes(id)) return { ok: false, reason: "Not a legal spot" };
      if (!free && !game.canAfford(costKey, pid)) return { ok: false, reason: "Not enough resources" };
      if (!free) pay(costKey, pid);
      buildCount++;
      let bonus = null;
      if (type === "settlement") {
        state.buildings[id] = { type: "settlement", owner: pid, wall: false, metropolis: null };
        const isl = geo.vmap[id].island;
        if (sea() && isl !== geo.mainIsland && !p.bonus.includes(isl)) { p.bonus.push(isl); p.bonusVp += 2; bonus = "island"; }
      } else if (type === "city") state.buildings[id].type = "city";
      else if (type === "wall") state.buildings[id].wall = true;
      else if (type === "road" || type === "ship") state.roads[id] = { owner: pid, kind: type };
      else if (type === "knight") state.knights[id] = { owner: pid, level: 1, active: false };
      else if (type === "activate") state.knights[id].active = true;
      else if (type === "promote") state.knights[id].level++;
      const label = { activate: "activated a knight", promote: "promoted a knight", wall: "built a city wall" }[type] || `built a ${type}`;
      log(`${p.name} ${label}${bonus ? " on a new island (+2 VP)" : ""}.`, pid);
      emit("build", { type, id, player: pid, bonus });
      return { ok: true };
    };
    game.activateKnight = (vid) => game.build("activate", vid);
    game.promoteKnight = (vid) => game.build("promote", vid);

    game.roll = (force = {}) => {
      if (state.phase !== "roll") return null;
      const pid = state.turn;
      let red = force.red ?? d6(), yellow = force.yellow ?? d6();
      if (force.total) { red = Math.max(1, Math.min(6, force.total - 1 - Math.floor(rand() * Math.min(5, force.total - 2)))); yellow = force.total - red; if (yellow > 6) { yellow = 6; red = force.total - 6; } if (yellow < 1) { yellow = 1; red = force.total - 1; } }
      const event = ck() ? force.event ?? pick(EVENT_FACES) : null;
      const total = red + yellow;
      state.dice = { red, yellow, total, event };
      log(`${P(pid).name} rolled ${total}${event ? ` (${event === "ship" ? "barbarian ship" : event + " gate"})` : ""}.`, pid);
      emit("roll", { ...state.dice, player: pid });
      if (event === "ship") advanceBarbarians();
      else if (event) drawProgress(event, red);
      if (total === 7) {
        discardHalf();
        state.phase = "robber";
        emit("phase", { phase: "robber", player: pid });
      } else {
        produce(total);
        state.phase = "main";
        emit("phase", { phase: "main", player: pid });
      }
      return state.dice;
    };

    function produce(total) {
      const gains = [];
      geo.hexes.forEach((h) => {
        if (h.number !== total || h.id === state.robber) return;
        h.corners.forEach((vid) => {
          const b = state.buildings[vid];
          if (!b) return;
          const p = P(b.owner);
          let item = h.terrain === "gold" ? RES.slice().sort((a, c) => p.res[a] - p.res[c])[0] : YIELD[h.terrain];
          const n = b.type === "city" ? 2 : 1;
          if (b.type === "city" && ck() && CITY_COMM[h.terrain]) {
            p.res[item] += 1; gains.push({ hex: h.id, vertex: vid, player: b.owner, item, kind: "res", n: 1 });
            const c = CITY_COMM[h.terrain]; p.comm[c] += 1; gains.push({ hex: h.id, vertex: vid, player: b.owner, item: c, kind: "comm", n: 1 });
          } else {
            p.res[item] += n; gains.push({ hex: h.id, vertex: vid, player: b.owner, item, kind: "res", n, gold: h.terrain === "gold" });
          }
        });
      });
      if (gains.length) log(gains.map((g) => `${P(g.player).name} +${g.n} ${g.item}`).join(", ") + ".");
      else log("No one produces.");
      emit("produce", { total, gains });
    }

    function discardHalf() {
      state.players.forEach((p) => {
        const size = game.handSize(p.id);
        if (size <= game.handLimit(p.id)) return;
        const lost = {};
        for (let k = 0; k < Math.floor(size / 2); k++) {
          const pool = [...RES.filter((r) => p.res[r] > 0).map((r) => ["res", r]), ...COMM.filter((c) => p.comm[c] > 0).map((c) => ["comm", c])];
          const [kind, item] = pick(pool); p[kind][item]--; lost[item] = (lost[item] || 0) + 1;
        }
        log(`${p.name} discards ${Object.values(lost).reduce((a, b) => a + b, 0)} cards.`, p.id);
        emit("discard", { player: p.id, lost });
      });
    }

    function stealFrom(victims, pid, cause) {
      victims = [...new Set(victims)].filter((v) => v !== pid && RES.some((r) => P(v).res[r] > 0));
      if (!victims.length) { log(`No one to rob.`); return null; }
      const v = pick(victims), r = pick(RES.filter((x) => P(v).res[x] > 0));
      P(v).res[r]--; P(pid).res[r]++;
      log(`${P(pid).name} steals a card from ${P(v).name}.`, pid);
      emit("steal", { from: v, to: pid, item: r, cause });
      return { from: v, item: r };
    }
    game.moveRobber = (hexId) => {
      if (!game.legal("robber").includes(hexId)) return { ok: false };
      const pid = state.turn; state.robber = hexId;
      log(`${P(pid).name} moves the robber.`, pid);
      emit("robber", { hex: hexId, player: pid });
      stealFrom(geo.hexes[hexId].corners.filter((v) => state.buildings[v]).map((v) => state.buildings[v].owner), pid, "robber");
      if (state.phase === "robber" || state.phase === "pirate") { state.phase = "main"; emit("phase", { phase: "main", player: pid }); }
      return { ok: true };
    };
    game.movePirate = (hexId) => {
      if (!sea() || !game.legal("pirate").includes(hexId)) return { ok: false };
      const pid = state.turn; state.pirate = hexId;
      log(`${P(pid).name} moves the pirate.`, pid);
      emit("pirate", { hex: hexId, player: pid });
      stealFrom(geo.hexes[hexId].edges.filter((e) => state.roads[e] && state.roads[e].kind === "ship").map((e) => state.roads[e].owner), pid, "pirate");
      if (state.phase === "robber" || state.phase === "pirate") { state.phase = "main"; emit("phase", { phase: "main", player: pid }); }
      return { ok: true };
    };

    function advanceBarbarians() {
      const b = state.barbarian; b.pos++;
      log(`The barbarian ship advances (${b.pos}/${b.length}).`);
      emit("barbarian", { pos: b.pos, length: b.length });
      if (b.pos >= b.length) game.barbarianAttack();
    }
    game.advanceBarbarians = () => { if (ck()) advanceBarbarians(); };
    game.barbarianAttack = () => {
      const strength = game.barbarianStrength(), defense = game.knightStrength();
      const contrib = state.players.map((p) => game.knightStrength(p.id));
      const result = { strength, defense, contrib, success: defense >= strength, defenders: [], losers: [] };
      if (result.success) {
        const best = Math.max(...contrib);
        result.defenders = state.players.filter((p) => contrib[p.id] === best && best > 0).map((p) => p.id);
        if (result.defenders.length === 1) { P(result.defenders[0]).bonusVp++; log(`Catan holds! ${P(result.defenders[0]).name} is Defender of Catan (+1 VP).`); }
        else { result.defenders.forEach((pid) => { const t = pick(Object.keys(TRACKS)); P(pid).progress.push(card(t, pick(PROGRESS[t])[0])); }); log(`Catan holds! Tied defenders each draw a progress card.`); }
      } else {
        const withCities = state.players.filter((p) => Object.values(state.buildings).some((b) => b.owner === p.id && b.type === "city" && !b.metropolis));
        const low = Math.min(...withCities.map((p) => contrib[p.id]));
        withCities.filter((p) => contrib[p.id] === low).forEach((p) => {
          const vid = Object.keys(state.buildings).find((k) => state.buildings[k].owner === p.id && state.buildings[k].type === "city" && !state.buildings[k].metropolis);
          state.buildings[vid].type = "settlement"; state.buildings[vid].wall = false;
          result.losers.push({ player: p.id, vertex: vid });
        });
        log(`The barbarians win (${strength} vs ${defense}). ${result.losers.map((l) => P(l.player).name).join(", ")} lose a city.`);
      }
      Object.values(state.knights).forEach((k) => { k.active = false; });
      state.barbarian.pos = 0; state.barbarian.attacks++;
      emit("attack", result);
      return result;
    };

    function drawProgress(track, red) {
      const drew = [];
      state.players.forEach((p) => {
        const lvl = p.improvements[track];
        if (lvl >= 1 && red <= lvl + 1 && p.progress.length < 4) {
          const [name] = pick(PROGRESS[track]); const c = card(track, name);
          if (name === "Printer" || name === "Constitution") { p.bonusVp++; log(`${p.name} reveals ${name} (+1 VP).`, p.id); }
          else p.progress.push(c);
          drew.push({ player: p.id, card: c });
        }
      });
      if (drew.length) log(`${track[0].toUpperCase() + track.slice(1)} gate on red ${red}: ${drew.map((d) => P(d.player).name).join(", ")} draw progress cards.`);
      emit("progress", { track, red, drew });
    }

    game.improve = (track) => {
      const pid = state.turn, p = P(pid), lvl = p.improvements[track], comm = TRACKS[track];
      if (!ck() || lvl >= 5) return { ok: false, reason: "Maxed" };
      if (!Object.values(state.buildings).some((b) => b.owner === pid && b.type === "city")) return { ok: false, reason: "Needs a city" };
      if (p.comm[comm] < lvl + 1) return { ok: false, reason: `Needs ${lvl + 1} ${comm}` };
      p.comm[comm] -= lvl + 1; p.improvements[track] = lvl + 1; buildCount++;
      let metropolis = null;
      if (lvl + 1 >= 4 && !Object.values(state.buildings).some((b) => b.metropolis === track)) {
        const vid = Object.keys(state.buildings).find((k) => state.buildings[k].owner === pid && state.buildings[k].type === "city" && !state.buildings[k].metropolis);
        if (vid) { state.buildings[vid].metropolis = track; metropolis = vid; }
      }
      log(`${p.name} builds the ${TRACK_NAMES[track][lvl]} (${track} ${lvl + 1})${metropolis ? " and raises a metropolis" : ""}.`, pid);
      emit("improve", { player: pid, track, level: lvl + 1, metropolis });
      return { ok: true };
    };

    game.playProgress = (i) => {
      const pid = state.turn, p = P(pid), c = p.progress[i];
      if (!c || state.phase === "special") return { ok: false };
      p.progress.splice(i, 1);
      const adjacent = (terrain) => Object.keys(state.buildings).filter((k) => state.buildings[k].owner === pid).flatMap((k) => geo.vmap[k].hexes).filter((h, j, a) => a.indexOf(h) === j && geo.hexes[h].terrain === terrain).length;
      const fx = {
        Warlord: () => Object.values(state.knights).forEach((k) => { if (k.owner === pid) k.active = true; }),
        Irrigation: () => { p.res.grain += 2 * adjacent("fields"); },
        Mining: () => { p.res.ore += 2 * adjacent("mountains"); },
        "Road Building": () => { p.res.brick += 2; p.res.lumber += 2; },
        "Resource Monopoly": () => state.players.forEach((o) => { if (o.id !== pid) { const n = Math.min(2, o.res.grain); o.res.grain -= n; p.res.grain += n; } }),
        Bishop: () => { state.phase = "robber"; },
        Merchant: () => { state.merchant = { owner: pid, hex: geo.hexes.find((h) => h.terrain === "pasture").id }; },
        Spy: () => { const o = state.players.find((x) => x.id !== pid && x.progress.length); if (o) p.progress.push(o.progress.pop()); },
        Engineer: () => { const k = game.legal("wall", pid)[0]; if (k) state.buildings[k].wall = true; },
      };
      (fx[c.name] || (() => {}))();
      log(`${p.name} plays ${c.name}.`, pid);
      emit("progress-play", { player: pid, card: c });
      if (state.phase === "robber") emit("phase", { phase: "robber", player: pid });
      return { ok: true, card: c };
    };

    game.buyDev = () => {
      const pid = state.turn, p = P(pid);
      if (ck() || !game.canAfford("dev", pid)) return { ok: false };
      pay("dev", pid); const c = pick(DEV); p.dev.push(c); buildCount++;
      log(`${p.name} buys a development card.`, pid); emit("dev", { player: pid, card: c }); return { ok: true, card: c };
    };
    game.playDev = (i) => {
      const pid = state.turn, p = P(pid), c = p.dev[i];
      if (!c || state.phase === "special") return { ok: false };
      p.dev.splice(i, 1);
      if (c === "Knight") { p.army++; if (p.army >= 3 && (state.largestArmy == null || p.army > P(state.largestArmy).army)) state.largestArmy = pid; state.phase = "robber"; }
      if (c === "Year of Plenty") { p.res.grain++; p.res.ore++; }
      if (c === "Victory Point") p.bonusVp++;
      if (c === "Road Building") { p.res.brick += 2; p.res.lumber += 2; }
      log(`${p.name} plays ${c}.`, pid); emit("dev-play", { player: pid, card: c });
      if (state.phase === "robber") emit("phase", { phase: "robber", player: pid });
      return { ok: true, card: c };
    };

    game.bankRate = (item, pid = state.turn) => {
      if (COMM.includes(item) && P(pid).improvements.trade >= 3) return 2;
      let rate = 4;
      geo.harbors.forEach((h) => { if (h.vertices.some((v) => ownsAt(v, pid))) { if (h.type === "3:1") rate = Math.min(rate, 3); else if (h.type === item) rate = 2; } });
      if (state.merchant && state.merchant.owner === pid && YIELD[geo.hexes[state.merchant.hex].terrain] === item) rate = 2;
      return rate;
    };
    const bag = (item) => (COMM.includes(item) ? "comm" : "res");
    game.bankTrade = (give, get) => {
      const pid = state.turn, p = P(pid), rate = game.bankRate(give, pid);
      if (state.phase === "special") return { ok: false, reason: "No trading in the special building phase" };
      if (p[bag(give)][give] < rate) return { ok: false, reason: `Needs ${rate} ${give}` };
      p[bag(give)][give] -= rate; p[bag(get)][get] += 1;
      log(`${p.name} trades ${rate} ${give} for 1 ${get} with the bank.`, pid);
      emit("trade", { kind: "bank", player: pid, give: { [give]: rate }, get: { [get]: 1 } });
      return { ok: true, rate };
    };
    game.offerTrade = (give, get) => {
      const pid = state.turn, p = P(pid);
      if (state.phase === "special") return { ok: false, reason: "No trading in the special building phase" };
      if (Object.entries(give).some(([r, n]) => p[bag(r)][r] < n)) return { ok: false, reason: "You lack those cards" };
      const takers = state.players.filter((o) => o.id !== pid && Object.entries(get).every(([r, n]) => o[bag(r)][r] >= n));
      const accept = takers.filter(() => rand() < 0.7);
      const responses = state.players.filter((o) => o.id !== pid).map((o) => ({ player: o.id, accept: accept.includes(o) }));
      emit("offer", { player: pid, give, get, responses });
      if (!accept.length) { log(`No one accepts ${p.name}'s offer.`, pid); return { ok: false, reason: "Declined", responses }; }
      const o = accept[0];
      Object.entries(give).forEach(([r, n]) => { p[bag(r)][r] -= n; o[bag(r)][r] += n; });
      Object.entries(get).forEach(([r, n]) => { o[bag(r)][r] -= n; p[bag(r)][r] += n; });
      log(`${p.name} trades with ${o.name}.`, pid);
      emit("trade", { kind: "player", player: pid, partner: o.id, give, get });
      return { ok: true, partner: o.id, responses };
    };

    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    // A UI may set game.pace(stage, ms) to hold the bots until its own animations are done; by default they just wait.
    const pause = (k, stage) => (game.pace ? game.pace(stage, game.botDelay * k) : wait(game.botDelay * k));
    const BOT_BUILDS = ["city", "settlement", "knight", "road"];
    const canSpecial = (pid) => Object.keys(COST).some((t) => t !== "dev" && game.canAfford(t, pid) && game.legal(t, pid).length)
      || (ck() ? Object.values(state.buildings).some((b) => b.owner === pid && b.type === "city") && Object.keys(TRACKS).some((t) => P(pid).improvements[t] < 5 && P(pid).comm[TRACKS[t]] >= P(pid).improvements[t] + 1) : game.canAfford("dev", pid));
    // 5-6 players: after every turn each other player, in seat order, may build and buy but not trade or play cards.
    async function specialPhase(after, stale) {
      const n = state.players.length;
      if (n <= 4) return;
      state.special = { after };
      log(`Special building phase after ${after === 0 ? "your" : P(after).name + "'s"} turn.`);
      for (let k = 1; k < n; k++) {
        const p = P((after + k) % n), before = buildCount;
        state.turn = p.id; state.phase = "special";
        emit("special", { stage: "start", player: p.id, after, canBuild: canSpecial(p.id) });
        if (p.human) {
          if (canSpecial(p.id)) await new Promise((r) => { specialDone = r; });
          else await pause(0.3, "special");
        } else {
          await pause(0.35, "special");
          if (stale()) return;
          const type = rand() < 0.4 && BOT_BUILDS.find((t) => game.legal(t, p.id).length && game.canAfford(t, p.id));
          if (type) { game.build(type, pick(game.legal(type, p.id))); await pause(0.6, "build"); }
        }
        if (stale()) return;
        emit("special", { stage: "end", player: p.id, after, built: buildCount - before });
      }
      state.special = null;
      emit("special", { stage: "close", after });
    }
    game.endSpecial = () => { if (specialDone) { const done = specialDone; specialDone = null; done(); } };
    game.endTurn = async () => {
      if (state.turn !== 0 || state.phase === "roll" || state.phase === "bots" || state.phase === "special" || state.phase === "over") return;
      const mine = epoch, stale = () => mine !== epoch || state.winner != null;
      state.phase = "bots";
      log(`You end your turn.`, 0);
      await specialPhase(0, stale);
      if (stale()) return;
      for (const p of state.players.slice(1)) {
        state.turn = p.id; state.phase = "roll";
        emit("turn", { player: p.id });
        await pause(0.6, "turn");
        if (stale()) return;
        game.roll();
        await pause(1, "roll");
        if (stale()) return;
        if (state.phase === "robber") {
          const target = geo.hexes.filter((h) => h.land && h.id !== state.robber && h.corners.some((v) => state.buildings[v] && state.buildings[v].owner === 0)).sort((a, b) => pips(b.number) - pips(a.number))[0];
          game.moveRobber(target ? target.id : game.legal("robber")[0]);
          await pause(1, "robber");
          if (stale()) return;
        }
        for (const type of BOT_BUILDS) {
          const spots = game.legal(type, p.id);
          if (spots.length && game.canAfford(type, p.id) && rand() < 0.8) { game.build(type, pick(spots)); await pause(1, "build"); break; }
        }
        if (stale()) return;
        state.phase = "done";
        await specialPhase(p.id, stale);
        if (stale()) return;
      }
      state.round++;
      state.turn = 0; state.phase = "roll";
      log(`Round ${state.round}. Your turn.`, 0);
      emit("turn", { player: 0 });
    };

    game.cheat = () => { RES.forEach((r) => { P(0).res[r] += 2; }); if (ck()) COMM.forEach((c) => { P(0).comm[c] += 2; }); emit("cheat", {}); };
    game.nudge = (from, to) => { log(`${P(from).name} nudges ${P(to).name}.`, from); emit("nudge", { from, to }); };

    game.reset(options);
    return game;
  }

  window.CatanMock = { createGame, RES, COMM };
})();
