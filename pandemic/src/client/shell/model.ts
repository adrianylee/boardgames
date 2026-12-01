// Pure shell logic: room codes, invite links, boot and resume planning, host gating, draft display state.
// No DOM, no network, no storage access, so everything here is unit tested.
import { BASE_ROLES } from '../../engine/types.ts';
import type { GameView, RoleId } from '../../engine/types.ts';

export type Difficulty = 'introductory' | 'standard' | 'heroic';
export type RoleMode = 'random' | 'draft' | 'choose';

export const NAME_KEY = 'pandemic-name';
export const THEME_KEY = 'pandemic-theme';
export const seatKey = (code: string): string => `pandemic-seat-${code}`;
export const SEAT_KEY_PREFIX = seatKey('');

export const ROLE_IDS: readonly RoleId[] = BASE_ROLES;

/** One colour per seat: the four most mutually distinct role colours, so they share the pawn palette. */
import { SEAT_COLOURS } from '../cards/palette.ts';
export { SEAT_COLOURS };
export const seatColour = (seat: number): string => SEAT_COLOURS[((seat % 4) + 4) % 4]!;

export const DIFFICULTIES: ReadonlyArray<{ id: Difficulty; label: string; epidemics: number; blurb: string }> = [
  { id: 'introductory', label: 'Introductory', epidemics: 4, blurb: 'Four Epidemic cards. A gentler first outbreak season.' },
  { id: 'standard', label: 'Standard', epidemics: 5, blurb: 'Five Epidemic cards. The game as printed.' },
  { id: 'heroic', label: 'Heroic', epidemics: 6, blurb: 'Six Epidemic cards. Expect the world to burn.' },
];

export const TOUCH_MOVE = {
  label: 'Touch move',
  blurb: 'Once you play an action it stands: no undo and no end-of-turn confirmation.',
} as const;

export const ROLE_MODES: ReadonlyArray<{ id: RoleMode; label: string; blurb: string }> = [
  { id: 'random', label: 'Randomized', blurb: 'Roles are dealt at random when the game starts.' },
  { id: 'draft', label: 'Draft pick', blurb: 'Players pick in seat order. Each role can be taken once.' },
  { id: 'choose', label: 'Choose roles', blurb: 'Everyone picks freely and can change their mind. Each role once.' },
];

export interface PlayerRow {
  name: string;
  online: boolean;
  seat: number;
  role: RoleId | null;
}

/** The `state` frame the server sends (mirrors RoomView in src/room/room.ts plus serverNow). */
export interface RoomState {
  code: string;
  phase: 'lobby' | 'game';
  you: number;
  host: number;
  players: PlayerRow[];
  opts: { difficulty: Difficulty; roleMode: RoleMode; touchMove: boolean };
  draft: { turn: number | null; taken: RoleId[] };
  limits: { min: number; max: number };
  /** the server's own verdict: null when the host may start */
  canStart: string | null;
  waiting: number | null;
  game: GameView | null;
  log: Array<{ id: number; text: string }>;
  nudge: { id: number; from: number; to: number; count: number } | null;
  seq: number;
  canUndo: boolean;
  undoLabel: string | null;
  undone: { id: number; from: number; label: string } | null;
  serverNow?: number;
}

export type ClientMsg =
  | { type: 'opts'; difficulty?: Difficulty; roleMode?: RoleMode; touchMove?: boolean }
  | { type: 'undo' }
  | { type: 'pickRole'; role: RoleId | null }
  | { type: 'start' }
  | { type: 'act'; action: unknown }
  | { type: 'nudge' }
  | { type: 'sync' }
  | { type: 'remove'; seat: number }
  | { type: 'makeHost'; seat: number }
  | { type: 'lobby' }
  | { type: 'leave' };

// ---------- room codes and invite links ----------

export const ROOM_LEN = 4;

/** Accepts a bare code, a code in any case, a full invite link, or a `?room=` fragment. Returns '' when nothing usable. */
export function parseRoom(value: unknown): string {
  const text = String(value ?? '');
  const link = text.match(/[?&]room=([A-Za-z]{4})(?![A-Za-z])/);
  const raw = link ? link[1]! : text;
  return raw.toUpperCase().replace(/[^A-Z]/g, '').slice(0, ROOM_LEN);
}

export const isRoomCode = (v: string): boolean => /^[A-Z]{4}$/.test(v);

export function inviteUrl(code: string, origin: string): string {
  return new URL(`/?room=${code}`, origin).href;
}

export function cleanName(v: unknown): string {
  return String(v ?? '').replace(/\s+/g, ' ').trim();
}

/** Returns an error message, or null when the name is acceptable. */
export function nameError(name: string): string | null {
  if (!name) return 'Enter your name.';
  if (name.length > 20) return 'Names are 1 to 20 characters.';
  return null;
}

// ---------- boot and resume ----------

export type BootPlan =
  | { kind: 'resume'; code: string; token: string }
  | { kind: 'invite'; code: string }
  | { kind: 'fresh' };

/** `search` is location.search. A saved token for the invited room wins over showing the invite card. */
export function planBoot(search: string, tokenFor: (code: string) => string | null): BootPlan {
  const code = parseRoom(new URLSearchParams(search).get('room'));
  if (!isRoomCode(code)) return { kind: 'fresh' };
  const token = tokenFor(code);
  return token ? { kind: 'resume', code, token } : { kind: 'invite', code };
}

/** Rooms with a saved seat token, newest-looking first is not knowable, so keep a stable alphabetical order. */
export function savedRooms(storageKeys: readonly string[]): string[] {
  return storageKeys
    .filter((k) => k.startsWith(SEAT_KEY_PREFIX))
    .map((k) => k.slice(SEAT_KEY_PREFIX.length))
    .filter(isRoomCode)
    .sort();
}

