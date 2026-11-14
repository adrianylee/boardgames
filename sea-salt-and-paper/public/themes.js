// Theme loader shared by the game tables in this monorepo.
// /themes/index.json lists the themes. Each may name a stylesheet (loaded after the
// base styles) and an `art` map that swaps individual pieces for custom image files.
// See /themes/README.md for how to add one.
(() => {
  const KEY = (window.GAME_ID || "game") + "-theme";
  const T = {
    list: [], current: null, onchange: null,
    art(key) { return T.current?.art?.[key] ?? null; },
    async init() {
      try { T.list = await (await fetch("/themes/index.json", { cache: "no-cache" })).json(); } catch { T.list = []; }
      if (!T.list.length) T.list = [{ id: "default", name: "Default" }];
      let saved = null;
      try { saved = localStorage.getItem(KEY); } catch {}
      T.apply(T.list.find((t) => t.id === saved) ?? T.list[0], false);
    },
    set(id) {
      const t = T.list.find((x) => x.id === id);
      if (!t) return;
      try { localStorage.setItem(KEY, id); } catch {}
      T.apply(t, true);
    },
    apply(t, notify) {
      T.current = t;
      document.documentElement.dataset.theme = t.id;
      let link = document.getElementById("theme-css");
      if (t.css) {
        if (!link) { link = document.createElement("link"); link.rel = "stylesheet"; link.id = "theme-css"; document.head.append(link); }
        link.href = t.css;
      } else link?.remove();
      if (notify) T.onchange?.(t);
    },
    // Markup for the picker inside a settings dialog.
    pickerHTML() {
      return `<div class="theme-list">${T.list.map((t) => `<button type="button" class="theme-opt ${t.id === T.current.id ? "on" : ""}" data-theme-id="${t.id}" aria-pressed="${t.id === T.current.id}">
        <span class="swatches">${(t.swatches ?? []).map((c) => `<i style="background:${c}"></i>`).join("")}</span>
        <b>${t.name}</b><small>${t.description ?? ""}</small></button>`).join("")}</div>`;
    },
  };
  window.Themes = T;
})();
