// Friends: the #friends page, the lobby's "Add friend" buttons and online-friends list, and the banner that shows a
// friend's lobby invite.
// While the site is open and the player is signed in, a heartbeat every 30 seconds marks them online, tells the server
// which lobby they are in, and picks up invites. party.js owns the player, the lobby and joining; it passes them in.
const BEAT = 30000;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let hub = null, friends = null, fetchedAt = 0, beatTimer = null, sentParty, invites = [];
const invited = new Map(), alerted = new Set();
const names = () => new Set((friends ?? []).map((f) => f.name.toLowerCase()));
// What the lobby column shows about friends: who they are and who is online.
const lobbyView = () => (friends ?? []).map((f) => `${f.name}:${f.online}`).join("|");
const ago = (t) => {
  if (!t) return "Offline";
  const m = Math.round((Date.now() - t) / 60000);
  return m < 60 ? `Seen ${m} min ago` : m < 2880 ? `Seen ${Math.round(m / 60)} h ago` : `Seen ${Math.round(m / 1440)} days ago`;
};

export function initFriends(h) {
  hub = h;
  document.body.insertAdjacentHTML("beforeend", `<div class="invite-banner" id="invite-banner" role="status" aria-live="polite" hidden></div>`);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && beat());
  addEventListener("hashchange", () => location.hash === "#friends" && renderFriends(true));
}

// Called on every render of the page: starts or stops the heartbeat with the sign-in, and beats again when the lobby changes.
export function refreshFriends() {
  const me = hub.me(), code = hub.party()?.code ?? null;
  if (!me) { clearInterval(beatTimer); beatTimer = null; friends = null; invites = []; drawInvites(); return; }
  if (!beatTimer) { beatTimer = setInterval(beat, BEAT); beat(); }
  else if (code !== sentParty) beat();
  if (location.hash === "#friends") renderFriends();
}

async function beat() {
  // A tab in the background still collects invites, so it can alert, but it doesn't mark the player online.
  const me = hub.me(), away = document.visibilityState !== "visible";
  if (!me) return;
  sentParty = hub.party()?.code ?? null;
  try { ({ invites } = await hub.api("/api/presence", { party: sentParty, away })); } catch { return; }
  drawInvites();
  if (!away) await loadFriends();
}

async function loadFriends() {
  const before = lobbyView();
  try { ({ friends } = await hub.api("/api/friends")); fetchedAt = Date.now(); } catch { return; }
  if (hub.party() && lobbyView() !== before) hub.renderLobby();
  if (location.hash === "#friends") draw();
}

// ---------- lobby member list ----------
export function friendButton(m, p) {
  if (!hub?.me() || !m.account || m.pid === p.you) return "";
  return names().has(m.name.toLowerCase()) ? `<span class="badge quiet friend-tag">Friend</span>` : `<button class="add-friend" type="button" data-add-friend="${esc(m.pid)}" title="Add ${esc(m.name)} as a friend">Add friend</button>`;
}
// Under the member list: friends who are online and not connected to this lobby, each with an Invite button. It stands out when
// the picked game is short of players.
export function lobbyFriends(p, short) {
  if (!hub?.me() || !friends) return "";
  const here = new Set(p.members.filter((m) => m.online).map((m) => m.name.toLowerCase())), list = friends.filter((f) => f.online && !here.has(f.name.toLowerCase()));
  if (!list.length) return "";
  return `<div class="lobby-friends${short ? " short" : ""}" id="lobby-friends"><h3>${short ? "Invite a friend to fill the table" : "Online friends"}</h3>
    <ul>${list.map((f) => `<li><span class="dot on" aria-hidden="true"></span><span class="who">${esc(f.name)}${f.inLobby ? ` <small>in a lobby</small>` : ""}</span>${inviteButton(f, "Invite")}</li>`).join("")}</ul></div>`;
}
const inviteButton = (f, label) => {
  const sent = invited.get(f.id) > Date.now();
  return `<button class="btn small" type="button" data-invite="${esc(f.id)}" ${sent ? "disabled" : ""} aria-label="${sent ? `Invited ${esc(f.name)}` : `Invite ${esc(f.name)} to this lobby`}">${sent ? "Invited" : label}</button>`;
};
function wireInvites(el, redraw) {
  for (const b of el.querySelectorAll("[data-invite]")) b.onclick = async () => {
    const f = friends.find((x) => x.id === b.dataset.invite);
    b.disabled = true;
    try {
      const { expires } = await hub.api("/api/friends/invite", { id: f.id, party: hub.party().code });
      invited.set(f.id, expires);
      hub.toast(f.online ? `Invited ${f.name}. The invite lasts 10 minutes.` : `Invited ${f.name}. They'll see it if they open the site in the next 10 minutes.`);
      redraw();
    } catch (err) { b.disabled = false; hub.toast(err.message); }
  };
}
export function wireFriendButtons(el) {
  wireInvites(el, hub.renderLobby);
  for (const b of el.querySelectorAll("[data-add-friend]")) b.onclick = async () => {
    b.disabled = true;
    try {
      const { friend } = await hub.api("/api/friends/add", { party: hub.party().code, pid: b.dataset.addFriend });
      hub.toast(`You and ${friend.name} are friends now.`);
      await loadFriends();
    } catch (err) { b.disabled = false; hub.toast(err.message); }
  };
}

