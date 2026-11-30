// @ts-check
// The only file that names games. The server, the tests and the lobby catalog all resolve a slug here.
import ghostMansion from "../games/ghost-mansion/rules.js";
import sweetDay from "../games/sweet-day/rules.js";
import marioChase from "../games/mario-chase/rules.js";

/** @type {Record<GameSlug, GameModule>} */
export const REGISTRY = {
  "ghost-mansion": ghostMansion,
  "sweet-day": sweetDay,
  "mario-chase": marioChase,
};

const MAX_CREW = 4;
const MAX_BUTTONS = 8;
const REQUIRED_FUNCTIONS = /** @type {const} */ (["init", "step", "outcome", "view", "dropSeat", "secrets"]);

/**
 * Throws when a module breaks a table rule the room relies on.
 * @param {string} key @param {GameModule} game
 */
export function assertGame(key, game) {
  /** @type {(ok: unknown, what: string) => void} */
  const need = (ok, what) => {
    if (!ok) throw new Error(`Game "${key}": ${what}`);
  };
  need(game && game.slug === key, "slug must equal its registry key");
  need(/^[a-z][a-z0-9-]{1,31}$/.test(key), "slug must be lowercase letters, digits and dashes");
  for (const field of /** @type {const} */ (["title", "inspiredBy", "blurb"])) need(typeof game[field] === "string" && game[field], `${field} must be a non-empty string`);
  const { special, crew } = game.roles ?? {};
  need(special && crew, "roles needs special and crew");
  need(special.avatars === 1 || special.avatars === 2, "roles.special.avatars must be 1 or 2");
  need(crew.min === 1 && Number.isInteger(crew.max) && crew.max >= 1 && crew.max <= MAX_CREW, `roles.crew must seat 1 to at most ${MAX_CREW}`);
  for (const role of [special, crew]) {
    need(typeof role.key === "string" && typeof role.label === "string", "each role needs a key and a label");
    need(Array.isArray(role.buttons) && role.buttons.length <= MAX_BUTTONS, `each role has at most ${MAX_BUTTONS} buttons`);
  }
  need(Array.isArray(game.settings) && game.settings.length <= 2, "at most two settings");
  need(new Set(game.settings.map((s) => s.key)).size === game.settings.length, "setting keys must be unique");
  for (const s of game.settings) need(Array.isArray(s.options) && s.options.length > 0 && s.options.includes(s.default), `setting "${s.key}" default must be one of its options`);
  const m = game.config?.match;
  need(m && Number.isInteger(m.rounds) && m.rounds >= 1, "config.match.rounds must be a positive integer");
  need(m.roundMs > 0 && m.roundEndMs > 0, "config.match.roundMs and roundEndMs must be positive");
  for (const fn of REQUIRED_FUNCTIONS) need(typeof game[fn] === "function", `${fn} must be a function`);
  need(game.ping === undefined || typeof game.ping === "function", "ping must be a function when present");
}
for (const [key, game] of Object.entries(REGISTRY)) assertGame(key, game);

/** @param {string} slug @returns {GameModule} */
export function gameFor(slug) {
  if (!Object.hasOwn(REGISTRY, slug)) throw new Error("Unknown game.");
  return REGISTRY[slug];
}

/** What the lobby renders from. @returns {CatalogEntry[]} */
export function catalog() {
  return Object.values(REGISTRY).map((g) => ({
    slug: g.slug,
    title: g.title,
    inspiredBy: g.inspiredBy,
    blurb: g.blurb,
    roles: g.roles,
    settings: g.settings,
  }));
}
