import test from "node:test";
import assert from "node:assert/strict";
import { REGISTRY, assertGame } from "../public/shared/registry.js";
import { RoomHost, TICK_MS } from "../src/host.js";
import { COMMANDS, COUNTDOWN_MS, HOST_GRACE_MS, LOBBY_GRACE_MS, MATCH_GRACE_MS, assignRoles, createRoom, lobbyCheck } from "../src/room.js";
import { COMMAND_FIELDS, parseClient } from "../src/protocol.js";

const SHIPPED = Object.keys(REGISTRY);
const PROBE_ROUND_MS = 60000;

// A game the tests fully control. It goes through the same registry and RoomHost as the shipped
// games, echoes each viewer's own TickInput back in its view, and ends a round on demand.
const probe = {
  slug: "probe",
  title: "Probe",
  inspiredBy: "test fixture",
  blurb: "test fixture",
  roles: {
    special: { key: "boss", label: "Boss", avatars: 2, buttons: ["a", "b"] },
    crew: { key: "grunt", label: "Grunt", min: 1, max: 2, buttons: ["a"] },
  },
  settings: [{ key: "speed", label: "Speed", options: ["slow", "fast"], default: "slow" }],
  config: { match: { rounds: 2, roundMs: 60000, roundEndMs: 1000 } },
  force: null,
  crash: false,
  init: (start) => ({ round: start.round, settings: start.settings, steps: 0, last: {}, presses: {}, dropped: [], pings: [] }),
  step(sim, inputs) {
    sim.steps += 1;
    for (const [seat, input] of inputs) {
      sim.last[seat] = input;
      if (input.pressed) (sim.presses[seat] ??= []).push(input.pressed);
    }
  },
  outcome(sim, timeUp) {
    if (probe.crash) throw new Error("probe crashed");
    const winner = probe.force ?? (timeUp ? "crew" : null);
    probe.force = null;
    return winner && { winner, headline: `${winner} took round ${sim.round}` };
  },
  view: (sim, viewer) => ({
    viewer,
    round: sim.round,
    settings: sim.settings,
    steps: sim.steps,
    input: sim.last[viewer.seat] ?? null,
    presses: sim.presses[viewer.seat] ?? [],
    stepped: Object.keys(sim.last),
    dropped: sim.dropped,
    pings: sim.pings,
  }),
  dropSeat: (sim, seat) => void sim.dropped.push(seat),
  secrets: () => [],
  ping: (sim, seat, payload) => void sim.pings.push({ seat, ...payload }),
};
assertGame("probe", probe);
REGISTRY.probe = probe;
test.beforeEach(() => {
  probe.force = null;
  probe.crash = false;
});

/** An in-memory HostPort with a clock the test moves by hand. */
function fakePort() {
  const port = {
    time: 1_000_000,
    online: new Set(),
    sent: [],
    closed: [],
    saves: [],
    wake: null,
    tick: null,
    now: () => port.time,
    connected: () => [...port.online],
    send: (seat, data) => port.sent.push({ seat, frame: JSON.parse(data) }),
    close(seat, code) {
      port.online.delete(seat);
      port.closed.push({ seat, code });
    },
    save: (record) => port.saves.push(record && structuredClone(record)),
    wakeAt: (at) => void (port.wake = at),
    every(fn, ms) {
      assert.equal(ms, 50, "the tick runs at 20 Hz");
      port.tick = fn;
      return () => void (port.tick = null);
    },
  };
  return port;
}

class Table {
  /** Creates a room, joins `names.length - 1` more seats and connects everyone. The first name hosts. */
  static async open(names, { game = "probe", ready = true } = {}) {
    const t = new Table();
    const created = await t.host.http("create", "ABCD", { name: names[0] });
    assert.equal(created.status, 200);
    t.seats.push({ name: names[0], ...created.body });
    t.connect(created.body.id);
    for (const name of names.slice(1)) await t.join(name);
    t.cmd(t.seats[0].id, "pickGame", { game });
    if (ready) t.readyAll();
    return t;
  }
  constructor(record = null, port = fakePort()) {
    this.port = port;
    this.host = RoomHost.restore(record, port);
    this.seats = [];
  }
  get ids() {
    return this.seats.map((s) => s.id);
  }
  async join(name, { connect = true } = {}) {
    const res = await this.host.http("join", "ABCD", { name });
    if (res.status === 200) {
      this.seats.push({ name, ...res.body });
      if (connect) this.connect(res.body.id);
    }
    return res;
  }
  connect(id) {
    this.port.online.add(id);
    this.host.connected(id);
  }
  disconnect(id) {
    this.port.online.delete(id);
    this.host.disconnected(id);
  }
  send(id, msg) {
    this.host.message(id, JSON.stringify(msg));
  }
  cmd(id, op, fields = {}) {
    this.send(id, { t: "cmd", op, ...fields });
  }
  input(id, seq, fields = {}) {
    this.send(id, { t: "in", seq, axes: [{ x: 0, y: 0 }], aim: null, held: 0, taps: [], ...fields });
  }
  readyAll() {
    const ready = new Set(this.room().seats.filter((s) => s.ready).map((s) => s.id));
    for (const id of this.port.connected()) if (!ready.has(id)) this.cmd(id, "ready", { value: true });
  }
  /** Moves the clock in tick steps, firing the alarm and the interval the way a real port would. */
  elapse(ms) {
    for (let left = ms; left > 0; left -= TICK_MS) {
      this.port.time += TICK_MS;
      if (this.port.wake !== null && this.port.wake <= this.port.time) {
        this.port.wake = null;
        this.host.wake();
      }
      this.port.tick?.();
    }
  }
  /** Ticks until the room reaches a phase, and fails if it takes longer than maxMs. */
  until(kind, maxMs) {
    for (let waited = 0; this.phase().kind !== kind; waited += TICK_MS) {
      assert.ok(waited <= maxMs, `phase ${kind} not reached in ${maxMs} ms, still ${this.phase().kind}`);
      this.elapse(TICK_MS);
    }
  }
  last(id, t) {
    return this.port.sent.findLast((m) => m.seat === id && m.frame.t === t)?.frame;
  }
  frame(id = this.viewer()) {
    return this.last(id, "room");
  }
  room(id = this.viewer()) {
    return this.frame(id).room;
  }
  /** Any connected seat: room frames carry the same RoomView to everyone. */
  viewer() {
    return this.port.connected()[0];
  }
  phase(id = this.viewer()) {
    return this.room(id).phase;
  }
  view(id) {
    return this.last(id, "snap")?.game;
  }
  snaps(id) {
    return this.port.sent.filter((m) => m.seat === id && m.frame.t === "snap");
  }
  errors(id) {
    return this.port.sent.filter((m) => m.seat === id && m.frame.t === "err").map((m) => m.frame.message);
  }
  roles() {
    return Object.fromEntries(this.port.connected().map((id) => [id, this.frame(id).role]));
  }
  /** Start, then run the countdown out. */
  play(host = this.room().hostSeat) {
    this.cmd(host, "start");
    assert.equal(this.phase().kind, "countdown", this.errors(host).at(-1));
    this.until("playing", COUNTDOWN_MS + TICK_MS);
  }
}

