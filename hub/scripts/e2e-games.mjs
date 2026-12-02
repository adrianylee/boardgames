// For each game running under `npm run dev -- <games>`: a lobby of the game's minimum size starts it with one Start,
// every player redeems a ticket for a seat, and the table either begins by itself or (games with settings, marked
// "setup") waits on its own setup screen. There, someone who joins the lobby late must get a seat at the table, or wait
// in the lobby as a spectator when the table is already full. Prints one line per game and exits non-zero if any failed.
//   node scripts/e2e-games.mjs [game ...]
// --bots N: the host plays alone with N lobby bots, and the table must show those bots.
import fs from "node:fs";
import path from "node:path";
import { seats } from "../src/games.js";

const HUB = "http://localhost:8787";
const vars = fs.readFileSync(path.join(import.meta.dirname, "../.dev.vars"), "utf8");
const [user, pass] = vars.match(/TEST_HOST=([^:\s]+):(\S+)/).slice(1);
const origins = JSON.parse(vars.match(/^GAME_ORIGINS=(.+)$/m)[1]);
const list = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../public/games.json"), "utf8"));
// --seats-only stops after every ticket is redeemed, for games whose table socket speaks its own protocol.
const seatsOnly = process.argv.includes("--seats-only");
const botsAt = process.argv.indexOf("--bots"), bots = botsAt > 0 ? Number(process.argv[botsAt + 1]) : 0;
const only = process.argv.slice(2).filter((a, i, all) => !a.startsWith("--") && all[i - 1] !== "--bots");
const targets = list.filter((g) => g.party && origins[g.id] && (!only.length || only.includes(g.id)) && (!bots || g.bots));

