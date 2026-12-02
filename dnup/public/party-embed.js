// Loaded in place of a game's app script. The hub is the only way to play: opened on its own address (not in the hub's
// iframe) on any host but localhost, the page goes to the game's page on the hub. In the hub's iframe with ?ticket= it
// redeems the ticket for a seat, stores the seat where this game's client looks for it, hides the game's own top bar
// and offers the game's settings and that bar's buttons to the hub's banner. Otherwise it just loads the game.
//   <script src="/party-embed.js" data-game="azul" data-app="/app.js" data-module data-seat="local:azul-seat-{code}" data-room-param></script>
// data-game is the game's id in hub/public/games.json. data-seat is "local:<key>" or "session-token:<key>" (store the
// token), "local-json:<key>" or "session:<key>" (store the seat JSON); {code} is the room code. A second page of the
// game carries the tag without data-seat: it gets the redirect and its app, nothing else.
// data-status lists elements whose text (score, round) shows as chips in the banner; data-bar overrides
// the bar selector, and data-bar="none" keeps a bar that shows game information visible (mirroring nothing).
// data-hide lists the game's own invite links and room codes outside the bar; the lobby owns inviting.
//
// Settings. A control marked data-party-setting="<label>" anywhere in the page, a closed dialog included, is drawn by
// the hub's Settings menu itself: a checkbox, role=switch or aria-pressed button as a switch, an input type=range as a
// slider, a select as a choice, any other button as a button showing its own text. Any other element is a choice among
// the buttons or radios inside it (or only those marked data-party-option="<label>"), the picked one being checked or
// aria-pressed. data-party-invert marks a switch that is on when the setting is off (a Mute button).
// data-party-group="Sound|Music|Theme|Game" picks the heading; without it the label decides. The hub's change is applied the way a player would make it (click, or set the value and fire input and change), so
// the game's own handlers run and save it. data-party-skip keeps a bar button out of the banner.
(async () => {
  const HUB = "https://boardgames.beancryptomogul.workers.dev";
  const me = document.querySelector('script[src$="party-embed.js"]');
  const cfg = me.dataset;
  const load = () => {
    const s = document.createElement("script");
    s.src = cfg.app;
    if ("module" in cfg) s.type = "module";
    document.body.append(s);
  };
  const framed = parent !== window;
  if (!framed && !["localhost", "127.0.0.1"].includes(location.hostname)) return location.replace(`${HUB}/#game/${cfg.game}`);
  const ticket = new URLSearchParams(location.search).get("ticket");
  if (!ticket || !framed || !cfg.seat) return load();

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

  const on = (el, attr) => el.getAttribute(attr) === "true";
  const text = (el) => el.textContent.trim().replace(/\s+/g, " ");
  const picked = (o) => o.checked === true || on(o, "aria-pressed") || on(o, "aria-checked") || on(o, "aria-selected");
  const choices = (el) => { const marked = [...el.querySelectorAll("[data-party-option]")]; return marked.length ? marked : [...el.querySelectorAll("button, input[type=radio]")]; };
  // What a declared control is, and its state now. A choice made of buttons is numbered by position.
  const read = (el) => {
    const flip = "partyInvert" in el.dataset, button = el.tagName === "BUTTON" || el.getAttribute("role") === "switch";
    if (el.tagName === "INPUT" && el.type === "range") return { kind: "range", value: Number(el.value), min: Number(el.min || 0), max: Number(el.max || 100), step: Number(el.step || 1) };
    if (el.tagName === "INPUT") return { kind: "toggle", value: el.checked !== flip };
    if (el.tagName === "SELECT") return { kind: "choice", value: el.value, options: [...el.options].map((o) => ({ value: o.value, label: text(o) })) };
    if (!button) return { kind: "choice", value: String(choices(el).findIndex(picked)), options: choices(el).map((o, n) => ({ value: String(n), label: o.dataset.partyOption || o.getAttribute("aria-label") || text(o) })) };
    if (el.hasAttribute("aria-checked")) return { kind: "toggle", value: on(el, "aria-checked") !== flip };
    if (el.hasAttribute("aria-pressed")) return { kind: "toggle", value: on(el, "aria-pressed") !== flip };
    return { kind: "action", value: text(el) };
  };
  const write = (el, value) => {
    const now = read(el);
    if (now.kind === "toggle") { if (now.value !== !!value) el.click(); }
    else if (now.kind === "range" || el.tagName === "SELECT") {
      el.value = String(value);
      for (const type of ["input", "change"]) el.dispatchEvent(new Event(type, { bubbles: true }));
    } else if (now.kind === "choice") choices(el)[Number(value)]?.click();
  };

  // The game's own bar is hidden; its buttons (rules, sound, host menu items) are offered to the banner by label.
  // Seats, the host and the way back come from the party, so the game's own versions of those stay out of the banner.
  // So does a button that only opens the settings the page has declared: the hub draws those itself.
  const SKIP = /invite|copy|exit|leave|share|room code|remove|kick|lobby|host/i, OPENER = /settings|options|preferences|⚙/i;
  const controls = () => {
    const declared = [...document.querySelectorAll("[data-party-setting]")].map((el) => ({ el, label: el.dataset.partySetting, group: (el.dataset.partyGroup || "").toLowerCase(), ...read(el), disabled: !!el.disabled }));
    const mirrored = (bar ? [...document.querySelectorAll(`:is(${bar}) :is(button, [role=menuitem])`)] : [])
      .filter((el) => !el.closest("[data-party-setting], [data-party-skip], [hidden]") && el.tagName !== "SUMMARY")
      .map((el) => ({ el, label: (el.getAttribute("aria-label") || el.title || el.textContent).trim(), ...(el.hasAttribute("aria-pressed") ? { kind: "toggle", value: on(el, "aria-pressed") } : { kind: "action" }) }))
      .filter((c) => c.label && !SKIP.test(c.label) && !(declared.length && OPENER.test(c.label)));
    return [...declared, ...mirrored];
  };
  const status = () => (cfg.status ? [...document.querySelectorAll(cfg.status)] : []).map((el) => el.textContent.trim()).filter(Boolean);
  let last = "";
  const publish = () => {
    const items = controls().map(({ el, ...item }, i) => ({ i, ...item }));
    const next = JSON.stringify({ items, status: status() });
    if (next !== last) { last = next; tell({ type: "bar", ...JSON.parse(next) }); }
  };
  new MutationObserver(publish).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["aria-pressed", "aria-checked", "aria-selected", "aria-label", "title", "disabled", "hidden", "data-party-setting"] });
  // A value set from script (a slider filled in at startup) changes no attribute, so the hub also asks ("sync") when its
  // menu opens. The hub names the control by position and label; a list that changed in between is left alone.
  for (const type of ["input", "change"]) addEventListener(type, publish, true);
  addEventListener("message", (e) => {
    if (e.source !== parent || e.data?.source !== "party-banner") return;
    const c = controls()[e.data.i], named = c && (e.data.label === undefined || e.data.label === c.label);
    if (e.data.type === "click" && named) c.el.click();
    else if (e.data.type === "set" && named) write(c.el, e.data.value);
    publish();
  });
  publish();
})();
