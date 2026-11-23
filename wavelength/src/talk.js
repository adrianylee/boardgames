// Table talk that lives outside the rules engine: chat channels, nudges and congratulations.
// The Durable Object and the local server share it so the two hosts cannot drift.
import { waitingFor } from "./engine.js";

export const CHAT_LIMIT = 120, PRESS_GAP = 150, NUDGE_WINDOW = 1500, CHEER_WINDOW = 2000;

const seatOf = (s, id) => s.players.findIndex((p) => p.id === id);
const teamChatOpen = (s) => s.mode === "versus";

// Presses are table chatter: kept in memory only, never stored or replayed to someone who reloads.
export const newTalk = () => ({ nudges: new Map(), cheers: new Map(), cheer: { n: 0, at: 0 } });

// record.chat holds { id, from, text, team }, where team is null for the whole table.
export function postChat(record, s, from, a) {
  const text = String(a.text ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (!text) return false;
  let team = null;
  if (a.channel === "team") {
    if (!teamChatOpen(s)) throw Error("Team chat is off in cooperative mode.");
    team = s.players.find((p) => p.id === from).team;
  }
  const chat = (record.chat ??= []);
  chat.push({ id: (chat.at(-1)?.id ?? 0) + 1, from, text, team });
  if (chat.length > CHAT_LIMIT) chat.splice(0, chat.length - CHAT_LIMIT);
  return true;
}

export function chatFor(record, s, viewer) {
  const team = s.players.find((p) => p.id === viewer)?.team;
  return (record.chat ?? [])
    .filter((m) => m.team == null || (teamChatOpen(s) && m.team === team))
    .map((m) => ({ id: m.id, p: seatOf(s, m.from), text: m.text, channel: m.team == null ? "table" : "team" }));
}

// With no `to`, nudges whoever the game is waiting on. Returns the event to send to every seat, or null when pressed too fast.
export function nudge(talk, s, from, to, now) {
  if (to != null && (to === from || seatOf(s, to) < 0)) throw Error("Choose another player to nudge.");
  const waiting = waitingFor(s);
  if (to == null && waiting.includes(from)) throw Error("It is your move.");
  const targets = to != null ? [to] : waiting;
  if (!targets.length) throw Error("Nobody to nudge right now.");
  const last = talk.nudges.get(from), key = targets.join();
  if (last && now - last.at < PRESS_GAP) return null;
  const count = last && last.key === key && now - last.at < NUDGE_WINDOW ? last.count + 1 : 1;
  talk.nudges.set(from, { key, at: now, count });
  return { type: "nudge", from: seatOf(s, from), to: targets.map((id) => seatOf(s, id)), count };
}

// One shared press counter for the table, so every screen shows the same ×N and plays the same clip.
export function cheer(talk, s, from, now) {
  if (s.phase !== "reveal" && s.phase !== "over") throw Error("Congratulate after the signal is revealed.");
  if (now - (talk.cheers.get(from) ?? 0) < PRESS_GAP) return null;
  talk.cheers.set(from, now);
  talk.cheer.n = now - talk.cheer.at < CHEER_WINDOW ? talk.cheer.n + 1 : 1;
  talk.cheer.at = now;
  return { type: "celebrate", from: seatOf(s, from), n: talk.cheer.n };
}
