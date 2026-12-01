// Shadows in the Forest: real-time rules engine. Geometry (forest, light, movement) lives in the shared map module.
// Phases: lobby -> ready (dark countdown) -> play -> over -> ready ...
// Players send a walking direction; tick() advances the world and decides every freeze, thaw, catch and win.
// Two modes:
//   team  one player carries the lantern; everyone else shares the Shadowlings and wins by gathering.
//   solo  every shadow for itself; whoever the light catches takes the lantern, and the most
//         seconds spent as a free Shadowling wins.
import { RULES, SH_R, LAMP_R, lampSpeed, soloPenalty, makeMap, moveBody, bodyLit, spineDist } from "../public/shared/map.js";
import { thinkBots, prepareBots, steerLamp } from "./bots.js";

const fail = (m) => { throw Error(m); };
export const SEATS = ["#e8364e", "#2f6df6", "#2e9b4f", "#f59f00", "#8b5cf6"];
export const MAX_PLAYERS = SEATS.length;
export const MODES = ["team", "solo"];
export const LEVELS = ["normal", "hard"];
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 80) s.events.splice(0, s.events.length - 80); };
const newPlayer = (id, name, k) => ({ id, name, color: SEATS[k % SEATS.length] });
const running = (s) => s.phase === "ready" || s.phase === "play";
const between = (s) => s.phase === "lobby" || s.phase === "over";
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const solo = (s) => s.mode === "solo";
// The body that is the lantern in solo mode; it is not a Shadowling while it carries the light.
const isLamp = (s, x) => solo(s) && x.id === s.lampBy;
const shadows = (s) => s.sh.filter((x) => !isLamp(s, x));

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", mode: "team", players: [newPlayer(id, name, 0)], bots: [], seeker: 0, seekerBot: null, rules: { ...RULES }, map: null, lamp: null, sh: [], lampBy: null, lampSince: 0, handover: null, pings: [], t: 0, ready: 0, gather: 0, winner: null, ranking: null, seq: 0, events: [] };
}
export function join(s, name, id) {
  if (!between(s)) fail("A game is in progress. Join between games.");
  if (s.players.length >= MAX_PLAYERS) fail(`The table is full (${MAX_PLAYERS} players).`);
  if (s.players.length + (s.bots?.length ?? 0) >= s.rules.maxContestants) fail("The table is full. Remove a bot first.");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  s.players.push(newPlayer(id, name, s.players.length));
}
export const waitingOn = (s) => (between(s) ? s.host : null);

const shuffle = (a, rng) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const body = (k, who, p, score = 0) => ({ id: k, owner: who.owner, bot: who.bot ?? null, x: p.x, z: p.z, ix: 0, iz: 0, frozen: false, thaw: 0, cd: 0, slide: null, moved: false, score, safe: 0, boostAt: 0, fx: 1, fz: 0 });
// Who plays: every human but `skipPlayer`, the bots players added but `skipBot`, then normal bots
// until there are enough. Each entry is { owner } for a human, { owner: -1, bot } for a bot.
function roster(s, skipPlayer = -1, skipBot = null) {
  const out = s.players.map((_, i) => ({ owner: i })).filter((x) => x.owner !== skipPlayer);
  for (const b of s.bots ?? []) if (b.id !== skipBot) out.push({ owner: -1, bot: { name: b.name, level: b.level } });
  for (let k = 1; out.length < s.rules.minShadows; k++) if (!out.some((x) => x.bot?.name === `Bot ${k}`) && !(s.bots ?? []).some((b) => b.name === `Bot ${k}`)) out.push({ owner: -1, bot: { name: `Bot ${k}`, level: "normal" } });
  return out;
}

