// Accounts, the lobby column, game pages with rankings, and the play view (standard banner over the game's iframe).
import { initFriends, friendButton, wireFriendButtons, refreshFriends, lobbyFriends } from "/friends.js";
import { openLobbyPanel } from "/open-lobbies.js";
import { esc, groupItems, segmented, percent, statusLine, backoff } from "/helpers.js";
import { alertsOn, setAlerts, notifyState, setNotify, alertUser, chimeVolume, setChimeVolume } from "/alerts.js";
const $ = (s) => document.querySelector(s);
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
const progress = (r) => r.unit === "mission" ? (r.best ? `Mission ${r.best}` : "None yet")
  : r.best == null ? "–" : `${r.best} ${plural(r.best, r.unit ?? "points")}`;
function toast(text, ms = 4000) {
  const t = $("#toast");
  t.textContent = text; t.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => (t.hidden = true), ms);
}
const recall = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const remember = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

const seats = (p) => { const n = String(p).match(/\d+/g)?.map(Number) ?? []; return n.length ? [n[0], /\+\s*$/.test(p) ? Infinity : n[1] ?? n[0]] : [1, Infinity]; };
// Whether a lobby of n people (plus the lobby's bots) can start g, and what to tell them when it cannot.
function fit(g, people) {
  const [min, max] = seats(g.players), bots = party?.bots ?? 0, n = people + bots;
  if (!g.party) return { ok: false, note: `${g.name} is not in lobbies yet. It still opens its own table in a new tab.` };
  if (bots && !g.bots) return { ok: false, note: "Bots aren't supported for this game. Remove the bots from the lobby to play it." };
  if (n > max) return { ok: false, note: `Too many players. ${g.name} seats at most ${max} and the lobby has ${n}${bots ? ` counting ${bots} bot${bots > 1 ? "s" : ""}` : ""}, so the host needs to remove someone${bots ? " or a bot" : ""}.` };
  if (n < min && !g.bots) return { ok: false, note: `${g.name} needs at least ${min} players. Invite ${min - n} more.` };
  if (n < min) return { ok: true, note: `Bots can fill the other ${min - n} seat${min - n > 1 ? "s" : ""}. Add them in the lobby or at the table.` };
  return { ok: true, note: bots ? "Games with bots don't count for stats." : "" };
}

let me = null, googleOn = false, resetQuestion = "What is the Discord username of this site's creator?", origins = {}, games = new Map(), view = null, boardTab = "rankings", sorts = {};
let party = null, ws = null, seat = null, barItems = [], barStatus = [], tableSrc = "";
// steppedOut: the player is looking at the hub while their table keeps running. retries: failed socket reconnects so far.
let steppedOut = false, menuOpen = false, copiedUntil = 0, retries = 0, nudgeOff = false;

// ---------- account ----------
// The account links are permanent hub tabs.
function renderAccount() {
  const current = (page) => location.hash === page ? ' aria-current="page"' : "";
  $("#account").innerHTML = `
    ${me?.admin ? `<a class="pill admin-link" href="#admin"${current("#admin")}>Admin</a>` : ""}
    <a class="pill name-pill" id="open-settings" href="#settings" aria-label="${me ? `${esc(me.name)} settings` : "Settings"}"${current("#settings")}>${GEAR_ICON}<span>${esc(me?.name ?? "Settings")}</span></a>
    ${me ? "" : `<button class="pill" id="open-auth" type="button" aria-haspopup="dialog">Sign in</button>`}`;
  $("#open-auth")?.addEventListener("click", () => openAuth("in"));
}

