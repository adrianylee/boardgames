export const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T => root.querySelector(sel) as T;

export const store = {
  get(k: string): string | null {
    try { return localStorage.getItem(k); } catch { return null; }
  },
  set(k: string, v: string): void {
    try { localStorage.setItem(k, v); } catch { /* storage blocked */ }
  },
  del(k: string): void {
    try { localStorage.removeItem(k); } catch { /* storage blocked */ }
  },
  keys(): string[] {
    try { return Object.keys(localStorage); } catch { return []; }
  },
};

// Patch a screen in place instead of replacing innerHTML, so focus, hover and running animations
// survive every state frame. Children match by data-key or id, else by position.
export function morph(root: Element, html: string): void {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  morphChildren(root, tpl.content);
}
const keyOf = (n: Node): string => (n.nodeType === 1 ? (n as Element).getAttribute('data-key') || (n as Element).id || '' : '');
const same = (a: Node, b: Node): boolean => a.nodeType === b.nodeType && a.nodeName === b.nodeName && keyOf(a) === keyOf(b);

function morphNode(a: Node, b: Node): void {
  if (a.nodeType !== 1) {
    if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
    return;
  }
  const ea = a as Element, eb = b as Element;
  for (const { name } of Array.from(ea.attributes)) if (!eb.hasAttribute(name)) ea.removeAttribute(name);
  for (const { name, value } of Array.from(eb.attributes)) if (ea.getAttribute(name) !== value) ea.setAttribute(name, value);
  const focused = document.activeElement === a;
  if (ea.tagName === 'INPUT') {
    const input = ea as HTMLInputElement;
    if (input.type === 'checkbox' || input.type === 'radio') input.checked = eb.hasAttribute('checked');
    else if (!focused) input.value = eb.getAttribute('value') ?? '';
    return;
  }
  morphChildren(ea, eb);
}

function morphChildren(a: Node, b: Node): void {
  const keyed = new Map<string, Node>();
  for (const c of Array.from(a.childNodes)) { const k = keyOf(c); if (k) keyed.set(k, c); }
  let cur: Node | null = a.firstChild;
  for (const bn of Array.from(b.childNodes)) {
    const k = keyOf(bn);
    let match: Node | null = null;
    if (k) {
      const m = keyed.get(k);
      if (m && same(m, bn)) match = m;
      keyed.delete(k);
    } else if (cur && !keyOf(cur) && same(cur, bn)) match = cur;
    if (match) {
      if (match === cur) cur = cur.nextSibling;
      else a.insertBefore(match, cur);
      morphNode(match, bn);
    } else a.insertBefore(bn, cur);
  }
  while (cur) { const nx: Node | null = cur.nextSibling; a.removeChild(cur); cur = nx; }
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string): void {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

/** Native <dialog> modal. Resolves with the id of the button pressed, or 'cancel'. */
export function dialog(opts: { title: string; body: string; actions?: Array<{ id: string; label: string; cls?: string }>; cls?: string }): Promise<string> {
  const dlg = $<HTMLDialogElement>('#dlg');
  if (dlg.open) dlg.close('cancel');
  dlg.className = `dlg ${opts.cls ?? ''}`;
  const actions = opts.actions ?? [{ id: 'ok', label: 'Got it', cls: 'primary' }];
  $('#dlgBody').innerHTML = `
    <form method="dialog" class="dlg-form">
      <header class="dlg-head"><h2 id="dlgTitle">${opts.title}</h2><button type="submit" value="cancel" class="icon-btn" aria-label="Close">&times;</button></header>
      <div class="dlg-content">${opts.body}</div>
      <footer class="dlg-actions">${actions.map((a) => `<button type="submit" class="btn ${a.cls ?? ''}" value="${a.id}">${a.label}</button>`).join('')}</footer>
    </form>`;
  return new Promise((resolve) => {
    dlg.addEventListener('close', () => resolve(dlg.returnValue || 'cancel'), { once: true });
    dlg.returnValue = '';
    dlg.showModal();
  });
}

export const confirmDialog = async (title: string, body: string, ok: string, danger = false): Promise<boolean> =>
  (await dialog({ title, body: `<p>${body}</p>`, cls: danger ? 'danger' : '', actions: [{ id: 'no', label: 'Cancel', cls: 'ghost' }, { id: 'yes', label: ok, cls: danger ? 'danger' : 'primary' }] })) === 'yes';
