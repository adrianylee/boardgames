// Legal notice shown at the bottom of the home and lobby screens only (faraway/public/legal.js, with the Catan wording).
(() => {
  const s = document.currentScript, pub = s.dataset.publisher, url = s.dataset.buy;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let host = url; try { host = new URL(url).hostname.replace(/^www\./, ""); } catch {}
  const el = document.createElement("div");
  el.className = "legal-note"; el.setAttribute("role", "note");
  el.innerHTML = `Not affiliated with ${esc(pub)}. Made using AI assistance. Please support the original creators and buy the game here: <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(host)}</a>`;
  el.style.cssText = "position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:30;width:max-content;max-width:min(760px,calc(100vw - 24px));padding:7px 14px;border-radius:12px;background:rgba(255,255,255,.93);color:#16324f;font:12px/1.45 'DM Sans',system-ui,sans-serif;text-align:center;box-shadow:0 8px 22px rgba(17,46,78,.16);";
  const a = el.querySelector("a"); a.style.cssText = "color:#1f6fd1;text-decoration:underline;font-weight:700;";
  const onHome = () => ["#home", "#lobby"].some((q) => { const h = document.querySelector(q); return h && !h.hidden && h.getClientRects().length > 0; });
  const sync = () => { if (!document.body) return; if (!el.isConnected) document.body.append(el); el.style.display = onHome() ? "" : "none"; };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", sync); else sync();
  setInterval(sync, 700);
})();