const EASY = "Pick something easy to remember. Please don't reuse a password from another site.";
// The welcome line names the player by display name, which only /api/me knows, so it is written after that loads.
async function signedIn(tab) {
  ({ user: me } = await api("/api/me"));
  $("#auth").close();
  // A guest in a lobby becomes their account there right away, keeping their place.
  if (seat) try { await joinParty(seat.code, null, seat.token); } catch (err) { toast(err.message); }
  renderAll();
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
      <p class="auth-switch"><button type="button" class="link" id="au-forgot">Forgot password?</button></p>
      <p class="auth-switch">Don't have an account? <button type="button" class="link" id="au-create">Create one</button></p>`,
    up: `<h2 id="auth-title" class="sr-only">Create account</h2>
      <label for="au-name">Username</label><input id="au-name" name="username" autocomplete="username" required maxlength="20" aria-describedby="au-name-note">
      <p class="hint" id="au-name-note">This is your permanent sign-in username. You will always use this to sign in. You can change your display name at any time.</p>
      <label for="au-pass">Password</label><input id="au-pass" name="password" type="password" autocomplete="new-password" required>
      <p class="hint">${EASY} Your password is never stored, only a scrambled version (hash) that can't be reversed. You stay signed in on this browser for 30 days after your last visit, unless you sign out.</p>
      <p class="form-error" id="au-error" role="alert"></p>
      <button class="btn primary block" type="submit">Create account</button>
      <p class="auth-switch">Already have an account? <button type="button" class="link" id="au-signin">Sign in</button></p>`,
    forgot: `<h2 id="auth-title">Reset your password</h2>
      <label for="au-name">Username</label><input id="au-name" name="username" autocomplete="username" required maxlength="20">
      <label for="au-answer">${esc(resetQuestion)}</label><input id="au-answer" name="answer" autocomplete="off" required>
      <label for="au-pass">New password</label><input id="au-pass" name="password" type="password" autocomplete="new-password" required>
      <p class="hint">${EASY}</p>
      <p class="form-error" id="au-error" role="alert"></p>
      <button class="btn primary block" type="submit">Set new password</button>
      <p class="auth-switch"><button type="button" class="link" id="au-signin">Back to sign in</button></p>`,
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

let settingsOwner;
function renderSettings(welcome = false) {
  if (location.hash !== "#settings") { settingsOwner = undefined; return; }
  const owner = me?.id ?? me?.username ?? null;
  if (settingsOwner === owner && !welcome) return;
  settingsOwner = owner;
  const d = $("#settings-account");
  drawAlertControls($("#ac-alerts"));
  if (!me) {
    d.innerHTML = '<h2>Account</h2><button class="btn" type="button" id="settings-signin">Sign in</button>';
    $("#settings-signin").onclick = () => openAuth("in");
    return;
  }
  d.innerHTML = `<h2>Account</h2>${welcome ? `<p class="fit-note" role="status">Welcome! We picked the name <b>${esc(me.name)}</b> from your Google name. Change it below if you like.</p>` : ""}
    <form id="acct" class="acct" novalidate>
      <label for="ac-name">Display name <span class="opt">(what other players see)</span></label><input id="ac-name" name="name" value="${esc(me.name)}" autocomplete="nickname" maxlength="20">
      <p class="hint">You sign in as <b>${esc(me.username)}</b>. That login username can't be changed.</p>
      <label for="ac-new">${me.hasPassword ? "New password" : "Set a password"} <span class="opt">(leave blank to keep)</span></label><input id="ac-new" name="password" type="password" autocomplete="new-password">
      ${me.hasPassword ? `<label for="ac-cur">Current password <span class="opt">(only needed to change your password)</span></label><input id="ac-cur" name="current" type="password" autocomplete="current-password">` : ""}
      <p class="hint">${EASY}</p>
      ${me.google ? `<p class="muted">Google sign-in is linked to this account.</p>` : googleOn ? `<p class="muted"><a class="link" href="/api/auth/google?next=/">Link Google sign-in</a></p>` : ""}
      <p class="form-error" id="ac-error" role="alert"></p>
      <div class="sheet-actions"><button class="btn primary" type="submit">Save changes</button><button class="btn quiet" type="button" id="ac-out">Sign out</button></div>
    </form>`;
  $("#ac-out").onclick = async () => { await api("/api/logout", {}); me = null; leaveParty(); };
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
}

// The alert switches, shown in account Settings and in the game banner's Settings menu. Both read one stored choice.
function drawAlertControls(box, focus) {
  const n = notifyState(), volume = chimeVolume();
  box.innerHTML = `<label class="toggle-row"><input type="checkbox" data-k="alerts" ${alertsOn() ? "checked" : ""}> <span>Game alerts <small>While this tab is in the background, its title flashes and a soft chime plays when your game starts, a vote opens or a friend invites you.</small></span></label>
    <label class="menu-line"><span>Alert chime</span><span class="menu-range"><input type="range" data-k="chime" min="0" max="100" step="1" value="${volume}" aria-valuetext="${volume}%" style="--range-fill:${volume}%" ${alertsOn() ? "" : "disabled"}><output aria-hidden="true">${volume}%</output></span></label>
    ${n === "unsupported" ? "" : n === "blocked" ? `<p class="hint">Browser notifications are blocked for this site in your browser's settings.</p>` : `<label class="toggle-row"><input type="checkbox" data-k="notify" ${n === "on" ? "checked" : ""} ${alertsOn() ? "" : "disabled"}> <span>Browser notifications too <small>Your browser asks for permission first.</small></span></label>`}`;
  box.querySelector('[data-k="alerts"]').onchange = (e) => { setAlerts(e.target.checked); drawAlertControls(box, "alerts"); };
  const chime = box.querySelector('[data-k="chime"]');
  chime.oninput = () => {
    const value = Number(chime.value);
    setChimeVolume(value);
    updateRange(chime, { value, min: 0, max: 100 });
  };
  const note = box.querySelector('[data-k="notify"]');
  if (note) note.onchange = async (e) => { await setNotify(e.target.checked); drawAlertControls(box, "notify"); };
  if (focus) box.querySelector(`[data-k="${focus}"]`)?.focus();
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
let statsRequest = null;
function loadStats() {
  if (statsRequest?.user === me) return statsRequest;
  const request = { user: me, promise: api("/api/stats/me") };
  statsRequest = request;
  request.promise.catch(() => { if (statsRequest === request) statsRequest = null; });
  return request;
}
async function renderStats() {
  const el = $("#stats-page");
  if (!me) {
    el.innerHTML = `<h2 class="page-title">Your stats</h2><p class="muted">Stats are for players with an account. <button class="link" type="button" id="stats-signin">Sign in</button></p>`;
    $("#stats-signin").onclick = () => openAuth("in");
    return;
  }
  el.innerHTML = `<h2 class="page-title">Your stats</h2><p class="muted">Loading…</p>`;
  const request = loadStats();
  try {
    const { stats, extras = {}, history = [] } = await request.promise;
    if (request !== statsRequest || !location.hash.startsWith("#stats")) return;
    const versus = stats.filter((r) => r.kind === "versus"), wins = versus.reduce((n, r) => n + r.wins, 0), vgames = versus.reduce((n, r) => n + r.played, 0);
    const lobbyGames = [...games.values()].filter((g) => g.party), played = new Set(history.map((h) => h.game));
    const unplayed = lobbyGames.filter((g) => !played.has(g.id)).map((g) => g.name).sort((x, y) => x.localeCompare(y));
    const boardLabel = (h) => { const g = games.get(h.game); return g?.boards?.length > 1 ? g.boards.find((x) => x.id === h.mode)?.label : null; };
    const playType = (h) => (h.kind === "solo" ? "solo" : h.bots ? "bots" : "multiplayer") + (h.kind === "coop" ? ", co-op" : "");
    const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
    // Format the score the game reported, including time for timed solo runs.
    const yourScore = (h) => {
      if (h.score == null) return "";
      if (h.kind === "solo" && h.unit === "seconds") return statValue({ format: "duration" }, h.score);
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
      ${resettable.map((r) => `<p class="stat-line">${esc(games.get(r.game)?.name ?? r.game)} ${esc(scoreOf(games.get(r.game), r.mode).label.toLowerCase())}: ${esc(statValue(scoreOf(games.get(r.game), r.mode), r.best))}</p>`).join("")}
      ${extraLines}
      <h3 class="board-title">History</h3>
      ${history.length ? `<div class="history-scroll"><table class="board history"><thead><tr><th scope="col">Game</th><th scope="col">Players</th><th scope="col">Winner</th><th scope="col">Your score</th><th scope="col">Your place</th><th scope="col">When</th></tr></thead>
      <tbody>${history.map((h) => { const [place, tone] = yourPlace(h), mode = boardLabel(h), type = playType(h); return `<tr><td>${esc(games.get(h.game)?.name ?? h.game)}${mode && mode.toLowerCase() !== type ? ` <span class="mode-tag">${esc(mode)}</span>` : ""} <span class="mode-tag">${esc(type)}</span></td><td>${esc(h.players.join(", ") || "Just you")}</td><td>${esc(winner(h))}</td><td>${esc(yourScore(h))}</td><td class="place ${tone}">${esc(place)}</td><td>${esc(new Date(h.at).toLocaleDateString(undefined, { month: "short", day: "numeric" }))}</td></tr>`; }).join("")}</tbody></table></div>`
      : `<p class="muted">No finished games yet. Every game you finish shows here, with bots or without.</p>`}`;
    $("#toggle-wins").onclick = () => { statsView.wins = !statsView.wins; renderStats(); };
    $("#toggle-unplayed").onclick = () => { statsView.unplayed = !statsView.unplayed; renderStats(); };
  } catch (err) { el.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
}

// Anyone in the lobby but the host can suggest the game they are looking at; nothing changes until they press it.
function suggestButton(g) {
  if (!me) return `<p class="pick-note">Sign in to suggest games to your host.</p>`;
  const mine = party.members.find((m) => m.pid === party.you)?.rec === g.id;
  return `<button class="btn small${mine ? "" : " primary"}" type="button" id="suggest" data-game="${mine ? "" : esc(g.id)}" aria-pressed="${mine}">${mine ? "Suggested ✓ (press to take back)" : "Suggest this game"}</button>${mine ? `<p class="pick-note">Everyone in the lobby sees your suggestion on this card until you suggest another game.</p>` : ""}`;
}

// ---------- game page (left column) ----------
let rankingRequest = null;
const rankingResets = new Set();
function loadRankings(game) {
  if (rankingRequest?.game === game && rankingRequest.user === me) return rankingRequest.promise;
  const request = { game, user: me, promise: api(`/api/leaderboard?game=${encodeURIComponent(game)}`) };
  rankingRequest = request;
  request.promise.catch(() => { if (rankingRequest === request) rankingRequest = null; });
  return request.promise;
}

async function renderDetail() {
  const el = $("#detail"), g = games.get(view);
  if (!g) { el.innerHTML = ""; return; }
  const host = party && party.you === party.host;
  const n = party ? party.members.filter((m) => m.online).length : 0;
  const picked = party?.game === g.id;
  let action = "";
  const f = party ? fit(g, n) : null;
  if (party) action = `${host || !g.party ? "" : suggestButton(g)}${f.note ? `<p class="fit-note${f.ok ? "" : " warn"}" role="status">${esc(f.note)}</p>` : ""}${g.party ? "" : `<a class="btn small" href="${esc(g.url)}" target="_blank" rel="noopener">Open its own table (new tab)</a>`}`;
  else if (!g.party) action = `<a class="btn" href="${esc(g.url)}" target="_blank" rel="noopener">Open its own table (new tab)</a><p class="pick-note">This game is not in lobbies yet.</p>`;
  else if (!party) action = `<p class="pick-note">${me ? "Start a lobby on the right to play this with friends." : "Sign in to host a lobby, or join one with a code."}</p>`;
  const tabs = g.boards ?? [{ id: "standard", label: "Rankings" }];
  if (!tabs.some((tab) => tab.id === boardTab)) boardTab = tabs[0].id;
  el.innerHTML = `<a class="back" href="#">← All games</a>
    <div class="detail-head"><div class="detail-art" style="background:${esc(g.bg)}"><img src="/art/${esc(g.shot ? `${g.shot}-960.jpg` : g.cover?.src ?? "")}" alt=""></div>
      <div><h2 class="name">${esc(g.name)}</h2><p class="tag">${esc(g.blurb)}</p><p class="kind">${esc(g.kind)} · ${esc(g.players)} players · ${esc(g.time)}</p>${action}</div></div>
    <div class="rankings-head"><h3 class="board-title">All-time rankings</h3>
      ${me ? `<button class="link small-link" type="button" id="reset-rankings"${rankingResets.has(g.id) ? " disabled" : ""}>Reset my stats</button>` : ""}
      ${tabs.length > 1 ? `<div class="mode-tabs" role="group" aria-label="${esc(g.name)} leaderboard modes">
        ${tabs.map((tab) => `<button class="btn small" type="button" data-board-tab="${esc(tab.id)}" aria-pressed="${tab.id === boardTab}" aria-controls="board">${esc(tab.label)}</button>`).join("")}</div>` : ""}</div><div id="board">${me ? "Loading…" : `<p class="muted">Rankings are for players with an account. <button class="link" type="button" id="board-signin">Sign in</button></p>`}</div>`;
  $("#board-signin")?.addEventListener("click", () => openAuth("in"));
  $("#reset-rankings")?.addEventListener("click", async (event) => {
    if (rankingResets.has(g.id) || !confirm(`Permanently reset your ${g.name} leaderboard stats? Your match history stays. Only matches started after the reset count toward your rankings.`)) return;
    rankingResets.add(g.id);
    event.currentTarget.disabled = true;
    try {
      await api("/api/stats/reset", { game: g.id, confirmed: true });
      if (rankingRequest?.game === g.id) rankingRequest = null;
      statsRequest = null;
      toast(`Your ${g.name} leaderboard stats were reset.`);
    } catch (err) { toast(err.message); }
    finally {
      rankingResets.delete(g.id);
      if (view === g.id) renderDetail();
    }
  });
  $("#suggest")?.addEventListener("click", (e) => send({ type: "recommend", game: e.currentTarget.dataset.game || null }));
  const board = el.querySelector("#board");
  const modeButtons = el.querySelectorAll("[data-board-tab]");
  let drawBoard;
  for (const button of modeButtons) button.onclick = () => {
    boardTab = button.dataset.boardTab;
    for (const tab of modeButtons) tab.setAttribute("aria-pressed", tab === button);
    drawBoard?.();
  };
  if (!me) return;
  try {
    const { rows, extras = {} } = await loadRankings(g.id);
    if (!board.isConnected) return;
    const statTable = g.stats && Object.keys(extras).length
      ? `<h3 class="board-title">Stats</h3><table class="board"><caption class="sr-only">${esc(g.name)} stats</caption><thead><tr><th scope="col">Player</th>${g.stats.map((s) => `<th scope="col">${esc(s.label)}</th>`).join("")}</tr></thead>
        <tbody>${Object.entries(extras).sort(([a], [b]) => a.localeCompare(b)).map(([name, v]) => `<tr${name === me.name ? ' class="me"' : ""}><td>${esc(name)}</td>${g.stats.map((s) => `<td>${esc(statValue(s, v[s.key]))}</td>`).join("")}</tr>`).join("")}</tbody></table>`
      : "";
    drawBoard = () => {
      const tab = tabs.find((tab) => tab.id === boardTab);
      const all = rows.filter((row) => row.mode === tab.id);
      const extra = tab === tabs[0] ? statTable : "";
      if (!all.length) {
        board.innerHTML = `<p class="muted">No ranked games yet.</p>${extra}`;
        return;
      }
      const { kind } = all[0], def = scoreOf(g, tab.id);
      const key = `${g.id}:${tab.id}`, sort = sorts[key];
      const value = { player: (r) => r.username.toLowerCase(), played: (r) => r.played, wins: (r) => r.wins, rate: (r) => r.wins / r.played, score: (r) => r.best };
      const list = sort ? [...all].sort((a, b) => {
        const x = value[sort.col](a), y = value[sort.col](b);
        if (x == null) return y == null ? 0 : 1;
        if (y == null) return -1;
        return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
      }) : all;
      const head = (col, label) => {
        const direction = sort?.col === col ? (sort.dir > 0 ? "ascending" : "descending") : "none";
        const first = col === "player" || (col === "score" && (def?.agg === "min" || def?.lowerIsBetter)) ? 1 : -1;
        return `<th scope="col" aria-sort="${direction}"><button type="button" class="sort" data-sort="${col}" data-first="${first}">${esc(label)}<span aria-hidden="true">${direction === "ascending" ? " ▲" : direction === "descending" ? " ▼" : ""}</span></button></th>`;
      };
      const cols = [["played", kind === "solo" ? "Runs" : "Played", (r) => r.played], ["wins", "Wins", (r) => r.wins], ["rate", "Win rate", (r) => pct(r.wins, r.played)]];
      if (kind === "coop") cols.push(["score", "Furthest", progress]);
      else if (def) cols.push(["score", def.label, (r) => statValue(def, r.best)]);
      const title = tabs.length > 1 ? `${g.name} ${tab.label} rankings` : `${g.name} rankings`;
      board.innerHTML = `<table class="board"><caption class="sr-only">${esc(title)}</caption><thead><tr><th scope="col">#</th>${head("player", "Player")}${cols.map(([c, label]) => head(c, label)).join("")}</tr></thead>
        <tbody>${list.map((r) => `<tr${r.username === me.name ? ' class="me"' : ""}><td>${r.place}</td><td>${esc(r.username)}</td>${cols.map(([, , cell]) => `<td>${esc(cell(r))}</td>`).join("")}</tr>`).join("")}</tbody></table>${extra}`;
      for (const button of board.querySelectorAll("[data-sort]")) button.onclick = () => {
        const { sort: col, first } = button.dataset;
        sorts[key] = { col, dir: sort?.col === col ? -sort.dir : Number(first) };
        drawBoard();
        board.querySelector(`[data-sort="${col}"]`)?.focus();
      };
    };
    drawBoard();
  } catch (err) { board.textContent = err.message; }
}

// ---------- lobby (right column) ----------
const MAX_LOBBY_RETRIES = 6;
const saved = () => { try { return JSON.parse(sessionStorage.getItem("party-seat")); } catch { return null; } };
async function joinParty(code, name, token, { listed = false } = {}) {
  seat = await api(`/api/party/${code}/join`, { name, token, ...(listed ? { listed: true } : {}) });
  sessionStorage.setItem("party-seat", JSON.stringify(seat));
  connect();
}
// The small pill at the top of the page: "Reconnecting…" while the lobby socket is down, "Back online" when it returns.
function pill(text, ms) {
  const el = $("#net-pill");
  el.textContent = text; el.hidden = !text;
  clearTimeout(pill.timer);
  if (ms) pill.timer = setTimeout(() => (el.hidden = true), ms);
}
function connect() {
  syncOpenLobbies();
  ws?.close();
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/party/${seat.code}/socket?token=${encodeURIComponent(seat.token)}`));
  const ping = setInterval(() => sock.readyState === 1 && sock.send("ping"), 20000);
  sock.onmessage = (e) => {
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") {
      if (retries) pill("Back online", 2500);
      retries = 0;
      const before = party;
      party = m.state;
      noticeChanges(before, party);
      renderAll();
    }
    else if (m.type === "status") { if (party?.match) { party.match.status = m.chips; drawLiveLine(); } }
    else if (m.type === "error") toast(m.message);
    else if (m.type === "closed") { toast("The lobby closed: its host left and nobody else with an account was connected."); leaveParty(); }
  };
  sock.onclose = (e) => {
    clearInterval(ping);
    if (ws !== sock) return;
    if (e.code >= 4001 && e.code <= 4003) { toast(e.reason || "You left the lobby."); return leaveParty(); }
    if (retries >= MAX_LOBBY_RETRIES) {
      pill("Lobby connection lost. ");
      const button = Object.assign(document.createElement("button"), { type: "button", className: "link", textContent: "Reconnect" });
      button.onclick = () => { retries = 1; pill("Reconnecting…"); reconnect(); };
      $("#net-pill").append(button);
      return;
    }
    pill("Reconnecting…");
    setTimeout(() => ws === sock && seat && reconnect(), backoff(retries++));
  };
}
// Check the seat once after losing the socket. The resume route cannot create a lobby member.
async function reconnect() {
  const mine = seat;
  if (retries === 1) {
    const result = await fetch(`/api/party/${mine.code}/resume`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: mine.token }) }).catch(() => null);
    if (seat !== mine) return;
    if (result?.status === 404 || result?.status === 403) { toast("That lobby or seat has closed."); return leaveParty(); }
  }
  connect();
}
function send(msg) { if (ws?.readyState === 1) ws.send(JSON.stringify(msg)); }
function leaveParty() {
  const sock = ws; ws = null; sock?.close();
  party = null; seat = null; tableSrc = ""; steppedOut = false; retries = 0; sessionStorage.removeItem("party-seat");
  pill("");
  renderAll();
}

