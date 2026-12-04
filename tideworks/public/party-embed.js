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
// These clients own their audio buses or have no audio at all.
const nativeVolumeGames = new Set([
  "bomb-busters", "cactus", "cryptid", "el-grande", "hot-streak", "king-of-tokyo",
  "last-call", "magical-athlete", "pandemic", "porkerface", "the-crew",
]);
const silentGames = new Set(["avalon", "ink-atlas", "modern-art", "scrabble", "the-gang", "the-mind"]);

function installGameVolume(game) {
  const key = "party-volume:" + game;
  const valid = (value) => Number.isInteger(value) && value >= 0 && value <= 100;
  const read = (saved) => saved !== null && saved !== "" && valid(Number(saved)) ? Number(saved) : 100;
  let value = 100;
  try { value = read(localStorage.getItem(key)); } catch {}

  // Route only the live context's final output through the player gain.
  // Offline rendering and internal game buses keep their original wiring.
  const outputs = new WeakMap();
  const activeOutputs = new Set();
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (window.AudioNode && Context) {
    const { connect, disconnect } = window.AudioNode.prototype;
    window.AudioNode.prototype.connect = function (destination, ...ports) {
      const context = this.context;
      if (!(context instanceof Context) || destination !== context.destination) {
        return connect.call(this, destination, ...ports);
      }
      let output = outputs.get(context);
      if (!output) {
        output = context.createGain();
        output.gain.value = value / 100;
        connect.call(output, destination);
        outputs.set(context, output);
        activeOutputs.add(output);
        context.addEventListener("statechange", () => {
          if (context.state === "closed") activeOutputs.delete(output);
        });
      }
      connect.call(this, output, ...ports);
      return destination;
    };
    window.AudioNode.prototype.disconnect = function (...args) {
      const [destination, ...ports] = args;
      const output = outputs.get(this.context);
      if (output && destination === this.context.destination) return disconnect.call(this, output, ...ports);
      return disconnect.apply(this, args);
    };
  }

  // Direct media clips keep their own nominal volume, including game fades.
  const nominalLevels = new WeakMap();
  const playing = new Set();
  const media = window.HTMLMediaElement?.prototype;
  const volume = media && Object.getOwnPropertyDescriptor(media, "volume");
  const applyMedia = (el) => {
    if (!nominalLevels.has(el)) nominalLevels.set(el, volume.get.call(el));
    volume.set.call(el, nominalLevels.get(el) * value / 100);
  };
  const track = (el) => {
    if (playing.has(el)) return;
    playing.add(el);
    const forget = () => {
      playing.delete(el);
      el.removeEventListener("ended", forget);
      el.removeEventListener("pause", forget);
      el.removeEventListener("emptied", forget);
    };
    el.addEventListener("ended", forget);
    el.addEventListener("pause", forget);
    el.addEventListener("emptied", forget);
  };
  if (volume?.configurable) {
    Object.defineProperty(media, "volume", {
      ...volume,
      get() { return nominalLevels.get(this) ?? volume.get.call(this); },
      set(level) {
        const number = Number(level);
        if (!Number.isFinite(number) || number < 0 || number > 1) return volume.set.call(this, level);
        nominalLevels.set(this, number);
        applyMedia(this);
      },
    });
    const play = media.play;
    media.play = function (...args) {
      applyMedia(this);
      const result = play.apply(this, args);
      if (!this.paused) track(this);
      return result;
    };
    document.addEventListener("play", ({ target }) => {
      if (!(target instanceof window.HTMLMediaElement)) return;
      applyMedia(target);
      track(target);
    }, true);
  }

  const apply = (next) => {
    value = next;
    for (const output of activeOutputs) {
      if (output.context.state !== "closed") output.gain.setTargetAtTime(next / 100, output.context.currentTime, 0.01);
    }
    for (const el of playing) applyMedia(el);
  };
  addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) apply(read(event.newValue));
  });
  return {
    get value() { return value; },
    set(next) {
      if (!valid(next)) return;
      apply(next);
      try { localStorage.setItem(key, String(next)); } catch {}
    },
  };
}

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
  const gameVolume = nativeVolumeGames.has(cfg.game) || silentGames.has(cfg.game) ? null : installGameVolume(cfg.game);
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
  const audioControl = ({ group, label }) => group === "sound" || group === "music" ||
    /^(?:(?:game )?(?:sound(?: effects?)?|audio|sfx|music)(?: on| off)?|nudge bell|(?:mute|unmute)(?: game)? (?:sound(?:s| effects)?|music)|turn (?:sounds?|music) (?:on|off))$/i.test(label);
  const controls = () => {
    const declared = [...document.querySelectorAll("[data-party-setting]")].map((el) => ({ el, label: el.dataset.partySetting, group: (el.dataset.partyGroup || "").toLowerCase(), ...read(el), disabled: !!el.disabled }));
    const mirrored = (bar ? [...document.querySelectorAll(`:is(${bar}) :is(button, [role=menuitem])`)] : [])
      .filter((el) => !el.closest("[data-party-setting], [data-party-skip], [hidden]") && el.tagName !== "SUMMARY")
      .map((el) => ({ el, label: (el.getAttribute("aria-label") || el.title || el.textContent).trim(), ...(el.hasAttribute("aria-pressed") ? { kind: "toggle", value: on(el, "aria-pressed") } : { kind: "action" }) }))
      .filter((c) => c.label && !SKIP.test(c.label) && !(declared.length && OPENER.test(c.label)));
    const items = [...declared, ...mirrored];
    const audio = items.filter(audioControl);
    const legacy = audio.filter((item) => item.kind !== "range");
    if (!gameVolume) return items.filter((item) => !legacy.includes(item));
    const toggle = legacy.find((item) => item.kind === "toggle" && !item.disabled);
    const slider = {
      label: "Effects volume", group: "sound", kind: "range",
      value: toggle && !toggle.value ? 0 : gameVolume.value, min: 0, max: 100, step: 1,
      apply(value) {
        if (!Number.isInteger(value) || value < 0 || value > 100) return;
        gameVolume.set(value);
        if (value > 0 && toggle && !toggle.value) toggle.el.click();
      },
    };
    return [slider, ...items.filter((item) => !legacy.includes(item))];
  };
  const status = () => (cfg.status ? [...document.querySelectorAll(cfg.status)] : []).map((el) => el.textContent.trim()).filter(Boolean);
  let last = "";
  const publish = () => {
    const items = controls().map(({ el, apply, ...item }, i) => ({ i, ...item }));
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
    if (e.data.type === "click" && named) c.el?.click();
    else if (e.data.type === "set" && named) {
      if (c.apply) c.apply(e.data.value);
      else write(c.el, e.data.value);
    }
    publish();
  });
  publish();
})();
