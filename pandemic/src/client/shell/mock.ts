// In-browser stand-in for the server so landing and lobby can be reviewed with `?mock` and no worker.
//   ?mock                   create makes you host of room MOCK with two bots, join makes you a guest
//   ?mock&as=host|guest     skip the landing and enter a room directly
//   ?mock&roleMode=draft    start with that role mode (random | draft | choose)
//   ?mock&bots=hold         bots never pick on their own
//   ?mock&players=2..4      table size including you
//   ?mock&away=Kenji        show that bot as offline
import { BASE_ROLES } from '../../engine/types.ts';
import type { GameView, RoleId } from '../../engine/types.ts';
import { DIFFICULTIES, ROLE_MODES } from './model.ts';
import type { ClientMsg, Difficulty, RoleMode, RoomState } from './model.ts';
import { NetError } from './net.ts';
import type { Conn, ConnHandlers, Seat, Transport } from './net.ts';

const BOT_NAMES = ['Maya', 'Kenji', 'Ines'];

interface MockRoom {
  code: string;
  host: number;
  you: number;
  phase: 'lobby' | 'game';
  players: Array<{ name: string; role: RoleId | null }>;
  opts: { difficulty: Difficulty; roleMode: RoleMode; touchMove: boolean };
}

export function mockTransport(params: URLSearchParams): Transport {
  const total = Math.min(4, Math.max(2, Number(params.get('players')) || 3));
  const hold = params.get('bots') === 'hold';
  const roleMode = ROLE_MODES.find((m) => m.id === params.get('roleMode'))?.id ?? 'random';
  const difficulty = DIFFICULTIES.find((d) => d.id === params.get('difficulty'))?.id ?? 'standard';
  let room: MockRoom | null = null;

  const build = (code: string, asHost: boolean, name: string): MockRoom => {
    const bots = BOT_NAMES.slice(0, total - 1).map((n) => ({ name: n, role: null as RoleId | null }));
    const me = { name, role: null as RoleId | null };
    const players = asHost ? [me, ...bots] : [bots[0]!, ...bots.slice(1), me];
    return { code, host: 0, you: players.indexOf(me), phase: 'lobby', players, opts: { difficulty, roleMode, touchMove: false } };
  };
  const seat = (code: string, host: boolean): Seat => ({ code, id: 'mock', token: host ? 'mock-host' : 'mock-guest' });

  return {
    async create(name) {
      room = build('MOCK', true, name);
      return seat('MOCK', true);
    },
    async join(code, name) {
      if (code === 'NONE') throw new NetError('That room does not exist or has closed.', 404);
      room = build(code, false, name);
      return seat(code, false);
    },
    async resume(code, token) {
      if (!token.startsWith('mock-')) throw new NetError('This seat has expired.', 403);
      const host = token === 'mock-host';
      room = build(code, host, 'You');
      return seat(code, host);
    },
    connect(s, h) {
      room ??= build(s.code, s.token === 'mock-host', 'You');
      return new MockConn(room, h, hold, params.get('away'));
    },
  };
}

class MockConn implements Conn {
  private seq = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private closed = false;
  private room: MockRoom;
  private h: ConnHandlers;
  private hold: boolean;
  private away: string | null;
  constructor(room: MockRoom, h: ConnHandlers, hold: boolean, away: string | null) {
    this.room = room; this.h = h; this.hold = hold; this.away = away;
    setTimeout(() => { h.onStatus('online'); this.push(); if (this.room.opts.roleMode === 'choose') this.botsChoose(); this.scheduleBots(); }, 60);
  }