// What changed between two lobby states that the player should hear about: a toast when they can see the page, and an
// alert (alerts.js) when the tab is in the background.
function noticeChanges(before, now) {
  const lastResultAt = before?.tonight?.games.at(-1)?.at ?? 0;
  const results = now.tonight?.games.filter((row) => row.at > lastResultAt) ?? [];
  if (results.length) statsRequest = null;
  if (rankingRequest && results.some((row) => row.game === rankingRequest.game && !row.bots)) rankingRequest = null;
  if (!before) return;
  const was = before.match, m = now.match, name = (pid) => now.members.find((x) => x.pid === pid)?.name;
  if (m?.ticket && m.ticket !== was?.ticket) { steppedOut = false; alertUser("Your game is starting"); }
  if (m?.vote && !was?.vote && m.vote.mine === null) {
    alertUser("Vote to leave the game");
    if (steppedOut) toast("Your table is voting on leaving the game. Return to the game to vote.");
  }
  if (m?.over && was && !was.over) alertUser(now.you === now.host ? "Game over" : "Game over. Rematch?");
  if (now.you === now.host && (m?.rematch?.votes ?? 0) > (was?.rematch?.votes ?? 0)) alertUser("Rematch vote");
  if (before.host !== now.host) {
    toast(now.host === now.you ? "You're the host of this lobby now." : `${name(now.host) ?? "Someone else"} is the host of this lobby now.`, 6000);
    if (now.host === now.you) alertUser("You're the host now");
  }
}