// ---- lobby ----------------------------------------------------------------------------------

test("a lobby of 1 cannot start, 2 to 5 can, and a sixth player cannot join", async () => {
  for (const slug of SHIPPED) {
    const t = await Table.open(["P1"], { game: slug });
    assert.equal(t.room().check.ok, false, `${slug} with 1 player`);
    t.cmd(t.ids[0], "start");
    assert.equal(t.phase().kind, "lobby");
    assert.match(t.errors(t.ids[0]).at(-1), /at least 2 players/);
    for (let n = 2; n <= 5; n++) {
      await t.join(`P${n}`);
      t.readyAll();
      assert.deepEqual(t.room().check, { ok: true }, `${slug} with ${n} players`);
    }
    const sixth = await t.join("P6");
    assert.equal(sixth.status, 400);
    assert.equal(sixth.body.error, "This room is full.");
    assert.equal(t.room().seats.length, 5);
    t.cmd(t.ids[0], "start");
    assert.equal(t.phase().kind, "countdown", `${slug} starts with 5`);
  }
});

test("six present seats never pass the lobby check, even in a record that somehow holds them", () => {
  const room = createRoom("ABCD", "P1", "s1", 0);
  for (let n = 2; n <= 6; n++) room.seats.push({ id: `s${n}`, name: `P${n}`, joinedAt: n, offlineSince: null, ready: true });
  const all = room.seats.map((s) => s.id);
  assert.equal(lobbyCheck(room, all).ok, false);
  assert.equal(lobbyCheck(room, all.slice(0, 5)).ok, true);
});

test("the player cap comes from the selected game's crew table", async () => {
  const t = await Table.open(["A", "B", "C", "D"], { game: "probe" });
  assert.deepEqual(t.room().check, { ok: false, reason: "Probe seats up to 3 players." });
  t.cmd(t.ids[0], "pickGame", { game: SHIPPED[0] });
  t.readyAll();
  assert.deepEqual(t.room().check, { ok: true });
});

test("only connected seats count as present", async () => {
  const t = await Table.open(["A", "B"]);
  assert.equal(t.room().check.ok, true);
  t.disconnect(t.ids[1]);
  assert.equal(t.room().check.ok, false);
  assert.deepEqual(t.room().seats.map((s) => s.online), [true, false]);
});

test("start waits until every present non-host seat is ready", async () => {
  const t = await Table.open(["A", "B", "C"], { ready: false });
  const [a, b, c] = t.ids;
  assert.deepEqual(t.room().check, { ok: false, reason: "Waiting for 2 players to ready up." });
  t.cmd(a, "start");
  assert.equal(t.phase().kind, "lobby");
  t.cmd(b, "ready", { value: true });
  assert.deepEqual(t.room().check, { ok: false, reason: "Waiting for 1 player to ready up." });
  assert.deepEqual(t.room().seats.map((s) => s.ready), [false, true, false]);
  t.cmd(c, "ready", { value: true });
  assert.deepEqual(t.room().check, { ok: true }, "the host never has to ready up");
  t.cmd(c, "ready", { value: false });
  assert.equal(t.room().check.ok, false);
  t.cmd(c, "ready", { value: true });
  t.cmd(a, "start");
  assert.equal(t.phase().kind, "countdown");
  assert.deepEqual(t.room().seats.map((s) => s.ready), [false, false, false], "ready resets when a match starts");
  t.cmd(b, "ready", { value: true });
  assert.match(t.errors(b).at(-1), /not available/);
});

test("ready resets when the selected game changes, and only then", async () => {
  const t = await Table.open(["A", "B"], { game: SHIPPED[0] });
  assert.deepEqual(t.room().seats.map((s) => s.ready), [true, true]);
  t.cmd(t.ids[0], "pickGame", { game: SHIPPED[0] });
  assert.deepEqual(t.room().seats.map((s) => s.ready), [true, true]);
  t.cmd(t.ids[0], "pickGame", { game: SHIPPED[1] });
  assert.deepEqual(t.room().seats.map((s) => s.ready), [false, false]);
});

test("the host picks who plays the special role", async () => {
  const t = await Table.open(["A", "B", "C"]);
  const [a, b, c] = t.ids;
  t.cmd(a, "pickSpecial", { seat: c });
  assert.equal(t.room().specialPick, c);
  t.play();
  assert.deepEqual(t.roles(), { [a]: "crew", [b]: "crew", [c]: "special" });
  assert.deepEqual(t.phase().match.roster, { special: c, crew: [a, b] });
});

test("a picked special who is not connected blocks the start", async () => {
  const t = await Table.open(["A", "B", "C"]);
  t.cmd(t.ids[0], "pickSpecial", { seat: t.ids[2] });
  t.disconnect(t.ids[2]);
  assert.deepEqual(t.room().check, { ok: false, reason: "The picked Boss is not here." });
  t.cmd(t.ids[0], "pickSpecial", { seat: "nobody" });
  assert.match(t.errors(t.ids[0]).at(-1), /not in the room/);
  t.cmd(t.ids[0], "pickSpecial", { seat: "random" });
  assert.deepEqual(t.room().check, { ok: true });
});

