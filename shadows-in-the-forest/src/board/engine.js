// Shadows in the Forest: rules engine. Geometry (paths, hiding places, light) lives in the shared map module.
import { STONES, NEXT, RED, TOUCH, darkPath, darkOk, knockback, hiderUnder, bodyLit } from "../../public/board/shared/map.js";

const fail = (m) => { throw Error(m); };
export const SEATS = ["#e8364e", "#2f6df6", "#2e9b4f", "#f59f00", "#8b5cf6", "#0ca5b8", "#e8590c"];
export const SHADOW_MS = 45000;
const PUNCH_CD = 1100;
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 160) s.events.splice(0, s.events.length - 160); };
const newPlayer = (id, name, k) => ({ id, name, color: SEATS[k % SEATS.length] });
const light = (s) => STONES[s.lantern.at];
const shadowPlayers = (s) => s.players.map((_, i) => i).filter((i) => i !== s.seeker);
const live = (s) => s.sh.filter((x) => !x.frozen);

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", players: [newPlayer(id, name, 0)], settings: { count: 4 }, seeker: 0, lantern: null, roll: null, sh: [], pairs: [], done: [], deadline: null, round: 0, winner: null, seq: 0, events: [] };
}
export function join(s, name, id) {
  if (s.phase !== "lobby" && s.phase !== "over") fail("A game is in progress. Join between games.");
  if (s.players.length >= 7) fail("The table is full (7 players).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  s.players.push(newPlayer(id, name, s.players.length));
}
export const waitingOn = (s) => {
  const id = (i) => s.players[i]?.id ?? null;
  if (s.phase === "light" || s.phase === "seek") return id(s.seeker);
  if (s.phase === "hide") return id(s.sh.find((x) => x.x == null)?.owner);
  if (s.phase === "shadows") return id(shadowPlayers(s).find((i) => !s.done.includes(i)));
  return null;
};

function start(s, a, rng) {
  if (s.players.length < 2) fail("Shadows in the Forest needs 2 to 7 players.");
  const n = s.players.length;
  s.seeker = s.phase === "lobby" ? (a.seeker != null && s.players[Number(a.seeker)] ? Number(a.seeker) : Math.floor(rng() * n)) : (s.seeker + 1) % n;
  const owners = shadowPlayers(s), count = Math.max(3, Math.min(6, s.settings.count | 0));
  s.sh = Array.from({ length: count }, (_, k) => ({ id: k, owner: owners[k % owners.length], x: null, z: null, frozen: false, cd: 0 }));
  s.lantern = null; s.roll = null; s.pairs = []; s.done = []; s.deadline = null; s.round = 0; s.winner = null;
  s.phase = "light"; ev(s, { t: "start", seeker: s.seeker, count });
}
// The Shadowlings win when all of them, masks on, are under the same hiding place.
function together(s) {
  if (s.sh.some((x) => x.frozen || x.x == null)) return false;
  const h = s.sh.map((x) => hiderUnder(x.x, x.z));
  return h[0] != null && h.every((v) => v === h[0]);
}
function win(s, side) { s.phase = "over"; s.winner = side; s.deadline = null; ev(s, { t: "win", side }); }
function freezeLit(s, why) {
  const L = light(s), hit = [];
  for (const x of live(s)) if (x.x != null && bodyLit(L, x.x, x.z)) { x.frozen = true; hit.push(x.id); }
  if (hit.length) ev(s, { t: "freeze", ids: hit, why, at: hit.map((i) => ({ id: i, x: s.sh[i].x, z: s.sh[i].z })) });
  if (!live(s).length) win(s, "seeker");
  return hit;
}
function beginSeek(s) {
  s.phase = "seek"; s.deadline = null; s.done = [];
  s.roll = { rolls: 0, left: 0, value: null, needRoll: true, bonus: false };
  ev(s, { t: "seekTurn" });
}
function beginShadows(s) {
  s.phase = "shadows"; s.round++; s.done = []; s.deadline = Date.now() + SHADOW_MS; s.roll = null;
  // Un-freezing: the pair stayed together through the Seeker's turn, so the mask goes back on.
  for (const [f, u] of s.pairs) {
    const F = s.sh[f], U = s.sh[u];
    if (F.frozen && !U.frozen && Math.hypot(F.x - U.x, F.z - U.z) <= TOUCH + 0.2) { F.frozen = false; ev(s, { t: "unfreeze", id: f, by: u }); }
  }
  s.pairs = [];
  ev(s, { t: "shadowTurn", round: s.round, deadline: s.deadline });
  if (together(s)) win(s, "shadows");
}
function endShadows(s) {
  // A Shadowling touching a frozen friend under a hiding place starts the rescue; both must stay put.
  s.pairs = [];
  for (const F of s.sh.filter((x) => x.frozen)) {
    const U = live(s).find((u) => Math.hypot(u.x - F.x, u.z - F.z) <= TOUCH);
    if (U) { s.pairs.push([F.id, U.id]); ev(s, { t: "rescue", id: F.id, by: U.id }); }
  }
  if (together(s)) return win(s, "shadows");
  beginSeek(s);
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id);
  if (pi < 0) fail("You are not at this table.");
  const host = s.host === id, seeker = pi === s.seeker, now = Date.now();
  switch (a?.type) {
    case "settings": {
      if (!host) fail("Only the host changes settings.");
      if (s.phase !== "lobby" && s.phase !== "over") fail("Change settings between games.");
      if (a.count != null) s.settings.count = Math.max(3, Math.min(6, Number(a.count) || 4));
      return;
    }
    case "start": if (!host) fail("Only the host can start."); if (s.phase !== "lobby" && s.phase !== "over") fail("A game is running."); return start(s, a, rng);
    case "lantern": {
      if (s.phase !== "light" || !seeker) fail("The Seeker places the lantern.");
      const st = Number(a.stone); if (!RED.includes(st)) fail("Place the lantern on one of the red stones at the edge of the board.");
      s.lantern = { at: st, prev: null }; s.phase = "hide"; ev(s, { t: "lantern", at: st }); return;
    }
    case "place": {
      if (s.phase !== "hide") fail("Not hiding now.");
      const x = s.sh[Number(a.sid)]; if (!x || x.owner !== pi) fail("Place one of your own Shadowlings.");
      const px = Number(a.x), pz = Number(a.z), h = hiderUnder(px, pz);
      if (!darkOk(light(s), px, pz)) fail("That spot is in the lantern's light.");
      if (h == null) fail("Start hidden under a hiding place.");
      if (s.sh.some((o) => o !== x && o.x != null && hiderUnder(o.x, o.z) === h)) fail("Each Shadowling starts under a different hiding place.");
      x.x = +px.toFixed(3); x.z = +pz.toFixed(3); ev(s, { t: "place", id: x.id });
      if (s.sh.every((o) => o.x != null)) { ev(s, { t: "hidden" }); beginSeek(s); }
      return;
    }
    case "roll": {
      if (s.phase !== "seek" || !seeker) fail("Only the Seeker rolls.");
      const r = s.roll; if (!r.needRoll) fail("Move the lantern first.");
      const v = 1 + Math.floor(rng() * 6);
      r.rolls++; r.value = v; r.left = v; r.needRoll = false; if (r.rolls === 1 && v === 1) r.bonus = true;
      ev(s, { t: "roll", v, again: r.rolls > 1 }); return;
    }
    case "step": {
      if (s.phase !== "seek" || !seeker) fail("Only the Seeker moves the lantern.");
      const r = s.roll; if (r.needRoll || r.left <= 0) fail("Roll the die first.");
      const to = Number(a.to), at = s.lantern.at;
      if (!NEXT[at].includes(to)) fail("Move one stone at a time along the path.");
      if (to === s.lantern.prev && STONES[at].kind !== "moss") fail("The lantern keeps going the same way. It can only turn back on a moss stone.");
      s.lantern = { at: to, prev: at }; r.left--;
      ev(s, { t: "step", at: to, from: at, left: r.left });
      freezeLit(s, "lantern");
      if (s.phase === "over") return;
      if (r.left === 0) { if (r.bonus && r.rolls === 1) { r.needRoll = true; ev(s, { t: "rollAgain" }); } else beginShadows(s); }
      return;
    }
    case "move": {
      if (s.phase !== "shadows") fail("Shadowlings move on their turn.");
      const x = s.sh[Number(a.sid)]; if (!x || x.owner !== pi) fail("Move one of your own Shadowlings.");
      if (x.frozen) fail("That Shadowling is frozen. A friend has to rescue it.");
      const path = darkPath(light(s), { x: x.x, z: x.z }, { x: Number(a.x), z: Number(a.z) });
      if (!path) fail("No way to get there through the shadows.");
      const end = path.at(-1); x.x = end.x; x.z = end.z;
      ev(s, { t: "move", id: x.id, path }); return;
    }
    case "punch": {
      if (s.phase !== "shadows") fail("Punch during the Shadowlings' turn.");
      const p = s.sh[Number(a.sid)], t = s.sh[Number(a.target)];
      if (!p || p.owner !== pi) fail("Punch with one of your own Shadowlings.");
      if (!t || t === p) fail("Pick another Shadowling to punch.");
      if (p.frozen || t.frozen) fail("Frozen Shadowlings can't punch or be punched.");
      if (now < p.cd) fail("Catch your breath first!");
      const d = Math.hypot(t.x - p.x, t.z - p.z); if (d > TOUCH) fail("Get closer to punch.");
      const dx = d ? (t.x - p.x) / d : 1, dz = d ? (t.z - p.z) / d : 0, from = { x: t.x, z: t.z }, res = knockback(light(s), from, dx, dz);
      t.x = res.x; t.z = res.z; p.cd = now + PUNCH_CD;
      if (res.frozen) t.frozen = true;
      ev(s, { t: "punch", by: p.id, target: t.id, from, to: { x: t.x, z: t.z }, frozen: res.frozen, bonk: !!res.bonk });
      if (res.frozen) ev(s, { t: "freeze", ids: [t.id], why: "punch", at: [{ id: t.id, x: t.x, z: t.z }] });
      if (!live(s).length) win(s, "seeker");
      return;
    }
    case "done": {
      if (s.phase !== "shadows" || seeker) fail("Not now.");
      if (s.done.includes(pi)) s.done = s.done.filter((i) => i !== pi); else s.done.push(pi);
      if (shadowPlayers(s).every((i) => s.done.includes(i))) endShadows(s);
      return;
    }
    case "timeout": {
      if (s.phase !== "shadows" || !s.deadline || now < s.deadline - 800) fail("Time is not up.");
      ev(s, { t: "timeUp" }); return endShadows(s);
    }
  }
  fail("Unknown action.");
}

