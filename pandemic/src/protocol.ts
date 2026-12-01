// FROZEN CONTRACT between server and client (JSON over WebSocket).
import type { Action, GameView, RoleId, PlayerId } from './engine/types.ts';
import type { Campaign, LegacyCommand } from './legacy/types.ts';
import type { EventId } from './legacy/ids.ts';

export type RoomMode = 'base' | 'legacy';
/** lobby: seating. playing: game running. between: legacy upgrades/legacy deck steps after a game. */
export type RoomPhase = 'lobby' | 'playing' | 'between';

export interface MemberInfo {
  memberId: PlayerId;
  name: string;
  online: boolean;
  isHost: boolean;
  role?: RoleId;
  characterId?: string;
}

export interface RoomSummary {
  roomId: string;
  name: string;
  mode: RoomMode;
  /** legacy rooms are the two fixed campaign slots */
  slot?: 1 | 2;
  hasPassword: boolean;
  persistent: boolean;
  /** legacy slot claimed by someone */
  claimed: boolean;
  phase: RoomPhase;
  members: number;
  maxPlayers: number;
  /** legacy progress for the browser card */
  progress?: { month: number; half: 'early' | 'late'; funding: number };
}

export interface RoomSnapshot extends RoomSummary {
  memberList: MemberInfo[];
  you: PlayerId;
  settings: { epidemics: number; events: EventId[]; fundedPool?: EventId[] };
  campaign?: Campaign;
  game?: GameView;
}

export type ClientMsg =
  | { t: 'listRooms' }
  | { t: 'createRoom'; mode: 'base'; name: string; playerName: string; password?: string }
  /** claim a legacy slot. Password is required: persistence is only on with a password. */
  | { t: 'claimSlot'; slot: 1 | 2; playerName: string; password: string }
  | { t: 'joinRoom'; roomId: string; playerName: string; password?: string; token?: string }
  | { t: 'configure'; epidemics?: number; events?: EventId[] }
  | { t: 'pickRole'; role: RoleId | null; characterId?: string }
  | { t: 'start' }
  | { t: 'act'; action: Action }
  | { t: 'legacy'; cmd: LegacyCommand }
  | { t: 'finishToCampaign' }
  | { t: 'leave' };

export type ServerMsg =
  | { t: 'rooms'; rooms: RoomSummary[] }
  | { t: 'joined'; roomId: string; token: string; you: PlayerId }
  | { t: 'room'; room: RoomSnapshot }
  | { t: 'events'; lines: string[] }
  | { t: 'error'; error: string };