function start(s, a, rng) {
  const n = s.players.length, R = s.rules;
  if (n < 2) fail(`Shadows in the Forest needs 2 to ${MAX_PLAYERS} players.`);
  s.mode ??= "team";
  s.handover = null; s.lampBy = null; s.ranking = null; s.pings = []; s.lampSince = 0; s.seekerBot = null;
  if (solo(s)) {
    // Everyone, bots included, is a contestant. The first lantern is drawn at random.
    const who = shuffle(roster(s), rng), count = who.length;
    s.map = makeMap(Math.floor(rng() * 2 ** 31), count, R.obstacles);
    s.sh = s.map.spawns.map((p, k) => body(k, who[k], p, -soloPenalty(R, count)));
    const first = s.sh[Math.floor(rng() * count)];
    first.x = 0; first.z = 0; first.score = 0;
    s.lampBy = first.id; s.seeker = first.owner;
    s.lamp = { x: 0, z: 0, ix: 0, iz: 0, reach: R.soloReach, speed: lampSpeed(R, 0) };
  } else {
    // The lantern: the bot or player picked in the lobby, else the next player round the table.
    const pick = String(a.seeker ?? ""), botPick = pick.startsWith("b:") ? (s.bots ?? []).find((b) => b.id === pick.slice(2)) : null;
    if (botPick) { s.seeker = -1; s.seekerBot = { name: botPick.name, level: botPick.level }; }
    else if (pick !== "" && s.players[Number(pick)]) s.seeker = Number(pick);
    else s.seeker = s.phase === "lobby" || s.seeker < 0 ? Math.floor(rng() * n) : (s.seeker + 1) % n;
    const who = shuffle(roster(s, s.seeker, botPick?.id), rng);
    s.map = makeMap(Math.floor(rng() * 2 ** 31), who.length, R.obstacles);
    s.sh = s.map.spawns.map((p, k) => body(k, who[k], p));
    s.lamp = { x: 0, z: 0, ix: 0, iz: 0, reach: R.reach, speed: lampSpeed(R) };
  }
  s.t = 0; s.ready = R.ready; s.gather = 0; s.winner = null; s.phase = "ready";
  ev(s, { t: "start", seeker: s.seeker, lampBy: s.lampBy, mode: s.mode });
}
function win(s, side, why) { s.phase = "over"; s.winner = side; s.gather = 0; ev(s, { t: "win", side, why }); }
function finishSolo(s) {
  s.ranking = [...s.sh].sort((a, b) => b.score - a.score).map((x) => x.id);
  s.phase = "over"; s.winner = "solo"; s.handover = null;
  ev(s, { t: "win", side: "solo", ranking: s.ranking, scores: s.sh.map((x) => Math.round(x.score * 10) / 10) });
}

// A punch thumps the nearest obstacle within reach, and everyone, the lantern too, sees a ring
// around it for a few seconds. In team mode that is the only blow; in solo mode a rival in reach
// gets shoved instead.
export function punch(s, by) {
  const R = s.rules;
  if (s.phase !== "play") fail("Not now.");
  if (by.frozen) fail("Frozen Shadowlings can't punch.");
  if (s.t < by.cd) fail("Catch your breath first!");
  let hit = null, best = R.touch * 0.75;
  for (const o of s.map.obstacles) { const d = spineDist(o, by.x, by.z) - o.r; if (d <= best) { best = d; hit = o; } }
  if (!hit) fail("Nothing to punch nearby. Stand next to a tree, rock or log.");
  by.cd = s.t + R.shoveCd;
  s.pings = (s.pings ?? []).filter((p) => p.until > s.t && p.id !== hit.id).concat({ id: hit.id, until: s.t + R.pingTime });
  ev(s, { t: "ping", by: by.id, obstacle: hit.id });
}

const rivalInReach = (s, by) => {
  let target = null, best = s.rules.touch;
  for (const o of s.sh) if (o !== by && !isLamp(s, o) && !(solo(s) && o.frozen)) { const d = gap(o, by); if (d <= best) { best = d; target = o; } }
  return target;
};

