// Small pure rules shared by the banner and the lobby column, kept free of the DOM so hub/test can run them.

// A game's own top-bar buttons arrive from the embed as { i, label, pressed }. The banner's ? button takes the first
// rules control; sound, music and theme controls go under those headings in the Settings menu; the rest sit under Game.
const RULES = /\brules?\b|how to play|\bhelp\b|^\?$|tutorial/i, MUSIC = /music/i, SOUND = /sound|sfx|audio|\bmute|volume/i;
const THEME = /theme|\b(dark|light|night)\b|palette|colou?r scheme/i;
export function groupItems(items = []) {
  const out = { rules: null, sound: [], music: [], theme: [], game: [] };
  for (const it of items) {
    const label = String(it.label ?? "");
    if (RULES.test(label) && !/close/i.test(label)) { if (out.rules) out.game.push(it); else out.rules = it; }
    else if (SOUND.test(label)) out.sound.push(it);
    else if (MUSIC.test(label)) out.music.push(it);
    else if (THEME.test(label)) out.theme.push(it);
    else out.game.push(it);
  }
  return out;
}

// "Azul, Round 3, 12 minutes in": what people waiting in the lobby read about the game they aren't in.
export function statusLine(name, chips = [], startedAt, now = Date.now()) {
  const min = Math.floor((now - startedAt) / 60000);
  const time = !Number.isFinite(min) ? "" : min < 1 ? "just started" : `${min} minute${min === 1 ? "" : "s"} in`;
  return [name, ...chips, time].filter(Boolean).join(", ");
}

// The lobby socket retries after 1.5s, 3s, 6s, 12s, then every 15s.
export const backoff = (attempt) => Math.min(15000, 1500 * 2 ** attempt);
