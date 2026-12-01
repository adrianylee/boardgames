// Loaded in place of a game's app script. Without ?ticket= it just loads the game. With one (the game is inside the
// lobby page's iframe) it redeems the ticket for a seat, stores the seat where this game's client looks for it, hides the
// game's own top bar and mirrors that bar's buttons into the lobby page's standard banner.
//   <script src="/party-embed.js" data-app="/app.js" data-module data-seat="local:azul-seat-{code}" data-room-param></script>
// data-seat is "local:<key>" or "session-token:<key>" (store the token), "local-json:<key>" or "session:<key>" (store the
// seat JSON); {code} is
// the room code. data-status lists elements whose text (score, round) shows as chips in the banner; data-bar overrides
// the bar selector, and data-bar="none" keeps a bar that shows game information visible (mirroring nothing).
// data-hide lists the game's own invite links and room codes outside the bar; the lobby owns inviting.
(async () => {
  const me = document.querySelector('script[src$="party-embed.js"]');
  const cfg = me.dataset;
  const load = () => {
    const s = document.createElement("script");
    s.src = cfg.app;
    if ("module" in cfg) s.type = "module";
    document.body.append(s);
  };
  const ticket = new URLSearchParams(location.search).get("ticket");
  if (!ticket || parent === window) return load();

  const host = (() => { try { return new URL(document.referrer).origin; } catch { return "*"; } })();
  const tell = (msg) => parent.postMessage({ source: "party-game", ...msg }, host);
  const bar = cfg.bar === "none" ? null : cfg.bar || "#bar, header.top, header.topbar";
  const hidden = [bar, cfg.hide].filter(Boolean).join(", ");
  if (hidden) {
    const style = document.createElement("style");
    style.textContent = `${hidden} { display: none !important; }`;
    document.head.append(style);
  }

  try {
    const res = await fetch("/api/party/seat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: ticket }) });
    const seat = await res.json();
    if (!res.ok) throw Error(seat.error || "Could not take your seat.");
    const store = cfg.seat.slice(0, cfg.seat.indexOf(":")), keyTemplate = cfg.seat.slice(cfg.seat.indexOf(":") + 1);
    const k = keyTemplate.replace("{code}", seat.code);
    if (store === "session") sessionStorage.setItem(k, JSON.stringify(seat));
    else if (store === "local-json") localStorage.setItem(k, JSON.stringify(seat));
    else if (store === "session-token") sessionStorage.setItem(k, seat.token);
    else localStorage.setItem(k, seat.token);
    history.replaceState(null, "", "roomParam" in cfg ? `/?room=${seat.code}` : "/");
  } catch (e) {
    tell({ type: "error", message: e.message });
    return;
  }
  load();

  // The game's own bar is hidden; its buttons (rules, sound, host menu items) are offered to the banner by label.
  // Seats, the host and the way back come from the party, so the game's own versions of those stay out of the banner.
  const SKIP = /invite|copy|exit|leave|share|room code|remove|kick|lobby|host/i;
  const controls = () => (bar ? [...document.querySelectorAll(`:is(${bar}) :is(button, [role=menuitem])`)] : [])
    .map((el) => ({ el, label: (el.getAttribute("aria-label") || el.title || el.textContent).trim() }))
    .filter((c) => c.label && !SKIP.test(c.label) && c.el.tagName !== "SUMMARY" && !c.el.closest("[hidden]"));
  const status = () => (cfg.status ? [...document.querySelectorAll(cfg.status)] : []).map((el) => el.textContent.trim()).filter(Boolean);
  let last = "";
  const publish = () => {
    const items = controls().map((c, i) => ({ i, label: c.label, pressed: c.el.getAttribute("aria-pressed") }));
    const next = JSON.stringify({ items, status: status() });
    if (next !== last) { last = next; tell({ type: "bar", ...JSON.parse(next) }); }
  };
  new MutationObserver(publish).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["aria-pressed", "aria-label", "title"] });
  addEventListener("message", (e) => {
    if (e.source !== parent || e.data?.source !== "party-banner" || e.data.type !== "click") return;
    controls()[e.data.i]?.el.click();
  });
  publish();
})();
