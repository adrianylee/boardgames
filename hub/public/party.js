// Accounts, the lobby column, game pages with rankings, and the play view (standard banner over the game's iframe).
import { initFriends, friendButton, wireFriendButtons, refreshFriends } from "/friends.js";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const api = async (path, body) => {
  const res = await fetch(path, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data.error || "Something went wrong.");
  return data;
};
const pct = (w, n) => (n ? Math.round((100 * w) / n) + "%" : "–");
// A figure formatted by its declaration in games.json; durations are seconds, shown with tenths when they have them.
const statValue = (s, v) => {
  if (v == null) return "–";
  if (s.format !== "duration") return Number(v).toLocaleString();
  const sec = v % 60, shown = Number.isInteger(v) ? String(Math.round(sec)).padStart(2, "0") : sec.toFixed(1).padStart(4, "0");
  return `${Math.floor(v / 60)}:${shown}`;
};
const games1 = (n) => `${n} ${n === 1 ? "game" : "games"}`;
const plural = (n, unit) => (n === 1 ? unit.replace(/s$/, "") : unit);
const scoreOf = (g, mode) => g?.scoreModes?.[mode] ?? g?.score ?? null;
// One board row by kind. Versus: record and win rate. Co-op: games played and furthest reached. Solo: games and fastest.
// A game's own score (best money, lifetime points) adds a column, declared on its games.json card.
const record = (r) => (r.kind === "versus" ? `${r.wins}–${r.played - r.wins}` : games1(r.played));
const rate = (r) =>
  r.kind === "versus" ? pct(r.wins, r.played)
  : r.kind === "solo" ? statValue({ format: "duration" }, r.best)
  : r.unit === "mission" ? (r.best ? `Mission ${r.best}` : "None yet")
  : `${r.best ?? 0} ${plural(r.best ?? 0, r.unit ?? "points")}`;
const rateLabel = (kind) => ({ versus: "Win rate", coop: "Furthest", solo: "Fastest" })[kind];
const modeName = (m) => (m === "standard" ? "" : m.replace(/[-_]/g, " "));
function toast(text) {
  const t = $("#toast");
  t.textContent = text; t.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => (t.hidden = true), 4000);
}

const seats = (p) => { const n = String(p).match(/\d+/g)?.map(Number) ?? []; return n.length ? [n[0], /\+\s*$/.test(p) ? Infinity : n[1] ?? n[0]] : [1, Infinity]; };
// Whether a lobby of n people (plus the lobby's bots) can start g, and what to tell them when it cannot.
// The same rule as the hub's optionsMisfit: a chosen setting that this many players can't use.
function optionsMisfit(g, options, n) {
  for (const o of g?.options ?? []) {
    const v = options?.[o.key], rule = o.type === "choice" ? o.choices.find((c) => c.value === v) : o.type === "toggle" && v ? o : null;
    if (!rule) continue;
    const name = o.type === "choice" ? `${o.label}: ${rule.label}` : o.label;
    if (rule.minPlayers && n < rule.minPlayers) return `${name} needs at least ${rule.minPlayers} players (bots count), and the lobby has ${n}.`;
    if (rule.maxPlayers && n > rule.maxPlayers) return `${name} is for at most ${rule.maxPlayers} players (bots count), and the lobby has ${n}.`;
  }
  return null;
}
const sizeHint = (r) => (r.minPlayers && r.maxPlayers ? ` (${r.minPlayers}–${r.maxPlayers} players)` : r.minPlayers ? ` (${r.minPlayers}+ players)` : r.maxPlayers ? ` (up to ${r.maxPlayers} players)` : "");
function fit(g, people) {
  const [min, max] = seats(g.players), bots = party?.bots ?? 0, n = people + bots;
  if (!g.party) return { ok: false, note: `${g.name} is not in lobbies yet. It still opens its own table in a new tab.` };
  const misfit = party?.game === g.id ? optionsMisfit(g, party.options, n) : null;
  if (misfit) return { ok: false, note: misfit };
  if (bots && !g.bots) return { ok: false, note: "Bots aren't supported for this game. Remove the bots from the lobby to play it." };
  if (n > max) return { ok: false, note: `Too many players. ${g.name} seats at most ${max} and the lobby has ${n}${bots ? ` counting ${bots} bot${bots > 1 ? "s" : ""}` : ""}, so the host needs to remove someone${bots ? " or a bot" : ""}.` };
  if (n < min && !g.bots) return { ok: false, note: `${g.name} needs at least ${min} players. Invite ${min - n} more.` };
  if (n < min) return { ok: true, note: `Bots can fill the other ${min - n} seat${min - n > 1 ? "s" : ""}. Add them in the lobby or at the table.` };
  return { ok: true, note: bots ? "Games with bots don't count for stats." : "" };
}

let me = null, googleOn = false, resetQuestion = "What is the Discord username of this site's creator?", origins = {}, games = new Map(), view = null, boardTab = "rankings", sorts = {};
let party = null, ws = null, seat = null, barItems = [], barStatus = [], tableSrc = "";

// ---------- account ----------
// The header's right end: a Stats link, the colour switch, then the player's name (opens Settings) or "Sign in".
function renderAccount() {
  $("#account").innerHTML = me
    ? `${me.admin ? (location.hash === "#admin" ? `<a class="pill admin-link returning" href="${esc(document.documentElement.dataset.back || "#")}" aria-label="Return to where you were">Return</a>` : `<a class="pill admin-link" href="#admin">Admin</a>`) : ""}<button class="pill name-pill" id="open-settings" type="button" aria-haspopup="dialog" title="Account settings">${esc(me.name)}</button>`
    : `<button class="pill" id="open-auth" type="button" aria-haspopup="dialog">Sign in</button>`;
  $("#open-settings")?.addEventListener("click", () => openSettings());
  $("#open-auth")?.addEventListener("click", () => openAuth("in"));
}

const EASY = "Pick something easy to remember. Please don't reuse a password from another site.";
// The welcome line names the player by display name, which only /api/me knows, so it is written after that loads.
async function signedIn(tab) {
  ({ user: me } = await api("/api/me"));
  $("#auth").close(); renderAll();
  toast({ in: `Signed in as ${me.name}.`, up: `Welcome, ${me.name}.`, forgot: `Password changed. Signed in as ${me.name}.` }[tab]);
}

