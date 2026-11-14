// Renders the shelf from games.json. To add a game, add an entry there.
const ARROW = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12 12 4M6 4h6v6"/></svg>';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function cover(g) {
  const c = g.cover || {};
  if (c.type === "fan") {
    const cards = c.images
      .map((src, i) => `<span class="fan-card fan-${i}" style="background:${esc(c.card || "#fff")}"><img src="/art/${esc(src)}" alt="" loading="lazy"></span>`)
      .join("");
    return `<div class="cover" style="background:${esc(g.bg)}"><div class="fan">${cards}</div></div>`;
  }
  return `<div class="cover" style="background:${esc(g.bg)}"><img class="cover-full" src="/art/${esc(c.src)}" alt="" loading="lazy"></div>`;
}

function card(g, i) {
  return `<a class="game" style="--i:${i}" href="${esc(g.url)}" target="_blank" rel="noopener" aria-label="Play ${esc(g.name)} (opens in a new tab)">
    ${cover(g)}
    <div class="meta">
      <div class="kind">${esc(g.kind)}</div>
      <h2 class="name">${esc(g.name)}</h2>
      <p class="tag">${esc(g.blurb)}</p>
      <div class="foot"><span>${esc(g.players)} players · ${esc(g.time)}</span><span class="play">Play ${ARROW}</span></div>
    </div>
  </a>`;
}

async function main() {
  const grid = document.getElementById("grid");
  try {
    const games = await (await fetch("/games.json", { cache: "no-cache" })).json();
    grid.innerHTML = games.map(card).join("") + '<div class="soon">More games<br>coming soon</div>';
  } catch (err) {
    grid.innerHTML = '<p class="error">The shelf could not be loaded. Please refresh.</p>';
  }
}
main();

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
