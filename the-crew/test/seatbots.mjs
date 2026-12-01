// Fills seats with simple bots so one human can test the UI alone.
//   node test/seatbots.mjs --base http://127.0.0.1:8963 --room ABCD --bots 3
// Bots never start the game or act for the host unless --host-bots is passed; the human host drives the flow.
import { decide } from "./policy.mjs";

const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i < 0 ? d : process.argv[i + 1] ?? true; };
const base = arg("base", "http://127.0.0.1:8963"), room = arg("room"), count = Number(arg("bots", 2)), autoHost = process.argv.includes("--host-bots");
const delay = Number(arg("delay", 900));
const post = async (path, body) => {
  const r = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw Error(j.error);
  return j;
};
if (!room) { console.error("Pass --room CODE"); process.exit(1); }
const names = ["Ripley", "Coral", "Marlin", "Nemo", "Dory"];
for (let i = 0; i < count; i++) {
  const seat = await post(`/api/${room}/join`, { name: names[i] });
  const ws = new WebSocket(base.replace("http", "ws") + `/api/${room}/socket?token=${seat.token}`);
  let busy = false, last = null;
  setInterval(() => ws.readyState === 1 && ws.send("ping"), 20000).unref();
  ws.onmessage = (e) => {
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "error" && last) { busy = false; m.state = last; m.type = "state"; } else if (m.type === "state") last = m.state;
    if (m.type !== "state" || busy) return;
    const a = decide(m.state, { autoHost });
    if (!a) return;
    busy = true;
    setTimeout(() => { busy = false; ws.send(JSON.stringify(a)); }, delay + Math.random() * delay);
  };
  console.log(`${names[i]} seated in ${room}`);
}
