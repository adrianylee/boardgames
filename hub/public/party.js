// Accounts, the lobby column, game pages with rankings, and the play view (standard banner over the game's iframe).
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const api = async (path, body) => {
  const res = await fetch(path, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data.error || "Something went wrong.");
  return data;
};
const pct = (w, n) => (n ? Math.round((100 * w) / n) + "%" : "–");
// A game's own stat, formatted by its declaration in games.json; durations are whole seconds.
const statValue = (s, v) => (v == null ? "–" : s.format === "duration" ? `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, "0")}` : Number(v).toLocaleString());
// Versus rows show a win-loss record and a win rate; co-op rows show games played and the furthest the team got.
const games1 = (n) => `${n} ${n === 1 ? "game" : "games"}`;
const record = (r) => (r.kind === "coop" ? games1(r.played) : `${r.wins}–${r.played - r.wins}`);
const best = (r) => (r.kind === "coop" ? (r.unit === "mission" ? (r.best ? `Mission ${r.best}` : "None yet") : `${r.best ?? 0} ${(r.best === 1 ? (r.unit ?? "points").replace(/s$/, "") : r.unit ?? "points")}`) : pct(r.wins, r.played));
const modeName = (m) => (m === "standard" ? "" : m.replace(/[-_]/g, " "));
function toast(text) {
  const t = $("#toast");
  t.textContent = text; t.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => (t.hidden = true), 4000);
}

const seats = (p) => { const n = String(p).match(/\d+/g)?.map(Number) ?? []; return n.length ? [n[0], /\+\s*$/.test(p) ? Infinity : n[1] ?? n[0]] : [1, Infinity]; };
// Whether a lobby of n people can start g, and what to tell them when it cannot (or when bots will fill seats).
function fit(g, n) {
  const [min, max] = seats(g.players);
  if (!g.party) return { ok: false, note: `${g.name} is not in lobbies yet. It still opens its own table in a new tab.` };
  if (n > max) return { ok: false, note: `Too many players. ${g.name} seats at most ${max} and ${n} are in the lobby, so someone needs to leave or be removed by the host.` };
  if (n < min && !g.bots) return { ok: false, note: `${g.name} needs at least ${min} players. Invite ${min - n} more.` };
  if (n < min) return { ok: true, note: `Bots can fill the other ${min - n} seat${min - n > 1 ? "s" : ""}. Add them at the table before you start.` };
  return { ok: true, note: "" };
}

let me = null, googleOn = false, origins = {}, games = new Map(), view = null;
let party = null, ws = null, seat = null, barItems = [], barStatus = [], tableSrc = "";

// ---------- account ----------
function renderAccount() {
  $("#account").innerHTML = me
    ? `<button class="pill" id="open-settings" type="button" aria-haspopup="dialog"><span class="avatar" aria-hidden="true">${esc(me.username[0].toUpperCase())}</span>${esc(me.username)}</button>`
    : `<button class="pill" id="open-auth" type="button" aria-haspopup="dialog">Sign in</button>`;
  $("#open-settings")?.addEventListener("click", openSettings);
  $("#open-auth")?.addEventListener("click", () => openAuth("in"));
}

