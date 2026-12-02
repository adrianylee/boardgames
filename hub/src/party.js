// One Durable Object per party (lobby). The party outlives the games played in it: the host picks a game, starts it,
// and everyone on the roster gets a signed ticket that seats them in that game's own Worker. The host never changes;
// if the host is gone for HOST_GRACE the party closes and someone makes a new one.
import { sign, gameKey } from "../../shared/party/server.js";
import { GAMES, fits, seats, resolveOptions, resolveCosmetics } from "./games.js";

const HOST_GRACE = 30000;
const TICKET_TTL = 12 * 3600 * 1000;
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
  async save() { if (this.p) await this.ctx.storage.put("party", this.p); }
  online() { return new Set(this.ctx.getWebSockets().filter((w) => w.readyState === 1).map((w) => w.deserializeAttachment()?.pid)); }
  member(pid) { return this.p.members.find((m) => m.pid === pid); }

  frame(pid, online = this.online()) {
    const p = this.p, m = p.match;
    return JSON.stringify({ type: "state", state: {
      code: p.code, you: pid, host: p.host, game: p.game, bots: p.bots ?? 0, botLevel: p.botLevel ?? "normal", playable: !!p.playable,
      members: p.members.map((x) => ({ pid: x.pid, name: x.name, account: !!x.userId, online: online.has(x.pid), rec: x.rec ?? null })),
      match: m && { game: m.game, over: m.over, open: !!m.open && !m.over, full: !!m.open && this.tableFull(), roster: m.roster, playing: m.roster.includes(pid), ticket: m.tickets[pid] ?? null,
        vote: m.vote && { by: m.vote.by, yes: m.vote.yes.length, no: m.vote.no.length, need: this.majority(online), mine: m.vote.yes.includes(pid) ? true : m.vote.no.includes(pid) ? false : null } },
    } });
  }
  broadcast() {
    const online = this.online();
    for (const w of this.ctx.getWebSockets()) try { w.send(this.frame(w.deserializeAttachment().pid, online)); } catch {}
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
    const cosmetics = Object.fromEntries(resolveCosmetics(g, m.roster.map((p) => ({ pid: p }))));
    const r = m.roster.map((p) => ({ p, n: byPid.get(p)?.name ?? "Player", c: cosmetics[p] ?? {} }));
    return sign(await gameKey(this.env.PARTY_SECRET, g.id), { m: m.id, g: g.id, c: m.code, r, b: m.bots, bl: m.botLevel, o: resolveOptions(g), a: !g.setup, you: pid, exp: m.at + TICKET_TTL });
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
  majority(online) { return Math.floor(this.p.match.roster.filter((pid) => online.has(pid)).length / 2) + 1; }

  async fetch(req) {
    const url = new URL(req.url), action = url.pathname.split("/").pop();
    try {
      if (action === "create") {
        if (this.p) return json({ error: "Code occupied" }, 409);
        const b = await req.json();
        const pid = crypto.randomUUID(), token = crypto.randomUUID() + crypto.randomUUID();
        this.p = { code: b.code, host: pid, game: null, match: null, hostGoneAt: null, members: [{ pid, name: b.user.name, userId: b.user.id, token: await hash(token) }] };
        await this.save();
        return json({ code: b.code, pid, token });
      }
      if (!this.p) return json({ error: "That lobby has closed. Ask the host for a new link." }, 404);
      if (action === "join") {
        const b = await req.json();
        if (b.token) {
          const th = await hash(b.token), m = this.p.members.find((x) => x.token === th);
          if (m) {
            if (b.user && !m.userId) await this.claim(m, b.user);
            return json({ code: this.p.code, pid: m.pid, token: b.token });
          }
        }
        const name = b.user ? b.user.name : cleanName(b.name);
        if (!name || name.length > 20) return json({ error: "Use a name of 1 to 20 characters." }, 400);
        const again = b.user && this.p.members.find((x) => x.userId === b.user.id);
        const token = crypto.randomUUID() + crypto.randomUUID();
        if (again) { again.token = await hash(token); await this.save(); return json({ code: this.p.code, pid: again.pid, token }); }
        if (this.p.members.some((x) => x.name.toLowerCase() === name.toLowerCase())) return json({ error: "Someone in this lobby already has that name." }, 409);
        if (this.p.members.length >= 20) return json({ error: "This lobby is full." }, 409);
        if (this.p.match?.open && !this.p.match.over && this.tableFull()) return json({ error: "This lobby's table is full and the host is setting up the game. Try again once it has started." }, 409);
        const pid = crypto.randomUUID();
        this.p.members.push({ pid, name, userId: b.user?.id ?? null, token: await hash(token) });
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
        if (m?.id === b.match && m.open && !m.over) {
          m.open = b.table !== "begun"; m.full = b.table === "full";
          await this.seatLatecomers();
          await this.save(); this.broadcast();
        }
        return json({ ok: true });
      }
      if (action === "finished") {
        const b = await req.json();
        if (this.p.match?.id === b.match) { this.p.match.over = true; this.p.match.vote = null; await this.save(); this.broadcast(); }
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
      } else if (a.type === "start") {
        if (!host) throw Error("Only the host starts the game.");
        if (p.match) throw Error("A game is already running.");
        const g = GAMES.get(p.game);
        if (!g?.party) throw Error("Pick a game that can be played from the lobby.");
        const roster = p.members.filter((m) => online.has(m.pid)), bots = p.bots ?? 0;
        if (bots && !g.bots) throw Error("Bots aren't supported for this game.");
        // A game that saves long-term progress keeps only accounts in it; guests are never saved anywhere.
        if (g.saves && roster.some((m) => !m.userId)) throw Error(`${g.name} saves progress, so everyone at the table needs an account. Guests can sign in or sit this one out.`);
        if (!fits(g, roster.length + bots)) throw Error(`${g.name} is for ${g.players} players and the lobby has ${roster.length} connected${bots ? ` plus ${bots} bot${bots > 1 ? "s" : ""}` : ""}. Someone needs to leave, or the host can remove players${bots ? " or bots" : ""}.`);
        const id = crypto.randomUUID(), code = letters(4), now = Date.now();
        await this.env.DB.batch([
          this.env.DB.prepare("INSERT INTO matches (id, party, game, status, started_at) VALUES (?, ?, ?, 'live', ?)").bind(id, p.code, g.id, now),
          ...roster.map((m) => this.env.DB.prepare("INSERT INTO match_players (match_id, seat, user_id, name) VALUES (?, ?, ?, ?)").bind(id, m.pid, m.userId, m.userId ? m.name : "Guest")),
        ]);
        // A game with settings opens on its own setup screen, and stays open to latecomers until its own Start.
        p.match = { id, game: g.id, code, at: now, bots, botLevel: p.botLevel ?? "normal", roster: roster.map((m) => m.pid), tickets: {}, over: false, vote: null, open: !!g.setup };
        for (const pid of p.match.roster) p.match.tickets[pid] = await this.ticket(g, pid);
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
    this.p.match = null;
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
    if (!this.p?.hostGoneAt || this.online().has(this.p.host)) return;
    if (Date.now() - this.p.hostGoneAt < HOST_GRACE) return this.ctx.storage.setAlarm(this.p.hostGoneAt + HOST_GRACE);
    if (this.p.match) await this.endMatch();
    for (const w of this.ctx.getWebSockets()) { try { w.send(JSON.stringify({ type: "closed" })); w.close(4003, "The host left"); } catch {} }
    this.p = null;
    await this.ctx.storage.deleteAll();
  }
}