const inviteLink = () => `${location.origin}/?party=${party.code}`;
async function copyInvite() {
  try { await navigator.clipboard.writeText(inviteLink()); return true; } catch { prompt("Copy this invite link", inviteLink()); return false; }
}

// After a game ends: the host can start the same game again or bring everyone back; everyone else votes for a rematch.
// Shown in the banner (cls "bn"), where the host's Back to lobby is the last row of the Settings menu instead, and, for
// anyone who isn't at the table, in the lobby column (cls "btn small").
function afterGame(g, m, cls) {
  const r = m.rematch ?? { votes: 0, mine: false };
  if (party.you !== party.host) return `<button class="${cls}${r.mine ? "" : " primary"}" type="button" data-act="rematch" data-k="rematch" aria-pressed="${r.mine}" title="${r.mine ? "Take back your rematch vote" : "Tell the host you want to play again"}">${r.mine ? "Rematch ✓" : "Rematch?"}</button><span class="bn-note">${r.votes ? `${r.votes} vote${r.votes === 1 ? "" : "s"} for a rematch. ` : ""}The host decides.</span>`;
  const f = fit(g, connected()), others = party.members.filter((x) => x.online && x.pid !== party.host).length;
  const sub = f.ok ? (r.votes ? `${r.votes} of ${others} want a rematch` : others ? "No rematch votes yet" : "") : f.note;
  return `<span class="again"><button class="${cls} primary" type="button" data-act="again" data-k="again" ${f.ok ? "" : "disabled"} title="${esc(f.ok ? `Start ${g.name} again with everyone in the lobby` : f.note)}">Play again</button><small class="again-sub${f.ok ? "" : " warn"}">${esc(sub)}</small></span>${cls === "bn" ? "" : `<button class="${cls}" type="button" data-act="lobby" data-k="lobby">Back to lobby</button>`}`;
}
function wireAfterGame(el) {
  el.querySelector('[data-act="again"]')?.addEventListener("click", () => send({ type: "rematch" }));
  el.querySelector('[data-act="lobby"]')?.addEventListener("click", () => send({ type: "lobby" }));
  el.querySelector('[data-act="rematch"]')?.addEventListener("click", (e) => send({ type: "rematch-vote", yes: e.currentTarget.getAttribute("aria-pressed") !== "true" }));
}

// What someone in the lobby reads about a game they aren't looking at: a spectator, or a player who stepped out.
function watching(m) {
  const name = games.get(m.game)?.name ?? "A game";
  if (m.over) return m.playing ? "" : `<p class="muted">${esc(name)} has finished.</p>`;
  if (m.playing) return `<p class="live-line" id="live-line"></p><p class="muted">Your table keeps going while you're here.</p>`;
  if (m.open) return `<p class="muted">${m.full ? `The host is setting up ${esc(name)} and its table is full. You're watching from the lobby and will join the next game.` : `Taking you to the ${esc(name)} table…`}</p>`;
  return `<p class="live-line" id="live-line"></p><p class="muted">You're watching from the lobby and will join the next game.</p>`;
}
function drawLiveLine() {
  const el = $("#live-line"), m = party?.match;
  if (el && m) el.textContent = statusLine(games.get(m.game)?.name ?? "A game", m.playing ? barStatus : m.status, m.at);
}
setInterval(drawLiveLine, 20000);

