# Board Games

A monorepo of private online board game tables. Each game lives in its own
folder and deploys as its own Cloudflare Worker. `hub/` is the landing site
that links to every game.

| Folder | Game | Worker |
| --- | --- | --- |
| `beananza/` | Beananza | `bean-table` |
| `decrypto/` | Decrypto | `decrypto` |
| `machi-koro-2/` | Machi Koro 2 | `machikoro2` |
| `quacks/` | Quacks All In | `quacks` |
| `wits-and-wagers/` | Wits & Wagers | `wits-and-wagers` |
| `ra/` | Ra (with Traders expansion) | `ra` |
| `sea-salt-and-paper/` | Sea Salt & Paper | `sea-salt-and-paper` |
| `azul/` | Azul | `azul` |
| `cryptid/` | Cryptid | `cryptid` |
| `bomb-busters/` | Bomb Busters | `bomb-busters` |
| `gobblet/` | Gobblet | `gobblet` |
| `no-thanks/` | No Thanks! | `no-thanks` |
| `porkerface/` | Porkerface (Skull and Cockroach Poker) | `porkerface` |
| `toy-battle/` | Toy Battle (as Toybox Skirmish) | `toybox-skirmish` |
| `wingspan/` | Featherfield (Wingspan with Europe and Oceania) | `featherfield` |
| `the-crew/` | The Crew: Mission Deep Sea | `the-crew-deep-sea` |
| `modern-art/` | Modern Art (Salon) | `modern-art` |
| `avalon/` | Avalon (Dossier) | `avalon` |
| `party-plaza/` | Party Plaza: Lantern Mansion, Candy Orchard and Plaza Chase in one room. A prototype: not on the hub, and `party-plaza/.no-deploy` keeps it from deploying | `party-plaza` |
| `hub/` | Game Night landing site | `boardgames` |

## Working on a game

```bash
cd <folder>
npm install
npm run dev      # local table
npm test
npm run deploy   # wrangler deploy to that game's Worker
```

## Adding a new game

1. Create a new folder for the game with its own `wrangler.jsonc`.
2. Deploy it as its own Worker.
3. Add an entry to `hub/games.json` (name, URL, tagline, art) and redeploy the hub.

The games were imported from their original standalone repositories
(`bean-table`, `eucalyptus-mosquito`, `machikoro2`, `quacks`, `wits-and-wagers`).
The per-game `.github/workflows` files are kept for reference; GitHub only runs
workflows from the repository root, so they are inactive here.
