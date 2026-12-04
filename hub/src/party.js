// One Durable Object per party (lobby). The party outlives the games played in it: the host picks a game, starts it,
// and everyone on the roster gets a signed ticket that seats them in that game's own Worker. If the host is gone for
// HOST_GRACE the party passes to the next connected member with an account, and closes only when there is none.
import { sign, gameKey } from "../../shared/party/server.js";
import { GAMES, fits, seats, defaultOptions, defaultCosmetics } from "./games.js";

const HOST_GRACE = 30000;
const TICKET_TTL = 12 * 3600 * 1000;
const STATUS_GAP = 10000;
const LOBBY_CAPACITY = 20;
const TONIGHT_MAX = 60;
const cleanChips = (v) => (Array.isArray(v) ? v : []).slice(0, 4).map((s) => String(s).replace(/\s+/g, " ").trim().slice(0, 40)).filter(Boolean);
const json = (v, status = 200) => Response.json(v, { status, headers: { "Cache-Control": "no-store" } });
const hash = async (s) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (x) => x.toString(16).padStart(2, "0")).join("");
const letters = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (v) => String.fromCharCode(65 + (v % 26))).join("");
const cleanName = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

export class Party {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env;
    ctx.blockConcurrencyWhile(async () => { this.p = (await ctx.storage.get("party")) ?? null; });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }
  async save() {
    if (!this.p) return;
    await this.ctx.storage.put("party", this.p);
    await this.syncDirectory(this.p?.code);
  }
  listing() {
    const p = this.p;
    if (!p || p.match || this.starting || p.members.length >= LOBBY_CAPACITY) return null;
    const host = this.member(p.host), online = this.online();
    if (!host?.userId || !online.has(p.host)) return null;
    return { code: p.code, host: host.name, game: p.game ?? null, players: p.members.filter((member) => online.has(member.pid)).length };
  }
  syncDirectory(code) {
    if (!code) return;
    // A write that has yielded to D1 must finish before the next snapshot is applied.
    this.directoryWrite = (this.directoryWrite ?? Promise.resolve()).then(async () => {
      const row = this.listing(), snapshot = JSON.stringify(row);
      if (this.directorySnapshot === snapshot) return;
      if (row) {
        await this.env.DB.prepare("INSERT INTO lobby_directory (code, host, game, players) VALUES (?, ?, ?, ?) ON CONFLICT (code) DO UPDATE SET host = excluded.host, game = excluded.game, players = excluded.players").bind(row.code, row.host, row.game, row.players).run();
      } else {
        await this.env.DB.prepare("DELETE FROM lobby_directory WHERE code = ?").bind(code).run();
      }
      this.directorySnapshot = snapshot;
    }).catch((error) => {
      console.error("Could not refresh the lobby directory", error);
    });
    return this.directoryWrite;
  }
  online() { return new Set(this.ctx.getWebSockets().filter((w) => w.readyState === 1).map((w) => w.deserializeAttachment()?.pid)); }
  member(pid) { return this.p.members.find((m) => m.pid === pid); }

  frame(pid, online = this.online()) {
    const p = this.p, m = p.match;
    return JSON.stringify({ type: "state", state: {
      code: p.code, you: pid, host: p.host, game: p.game, bots: p.bots ?? 0, botLevel: p.botLevel ?? "normal", playable: !!p.playable,
      members: p.members.map((x) => ({ pid: x.pid, name: x.name, account: !!x.userId, online: online.has(x.pid), rec: x.rec ?? null })),
      tonight: this.tonight(pid),
      match: m && { game: m.game, at: m.at, over: m.over, open: !!m.open && !m.over, full: !!m.open && this.tableFull(), roster: m.roster, playing: m.roster.includes(pid), ticket: m.tickets[pid] ?? null,
        status: m.status ?? [], tableHost: m.host ?? p.host, rematch: m.over ? { votes: (m.rematch ?? []).length, mine: (m.rematch ?? []).includes(pid) } : null,
        vote: m.vote && { by: m.vote.by, yes: m.vote.yes.length, no: m.vote.no.length, need: this.majority(online), mine: m.vote.yes.includes(pid) ? true : m.vote.no.includes(pid) ? false : null } },
    } });
  }
  broadcast() {
    const online = this.online();
    for (const w of this.ctx.getWebSockets()) try { w.send(this.frame(w.deserializeAttachment().pid, online)); } catch {}
  }
  // Tonight's scoreboard: every game finished in this lobby and each person's wins, by their current lobby name. A game
  // with bots is listed but gives nobody a point. "mine" tells a guest they have a result worth keeping.
  tonight(pid) {
    const rows = this.p.tonight ?? [], name = (w) => this.member(w.pid)?.name ?? w.name, wins = new Map();
    for (const r of rows) for (const w of r.winners) wins.set(w.pid, { name: name(w), wins: (wins.get(w.pid)?.wins ?? 0) + 1 });
    return {
      games: rows.map((r) => ({ game: r.game, at: r.at, bots: r.bots, winners: r.winners.map(name) })),
      tally: [...wins.values()].sort((a, b) => b.wins - a.wins || a.name.localeCompare(b.name)),
      mine: { played: rows.some((r) => r.players.includes(pid)), won: rows.some((r) => r.winners.some((w) => w.pid === pid)) },
    };
  }
  // A table on its own setup screen seats latecomers: anyone in the lobby and online who isn't at it yet, while the
  // table (people and bots) has room. Guests stay out of games that save progress.
  async seatLatecomers(online = this.online()) {
    const m = this.p.match, g = GAMES.get(m?.game);
    if (!m?.open || m.over || !g) return false;
    let seated = false;
    for (const x of this.p.members) {
      if (!online.has(x.pid) || m.roster.includes(x.pid) || (g.saves && !x.userId) || this.tableFull()) continue;
      m.roster.push(x.pid);
      await this.env.DB.prepare("INSERT INTO match_players (match_id, seat, user_id, name) VALUES (?, ?, ?, ?)").bind(m.id, x.pid, x.userId, x.userId ? x.name : "Guest").run();
      m.tickets[x.pid] = await this.ticket(g, x.pid);
      seated = true;
    }
    return seated;
  }
  tableFull() {
    const m = this.p.match;
    return !!m.full || m.roster.length + m.bots >= seats(GAMES.get(m.game).players)[1];
  }
  // Every ticket for a match carries the whole table as it stands, so a late seat knows its own name.
  async ticket(g, pid) {
    const m = this.p.match, byPid = new Map(this.p.members.map((x) => [x.pid, x]));
    const cosmetics = defaultCosmetics(g, m.roster);
    const r = m.roster.map((p) => ({ p, n: byPid.get(p)?.name ?? "Player", c: cosmetics[p] ?? {} }));
    return sign(await gameKey(this.env.PARTY_SECRET, g.id), { m: m.id, g: g.id, c: m.code, r, b: m.bots, bl: m.botLevel, o: defaultOptions(g), a: !g.setup, you: pid, exp: m.at + TICKET_TTL });
  }
  // A guest who signs in or creates an account becomes that account here, keeping their place in the lobby. Their seat in
  // a game still running is credited to the account too. An older entry for the same account (another tab) gives way.
  async claim(m, user) {
    const live = this.p.match && !this.p.match.over ? this.p.match : null;
    const other = this.p.members.find((x) => x !== m && x.userId === user.id);
    if (other && live?.roster.includes(other.pid)) throw Error("You're already playing in this lobby on another tab.");
    if (other) {
      this.p.members = this.p.members.filter((x) => x !== other);
      for (const w of this.ctx.getWebSockets()) if (w.deserializeAttachment()?.pid === other.pid) w.close(4001, "Lobby opened in another tab");
    }
    m.userId = user.id;
    if (!this.p.members.some((x) => x !== m && x.name.toLowerCase() === user.name.toLowerCase())) m.name = user.name;
    if (live?.roster.includes(m.pid)) await this.env.DB.prepare("UPDATE match_players SET user_id = ?, name = ? WHERE match_id = ? AND seat = ?").bind(user.id, m.name, live.id, m.pid).run();
    await this.save();
    this.broadcast();
  }
  // Starts g with everyone connected (and the lobby's bots). Every check runs before the last match is closed, so a
  // rematch that can't start leaves the finished game on screen.
  async begin(g, online) {
    const p = this.p, roster = p.members.filter((m) => online.has(m.pid)), bots = p.bots ?? 0;
    if (!g?.party) throw Error("Pick a game that can be played from the lobby.");
    if (bots && !g.bots) throw Error("Bots aren't supported for this game.");
    // A game that saves long-term progress keeps only accounts in it; guests are never saved anywhere.
    if (g.saves && roster.some((m) => !m.userId)) throw Error(`${g.name} saves progress, so everyone at the table needs an account. Guests can sign in or sit this one out.`);
    if (!fits(g, roster.length + bots)) throw Error(`${g.name} is for ${g.players} players and the lobby has ${roster.length} connected${bots ? ` plus ${bots} bot${bots > 1 ? "s" : ""}` : ""}. Someone needs to leave, or the host can remove players${bots ? " or bots" : ""}.`);
    await this.syncDirectory(p.code);
    if (p.match) await this.endMatch();
    const id = crypto.randomUUID(), code = letters(4), now = Date.now();
    await this.env.DB.batch([
      this.env.DB.prepare("INSERT INTO matches (id, party, game, status, started_at) VALUES (?, ?, ?, 'live', ?)").bind(id, p.code, g.id, now),
      ...roster.map((m) => this.env.DB.prepare("INSERT INTO match_players (match_id, seat, user_id, name) VALUES (?, ?, ?, ?)").bind(id, m.pid, m.userId, m.userId ? m.name : "Guest")),
    ]);
    // A game with settings opens on its own setup screen, and stays open to latecomers until its own Start. The game
    // table keeps the host it was built with, even if the lobby's host changes before the next game.
    p.game = g.id;
    p.match = { id, game: g.id, code, at: now, host: p.host, bots, botLevel: p.botLevel ?? "normal", roster: roster.map((m) => m.pid), tickets: {}, over: false, vote: null, open: !!g.setup };
    for (const pid of p.match.roster) p.match.tickets[pid] = await this.ticket(g, pid);
  }
  // Who takes over a lobby whose host has gone: the first other member with an account who is connected.
  heir(online) { return this.p.members.find((x) => x.pid !== this.p.host && x.userId && online.has(x.pid)); }
  async close() {
    const code = this.p.code;
    if (this.p.match) await this.endMatch();
    for (const w of this.ctx.getWebSockets()) { try { w.send(JSON.stringify({ type: "closed" })); w.close(4003, "The lobby closed"); } catch {} }
    this.p = null;
    await this.ctx.storage.deleteAll();
    await this.syncDirectory(code);
  }
  majority(online) { return Math.floor(this.p.match.roster.filter((pid) => online.has(pid)).length / 2) + 1; }

  async fetch(req) {
    const url = new URL(req.url), action = url.pathname.split("/").pop();
    try {
      if (action === "create") {
        if (this.p) return json({ error: "Code occupied" }, 409);
        const b = await req.json();
        const pid = crypto.randomUUID(), token = crypto.randomUUID() + crypto.randomUUID();
        const tokenHash = await hash(token);
        if (this.p) return json({ error: "Code occupied" }, 409);
        const hostGoneAt = Date.now();
        this.p = { code: b.code, host: pid, game: null, match: null, hostGoneAt, members: [{ pid, name: b.user.name, userId: b.user.id, token: tokenHash }] };
        await this.ctx.storage.setAlarm(hostGoneAt + HOST_GRACE);
        await this.save();
        return json({ code: b.code, pid, token });
      }
      if (!this.p) return json({ error: "That lobby has closed. Ask the host for a new link." }, 404);
      if (action === "directory") {
        await this.syncDirectory(this.p.code);
        return json({ ok: true });
      }
      if (action === "resume") {
        const { token } = await req.json();
        const tokenHash = typeof token === "string" && await hash(token);
        const member = this.p?.members.find((entry) => entry.token === tokenHash);
        return member ? json({ code: this.p.code, pid: member.pid, token }) : json({ error: "This lobby seat has expired." }, 403);
      }
      if (action === "join") {
        const b = await req.json(), listed = b.listed === true;
        if (listed && !b.user) return json({ error: "Sign in to join an open lobby." }, 401);
        if (b.token && !listed) {
          const th = await hash(b.token), m = this.p.members.find((x) => x.token === th);
          if (m) {
            if (b.user && !m.userId) await this.claim(m, b.user);
            return json({ code: this.p.code, pid: m.pid, token: b.token });
          }
        }
        const name = b.user ? b.user.name : cleanName(b.name);
        if (!name || name.length > 20) return json({ error: "Use a name of 1 to 20 characters." }, 400);
        const token = crypto.randomUUID() + crypto.randomUUID(), tokenHash = await hash(token);
        if (!this.p) return json({ error: "That lobby has closed." }, 404);
        if (listed && !this.listing()) return json({ error: "That lobby is no longer open. Use its code to join during a game." }, 409);
        const again = b.user && this.p.members.find((x) => x.userId === b.user.id);
        if (again) { again.token = tokenHash; await this.save(); return json({ code: this.p.code, pid: again.pid, token }); }
        if (this.p.members.some((x) => x.name.toLowerCase() === name.toLowerCase())) return json({ error: "Someone in this lobby already has that name." }, 409);
        if (this.p.members.length >= LOBBY_CAPACITY) return json({ error: "This lobby is full." }, 409);
        const pid = crypto.randomUUID();
        this.p.members.push({ pid, name, userId: b.user?.id ?? null, token: tokenHash });
        await this.save();
        this.broadcast();
        return json({ code: this.p.code, pid, token });
      }
      if (action === "socket") {
        const tokenHash = await hash(url.searchParams.get("token") ?? "");
        const m = this.p.members.find((x) => x.token === tokenHash);
        if (!m) return json({ error: "Join the lobby first." }, 403);
        for (const old of this.ctx.getWebSockets()) if (old.deserializeAttachment()?.pid === m.pid) old.close(4001, "Lobby opened in another tab");
        const pair = new WebSocketPair();
        this.ctx.acceptWebSocket(pair[1]);
        pair[1].serializeAttachment({ pid: m.pid });
        if (m.pid === this.p.host) this.p.hostGoneAt = null;
        await this.seatLatecomers();
        await this.save();
        this.broadcast();
        return new Response(null, { status: 101, webSocket: pair[0] });
      }
      // For friends (src/friends.js): only a member with an account may ask, and only for the account id behind a pid.
      if (action === "account") {
        const b = await req.json();
        if (!b.userId || !this.p.members.some((x) => x.userId === b.userId)) return json({ error: "Join that lobby first." }, 403);
        return json({ userId: (b.pid && this.member(b.pid)?.userId) || null });
      }
      if (action === "table") {
        // Once a table has begun it stays closed to latecomers; until then it may fill and free up as the host changes mode.
        const b = await req.json(), m = this.p.match;
        if (m?.id === b.match && b.table === "closed") {
          await this.endMatch();
          await this.save(); this.broadcast();
        } else if (m?.id === b.match && m.open && !m.over) {
          m.open = b.table !== "begun"; m.full = b.table === "full";
          await this.seatLatecomers();
          await this.save(); this.broadcast();
        }
        return json({ ok: true });
      }
      if (action === "finished") {
        const b = await req.json();
        const m = this.p.match;
        if (m?.id === b.match) {
          m.over = true; m.vote = null; m.rematch ??= [];
          // Games that report more than once a sitting (rounds, missions) add a row each; a retried report adds none.
          const rows = (this.p.tonight ??= []), key = `${m.id}:${b.seq ?? 0}`;
          if (!rows.some((r) => r.key === key)) {
            const winners = b.bots ? [] : (b.winners ?? []).filter((pid) => m.roster.includes(pid)).map((pid) => ({ pid, name: this.member(pid)?.name ?? "Player" }));
            rows.push({ key, game: m.game, at: Date.now(), bots: b.bots ?? 0, players: [...m.roster], winners });
            if (rows.length > TONIGHT_MAX) rows.shift();
          }
          await this.save(); this.broadcast();
        }
        return json({ ok: true });
      }
      return json({ error: "Not found" }, 404);
    } catch (e) {
      return json({ error: e.message }, 400);
    }
  }

  async webSocketMessage(ws, message) {
    const pid = ws.deserializeAttachment().pid;
    try {
      const a = JSON.parse(String(message));
      const p = this.p, host = pid === p.host, online = this.online();
      if (a.type === "pick") {
        if (!host) throw Error("Only the host picks the game.");
        if (p.match && !p.match.over) throw Error("Finish or leave the current game first.");
        if (a.game !== null && !GAMES.get(a.game)) throw Error("Unknown game.");
        if (a.game !== null && p.bots && !GAMES.get(a.game).bots) throw Error("Bots aren't supported for this game. Remove the bots to pick it.");
        p.game = a.game;
      } else if (a.type === "start" || a.type === "rematch") {
        const rematch = a.type === "rematch";
        if (!host) throw Error(rematch ? "Only the host starts a rematch." : "Only the host starts the game.");
        if (this.starting || (!rematch && p.match)) throw Error("A game is already running.");
        if (rematch && !p.match?.over) throw Error("The game is still going.");
        this.starting = true;
        try {
          await this.begin(GAMES.get(rematch ? p.match.game : p.game), online);
        } finally {
          this.starting = false;
          if (!rematch && !this.p?.match) await this.syncDirectory(p.code);
        }
      } else if (a.type === "rematch-vote") {
        const m = p.match;
        if (!m?.over || host) return;
        m.rematch = (m.rematch ?? []).filter((x) => x !== pid);
        if (a.yes) m.rematch.push(pid);
      } else if (a.type === "status") {
        // Players at the table relay the game's own status chips (round, score) for people waiting in the lobby. Last
        // writer wins; only the people not at the table are told, so the table isn't redrawn for it.
        const m = p.match, chips = cleanChips(a.chips), now = Date.now();
        if (!m || m.over || !m.roster.includes(pid) || now - (m.statusAt ?? 0) < STATUS_GAP || JSON.stringify(chips) === JSON.stringify(m.status ?? [])) return;
        m.status = chips; m.statusAt = now;
        await this.save();
        const note = JSON.stringify({ type: "status", chips });
        for (const w of this.ctx.getWebSockets()) if (!m.roster.includes(w.deserializeAttachment()?.pid)) try { w.send(note); } catch {}
        return;
      } else if (a.type === "transfer") {
        const to = this.member(a.pid);
        if (!host) throw Error("Only the host can hand the lobby over.");
        if (!to || to.pid === pid) return;
        if (!to.userId) throw Error("Only a player with an account can host. They can sign in from the lobby.");
        if (!online.has(to.pid)) throw Error(`${to.name} isn't connected right now.`);
        p.host = to.pid; p.hostGoneAt = null;
      } else if (a.type === "leave") {
        // A host who leaves on purpose hands the lobby on at once; with nobody to take it, it closes for everyone.
        if (!host) return;
        const next = this.heir(online);
        if (!next) return this.close();
        p.host = next.pid; p.hostGoneAt = null;
      } else if (a.type === "lobby") {
        if (!p.match) return;
        if (!host) throw Error("Only the host can bring everyone back.");
        if (!p.match.over) throw Error("The game is still going. Start a vote to leave it.");
        await this.endMatch();
      } else if (a.type === "propose-exit") {
        const m = p.match;
        if (!m || m.over) throw Error("There is no game to leave.");
        if (!m.roster.includes(pid)) throw Error("Only players in the game can vote.");
        if (m.vote) throw Error("A vote is already open.");
        m.vote = { by: pid, yes: [pid], no: [] };
        await this.tally();
      } else if (a.type === "vote") {
        const v = p.match?.vote;
        if (!v) throw Error("No vote is open.");
        if (!p.match.roster.includes(pid)) throw Error("Only players in the game can vote.");
        v.yes = v.yes.filter((x) => x !== pid); v.no = v.no.filter((x) => x !== pid);
        (a.yes ? v.yes : v.no).push(pid);
        await this.tally();
      } else if (a.type === "bots") {
        // Bots sit in the lobby as a count; a game that supports bots seats that many at its table. Games with bots never count for stats.
        if (!host) throw Error("Only the host adds bots.");
        if (p.match && !p.match.over) throw Error("Change bots between games.");
        const n = Math.max(0, Math.min(10, Math.floor(Number(a.n) || 0)));
        if (n && p.game && !GAMES.get(p.game)?.bots) throw Error("Bots aren't supported for this game.");
        p.bots = n;
        if (a.level === "normal" || a.level === "hard") p.botLevel = a.level;
      } else if (a.type === "playable") {
        // A shared shelf filter: anyone in the lobby can turn it on or off, and it changes every member's shelf.
        p.playable = !!a.on;
      } else if (a.type === "recommend") {
        // Anyone but the host can suggest a game; the host sees it beside their name and can pick it with one click. A
        // suggestion stays until its player suggests another game or takes it back, through picks and games alike.
        if (host) return;
        if (a.game !== null && !GAMES.get(a.game)?.party) throw Error("That game can't be played from the lobby.");
        const m = this.member(pid);
        if (!m?.userId) throw Error("Sign in to suggest games.");
        if (m.rec === a.game) return;
        m.rec = a.game;
      } else if (a.type === "refresh-name") {
        const m = this.member(pid), u = m?.userId && (await this.env.DB.prepare("SELECT COALESCE(display_name, username) AS name FROM users WHERE id = ?").bind(m.userId).first());
        if (!u || u.name === m.name) return;
        if (p.members.some((x) => x !== m && x.name.toLowerCase() === u.name.toLowerCase())) throw Error("Someone in this lobby already has that name, so you keep your old one here.");
        m.name = u.name;
      } else if (a.type === "kick") {
        if (!host || a.pid === p.host) throw Error("Only the host can remove someone.");
        if (p.match && !p.match.over && p.match.roster.includes(a.pid)) throw Error("They are in the current game.");
        p.members = p.members.filter((m) => m.pid !== a.pid);
        for (const w of this.ctx.getWebSockets()) if (w.deserializeAttachment()?.pid === a.pid) w.close(4002, "Removed from the lobby");
      } else return;
      await this.save();
      this.broadcast();
    } catch (e) {
      try { ws.send(JSON.stringify({ type: "error", message: e.message })); } catch {}
    }
  }

  // A mid-game exit passes when a majority of the connected players in the game agree; it fails once that is impossible.
  async tally() {
    const m = this.p.match, online = this.online(), need = this.majority(online);
    const voters = m.roster.filter((pid) => online.has(pid)).length;
    if (m.vote.yes.filter((pid) => online.has(pid)).length >= need) return this.endMatch();
    if (voters - m.vote.no.filter((pid) => online.has(pid)).length < need) m.vote = null;
  }

  // Closing the match makes the platform ignore any result the game reports afterwards: abandoned games never count.
  async endMatch() {
    const m = this.p.match;
    await this.env.DB.prepare("UPDATE matches SET status = 'closed', closed_at = ? WHERE id = ? AND status = 'live'").bind(Date.now(), m.id).run();
    if (this.p?.match === m) this.p.match = null;
  }

  async webSocketClose(ws) {
    try { ws.close(); } catch {}
    if (!this.p) return;
    const online = this.online();
    if (!online.has(this.p.host)) {
      this.p.hostGoneAt ??= Date.now();
      await this.ctx.storage.setAlarm(this.p.hostGoneAt + HOST_GRACE);
    }
    if (this.p.match?.vote) await this.tally();
    await this.save();
    this.broadcast();
  }
  async webSocketError(ws) { return this.webSocketClose(ws); }

  async alarm() {
    if (!this.p?.hostGoneAt) return;
    const online = this.online();
    if (online.has(this.p.host)) return;
    if (Date.now() - this.p.hostGoneAt < HOST_GRACE) return this.ctx.storage.setAlarm(this.p.hostGoneAt + HOST_GRACE);
    const next = this.heir(online);
    if (!next) return this.close();
    this.p.host = next.pid; this.p.hostGoneAt = null;
    await this.save();
    this.broadcast();
  }
}
