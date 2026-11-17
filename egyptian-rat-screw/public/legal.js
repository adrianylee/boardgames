// Legal notice shown on the home screen and in the lobby.
(() => {
  const s = document.currentScript, pub = s.dataset.publisher, url = s.dataset.buy;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let host = url; try { host = new URL(url).hostname.replace(/^www\./, ""); } catch {}
  const el = document.createElement("div");
  el.className = "legal-note"; el.setAttribute("role", "note");
  el.innerHTML = `Not affiliated with ${esc(pub)}. Egyptian Rat Screw is a traditional card game. Made using AI assistance. Please support the original creators and buy the game here: <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(host)}</a>`;
  el.style.cssText = "position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:30;width:max-content;max-width:min(760px,calc(100vw - 24px));padding:6px 12px;border-radius:10px;background:rgba(17,17,17,.74);color:#fff;font:12px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;text-align:center;box-shadow:0 4px 14px rgba(0,0,0,.18);";
  el.querySelector("a").style.cssText = "color:#ffd166;text-decoration:underline;font-weight:600;";
  const sync = () => { if (!document.body) return; if (!el.isConnected) document.body.append(el); el.style.display = ["home", "lobby"].includes(document.body.dataset.screen) ? "" : "none"; };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", sync); else sync();
  setInterval(sync, 500);
})();
