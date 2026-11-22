// End-to-end: real HTTP + WebSocket clients against `wrangler dev`. Plays a 4-player game to the end, then a
// 2-player game, and checks on every frame that no face-down card's face reaches any client.
//   npx wrangler dev --port 8921      then      node test/e2e.mjs
import assert from "node:assert/strict";

const BASE = process.env.BASE ?? "http://localhost:8921";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let seed = 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const post = async (path, body) => { const r = await fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };

const keys = (o, want, what) => assert.deepEqual(Object.keys(o).sort(), [...want].sort(), `unexpected fields in ${what}: ${JSON.stringify(o)}`);
const EVENT_KEYS = {
  deal: ["round", "who"], draw: ["who", "g", "dir", "next", "left"], accept: ["who", "from"],
  refuse: ["who", "from", "claim", "g", "loser", "points"], roundEnd: ["round", "reason", "loser", "winners"], over: ["round", "reason", "loser", "winners"], lobby: [],
};
const TURN_KEYS = { draw: ["who"], show: ["who", "g", "dir", "to", "readyAt"], give: ["who", "dir", "to"], offer: ["from", "to", "claim", "dir"] };
let framesChecked = 0, hiddenCardsSeen = 0;
// Every field of a frame is on an allow-list, so a new field carrying a hidden face fails here.
function checkFrame(st) {
  keys(st, ["code", "phase", "you", "isHost", "players", "settings", "columns", "shop", "turn", "round", "rounds", "result", "seq", "events", "now", "limit", "maxPlayers", "chat", "nudge"], "state");
  keys(st.shop, ["count", "top"], "shop");
  for (const p of st.players) {
    keys(p, ["name", "host", "online", "pile", "total", "scores", "gifts"], "player");
    for (const c of p.gifts) {
      if (c.up) keys(c, ["up", "g", "dir"], "face-up gift");
      else { keys(c, ["up", "dir"], "face-down gift"); hiddenCardsSeen++; }
      assert.ok(c.dir === 1 || c.dir === -1);
    }
  }
  if (st.turn) keys(st.turn, ["t", ...TURN_KEYS[st.turn.t]], "turn");
  for (const e of st.events) {
    if (e.t === "give") { const k = ["seq", "t", "from", "to", "claim", "src", "dir"]; keys(e, "g" in e ? [...k, "g"] : k, "give event"); }
    else keys(e, ["seq", "t", ...EVENT_KEYS[e.t]], `${e.t} event`);
  }
  framesChecked++;
}

class Client {
  constructor(name) { this.name = name; this.frames = []; this.errors = []; this.waiters = []; }
  async seat(code) {
    const r = await post(code ? `/api/${code}/join` : "/api/create", { name: this.name });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    Object.assign(this, r.body);
    return this;
  }
  open() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(`${BASE.replace("http", "ws")}/api/${this.code}/socket?token=${this.token}`);
      this.ws.onerror = () => reject(Error("socket error"));
      this.ws.onmessage = (m) => {
        const d = JSON.parse(m.data);
        if (d.type === "error") this.errors.push(d.message);
        else { checkFrame(d.state); this.state = d.state; this.frames.push(m.data); }
        const still = [];
        for (const w of this.waiters) (w.test(this) ? w.resolve() : still.push(w));
        this.waiters = still;
        resolve();
      };
    });
  }
  send(a) { this.ws.send(JSON.stringify(a)); }
  until(test, what) {
    if (test(this)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(Error(`${this.name}: timed out waiting for ${what}`)), 8000);
      this.waiters.push({ test, resolve: () => { clearTimeout(t); resolve(); } });
    });
  }
  async refused(a, pattern) {
    const n = this.errors.length;
    this.send(a);
    await this.until((c) => c.errors.length > n, `an error for ${JSON.stringify(a)}`);
    assert.match(this.errors.at(-1), pattern);
  }
}

// Follows every card from public information alone, as a player with perfect memory would. If the server's
// reveals ever disagree with it, the rules or the events are wrong.
function track(model, e, st) {
  if (e.t === "deal") { model.down.clear(); model.fresh = true; }
  else if (e.t === "draw") {
    if (st.turn.t === "give") model.gifts[e.who].push(e.g);
    else model.hand = e.g;
  }
  else if (e.t === "give") {
    const g = e.src === "shop" ? model.hand : model.gifts[e.from].shift();
    if ("g" in e) assert.equal(e.g, g, "a published face matches the tracked card");
    else assert.equal(model.down.has(g), true, "a face is only withheld for a card that was face down");
    model.down.add(g); model.offer = g;
  } else if (e.t === "accept") model.gifts[e.who].push(model.offer);
  else if (e.t === "refuse") {
    assert.equal(e.g, model.offer, "the revealed card is the card that was passed");
    assert.equal(e.loser, e.claim === e.g ? e.who : e.from, "whoever was wrong takes the penalty");
    model.down.delete(e.g); model.refusals++;
  }
}