// One window with Sign in and Create account tabs, plus the honor-system password reset.
function openAuth(tab) {
  const d = $("#auth");
  const tabs = tab === "forgot" ? "" : `<div class="tabs" role="tablist" aria-label="Account">
      <button type="button" role="tab" id="tab-in" aria-selected="${tab === "in"}">Sign in</button>
      <button type="button" role="tab" id="tab-up" aria-selected="${tab === "up"}">Create account</button></div>`;
  const body = {
    in: `<h2 id="auth-title" class="sr-only">Sign in</h2>
      <label for="au-name">Username</label><input id="au-name" name="username" autocomplete="username" required maxlength="20">
      <label for="au-pass">Password</label><input id="au-pass" name="password" type="password" autocomplete="current-password" required>
      <p class="form-error" id="au-error" role="alert"></p>
      <button class="btn primary block" type="submit">Sign in</button>
      <p class="switch"><button type="button" class="link" id="au-forgot">Forgot password?</button></p>
      <p class="switch">Don't have an account? <button type="button" class="link" id="au-create">Create one</button></p>`,
    up: `<h2 id="auth-title" class="sr-only">Create account</h2>
      <label for="au-name">Username</label><input id="au-name" name="username" autocomplete="username" required maxlength="20" aria-describedby="au-name-note">
      <p class="hint" id="au-name-note">This is your permanent sign-in username. You will always use this to sign in. You can change your display name at any time.</p>
      <label for="au-pass">Password</label><input id="au-pass" name="password" type="password" autocomplete="new-password" required>
      <p class="hint">${EASY} Your password is never stored, only a scrambled version (hash) that can't be reversed. You stay signed in on this browser for 30 days after your last visit, unless you sign out.</p>
      <p class="form-error" id="au-error" role="alert"></p>
      <button class="btn primary block" type="submit">Create account</button>
      <p class="switch">Already have an account? <button type="button" class="link" id="au-signin">Sign in</button></p>`,
    forgot: `<h2 id="auth-title">Reset your password</h2>
      <label for="au-name">Username</label><input id="au-name" name="username" autocomplete="username" required maxlength="20">
      <label for="au-answer">${esc(resetQuestion)}</label><input id="au-answer" name="answer" autocomplete="off" required>
      <label for="au-pass">New password</label><input id="au-pass" name="password" type="password" autocomplete="new-password" required>
      <p class="hint">${EASY}</p>
      <p class="form-error" id="au-error" role="alert"></p>
      <button class="btn primary block" type="submit">Set new password</button>
      <p class="switch"><button type="button" class="link" id="au-signin">Back to sign in</button></p>`,
  }[tab];
  d.innerHTML = `<form method="dialog" class="sheet-body" id="auth-form" novalidate aria-labelledby="auth-title">${tabs}${body}
    ${googleOn && tab !== "forgot" ? `<p class="or">or</p><a class="btn block" href="/api/auth/google?next=${encodeURIComponent(location.pathname + location.search + location.hash)}">Continue with Google</a>` : ""}
    <button type="button" class="x close-x" id="au-cancel" aria-label="Close">×</button></form>`;
  $("#tab-in")?.addEventListener("click", () => openAuth("in"));
  $("#tab-up")?.addEventListener("click", () => openAuth("up"));
  $("#au-create")?.addEventListener("click", () => openAuth("up"));
  $("#au-signin")?.addEventListener("click", () => openAuth("in"));
  $("#au-forgot")?.addEventListener("click", () => openAuth("forgot"));
  $("#au-cancel").onclick = () => d.close();
  $("#auth-form").onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try {
      await api({ in: "/api/login", up: "/api/signup", forgot: "/api/reset-password" }[tab], f);
      await signedIn(tab);
    } catch (err) { $("#au-error").textContent = err.message; }
  };
  if (!d.open) d.showModal();
  $("#au-name").focus();
}

function openSettings(welcome = false) {
  const d = $("#settings");
  d.innerHTML = `<div class="sheet-body"><h2 id="settings-title">Settings</h2>${welcome ? `<p class="fit-note" role="status">Welcome! We picked the name <b>${esc(me.name)}</b> from your Google name. Change it below if you like.</p>` : ""}
    <form id="acct" class="acct" novalidate>
      <label for="ac-name">Display name <span class="opt">(what other players see)</span></label><input id="ac-name" name="name" value="${esc(me.name)}" autocomplete="nickname" maxlength="20">
      <p class="hint">You sign in as <b>${esc(me.username)}</b>. That login username can't be changed.</p>
      <label for="ac-new">${me.hasPassword ? "New password" : "Set a password"} <span class="opt">(leave blank to keep)</span></label><input id="ac-new" name="password" type="password" autocomplete="new-password">
      ${me.hasPassword ? `<label for="ac-cur">Current password <span class="opt">(only needed to change your password)</span></label><input id="ac-cur" name="current" type="password" autocomplete="current-password">` : ""}
      <p class="hint">${EASY}</p>
      ${me.google ? `<p class="muted">Google sign-in is linked to this account.</p>` : googleOn ? `<p class="muted"><a class="link" href="/api/auth/google?next=/">Link Google sign-in</a></p>` : ""}
      <p class="form-error" id="ac-error" role="alert"></p>
      <div class="sheet-actions"><button class="btn primary" type="submit">Save changes</button><button class="btn" type="button" id="ac-close">Close</button><button class="btn quiet" type="button" id="ac-out">Sign out</button></div>
    </form></div>`;
  $("#ac-close").onclick = () => d.close();
  $("#ac-out").onclick = async () => { await api("/api/logout", {}); me = null; d.close(); leaveParty(); renderAll(); };
  $("#acct").onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (!f.password) delete f.password;
    try {
      ({ user: me } = await api("/api/account", f));
      toast("Saved.");
      send({ type: "refresh-name" });
      renderAll();
      if (e.target.current) e.target.current.value = "";
      e.target.password.value = ""; $("#ac-error").textContent = "";
    } catch (err) { $("#ac-error").textContent = err.message; }
  };
  if (!d.open) d.showModal();
}