// Tonight's scoreboard, under the lobby box: wins per person, then each game played, newest first.
function tonightPanel(t) {
  if (!t?.games.length) return "";
  return `<div class="panel tonight"><div class="panel-row"><h2 class="panel-title">Tonight</h2><span class="muted">${games1(t.games.length)} played</span></div>
    ${t.tally.length ? `<ol class="tally" aria-label="Wins tonight">${t.tally.map((x) => `<li>${esc(x.name)} <b>${x.wins}</b></li>`).join("")}</ol>` : `<p class="muted">No wins yet.</p>`}
    <ul class="tonight-games" aria-label="Games played tonight">${[...t.games].reverse().map((r) => `<li><span>${esc(games.get(r.game)?.name ?? r.game)}</span><span class="muted">${r.bots ? "with bots, no points" : r.winners.length ? `${esc(r.winners.join(", "))} won` : "no winner"}</span></li>`).join("")}</ul></div>`;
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
  const away = !!p.match && (!p.match.playing || steppedOut), mg = games.get(p.match?.game);
  // Whoever the lobby would pass to if the host left now, and the host the running table was built with.
  const heir = p.members.find((m) => m.pid !== p.host && m.account && m.online);
  const tableHost = p.match && !p.match.over && p.match.tableHost !== p.host ? p.members.find((m) => m.pid === p.match.tableHost)?.name ?? "The last host" : null;
  const nudge = !me && p.tonight?.mine.played && !nudgeOff;
  el.innerHTML = `<div class="panel"><div class="panel-row"><h2 class="panel-title">Lobby <span class="code">${esc(p.code)}</span></h2><button class="btn small" id="copy" type="button">Copy invite</button></div>
    ${nudge ? `<div class="nudge" role="status"><p><b>${p.tonight.mine.won ? "Create an account to keep wins like this one." : "Create an account to keep games like this one."}</b> Guests' results aren't saved. You keep your place in this lobby.</p><div class="nudge-actions"><button class="btn small primary" id="nudge-up" type="button">Create account</button><button class="btn small quiet" id="nudge-x" type="button">Not now</button></div></div>` : ""}
    <ul class="members">${p.members.map((m) => `<li><span class="dot ${m.online ? "on" : ""}" title="${m.online ? "Connected" : "Away"}"></span><span class="who">${esc(m.name)}${m.pid === p.you ? " (you)" : ""}${m.rec && games.has(m.rec) ? (host ? `<button class="rec" type="button" data-rec="${esc(m.rec)}" title="Pick ${esc(games.get(m.rec).name)}">suggests ${esc(games.get(m.rec).name)}</button>` : `<span class="rec">suggests ${esc(games.get(m.rec).name)}</span>`) : ""}</span>${m.pid === p.host ? '<span class="badge">Host</span>' : m.account ? "" : '<span class="badge quiet">Guest</span>'}${friendButton(m, p)}${host && m.pid !== p.host && m.account && m.online ? `<button class="add-friend" type="button" data-make-host="${esc(m.pid)}" data-name="${esc(m.name)}" title="Hand this lobby to ${esc(m.name)}">Make host</button>` : ""}${host && m.pid !== p.host ? `<button class="x" data-kick="${esc(m.pid)}" aria-label="Remove ${esc(m.name)}">×</button>` : ""}</li>`).join("")}</ul>
    ${tableHost ? `<p class="muted">${esc(tableHost)} still hosts the game table until the next game. The lobby's host picks and starts what comes after.</p>` : ""}
    ${lobbyFriends(p, !!f && !f.ok && /Invite \d+ more/.test(f.note))}
    ${host && !(p.match && !p.match.over) ? `<div class="bots-row"><span>Bots</span><button class="btn small" type="button" data-bots="-1" ${p.bots ? "" : "disabled"} aria-label="Remove a bot">−</button><b>${p.bots ?? 0}</b><button class="btn small" type="button" data-bots="1" aria-label="Add a bot">+</button><span class="seg" role="group" aria-label="Bot level">${["normal", "hard"].map((l) => `<button type="button" data-bot-level="${l}" aria-pressed="${(p.botLevel ?? "normal") === l}">${l === "hard" ? "Hard" : "Normal"}</button>`).join("")}</span></div>` : p.bots ? `<p class="muted">${p.bots} ${p.botLevel === "hard" ? "hard " : ""}bot${p.bots > 1 ? "s" : ""} in this lobby</p>` : ""}
    <label class="playable-row"><input type="checkbox" id="playable" ${p.playable ? "checked" : ""}> <span>Playable games only <small>(for everyone here)</small></span></label>${p.playable ? `<p class="muted playable-count" role="status">${playableCount(online)} game${playableCount(online) === 1 ? " fits" : "s fit"} this lobby</p>` : ""}
    ${g ? `<a class="chosen" href="#game/${esc(g.id)}" title="Open ${esc(g.name)}: rankings"><div class="chosen-art" style="background:${esc(g.bg)}"><img src="/art/${esc(g.shot ? `${g.shot}-640.jpg` : g.cover?.src ?? "")}" alt=""></div><div><b>${esc(g.name)}</b><span>${esc(g.players)} players</span>${g.setup ? `<span class="chosen-note">Settings are chosen together at the table</span>` : ""}</div></a>` : `<div class="chosen"><p class="muted">${host ? "Click a game on the left to pick it." : "Waiting for the host to pick a game."}</p></div>`}
    ${away ? watching(p.match) : ""}
    ${away && p.match.over && mg ? `<div class="after-game">${afterGame(mg, p.match, "btn small")}</div>` : ""}
    ${p.match?.playing ? `<button class="btn primary block" id="rejoin" type="button">Return to the game</button>` : host ? `<button class="btn primary block" id="start" type="button" ${canStart ? "" : "disabled"}>${g?.setup ? `Set up ${esc(g.name)}` : `Start${g ? ` ${esc(g.name)}` : ""}`}</button>${g?.setup && f?.ok ? `<p class="pick-note">Everyone joins the table, where everyone sees ${esc(g.name)}${String.fromCharCode(39)}s settings and you choose them and press its Start. Anyone who joins the lobby before then gets a seat while there's room.</p>` : ""}${f?.note ? `<p class="fit-note${f.ok ? "" : " warn"}" role="status">${esc(f.note)}</p>` : ""}` : ""}
    <button class="btn quiet block" id="leave" type="button">${host && !heir ? "Close lobby" : "Leave lobby"}</button></div>${tonightPanel(p.tonight)}`;
  drawLiveLine();
  $("#copy").onclick = async () => { if (await copyInvite()) toast("Invite link copied."); };
  $("#nudge-up")?.addEventListener("click", () => openAuth("up"));
  $("#nudge-x")?.addEventListener("click", () => { nudgeOff = true; renderLobby(); });
  $("#start")?.addEventListener("click", () => send({ type: "start" }));
  for (const b of el.querySelectorAll("[data-bots]")) b.onclick = () => send({ type: "bots", n: (p.bots ?? 0) + Number(b.dataset.bots) });
  for (const b of el.querySelectorAll("[data-bot-level]")) b.onclick = () => send({ type: "bots", n: p.bots ?? 0, level: b.dataset.botLevel });
  $("#playable").onchange = (e) => send({ type: "playable", on: e.target.checked });
  $("#rejoin")?.addEventListener("click", () => { steppedOut = false; renderAll(); });
  $("#leave").onclick = () => {
    if (host && !confirm(heir ? `Leave the lobby? ${heir.name} becomes the host.` : "Close the lobby for everyone? Nobody else connected has an account to host it.")) return;
    send({ type: "leave" });
    leaveParty();
  };
  for (const b of el.querySelectorAll("[data-kick]")) b.onclick = () => send({ type: "kick", pid: b.dataset.kick });
  for (const b of el.querySelectorAll("[data-make-host]")) b.onclick = () => { if (confirm(`Make ${b.dataset.name} the host? They will pick and start the games from now on.`)) send({ type: "transfer", pid: b.dataset.makeHost }); };
  wireAfterGame(el);
  wireFriendButtons(el);
  for (const b of el.querySelectorAll("[data-rec]")) b.onclick = () => { if (!p.match) send({ type: "pick", game: b.dataset.rec }); };
}

// ---------- play view ----------
// A seated player sees the table unless they stepped out to the hub; the iframe stays loaded behind the shelf, so the
// game keeps running and "Return to the game" brings it straight back.
function renderPlay() {
  const m = party?.match, seated = !!(m?.playing && m.ticket);
  if (!seated) steppedOut = false;
  const playing = seated && !steppedOut;
  $("#play").hidden = !playing;
  document.querySelector(".wrap").hidden = playing;
  document.documentElement.classList.toggle("in-game", playing);
  if (!playing) {
    menuOpen = false; $("#bn-menu").hidden = true;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    $("#banner").removeAttribute("style");
    if (!seated) {
      tableSrc = ""; barItems = []; barStatus = [];
      if ($("#table").getAttribute("src") !== "about:blank") $("#table").src = "about:blank";
    }
    return;
  }
  const g = games.get(m.game), src = `${origins[m.game]}/?ticket=${encodeURIComponent(m.ticket)}`;
  if (tableSrc !== src) { tableSrc = src; barItems = []; barStatus = []; statusMine = "[]"; $("#play-msg").hidden = true; $("#table").src = src; }
  renderBanner(g, m);
}
function stepOut() {
  steppedOut = true;
  if (recall("hub-stepout-warned") !== "1") {
    remember("hub-stepout-warned", "1");
    toast("Your table keeps going while you're away, so real-time games won't wait. Press Return to the game in the lobby to go back.", 9000);
  }
  renderAll();
  scrollTo({ top: 0 });
  $("#rejoin")?.focus();
}

// The banner wears the game's own theme colour (games.json "theme"), with light or dark ink picked for contrast. The
// overrides live on #banner and its Settings menu only, and renderPlay drops them when the table closes, so the lobby
// keeps the hub's colours.
function bannerTheme(hex) {
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = hex.slice(1).match(/../g).map((h) => lin(parseInt(h, 16) / 255));
  const dark = 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.4, ink = dark ? "#fff" : "#1d1a16", tint = dark ? "255,255,255" : "0,0,0";
  return `--card:${hex};--ink:${ink};--paper:${hex};--muted:rgba(${tint},.68);--line:rgba(${tint},.22);--mat:rgba(${tint},.12);background:${hex};color:${ink}`;
}

const COPY_ICON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.6"/><path d="M10.5 5.500V4A1.500 1.500 0 0 0 9 2.500H4A1.500 1.500 0 0 0 2.500 4v5A1.500 1.500 0 0 0 4 10.500h1.500"/></svg>';
const GEAR_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M19.400 15a1.650 1.650 0 0 0 .330 1.820l.060.060a2 2 0 1 1-2.830 2.830l-.060-.060a1.650 1.650 0 0 0-1.820-.330 1.650 1.650 0 0 0-1 1.510V21a2 2 0 1 1-4 0v-.090a1.650 1.650 0 0 0-1.080-1.510 1.650 1.650 0 0 0-1.820.330l-.060.060a2 2 0 1 1-2.830-2.830l.060-.060a1.650 1.650 0 0 0 .330-1.820 1.650 1.650 0 0 0-1.510-1H3a2 2 0 1 1 0-4h.090a1.650 1.650 0 0 0 1.510-1.080 1.650 1.650 0 0 0-.330-1.820l-.060-.060a2 2 0 1 1 2.830-2.830l.060.060a1.650 1.650 0 0 0 1.820.330h.080a1.650 1.650 0 0 0 1-1.510V3a2 2 0 1 1 4 0v.090a1.650 1.650 0 0 0 1 1.510 1.650 1.650 0 0 0 1.820-.330l.060-.060a2 2 0 1 1 2.830 2.830l-.060.060a1.650 1.650 0 0 0-.330 1.820v.080a1.650 1.650 0 0 0 1.510 1H21a2 2 0 1 1 0 4h-.090a1.650 1.650 0 0 0-1.510 1z"/></svg>';

// Left to right: the hub logo, the game and lobby, the game's status chips, who is playing, Hub (and the leave vote or
// Play again when there is one), then the three standard buttons: copy the lobby code, rules, and Settings (always
// rightmost). Back to lobby is the last row of the Settings menu.
function renderBanner(g, m) {
  const p = party, v = m.vote, banner = $("#banner"), groups = groupItems(barItems);
  const focus = banner.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  const theme = /^#[0-9a-f]{6}$/i.test(g.theme ?? "") ? bannerTheme(g.theme) : "";
  for (const el of [banner, $("#bn-menu")]) { if (theme) el.setAttribute("style", theme); else el.removeAttribute("style"); }
  let lobby = "";
  if (m.over) lobby = afterGame(g, m, "bn");
  else if (v) lobby = `<span class="bn-vote" role="status">Leave this game? ${v.yes} of ${v.need} needed</span>${v.mine === null ? `<button class="bn primary" data-vote="1" data-k="vote1" type="button">Leave</button><button class="bn" data-vote="0" data-k="vote0" type="button">Stay</button>` : `<span class="bn-note">You voted ${v.mine ? "leave" : "stay"}</span>`}`;
  const copied = Date.now() < copiedUntil;
  banner.innerHTML = `<button class="bn-home" id="bn-home" data-k="home" type="button" aria-label="Go to the hub. The game keeps running." title="Go to the hub. The game keeps running."><img src="/favicon.svg" alt="" width="26" height="26"></button>
    <div class="bn-title"><b>${esc(g.name)}</b><span>Lobby ${esc(p.code)}</span></div>
    <div class="bn-status">${barStatus.map((s) => `<span class="bn-chip">${esc(s)}</span>`).join("")}</div>
    <ul class="bn-people" aria-label="Players">${p.members.filter((x) => m.roster.includes(x.pid)).map((x) => `<li title="${esc(x.name)}${x.online ? "" : " (away)"}" class="${x.online ? "" : "away"}">${esc(x.name[0].toUpperCase())}</li>`).join("")}</ul>
    <div class="bn-lobby"><button class="bn" id="bn-hub" data-k="hub" type="button" title="See the shelf, lobby and stats. The game keeps running.">Hub</button>${lobby}</div>
    <div class="bn-tools">
      <button class="bn bn-code" id="bn-copy" data-k="copy" type="button" aria-label="Copy the invite link for lobby ${esc(p.code)}" title="Copy the invite link">${COPY_ICON}<span aria-live="polite">${copied ? "Copied" : esc(p.code)}</span></button>
      <button class="bn bn-icon" id="bn-rules" data-k="rules" type="button" ${groups.rules ? `aria-label="${esc(groups.rules.label)}" title="${esc(groups.rules.label)}"` : `aria-label="Rules (this game has no rules button)" aria-disabled="true" title="This game has no rules button"`}>?</button>
      <button class="bn bn-icon" id="bn-gear" data-k="gear" type="button" aria-label="Settings" title="Settings: sound, music, theme, fullscreen, alerts and the way back to the lobby" aria-haspopup="dialog" aria-expanded="${menuOpen}" aria-controls="bn-menu">${GEAR_ICON}</button>
    </div>`;
  wireAfterGame(banner);
  $("#bn-home").onclick = $("#bn-hub").onclick = stepOut;
  for (const b of banner.querySelectorAll("[data-vote]")) b.onclick = () => send({ type: "vote", yes: b.dataset.vote === "1" });
  $("#bn-copy").onclick = async () => {
    if (!(await copyInvite())) return;
    copiedUntil = Date.now() + 1600;
    redrawBanner();
    setTimeout(redrawBanner, 1650);
  };
  $("#bn-rules").onclick = () => { if (groups.rules) clickItem(groups.rules); };
  $("#bn-gear").onclick = () => toggleMenu();
  if (focus) banner.querySelector(`[data-k="${focus}"]`)?.focus();
  renderMenu(groups, m);
}
function redrawBanner() {
  const m = party?.match;
  if (m?.playing && m.ticket && !steppedOut) renderBanner(games.get(m.game), m);
}
// The game's frame finds a control by its position and label. A top-bar button is pressed; a declared setting is set.
const post = (msg) => $("#table").contentWindow.postMessage({ source: "party-banner", ...msg }, origins[party.match.game]);
const clickItem = (it) => post({ type: "click", i: it.i, label: it.label });
const setItem = (it, value) => post({ type: "set", i: it.i, label: it.label, value });

// The way back to the lobby, the last row of the Settings menu: a vote while the game runs (its tally and the Leave and
// Stay buttons show in the banner), the host's own button once the game is over.
function exitRow(m) {
  if (m.over) return party.you === party.host ? { label: "Back to lobby", note: "Brings everyone back to the lobby.", act: () => send({ type: "lobby" }) } : { label: "Back to lobby", note: "The host brings everyone back." };
  if (m.vote) return { label: "Back to lobby", note: `The table is voting: ${m.vote.yes} of ${m.vote.need} needed.` };
  return { label: "Back to lobby…", note: "Asks the table to vote on stopping this game.", act: () => { if (confirm("Start a vote to leave this game? It ends if most connected players agree, and it will not count toward anyone's stats.")) send({ type: "propose-exit" }); } };
}

// One of the game's settings, drawn by the hub: a switch, a slider, a choice (buttons or a dropdown), or a button.
function menuControl(it) {
  const k = `data-k="i${it.i}" data-item="${it.i}"${it.disabled ? " disabled" : ""}`, label = esc(it.label);
  if (it.kind === "toggle") return `<button class="menu-row" type="button" role="switch" ${k} aria-checked="${!!it.value}">${label}<span class="switch" aria-hidden="true"></span></button>`;
  if (it.kind === "range") return `<label class="menu-line"><span>${label}</span><span class="menu-range"><input type="range" ${k} min="${esc(it.min)}" max="${esc(it.max)}" step="${esc(it.step)}" value="${esc(it.value)}" aria-valuetext="${percent(it)}" style="--range-fill:${percent(it)}"><output aria-hidden="true">${percent(it)}</output></span></label>`;
  if (it.kind !== "choice") return `<button class="menu-row" type="button" ${k}>${label}${it.value && it.value.toLowerCase() !== it.label.toLowerCase() ? `<span class="menu-val">${esc(it.value)}</span>` : ""}</button>`;
  if (!segmented(it.options)) return `<label class="menu-line"><span>${label}</span><select ${k}>${it.options.map((o) => `<option value="${esc(o.value)}" ${o.value === it.value ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select></label>`;
  return `<div class="menu-line"><span>${label}</span><span class="seg" role="group" aria-label="${label}">${it.options.map((o) => `<button type="button" data-k="i${it.i}-${esc(o.value)}" data-item="${it.i}" data-value="${esc(o.value)}" aria-pressed="${o.value === it.value}"${it.disabled ? " disabled" : ""}>${esc(o.label)}</button>`).join("")}</span></div>`;
}
// The game reports each change back. Its controls are updated where they stand, so a slider being dragged stays in hand.
function syncControls(menu) {
  for (const it of menuItems) for (const el of menu.querySelectorAll(`[data-item="${it.i}"]`)) {
    if (it.kind === "toggle") el.setAttribute("aria-checked", !!it.value);
    else if (it.kind === "range" && !draggingRanges.has(el)) updateRange(el, it);
    else if (el.tagName === "SELECT") el.value = it.value;
    else if (it.kind === "choice") el.setAttribute("aria-pressed", el.dataset.value === it.value);
  }
}

// The Settings menu under the gear: one flat list. The game's own settings are drawn here by the hub, under Sound,
// Music, Theme and Game, with the hub's light and dark, fullscreen and alerts; Back to lobby is the last row. It is
// drawn outside the banner so it still opens in fullscreen, where the banner is hidden.
const draggingRanges = new WeakSet();
function updateRange(el, item) {
  el.value = item.value;
  const reading = percent(item);
  el.setAttribute("aria-valuetext", reading);
  el.style.setProperty("--range-fill", reading);
  el.nextElementSibling.textContent = reading;
}
let menuItems = [], menuShape = "";
function renderMenu(groups = groupItems(barItems), m = party.match) {
  const menu = $("#bn-menu"), fs = !!document.fullscreenElement;
  $("#fs-gear").hidden = !fs;
  $("#fs-gear").setAttribute("aria-expanded", String(menuOpen));
  menu.hidden = !menuOpen;
  if (!menuOpen) { menuShape = ""; return; }
  const focus = menu.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  const dark = document.documentElement.dataset.mode === "dark", exit = exitRow(m);
  menuItems = [groups.sound, groups.music, groups.theme, groups.game].flat();
  const shape = JSON.stringify([fs, dark, exit.label, exit.note, !exit.act, menuItems.map(({ value, ...rest }) => (rest.kind === "action" ? { value, ...rest } : rest))]);
  // renderBanner has just rewritten the menu's style (the game's colours), so its place is set again on every draw.
  menu.style.setProperty("--menu-top", `${$("#banner").offsetHeight + 6}px`);
  if (shape === menuShape) syncControls(menu);
  else {
    menuShape = shape;
    const section = (title, body) => (body ? `<section><h3>${title}</h3>${body}</section>` : "");
    const controls = (list) => list.map(menuControl).join("");
    menu.innerHTML = `<div class="menu-head"><h2>Settings</h2><button class="x" type="button" data-k="close" id="bn-menu-close" aria-label="Close settings">×</button></div>
      ${section("Sound", controls(groups.sound))}
      ${section("Music", controls(groups.music))}
      ${section("Theme", `${controls(groups.theme)}<div class="menu-line"><span>Hub pages</span><span class="seg" role="group" aria-label="Hub theme"><button type="button" data-k="light" data-hub-mode="light" aria-pressed="${!dark}">Light</button><button type="button" data-k="dark" data-hub-mode="dark" aria-pressed="${dark}">Dark</button></span></div>`)}
      ${section("Display", `<button class="menu-row" type="button" role="switch" data-k="fs" id="bn-fs" aria-checked="${fs}" title="Hides the browser's bars and this banner. Esc brings them back.">Fullscreen<span class="switch" aria-hidden="true"></span></button>`)}
      ${section("Alerts", `<div id="bn-alerts"></div>`)}
      ${section("Game", controls(groups.game))}
      <div class="menu-exit"><button class="menu-row" type="button" data-k="exit" id="bn-exit" ${exit.act ? "" : "disabled"}>${exit.label}</button><small>${esc(exit.note)}</small></div>`;
    $("#bn-menu-close").onclick = () => toggleMenu(false);
    const item = (el) => menuItems.find((it) => it.i === Number(el.dataset.item));
    for (const el of menu.querySelectorAll("[data-item]")) {
      const it = item(el);
      if (it.kind === "range") {
        el.onpointerdown = () => draggingRanges.add(el);
        el.onpointerup = el.onpointercancel = el.onblur = () => draggingRanges.delete(el);
        el.oninput = () => {
          const value = Number(el.value);
          updateRange(el, { ...it, value });
          setItem(it, value);
        };
      }
      else if (el.tagName === "SELECT") el.onchange = () => setItem(it, el.value);
      else if (it.kind === "choice") el.onclick = () => setItem(it, el.dataset.value);
      // A switch reads its state at the click, since the game may have changed it since the menu was drawn.
      else if (it.kind === "toggle" && it.group !== undefined) el.onclick = () => setItem(it, !item(el).value);
      else el.onclick = () => clickItem(it);
    }
    for (const b of menu.querySelectorAll("[data-hub-mode]")) b.onclick = () => { if ((b.dataset.hubMode === "dark") !== dark) $("#mode").click(); renderMenu(); };
    drawAlertControls($("#bn-alerts"));
    $("#bn-fs").onclick = toggleFullscreen;
    $("#bn-exit").onclick = () => { toggleMenu(false); exit.act(); };
  }
  if (focus) menu.querySelector(`[data-k="${focus}"]`)?.focus();
}
function toggleMenu(open = !menuOpen) {
  menuOpen = open;
  redrawBanner();
  if (open) { post({ type: "sync" }); $("#bn-menu").querySelector("#bn-menu-close")?.focus(); }
  else (document.fullscreenElement ? $("#fs-gear") : $("#bn-gear"))?.focus();
}
// One click hides the browser's bars and the banner (party.css hides it while #play is fullscreen).
async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $("#play").requestFullscreen();
  } catch { toast("This browser wouldn't go fullscreen."); }
}
document.addEventListener("fullscreenchange", redrawBanner);
$("#fs-gear").onclick = () => toggleMenu();
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && menuOpen) { e.preventDefault(); toggleMenu(false); } });
document.addEventListener("pointerdown", (e) => { if (menuOpen && !e.target.closest("#bn-menu, #bn-gear, #fs-gear")) { menuOpen = false; redrawBanner(); } });
// A click on the table lands in the game's frame, which this page only sees as losing focus.
addEventListener("blur", () => setTimeout(() => { if (menuOpen && document.activeElement === $("#table")) { menuOpen = false; redrawBanner(); } }));