// Space: a dash of boostDist in the way you face. A boosting Shadowling cannot be frozen or
// caught, but the lantern still sees it. Team mode: every Shadowling, every teamBoostCd seconds.
// Solo mode: the lantern after carrying the light lampBoostAfter seconds, and any Shadowling in
// the bottom half of the scores (rounded up), every soloBoostCd seconds.
const bottomHalf = (s, x) => { const order = [...s.sh].sort((a, b) => b.score - a.score); return order.indexOf(x) >= order.length - Math.ceil(order.length / 2); };
export function boostReady(s, who) {
  const R = s.rules, e = who === "lamp" ? s.lamp : who;
  if (s.phase !== "play" || s.t < (e.boostAt ?? 0)) return false;
  if (who === "lamp") return solo(s) && s.t - s.lampSince >= R.lampBoostAfter;
  return !who.frozen && !isLamp(s, who) && (!solo(s) || bottomHalf(s, who));
}
export function boost(s, who) {
  const R = s.rules, e = who === "lamp" ? s.lamp : who;
  if (!boostReady(s, who)) fail(who !== "lamp" && solo(s) && !bottomHalf(s, who) ? "Only the bottom half of the scores can boost." : "Your boost isn't ready yet.");
  const dx = e.ix || e.iz ? e.ix : e.fx ?? 1, dz = e.ix || e.iz ? e.iz : e.fz ?? 0, d = Math.hypot(dx, dz) || 1;
  e.slide = { dx: dx / d, dz: dz / d, left: R.boostDist, speed: R.boostSpeed, boost: true };
  e.boostAt = s.t + (solo(s) ? R.soloBoostCd : R.teamBoostCd);
  ev(s, { t: "boost", id: who === "lamp" ? "lamp" : who.id });
}

export function shove(s, by) {
  const R = s.rules;
  if (s.phase !== "play") fail("Not now.");
  if (isLamp(s, by)) fail("The lantern can't shove.");
  if (by.frozen) fail("Frozen Shadowlings can't shove.");
  if (s.t < by.cd) fail("Catch your breath first!");
  const target = rivalInReach(s, by);
  if (!target) fail("Nobody in reach to shove.");
  const best = gap(target, by);
  const dx = best > 1e-6 ? (target.x - by.x) / best : 1, dz = best > 1e-6 ? (target.z - by.z) / best : 0;
  target.slide = { dx, dz, left: R.shove };
  by.cd = s.t + R.shoveCd;
  ev(s, { t: "shove", by: by.id, target: target.id, frozen: target.frozen });
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id);
  if (pi < 0) fail("You are not at this table.");
  const mine = () => (solo(s) ? s.sh.find((x) => x.owner === pi) : pi === s.seeker ? null : s.sh.find((x) => x.owner === pi));
  const holdsLamp = () => (solo(s) ? s.sh[s.lampBy]?.owner === pi : pi === s.seeker);
  const lobbyOnly = () => { if (!between(s)) fail("Change this between games."); };
  const botById = () => (s.bots ?? []).find((b) => b.id === String(a.id)) ?? fail("No such bot.");
  switch (a?.type) {
    case "settings":
      if (s.host !== id) fail("Only the host changes settings.");
      lobbyOnly();
      if (a.lampRatio != null) s.rules.lampRatio = Math.round(Math.max(0.5, Math.min(1, Number(a.lampRatio) || 0.8)) * 20) / 20;
      return;
    case "addBot": {
      lobbyOnly();
      s.bots ??= [];
      if (s.players.length + s.bots.length >= s.rules.maxContestants) fail(`At most ${s.rules.maxContestants} players and bots.`);
      let k = 1; while (s.bots.some((b) => b.name === `Bot ${k}`)) k++;
      let n = 1; while (s.bots.some((b) => b.id === String(n))) n++;
      s.bots.push({ id: String(n), name: `Bot ${k}`, level: LEVELS.includes(a.level) ? a.level : "normal" });
      return;
    }
    case "botLevel": {
      lobbyOnly();
      if (!LEVELS.includes(a.level)) fail("Unknown difficulty.");
      botById().level = a.level;
      return;
    }
    case "removeBot":
      lobbyOnly();
      botById();
      s.bots = s.bots.filter((b) => b.id !== String(a.id));
      return;
    case "mode":
      if (s.host !== id) fail("Only the host picks the mode.");
      if (!between(s)) fail("Change the mode between games.");
      if (!MODES.includes(a.mode)) fail("Unknown mode.");
      s.mode = a.mode;
      return;
    case "start":
      if (s.host !== id) fail("Only the host can start.");
      if (!between(s)) fail("A game is running.");
      return start(s, a, rng);
    case "input": {
      if (!running(s)) return;
      const e = holdsLamp() ? s.lamp : mine();
      let x = Number(a.x), z = Number(a.z);
      if (!e || !Number.isFinite(x) || !Number.isFinite(z)) return;
      const m = Math.hypot(x, z);
      if (m > 1) { x /= m; z /= m; }
      e.ix = x; e.iz = z;
      if (x || z) { e.fx = x; e.fz = z; }
      return;
    }
    case "boost": {
      const me = holdsLamp() ? "lamp" : mine();
      if (!me) fail("Nothing to boost.");
      return boost(s, me);
    }
    case "shove": {
      const me = mine();
      if (!me || holdsLamp()) fail("Only Shadowlings shove.");
      return solo(s) && rivalInReach(s, me) ? shove(s, me) : punch(s, me);
    }
  }
  fail("Unknown action.");
}

