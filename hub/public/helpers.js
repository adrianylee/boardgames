// Small pure rules shared by the banner and the lobby column, kept free of the DOM so hub/test can run them.

// What the game's frame offers the banner (shared/party/embed.js): the settings its page declares, each with a group
// (its heading, or "" to go by label), then its own top-bar buttons. Each is { i, label, kind, value } with kind
// "toggle", "range", "choice" or "action". The banner's ? button takes the first top-bar rules button. Sound, music and
// theme labels go under those headings in the Settings menu and the rest sit under Game.
// A frame from before settings sends { i, label, pressed }.
const RULES = /\brules?\b|how to play|\bhelp\b|^\?$|tutorial|\bmanual\b/i, MUSIC = /music/i, SOUND = /sound|sfx|audio|\bmute|volume/i;
const THEME = /theme|\b(dark|light|night)\b|palette|colou?r scheme/i;
export function groupItems(items = []) {
  const out = { rules: null, sound: [], music: [], theme: [], game: [] };
  for (const raw of items) {
    const it = raw.kind ? raw : { ...raw, kind: raw.pressed == null ? "action" : "toggle", value: raw.pressed === "true" };
    const label = String(it.label ?? "");
    if (Array.isArray(out[it.group])) out[it.group].push(it);
    else if (it.kind === "action" && it.group === undefined && RULES.test(label) && !/close/i.test(label)) { if (out.rules) out.game.push(it); else out.rules = it; }
    else if (SOUND.test(label)) out.sound.push(it);
    else if (MUSIC.test(label)) out.music.push(it);
    else if (THEME.test(label)) out.theme.push(it);
    else out.game.push(it);
  }
  return out;
}

// How the Settings menu draws a choice: a row of buttons while the labels are short, a dropdown once they aren't.
export const segmented = (options = []) => options.length <= 4 && options.reduce((n, o) => n + String(o.label).length, 0) <= 22;

// A slider's reading as a share of its range, since games count volume from 0 to 1, to 10 or to 100.
export const percent = (it) => `${Math.round((100 * (it.value - it.min)) / (it.max - it.min || 1))}%`;

// "Azul, Round 3, 12 minutes in": what people waiting in the lobby read about the game they aren't in.
export function statusLine(name, chips = [], startedAt, now = Date.now()) {
  const min = Math.floor((now - startedAt) / 60000);
  const time = !Number.isFinite(min) ? "" : min < 1 ? "just started" : `${min} minute${min === 1 ? "" : "s"} in`;
  return [name, ...chips, time].filter(Boolean).join(", ");
}

// The lobby socket retries after 1.5s, 3s, 6s, 12s, then every 15s.
export const backoff = (attempt) => Math.min(15000, 1500 * 2 ** attempt);