function openAuth(mode) {
  const d = $("#auth"), up = mode === "up";
  d.innerHTML = `<form method="dialog" class="sheet-body" id="auth-form" novalidate>
    <h2 id="auth-title">${up ? "Create an account" : "Sign in"}</h2>
    <p class="sheet-note">${up ? "An account lets you host lobbies and keeps your stats. Friends can join your lobby without one." : "Sign in to host a lobby and see rankings."}</p>
    ${googleOn ? `<a class="btn block" id="au-google" href="/api/auth/google?next=${encodeURIComponent(location.pathname + location.search + location.hash)}">Continue with Google</a><p class="or">or with a username and password</p>` : ""}
    <label for="au-name">Username</label><input id="au-name" name="username" autocomplete="username" required maxlength="20">
    <label for="au-pass">Password</label><input id="au-pass" name="password" type="password" autocomplete="${up ? "new-password" : "current-password"}" required minlength="8">
    ${up ? `<label for="au-mail">Email <span class="opt">(optional, only for password recovery)</span></label><input id="au-mail" name="email" type="email" autocomplete="email">` : ""}
    <p class="form-error" id="au-error" role="alert"></p>
    <div class="sheet-actions"><button class="btn primary" type="submit">${up ? "Create account" : "Sign in"}</button><button class="btn" type="button" id="au-cancel">Cancel</button></div>
    <p class="switch">${up ? "Already have an account?" : "New here?"} <button type="button" class="link" id="au-switch">${up ? "Sign in" : "Create an account"}</button></p>
  </form>`;
  $("#au-switch").onclick = () => openAuth(up ? "in" : "up");
  $("#au-cancel").onclick = () => d.close();
  $("#auth-form").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      ({ user: me } = await api(up ? "/api/signup" : "/api/login", Object.fromEntries(f)));
      d.close(); renderAll();
      toast(up ? `Welcome, ${me.username}.` : `Signed in as ${me.username}.`);
    } catch (err) { $("#au-error").textContent = err.message; }
  };
  if (!d.open) d.showModal();
  ($("#au-google") ?? $("#au-name")).focus();
}

