import { spawn } from "node:child_process";
// Accept Vite-style preview flags while running the Cloudflare emulator.
const args = process.argv
  .slice(2)
  .filter((a) => a !== "--strictPort")
  .map((a) => (a === "--host" ? "--ip" : a));
const child = spawn(
  process.execPath,
  ["node_modules/wrangler/bin/wrangler.js", "dev", ...args],
  { stdio: "inherit" },
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
