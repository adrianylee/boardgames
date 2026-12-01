import { $, confirmDialog, esc, morph } from './dom.ts';
import { icon } from './art.ts';
import {
  DIFFICULTIES, ROLE_MODES, TOUCH_MOVE, draftHeadline, draftStatus, inviteUrl, lobbyGate, pickMessage, roleSlots, seatColour, touchMoveMessage,
} from './model.ts';
import type { ClientMsg, Difficulty, RoleMode, RoleSlot, RoomState } from './model.ts';
import { roleIconHtml, roleInfo } from './roles.ts';

export interface LobbyCtx {
  send(msg: ClientMsg): boolean;
  state(): RoomState | null;
  error(): string;
}

export function renderLobby(s: RoomState, error: string): void {
  const gate = lobbyGate(s);
  const draft = draftStatus(s);
  const picking = s.opts.roleMode !== 'random';
  morph($('#lobby'), `
    <section class="lobby-card panel">
      <header class="lobby-head">
        <div><p class="eyebrow">Briefing room</p><h1 class="display">Pandemic</h1></div>
        <div class="code-box"><small>Room code</small><b class="code">${s.code}</b></div>
      </header>
      <div class="share">
        <input readonly value="${esc(inviteUrl(s.code, location.origin))}" aria-label="Invite link" id="shareInput">
        <button type="button" class="btn" data-act="copy-invite">${icon('link', 18)} Copy invite</button>
      </div>
      <div class="lobby-grid">
        <section aria-labelledby="seatsTitle">
          <h2 class="section-title" id="seatsTitle">At the table <small>${s.players.length}/${s.limits.max}</small></h2>
          <ul class="seat-list">
            ${s.players.map((p) => seatRow(s, p.seat, gate.canRemove(p.seat))).join('')}
            ${Array.from({ length: Math.max(0, s.limits.max - s.players.length) }, (_, i) => `<li class="seat open" data-key="open-${i}"><span class="dot"></span><span class="nm">Open seat</span></li>`).join('')}
          </ul>
        </section>
        <section aria-labelledby="setupTitle" class="setup">
          <h2 class="section-title" id="setupTitle">Game setup ${gate.isHost ? '' : `<small class="lock">${icon('lock', 12)} Host sets these</small>`}</h2>
          ${optGroup('Difficulty', 'Epidemic cards shuffled into the player deck.', 'difficulty', DIFFICULTIES.map((d) => ({ id: d.id, label: d.label, tag: `${d.epidemics} epidemics`, blurb: d.blurb })), s.opts.difficulty, gate.canEditOpts)}
          ${optGroup('Role selection', 'How each player gets a role.', 'roleMode', ROLE_MODES.map((m) => ({ id: m.id, label: m.label, tag: '', blurb: m.blurb })), s.opts.roleMode, gate.canEditOpts)}
          ${touchMoveRow(s.opts.touchMove, gate.canEditOpts)}
        </section>
      </div>
      ${picking ? rolePicker(s, draft) : `<p class="role-note">${esc(draftHeadline(draft))}</p>`}
      <footer class="lobby-foot">
        <p class="note" id="lobbyNote">${esc(gate.note)}</p>
        <p class="alert" role="alert">${esc(error)}</p>
        ${gate.isHost ? `<button type="button" class="btn primary big" data-act="start" ${gate.canStart ? '' : 'disabled'}>Start game</button>` : ''}
      </footer>
    </section>`);
}

function seatRow(s: RoomState, seat: number, removable: boolean): string {
  const p = s.players[seat]!;
  const me = seat === s.you;
  const picking = s.draft.turn === seat && s.opts.roleMode === 'draft';
  const role = p.role ? roleInfo(p.role) : null;
  return `<li class="seat ${p.online ? '' : 'away'} ${picking ? 'picking' : ''}" data-key="seat-${seat}-${esc(p.name)}">
    <span class="dot" style="background:${seatColour(seat)}" title="${p.online ? 'Online' : 'Away'}"></span>
    <span class="nm">${esc(p.name)}${me ? ' <small>(you)</small>' : ''}</span>
    ${seat === s.host ? `<span class="tag host">${icon('crown', 12)} Host</span>` : ''}
    ${p.online ? '' : '<span class="tag">away</span>'}
    ${picking ? '<span class="tag pick">picking</span>' : ''}
    ${role ? `<span class="role-chip" style="--rc:${role.colour}" title="${esc(role.name)}"><i></i>${esc(role.name)}</span>` : ''}
    ${removable ? `<button type="button" class="btn sm danger-ghost" data-act="remove" data-seat="${seat}" aria-label="Remove ${esc(p.name)}">Remove</button>` : ''}
  </li>`;
}

interface Opt { id: string; label: string; tag: string; blurb: string }