test("random assignment draws one special and makes everyone else crew", async () => {
  const present = ["s1", "s2", "s3", "s4"];
  assert.deepEqual(assignRoles(present, "random", () => 0), { special: "s1", crew: ["s2", "s3", "s4"] });
  assert.deepEqual(assignRoles(present, "random", () => 0.5), { special: "s3", crew: ["s1", "s2", "s4"] });
  assert.deepEqual(assignRoles(present, "random", () => 0.999999), { special: "s4", crew: ["s1", "s2", "s3"] });
  assert.deepEqual(assignRoles(present, "s2", () => 0), { special: "s2", crew: ["s1", "s3", "s4"] });

  const t = await Table.open(["A", "B", "C"]);
  assert.equal(t.room().specialPick, "random");
  t.play();
  const roles = Object.values(t.roles()).sort();
  assert.deepEqual(roles, ["crew", "crew", "special"]);
});

test("host-only commands are refused for everyone else and change nothing", async () => {
  const t = await Table.open(["A", "B"]);
  const [a, b] = t.ids, before = structuredClone(t.room());
  for (const [op, fields] of [["start", {}], ["pickGame", { game: SHIPPED[0] }], ["setSetting", { key: "speed", value: "fast" }], ["pickSpecial", { seat: b }]]) {
    t.cmd(b, op, fields);
    assert.equal(t.errors(b).at(-1), "Only the host can do that.", op);
    t.elapse(1000);
  }
  assert.deepEqual(t.room(), before);
  t.play(a);
  t.cmd(b, "endMatch");
  assert.equal(t.errors(b).at(-1), "Only the host can do that.");
  assert.equal(t.phase().kind, "playing");
});

test("settings are validated against the game's options and kept per game", async () => {
  const t = await Table.open(["A", "B"]);
  const a = t.ids[0];
  assert.deepEqual(t.room().settings, { speed: "slow" });
  t.cmd(a, "setSetting", { key: "speed", value: "fast" });
  assert.deepEqual(t.room().settings, { speed: "fast" });
  t.cmd(a, "setSetting", { key: "speed", value: "ludicrous" });
  assert.equal(t.errors(a).at(-1), "Unknown option.");
  t.cmd(a, "setSetting", { key: "gravity", value: "fast" });
  assert.equal(t.errors(a).at(-1), "Unknown setting.");
  t.elapse(1000);
  t.cmd(a, "pickGame", { game: SHIPPED[0] });
  const defaults = Object.fromEntries(REGISTRY[SHIPPED[0]].settings.map((s) => [s.key, s.default]));
  assert.deepEqual(t.room().settings, defaults);
  t.cmd(a, "pickGame", { game: "probe" });
  assert.deepEqual(t.room().settings, { speed: "fast" });
  t.readyAll();
  t.play();
  assert.deepEqual(t.view(a).settings, { speed: "fast" }, "the game receives the chosen settings");
});

test("the lobby catalog lists every registered game with its role and settings tables", async () => {
  const t = await Table.open(["A"]);
  const catalog = t.room().catalog;
  assert.deepEqual(catalog.map((g) => g.slug), Object.keys(REGISTRY));
  for (const entry of catalog) {
    const game = REGISTRY[entry.slug];
    assert.deepEqual(entry, { slug: game.slug, title: game.title, inspiredBy: game.inspiredBy, blurb: game.blurb, roles: game.roles, settings: game.settings });
  }
});

test("the shipped games declare the contract's role tables", () => {
  assert.deepEqual(SHIPPED, ["ghost-mansion", "sweet-day", "mario-chase"]);
  const avatars = { "ghost-mansion": 1, "sweet-day": 2, "mario-chase": 1 };
  for (const slug of SHIPPED) {
    const { special, crew } = REGISTRY[slug].roles;
    assert.equal(special.avatars, avatars[slug], slug);
    assert.deepEqual([crew.min, crew.max], [1, 4], slug);
    assert.ok(REGISTRY[slug].settings.length <= 2, slug);
  }
});

// ---- one room, three games --------------------------------------------------------------------

test("all three games run in one room: same code, seats, sessions and sockets", async () => {
  const t = await Table.open(["A", "B", "C", "D", "E"], { game: SHIPPED[0] });
  const host = t.ids[0], seatsBefore = t.room().seats.map((s) => s.id);
  for (const slug of SHIPPED) {
    const timing = REGISTRY[slug].config.match;
    t.cmd(host, "pickGame", { game: slug });
    assert.equal(t.phase().kind, "lobby");
    assert.equal(t.room().game, slug);
    t.readyAll();
    t.play(host);
    assert.equal(t.phase().match.game, slug);
    for (const id of t.ids) {
      assert.ok(t.view(id), `${slug}: ${id} receives snapshots`);
      assert.ok(["special", "crew"].includes(t.frame(id).role));
    }
    t.until("roundEnd", timing.roundMs + TICK_MS);
    const { outcome, match } = t.phase();
    assert.ok(["special", "crew"].includes(outcome.winner), `${slug}: the round ends with a winner`);
    const winners = outcome.winner === "special" ? [match.roster.special] : match.roster.crew;
    assert.deepEqual(match.points, Object.fromEntries(t.ids.map((id) => [id, winners.includes(id) ? 1 : 0])), `${slug}: 1 point to each winner`);
    t.cmd(host, "endMatch");
    assert.deepEqual([t.phase().kind, t.phase().reason], ["matchEnd", "hostEnded"]);
    t.elapse(1000);
  }
  assert.equal(t.room().code, "ABCD");
  assert.deepEqual(t.room().seats.map((s) => s.id), seatsBefore);
  assert.deepEqual(t.port.closed, [], "no socket was closed");
  for (const seat of t.seats) {
    assert.equal(await t.host.authorize(seat.token), seat.id);
    assert.deepEqual((await t.host.http("resume", "ABCD", { token: seat.token })).body, { code: "ABCD", id: seat.id, token: seat.token });
  }
});

// ---- phases ----------------------------------------------------------------------------------