// ---------- invite banner ----------
function drawInvites() {
  const el = $("#invite-banner");
  if (!el) return;
  const live = invites.filter((i) => i.expires > Date.now());
  for (const i of live) if (!alerted.has(i.id)) { alerted.add(i.id); hub.alertUser(`Invite from ${i.name}`); }
  el.hidden = !live.length;
  el.innerHTML = live.map((i) => `<div class="invite"><span><b>${esc(i.name)}</b> invited you to lobby <span class="code">${esc(i.party)}</span></span>
    <button class="btn small primary" type="button" data-join-invite="${esc(i.id)}">Join</button><button class="x" type="button" data-dismiss-invite="${esc(i.id)}" aria-label="Dismiss the invite from ${esc(i.name)}">×</button></div>`).join("");
  const dismiss = (id) => { invites = invites.filter((x) => x.id !== id); drawInvites(); return hub.api("/api/invites/dismiss", { id }).catch(() => {}); };
  for (const b of el.querySelectorAll("[data-dismiss-invite]")) b.onclick = () => dismiss(b.dataset.dismissInvite);
  for (const b of el.querySelectorAll("[data-join-invite]")) b.onclick = async () => {
    const inv = invites.find((x) => x.id === b.dataset.joinInvite), current = hub.party();
    if (current?.code === inv.party) { dismiss(inv.id); return hub.toast("You're already in that lobby."); }
    if (current && !confirm(`Leave lobby ${current.code} and join ${inv.name}'s lobby?`)) return;
    dismiss(inv.id);
    if (current) hub.leaveParty();
    try {
      await hub.joinParty(inv.party);
      // An old ?party= link in the address bar would send a reload back to the previous lobby.
      const q = new URLSearchParams(location.search);
      if (q.has("party")) { q.set("party", inv.party); history.replaceState(null, "", `${location.pathname}?${q}${location.hash}`); }
    } catch (err) { hub.toast(err.message); }
  };
}

// ---------- friends page (#friends) ----------
export function renderFriends(force = false) {
  const el = $("#friends-page");
  if (!hub || !el) return;
  if (!hub.me()) {
    el.innerHTML = `<h2 class="page-title">Friends</h2><p class="muted">Friends are for players with an account. <button class="link" type="button" id="friends-signin">Sign in</button></p>`;
    $("#friends-signin").onclick = () => hub.openAuth("in");
    return;
  }
  if (force || !friends || Date.now() - fetchedAt > BEAT) loadFriends();
  draw();
}

function draw() {
  const el = $("#friends-page"), p = hub.party();
  if (!friends) { el.innerHTML = `<h2 class="page-title">Friends</h2><p class="muted">Loading…</p>`; return; }
  const status = (f) => (f.inLobby ? "In a lobby" : f.online ? "Online" : ago(f.lastSeen));
  const inviteBtn = (f) => (p ? inviteButton(f, `Invite to ${esc(p.code)}`) : "");
  const on = friends.filter((f) => f.online).length;
  el.innerHTML = `<h2 class="page-title">Friends</h2>
    <p class="muted">${friends.length ? `${on} of ${friends.length} online now.` : "No friends yet."} In a lobby, press <b>Add friend</b> next to another player with an account; you both become friends at once.${p ? "" : " Join or start a lobby to invite friends to it."}</p>
    ${friends.length ? `<ul class="friend-list">${friends.map((f) => `<li><span class="dot ${f.online ? "on" : ""}" aria-hidden="true"></span><span class="who"><b>${esc(f.name)}</b><span class="friend-status">${esc(status(f))}</span></span>${inviteBtn(f)}<button class="link danger" type="button" data-unfriend="${esc(f.id)}" data-name="${esc(f.name)}">Remove</button></li>`).join("")}</ul>` : ""}`;
  wireInvites(el, draw);
  for (const b of el.querySelectorAll("[data-unfriend]")) b.onclick = async () => {
    if (!confirm(`Remove ${b.dataset.name} from your friends? You'll also be removed from theirs.`)) return;
    try { await hub.api("/api/friends/remove", { id: b.dataset.unfriend }); await loadFriends(); } catch (err) { hub.toast(err.message); }
  };
}