  private view(): RoomState {
    const r = this.room;
    const turn = r.opts.roleMode === 'draft' && r.phase === 'lobby' ? r.players.findIndex((p) => !p.role) : -1;
    const missing = r.opts.roleMode !== 'random' && r.players.some((p) => !p.role);
    const canStart = r.phase !== 'lobby' ? 'The game has already started.' : r.players.length < 2 ? 'Pandemic needs 2 to 4 players.' : missing ? 'Everyone must pick a role first.' : null;
    const game = r.phase === 'game'
      ? ({ outbreaks: 0, status: 'playing', players: r.players.map((p, i) => ({ id: `p${i}`, name: p.name, role: p.role ?? BASE_ROLES[i]! })) } as unknown as GameView)
      : null;
    return {
      code: r.code, phase: r.phase, you: r.you, host: r.host,
      players: r.players.map((p, seat) => ({ name: p.name, online: p.name !== this.away, seat, role: p.role })),
      opts: { ...r.opts },
      draft: { turn: turn < 0 ? null : turn, taken: r.players.flatMap((p) => (p.role ? [p.role] : [])) },
      limits: { min: 2, max: 4 }, canStart, waiting: null, game, log: [], nudge: null, seq: this.seq, canUndo: false, undoLabel: null, undone: null, serverNow: Date.now(),
    };
  }

  private push(): void {
    if (!this.closed) this.h.onState(this.view());
  }

  private free(): RoleId[] {
    const taken = new Set(this.room.players.map((p) => p.role));
    return BASE_ROLES.filter((r) => !taken.has(r));
  }

  private botsChoose(): void {
    if (this.hold) return;
    this.room.players.forEach((p, i) => {
      if (i === this.room.you || p.role) return;
      const free = this.free();
      p.role = free[Math.floor(Math.random() * free.length)] ?? null;
    });
    this.push();
  }

  private scheduleBots(): void {
    clearTimeout(this.timer);
    const r = this.room;
    if (this.hold || this.closed || r.phase !== 'lobby' || r.opts.roleMode !== 'draft') return;
    const turn = r.players.findIndex((p) => !p.role);
    if (turn < 0 || turn === r.you) return;
    this.timer = setTimeout(() => {
      const free = this.free();
      r.players[turn]!.role = free[Math.floor(Math.random() * free.length)] ?? null;
      this.push();
      this.scheduleBots();
    }, 1100);
  }

  private fail(message: string): void {
    this.h.onError(message);
  }

  send(msg: ClientMsg): boolean {
    const r = this.room;
    const isHost = r.you === r.host;
    switch (msg.type) {
      case 'opts': {
        if (!isHost || r.phase !== 'lobby') return this.fail('Only the host can change the setup, before the game starts.'), true;
        if (msg.difficulty) r.opts.difficulty = msg.difficulty;
        if (typeof msg.touchMove === 'boolean') r.opts.touchMove = msg.touchMove;
        if (msg.roleMode && msg.roleMode !== r.opts.roleMode) {
          r.opts.roleMode = msg.roleMode;
          r.players.forEach((p) => { p.role = null; });
          if (msg.roleMode === 'choose') this.botsChoose();
        }
        break;
      }
      case 'pickRole': {
        const mode = r.opts.roleMode;
        const turn = r.players.findIndex((p) => !p.role);
        if (mode === 'random') return this.fail('Roles are dealt at random in this game.'), true;
        if (msg.role === null) {
          if (mode === 'draft') return this.fail('A drafted role cannot be taken back.'), true;
          r.players[r.you]!.role = null;
        } else {
          if (r.players.some((p, i) => i !== r.you && p.role === msg.role)) return this.fail('That role is already taken.'), true;
          if (mode === 'draft' && turn !== r.you) return this.fail(`It is ${r.players[turn]?.name}'s turn to pick.`), true;
          r.players[r.you]!.role = msg.role;
        }
        break;
      }
      case 'start': {
        const blocked = this.view().canStart;
        if (!isHost) return this.fail('Only the host can start the game.'), true;
        if (blocked) return this.fail(blocked), true;
        r.phase = 'game';
        r.players.forEach((p, i) => { p.role ??= this.free()[0] ?? BASE_ROLES[i]!; });
        break;
      }
      case 'remove': {
        if (!isHost || msg.seat === r.you) return this.fail('You cannot remove that player.'), true;
        const me = r.players[r.you]!;
        r.players.splice(msg.seat, 1);
        r.you = r.players.indexOf(me);
        break;
      }
      case 'lobby': r.phase = 'lobby'; r.players.forEach((p) => { p.role = null; }); break;
      default: break;
    }
    this.seq++;
    this.push();
    this.scheduleBots();
    return true;
  }

  close(): void {
    this.closed = true;
    clearTimeout(this.timer);
  }
}
