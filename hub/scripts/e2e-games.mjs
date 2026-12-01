// For each game running under `npm run dev -- <games>`: a lobby of the game's minimum size starts it with one Start,
// every player redeems a ticket for a seat, and the table either begins by itself or (games marked "setup") waits in
// its own lobby. Prints one line per game and exits non-zero if any failed.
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
// --settings: the host sets every option to a non-default value and each player picks a non-default look; the lobby
// must carry them and the game must still start by itself.
const withSettings = process.argv.includes("--settings");
const other = (o) => (o.type === "toggle" ? !o.default : o.type === "number" ? (o.default + (o.step ?? 1) <= (o.max ?? Infinity) ? o.default + (o.step ?? 1) : o.default - (o.step ?? 1)) : (o.choices.find((c) => c.value !== o.default) ?? o.choices[0]).value);
const botsAt = process.argv.indexOf("--bots"), bots = botsAt > 0 ? Number(process.argv[botsAt + 1]) : 0;
const only = process.argv.slice(2).filter((a, i, all) => !a.startsWith("--") && all[i - 1] !== "--bots");
const targets = list.filter((g) => g.party && origins[g.id] && (!only.length || only.includes(g.id)) && (!bots || g.bots));

const login = await fetch(`${HUB}/api/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: user, password: pass }), signal: AbortSignal.timeout(15000) });
const cookie = login.headers.get("set-cookie").split(";")[0];
const post = (url, body, headers = {}) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) }).catch((e) => { throw Error(`${url}: ${e.message}`); }).then(async (r) => { const d = await r.json(); if (!r.ok) throw Error(d.error); return d; });

// Games whose table socket is not /api/<code>/socket?token=…
const SOCKETS = { beananza: (origin, s) => [`${origin.replace("http", "ws")}/api/rooms/${s.code}/socket`, ["bean-table", s.token]] };

function listen(url, protocols) {
  const ws = new WebSocket(url, protocols), frames = [];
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
    for (let i = 1; i < n; i++) people.push(await post(`${HUB}/api/party/${host.code}/join`, { name: `Tester ${i}` }));
    const lobbies = people.map((s) => listen(`ws://localhost:8787/api/party/${host.code}/socket?token=${s.token}`));
    open.push(...lobbies);
    await Promise.all(lobbies.map((l) => l.opened));
    await lobbies[0].until((m) => m.type === "state" && m.state.members.filter((x) => x.online).length === n, "everyone in the lobby");
    if (bots) lobbies[0].send({ type: "bots", n: bots });
    lobbies[0].send({ type: "pick", game: g.id });
    if (withSettings) {
      const wanted = Object.fromEntries((g.options ?? []).map((o) => [o.key, other(o)]));
      for (const [key, value] of Object.entries(wanted)) lobbies[0].send({ type: "option", key, value });
      lobbies.forEach((l, i) => { for (const c of g.cosmetics ?? []) l.send({ type: "cosmetic", key: c.key, value: c.choices[(i + 1) % c.choices.length].value }); });
      const seen = await lobbies[0].until((m) => m.type === "state" && Object.entries(wanted).every(([k, v]) => m.state.options?.[k] === v), "the lobby to hold the chosen settings");
      if (!seen) throw Error("settings not held");
    }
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
    const phaseOf = (m) => m.state?.phase ?? m.state?.stage ?? m.phase;
    if (bots) {
      const frame = JSON.stringify(await tables[0].until((m) => m.type !== "error", "the table"));
      const seen = (frame.match(/"(bot|robot)":(true|"(easy|normal|hard)")|"kind":"bot"|"name":"Bot \d+"|"name":"\w+ \(bot\)"/g) ?? []).length;
      if (seen < bots) throw Error(`the table shows ${seen} bot${seen === 1 ? "" : "s"}, wanted ${bots}: ${frame.match(/.{0,80}[Bb]ot.{0,80}/g)?.slice(0, 3).join(" | ") ?? frame.slice(0, 300)}`);
      console.log(`ok   ${g.id}: alone with ${bots} lobby bots, the table seated them (${seen} bot marks)`);
      lobbies[0].send({ type: "propose-exit" });
      continue;
    }
    if (g.setup) {
      await tables[0].until((m) => m.type === "state", "the table");
      console.log(`ok   ${g.id}: ${n} seated, waiting in its own setup (${phaseOf(tables[0].frames.find((m) => m.type === "state"))})`);
    } else {
      const started = await tables[n - 1].until((m) => m.type === "state" && phaseOf(m) && phaseOf(m) !== "lobby", "the game to start by itself");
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
