// Legal notice shown at the bottom of the home and lobby screens only.
(() => {
  const s = document.currentScript, game = s.dataset.game || "Party Plaza";
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const el = document.createElement("div");
  el.className = "legal-note"; el.setAttribute("role", "note");
  el.innerHTML = `${esc(game)} is a free fan project that earns no money. Its games, names, maps, art and sounds are original, and it is not affiliated with or endorsed by Nintendo. The one-against-many play structure was inspired by minigames from Nintendo Land. Made using AI assistance.`;
  el.style.cssText = "position:fixed;left:50%;bottom:8px;pointer-events:auto;transform:translateX(-50%);z-index:30;width:max-content;max-width:min(760px,calc(100vw - 24px));padding:6px 12px;border-radius:10px;background:rgba(17,17,17,.74);color:#fff;font:12px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;text-align:center;box-shadow:0 4px 14px rgba(0,0,0,.18);";
  function onHome() {
    const hs = document.querySelectorAll("main#home, main#lobby");
    if (hs.length) return [...hs].some((h) => !(/** @type {HTMLElement} */ (h)).hidden && h.getClientRects().length > 0);    return !new URLSearchParams(location.search).get("room");
  }
  const sync = () => { if (!document.body) return; if (!el.isConnected) document.body.append(el); el.style.display = onHome() ? "" : "none"; };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", sync); else sync();
  setInterval(sync, 700);
})();
