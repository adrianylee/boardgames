// Element builder for the table HUD. No framework: panels rebuild from the model on every render.
export type Child = Node | string | number | null | undefined | false | Child[];
type Attrs = Record<string, unknown>;

const SVG_NS = 'http://www.w3.org/2000/svg';
const SVG_TAGS = new Set(['svg', 'g', 'path', 'circle', 'rect', 'line', 'text', 'polygon', 'polyline', 'ellipse', 'defs', 'title', 'use', 'linearGradient', 'stop']);

function append(parent: Node, c: Child): void {
  if (c === null || c === undefined || c === false) return;
  if (Array.isArray(c)) {
    for (const x of c) append(parent, x);
    return;
  }
  parent.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
}

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Attrs | null, ...kids: Child[]): HTMLElementTagNameMap[K];
export function h(tag: string, attrs?: Attrs | null, ...kids: Child[]): Element;
export function h(tag: string, attrs?: Attrs | null, ...kids: Child[]): Element {
  const svg = SVG_TAGS.has(tag);
  const el = svg ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'class') el.setAttribute('class', String(v));
    else if (k === 'value' && !svg) (el as HTMLInputElement).value = String(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of kids) append(el, c);
  return el;
}

/** Replace the children of `root`, keeping the scroll offset of every `[data-scroll]` descendant and the focused `[data-focus]` control. */
export function patch(root: Element, kids: Child): void {
  const scrolls = Array.from(root.querySelectorAll<HTMLElement>('[data-scroll]')).map((e) => [e.dataset.scroll!, e.scrollTop, e.scrollHeight - e.clientHeight - e.scrollTop] as const);
  const focused = (document.activeElement as HTMLElement | null)?.dataset?.focus ?? null;
  const frag = document.createDocumentFragment();
  append(frag, kids);
  root.replaceChildren(frag);
  for (const [name, top, fromBottom] of scrolls) {
    const e = root.querySelector<HTMLElement>(`[data-scroll="${name}"]`);
    if (e) e.scrollTop = e.dataset.stick === 'bottom' && fromBottom < 8 ? e.scrollHeight : top;
  }
  if (focused) root.querySelector<HTMLElement>(`[data-focus="${CSS.escape(focused)}"]`)?.focus();
}

export function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function storageSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode: remembering a panel state is a convenience */
  }
}

/** The red xN badge on a table-talk button; replaces any badge already there. */
export function pressBadge(button: HTMLElement, count: number): void {
  button.querySelector('.press-count')?.remove();
  const badge = Object.assign(document.createElement('span'), { className: 'press-count', textContent: `×${count}` });
  button.append(badge);
  setTimeout(() => badge.remove(), 2000);
}
