# Board Games

A monorepo of private online board game tables. `hub/` is the lobby site: accounts, lobbies, leaderboards and the shelf of games. Every other top-level folder with a `wrangler.jsonc` is one game, deployed as its own Cloudflare Worker and played inside the hub.

- `hub/public/games.json` lists the games on the shelf, in the order they were added.
- `shared/party/` is the contract between the hub and a game: tickets, the embed script, result reporting and bots. Its README has the steps to add a game to the hub.
- `party-plaza/` is a prototype: it is not on the hub, and its `.no-deploy` file keeps it from deploying.
- `docs/party-platform.md` explains how the hub and the games work together.

## Working on a game

```bash
cd <folder>
npm install
npm run dev      # the game on its own, on localhost
npm test
```

To play it through a local hub, run `node scripts/dev.mjs <game>` from `hub/` (see `shared/party/README.md`).

## Deploys

`.github/workflows/deploy.yml` deploys on every push to `main`. It deploys each top-level folder that changed and has a wrangler config, plus every folder that imports `shared/` when code in `shared/` changed (a change to its Markdown docs alone deploys nothing). Run the workflow by hand from the Actions tab to deploy named folders or `all`.

A folder that contains a `.no-deploy` file is never deployed, on a push or a manual run. Use it for a prototype that lives in the repo but should not go live. The workflow log lists the folders it skipped. Delete the file to deploy the folder.

Per-game `.github/workflows` folders are inactive, since GitHub runs workflows only from the repository root.