// Players at the table pass the game's status chips to the lobby for the people waiting there. The lobby takes one
// update every ten seconds, so a change inside that window is sent when it ends.
// Each player sends only when their own chips change, so two players whose chips differ don't take turns forever.
let statusTimer = null, statusSent = 0, statusMine = "";
function relayStatus() {
  clearTimeout(statusTimer);
  const m = party?.match, chips = JSON.stringify(barStatus);
  if (!m?.playing || m.over || chips === statusMine) return;
  const wait = statusSent + 10500 - Date.now();
  if (wait > 0) { statusTimer = setTimeout(relayStatus, wait); return; }
  statusSent = Date.now(); statusMine = chips;
  send({ type: "status", chips: barStatus });
}

addEventListener("message", (e) => {
  const m = party?.match;
  if (!m || e.origin !== origins[m.game] || e.data?.source !== "party-game") return;
  if (e.data.type === "bar") { barItems = e.data.items; barStatus = e.data.status ?? []; redrawBanner(); drawLiveLine(); relayStatus(); }
  if (e.data.type === "error") { $("#play-msg").textContent = e.data.message; $("#play-msg").hidden = false; }
});

// ---------- wiring ----------
// With bots in the lobby, games that can't seat bots are greyed out on the shelf. With "Playable games only" on, every
// game this lobby couldn't start right now (too many or too few people for it, counting bots, or no bots when the
// lobby has some) is hidden instead.
const connected = () => party?.members.filter((m) => m.online).length ?? 0;
const playableCount = (n) => [...games.values()].filter((g) => fit(g, n).ok).length;
// A game someone in the lobby suggested wears a small badge on its card, for everyone in the lobby.
function markBotGames() {
  const on = !!party?.bots, hide = !!party?.playable, n = connected();
  for (const el of document.querySelectorAll("#grid .game")) {
    const off = on && !el.hasAttribute("data-bots"), g = games.get(el.dataset.id);
    el.classList.toggle("nobots", off);
    el.classList.toggle("unplayable", hide && !(g && fit(g, n).ok));
    el.title = off ? "Bots aren't supported for this game." : "";
    const by = party?.members.filter((m) => m.rec === el.dataset.id).map((m) => m.name) ?? [];
    let badge = el.querySelector(".suggest-badge");
    if (!by.length) { badge?.remove(); continue; }
    badge ??= el.querySelector(".frame").appendChild(Object.assign(document.createElement("span"), { className: "suggest-badge" }));
    badge.innerHTML = `${SUGGEST_ICON}${by.length > 1 ? `<b>${by.length}</b>` : ""}`;
    badge.title = `Suggested by ${by.join(", ")}`;
    badge.setAttribute("aria-label", badge.title);
  }
}
const SUGGEST_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-4 12.7V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.3A7 7 0 0 0 12 2zm-3 18h6v1a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1z"/></svg>';