function move(s, dt) {
  const R = s.rules, map = s.map, L = s.lamp;
  L.speed = solo(s) ? lampSpeed(R, s.t - s.lampSince) : lampSpeed(R);
  if (L.slide) {
    const step = Math.min(L.slide.left, L.slide.speed * dt), px = L.x, pz = L.z;
    Object.assign(L, moveBody(map, L, L.slide.dx * step, L.slide.dz * step, LAMP_R));
    L.slide.left -= step;
    if (L.slide.left <= 1e-6 || gap(L, { x: px, z: pz }) < step * 0.4) L.slide = null;
  } else if (L.ix || L.iz) Object.assign(L, moveBody(map, L, L.ix * L.speed * dt, L.iz * L.speed * dt, LAMP_R));
  for (const x of s.sh) {
    const px = x.x, pz = x.z;
    if (isLamp(s, x)) { x.x = L.x; x.z = L.z; x.slide = null; }
    else if (x.slide) {
      const step = Math.min(x.slide.left, (x.slide.speed ?? R.shoveSpeed) * dt);
      Object.assign(x, moveBody(map, x, x.slide.dx * step, x.slide.dz * step, SH_R));
      x.slide.left -= step;
      if (x.slide.left <= 1e-6 || gap(x, { x: px, z: pz }) < step * 0.4) x.slide = null;
    } else if (!x.frozen && (x.ix || x.iz)) Object.assign(x, moveBody(map, x, x.ix * R.shadowSpeed * dt, x.iz * R.shadowSpeed * dt, SH_R));
    x.moved = gap(x, { x: px, z: pz }) > 1e-4;
  }
}

// Advances the world by dt seconds. `away` lists the ids of players who are offline: a bot
// plays for them until they return, as the lantern too.
export function tick(s, dt, away = []) {
  if (s.phase === "ready") {
    if (s.ready === s.rules.ready) prepareBots(s);
    s.ready -= dt;
    if (s.ready <= 0) { s.ready = 0; s.phase = "play"; ev(s, { t: "go" }); }
    return;
  }
  if (s.phase !== "play") return;
  s.t += dt;
  const botMinded = (owner) => owner < 0 || away.includes(s.players[owner]?.id);
  thinkBots(s, shadows(s).filter((x) => !x.frozen && botMinded(x.owner)));
  if (botMinded(solo(s) ? s.sh[s.lampBy].owner : s.seeker)) steerLamp(s, dt, (solo(s) ? s.sh[s.lampBy].bot : s.seekerBot)?.level ?? "normal");
  if (s.pings?.length) s.pings = s.pings.filter((p) => p.until > s.t);
  move(s, dt);
  return solo(s) ? tickSolo(s, dt) : tickTeam(s, dt);
}