function optGroup(title: string, hint: string, key: 'difficulty' | 'roleMode', opts: Opt[], selected: string, editable: boolean): string {
  return `<div class="opt-group" role="radiogroup" aria-label="${esc(title)}" data-key="grp-${key}">
    <div class="opt-head"><b>${esc(title)}</b><small>${esc(hint)}</small></div>
    ${opts.map((o) => `<button type="button" role="radio" class="opt" aria-checked="${o.id === selected}" data-act="opt" data-key="opt-${key}-${o.id}" data-opt="${key}" data-val="${o.id}" ${editable ? '' : 'disabled'}>
      <span class="radio" aria-hidden="true"></span>
      <span class="opt-text"><span class="opt-title">${esc(o.label)}${o.tag ? ` <em>${esc(o.tag)}</em>` : ''}</span><small>${esc(o.blurb)}</small></span>
    </button>`).join('')}
  </div>`;
}

function touchMoveRow(on: boolean, editable: boolean): string {
  return `<div class="opt-group" data-key="grp-touchMove">
    <div class="opt-head"><b>Turn rules</b><small>Undo and Confirm turn let players try a move before committing.</small></div>
    <button type="button" role="switch" class="opt" aria-checked="${on}" data-act="touch" data-key="opt-touchMove" ${editable ? '' : 'disabled'}>
      <span class="switch" aria-hidden="true"></span>
      <span class="opt-text"><span class="opt-title">${esc(TOUCH_MOVE.label)} <em>${on ? 'On' : 'Off'}</em></span><small>${esc(TOUCH_MOVE.blurb)}</small></span>
    </button>
  </div>`;
}

function rolePicker(s: RoomState, draft: ReturnType<typeof draftStatus>): string {
  const mine = draft.kind === 'yourPick';
  return `<section class="roles" aria-labelledby="rolesTitle">
    <div class="roles-head">
      <h2 class="section-title" id="rolesTitle">Roles</h2>
      <p class="turn-line ${mine ? 'mine' : ''}" aria-live="polite">${esc(draftHeadline(draft))}</p>
    </div>
    <div class="role-grid">${roleSlots(s).map((slot) => roleCard(s, slot)).join('')}</div>
  </section>`;
}

function roleCard(s: RoomState, slot: RoleSlot): string {
  const info = roleInfo(slot.role);
  const holder = slot.takenBy === null ? null : s.players[slot.takenBy];
  const state = slot.mine ? 'mine' : holder ? 'taken' : slot.pickable ? 'open' : 'locked';
  const action = slot.pickable
    ? `<button type="button" class="btn sm primary" data-act="pick" data-role="${slot.role}">Pick</button>`
    : slot.clearable ? `<button type="button" class="btn sm ghost" data-act="pick" data-role="${slot.role}">Clear</button>` : '';
  const status = holder
    ? `<span class="holder"><i class="dot" style="background:${seatColour(holder.seat)}"></i>${slot.mine ? 'You' : esc(holder.name)}</span>`
    : `<span class="holder free">${slot.pickable ? 'Available' : esc(slot.reason || 'Available')}</span>`;
  return `<article class="role ${state}" data-key="role-${slot.role}" style="--rc:${info.colour}" aria-label="${esc(info.name)}">
    <header><span class="role-icon">${roleIconHtml(slot.role, 40)}</span><div><h3>${esc(info.name)}</h3><p>${esc(info.summary)}</p></div></header>
    <ul class="abil">${info.abilities.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
    <footer>${status}${action}</footer>
  </article>`;
}

export function bindLobby(ctx: LobbyCtx, copyInvite: () => void): void {
  $('#lobby').addEventListener('click', async (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-act]');
    if (!el || (el as HTMLButtonElement).disabled) return;
    const s = ctx.state();
    if (!s) return;
    switch (el.dataset.act) {
      case 'copy-invite': copyInvite(); break;
      case 'start': ctx.send({ type: 'start' }); break;
      case 'opt': {
        const val = el.dataset.val!;
        ctx.send(el.dataset.opt === 'difficulty' ? { type: 'opts', difficulty: val as Difficulty } : { type: 'opts', roleMode: val as RoleMode });
        break;
      }
      case 'touch': {
        const msg = touchMoveMessage(s);
        if (msg) ctx.send(msg);
        break;
      }
      case 'pick': {
        const slot = roleSlots(s).find((r) => r.role === el.dataset.role);
        const msg = slot && pickMessage(slot);
        if (msg) ctx.send(msg);
        break;
      }
      case 'remove': {
        const seat = Number(el.dataset.seat);
        const name = s.players[seat]?.name ?? 'this player';
        if (await confirmDialog('Remove player?', `Remove ${esc(name)} from the room? They can rejoin with the invite link.`, 'Remove player', true)) ctx.send({ type: 'remove', seat });
        break;
      }
    }
  });
}