const login = await fetch(`${HUB}/api/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: user, password: pass }), signal: AbortSignal.timeout(15000) });
const cookie = login.headers.get("set-cookie").split(";")[0];
const post = (url, body, headers = {}) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) }).catch((e) => { throw Error(`${url}: ${e.message}`); }).then(async (r) => { const d = await r.json(); if (!r.ok) throw Error(d.error); return d; });

// Games whose table socket is not /api/<code>/socket?token=…
// Games whose table socket is not /api/<code>/socket?token=…: [url, subprotocols, hello sent on open].
const ws = (origin) => origin.replace("http", "ws");
const SOCKETS = {
  beananza: (origin, s) => [`${ws(origin)}/api/rooms/${s.code}/socket`, ["bean-table", s.token]],
  "machi-koro-2": (origin, s) => [`${ws(origin)}/api/rooms/${s.code}`, undefined, { type: "hello", token: s.token }],
  "wits-and-wagers": (origin, s) => [`${ws(origin)}/api/rooms/${s.code}/live`, ["wits.v1", `seat.${s.token}`]],
  cliffhoof: (origin, s) => [`${ws(origin)}/api/rooms/${s.code}/ws`, undefined, { t: "hello", token: s.token }],
  quacks: (origin, s) => [`${ws(origin)}/api/rooms/${s.code}`, undefined, { type: "hello", token: s.token }],
  cactus: (origin, s) => [`${ws(origin)}/ws/${s.code}`, undefined, { type: "hello", pid: s.token }],
  "last-call": (origin, s) => [`${ws(origin)}/ws/${s.code}`, undefined, { type: "hello", name: "Tester", resumeToken: s.token }],
};

function listen(url, protocols, hello) {
  const ws = new WebSocket(url, protocols), frames = [];
  if (hello) ws.addEventListener("open", () => ws.send(JSON.stringify(hello)));
  ws.onmessage = (e) => { if (e.data !== "pong") frames.push(JSON.parse(e.data)); };
  const until = (test, label, ms = 10000) => new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => { const hit = frames.find(test); if (hit) return resolve(hit); if (Date.now() - start > ms) return reject(Error(`timed out waiting for ${label}`)); setTimeout(tick, 50); };
    tick();
  });
  return { ws, frames, until, send: (m) => ws.send(JSON.stringify(m)), opened: new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(Error(`socket failed: ${url}`)); }) };
}

let failed = 0;
for (const g of targets) {
  const open = [];
  try {
    const n = bots ? 1 : Math.max(2, seats(g.players)[0]);
    const host = await post(`${HUB}/api/party`, {}, { Cookie: cookie });
    const people = [host];
    // A game that saves progress seats only accounts, so its testers sign up; others join as guests.
    const joinAs = async (i) => {
      if (!g.saves) return post(`${HUB}/api/party/${host.code}/join`, { name: `Tester ${i}` });
      const r = await fetch(`${HUB}/api/signup`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: `tester${i}${Date.now().toString(36).slice(-4)}`, password: "p" }) });
      return post(`${HUB}/api/party/${host.code}/join`, {}, { Cookie: r.headers.get("set-cookie").split(";")[0] });
    };
    for (let i = 1; i < n; i++) people.push(await joinAs(i));
    const lobbies = people.map((s) => listen(`ws://localhost:8787/api/party/${host.code}/socket?token=${s.token}`));
    open.push(...lobbies);
    await Promise.all(lobbies.map((l) => l.opened));
    await lobbies[0].until((m) => m.type === "state" && m.state.members.filter((x) => x.online).length === n, "everyone in the lobby");
    if (bots) lobbies[0].send({ type: "bots", n: bots });
    lobbies[0].send({ type: "pick", game: g.id });
    lobbies[0].send({ type: "start" });
    const frames = await Promise.all(lobbies.map((l) => l.until((m) => m.type === "state" && m.state.match?.ticket, "a ticket")));
    const err = lobbies[0].frames.find((m) => m.type === "error");
    if (err) throw Error(`lobby: ${err.message}`);
    const origin = origins[g.id];
    const tableSeats = await Promise.all(frames.map((f) => post(`${origin}/api/party/seat`, { token: f.state.match.ticket })));
    if (seatsOnly) {
      console.log(`ok   ${g.id}: ${n} tickets redeemed for table ${tableSeats[0].code}`);
      lobbies[0].send({ type: "propose-exit" });
      for (const l of lobbies.slice(1)) l.send({ type: "vote", yes: true });
      continue;
    }
    const tables = tableSeats.map((s) => listen(...(SOCKETS[g.id]?.(origin, s) ?? [`${origin.replace("http", "ws")}/api/${s.code}/socket?token=${encodeURIComponent(s.token)}`])));
    open.push(...tables);
    await Promise.all(tables.map((t) => t.opened));
    const phaseOf = (m) => m.state?.phase ?? m.state?.stage ?? m.state?.game?.phase ?? m.room?.phase ?? m.phase ?? (m.game || m.state?.game ? "playing" : undefined);
    if (bots) {
      // Some tables greet with a handshake frame first; the table itself comes after it.
      const marks = (m) => (JSON.stringify(m).match(/"(bot|robot)":(true|"(easy|normal|hard)")|"kind":"bot"|"name":"Bot \d+"|"name":"\w+ \(bot\)"/g) ?? []).length;
      const best = await tables[0].until((m) => m.type !== "error" && marks(m) >= bots, "the table to show its bots").catch(() => tables[0].frames.filter((m) => m.type !== "error").sort((x, y) => marks(y) - marks(x))[0] ?? {});
      const frame = JSON.stringify(best), seen = marks(best);
      if (seen < bots) throw Error(`the table shows ${seen} bot${seen === 1 ? "" : "s"}, wanted ${bots}: ${frame.match(/.{0,80}[Bb]ot.{0,80}/g)?.slice(0, 3).join(" | ") ?? frame.slice(0, 300)}`);
      console.log(`ok   ${g.id}: alone with ${bots} lobby bots, the table seated them (${seen} bot marks)`);
      lobbies[0].send({ type: "propose-exit" });
      continue;
    }
    if (g.setup) {
      const first = await tables[0].until((m) => m.type !== "error", "the table");
      const phase = phaseOf(first) ?? "setup";
      // The table tells the hub whether it has room (its own limit may be a setting); give that report a moment.
      await new Promise((r) => setTimeout(r, 2500));
      const hubSaysFull = lobbies[0].frames.filter((m) => m.type === "state").at(-1)?.state.match?.full;
      if (hubSaysFull || n + bots >= seats(g.players)[1]) {
        const late = listen(`ws://localhost:8787/api/party/${host.code}/socket?token=${(await joinAs(n)).token}`);
        open.push(late);
        const seen = (await late.until((m) => m.type === "state" && m.state.match, "the lobby's state for the spectator")).state.match;
        if (seen.playing || seen.ticket) throw Error("a late join to a lobby whose setup table is full should watch from the lobby, but it got a seat");
        console.log(`ok   ${g.id}: ${n} seated in its own setup (${phase}); the table is full, so a late lobby join watches from the lobby`);
      } else {
        const late = listen(`ws://localhost:8787/api/party/${host.code}/socket?token=${(await joinAs(n)).token}`);
        open.push(late);
        const ticket = (await late.until((m) => m.type === "state" && m.state.match?.ticket, "a seat for the latecomer", 15000)).state.match.ticket;
        const seat = await post(`${origin}/api/party/seat`, { token: ticket });
        console.log(`ok   ${g.id}: ${n} seated in its own setup (${phase}); a latecomer joined the lobby and took a seat at table ${seat.code}`);
      }
    } else {
      if (process.env.E2E_DEBUG) setTimeout(() => { const fr = tables[n - 1].frames; console.log(`${g.id} frames:`, fr.length, "types:", [...new Set(fr.map((m) => m.type ?? m.t))].join(","), "last:", JSON.stringify(fr.at(-1))?.slice(0, 300)); const st = fr.filter((m) => m.type === "state").at(-1)?.state ?? {}; console.log(`${g.id} keys:`, Object.keys(st).join(","), "| phases:", JSON.stringify({ phase: st.phase, game: st.game?.phase ?? (st.game ? "(game present)" : null), state: st.state?.phase ?? (st.state ? "(state present)" : null), stage: st.stage })); }, 8000);
      const started = await tables[n - 1].until((m) => m.type !== "error" && phaseOf(m) && phaseOf(m) !== "lobby", "the game to start by itself");
      console.log(`ok   ${g.id}: ${n} seated, started by itself (phase ${phaseOf(started)})`);
    }
    lobbies[0].send({ type: "propose-exit" });
    for (const l of lobbies.slice(1)) l.send({ type: "vote", yes: true });
  } catch (e) {
    failed++;
    console.log(`FAIL ${g.id}: ${e.message}`);
  } finally {
    await new Promise((r) => setTimeout(r, 300));
    for (const s of open) try { s.ws.close(); } catch {}
  }
}
process.exit(failed ? 1 : 0);