async function openSettings(welcome = false) {
  const d = $("#settings");
  d.innerHTML = `<div class="sheet-body"><h2 id="settings-title">Settings</h2>${welcome ? `<p class="fit-note" role="status">Welcome! We picked the username <b>${esc(me.username)}</b> from your Google name. Change it below if you like.</p>` : ""}<h3>Your stats</h3><div id="my-stats" class="stats-list">Loading…</div>
    <h3>Account</h3>
    <form id="acct" class="acct" novalidate>
      <label for="ac-name">Username</label><input id="ac-name" name="username" value="${esc(me.username)}" autocomplete="username" maxlength="20">
      <label for="ac-mail">Email <span class="opt">(optional, for password recovery)</span></label><input id="ac-mail" name="email" type="email" value="${esc(me.email ?? "")}" autocomplete="email">
      <label for="ac-new">${me.hasPassword ? "New password" : "Set a password"} <span class="opt">(${me.hasPassword ? "leave blank to keep" : "optional, to sign in without Google"})</span></label><input id="ac-new" name="password" type="password" autocomplete="new-password" minlength="8">
      ${me.hasPassword ? `<label for="ac-cur">Current password <span class="opt">(only needed to change your password)</span></label><input id="ac-cur" name="current" type="password" autocomplete="current-password">` : ""}
      <p class="muted">${me.google ? "Google sign-in is linked to this account." : googleOn ? `<a class="link" href="/api/auth/google?next=/">Link Google sign-in</a>` : ""}</p>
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
    }
    catch (err) { $("#ac-error").textContent = err.message; }
  };
  if (!d.open) d.showModal();
  try {
    const { stats, extras = {} } = await api("/api/stats/me");
    const more = (r) => {
      const defs = games.get(r.game)?.stats, v = extras[r.game];
      return defs && v ? `<div class="stat-line">${defs.filter((s) => v[s.key] != null).map((s) => `${esc(s.label)} ${esc(statValue(s, v[s.key]))}`).join(" · ")}</div>` : "";
    };
    $("#my-stats").innerHTML = stats.length
      ? `<table class="board"><thead><tr><th scope="col">Game</th><th scope="col">Played</th><th scope="col">Win rate or best</th></tr></thead><tbody>${stats.map((r) => `<tr><td>${esc(games.get(r.game)?.name ?? r.game)} ${modeName(r.mode) ? `<span class="mode-tag">${esc(modeName(r.mode))}</span>` : ""}${r.kind === "coop" ? ' <span class="mode-tag">co-op</span>' : ""}${more(r)}</td><td>${record(r)}</td><td>${esc(best(r))}</td></tr>`).join("")}</tbody></table>`
      : `<p class="muted">No finished games yet. Games count once they end with at least one other person playing.</p>`;
  } catch (err) { $("#my-stats").textContent = err.message; }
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
  if (party) action = `<p class="pick-note">${picked ? (host ? (f.ok ? (g.setup ? "Picked for your lobby. Set it up from the lobby, then start it at the table." : "Picked for your lobby. Press Start in the lobby.") : "Picked for your lobby.") : "Your host picked this game.") : ""}</p>${f.note ? `<p class="fit-note${f.ok ? "" : " warn"}" role="status">${esc(f.note)}</p>` : ""}${g.party ? "" : `<a class="btn small" href="${esc(g.url)}" target="_blank" rel="noopener">Open its own table (new tab)</a>`}`;
  else if (!g.party) action = `<a class="btn" href="${esc(g.url)}" target="_blank" rel="noopener">Open its own table (new tab)</a><p class="pick-note">This game is not in lobbies yet.</p>`;
  else if (!party) action = `<p class="pick-note">${me ? "Start a lobby on the right to play this with friends." : "Sign in to host a lobby, or join one with a code."}</p>`;
  el.innerHTML = `<a class="back" href="#">← All games</a>
    <div class="detail-head"><div class="detail-art" style="background:${esc(g.bg)}"><img src="/art/${esc(g.shot ? `${g.shot}-960.jpg` : g.cover?.src ?? "")}" alt=""></div>
      <div><h2 class="name">${esc(g.name)}</h2><p class="tag">${esc(g.blurb)}</p><p class="kind">${esc(g.kind)} · ${esc(g.players)} players · ${esc(g.time)}</p>${action}</div></div>
    <h3 class="board-title">Rankings</h3><div id="board">${me ? "Loading…" : `<p class="muted">Rankings are for players with an account. <button class="link" type="button" id="board-signin">Sign in</button></p>`}</div>`;
  $("#board-signin")?.addEventListener("click", () => openAuth("in"));
  if (!me) return;
  try {
    const { rows, extras = {} } = await api(`/api/leaderboard?game=${encodeURIComponent(g.id)}`);
    if (view !== g.id) return;
    const statTable = g.stats && Object.keys(extras).length
      ? `<h3 class="board-title">Stats</h3><table class="board"><caption class="sr-only">${esc(g.name)} stats</caption><thead><tr><th scope="col">Player</th>${g.stats.map((s) => `<th scope="col">${esc(s.label)}</th>`).join("")}</tr></thead>
        <tbody>${Object.entries(extras).sort(([a], [b]) => a.localeCompare(b)).map(([name, v]) => `<tr${name === me.username ? ' class="me"' : ""}><td>${esc(name)}</td>${g.stats.map((s) => `<td>${esc(statValue(s, v[s.key]))}</td>`).join("")}</tr>`).join("")}</tbody></table>`
      : "";
    const modes = [...new Set(rows.map((r) => r.mode))];
    $("#board").innerHTML = rows.length ? modes.map((m) => {
      const list = rows.filter((r) => r.mode === m);
      const coop = list[0].kind === "coop";
      return `${modes.length > 1 || modeName(m) ? `<h4 class="mode-head">${esc(modeName(m) || "Standard")}</h4>` : ""}
      <table class="board"><caption class="sr-only">${esc(g.name)} ${esc(modeName(m))} rankings</caption><thead><tr><th scope="col">#</th><th scope="col">Player</th><th scope="col">${coop ? "Games" : "Record"}</th><th scope="col">${coop ? "Furthest" : "Win rate"}</th></tr></thead>
      <tbody>${list.map((r, i) => `<tr${r.username === me.username ? ' class="me"' : ""}><td>${i + 1}</td><td>${esc(r.username)}</td><td>${record(r)}</td><td>${esc(best(r))}</td></tr>`).join("")}</tbody></table>`;
    }).join("") + statTable : `<p class="muted">No ranked games yet.</p>`;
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
    <ul class="members">${p.members.map((m) => `<li><span class="dot ${m.online ? "on" : ""}" title="${m.online ? "Connected" : "Away"}"></span><span class="who">${esc(m.name)}${m.pid === p.you ? " (you)" : ""}</span>${m.pid === p.host ? '<span class="badge">Host</span>' : m.account ? "" : '<span class="badge quiet">Guest</span>'}${host && m.pid !== p.host ? `<button class="x" data-kick="${esc(m.pid)}" aria-label="Remove ${esc(m.name)}">×</button>` : ""}</li>`).join("")}</ul>
    <div class="chosen">${g ? `<div class="chosen-art" style="background:${esc(g.bg)}"><img src="/art/${esc(g.shot ? `${g.shot}-640.jpg` : g.cover?.src ?? "")}" alt=""></div><div><b>${esc(g.name)}</b><span>${esc(g.players)} players</span></div>` : `<p class="muted">${host ? "Click a game on the left to pick it." : "Waiting for the host to pick a game."}</p>`}</div>
    ${p.match && !p.match.playing ? `<p class="muted">A game of ${esc(games.get(p.match.game)?.name)} is in progress. You'll join the next one.</p>` : ""}
    ${p.match?.playing ? `<button class="btn primary block" id="rejoin" type="button">Return to the game</button>` : host ? `<button class="btn primary block" id="start" type="button" ${canStart ? "" : "disabled"}>${g?.setup ? `Set up ${esc(g.name)}` : `Start${g ? ` ${esc(g.name)}` : ""}`}</button>${g?.setup && f?.ok ? `<p class="pick-note">Everyone joins the table, where you choose ${esc(g.name)}${String.fromCharCode(39)}s options and press its Start.</p>` : ""}${f?.note ? `<p class="fit-note${f.ok ? "" : " warn"}" role="status">${esc(f.note)}</p>` : ""}` : ""}
    <button class="btn quiet block" id="leave" type="button">${host ? "Close lobby" : "Leave lobby"}</button></div>`;
  $("#copy").onclick = async () => { try { await navigator.clipboard.writeText(invite); toast("Invite link copied."); } catch { prompt("Copy this invite link", invite); } };
  $("#start")?.addEventListener("click", () => send({ type: "start" }));
  $("#rejoin")?.addEventListener("click", () => { party.match.hidden = false; renderAll(); });
  $("#leave").onclick = () => { if (!host || confirm("Close the lobby for everyone?")) leaveParty(); };
  for (const b of el.querySelectorAll("[data-kick]")) b.onclick = () => send({ type: "kick", pid: b.dataset.kick });
}

// ---------- play view ----------
function renderPlay() {
  const m = party?.match, playing = !!(m?.playing && m.ticket && !m.hidden);
  $("#play").hidden = !playing;
  document.querySelector(".wrap").hidden = playing;
  document.documentElement.classList.toggle("in-game", playing);
  if (!playing) { if (!m?.playing) { tableSrc = ""; $("#table").src = "about:blank"; barItems = []; barStatus = []; } return; }
  const g = games.get(m.game), src = `${origins[m.game]}/?ticket=${encodeURIComponent(m.ticket)}`;
  if (tableSrc !== src) { tableSrc = src; barItems = []; barStatus = []; $("#play-msg").hidden = true; $("#table").src = src; }
  renderBanner(g, m);
}

function renderBanner(g, m) {
  const p = party, host = p.you === p.host, v = m.vote;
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
function renderAll() {
  renderAccount();
  renderLobby();
  renderPlay();
  if (view) renderDetail();
}

addEventListener("hub:view", (e) => {
  view = e.detail.game;
  if (view && party && party.you === party.host && games.has(view) && party.game !== view && !party.match) send({ type: "pick", game: view });
  renderDetail();
  if (view) scrollTo({ top: 0 });
});

(async () => {
  const [{ user, games: o, google }, list] = await Promise.all([api("/api/me"), fetch("/games.json").then((r) => r.json())]);
  me = user; origins = o; googleOn = google;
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
