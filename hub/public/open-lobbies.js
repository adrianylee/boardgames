import { esc } from "/helpers.js";

const REFRESH_MS = 60000;

export function openLobbyPanel({ owner, load, join, gameName, showError }) {
  const panel = document.querySelector("#open-lobbies");
  const list = document.querySelector("#open-lobby-list");
  let viewer = null, timer, pending = null, joining = false;

  function draw(lobbies) {
    const focused = list.contains(document.activeElement) && document.activeElement.dataset.lobby;
    const html = lobbies.length ? `<ul>${lobbies.map(({ code, host, game, players }) => `<li>
      <span><strong>${esc(host)}</strong><small>${esc(gameName(game) ?? "Picking a game")} · ${players} player${players === 1 ? "" : "s"}</small></span>
      <button class="btn small" type="button" data-lobby="${esc(code)}" aria-label="Join ${esc(host)}'s lobby">Join</button>
    </li>`).join("")}</ul>` : '<p class="muted">No open lobbies right now.</p>';
    if (list.innerHTML === html) return;
    list.innerHTML = html;
    if (focused) [...list.querySelectorAll("[data-lobby]")].find((button) => button.dataset.lobby === focused)?.focus();
  }

  async function refresh() {
    if (!viewer || owner() !== viewer || joining || pending || document.hidden) return;
    const request = pending = {};
    try {
      const { lobbies } = await load();
      if (pending === request && owner() === viewer) draw(lobbies);
    } catch {
      if (pending === request && owner() === viewer && !list.querySelector("ul")) {
        list.innerHTML = '<p class="muted">Couldn’t load open lobbies.</p>';
      }
    } finally {
      if (pending === request) pending = null;
    }
  }

  panel.onclick = async (event) => {
    const button = event.target.closest("[data-lobby]");
    if (!button || !viewer || owner() !== viewer || joining) return;
    joining = true;
    pending = null;
    for (const item of list.querySelectorAll("button")) item.disabled = true;
    try {
      await join(button.dataset.lobby);
    } catch (error) {
      showError(error);
    } finally {
      joining = false;
      for (const item of list.querySelectorAll("button")) item.disabled = false;
      refresh();
    }
  };
  document.addEventListener("visibilitychange", refresh);

  return function sync() {
    const next = owner();
    if (next === viewer) return;
    viewer = next;
    pending = null;
    clearInterval(timer);
    panel.hidden = !viewer;
    list.innerHTML = viewer ? '<p class="muted">Loading open lobbies…</p>' : "";
    if (viewer) {
      timer = setInterval(refresh, REFRESH_MS);
      refresh();
    }
  };
}
