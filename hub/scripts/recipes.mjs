// How capture.mjs gets each live game into a representative table. A recipe opens a throwaway
// room on production, plays it with bots, and returns where the browser should look and as whom.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const NAMES = ["Maya", "Theo", "Iris", "Sam", "Noor"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

async function post(origin, path, body) {
  const r = await fetch(origin + path, { method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(`${path}: ${j.error ?? r.status}`);
  return j;
}

// One player's socket: the latest state, a send, and a wait for the next state.
function seatSocket(url, { hello, parse = (m) => (m.type === "state" ? m.state : null) } = {}) {
  const seat = { state: null, errors: [], waiters: [], ws: new WebSocket(url) };
  seat.ws.onopen = () => hello && seat.ws.send(JSON.stringify(hello));
  seat.ws.onmessage = (e) => {
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "error") return seat.errors.push(m.message ?? m.error);
    const s = parse(m);
    if (!s) return;
    seat.state = s;
    for (const w of seat.waiters.splice(0)) w(s);
    seat.onState?.();
  };
  seat.send = (a) => seat.ws.readyState === 1 && seat.ws.send(JSON.stringify(a));
  seat.next = (ms = 10000) => new Promise((ok, bad) => { const t = setTimeout(() => bad(Error("no state")), ms); seat.waiters.push((s) => { clearTimeout(t); ok(s); }); });
  seat.close = () => { seat.onState = null; try { seat.ws.close(); } catch {} };
  return seat;
}

// Every seat plays `policy(state, seatIndex)` until `done(states)` holds. Bots pace like people,
// and an action the server already refused is not resent straight away.
function drive(seats, { policy, done, timeout = 90000, pace = [500, 1100] }) {
  return new Promise((ok, bad) => {
    const end = setTimeout(() => {
      const st = seats[0].state ?? {}, errs = [...new Set(seats.flatMap((x) => x.errors))].slice(-4);
      fs.writeFileSync(path.join(os.tmpdir(), "hub-capture-state.json"), JSON.stringify(seats.map((x) => x.state), null, 1));
      finish(Error(`not representative after ${timeout / 1000}s (phase ${st.phase}; errors: ${errs.join(" | ") || "none"}; states in ${os.tmpdir()}\hub-capture-state.json)`));
    }, timeout);
    const timers = seats.map(() => 0), last = seats.map(() => ({ key: "", at: 0 }));
    let over = false;
    const finish = (err) => {
      if (over) return;
      over = true; clearTimeout(end); timers.forEach(clearTimeout); seats.forEach((s) => (s.onState = null));
      err ? bad(err) : ok();
    };
    const check = () => { try { if (done(seats.map((s) => s.state))) finish(); } catch (e) { finish(e); } };
    const step = (i) => {
      check();
      if (over || !seats[i].state) return;
      let a;
      try { a = policy(seats[i].state, i); } catch (e) { return finish(e); }
      if (!a) return;
      const key = JSON.stringify(a), now = Date.now();
      if (key === last[i].key && now - last[i].at < 2500) { timers[i] = setTimeout(() => step(i), 1200); return; }
      last[i] = { key, at: now };
      seats[i].send(a);
    };
    seats.forEach((s, i) => {
      s.onState = () => { clearTimeout(timers[i]); timers[i] = setTimeout(() => step(i), pace[0] + Math.random() * (pace[1] - pace[0])); };
      s.onState();
    });
    // States can stop arriving while a bot still has a move (a refused action): poke everyone.
    const poke = setInterval(() => (over ? clearInterval(poke) : seats.forEach((_, i) => step(i))), 3000);
  });
}

// The vanilla tables share one room API: /api/create, /api/CODE/join, /api/CODE/socket.
function table({ seatKey, players = 4, setup = [], policy = () => null, done = () => true, timeout, pace, viewer = 0, mode = "in-game" }) {
  const viewerOf = typeof viewer === "function" ? viewer : () => viewer;
  return async (origin) => {
    const names = NAMES.slice(0, players);
    const host = await post(origin, "/api/create", { name: names[0] });
    const tokens = [host.token];
    for (const n of names.slice(1)) tokens.push((await post(origin, `/api/${host.code}/join`, { name: n })).token);
    const wsBase = origin.replace(/^http/, "ws");
    const seats = tokens.map((t) => seatSocket(`${wsBase}/api/${host.code}/socket?token=${encodeURIComponent(t)}`));
    const close = () => seats.forEach((s) => s.close());
    try {
      await Promise.all(seats.map((s) => s.next()));
      for (const a of setup) { seats[0].send(a); await seats[0].next(); }
      await drive(seats, { policy, done, timeout, pace });
    } catch (e) { close(); throw e; }
    const v = viewerOf(seats.map((s) => s.state));
    seats[v].close();
    await sleep(300);
    return { path: `/?room=${host.code}`, storage: { [seatKey + host.code]: tokens[v] }, close, mode };
  };
}

const AZUL = ["blue", "yellow", "red", "black", "teal"];
const azulLines = (p, color) => [0, 1, 2, 3, 4].filter((r) => { const ln = p.lines[r]; return ln.n < r + 1 && (ln.c === null || ln.c === color) && !p.wall[r][(AZUL.indexOf(color) + r) % 5]; });
const SSP_DUOS = ["boat", "fish"];

// Sea Salt & Paper last: it is the game most often redeployed, so it gets the newest build.
export const RECIPES = {
  "spot-it": {
    open: table({
      seatKey: "si-seat-", players: 4, setup: [{ type: "game", game: "tower" }, { type: "start" }],
      pace: [900, 2600],
      policy(s) {
        if (s.phase !== "play" || !s.center) return null;
        const mine = s.players[s.you].top;
        if (mine == null || s.players[s.you].lock > s.now) return null;
        return { type: "match", sym: s.cards[s.center.top].find((x) => s.cards[mine].includes(x)) };
      },
      done: ([s]) => s.phase === "play" && s.players.reduce((n, p) => n + p.count, 0) >= s.players.length + 5,
    }),
  },

  azul: {
    open: table({
      seatKey: "azul-seat-", players: 3, setup: [{ type: "start" }],
      policy(s, i) {
        if (s.phase === "scoring" && i === 0) return { type: "next" };
        if (s.phase !== "play" || s.turn !== s.you) return null;
        const me = s.players[s.you], moves = [];
        const sources = [...s.factories.map((f, k) => [k, f]), ["centre", s.centre]];
        for (const [src, tiles] of sources) for (const color of new Set(tiles.filter((t) => AZUL.includes(t)))) {
          const n = tiles.filter((t) => t === color).length;
          for (const line of azulLines(me, color)) moves.push({ src, color, line, waste: Math.max(0, n - (line + 1 - me.lines[line].n)) });
        }
        if (!moves.length) {
          const [src, tiles] = sources.find(([, t]) => t.some((x) => AZUL.includes(x)));
          return { type: "take", src, color: tiles.find((x) => AZUL.includes(x)), line: "floor" };
        }
        const best = Math.min(...moves.map((m) => m.waste));
        const { waste, ...m } = pick(moves.filter((x) => x.waste === best));
        return { type: "take", ...m };
      },
      done: ([s]) => s.phase === "play" && s.round >= 2 && s.turn === s.you && s.factories.filter((f) => f.length).length <= s.factories.length - 3,
      timeout: 150000,
    }),
    // The player's own board sits below the fold at 800 px tall.
    view: { width: 1600, height: 1000 },
  },

  cryptid: {
    open: table({
      seatKey: "cryptid-seat-", players: 4, setup: [{ type: "start" }],
      policy(s) {
        const me = s.you;
        if (s.phase === "setup" && s.turn === me) return { type: "setupCube", at: pick(s.myCubeSpaces) };
        if (s.phase !== "play") return null;
        if (s.penalty === me) return { type: "penaltyCube", at: pick(s.myCubeSpaces) };
        if (s.turn !== me || s.penalty != null || s.search) return null;
        const target = pick(s.players.map((_, k) => k).filter((k) => k !== me));
        const free = s.pieces.map((_, i) => i).filter((i) => !s.pieces[i].some((p) => p.k === "cube" || p.p === target));
        const near = free.filter((i) => s.mySpaces.includes(i));
        return { type: "question", target, at: pick(near.length && Math.random() < 0.7 ? near : free) };
      },
      done: ([s]) => s.phase === "play" && s.penalty == null && !s.search && s.turn === s.you && s.pieces.flat().length >= 16,
      timeout: 150000,
    }),
    settle: 7000,
  },

  "sea-salt-and-paper": {
    open: table({
      seatKey: "ssp-seat-", players: 3, setup: [{ type: "start" }],
      policy(s) {
        if (s.phase !== "play" || s.turn !== s.you) return null;
        if (s.step === "draw") return Math.random() < 0.6 || !s.discards.some((d) => d.n) ? { type: "drawDeck" } : { type: "takeDiscard", pile: s.discards.findIndex((d) => d.n) };
        if (s.step === "keep") return { type: "keep", id: s.drawn[0].id, pile: s.discards[0].n && !s.discards[1].n ? 1 : 0 };
        if (s.step !== "play") return null;
        const hand = s.players[s.you].hand;
        for (const t of SSP_DUOS) { const pair = hand.filter((c) => c.t === t); if (pair.length >= 2) return { type: "duo", ids: pair.slice(0, 2).map((c) => c.id) }; }
        return { type: "endTurn" };
      },
      done: ([s]) => s.phase === "play" && s.turn === s.you && s.step === "draw" && s.players[s.you].handCount >= 4 && s.players.some((p) => p.played.length),
      timeout: 150000,
    }),
    settle: 5000,
    view: { width: 1600, height: 1000 },
  },
};