test("the sim keeps real-time pace when the interval fires late", async () => {
  const t = await Table.open(["A", "B"]);
  const [a] = t.ids;
  t.play();
  const before = t.view(a).steps;
  for (let i = 0; i < 16; i++) {
    t.port.time += 62.5;
    t.port.tick?.();
  }
  assert.equal(t.view(a).steps - before, 20, "1 s of wall time is 20 steps even at 16 Hz timers");
  t.port.time += 10_000;
  t.port.tick?.();
  assert.equal(t.view(a).steps - before, 24, "a long stall catches up at most 4 steps");
});

test("a match walks lobby, countdown, playing, roundEnd for each round, then matchEnd", async () => {
  const t = await Table.open(["A", "B", "C"]);
  const [a, b, c] = t.ids;
  t.cmd(a, "pickSpecial", { seat: b });
  t.cmd(a, "start");
  const startedAt = t.port.time;
  assert.deepEqual([t.phase().kind, t.phase().endsAt, t.phase().match.round], ["countdown", startedAt + COUNTDOWN_MS, 1]);
  t.elapse(COUNTDOWN_MS - TICK_MS);
  assert.equal(t.phase().kind, "countdown");
  assert.equal(t.view(a).steps, 0, "snapshots flow during the countdown, and the sim does not step");
  t.elapse(TICK_MS);
  assert.deepEqual([t.phase().kind, t.phase().endsAt], ["playing", t.port.time + PROBE_ROUND_MS]);

  probe.force = "special";
  t.elapse(TICK_MS);
  assert.equal(t.phase().kind, "roundEnd");
  assert.deepEqual(t.phase().outcome, { winner: "special", headline: "special took round 1" });
  assert.deepEqual(t.phase().match.points, { [a]: 0, [b]: 1, [c]: 0 });
  const frozen = t.view(a).steps;
  t.elapse(1000 - TICK_MS);
  assert.equal(t.phase().kind, "roundEnd");
  assert.equal(t.view(a).steps, frozen, "the sim is frozen during roundEnd");
  t.elapse(TICK_MS);
  assert.deepEqual([t.phase().kind, t.phase().match.round], ["countdown", 2]);
  assert.deepEqual([t.view(a).round, t.view(a).steps], [2, 0], "each round gets a fresh sim");

  t.until("playing", COUNTDOWN_MS);
  t.elapse(PROBE_ROUND_MS - TICK_MS);
  assert.equal(t.phase().kind, "playing");
  t.elapse(TICK_MS);
  assert.equal(t.phase().kind, "roundEnd", "the round ends by timer");
  assert.equal(t.phase().outcome.winner, "crew");
  t.elapse(1000);
  assert.deepEqual([t.phase().kind, t.phase().reason], ["matchEnd", "complete"]);
  assert.deepEqual(t.phase().match.points, { [a]: 1, [b]: 1, [c]: 1 });
  assert.equal(t.port.tick, null, "the tick stops with the match");
  assert.equal("seed" in t.phase().match, false, "the seed stays on the server");
});

test("commands outside their phase are refused and leave the phase alone", async () => {
  const t = await Table.open(["A", "B"]);
  const a = t.ids[0];
  const refused = (op, fields = {}) => {
    const kind = t.phase().kind;
    t.elapse(200);
    t.cmd(a, op, fields);
    assert.equal(t.errors(a).at(-1), "That is not available right now.", `${op} in ${kind}`);
    assert.equal(t.phase().kind, kind, `${op} in ${kind}`);
  };
  for (const op of ["rematch", "toLobby", "endMatch", "ping"]) refused(op);
  t.cmd(a, "start");
  for (const op of ["start", "rematch", "toLobby", "ping"]) refused(op);
  refused("pickGame", { game: "probe" });
  refused("setSetting", { key: "speed", value: "fast" });
  refused("pickSpecial", { seat: "random" });
  refused("rename", { name: "Zed" });
  t.until("playing", COUNTDOWN_MS);
  for (const op of ["start", "rematch", "toLobby"]) refused(op);
  refused("pickGame", { game: "probe" });
  probe.force = "crew";
  t.elapse(TICK_MS);
  assert.equal(t.phase().kind, "roundEnd");
  for (const op of ["start", "rematch", "toLobby", "ping"]) refused(op);
  t.cmd(a, "endMatch");
  assert.equal(t.phase().kind, "matchEnd");
  for (const op of ["start", "endMatch", "ping"]) refused(op);
  refused("setSetting", { key: "speed", value: "fast" });
});

test("rematch needs the lobby check again and deals a fresh match; toLobby returns to the lobby", async () => {
  const t = await Table.open(["A", "B", "C"]);
  const [a, b, c] = t.ids;
  t.cmd(a, "pickSpecial", { seat: b });
  t.play();
  probe.force = "special";
  t.elapse(TICK_MS);
  t.cmd(a, "endMatch");
  assert.equal(t.phase().match.points[b], 1);

  t.cmd(a, "rematch");
  assert.match(t.errors(a).at(-1), /Waiting for 2 players/);
  assert.equal(t.phase().kind, "matchEnd");
  t.cmd(a, "pickSpecial", { seat: c });
  t.readyAll();
  t.cmd(a, "rematch");
  assert.equal(t.phase().kind, "countdown");
  assert.deepEqual(t.phase().match.roster, { special: c, crew: [a, b] }, "new roles from the current pick");
  assert.deepEqual([t.phase().match.round, t.phase().match.points], [1, { [a]: 0, [b]: 0, [c]: 0 }]);
  assert.equal(t.phase().match.game, "probe");

  t.elapse(1000);
  t.cmd(a, "endMatch");
  t.cmd(a, "toLobby");
  assert.deepEqual(t.phase(), { kind: "lobby" });
  assert.equal(t.frame(a).role, null);
});

test("picking a game from matchEnd returns to the lobby with that game selected", async () => {
  const t = await Table.open(["A", "B"]);
  t.play();
  t.cmd(t.ids[0], "endMatch");
  t.cmd(t.ids[0], "pickGame", { game: SHIPPED[2] });
  assert.deepEqual(t.phase(), { kind: "lobby" });
  assert.equal(t.room().game, SHIPPED[2]);
  t.cmd(t.ids[0], "pickGame", { game: "no-such-game" });
  assert.equal(t.errors(t.ids[0]).at(-1), "Unknown game.");
});

