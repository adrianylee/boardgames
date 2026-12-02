// Theme loader shared by the game tables in this monorepo.
// /themes/index.json lists the themes. Each may name a stylesheet (loaded after the base styles),
// scripts (`js`, loaded once, in order) that register a kit of card art and table effects under
// window.ThemeKits[kit], and an `art` map that swaps individual pieces for custom image files.
// See /themes/README.md for how to add one.
(() => {
  // A new key whenever the default theme changes on purpose, so every device starts on the new default
  // once (a choice saved under an older key is ignored).
  const KEY = (window.GAME_ID || "game") + "-theme" + (window.THEME_EPOCH ? "-" + window.THEME_EPOCH : "");
  const loaded = new Map();
  const script = (src) => {
    if (!loaded.has(src)) loaded.set(src, new Promise((ok, bad) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => bad(Error("Could not load " + src)); document.body.append(s); }));
    return loaded.get(src);
  };
  const T = {
    list: [], current: null, onchange: null,
    art(key) { return T.current?.art?.[key] ?? null; },
    // The active theme's kit, once its scripts have loaded.
    kit() { return (T.current?.kit && window.ThemeKits?.[T.current.kit]) || null; },
    async init() {
      try { T.list = await (await fetch("/themes/index.json", { cache: "no-cache" })).json(); } catch { T.list = []; }
      if (!T.list.length) T.list = [{ id: "default", name: "Default" }];
      let saved = null;
      try { saved = localStorage.getItem(KEY); } catch {}
      await T.apply(T.list.find((t) => t.id === saved) ?? T.list[0], false);
    },
    async set(id) {
      const t = T.list.find((x) => x.id === id);
      if (!t) return;
      try { localStorage.setItem(KEY, id); } catch {}
      await T.apply(t, true);
    },
    // Resolves once the theme's stylesheet and scripts are in, so the render that follows is styled
    // and card names are measured against the right fonts and sizes.
    async apply(t, notify) {
      let link = document.getElementById("theme-css"), css = null;
      if (t.css) {
        if (!link) { link = document.createElement("link"); link.rel = "stylesheet"; link.id = "theme-css"; document.head.append(link); }
        if (link.getAttribute("href") !== t.css) css = new Promise((ok) => { link.onload = link.onerror = ok; link.href = t.css; });
      } else link?.remove();
      try { for (const src of t.js ?? []) await script(src); } catch (e) { console.error(e); }
      await css;
      T.current = t;
      document.documentElement.dataset.theme = t.id;
      if (notify) T.onchange?.(t);
      requestAnimationFrame(() => window.fitNames?.());
    },
    // Markup for the picker inside a settings dialog.
    pickerHTML() {
      return `<div class="theme-list">${T.list.map((t) => `<button type="button" class="theme-opt ${t.id === T.current.id ? "on" : ""}" data-theme-id="${t.id}" data-party-option="${t.name}" aria-pressed="${t.id === T.current.id}">
        <span class="swatches">${(t.swatches ?? []).map((c) => `<i style="background:${c}"></i>`).join("")}</span>
        <b>${t.name}</b><small>${t.description ?? ""}</small></button>`).join("")}</div>`;
    },
  };
  window.Themes = T;
})();
