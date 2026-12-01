// Legal notice pinned to the bottom of the landing and lobby screens only, never over the table.
(() => {
  const url = 'https://www.spacecowboys-games.com/splendor';
  const el = document.createElement('div');
  el.className = 'legal-note';
  el.setAttribute('role', 'note');
  el.innerHTML = `Not affiliated with Space Cowboys. Made using AI assistance. Please support the original creators and buy the game here: <a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
  el.style.cssText = 'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:30;width:max-content;max-width:min(760px,calc(100vw - 24px));padding:6px 12px;border-radius:10px;background:rgba(17,11,8,.82);color:#f4e9cf;font:12px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;text-align:center;box-shadow:0 4px 14px rgba(0,0,0,.3);';
  el.querySelector('a').style.cssText = 'color:#ffd876;text-decoration:underline;font-weight:600;';
  const onHome = () => { const g = document.getElementById('game'); return !g || g.hidden; };
  const sync = () => { if (!document.body) return; if (!el.isConnected) document.body.append(el); el.style.display = onHome() ? '' : 'none'; };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', sync); else sync();
  setInterval(sync, 700);
})();