// ---- presence --------------------------------------------------------------------------------

test("reconnecting mid-match restores the same seat and role", async () => {
  const t = await Table.open(["A", "B", "C"]);
  const [a, b] = t.ids;
  t.cmd(a, "pickSpecial", { seat: b });
  t.play();
  t.disconnect(b);
  assert.equal(t.room(a).seats[1].online, false);
  t.elapse(MATCH_GRACE_MS - 1000);
  assert.equal(t.phase().kind, "playing");

  const resumed = await t.host.http("resume", "ABCD", { token: t.seats[1].token });
  assert.deepEqual(resumed, { status: 200, body: { code: "ABCD", id: b, token: t.seats[1].token } });
  assert.equal(await t.host.authorize(t.seats[1].token), b);
  const sentBefore = t.port.sent.length;
  t.connect(b);
  const fresh = t.port.sent.slice(sentBefore).filter((m) => m.seat === b).map((m) => m.frame);
  assert.deepEqual(fresh.map((f) => f.t), ["room", "snap"], "a new socket gets the room and the current snapshot at once");
  assert.equal(fresh[0].role, "special");
  assert.deepEqual(fresh[1].game.viewer, { seat: b, role: "special" });
  t.elapse(MATCH_GRACE_MS);
  assert.equal(t.phase().kind, "playing", "the grace clock reset on reconnect");
});

test("a wrong or unknown token opens nothing", async () => {
  const t = await Table.open(["A", "B"]);
  assert.equal(await t.host.authorize("not-a-token"), null);
  assert.equal(await t.host.authorize(null), null);
  assert.equal(await t.host.authorize(t.seats[0].id), null, "a seat id is not a credential");
  assert.equal((await t.host.http("resume", "ABCD", { token: "nope" })).status, 403);
});

test("the host role moves to the earliest-joined connected seat after HOST_GRACE_MS", async () => {
  const t = await Table.open(["A", "B", "C"]);
  const [a, b, c] = t.ids;
  t.disconnect(a);
  t.elapse(HOST_GRACE_MS - TICK_MS);
  assert.equal(t.room(b).hostSeat, a, "inside the grace window the host keeps the role");
  t.elapse(TICK_MS);
  assert.equal(t.room(b).hostSeat, b);
  t.connect(a);
  assert.equal(t.room(a).hostSeat, b, "coming back does not take the role back");
  t.cmd(a, "start");
  assert.equal(t.errors(a).at(-1), "Only the host can do that.");

  t.disconnect(b);
  t.elapse(HOST_GRACE_MS);
  assert.equal(t.room(c).hostSeat, a, "earliest joined, not next in line");
});

test("a host who returns inside the grace window stays host", async () => {
  const t = await Table.open(["A", "B"]);
  t.disconnect(t.ids[0]);
  t.elapse(HOST_GRACE_MS - 1000);
  t.connect(t.ids[0]);
  t.elapse(HOST_GRACE_MS * 2);
  assert.equal(t.room().hostSeat, t.ids[0]);
});

test("the host role also transfers during a match", async () => {
  const t = await Table.open(["A", "B", "C"]);
  const [a, b] = t.ids;
  t.cmd(a, "pickSpecial", { seat: t.ids[2] });
  t.play();
  t.disconnect(a);
  t.elapse(HOST_GRACE_MS);
  assert.equal(t.room(b).hostSeat, b);
  t.cmd(b, "endMatch");
  assert.equal(t.phase().kind, "matchEnd");
});

test("the special leaving for good ends the match as specialLeft, and the room plays on", async () => {
  const t = await Table.open(["A", "B", "C"]);
  const [a, b, c] = t.ids;
  t.cmd(a, "pickSpecial", { seat: a });
  t.play();
  t.disconnect(a);
  t.elapse(MATCH_GRACE_MS - TICK_MS);
  assert.equal(t.phase().kind, "playing");
  t.elapse(TICK_MS);
  assert.deepEqual([t.phase().kind, t.phase().reason], ["matchEnd", "specialLeft"]);
  assert.equal(t.port.tick, null);
  const snaps = t.snaps(b).length;
  t.elapse(2000);
  assert.equal(t.snaps(b).length, snaps, "no snapshots after the match ended");

  assert.equal(t.room().hostSeat, b, "the host role moved on while A was away");
  assert.deepEqual(t.room().seats.map((s) => s.id), [a, b, c], "the seat is kept through the lobby grace");
  t.readyAll();
  t.cmd(b, "rematch");
  assert.equal(t.errors(b).at(-1), "The picked Boss is not here.");
  t.cmd(b, "pickSpecial", { seat: "random" });
  t.cmd(b, "rematch");
  assert.equal(t.phase().kind, "countdown");
  assert.deepEqual(t.phase().match.roster.crew.concat(t.phase().match.roster.special).sort(), [b, c].sort());
  t.until("playing", COUNTDOWN_MS);
  t.connect(a);
  assert.equal(t.frame(a).role, "bench", "back too late for this match");
  assert.deepEqual(t.view(a).viewer, { seat: a, role: "bench" });
});

test("crew leaving for good are dropped one by one, and the last one ends the match as crewEmpty", async () => {
  const t = await Table.open(["A", "B", "C"]);
  const [a, b, c] = t.ids;
  t.cmd(a, "pickSpecial", { seat: a });
  t.play();
  t.disconnect(b);
  t.elapse(MATCH_GRACE_MS);
  assert.equal(t.phase().kind, "playing");
  assert.deepEqual(t.phase().match.roster, { special: a, crew: [c] });
  assert.deepEqual(t.view(a).dropped, [b], "the game was told to remove the avatar");
  t.connect(b);
  assert.equal(t.frame(b).role, "bench");

  t.disconnect(c);
  t.elapse(MATCH_GRACE_MS);
  assert.deepEqual([t.phase().kind, t.phase().reason], ["matchEnd", "crewEmpty"]);

  t.connect(c);
  t.cmd(a, "toLobby");
  t.readyAll();
  t.play(a);
  assert.deepEqual(t.roles(), { [a]: "special", [b]: "crew", [c]: "crew" }, "everyone is dealt back in");
});

