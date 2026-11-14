# Working on Decrypto

- This project is a Cloudflare Worker with a SQLite Durable Object and static browser assets. Read `RULES-AND-DECISIONS.md` before changing game behavior.
- Game rules and per-seat visibility live in `src/engine.js`. Routing, seat authentication, WebSockets, persistence, and alarms live in `src/worker.js`. Browser behavior lives in `public/`.
- Run `npm run check` and `npm test` after code changes. On Windows PowerShell, `npm.cmd` also works.
- For changes to room entry, WebSockets, or reconnects, start local Wrangler with `npm run dev -- --ip 127.0.0.1 --port 8787` and run `npm run test:smoke` in another terminal. Use a browser preview for visual changes. Different players need separate browser profiles or devices.
- For multiplayer changes, check the affected roles and phases. Keep private words, codes, and chat limited to the intended recipients.
- When asked for a checkpoint, show the reproduction or acceptance cases and the proposed change before editing. Report which checks actually ran and what they covered.
- See `CODEX-WORKFLOW.md` for prompts, local preview steps, and reuse in other projects.
