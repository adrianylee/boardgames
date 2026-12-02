// Renders the shelf from games.json and the Extras page from extras.json. The shelf keeps games.json order, which is the
// order games were added: put a new game's entry at the end of games.json.
// A card opens that game's page (#game/<id>), which party.js fills with the game, its rankings and, for a host, the lobby pick.
const ARROW = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12 12 4M6 4h6v6"/></svg>';
const PEOPLE = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="6" cy="5.5" r="2.5"/><path d="M1.5 14c0-2.6 2-4.2 4.5-4.2s4.5 1.6 4.5 4.2M10.5 3.3a2.3 2.3 0 0 1 0 4.5M12.5 9.9c1.3.6 2 2 2 4.1"/></svg>';
const CLOCK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6.3"/><path d="M8 4.6V8l2.3 1.5"/></svg>';
const SIZES = "(max-width: 640px) calc(100vw - 32px), (max-width: 1000px) calc(50vw - 40px), 370px";
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// A screenshot of the live table (scripts/capture.mjs), or the hand-made cover for games without one.
function media(g, eager) {
  const load = eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
  if (g.shot) {
    const set = (ext) => [640, 960].map((w) => `/art/${esc(g.shot)}-${w}.${ext} ${w}w`).join(", ");
    return `<picture><source type="image/webp" srcset="${set("webp")}" sizes="${SIZES}"><img class="art" src="/art/${esc(g.shot)}-960.jpg" srcset="${set("jpg")}" sizes="${SIZES}" width="960" height="600" alt="${esc(g.name)} in play" ${load} decoding="async"></picture>`;
  }
  const c = g.cover || {};
  if (c.type === "fan") {
    const cards = c.images
      .map((src, i) => `<span class="fan-card fan-${i}" style="background:${esc(c.card || "#fff")}"><img src="/art/${esc(src)}" alt="" ${load}></span>`)
      .join("");
    return `<div class="fan">${cards}</div>`;
  }
  return `<img class="art cover" src="/art/${esc(c.src)}" width="800" height="600" alt="" ${load} decoding="async">`;
}

// "3–7" -> [3, 7], "2" -> [2, 2], "2+" -> [2, Infinity].
function seats(p) {
  const n = String(p).match(/\d+/g)?.map(Number) ?? [];
  if (!n.length) return [1, Infinity];
  return [n[0], /\+\s*$/.test(p) ? Infinity : n[1] ?? n[0]];
}

const EXTERNAL = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3H3.500A1.500 1.500 0 0 0 2 4.500v8A1.500 1.500 0 0 0 3.500 14h8a1.500 1.500 0 0 0 1.500-1.500V9M9.500 2H14v4.500M14 2 7.500 8.500"/></svg>';

function card(g, i) {
  const [min, max] = seats(g.players);
  return `<a class="game" style="--i:${i}" data-q="${esc(`${g.name} ${g.blurb} ${g.dev || ""}`.toLowerCase())}" data-min="${min}" data-max="${max}" data-id="${esc(g.id)}"${g.party ? " data-party" : ""}${g.bots ? " data-bots" : ""} href="#game/${esc(g.id)}" aria-label="${esc(g.name)}: rankings and play">
    <div class="frame" style="background:${esc(g.bg)}">${media(g, i < 3)}${g.dev ? `<img class="dev-badge" src="/art/warning.png" width="48" height="48" alt="">` : ""}<span class="go" aria-hidden="true">Play ${ARROW}</span></div>
    <div class="meta">
      <div class="title"><h2 class="name">${esc(g.name)}</h2><span class="kind">${esc(g.kind)}</span></div>
      ${g.dev ? `<p class="dev"><img src="/art/warning.png" width="16" height="16" alt="">${esc(g.dev)}</p>` : ""}
      <p class="tag">${esc(g.blurb)}</p>
      <div class="facts"><span>${PEOPLE}${esc(g.players)} players</span><span>${CLOCK}${esc(g.time)}</span></div>
    </div>
  </a>`;
}

// An Extras card links to a site made by someone else: no seat count or play time, and a tag says so.
function extraCard(g, i) {
  return `<a class="game extra" style="--i:${i}" data-q="${esc(`${g.name} ${g.blurb}`.toLowerCase())}" href="${esc(g.url)}" target="_blank" rel="noopener noreferrer" aria-label="Visit ${esc(g.name)}, an external site made by others (opens in a new tab)">
    <div class="frame" style="background:${esc(g.bg)}">${media(g, true)}<span class="go" aria-hidden="true">Visit ${ARROW}</span></div>
    <div class="meta">
      <div class="title"><h2 class="name">${esc(g.name)}</h2><span class="kind">${esc(g.kind)}</span></div>
      <p class="tag">${esc(g.blurb)}</p>
      <div class="facts"><span class="ext">${EXTERNAL}External site</span></div>
    </div>
  </a>`;
}