test("a 2-player match ends as crewEmpty when its only crew seat lapses", async () => {
  const t = await Table.open(["A", "B"]);
  const [a, b] = t.ids;
  t.cmd(a, "pickSpecial", { seat: a });
  t.play();
  t.disconnect(b);
  t.elapse(MATCH_GRACE_MS);
  assert.deepEqual([t.phase().kind, t.phase().reason], ["matchEnd", "crewEmpty"]);
});

test("the host can remove a stuck seat in the lobby, and nobody else can", async () => {
  const t = await Table.open(["A", "B", "C", "D", "E"]);
  const [a, b, c] = t.ids;
  t.disconnect(c);
  assert.equal((await t.join("F")).body.error, "This room is full.");
  t.cmd(b, "kick", { seat: c });
  assert.ok(t.room(a).seats.some((s) => s.id === c), "a guest cannot remove anyone");
  t.cmd(a, "kick", { seat: a });
  assert.ok(t.room(a).seats.some((s) => s.id === a), "the host cannot remove themself");
  t.cmd(a, "kick", { seat: c });
  assert.ok(!t.room(a).seats.some((s) => s.id === c), "the stuck seat is gone");
  assert.equal((await t.host.http("resume", "ABCD", { token: t.seats[2].token })).status, 403, "its seat token no longer resumes");
  assert.equal((await t.join("F")).status, 200, "the freed seat takes a new player");
});

test("leave removes the seat at once, in a match and in the lobby", async () => {
  const t = await Table.open(["A", "B", "C"]);
  const [a, b, c] = t.ids;
  t.cmd(a, "pickSpecial", { seat: a });
  t.play();
  t.cmd(c, "leave");
  assert.deepEqual(t.port.closed, [{ seat: c, code: 4002 }]);
  assert.deepEqual(t.room().seats.map((s) => s.id), [a, b]);
  assert.equal(await t.host.authorize(t.seats[2].token), null, "the session is gone");
  assert.equal(t.phase().kind, "playing");
  t.elapse(TICK_MS);
  assert.deepEqual(t.view(a).dropped, [c]);

  t.cmd(a, "leave");
  assert.deepEqual([t.phase(b).kind, t.phase(b).reason], ["matchEnd", "specialLeft"]);
  assert.equal(t.room(b).hostSeat, b, "a leaving host hands over without a grace wait");
  assert.equal(t.room(b).specialPick, "random", "a pick naming a removed seat falls back to random");

  t.cmd(b, "leave");
  assert.equal(t.port.saves.at(-1), null, "the last seat leaving deletes the room");
  assert.equal((await t.host.http("join", "ABCD", { name: "Late" })).status, 404);
});

test("an offline seat is removed from the lobby after LOBBY_GRACE_MS", async () => {
  const t = await Table.open(["A", "B", "C"]);
  const [a, b, c] = t.ids;
  t.disconnect(c);
  t.elapse(LOBBY_GRACE_MS - TICK_MS);
  assert.deepEqual(t.room().seats.map((s) => s.id), [a, b, c]);
  t.elapse(TICK_MS);
  assert.deepEqual(t.room().seats.map((s) => s.id), [a, b]);
  assert.equal(await t.host.authorize(t.seats[2].token), null);
  assert.equal((await t.host.http("resume", "ABCD", { token: t.seats[2].token })).status, 403);
});

test("a room everyone walked away from closes itself", async () => {
  const t = await Table.open(["A", "B"]);
  t.disconnect(t.ids[0]);
  t.disconnect(t.ids[1]);
  t.elapse(LOBBY_GRACE_MS);
  assert.equal(t.port.saves.at(-1), null);
  assert.equal(t.port.wake, null);
  assert.equal((await t.host.http("join", "ABCD", { name: "Late" })).status, 404);
});

test("a seat that joins mid-match sits on the bench and is dealt in at the next start", async () => {
  const t = await Table.open(["A", "B"]);
  t.play();
  assert.equal((await t.join("C")).status, 200);
  const c = t.ids[2];
  assert.equal(t.frame(c).role, "bench");
  assert.deepEqual(t.view(c).viewer, { seat: c, role: "bench" });
  t.input(c, 1, { axes: [{ x: 1, y: 0 }] });
  t.elapse(TICK_MS);
  assert.deepEqual(t.view(c).stepped.sort(), [t.ids[0], t.ids[1]].sort(), "a bench seat has no input slot");
  t.cmd(t.ids[0], "endMatch");
  t.readyAll();
  t.cmd(t.ids[0], "rematch");
  assert.notEqual(t.frame(c).role, "bench");
});

test("names are cleaned and bounded, on join and on rename", async () => {
  const t = await Table.open(["  Ada   Lovelace "]);
  assert.equal(t.room().seats[0].name, "Ada Lovelace");
  assert.equal((await t.join("")).status, 400);
  assert.equal((await t.join("x".repeat(21))).status, 400);
  t.cmd(t.ids[0], "rename", { name: " Grace " });
  assert.equal(t.room().seats[0].name, "Grace");
  t.cmd(t.ids[0], "rename", { name: "   " });
  assert.match(t.errors(t.ids[0]).at(-1), /1 to 20 characters/);
  assert.equal(t.room().seats[0].name, "Grace");
});

// ---- input ------------------------------------------------------------------------------------

async function playing(names = ["A", "B", "C"]) {
  const t = await Table.open(names);
  t.cmd(t.ids[0], "pickSpecial", { seat: t.ids[0] });
  t.play();
  return t;
}

test("stale and duplicate input frames are ignored", async () => {
  const t = await playing();
  const b = t.ids[1], right = { x: 1, y: 0 }, left = { x: -1, y: 0 }, up = { x: 0, y: -1 };
  t.input(b, 5, { axes: [right] });
  t.elapse(TICK_MS);
  assert.deepEqual(t.view(b).input.axes, [right]);
  t.input(b, 4, { axes: [left] });
  t.input(b, 5, { axes: [left] });
  t.elapse(TICK_MS);
  assert.deepEqual(t.view(b).input.axes, [right], "seq 4 and a replayed seq 5 change nothing");
  t.input(b, 6, { axes: [up] });
  t.elapse(TICK_MS);
  assert.deepEqual(t.view(b).input.axes, [up]);
  assert.deepEqual(t.errors(b), [], "stale frames are dropped quietly");
});

