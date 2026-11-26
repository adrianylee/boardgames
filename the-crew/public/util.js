export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
  keys(prefix) { try { return Object.keys(localStorage).filter((k) => k.startsWith(prefix)); } catch { return []; } },
};

export const inviteUrl = (code) => new URL("/?room=" + code, location.origin).href;
export const roomFrom = (v) => {
  const m = String(v ?? "").match(/[?&]room=([A-Za-z]{4})/);
  return (m ? m[1] : String(v ?? "")).toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
};

export function ago(ms) {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

// Re-rendering by innerHTML would reset hand scroll, hover, focus and running animations on
// every state frame, so screens are patched in place. Children match by data-key, else by position.
export function morph(root, html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  morphChildren(root, tpl.content);
}
const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute("data-key") || n.id || "" : "");
const same = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && keyOf(a) === keyOf(b);

function morphNode(a, b) {
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !(a.tagName === "DETAILS" && name === "open")) a.removeAttribute(name);
  for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  const focused = document.activeElement === a;
  if (a.tagName === "INPUT") {
    if (a.type === "checkbox" || a.type === "radio") a.checked = b.hasAttribute("checked");
    else if (!focused) a.value = b.getAttribute("value") ?? "";
    return;
  }
  if (a.tagName === "TEXTAREA") { if (!focused) a.value = b.textContent; return; }
  morphChildren(a, b);
  if (a.tagName === "SELECT" && !focused) {
    const sel = [...b.options].find((o) => o.hasAttribute("selected"));
    if (sel) a.value = sel.value;
  }
}

function morphChildren(a, b) {
  const keyed = new Map();
  for (const c of a.childNodes) { const k = keyOf(c); if (k) keyed.set(k, c); }
  let cur = a.firstChild;
  for (const bn of [...b.childNodes]) {
    const k = keyOf(bn);
    let match = null;
    if (k) { const m = keyed.get(k); if (m && same(m, bn)) match = m; keyed.delete(k); }
    else if (cur && !keyOf(cur) && same(cur, bn)) match = cur;
    if (match) {
      if (match === cur) cur = cur.nextSibling;
      else a.insertBefore(match, cur);
      morphNode(match, bn);
    } else a.insertBefore(bn, cur);
  }
  while (cur) { const nx = cur.nextSibling; cur.remove(); cur = nx; }
}
