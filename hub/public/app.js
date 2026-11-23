// Renders the shelf from games.json. To add a game, add an entry there.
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

function card(g, i) {
  const [min, max] = seats(g.players);
  return `<a class="game" style="--i:${i}" data-q="${esc(`${g.name} ${g.blurb}`.toLowerCase())}" data-min="${min}" data-max="${max}" href="${esc(g.url)}" target="_blank" rel="noopener" aria-label="Play ${esc(g.name)} (opens in a new tab)">
    <div class="frame" style="background:${esc(g.bg)}">${media(g, i < 3)}<span class="go" aria-hidden="true">Play ${ARROW}</span></div>
    <div class="meta">
      <div class="title"><h2 class="name">${esc(g.name)}</h2><span class="kind">${esc(g.kind)}</span></div>
      <p class="tag">${esc(g.blurb)}</p>
      <div class="facts"><span>${PEOPLE}${esc(g.players)} players</span><span>${CLOCK}${esc(g.time)}</span></div>
    </div>
  </a>`;
}

async function main() {
  const grid = document.getElementById("grid");
  try {
    const games = await (await fetch("/games.json", { cache: "no-cache" })).json();
    grid.innerHTML = games.map(card).join("") + '<div class="soon">More games<br>coming soon</div>';
    filter();
  } catch (err) {
    grid.innerHTML = '<p class="error">The shelf could not be loaded. Please refresh.</p>';
  }
}
main();

// Search matches the typed letters anywhere in a game's name or description; the player menu keeps games that seat that many.
const query = document.getElementById("q"), players = document.getElementById("players"), clear = document.getElementById("clear");
function filter() {
  const q = query.value.trim().toLowerCase(), want = Number(players.value);
  let shown = 0;
  for (const el of document.querySelectorAll("#grid .game")) {
    const ok = (!q || el.dataset.q.includes(q)) && (!want || (want >= Number(el.dataset.min) && want <= Number(el.dataset.max)));
    el.hidden = !ok;
    if (ok) shown++;
  }
  const soon = document.querySelector("#grid .soon");
  if (soon) soon.hidden = Boolean(q || want);
  document.getElementById("none").hidden = shown > 0 || !document.querySelector("#grid .game");
  clear.hidden = !query.value;
}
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
