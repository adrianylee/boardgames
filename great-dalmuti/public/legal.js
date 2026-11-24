// Legal notice shown at the bottom of the landing and lobby screens, never over the table.
(() => {
  const s = document.currentScript, game = s.dataset.game, pub = s.dataset.publisher, url = s.dataset.buy;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let host = url; try { host = new URL(url).hostname.replace(/^www\./, ""); } catch {}
  const el = document.createElement("div");
  el.className = "legal-note"; el.setAttribute("role", "note");
  el.innerHTML = `Not affiliated with ${esc(pub)}. This free fan-made version of ${esc(game)} earns no money, and the game and its ideas belong to their creators. Made using AI assistance. Please support the original creators and buy the game here: <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(host)}</a>`;
  el.style.cssText = "position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:30;width:max-content;max-width:min(760px,calc(100vw - 24px));padding:6px 12px;border-radius:10px;background:rgba(17,17,17,.74);color:#fff;font:12px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;text-align:center;box-shadow:0 4px 14px rgba(0,0,0,.18);";
  const a = el.querySelector("a"); a.style.cssText = "color:#ffd166;text-decoration:underline;font-weight:600;";
  // "Home" = the join screen is showing. Games mark it differently, so check the common patterns.
  function onHome() {
    const hs = [...document.querySelectorAll("main#home, main#lobby, section#home, div#home, #entry, #entry-form")];
    if (hs.length) return hs.some((h) => !h.hidden && h.getClientRects().length > 0);
    return !/^\/room\//.test(location.pathname) && !new URLSearchParams(location.search).get("room");
  }
  const sync = () => { if (!document.body) return; if (!el.isConnected) document.body.append(el); el.style.display = onHome() ? "" : "none"; };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", sync); else sync();
  setInterval(sync, 700);
})();