/** Return links shown on the landing: all saved rooms normally, only the invited one (if any) in invite mode. */
export function returnLinks(saved: readonly string[], invite: string | null): string[] {
  return invite ? saved.filter((c) => c === invite) : [...saved];
}

export const FINAL_CLOSE: Readonly<Record<number, string>> = {
  4001: 'This seat was opened in another tab or window.',
  4002: 'The host removed you from the room.',
  4003: 'That room has closed.',
};

export const backoffMs = (tries: number): number => Math.min(10000, 400 * 2 ** Math.min(tries, 5));

// ---------- host gating ----------

export interface LobbyGate {
  isHost: boolean;
  /** difficulty and role mode rows are editable (the server enforces it again) */
  canEditOpts: boolean;
  canRemove: (seat: number) => boolean;
  canStart: boolean;
  note: string;
}

const listNames = (names: string[]): string =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

export function missingRolePlayers(s: RoomState): PlayerRow[] {
  return s.opts.roleMode === 'random' ? [] : s.players.filter((p) => !p.role);
}

export function lobbyGate(s: RoomState): LobbyGate {
  const isHost = s.you === s.host;
  const inLobby = s.phase === 'lobby';
  const n = s.players.length;
  const { min, max } = s.limits;
  const missing = missingRolePlayers(s);
  let blocker: string | null = null;
  if (n < min || n > max) blocker = `You need ${min} to ${max} players. Share the invite.`;
  else if (missing.length) {
    const who = listNames(missing.map((p) => p.name));
    blocker = s.opts.roleMode === 'draft'
      ? `Waiting for ${who} to draft a role.`
      : `${who} still ${missing.length === 1 ? 'needs' : 'need'} to choose a role.`;
  } else if (s.canStart) blocker = s.canStart;
  const canStart = isHost && inLobby && blocker === null;
  const note = !isHost ? 'Waiting for the host to start.' : blocker ?? 'Everyone is ready. Start when the table is here.';
  return { isHost, canEditOpts: isHost && inLobby, canRemove: (seat) => isHost && inLobby && seat !== s.you, canStart, note };
}

// ---------- draft and role display state ----------

export type DraftStatus =
  | { kind: 'random' }
  | { kind: 'yourPick'; seat: number }
  | { kind: 'waiting'; seat: number; name: string }
  | { kind: 'done' }
  | { kind: 'choose'; missing: number };

export function draftStatus(s: RoomState): DraftStatus {
  if (s.opts.roleMode === 'random') return { kind: 'random' };
  if (s.opts.roleMode === 'choose') return { kind: 'choose', missing: missingRolePlayers(s).length };
  const turn = s.draft.turn;
  if (turn === null) return { kind: 'done' };
  if (turn === s.you) return { kind: 'yourPick', seat: turn };
  return { kind: 'waiting', seat: turn, name: s.players[turn]?.name ?? 'Someone' };
}

export function draftHeadline(d: DraftStatus): string {
  switch (d.kind) {
    case 'random': return 'Roles are dealt at random when the game starts.';
    case 'yourPick': return 'Your pick. Choose a role.';
    case 'waiting': return `${d.name} is picking a role.`;
    case 'done': return 'Draft complete. Everyone has a role.';
    case 'choose': return d.missing ? `${d.missing} ${d.missing === 1 ? 'player has' : 'players have'} not chosen yet.` : 'Everyone has chosen a role.';
  }
}

export interface RoleSlot {
  role: RoleId;
  /** seat holding this role, or null */
  takenBy: number | null;
  mine: boolean;
  /** can this viewer take it now */
  pickable: boolean;
  /** can this viewer put it back (choose mode only) */
  clearable: boolean;
  /** shown on the card when it cannot be taken */
  reason: string;
}

export function roleSlots(s: RoomState): RoleSlot[] {
  const mode = s.opts.roleMode;
  const draftTurn = s.draft.turn;
  return ROLE_IDS.map((role) => {
    const holder = s.players.find((p) => p.role === role)?.seat ?? null;
    const mine = holder !== null && holder === s.you;
    const open = s.phase === 'lobby' && (mode === 'choose' || (mode === 'draft' && draftTurn === s.you));
    const pickable = open && holder === null;
    const clearable = s.phase === 'lobby' && mode === 'choose' && mine;
    let reason = '';
    if (!pickable && !clearable) {
      if (holder !== null && !mine) reason = `Taken by ${s.players[holder]?.name ?? 'another player'}`;
      else if (mine) reason = 'Your role';
      else if (mode === 'random') reason = 'Dealt at random';
      else if (mode === 'draft') reason = draftTurn === null ? 'Draft complete' : draftTurn === s.you ? '' : `Waiting for ${s.players[draftTurn]?.name ?? 'the next player'}`;
    }
    return { role, takenBy: holder, mine, pickable, clearable, reason };
  });
}

/** Message for the Touch move switch: the host flips it in the lobby; guests see it locked. */
export function touchMoveMessage(s: RoomState): ClientMsg | null {
  return lobbyGate(s).canEditOpts ? { type: 'opts', touchMove: !s.opts.touchMove } : null;
}

/** Message to send when a role card is activated, or null if nothing should be sent. */
export function pickMessage(slot: RoleSlot): ClientMsg | null {
  if (slot.pickable) return { type: 'pickRole', role: slot.role };
  if (slot.clearable) return { type: 'pickRole', role: null };
  return null;
}