test("each seat's input is cut to its role: axes per avatar, buttons per role, unit-length axes", async () => {
  const t = await playing();
  const [a, b] = t.ids;
  t.input(b, 1, { axes: [{ x: 3, y: 4 }, { x: 1, y: 0 }], aim: 1.5, held: 0b111, taps: [0, 0, 0] });
  t.input(a, 1, { axes: [{ x: 0, y: 1 }], held: 0b111, taps: [0] });
  t.elapse(TICK_MS);
  const crew = t.view(b).input, special = t.view(a).input;
  assert.equal(crew.axes.length, 1, "crew drive one avatar");
  assert.ok(Math.abs(crew.axes[0].x - 0.6) < 1e-9 && Math.abs(crew.axes[0].y - 0.8) < 1e-9, "an over-long axis is scaled to length 1");
  assert.deepEqual([crew.aim, crew.held, crew.pressed], [1.5, 0b1, 0]);
  assert.deepEqual(special.axes, [{ x: 0, y: 1 }, { x: 0, y: 0 }], "the special has one axis per avatar");
  assert.equal(special.held, 0b11);
});

test("a tap lands exactly once, even when it is shorter than a tick", async () => {
  const t = await playing();
  const a = t.ids[0];
  t.input(a, 1, { taps: [0, 0] });
  t.elapse(TICK_MS);
  t.input(a, 2, { taps: [1, 0] });
  t.input(a, 3, { taps: [1, 1] });
  t.input(a, 4, { taps: [1, 1] });
  t.elapse(TICK_MS * 3);
  assert.deepEqual(t.view(a).presses, [0b11], "both buttons pressed on one step, then never again");
  t.input(a, 5, { taps: [1, 2] });
  t.elapse(TICK_MS * 2);
  assert.deepEqual(t.view(a).presses, [0b11, 0b10]);
});

test("a disconnected seat idles, and its next socket may restart seq and tap counters", async () => {
  const t = await playing();
  const b = t.ids[1];
  t.input(b, 900, { axes: [{ x: 1, y: 0 }], held: 1, taps: [7] });
  t.elapse(TICK_MS);
  assert.equal(t.view(b).input.held, 1);
  t.disconnect(b);
  t.elapse(TICK_MS);
  assert.deepEqual(t.view(t.ids[0]).stepped.includes(b), true);
  t.connect(b);
  assert.deepEqual(t.view(b).input, { axes: [{ x: 0, y: 0 }], aim: null, held: 0, pressed: 0 }, "the avatar stopped while its player was away");
  t.input(b, 1, { axes: [{ x: 0, y: 1 }], taps: [0] });
  t.elapse(TICK_MS);
  assert.deepEqual(t.view(b).input.axes, [{ x: 0, y: 1 }], "seq restarted from 1 on the new socket");
  assert.deepEqual(t.view(b).presses, [], "restarted tap counters press nothing");
});

test("input outside the playing phase goes nowhere", async () => {
  const t = await Table.open(["A", "B"]);
  const b = t.ids[1];
  t.cmd(t.ids[0], "pickSpecial", { seat: t.ids[0] });
  t.input(b, 1, { axes: [{ x: 1, y: 0 }] });
  t.cmd(t.ids[0], "start");
  t.input(b, 2, { axes: [{ x: 1, y: 0 }], taps: [3] });
  t.until("playing", COUNTDOWN_MS);
  t.elapse(TICK_MS);
  assert.deepEqual(t.view(b).input, { axes: [{ x: 0, y: 0 }], aim: null, held: 0, pressed: 0 });
  assert.deepEqual(t.errors(b), []);
});

test("30 input frames a second per seat all get through; a flood does not", async () => {
  const t = await playing();
  const b = t.ids[1];
  let seq = 0;
  for (let ms = 0; ms < 6000; ms += 100) {
    for (let i = 0; i < 3; i++) t.input(b, ++seq, { aim: seq });
    t.elapse(100);
    assert.equal(t.view(b).input.aim, seq, `frame ${seq} at 30 per second reached the game`);
  }
  for (let i = 0; i < 300; i++) t.input(b, ++seq, { aim: seq });
  t.elapse(TICK_MS);
  assert.ok(t.view(b).input.aim < seq - 200, "most of a 300-frame burst is dropped");
  assert.deepEqual(t.errors(b), [], "dropped input is silent");
  t.elapse(1000);
  t.input(b, ++seq, { aim: seq });
  t.elapse(TICK_MS);
  assert.equal(t.view(b).input.aim, seq, "the seat recovers after the flood");
});

test("commands are rate limited per seat", async () => {
  const t = await Table.open(["A", "B"]);
  const [a, b] = t.ids;
  t.elapse(2000);
  for (let i = 0; i < 12; i++) t.cmd(b, "ready", { value: i % 2 === 0 });
  assert.ok(t.errors(b).includes("Please slow down."));
  t.cmd(a, "ready", { value: true });
  assert.deepEqual(t.errors(a), [], "one seat's flood does not throttle another");
  t.elapse(2000);
  const before = t.errors(b).length;
  t.cmd(b, "ready", { value: true });
  assert.equal(t.errors(b).length, before);
  assert.equal(t.room().seats[1].ready, true);
});

test("a ping reaches the game at most once per 700 ms per seat, and never from the bench", async () => {
  const t = await playing(["A", "B"]);
  const [a, b] = t.ids;
  t.cmd(b, "ping", { zone: "attic", x: 12, y: 34, junk: "dropped" });
  t.elapse(100);
  t.cmd(b, "ping", { zone: "cellar" });
  t.cmd(a, "ping", { x: 1, y: 2 });
  t.elapse(600);
  assert.deepEqual(t.view(a).pings, [{ seat: b, zone: "attic", x: 12, y: 34 }, { seat: a, x: 1, y: 2 }]);
  t.cmd(b, "ping", { zone: "cellar" });
  t.elapse(TICK_MS);
  assert.equal(t.view(a).pings.length, 3);

  await t.join("C");
  t.cmd(t.ids[2], "ping", { zone: "attic" });
  t.elapse(TICK_MS);
  assert.equal(t.view(a).pings.length, 3);
});

