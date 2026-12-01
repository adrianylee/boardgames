import { $, esc } from "./util.js";
import { play } from "./sound.js";

// Shared session state. `S` is the latest server view; `ui` holds client-only choices
// (selected card, comm picking, tray open, held trick) that must survive re-renders.
export const app = {
  seat: null, S: null, skew: 0, status: "offline", error: "", conn: null,
  ui: { sel: null, commPick: false, trayOpen: false, hold: null, handRects: {}, jump: "", predict: {}, saveName: "", savePin: "", rename: null, showHistory: false },
};
const hooks = { render: () => {}, send: () => false };
export const setHooks = (h) => Object.assign(hooks, h);
export const rerender = () => hooks.render();
export function send(msg) {
  app.error = "";
  if (!hooks.send(msg)) { app.error = "Not connected. Reconnecting..."; rerender(); }
}

export const me = () => app.S?.you ?? -1;
export const isHost = () => app.S && app.S.host === app.S.you;
export const nameOf = (i) => app.S?.players[i]?.name ?? "?";
export const youOr = (i, cap = false) => (i === me() ? (cap ? "You" : "you") : esc(nameOf(i)));

let toastTimer = null;
export function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
}
export function announce(msg) { $("#announce").textContent = msg; }

// One <dialog> serves every modal. The body is rebuilt per open; onAction gets the clicked
// data-dlg value and the form, and returns false to keep the dialog open.
let current = null;
export function openDialog({ title, body, actions = [], onAction, onOpen, cls = "" }) {
  const dlg = $("#dlg");
  if (dlg.open) dlg.close("replaced");
  dlg.className = "dlg " + cls;
  $("#dlgBody").innerHTML = `
    <form method="dialog" class="dlg-form" novalidate>
      <header class="dlg-head"><h2 id="dlgTitle">${title}</h2>
        <button type="button" class="icon-btn" data-dlg="close" aria-label="Close">&times;</button></header>
      <div class="dlg-content">${body}</div>
      ${actions.length ? `<footer class="dlg-actions">${actions.map((a) => `<button type="${a.submit ? "submit" : "button"}" class="btn ${a.cls ?? ""}" data-dlg="${a.id}" value="${a.id}">${a.label}</button>`).join("")}</footer>` : ""}
    </form>`;
  const form = $("form", dlg);
  current = { onAction };
  const handle = async (id) => {
    play("click");
    if (id === "close") return dlg.close("cancel");
    const keep = await onAction?.(id, form);
    if (keep !== false && dlg.open) dlg.close(id);
  };
  form.addEventListener("click", (e) => {
    const b = e.target.closest("[data-dlg]");
    if (!b || b.type === "submit") return;
    e.preventDefault();
    handle(b.dataset.dlg);
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const def = actions.find((a) => a.submit);
    handle(e.submitter?.dataset.dlg ?? def?.id);
  });
  dlg.showModal();
  onOpen?.(dlg);
  return dlg;
}
export const closeDialog = () => $("#dlg").open && $("#dlg").close();
export const dialogOpen = () => $("#dlg").open;

export function confirmDialog({ title, body, ok = "Confirm", danger = false }) {
  return new Promise((resolve) => {
    let answer = false;
    const dlg = openDialog({
      title, body: `<p>${body}</p>`, cls: danger ? "danger" : "",
      actions: [{ id: "no", label: "Cancel", cls: "ghost" }, { id: "yes", label: ok, cls: danger ? "danger" : "primary", submit: true }],
      onAction: (id) => { answer = id === "yes"; },
    });
    dlg.addEventListener("close", () => resolve(answer), { once: true });
  });
}
