import { $, esc, morph, store } from './dom.ts';
import { heroGlobe, icon } from './art.ts';
import { NAME_KEY, cleanName, isRoomCode, nameError, parseRoom, returnLinks, savedRooms, seatKey } from './model.ts';
import { NetError } from './net.ts';
import type { Seat, Transport } from './net.ts';

interface LandingState {
  tab: 'create' | 'join';
  name: string;
  code: string;
  invite: string | null;
  busy: boolean;
  error: string;
}

const L: LandingState = { tab: 'create', name: '', code: '', invite: null, busy: false, error: '' };
let transport: Transport;
let onEnter: (seat: Seat) => void = () => {};
let onNewRoom: () => void = () => {};

export function initLanding(opts: { transport: Transport; onEnter: (seat: Seat) => void; onNewRoom: () => void; invite?: string | null; error?: string }): void {
  transport = opts.transport;
  onEnter = opts.onEnter;
  onNewRoom = opts.onNewRoom;
  L.name = store.get(NAME_KEY) ?? '';
  L.invite = opts.invite ?? null;
  L.code = L.invite ?? '';
  L.tab = L.invite ? 'join' : 'create';
  L.error = opts.error ?? '';
  L.busy = false;
}

export function renderLanding(): void {
  const root = $('#home');
  morph(root, `
    <section class="landing-grid">
      <div class="hero">
        <p class="eyebrow">A private table for 2 to 4 players</p>
        <h1 class="wordmark" aria-label="Pandemic"><span>PANDEMIC</span></h1>
        <p class="lede">Four diseases are spreading across the world. Move your team, treat the outbreaks and race to discover four cures before the board is lost.</p>
        <div class="hero-art" aria-hidden="true">${heroGlobe()}</div>
      </div>
      <div class="entry panel">${L.invite ? inviteCard() : entryCard()}</div>
    </section>`);
}

const nameField = (): string => `
  <label class="field"><span>Your name</span>
    <input id="f-name" name="name" maxlength="20" autocomplete="nickname" value="${esc(L.name)}" required placeholder="e.g. Dr. Rivera"></label>`;

const codeField = (locked: boolean): string => `
  <label class="field"><span>${locked ? 'Room' : 'Room code or invite link'}</span>
    <input id="f-code" name="code" class="code-input" autocomplete="off" autocapitalize="characters" spellcheck="false"
      value="${esc(L.code)}" ${locked ? 'readonly aria-readonly="true"' : ''} placeholder="ABCD"></label>`;

const errorLine = (): string => `<p class="alert" role="alert">${esc(L.error)}</p>`;

function entryCard(): string {
  const create = L.tab === 'create';
  const verb = create ? 'Create room' : 'Join room';
  const busy = create ? 'Creating…' : 'Joining…';
  return `
    <div class="seg" role="tablist" aria-label="Create or join">
      <button type="button" role="tab" id="tab-create" aria-selected="${create}" aria-controls="pane" data-act="tab" data-tab="create">Create room</button>
      <button type="button" role="tab" id="tab-join" aria-selected="${!create}" aria-controls="pane" data-act="tab" data-tab="join">Join room</button>
    </div>
    <form id="pane" class="pane" role="tabpanel" aria-labelledby="tab-${L.tab}" data-form="${L.tab}" novalidate>
      <h2 class="card-title">${create ? 'Start a private table' : 'Join a private table'}</h2>
      ${nameField()}
      ${create ? '' : codeField(false)}
      <button class="btn primary big wide" type="submit" ${L.busy ? 'disabled' : ''}>${L.busy ? busy : verb}</button>
      ${errorLine()}
    </form>
    ${returnSection()}`;
}

function inviteCard(): string {
  return `
    <h2 class="card-title">Join the table</h2>
    <form id="pane" class="pane" data-form="join" novalidate>
      ${codeField(true)}
      ${nameField()}
      <button class="btn primary big wide" type="submit" ${L.busy ? 'disabled' : ''}>${L.busy ? 'Joining…' : 'Join room'}</button>
      ${errorLine()}
    </form>
    ${returnSection()}
    <a class="quiet-link" href="/" data-act="new-room">Start a new room instead</a>`;
}

function returnSection(): string {
  const codes = returnLinks(savedRooms(store.keys()), L.invite);
  if (!codes.length) return '';
  return `<div class="returns">${codes.map((c) => `<button type="button" class="quiet-link" data-key="ret-${c}" data-act="return" data-code="${c}">${icon('exit', 16)} Return to room ${c}</button>`).join('')}</div>`;
}

function readForm(): void {
  const v = (id: string): string | null => (document.getElementById(id) as HTMLInputElement | null)?.value ?? null;
  const name = v('f-name'), code = v('f-code');
  if (name !== null) L.name = name;
  if (code !== null && !L.invite) L.code = parseRoom(code);
}

function fail(message: string, focusId?: string): void {
  L.error = message;
  L.busy = false;
  renderLanding();
  if (focusId) document.getElementById(focusId)?.focus();
}

async function submit(kind: 'create' | 'join'): Promise<void> {
  readForm();
  L.error = '';
  const name = cleanName(L.name);
  const nameProblem = nameError(name);
  if (nameProblem) return fail(nameProblem, 'f-name');
  if (kind === 'join' && !isRoomCode(L.code)) return fail('Room codes are 4 letters.', 'f-code');
  store.set(NAME_KEY, name);
  L.busy = true;
  renderLanding();
  try {
    const seat = kind === 'create' ? await transport.create(name) : await transport.join(L.code, name);
    L.busy = false;
    onEnter(seat);
  } catch (e) {
    const err = e as NetError;
    fail(err.status === 404 ? 'No room with that code. Check the letters.' : err.message || 'Could not enter the room.');
  }
}

async function returnTo(code: string): Promise<void> {
  const token = store.get(seatKey(code));
  try {
    if (!token) throw new NetError('missing', 404);
    onEnter(await transport.resume(code, token));
  } catch {
    store.del(seatKey(code));
    fail(`Room ${code} is no longer available.`);
  }
}

export function bindLanding(): void {
  const root = $('#home');
  root.addEventListener('submit', (e) => {
    const f = (e.target as Element).closest<HTMLElement>('form[data-form]');
    if (!f) return;
    e.preventDefault();
    void submit(f.dataset.form as 'create' | 'join');
  });
  root.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.id === 'f-code' && !L.invite) {
      const v = parseRoom(el.value);
      if (el.value !== v) el.value = v;
    }
    readForm();
  });
  root.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-act]');
    if (!el) return;
    if (el.dataset.act === 'tab') {
      readForm();
      L.tab = el.dataset.tab as 'create' | 'join';
      L.error = '';
      renderLanding();
      document.getElementById(`tab-${L.tab}`)?.focus();
    } else if (el.dataset.act === 'return') void returnTo(el.dataset.code!);
    else if (el.dataset.act === 'new-room') {
      e.preventDefault();
      L.invite = null; L.code = ''; L.tab = 'create'; L.error = '';
      onNewRoom();
      renderLanding();
    }
  });
  root.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (t.getAttribute('role') !== 'tab' || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    L.tab = L.tab === 'create' ? 'join' : 'create';
    renderLanding();
    document.getElementById(`tab-${L.tab}`)?.focus();
  });
}

/** Focus the right field after the first render: Join when an invite arrives with a remembered name, else the name box. */
export function focusLanding(): void {
  const join = document.querySelector<HTMLElement>('#pane button[type=submit]');
  if (L.invite && L.name && join) join.focus();
  else document.getElementById('f-name')?.focus();
}