test("malformed messages come back as errors and change nothing", async () => {
  const t = await Table.open(["A", "B"]);
  const a = t.ids[0], before = structuredClone(t.room());
  const bad = ["not json", "[]", "null", JSON.stringify({ t: "cmd", op: "selfDestruct" }), JSON.stringify({ t: "cmd", op: "__proto__" }), JSON.stringify({ t: "cmd", op: "ready", value: "yes" }), JSON.stringify({ t: "launch" }), JSON.stringify({ t: "cmd", op: "rename", name: "x".repeat(3000) })];
  for (const raw of bad) {
    const count = t.errors(a).length;
    t.host.message(a, raw);
    assert.equal(t.errors(a).length, count + 1, raw.slice(0, 40));
    t.elapse(500);
  }
  t.host.message(a, new ArrayBuffer(8));
  assert.equal(t.errors(a).at(-1), "Message too large.");
  assert.deepEqual(t.room(), before);
});

test("parsing keeps only a command's declared fields and rejects out-of-shape input frames", () => {
  assert.deepEqual(parseClient('{"t":"cmd","op":"ready","value":true,"seat":"someone-else","admin":true}'), { t: "cmd", cmd: { op: "ready", value: true } });
  assert.deepEqual(parseClient('{"t":"sync","extra":1}'), { t: "sync" });
  const ok = { t: "in", seq: 1, axes: [{ x: 0.5, y: -0.5, z: 9 }], aim: null, held: 1, taps: [2] };
  assert.deepEqual(parseClient(JSON.stringify(ok)), { t: "in", frame: { seq: 1, axes: [{ x: 0.5, y: -0.5 }], aim: null, held: 1, taps: [2] } });
  for (const patch of [{ seq: -1 }, { seq: 1.5 }, { axes: [{ x: "1", y: 0 }] }, { axes: [{}, {}, {}] }, { axes: [{ x: 1e999, y: 0 }] }, { aim: "north" }, { held: 4096 }, { taps: [-1] }, { taps: new Array(9).fill(0) }]) {
    assert.throws(() => parseClient(JSON.stringify({ ...ok, ...patch })), Error, JSON.stringify(patch));
  }
});

test("every parseable command has a rights row, and the reverse", () => {
  assert.deepEqual(Object.keys(COMMAND_FIELDS).sort(), Object.keys(COMMANDS).sort());
});

// ---- per-viewer frames and persistence ---------------------------------------------------------

test("every connected seat gets its own snapshot each tick, built for its own role", async () => {
  const t = await playing();
  const before = Object.fromEntries(t.ids.map((id) => [id, t.snaps(id).length]));
  t.elapse(TICK_MS * 20);
  for (const id of t.ids) {
    assert.equal(t.snaps(id).length - before[id], 20, "one snapshot per tick");
    assert.deepEqual(t.view(id).viewer, { seat: id, role: t.frame(id).role });
  }
  const [first, second] = t.snaps(t.ids[0]).slice(-2).map((m) => m.frame);
  assert.equal(second.tick, first.tick + 1);
  assert.equal(second.serverMs, first.serverMs + TICK_MS);
});

test("the record is saved when it changes and never per tick", async () => {
  const t = await playing();
  const b = t.ids[1], saves = t.port.saves.length, rooms = t.port.sent.filter((m) => m.frame.t === "room").length;
  for (let i = 1; i <= 100; i++) {
    t.input(b, i, { axes: [{ x: 1, y: 0 }] });
    t.elapse(TICK_MS);
  }
  assert.equal(t.port.saves.length, saves, "100 ticks of play wrote nothing");
  assert.equal(t.port.sent.filter((m) => m.frame.t === "room").length, rooms, "and sent no room frames");
  t.disconnect(b);
  assert.equal(t.port.saves.length, saves + 1, "a presence change is saved");
  assert.equal(t.port.saves.at(-1).seats[1].offlineSince, t.port.time);
});

test("a room restored mid-match ends that match as interrupted and keeps seats, sessions and points", async () => {
  const t = await Table.open(["A", "B"]);
  const [a, b] = t.ids;
  t.cmd(a, "pickSpecial", { seat: a });
  t.play();
  probe.force = "special";
  t.elapse(TICK_MS);
  t.until("playing", 1000 + COUNTDOWN_MS + TICK_MS);
  const stored = JSON.parse(JSON.stringify(t.port.saves.at(-1)));
  assert.equal(stored.phase.kind, "playing");

  const restored = new Table(stored);
  restored.seats = t.seats;
  assert.equal(await restored.host.authorize(t.seats[1].token), b);
  restored.connect(a);
  restored.connect(b);
  assert.deepEqual([restored.phase().kind, restored.phase().reason], ["matchEnd", "interrupted"]);
  assert.deepEqual(restored.phase().match.points, { [a]: 1, [b]: 0 });
  assert.equal(restored.port.tick, null);
  restored.readyAll();
  restored.cmd(a, "rematch");
  assert.equal(restored.phase().kind, "countdown", "the restored room starts a new match");
});

test("a game module that throws ends its match as interrupted and leaves the room usable", async (ctx) => {
  ctx.mock.method(console, "error", () => {});
  const t = await playing(["A", "B"]);
  probe.crash = true;
  t.elapse(TICK_MS);
  assert.deepEqual([t.phase().kind, t.phase().reason], ["matchEnd", "interrupted"]);
  assert.equal(t.port.tick, null);
  probe.crash = false;
  t.readyAll();
  t.cmd(t.ids[0], "rematch");
  t.until("playing", COUNTDOWN_MS);
  assert.equal(t.phase().kind, "playing");
});

test("sync resends the room and the current snapshot to the asking seat only", async () => {
  const t = await playing(["A", "B"]);
  const [a, b] = t.ids, sent = t.port.sent.length;
  t.send(b, { t: "sync" });
  assert.deepEqual(t.port.sent.slice(sent).map((m) => [m.seat, m.frame.t]), [[b, "room"], [b, "snap"]]);
  assert.equal(t.frame(b).you, b);
  assert.equal(t.frame(a).you, a);
});
