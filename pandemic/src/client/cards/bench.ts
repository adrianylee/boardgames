import { CITIES, DISEASES } from '../../data/map.ts';
import { BASE_ROLES } from '../../engine/types.ts';
import { EVENT_IDS } from '../../legacy/ids.ts';
import { EVENT_INFO, ROLE_INFO, cardBack, cardFace, diseaseIcon, eventIcon, miniMap, roleIcon, skullIcon } from './api.ts';
import { biohazardIcon } from './icons.ts';
import { cureMarker, microbeIcon } from './api.ts';
import type { CureStatus } from './api.ts';

const BASE_EVENTS = EVENT_IDS.filter((e) => e in EVENT_INFO);

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function section(stage: HTMLElement, title: string, ...kids: Node[]): HTMLElement {
  const s = el('section', 'sec');
  s.append(el('h2', '', title));
  const row = el('div', 'row');
  row.append(...kids);
  s.append(row);
  stage.append(s);
  return row;
}

function labelled(node: Node, label: string): HTMLElement {
  const f = el('figure');
  f.append(node, el('figcaption', '', label));
  return f;
}

function build(stage: HTMLElement): void {
  const W = 132;
  for (const size of [24, 48, 96]) section(stage, `Microbes at ${size}px`, ...DISEASES.map((d) => labelled(microbeIcon(d, size), d)));
  const states: CureStatus[] = ['uncured', 'cured', 'eradicated'];
  for (const size of [28, 56, 120]) section(stage, `Cure markers at ${size}px`, ...DISEASES.flatMap((d) => states.map((s) => labelled(cureMarker(d, s, size), `${d} ${s}`))));
  section(stage, 'Legend', ...DISEASES.map((d) => labelled(diseaseIcon(d, 56), d)), labelled(skullIcon(56), 'skull'), labelled(biohazardIcon(56), 'epidemic'));

  const roles = BASE_ROLES.map((r) => {
    const f = labelled(roleIcon(r, 64), ROLE_INFO[r].name);
    f.title = `${ROLE_INFO[r].name}\n${ROLE_INFO[r].summary}\n\n${ROLE_INFO[r].abilities.join('\n')}`;
    return f;
  });
  section(stage, 'Roles (hover for tooltip text)', ...roles);

  const info = BASE_EVENTS.map((e) => labelled(eventIcon(e, 64), EVENT_INFO[e]?.name ?? e));
  section(stage, 'Event icons', ...info);

  section(stage, 'Event cards', ...BASE_EVENTS.map((e) => cardFace({ kind: 'event', event: e }, { width: 190, playable: true })));
  section(
    stage,
    'Special faces and backs',
    cardFace({ kind: 'epidemic', n: 1 }, { width: 190 }),
    cardBack('player', { width: 190 }),
    cardBack('infection', { width: 190 }),
    labelled(cardFace({ kind: 'city', city: 'paris' }, { width: 190, selected: true, ring: '#ff7ad9' }), 'selected, viewer ring'),
    labelled(cardFace({ kind: 'city', city: 'tokyo' }, { width: 190, disabled: true }), 'disabled'),
    labelled(cardFace({ kind: 'event', event: 'airlift' }, { width: 190, disabled: true, playable: true }), 'event disabled'),
  );

  section(stage, 'Mini maps', miniMap('sydney', { width: 300 }), miniMap('london', { width: 300, colour: '#ff7ad9' }), miniMap('losAngeles', { width: 300 }));

  for (const d of DISEASES) {
    section(stage, `City cards, ${d}`, ...CITIES.filter((c) => c.color === d).map((c) => cardFace({ kind: 'city', city: c.id }, { width: W })));
  }
  section(stage, 'Infection cards', ...CITIES.filter((_, i) => i % 3 === 0).map((c) => cardFace({ kind: 'infection', city: c.id }, { width: W })));
}

const stages: Array<[string, string]> = [['light', 'light'], ['dark', 'dark']];
const only = new URLSearchParams(location.search).get('stage');
for (const [name, cls] of stages) {
  if (only && only !== name) continue;
  const stage = el('div', `stage ${cls}`);
  stage.append(el('h1', '', `Pandemic cards, ${name} surroundings`));
  build(stage);
  document.body.append(stage);
}