function tickTeam(s, dt) {
  const R = s.rules, map = s.map, L = s.lamp;
  for (const f of s.sh) {
    if (!f.frozen) continue;
    const helper = s.sh.find((u) => !u.frozen && gap(u, f) <= R.touch);
    f.thaw = helper ? f.thaw + dt : 0;
    if (f.thaw >= R.thaw) { f.frozen = false; f.thaw = 0; ev(s, { t: "thaw", id: f.id, by: helper.id }); }
  }
  const hit = [];
  for (const x of s.sh) if (!x.frozen && !x.slide?.boost && bodyLit(map, L, x.x, x.z)) { x.frozen = true; x.thaw = 0; x.slide = null; hit.push(x.id); }
  if (hit.length) ev(s, { t: "freeze", ids: hit });
  if (s.sh.every((x) => x.frozen)) return win(s, "seeker");
  // At the end of the night the lantern wins if it holds at least half the Shadowlings (rounded down) frozen.
  if (R.timeLimit && s.t >= R.timeLimit) return s.sh.filter((x) => x.frozen).length >= Math.max(1, Math.floor(s.sh.length / 2)) ? win(s, "seeker", "time") : win(s, "shadows", "time");

  let spread = 0;
  for (const a of s.sh) for (const b of s.sh) spread = Math.max(spread, gap(a, b));
  if (spread <= R.gather && s.sh.every((x) => !x.frozen && !x.moved)) {
    if (!s.gather) ev(s, { t: "gather" });
    s.gather += dt;
    if (s.gather >= R.hold) win(s, "shadows");
  } else if (s.gather) { s.gather = 0; ev(s, { t: "scatter" }); }
}

function tickSolo(s, dt) {
  const R = s.rules, map = s.map, L = s.lamp;
  for (const x of shadows(s)) if (!x.frozen) x.score += dt;
  if (s.handover) {
    if (s.t >= s.handover.at) handOver(s);
  } else {
    // The light catches one Shadowling at a time: the nearest one it touches.
    let caught = null, best = Infinity;
    for (const x of shadows(s)) if (!x.frozen && !x.slide?.boost && s.t >= x.safe && bodyLit(map, L, x.x, x.z)) { const d = gap(x, L); if (d < best) { best = d; caught = x; } }
    if (caught) {
      caught.frozen = true; caught.slide = null; caught.ix = 0; caught.iz = 0;
      s.handover = { id: caught.id, at: s.t + R.catchFreeze };
      ev(s, { t: "caught", id: caught.id, by: s.lampBy });
    }
  }
  if (R.timeLimit && s.t >= R.timeLimit) finishSolo(s);
}

// The caught Shadowling takes the lantern where it stands. The old lantern turns back into a
// Shadowling at the start spot farthest from the new light, safe for a moment so it can hide.
function handOver(s) {
  const R = s.rules, next = s.sh[s.handover.id], prev = s.sh[s.lampBy];
  next.frozen = false;
  s.lamp.x = next.x; s.lamp.z = next.z; s.lamp.ix = 0; s.lamp.iz = 0; s.lamp.slide = null; s.lamp.boostAt = 0;
  s.lampBy = next.id; s.seeker = next.owner; s.handover = null; s.lampSince = s.t;
  const spot = s.map.spawns.reduce((a, p) => (gap(p, next) > gap(a, next) ? p : a), s.map.spawns[0]);
  prev.x = spot.x; prev.z = spot.z; prev.ix = 0; prev.iz = 0; prev.safe = s.t + R.grace; prev.cd = 0;
  ev(s, { t: "handover", id: next.id, from: prev.id });
}