// ---------- admin page (#admin), shown only to the admin; the server checks the flag on every call ----------
const when = (t) => (t ? new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "–");
// The admin can open any player's finished games (game, mode and date only) and come back with Back.
let adminPlayer = null;
async function renderAdminPlayer(el) {
  el.innerHTML = `<h2 class="page-title">Admin</h2><p class="muted">Loading…</p>`;
  let data;
  try { data = await api(`/api/admin/history?user=${encodeURIComponent(adminPlayer)}`); } catch (err) { el.innerHTML = `<h2 class="page-title">Admin</h2><button class="btn small" type="button" id="ad-back">← Back to admin</button><p class="muted">${esc(err.message)}</p>`; $("#ad-back").onclick = () => { adminPlayer = null; renderAdmin(); }; return; }
  if (location.hash !== "#admin" || !adminPlayer) return;
  const boardLabel = (h) => { const g = games.get(h.game); return g?.boards?.length > 1 ? g.boards.find((b) => b.id === h.mode)?.label : null; };
  el.innerHTML = `<h2 class="page-title">Admin</h2>
    <button class="btn small" type="button" id="ad-back">← Back to admin</button>
    <section class="admin-block"><h3 class="board-title">${esc(data.name)}'s games <span class="count">${data.games.length}</span></h3>
      ${data.games.length ? `<div class="history-scroll"><table class="board"><thead><tr><th scope="col">Game</th><th scope="col">Mode</th><th scope="col">When</th></tr></thead>
      <tbody>${data.games.map((h) => `<tr><td>${esc(games.get(h.game)?.name ?? h.game)}</td><td>${esc(boardLabel(h) ?? (h.kind === "solo" ? "Solo" : h.kind === "coop" ? "Co-op" : "Standard"))}</td><td>${esc(new Date(h.at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }))}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">No finished games yet.</p>`}</section>`;
  $("#ad-back").onclick = () => { adminPlayer = null; renderAdmin(); };
}
async function renderAdmin() {
  const el = $("#admin-page");
  if (!me?.admin) { el.innerHTML = `<h2 class="page-title">Admin</h2><p class="muted">This page is for the site's admin.</p>`; return; }
  if (adminPlayer) return renderAdminPlayer(el);
  el.innerHTML = `<h2 class="page-title">Admin</h2><p class="muted">Loading…</p>`;
  let data;
  try { data = await api("/api/admin/overview"); } catch (err) { el.innerHTML = `<h2 class="page-title">Admin</h2><p class="muted">${esc(err.message)}</p>`; return; }
  if (location.hash !== "#admin") return;
  const list = [...games.values()].sort((a, b) => a.name.localeCompare(b.name));
  el.innerHTML = `<h2 class="page-title">Admin</h2>
    <section class="admin-block"><h3 class="board-title">Players <span class="count">${data.users.length}</span></h3>
      <table class="board"><thead><tr><th scope="col">Username</th><th scope="col">Joined</th><th scope="col">Last online</th><th scope="col">Games</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${data.users.map((u) => `<tr${u.id === me.id ? ' class="me"' : ""}><td><button class="link" type="button" data-history="${esc(u.id)}" title="See ${esc(u.name)}'s games">${esc(u.name)}</button>${u.name !== u.username ? ` <span class="muted-inline">signs in as ${esc(u.username)}</span>` : ""}${u.is_admin ? ' <span class="mode-tag">admin</span>' : ""}</td><td>${when(u.created_at)}</td><td>${when(u.last_seen)}</td><td>${u.games}</td><td>${u.id === me.id ? "" : `<button class="link danger" type="button" data-del-user="${esc(u.id)}" data-name="${esc(u.name)}">Delete</button>`}</td></tr>`).join("")}</tbody></table></section>
    <section class="admin-block"><h3 class="board-title">Forgot-password question</h3>
      <form id="ad-answer" class="inline-form"><label for="ad-question-in">Question</label><input id="ad-question-in" name="question" value="${esc(data.resetQuestion)}" maxlength="140" required><label for="ad-answer-in">Answer</label><div class="row"><input id="ad-answer-in" name="answer" value="${esc(data.resetAnswer)}" maxlength="60" required><button class="btn primary" type="submit">Save</button></div><p class="hint">Checked ignoring capitals and spaces. It never resets the admin account.</p></form></section>
    <section class="admin-block"><h3 class="board-title">Leaderboard scores</h3>
      <form id="ad-scores" class="inline-form">
        <div class="row"><label for="ad-game" class="sr-only">Game</label><select id="ad-game" name="game"><option value="">Every game</option>${list.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join("")}</select>
        <label for="ad-user" class="sr-only">Player</label><select id="ad-user" name="userId"><option value="">Every player</option>${data.users.map((u) => `<option value="${esc(u.id)}">${esc(u.name)}</option>`).join("")}</select>
        <button class="btn danger-btn" type="submit">Delete scores</button></div>
        <p class="hint">Deletes the chosen rows for good: a whole game's leaderboard, one player's scores in a game, or one player everywhere.</p></form></section>
    ${data.saveGames.map((g) => `<section class="admin-block"><h3 class="board-title">${esc(g.name)} saves</h3><div id="saves-${esc(g.id)}"><button class="btn small" type="button" data-load-saves="${esc(g.id)}">Show saved games</button></div></section>`).join("")}`;

  for (const b of el.querySelectorAll("[data-history]")) b.onclick = () => { adminPlayer = b.dataset.history; renderAdmin(); scrollTo({ top: 0 }); };
  for (const b of el.querySelectorAll("[data-del-user]")) b.onclick = async () => {
    if (!confirm(`Delete ${b.dataset.name}'s account? Their scores and stats go with it, and this can't be undone.`)) return;
    try { await api("/api/admin/users/delete", { id: b.dataset.delUser }); toast(`Deleted ${b.dataset.name}.`); renderAdmin(); } catch (err) { toast(err.message); }
  };
  $("#ad-answer").onsubmit = async (e) => {
    e.preventDefault();
    try { await api("/api/admin/reset-prompt", { question: $("#ad-question-in").value, answer: $("#ad-answer-in").value }); resetQuestion = $("#ad-question-in").value.trim(); toast("Saved the question and answer."); } catch (err) { toast(err.message); }
  };
  $("#ad-scores").onsubmit = async (e) => {
    e.preventDefault();
    const game = $("#ad-game").value, userId = $("#ad-user").value;
    if (!game && !userId) return toast("Choose a game, a player, or both.");
    const who = userId ? data.users.find((u) => u.id === userId)?.name : "every player";
    const what = game ? games.get(game)?.name : "every game";
    if (!confirm(`Delete the scores of ${who} in ${what}? This can't be undone.`)) return;
    try { const r = await api("/api/admin/scores/delete", { game, userId }); toast(`Deleted ${r.removed} result${r.removed === 1 ? "" : "s"}.`); renderAdmin(); } catch (err) { toast(err.message); }
  };
  for (const b of el.querySelectorAll("[data-load-saves]")) b.onclick = () => showSaves(b.dataset.loadSaves);
}

async function showSaves(game) {
  const box = $(`#saves-${CSS.escape(game)}`), name = games.get(game)?.name ?? game;
  box.innerHTML = `<p class="muted">Loading…</p>`;
  try {
    const { saves } = await api("/api/admin/saves", { game, action: "list" });
    box.innerHTML = saves.length
      ? `<table class="board"><thead><tr><th scope="col">Saved game</th><th scope="col">Players</th><th scope="col">Last played</th><th scope="col">Progress</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead><tbody>${saves.map((s) => `<tr><td>${esc(s.name)} <span class="mode-tag">${esc(s.id)}</span></td><td>${esc((s.players ?? []).join(", "))}</td><td>${when(s.lastPlayed)}</td><td>${esc(s.detail ?? "")}</td><td><button class="link danger" type="button" data-wipe="${esc(s.id)}" data-name="${esc(s.name)}">Reset</button></td></tr>`).join("")}</tbody></table>
         <button class="btn danger-btn small" type="button" data-wipe-all>Reset every ${esc(name)} save</button>`
      : `<p class="muted">No saved games.</p>`;
    const wipe = async (ids, label) => {
      if (!confirm(`Reset ${label}? The saved progress is deleted for good.`)) return;
      try { const r = await api("/api/admin/saves", { game, action: "wipe", ids }); toast(`Reset ${r.wiped} saved game${r.wiped === 1 ? "" : "s"}.`); showSaves(game); } catch (err) { toast(err.message); }
    };
    for (const b of box.querySelectorAll("[data-wipe]")) b.onclick = () => wipe([b.dataset.wipe], `the saved game "${b.dataset.name}"`);
    box.querySelector("[data-wipe-all]")?.addEventListener("click", () => wipe(undefined, `every ${name} save`));
  } catch (err) { box.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
}

// ---------- personal stats page (#stats) ----------
const statsView = { wins: false, unplayed: false };
async function renderStats() {
  const el = $("#stats-page");
  if (!me) {
    el.innerHTML = `<h2 class="page-title">Your stats</h2><p class="muted">Stats are for players with an account. <button class="link" type="button" id="stats-signin">Sign in</button></p>`;
    $("#stats-signin").onclick = () => openAuth("in");
    return;
  }
  el.innerHTML = `<h2 class="page-title">Your stats</h2><p class="muted">Loading…</p>`;
  try {
    const { stats, extras = {}, history = [] } = await api("/api/stats/me");
    if (!location.hash.startsWith("#stats")) return;
    const versus = stats.filter((r) => r.kind === "versus"), wins = versus.reduce((n, r) => n + r.wins, 0), vgames = versus.reduce((n, r) => n + r.played, 0);
    const lobbyGames = [...games.values()].filter((g) => g.party), played = new Set(history.map((h) => h.game));
    const unplayed = lobbyGames.filter((g) => !played.has(g.id)).map((g) => g.name).sort((x, y) => x.localeCompare(y));
    const boardLabel = (h) => { const g = games.get(h.game); return g?.boards?.length > 1 ? g.boards.find((x) => x.id === h.mode)?.label : null; };
    const playType = (h) => (h.kind === "solo" ? "solo" : h.bots ? "bots" : "multiplayer") + (h.kind === "coop" ? ", co-op" : "");
    const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
    // Your score in the game's own unit: time for solo runs, progress for co-op, the game's money or points otherwise.
    const yourScore = (h) => {
      if (h.score == null) return "";
      if (h.kind === "solo") return statValue({ format: "duration" }, h.score);
      if (h.kind === "coop") return h.unit === "mission" ? `Mission ${h.score}` : `${h.score} ${plural(h.score, h.unit ?? "points")}`;
      const def = scoreOf(games.get(h.game), h.mode);
      return def ? statValue(def, h.score) : `${h.score} ${plural(h.score, "points")}`;
    };
    // Win or 1st is green, a loss or dead last is red, every other place is plain.
    const yourPlace = (h) => {
      if (h.kind === "solo") return ["Finished", ""];
      if (h.kind === "coop" || h.place == null) return h.won ? ["Win", "good"] : ["Lose", "bad"];
      return [ordinal(h.place), h.place === 1 ? "good" : h.last ? "bad" : ""];
    };
    const winner = (h) => (h.kind === "coop" ? (h.won ? "Your team" : "Nobody") : h.kind === "solo" ? "You" : h.winners.join(", ") || "Unknown");
    const resettable = stats.filter((r) => r.kind === "versus" && scoreOf(games.get(r.game), r.mode)?.resettable);
    const extraLines = Object.entries(extras).map(([id, v]) => { const defs = games.get(id)?.stats ?? []; const parts = defs.filter((d) => v[d.key] != null).map((d) => `${esc(d.label)} ${esc(statValue(d, v[d.key]))}`); return parts.length ? `<div class="stat-line"><b>${esc(games.get(id)?.name ?? id)}</b> ${parts.join(" · ")}</div>` : ""; }).join("");
    el.innerHTML = `<h2 class="page-title">Your stats</h2>
      <div class="totals">
        <div><b>${history.length}</b><span>games played</span></div>
        <button type="button" class="total-toggle" id="toggle-wins" aria-pressed="${statsView.wins}">${statsView.wins ? `<b>${wins}</b><span>competitive wins (click for win rate)</span>` : `<b>${pct(wins, vgames)}</b><span>win rate in competitive games (click for wins)</span>`}</button>
        <button type="button" class="total-toggle${statsView.unplayed ? " wide" : ""}" id="toggle-unplayed" aria-pressed="${statsView.unplayed}">${statsView.unplayed ? `<span class="unplayed">${unplayed.length ? `Not played yet: ${esc(unplayed.join(", "))}` : "You have played every game on the hub."}</span>` : `<b>${played.size} / ${lobbyGames.length}</b><span>different games (click for the ones you haven't played)</span>`}</button>
      </div>
      ${resettable.map((r) => `<p class="stat-line">${esc(games.get(r.game)?.name ?? r.game)} ${esc(scoreOf(games.get(r.game), r.mode).label.toLowerCase())}: ${esc(statValue(scoreOf(games.get(r.game), r.mode), r.best))} <button class="link small-link" type="button" data-reset="${esc(r.game)}">Reset</button></p>`).join("")}
      ${extraLines}
      <h3 class="board-title">History</h3>
      ${history.length ? `<div class="history-scroll"><table class="board history"><thead><tr><th scope="col">Game</th><th scope="col">Players</th><th scope="col">Winner</th><th scope="col">Your score</th><th scope="col">Your place</th><th scope="col">When</th></tr></thead>
      <tbody>${history.map((h) => { const [place, tone] = yourPlace(h); return `<tr><td>${esc(games.get(h.game)?.name ?? h.game)}${boardLabel(h) ? ` <span class="mode-tag">${esc(boardLabel(h))}</span>` : ""} <span class="mode-tag">${esc(playType(h))}</span></td><td>${esc(h.players.join(", ") || "Just you")}</td><td>${esc(winner(h))}</td><td>${esc(yourScore(h))}</td><td class="place ${tone}">${esc(place)}</td><td>${esc(new Date(h.at).toLocaleDateString(undefined, { month: "short", day: "numeric" }))}</td></tr>`; }).join("")}</tbody></table></div>`
      : `<p class="muted">No finished games yet. Every game you finish shows here, with bots or without.</p>`}`;
    $("#toggle-wins").onclick = () => { statsView.wins = !statsView.wins; renderStats(); };
    $("#toggle-unplayed").onclick = () => { statsView.unplayed = !statsView.unplayed; renderStats(); };
    for (const b of el.querySelectorAll("[data-reset]")) b.onclick = async () => {
      const name = games.get(b.dataset.reset)?.name ?? b.dataset.reset;
      if (!confirm(`Reset your ${name} lifetime points to 0? Your wins and games played stay. This can't be undone.`)) return;
      try { await api("/api/stats/reset", { game: b.dataset.reset }); toast(`Your ${name} lifetime points are back to 0.`); renderStats(); } catch (err) { toast(err.message); }
    };
  } catch (err) { el.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
}

// ---------- game settings (the picked game's page) ----------
// The host's options for the picked game and each player's own picks (colours, chips), set here before Start. The host
// changes options; everyone sees them; anyone changes their own picks. Choice values go through their index, since a
// choice may be a number or true/false.
function settingsPanel(g) {
  const p = party, host = p.you === p.host, opts = g.options ?? [], looks = g.cosmetics ?? [], val = p.options ?? {}, mine = p.cosmetics?.[p.you] ?? {};
  const fitNote = fit(g, p.members.filter((m) => m.online).length);
  const head = `<p class="settings-who">${host ? "You're the host: these settings start the game." : "Only the host changes these settings."}</p>`;
  const shown = opts.filter((o) => !o.when || Object.entries(o.when).every(([k, v]) => val[k] === v));
  const control = (o) => {
    const off = host ? "" : "disabled", v = val[o.key];
    if (o.type === "toggle") return `<input type="checkbox" data-opt="${esc(o.key)}" ${v ? "checked" : ""} ${off}>`;
    if (o.type === "number") return `<input type="number" data-opt="${esc(o.key)}" value="${esc(v)}" ${o.min != null ? `min="${o.min}"` : ""} ${o.max != null ? `max="${o.max}"` : ""} step="${o.step ?? 1}" ${off}>`;
    return `<select data-opt="${esc(o.key)}" ${off}>${o.choices.map((c, i) => `<option value="${i}" ${c.value === v ? "selected" : ""}>${esc(c.label + sizeHint(c))}</option>`).join("")}</select>`;
  };
  const taken = (c, value) => Object.entries(p.cosmetics ?? {}).some(([pid, picks]) => pid !== p.you && picks[c.key] === value);
  const look = (c) => `<div class="setting look"><span>${esc(c.label)}</span><div class="chips">${c.choices.map((x, i) => { const used = c.unique && taken(c, x.value); return `<button type="button" class="chip${mine[c.key] === x.value ? " on" : ""}" data-cos="${esc(c.key)}" data-i="${i}" ${used ? "disabled" : ""} aria-pressed="${mine[c.key] === x.value}" title="${esc(x.label)}${used ? " (taken)" : ""}">${x.swatch ? `<i style="background:${esc(x.swatch)}"></i>` : ""}${esc(x.label)}</button>`; }).join("")}</div></div>`;
  return `<section class="game-settings" aria-label="${esc(g.name)} settings">
    <h3 class="board-title">Settings</h3>${head}
    ${shown.length ? `<div class="settings-grid">${shown.map((o) => `<label class="setting"><span>${esc(o.label + (o.type === "toggle" ? sizeHint(o) : ""))}${o.help ? `<small>${esc(o.help)}</small>` : ""}</span>${control(o)}</label>`).join("")}</div>` : `<p class="muted">${esc(g.name)} has no options to choose.</p>`}
    ${looks.length ? `<h4 class="mode-head">Your look</h4>${looks.map(look).join("")}` : ""}
    ${fitNote.note ? `<p class="fit-note${fitNote.ok ? "" : " warn"}" role="status">${esc(fitNote.note)}</p>` : ""}
  </section>`;
}
function wireSettings(g) {
  for (const el of document.querySelectorAll("[data-opt]")) el.onchange = () => {
    const o = g.options.find((x) => x.key === el.dataset.opt);
    const value = o.type === "toggle" ? el.checked : o.type === "number" ? Number(el.value) : o.choices[Number(el.value)].value;
    send({ type: "option", key: o.key, value });
  };
  for (const el of document.querySelectorAll("[data-cos]")) el.onclick = () => {
    const c = g.cosmetics.find((x) => x.key === el.dataset.cos);
    send({ type: "cosmetic", key: c.key, value: c.choices[Number(el.dataset.i)].value });
  };
}

// ---------- game page (left column) ----------
async function renderDetail() {
  const el = $("#detail"), g = games.get(view);
  if (!g) { el.innerHTML = ""; return; }
  const host = party && party.you === party.host;
  const n = party ? party.members.filter((m) => m.online).length : 0;
  const picked = party?.game === g.id;
  let action = "";
  const f = party ? fit(g, n) : null;
  if (party) action = `${picked ? "" : `<p class="pick-note">${!host && g.party && me ? "You recommended this game. Your host sees it next to your name." : ""}</p>`}${f.note ? `<p class="fit-note${f.ok ? "" : " warn"}" role="status">${esc(f.note)}</p>` : ""}${g.party ? "" : `<a class="btn small" href="${esc(g.url)}" target="_blank" rel="noopener">Open its own table (new tab)</a>`}`;
  else if (!g.party) action = `<a class="btn" href="${esc(g.url)}" target="_blank" rel="noopener">Open its own table (new tab)</a><p class="pick-note">This game is not in lobbies yet.</p>`;
  else if (!party) action = `<p class="pick-note">${me ? "Start a lobby on the right to play this with friends." : "Sign in to host a lobby, or join one with a code."}</p>`;
  el.innerHTML = `<a class="back" href="#">← All games</a>
    <div class="detail-head"><div class="detail-art" style="background:${esc(g.bg)}"><img src="/art/${esc(g.shot ? `${g.shot}-960.jpg` : g.cover?.src ?? "")}" alt=""></div>
      <div><h2 class="name">${esc(g.name)}</h2><p class="tag">${esc(g.blurb)}</p><p class="kind">${esc(g.kind)} · ${esc(g.players)} players · ${esc(g.time)}</p>${action}</div></div>
    ${party && picked ? settingsPanel(g) : ""}
    <h3 class="board-title">Rankings</h3><div id="board">${me ? "Loading…" : `<p class="muted">Rankings are for players with an account. <button class="link" type="button" id="board-signin">Sign in</button></p>`}</div>`;
  $("#board-signin")?.addEventListener("click", () => openAuth("in"));
  wireSettings(g);
  if (!me) return;
  try {
    const { rows, extras = {} } = await api(`/api/leaderboard?game=${encodeURIComponent(g.id)}`);
    if (view !== g.id) return;
    const statTable = g.stats && Object.keys(extras).length
      ? `<h3 class="board-title">Stats</h3><table class="board"><caption class="sr-only">${esc(g.name)} stats</caption><thead><tr><th scope="col">Player</th>${g.stats.map((s) => `<th scope="col">${esc(s.label)}</th>`).join("")}</tr></thead>
        <tbody>${Object.entries(extras).sort(([a], [b]) => a.localeCompare(b)).map(([name, v]) => `<tr${name === me.name ? ' class="me"' : ""}><td>${esc(name)}</td>${g.stats.map((s) => `<td>${esc(statValue(s, v[s.key]))}</td>`).join("")}</tr>`).join("")}</tbody></table>`
      : "";
    // One leaderboard per way of playing: the server folds each result into its game's board (games.json "boards"),
    // and each board present gets its own tab, main board first.
    const order = (g.boards ?? []).map((b) => b.id), present = [...new Set(rows.map((r) => r.mode))].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
    const title = (m) => g.boards?.find((b) => b.id === m)?.label ?? (modeName(m).replace(/w/g, (c) => c.toUpperCase()) || "Rankings");
    const tabs = present.map((m) => ({ id: m, label: present.length > 1 ? title(m) : "Rankings", modes: [m] }));
    if (!tabs.some((t) => t.id === boardTab)) boardTab = tabs[0]?.id;
    const shown = tabs.find((t) => t.id === boardTab);
    const table = (m) => {
      const all = rows.filter((r) => r.mode === m), kind = all[0].kind, def = kind === "versus" ? scoreOf(g, m) : null;
      // Rows arrive ranked (win rate, furthest or fastest); a clicked header re-sorts by that column.
      const key = `${g.id}:${m}`, s = sorts[key];
      const value = { player: (r) => r.username.toLowerCase(), played: (r) => r.played, wins: (r) => r.wins, rate: (r) => (r.played ? r.wins / r.played : 0), best: (r) => r.best ?? 0, score: (r) => r.best ?? 0 };
      const list = s ? [...all].sort((a, b) => { const x = value[s.col](a), y = value[s.col](b); return (x < y ? -1 : x > y ? 1 : 0) * s.dir || a.username.localeCompare(b.username); }) : all;
      const head = (col, label) => `<th scope="col" aria-sort="${s?.col === col ? (s.dir > 0 ? "ascending" : "descending") : "none"}"><button type="button" class="sort" data-sort="${esc(key)}|${col}|${col === "player" || (col === "best" && kind === "solo") || (col === "score" && def?.agg === "min") ? 1 : -1}">${esc(label)}<span aria-hidden="true">${s?.col === col ? (s.dir > 0 ? " ▲" : " ▼") : ""}</span></button></th>`;
      const cols = kind === "solo"
        ? [["played", "Runs", (r) => r.played], ["best", "Fastest", (r) => rate(r)]]
        : [["played", "Played", (r) => r.played], ["wins", "Wins", (r) => r.wins], ["rate", "Win rate", (r) => pct(r.wins, r.played)], ...(kind === "coop" ? [["best", "Furthest", (r) => rate(r)]] : def ? [["score", def.label, (r) => statValue(def, r.best)]] : [])];
      return `${shown.modes.length > 1 ? `<h4 class="mode-head">${esc(title(m))}</h4>` : ""}
      <table class="board"><caption class="sr-only">${esc(g.name)} ${esc(title(m))} rankings</caption><thead><tr><th scope="col">#</th>${head("player", "Player")}${cols.map(([c, label]) => head(c, label)).join("")}</tr></thead>
      <tbody>${list.map((r, i) => `<tr${r.username === me.name ? ' class="me"' : ""}><td>${i + 1}</td><td>${esc(r.username)}</td>${cols.map(([, , cell]) => `<td>${esc(cell(r))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    };
    const bar = tabs.length > 1 ? `<div class="tabs board-tabs" role="tablist" aria-label="${esc(g.name)} leaderboards">${tabs.map((t) => `<button type="button" role="tab" data-board-tab="${esc(t.id)}" aria-selected="${t.id === boardTab}">${esc(t.label)}</button>`).join("")}</div>` : "";
    $("#board").innerHTML = rows.length ? bar + shown.modes.map(table).join("") + (boardTab === tabs[0]?.id ? statTable : "") : `<p class="muted">No ranked games yet.</p>`;
    for (const b of document.querySelectorAll("[data-board-tab]")) b.onclick = () => { boardTab = b.dataset.boardTab; renderDetail(); };
    for (const b of document.querySelectorAll("[data-sort]")) b.onclick = () => {
      const [key, col, first] = b.dataset.sort.split("|"), cur = sorts[key];
      sorts[key] = { col, dir: cur?.col === col ? -cur.dir : Number(first) };
      renderDetail();
    };
  } catch (err) { $("#board").textContent = err.message; }
}

// ---------- lobby (right column) ----------
const saved = () => { try { return JSON.parse(sessionStorage.getItem("party-seat")); } catch { return null; } };
async function joinParty(code, name, token) {
  seat = await api(`/api/party/${code}/join`, { name, token });
  sessionStorage.setItem("party-seat", JSON.stringify(seat));
  connect();
}
function connect() {
  ws?.close();
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/party/${seat.code}/socket?token=${encodeURIComponent(seat.token)}`));
  const ping = setInterval(() => sock.readyState === 1 && sock.send("ping"), 20000);
  sock.onmessage = (e) => {
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") { party = m.state; renderAll(); }
    else if (m.type === "error") toast(m.message);
    else if (m.type === "closed") { toast("The host left, so the lobby closed."); leaveParty(); }
  };
  sock.onclose = (e) => {
    clearInterval(ping);
    if (ws !== sock) return;
    if (e.code >= 4001 && e.code <= 4003) { toast(e.reason || "You left the lobby."); return leaveParty(); }
    setTimeout(() => ws === sock && seat && connect(), 1500);
  };
}
function send(msg) { if (ws?.readyState === 1) ws.send(JSON.stringify(msg)); }
function leaveParty() {
  const sock = ws; ws = null; sock?.close();
  party = null; seat = null; tableSrc = ""; sessionStorage.removeItem("party-seat");
  renderAll();
}

function renderLobby() {
  const el = $("#lobby");
  if (!party) {
    const code = new URLSearchParams(location.search).get("party") ?? "";
    el.innerHTML = `<div class="panel"><h2 class="panel-title">Lobby</h2>
      ${me ? `<button class="btn primary block" id="create" type="button">Start a lobby</button><p class="or">or join one</p>` : `<p class="muted">Sign in to start a lobby. Anyone can join with a code.</p>`}
      <form id="join" class="join" novalidate>
        <label for="jn-code">Lobby code</label><input id="jn-code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD" value="${esc(code.toUpperCase())}" required>
        ${me ? "" : `<label for="jn-name">Your name</label><input id="jn-name" maxlength="20" autocomplete="nickname" required>`}
        <p class="form-error" id="jn-error" role="alert"></p>
        <button class="btn block" type="submit">Join lobby</button>
      </form>
      ${me ? "" : `<button class="btn quiet block" type="button" id="lobby-signin">Sign in or create an account</button>`}</div>`;
    $("#create")?.addEventListener("click", async () => {
      try { seat = await api("/api/party", {}); sessionStorage.setItem("party-seat", JSON.stringify(seat)); connect(); } catch (err) { toast(err.message); }
    });
    $("#lobby-signin")?.addEventListener("click", () => openAuth("in"));
    $("#jn-code").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); };
    $("#join").onsubmit = async (e) => {
      e.preventDefault();
      try { await joinParty($("#jn-code").value, $("#jn-name")?.value); } catch (err) { $("#jn-error").textContent = err.message; }
    };
    return;
  }
  const p = party, host = p.you === p.host, g = games.get(p.game), online = p.members.filter((m) => m.online).length;
  const f = g ? fit(g, online) : null, canStart = host && f?.ok && !p.match;
  const invite = `${location.origin}/?party=${p.code}`;
  el.innerHTML = `<div class="panel"><div class="panel-row"><h2 class="panel-title">Lobby <span class="code">${esc(p.code)}</span></h2><button class="btn small" id="copy" type="button">Copy invite</button></div>
    <ul class="members">${p.members.map((m) => `<li><span class="dot ${m.online ? "on" : ""}" title="${m.online ? "Connected" : "Away"}"></span><span class="who">${esc(m.name)}${m.pid === p.you ? " (you)" : ""}${m.rec && games.has(m.rec) ? (host ? `<button class="rec" type="button" data-rec="${esc(m.rec)}" title="Pick ${esc(games.get(m.rec).name)}">suggests ${esc(games.get(m.rec).name)}</button>` : `<span class="rec">suggests ${esc(games.get(m.rec).name)}</span>`) : ""}</span>${m.pid === p.host ? '<span class="badge">Host</span>' : m.account ? "" : '<span class="badge quiet">Guest</span>'}${friendButton(m, p)}${host && m.pid !== p.host ? `<button class="x" data-kick="${esc(m.pid)}" aria-label="Remove ${esc(m.name)}">×</button>` : ""}</li>`).join("")}</ul>
    ${host && !(p.match && !p.match.over) ? `<div class="bots-row"><span>Bots</span><button class="btn small" type="button" data-bots="-1" ${p.bots ? "" : "disabled"} aria-label="Remove a bot">−</button><b>${p.bots ?? 0}</b><button class="btn small" type="button" data-bots="1" aria-label="Add a bot">+</button><span class="seg" role="group" aria-label="Bot level">${["normal", "hard"].map((l) => `<button type="button" data-bot-level="${l}" aria-pressed="${(p.botLevel ?? "normal") === l}">${l === "hard" ? "Hard" : "Normal"}</button>`).join("")}</span></div>` : p.bots ? `<p class="muted">${p.bots} ${p.botLevel === "hard" ? "hard " : ""}bot${p.bots > 1 ? "s" : ""} in this lobby</p>` : ""}
    <label class="playable-row"><input type="checkbox" id="playable" ${p.playable ? "checked" : ""}> <span>Playable games only <small>(for everyone here)</small></span></label>${p.playable ? `<p class="muted playable-count" role="status">${playableCount(online)} game${playableCount(online) === 1 ? " fits" : "s fit"} this lobby</p>` : ""}
    ${g ? `<a class="chosen" href="#game/${esc(g.id)}" title="Open ${esc(g.name)}: settings and rankings"><div class="chosen-art" style="background:${esc(g.bg)}"><img src="/art/${esc(g.shot ? `${g.shot}-640.jpg` : g.cover?.src ?? "")}" alt=""></div><div><b>${esc(g.name)}</b><span>${esc(g.players)} players</span><span class="chosen-note">Click to change settings</span></div></a>` : `<div class="chosen"><p class="muted">${host ? "Click a game on the left to pick it." : "Waiting for the host to pick a game."}</p></div>`}
    ${p.match && !p.match.playing ? `<p class="muted">A game of ${esc(games.get(p.match.game)?.name)} is in progress. You'll join the next one.</p>` : ""}
    ${p.match?.playing ? `<button class="btn primary block" id="rejoin" type="button">Return to the game</button>` : host ? `<button class="btn primary block" id="start" type="button" ${canStart ? "" : "disabled"}>${g?.setup ? `Set up ${esc(g.name)}` : `Start${g ? ` ${esc(g.name)}` : ""}`}</button>${g?.setup && f?.ok ? `<p class="pick-note">Everyone joins the table, where you choose ${esc(g.name)}${String.fromCharCode(39)}s options and press its Start.</p>` : ""}${f?.note ? `<p class="fit-note${f.ok ? "" : " warn"}" role="status">${esc(f.note)}</p>` : ""}` : ""}
    <button class="btn quiet block" id="leave" type="button">${host ? "Close lobby" : "Leave lobby"}</button></div>`;
  $("#copy").onclick = async () => { try { await navigator.clipboard.writeText(invite); toast("Invite link copied."); } catch { prompt("Copy this invite link", invite); } };
  $("#start")?.addEventListener("click", () => send({ type: "start" }));
  for (const b of el.querySelectorAll("[data-bots]")) b.onclick = () => send({ type: "bots", n: (p.bots ?? 0) + Number(b.dataset.bots) });
  for (const b of el.querySelectorAll("[data-bot-level]")) b.onclick = () => send({ type: "bots", n: p.bots ?? 0, level: b.dataset.botLevel });
  $("#playable").onchange = (e) => send({ type: "playable", on: e.target.checked });
  $("#rejoin")?.addEventListener("click", () => { party.match.hidden = false; renderAll(); });
  $("#leave").onclick = () => { if (!host || confirm("Close the lobby for everyone?")) leaveParty(); };
  for (const b of el.querySelectorAll("[data-kick]")) b.onclick = () => send({ type: "kick", pid: b.dataset.kick });
  wireFriendButtons(el);
  for (const b of el.querySelectorAll("[data-rec]")) b.onclick = () => { if (!p.match) send({ type: "pick", game: b.dataset.rec }); };
}

// ---------- play view ----------
function renderPlay() {
  const m = party?.match, playing = !!(m?.playing && m.ticket && !m.hidden);
  $("#play").hidden = !playing;
  document.querySelector(".wrap").hidden = playing;
  document.documentElement.classList.toggle("in-game", playing);
  if (!playing) { $("#banner").removeAttribute("style"); if (!m?.playing) { tableSrc = ""; $("#table").src = "about:blank"; barItems = []; barStatus = []; } return; }
  const g = games.get(m.game), src = `${origins[m.game]}/?ticket=${encodeURIComponent(m.ticket)}`;
  if (tableSrc !== src) { tableSrc = src; barItems = []; barStatus = []; $("#play-msg").hidden = true; $("#table").src = src; }
  renderBanner(g, m);
}

// The banner wears the game's own theme colour (games.json "theme"), with light or dark ink picked for contrast. The
// overrides live on #banner only, and renderPlay drops them when the table closes, so the lobby keeps the hub's colours.
function bannerTheme(hex) {
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = hex.slice(1).match(/../g).map((h) => lin(parseInt(h, 16) / 255));
  const dark = 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.4, ink = dark ? "#fff" : "#1d1a16", tint = dark ? "255,255,255" : "0,0,0";
  return `--card:${hex};--ink:${ink};--paper:${hex};--muted:rgba(${tint},.68);--line:rgba(${tint},.22);--mat:rgba(${tint},.12);background:${hex};color:${ink}`;
}

function renderBanner(g, m) {
  const p = party, host = p.you === p.host, v = m.vote;
  if (/^#[0-9a-f]{6}$/i.test(g.theme ?? "")) $("#banner").setAttribute("style", bannerTheme(g.theme)); else $("#banner").removeAttribute("style");
  let lobby;
  if (m.over) lobby = host ? `<button class="bn primary" id="bn-lobby" type="button">Back to lobby</button>` : `<span class="bn-note">Game over. The host will bring everyone back.</span>`;
  else if (v) lobby = `<span class="bn-vote" role="status">Leave this game? ${v.yes} of ${v.need} needed</span>${v.mine === null ? `<button class="bn primary" data-vote="1" type="button">Leave</button><button class="bn" data-vote="0" type="button">Stay</button>` : `<span class="bn-note">You voted ${v.mine ? "leave" : "stay"}</span>`}`;
  else lobby = `<button class="bn" id="bn-exit" type="button" title="Ask the table to stop this game and go back to the lobby">Back to lobby…</button>`;
  $("#banner").innerHTML = `<a class="bn-home" href="/" aria-label="Board Games home"><img src="/favicon.svg" alt="" width="26" height="26"></a>
    <div class="bn-title"><b>${esc(g.name)}</b><span>Lobby ${esc(p.code)}</span></div>
    <div class="bn-status">${barStatus.map((s) => `<span class="bn-chip">${esc(s)}</span>`).join("")}</div>
    <div class="bn-tools">${barItems.map((it) => `<button class="bn" type="button" data-item="${it.i}" ${it.pressed ? `aria-pressed="${esc(it.pressed)}"` : ""}>${esc(it.label)}</button>`).join("")}</div>
    <ul class="bn-people" aria-label="Players">${p.members.filter((x) => m.roster.includes(x.pid)).map((x) => `<li title="${esc(x.name)}${x.online ? "" : " (away)"}" class="${x.online ? "" : "away"}">${esc(x.name[0].toUpperCase())}</li>`).join("")}</ul>
    <div class="bn-lobby">${lobby}</div>`;
  $("#bn-lobby")?.addEventListener("click", () => send({ type: "lobby" }));
  $("#bn-exit")?.addEventListener("click", () => { if (confirm("Start a vote to leave this game? It ends if most connected players agree, and it will not count toward anyone's stats.")) send({ type: "propose-exit" }); });
  for (const b of document.querySelectorAll("[data-vote]")) b.onclick = () => send({ type: "vote", yes: b.dataset.vote === "1" });
  for (const b of document.querySelectorAll("[data-item]")) b.onclick = () => $("#table").contentWindow.postMessage({ source: "party-banner", type: "click", i: Number(b.dataset.item) }, origins[party.match.game]);
}

addEventListener("message", (e) => {
  const m = party?.match;
  if (!m || e.origin !== origins[m.game] || e.data?.source !== "party-game") return;
  if (e.data.type === "bar") { barItems = e.data.items; barStatus = e.data.status ?? []; renderBanner(games.get(m.game), m); }
  if (e.data.type === "error") { $("#play-msg").textContent = e.data.message; $("#play-msg").hidden = false; }
});

// ---------- wiring ----------
// With bots in the lobby, games that can't seat bots are greyed out on the shelf.
// With bots in the lobby, games that can't seat bots are greyed out on the shelf. With "Playable games only" on, every
// game this lobby couldn't start right now (too many or too few people for it, counting bots, or no bots when the
// lobby has some) is hidden instead.
const connected = () => party?.members.filter((m) => m.online).length ?? 0;
const playableCount = (n) => [...games.values()].filter((g) => fit(g, n).ok).length;
function markBotGames() {
  const on = !!party?.bots, hide = !!party?.playable, n = connected();
  for (const el of document.querySelectorAll("#grid .game")) {
    const off = on && !el.hasAttribute("data-bots"), g = games.get(el.dataset.id);
    el.classList.toggle("nobots", off);
    el.classList.toggle("unplayable", hide && !(g && fit(g, n).ok));
    el.title = off ? "Bots aren't supported for this game." : "";
  }
}

function renderAll() {
  markBotGames();
  renderAccount();
  renderLobby();
  renderPlay();
  if (view) renderDetail();
  if (location.hash === "#stats") renderStats();
  if (location.hash === "#admin") renderAdmin();
  refreshFriends();
}

addEventListener("hub:view", (e) => {
  view = e.detail.game;
  if (!e.detail.admin) adminPlayer = null;
  renderAccount();
  boardTab = "rankings";
  if (e.detail.stats) { renderStats(); scrollTo({ top: 0 }); }
  if (e.detail.admin) { renderAdmin(); scrollTo({ top: 0 }); }
  if (view && party && party.you === party.host && games.has(view) && party.game !== view && !party.match) {
    if (party.bots && !games.get(view).bots) toast("Bots aren't supported for this game.");
    else send({ type: "pick", game: view });
  }
  else if (me && view && party && party.you !== party.host && games.get(view)?.party && party.game !== view && party.members.find((m) => m.pid === party.you)?.rec !== view) send({ type: "recommend", game: view });
  if (view && !me && games.has(view)) toast("Sign in to view rankings.");
  renderDetail();
  if (view) scrollTo({ top: 0 });
});

initFriends({ me: () => me, party: () => party, api, toast, openAuth, joinParty, leaveParty, renderLobby });
(async () => {
  const [{ user, games: o, google, resetQuestion: rq }, list] = await Promise.all([api("/api/me"), fetch("/games.json").then((r) => r.json())]);
  me = user; origins = o; googleOn = google; if (rq) resetQuestion = rq;
  const params = new URLSearchParams(location.search), authError = params.get("auth_error"), welcome = params.has("welcome");
  if (authError || welcome) { params.delete("auth_error"); params.delete("welcome"); history.replaceState(null, "", location.pathname + (params.size ? `?${params}` : "") + location.hash); }
  if (authError) toast(authError);
  games = new Map(list.map((g) => [g.id, g]));
  if (welcome && me) setTimeout(() => openSettings(true));
  view = location.hash.startsWith("#game/") ? decodeURIComponent(location.hash.slice(6)) : null;
  const s = saved(), invite = new URLSearchParams(location.search).get("party");
  if (s && (!invite || invite.toUpperCase() === s.code)) joinParty(s.code, null, s.token).catch(() => { sessionStorage.removeItem("party-seat"); renderAll(); });
  else if (invite && me) joinParty(invite.toUpperCase()).catch((err) => toast(err.message));
  renderAll();
})();