// The Seeker never sees a Shadowling the light has not touched.
// Party stats: the Seeker against the Shadowlings.
export function result(s) {
  if (s.phase !== "over") return null;
  const seeker = s.players[s.seeker].id;
  return { kind: "versus", mode: "board", sides: [
    { players: [seeker], place: s.winner === "seeker" ? 1 : 2 },
    { players: s.players.filter((p) => p.id !== seeker).map((p) => p.id), place: s.winner === "shadows" ? 1 : 2 },
  ] };
}

export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), isSeeker = you === s.seeker && s.phase !== "lobby" && s.phase !== "over";
  const showSh = (x) => !isSeeker || x.frozen;
  const sh = s.sh.filter(showSh).map((x) => ({ id: x.id, owner: x.owner, x: x.x, z: x.z, frozen: x.frozen, cd: x.cd }));
  const events = isSeeker ? s.events.filter((e) => !["move", "place", "rescue"].includes(e.t)).map((e) => (e.t === "punch" ? { seq: e.seq, t: "punch", frozen: e.frozen, ...(e.frozen ? { target: e.target, to: e.to } : {}) } : e)) : s.events;
  return {
    code: s.code, phase: s.phase, you, isHost: s.host === id, isSeeker, seeker: s.seeker, settings: s.settings, lantern: s.lantern, roll: s.roll,
    sh, total: s.sh.length, frozenCount: s.sh.filter((x) => x.frozen).length, pairs: isSeeker ? [] : s.pairs, done: s.done, deadline: s.deadline, now: Date.now(),
    round: s.round, winner: s.winner, seq: s.seq, events,
    players: s.players.map((p, i) => ({ name: p.name, color: p.color, online: online.includes(p.id), host: p.id === s.host, role: s.phase === "lobby" ? null : i === s.seeker ? "seeker" : "shadow", done: s.done.includes(i) })),
  };
}