function renderAll() {
  markBotGames();
  renderAccount();
  renderSettings();
  renderLobby();
  syncOpenLobbies();
  renderPlay();
  if (view) renderDetail();
  if (location.hash === "#stats") renderStats();
  if (location.hash === "#admin") renderAdmin();
  refreshFriends();
}

addEventListener("hub:view", (e) => {
  if (view !== e.detail.game) {
    boardTab = "rankings";
    rankingRequest = null;
  }
  view = e.detail.game;
  if (e.detail.route !== "admin") adminPlayer = null;
  renderAccount();
  renderSettings();
  if (e.detail.route === "stats") {
    statsRequest = null;
    renderStats();
  }
  if (e.detail.route === "admin") renderAdmin();
  if (["stats", "friends", "admin", "settings"].includes(e.detail.route)) scrollTo({ top: 0 });
  if (view && party && party.you === party.host && games.has(view) && party.game !== view && !party.match) {
    if (party.bots && !games.get(view).bots) toast("Bots aren't supported for this game.");
    else send({ type: "pick", game: view });
  }
  if (view && !me && games.has(view)) toast("Sign in to view rankings.");
  renderDetail();
  if (view) scrollTo({ top: 0 });
});

const syncOpenLobbies = openLobbyPanel({
  owner: () => !party && !seat && me ? (me.id ?? me.username) : null,
  load: () => api("/api/parties/open"),
  join: (code) => joinParty(code, null, null, { listed: true }),
  gameName: (id) => games.get(id)?.name,
  showError: (error) => toast(error.message),
});

