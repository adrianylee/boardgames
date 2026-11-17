// Test bot: joins a room and plays whichever role it is given. node scripts/bot.mjs <ROOM> [name] [base]
import * as M from "../public/shared/map.js";
const room = process.argv[2], name = process.argv[3] ?? "Bot", base = process.argv[4] ?? "https://shadows-in-the-forest.beancryptomogul.workers.dev";
const r = await fetch(`${base}/api/${room}/join`, { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name }) });
const seat = await r.json(); if (!r.ok) { console.log(seat); process.exit(1); }
const ws = new WebSocket(`${base.replace("https", "wss")}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`);
const tx = (a) => ws.send(JSON.stringify(a));
let S = null, t = 0;
ws.onmessage = (m) => { if (m.data === "pong") return; const d = JSON.parse(m.data); if (d.type === "error") return console.log("error:", d.message); if (d.type !== "state") return; S = d.state; clearTimeout(t); t = setTimeout(go, 900); };
function go() {
  const me = S.you, L = S.lantern && M.STONES[S.lantern.at];
  if (S.phase === "light" && S.isSeeker) tx({ type: "lantern", stone: M.RED[0] });
  if (S.phase === "seek" && S.isSeeker) {
    if (S.roll.needRoll) return tx({ type: "roll" });
    const at = S.lantern.at, opts = M.NEXT[at].filter((n) => n !== S.lantern.prev || M.STONES[at].kind === "moss");
    tx({ type: "step", to: opts[Math.floor(Math.random() * opts.length)] });
  }
  if (S.phase === "hide" && !S.isSeeker) {
    const mine = S.sh.find((x) => x.owner === me && x.x == null); if (!mine) return;
    const used = new Set(S.sh.filter((x) => x.x != null).map((x) => M.hiderUnder(x.x, x.z)));
    for (const h of M.HIDERS) { if (used.has(h.id)) continue; const dx = h.x - L.x, dz = h.z - L.z, d = Math.hypot(dx, dz), p = { x: h.x + (dx / d) * (h.r + 0.55), z: h.z + (dz / d) * (h.r + 0.55) }; if (M.darkOk(L, p.x, p.z) && M.hiderUnder(p.x, p.z) === h.id) return tx({ type: "place", sid: mine.id, x: p.x, z: p.z }); }
  }
  if (S.phase === "shadows" && !S.isSeeker && !S.done.includes(me)) tx({ type: "done" });
}
setInterval(() => ws.readyState === 1 && ws.send("ping"), 15000);
setTimeout(() => process.exit(0), 20 * 60 * 1000);