// The lantern never sees a Shadowling the light has not caught.
const r3 = (v) => Math.round(v * 1000) / 1000;
const youIndex = (s, id) => s.players.findIndex((p) => p.id === id);
const holder = (s, you) => (s.phase === "lobby" ? false : solo(s) ? s.sh[s.lampBy]?.owner === you : you === s.seeker);
export function snap(s, id, since = 0) {
  const you = youIndex(s, id), isSeeker = holder(s, you), blind = isSeeker && running(s);
  // Solo: the lantern always sees the leader, every Shadowling tied for the lead, unless it leads itself.
  const lampScore = solo(s) && s.lampBy != null ? s.sh[s.lampBy].score : -Infinity, top = Math.max(...s.sh.map((x) => x.score));
  const leader = (x) => solo(s) && !isLamp(s, x) && x.score === top && top > lampScore;
  const mine = s.sh.find((x) => x.owner === you && !isLamp(s, x));
  return {
    phase: s.phase, t: r3(s.t), ready: r3(s.ready), gather: r3(s.gather), seq: s.seq, isSeeker, lampBy: s.lampBy,
    handover: s.handover && { id: s.handover.id, left: r3(Math.max(0, s.handover.at - s.t)) },
    lamp: s.lamp && { x: r3(s.lamp.x), z: r3(s.lamp.z), speed: r3(s.lamp.speed ?? 0), sliding: !!s.lamp.slide },
    boost: s.phase === "play" ? (isSeeker ? (solo(s) ? { ready: boostReady(s, "lamp"), wait: r3(Math.max(0, s.lampSince + s.rules.lampBoostAfter - s.t, (s.lamp.boostAt ?? 0) - s.t)) } : null) : mine ? { ready: boostReady(s, mine), wait: r3(Math.max(0, mine.boostAt - s.t)), allowed: !solo(s) || bottomHalf(s, mine) } : null) : null,
    pings: (s.pings ?? []).filter((p) => p.until > s.t).map((p) => ({ id: p.id, left: r3(p.until - s.t) })),
    sh: s.sh.filter((x) => !blind || x.frozen || isLamp(s, x) || x.slide?.boost || leader(x)).map((x) => ({ leader: leader(x), id: x.id, owner: x.owner, x: r3(x.x), z: r3(x.z), frozen: x.frozen, thaw: r3(x.thaw), cd: r3(Math.max(0, x.cd - s.t)), sliding: !!x.slide, lamp: isLamp(s, x), bot: x.bot, score: r3(x.score), safe: r3(Math.max(0, x.safe - s.t)) })),
    total: s.sh.length, frozenCount: s.sh.filter((x) => x.frozen).length,
    // Scores and roles are public in solo mode; positions are not.
    board: solo(s) ? s.sh.map((x) => ({ id: x.id, owner: x.owner, bot: x.bot, score: Math.round(x.score * 10) / 10, lamp: isLamp(s, x), frozen: x.frozen })) : null,
    events: s.events.filter((e) => e.seq > since && !(blind && e.t === "shove" && !e.frozen)),
  };
}
export function view(s, id, online = []) {
  const you = youIndex(s, id), lampOwner = solo(s) ? s.sh[s.lampBy]?.owner : s.seeker;
  return {
    ...snap(s, id),
    code: s.code, you, isHost: s.host === id, mode: s.mode ?? "team", seeker: s.seeker, seekerBot: s.seekerBot ?? null, bots: s.bots ?? [], rules: s.rules, map: s.map, winner: s.winner, ranking: s.ranking,
    players: s.players.map((p, i) => ({ name: p.name, color: p.color, online: online.includes(p.id), host: p.id === s.host, role: s.phase === "lobby" ? null : i === lampOwner ? "seeker" : "shadow" })),
  };
}

// Party stats: team games rank two sides, the lantern against the Shadowlings. Solo games rank every body by its
// score. The mode comes from the winner, since the host can switch the table's mode again once a game is over.
const seatId = (s, x) => (x.owner >= 0 ? s.players[x.owner].id : `bot:${x.bot.name}`);
export function result(s) {
  if (s.phase !== "over") return null;
  if (s.winner === "solo") return { kind: "versus", mode: "solo", sides: s.sh.map((x) => ({ players: [seatId(s, x)], place: 1 + s.sh.filter((o) => o.score > x.score).length })) };
  const lantern = s.seekerBot ? `bot:${s.seekerBot.name}` : s.players[s.seeker].id;
  return { kind: "versus", mode: "team", sides: [
    { players: [lantern], place: s.winner === "seeker" ? 1 : 2 },
    { players: s.sh.map((x) => seatId(s, x)), place: s.winner === "shadows" ? 1 : 2 },
  ] };
}