initFriends({ me: () => me, party: () => party, api, toast, openAuth, joinParty, leaveParty, renderLobby, alertUser });
(async () => {
  const [{ user, games: o, google, resetQuestion: rq }, list] = await Promise.all([api("/api/me"), fetch("/games.json").then((r) => r.json())]);
  me = user; origins = o; googleOn = google; if (rq) resetQuestion = rq;
  const params = new URLSearchParams(location.search), authError = params.get("auth_error"), welcome = params.has("welcome");
  if (authError || welcome) { params.delete("auth_error"); params.delete("welcome"); history.replaceState(null, "", location.pathname + (params.size ? `?${params}` : "") + location.hash); }
  if (authError) toast(authError);
  games = new Map(list.map((g) => [g.id, g]));
  if (welcome && me) { location.hash = "settings"; renderSettings(true); }
  view = location.hash.startsWith("#game/") ? decodeURIComponent(location.hash.slice(6)) : null;
  const s = saved(), invite = new URLSearchParams(location.search).get("party");
  if (s && (!invite || invite.toUpperCase() === s.code)) joinParty(s.code, null, s.token).catch(() => { sessionStorage.removeItem("party-seat"); renderAll(); });
  else if (invite && me) joinParty(invite.toUpperCase()).catch((err) => toast(err.message));
  renderAll();
})();