async function playGame(clients, label) {
  const host = clients[0], model = { gifts: [], down: new Set(), refusals: 0 };
  let seq = host.state.seq, moves = 0;
  host.send({ type: host.state.phase === "over" ? "again" : "start" });
  for (;;) {
    await Promise.all(clients.map((c) => c.until((x) => x.state.seq > seq, `seq > ${seq} (${label})`)));
    const st = host.state;
    for (const e of st.events) if (e.seq > seq) track(model, e, st);
    seq = st.seq;
    // Everyone sees the same table. Only the seat-specific fields differ, so a holder learns nothing extra.
    const common = (c) => JSON.stringify({ ...c.state, you: 0, isHost: 0, now: 0 });
    for (const c of clients) assert.equal(common(c), common(host), "views differ beyond you/isHost");
    if (model.fresh) { model.gifts = st.players.map((p) => p.gifts.map((c) => { assert.equal(c.up, true); return c.g; })); model.fresh = false; }
    if (st.phase === "play") st.players.forEach((p, i) => assert.equal(p.gifts.length, model.gifts[i].length));
    if (st.phase === "over") break;
    if (st.phase === "roundEnd") { host.send({ type: "next" }); continue; }
    const T = st.turn, mover = clients.find((c) => c.state.you === (T.t === "offer" ? T.to : T.who)), bystander = clients.find((c) => c !== mover);
    if (moves++ === 3) {
      await bystander.refused({ type: T.t === "offer" ? "accept" : "draw" }, /not your turn|Nobody is offering/);
      bystander.send({ type: "nudge" });
      await mover.until((c) => c.state.nudge?.to === mover.state.you, "the nudge");
      assert.equal(mover.state.seq, seq, "a nudge is not a move");
    }
    if (T.t === "draw") mover.send({ type: "draw" });
    else if (T.t === "show") {
      if (moves < 3) await mover.refused({ type: "give", name: T.g }, /look first/);
      await sleep(Math.max(0, T.readyAt - st.now) + 60);
      mover.send({ type: "give", name: rnd() < 0.75 ? T.g : (T.g + 1 + Math.floor(rnd() * 58)) % 60 });
    } else if (T.t === "give") {
      const g = model.gifts[st.turn.who][0];
      mover.send({ type: "give", name: rnd() < 0.6 ? g : (g + 1 + Math.floor(rnd() * 58)) % 60 });
    } else mover.send({ type: rnd() < 0.6 ? "accept" : "refuse" });
  }
  const st = host.state, totals = st.players.map((p) => p.total), low = Math.min(...totals);
  assert.equal(totals.reduce((a, b) => a + b, 0), model.refusals, "one penalty point per refusal");
  if (st.result.reason === "limit") assert.equal(Math.max(...st.players.map((p) => p.scores.at(-1))), st.limit, "the round ended on the third penalty");
  assert.deepEqual(st.result.winners, totals.flatMap((v, i) => (v === low ? [i] : [])));
  console.log(`${label}: ${moves} moves, ${model.refusals} refusals, totals ${totals.join("/")}, winners ${st.result.winners.map((i) => st.players[i].name).join("+")}, ended by ${st.result.reason}`);
}

const names = ["Ada", "Bo", "Cy", "Di"];
const a = await new Client(names[0]).seat();
const clients = [a];
for (const n of names.slice(1)) clients.push(await new Client(n).seat(a.code));
assert.equal((await post(`/api/${a.code}/join`, { name: "ada" })).status, 400, "duplicate names are refused");
assert.equal((await post(`/api/${a.code}/resume`, { token: "nope" })).status, 403);
assert.equal((await post(`/api/${a.code}/resume`, { token: clients[2].token })).body.id, clients[2].id, "a seat token resumes its seat");
await Promise.all(clients.map((c) => c.open()));
await Promise.all(clients.map((c) => c.until((x) => x.state.players.filter((p) => p.online).length === 4, "everyone online")));
await clients[1].refused({ type: "start" }, /host/);

await playGame(clients, "4 players");

a.send({ type: "lobby" });
await a.until((c) => c.state.phase === "lobby", "the lobby");
a.send({ type: "kick", player: 3 }); a.send({ type: "kick", player: 2 });
await a.until((c) => c.state.players.length === 2, "two players left");
await clients[3].until((c) => c.state.you === -1, "the removed player to be told");
assert.equal((await post(`/api/${a.code}/resume`, { token: clients[3].token })).status, 403, "a removed seat cannot resume");
a.send({ type: "settings", rounds: true });
await a.until((c) => c.state.settings.rounds, "rounds on");
const pair = clients.slice(0, 2);
await playGame(pair, "2 players, 2 rounds, columns");
assert.equal(a.state.columns, true);
assert.equal(a.state.rounds, 2);
assert.ok(a.state.players.every((p) => p.gifts.length === 2 && p.scores.length === 2));

for (const c of clients) c.ws.close();
console.log(`ok: ${framesChecked} frames checked on ${clients.length} clients, ${hiddenCardsSeen} face-down cards seen with no face attached`);