async function main() {
  const grid = document.getElementById("grid"), extras = document.getElementById("extras-grid");
  const load = async (file) => (await fetch(file, { cache: "no-cache" })).json();
  const [games, more] = await Promise.allSettled([load("/games.json"), load("/extras.json")]);
  if (games.status === "fulfilled") grid.innerHTML = games.value.map(card).join("") + '<div class="soon">More games<br>coming soon</div>';
  else grid.innerHTML = '<p class="error">The shelf could not be loaded. Please refresh.</p>';
  if (more.status === "fulfilled") extras.innerHTML = more.value.map(extraCard).join("");
  else extras.innerHTML = '<p class="error">The extras could not be loaded. Please refresh.</p>';
  filter();
}
main();

// Search matches the typed letters anywhere in a card's name or description, in either view. The player menu keeps games
// that seat that many; Extras are other people's sites with no seat count, so the menu is disabled there instead of hiding everything.
const query = document.getElementById("q"), players = document.getElementById("players"), clear = document.getElementById("clear");
const dice = document.getElementById("dice"), root = document.documentElement;
const inExtras = () => root.dataset.view === "extras";
function filter() {
  const extras = inExtras();
  const q = query.value.trim().toLowerCase(), want = extras ? 0 : Number(players.value);
  let shown = 0;
  for (const el of document.querySelectorAll(extras ? "#extras-grid .game" : "#grid .game")) {
    const ok = (!q || el.dataset.q.includes(q)) && (!want || (want >= Number(el.dataset.min) && want <= Number(el.dataset.max)));
    el.hidden = !ok;
    if (ok) shown++;
  }
  const soon = document.querySelector("#grid .soon");
  if (soon) soon.hidden = Boolean(q || want);
  const none = document.getElementById("none");
  none.textContent = extras ? "No extras match." : "No games match.";
  none.hidden = shown > 0 || !document.querySelector(extras ? "#extras-grid .game" : "#grid .game");
  clear.hidden = !query.value;
}

// The view lives in the URL hash (#extras), so Back, Forward and shared links work. One function applies it to the page.
let lastPlace = "#";
function applyView() {
  const extras = location.hash === "#extras", game = location.hash.startsWith("#game/"), stats = location.hash === "#stats", admin = location.hash === "#admin", friends = location.hash === "#friends";
  if (extras) root.dataset.view = "extras"; else if (game) root.dataset.view = "game"; else if (stats) root.dataset.view = "stats"; else if (admin) root.dataset.view = "admin"; else if (friends) root.dataset.view = "friends"; else delete root.dataset.view;
  // On the Stats page the Stats button becomes Return, back to wherever the player was (the shelf, a game page, Admin).
  // Only the left column changes, so the lobby on the right and its connection stay put.
  if (!stats && !admin && !friends) lastPlace = location.hash || "#";
  // party.js draws the Admin link, which reads "Return" on the admin page and goes back here.
  root.dataset.back = lastPlace;
  const statsLink = document.getElementById("stats-link");
  statsLink.href = stats ? lastPlace : "#stats";
  statsLink.classList.toggle("returning", stats);
  document.getElementById("stats-label").textContent = stats ? "Return" : "Stats";
  statsLink.setAttribute("aria-label", stats ? "Return to where you were" : "Your stats");
  // Friends works the same way: on #friends its button reads Return.
  const friendsLink = document.getElementById("friends-link");
  friendsLink.href = friends ? lastPlace : "#friends";
  friendsLink.classList.toggle("returning", friends);
  document.getElementById("friends-label").textContent = friends ? "Return" : "Friends";
  friendsLink.setAttribute("aria-label", friends ? "Return to where you were" : "Your friends");
  dispatchEvent(new CustomEvent("hub:view", { detail: { game: game ? decodeURIComponent(location.hash.slice(6)) : null, stats, admin } }));
  dice.setAttribute("aria-pressed", String(extras));
  dice.querySelector(".dice-label").textContent = extras ? "Hub" : "Extras";
  document.getElementById("title").textContent = extras ? "Extras" : "Board Games";
  document.title = extras ? "Extras | Board Games" : "Board Games";
  players.disabled = extras;
  players.title = extras ? "Extras are other sites, so there is no player count to filter by" : "";
  filter();
}
dice.addEventListener("click", () => {
  if (!inExtras()) location.hash = "extras";
  else { history.pushState(null, "", location.pathname + location.search); applyView(); }
});
addEventListener("hashchange", applyView);
addEventListener("popstate", applyView);
applyView();
query.addEventListener("input", filter);
players.addEventListener("change", filter);
clear.addEventListener("click", () => { query.value = ""; filter(); query.focus(); });

const modeBtn = document.getElementById("mode");
function syncMode() {
  const dark = document.documentElement.dataset.mode === "dark";
  modeBtn.setAttribute("aria-checked", String(dark));
  document.querySelector('meta[name="theme-color"]').content = dark ? "#15120f" : "#f5f0e6";
}
modeBtn.addEventListener("click", () => {
  const next = document.documentElement.dataset.mode === "dark" ? "light" : "dark";
  document.documentElement.dataset.mode = next;
  try { localStorage.setItem("hub-mode", next); } catch (e) {}
  syncMode();
});
syncMode();
