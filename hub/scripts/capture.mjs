// Captures hub card art from the live games: seats bots in a throwaway room on production, plays
// until the table looks like a real game, and screenshots the table from one seat in a private
// headless Chrome. Usage, from hub/: node scripts/capture.mjs [game-id ...]
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RECIPES } from "./recipes.mjs";

const HUB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GAMES_JSON = path.join(HUB, "public/games.json");
const SHOTS = path.join(HUB, "public/art/shots");
const VIEW = { width: 1280, height: 800 };
const SIZES = [640, 960];
const PORT = Number(process.env.CAPTURE_PORT ?? 9455);
const BROWSERS = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const games = JSON.parse(fs.readFileSync(GAMES_JSON, "utf8"));
const ours = games.filter((g) => new URL(g.url).hostname.endsWith(".beancryptomogul.workers.dev"));
const wanted = process.argv.slice(2);
for (const id of wanted) if (!ours.some((g) => g.id === id)) throw Error(`"${id}" is not a game we host. Ours: ${ours.map((g) => g.id).join(", ")}`);
for (const id of wanted) if (!RECIPES[id]) throw Error(`No capture recipe for "${id}" in scripts/recipes.mjs.`);
// With no ids, every game that has a recipe, in recipe order.
const targets = (wanted.length ? wanted : Object.keys(RECIPES)).map((id) => ours.find((g) => g.id === id)).filter(Boolean);
fs.mkdirSync(SHOTS, { recursive: true });

const browser = await launch();
const results = [];
try {
  for (const g of targets) {
    const t0 = Date.now();
    try {
      const mode = await capture(g);
      markShot(g.id);
      results.push({ id: g.id, mode, secs: Math.round((Date.now() - t0) / 1000) });
    } catch (e) {
      results.push({ id: g.id, mode: "FAILED", error: e.message, secs: Math.round((Date.now() - t0) / 1000) });
    }
    console.log(JSON.stringify(results.at(-1)));
  }
} finally {
  await browser.close();
}
console.log("\nCapture summary");
for (const r of results) console.log(`  ${r.id.padEnd(24)} ${r.mode.padEnd(8)} ${r.secs}s${r.error ? "  " + r.error : ""}`);
process.exit(results.some((r) => r.mode === "FAILED") ? 1 : 0);

async function capture(g) {
  const origin = new URL(g.url).origin;
  const recipe = RECIPES[g.id];
  const table = await recipe.open(origin);
  try {
    const view = recipe.view ?? VIEW;
    const page = await browser.page(view);
    try {
      await page.seed(origin, table.storage ?? {});
      await page.go(origin + table.path);
      await page.until(recipe.ready ?? "document.readyState === 'complete'", 30000);
      await sleep(recipe.settle ?? 3500);
      if (recipe.prep) await page.eval(recipe.prep);
      await sleep(400);
      const clip = recipe.clip ?? { x: 0, y: 0, ...view };
      for (const w of SIZES) {
        const scale = w / clip.width;
        for (const [format, quality] of [["webp", 82], ["jpeg", 84]]) {
          const data = await page.shot({ format, quality, clip: { ...clip, scale } });
          fs.writeFileSync(path.join(SHOTS, `${g.id}-${w}.${format === "jpeg" ? "jpg" : format}`), data);
        }
      }
      if (page.errors.length) console.log(`  ${g.id} console:`, page.errors.slice(0, 3).join(" | "));
    } catch (e) {
      const dump = path.join(os.tmpdir(), `hub-capture-${g.id}-failed.png`);
      fs.writeFileSync(dump, await page.shot({ format: "png" }).catch(() => Buffer.alloc(0)));
      throw Error(`${e.message} (page: ${dump}${page.errors.length ? "; console: " + page.errors.slice(0, 2).join(" | ") : ""})`);
    } finally {
      await page.close();
    }
  } finally {
    table.close();
  }
  return table.mode ?? "in-game";
}

// games.json is hand-edited, so add the one "shot" line by text rather than reformatting the file.
function markShot(id) {
  const text = fs.readFileSync(GAMES_JSON, "utf8"), line = `    "shot": "shots/${id}",\n`;
  if (text.includes(line)) return;
  const at = text.indexOf(`"id": ${JSON.stringify(id)},`), url = text.indexOf('    "url": ', at);
  if (at < 0 || url < 0) throw Error(`could not find ${id} in games.json`);
  const eol = text.indexOf("\n", url) + 1;
  fs.writeFileSync(GAMES_JSON, text.slice(0, eol) + line + text.slice(eol));
}

async function launch() {
  const exe = BROWSERS.find((p) => fs.existsSync(p));
  if (!exe) throw Error("Chrome or Edge not found.");
  const profile = path.join(os.tmpdir(), "hub-capture-profile");
  const proc = spawn(exe, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "--mute-audio",
    "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required", `--window-size=${VIEW.width},${VIEW.height}`, "about:blank"], { stdio: "ignore" });
  let version;
  for (let k = 0; k < 60 && !version; k++) { await sleep(250); version = await fetch(`http://127.0.0.1:${PORT}/json/version`).then((r) => r.json()).catch(() => null); }
  if (!version) { proc.kill(); throw Error(`Browser did not open its debugging port ${PORT}.`); }
  const root = await cdp(version.webSocketDebuggerUrl);
  return {
    async page(view) {
      const { targetId } = await root.send("Target.createTarget", { url: "about:blank" });
      const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json());
      const c = await cdp(list.find((t) => t.id === targetId).webSocketDebuggerUrl);
      const errors = [];
      c.on((m) => {
        if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
        if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
      });
      await c.send("Page.enable"); await c.send("Runtime.enable");
      await c.send("Emulation.setDeviceMetricsOverride", { ...view, deviceScaleFactor: 1, mobile: false });
      const evaluate = async (expression) => {
        const r = await c.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        return r.result?.value;
      };
      return {
        errors,
        eval: evaluate,
        async seed(origin, storage) {
          const src = `if (location.origin === ${JSON.stringify(origin)}) for (const [k, v] of Object.entries(${JSON.stringify(storage)})) localStorage.setItem(k, v);`;
          await c.send("Page.addScriptToEvaluateOnNewDocument", { source: src });
        },
        async go(url) { await c.send("Page.navigate", { url }); },
        async until(expression, ms) {
          const end = Date.now() + ms;
          let why = "false";
          while (Date.now() < end) { if (await evaluate(`!!(${expression})`).catch((e) => void (why = e.message))) return; await sleep(250); }
          throw Error(`page never became ready: ${expression} (${why})`);
        },
        async shot(params) { return Buffer.from((await c.send("Page.captureScreenshot", params)).data, "base64"); },
        async close() { await root.send("Target.closeTarget", { targetId }); c.close(); },
      };
    },
    async close() {
      await root.send("Browser.close").catch(() => {});
      root.close();
      await Promise.race([new Promise((r) => proc.once("exit", r)), sleep(3000)]);
      if (proc.exitCode === null) proc.kill();
    },
  };
}

async function cdp(url) {
  const ws = new WebSocket(url);
  await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = () => bad(Error("CDP socket failed")); });
  let id = 0;
  const pending = new Map(), listeners = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.bad(Error(m.error.message)) : p.ok(m.result); }
    else for (const f of listeners) f(m);
  };
  return {
    send: (method, params = {}) => new Promise((ok, bad) => { const n = ++id; pending.set(n, { ok, bad }); ws.send(JSON.stringify({ id: n, method, params })); }),
    on: (f) => listeners.push(f),
    close: () => ws.close(),
  };
}
