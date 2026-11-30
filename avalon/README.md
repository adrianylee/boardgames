# Avalon Big Box

Five to ten players share one authoritative room engine. Dossier is the selected presentation and opens by default. The base game is selected by default. The host adds optional roles and named modules in the lobby. The other three interactive presentations remain available and use the same engine.

## Run

From this folder, run `npm run dev` and open `http://localhost:8956`.

The page opens an interactive local demo. Switch seats by clicking a player, or use **Play next demo action** to exercise the next legal decision. Scenario choices demonstrate base rules, Rogues, Sorcerers, Messengers, Plot cards, and secret roles. **Play with friends** creates or joins a multiplayer room. Each browser tab retains its own seat in session storage. Refresh resumes the seat.

Local rooms live in memory and close when the server restarts. The Cloudflare Worker uses a SQLite Durable Object per room. `npm run dev:cloudflare` requires the Wrangler development dependency. Pushing changes to main runs the repository's Cloudflare deployment workflow.

## Prototypes

| Query | Table | Reused assets |
| --- | --- | --- |
| `?style=coup` | Dossier board with pinned portraits and private files | Original Avalon SVG portraits per character, night-blue and gold palette |
| `?style=athlete` | Stadium council with rubber-hose racers | Magical Athlete art kit and actual racer drawings |
| `?style=blitz` | Stamped card table | Dutch Blitz SVG figures, motifs, and palette |
| `?style=3d` | Orbitable spatial council with raised Quest tokens and standing cards | Avalon portrait objects on CSS 3D stands |

The 3D table supports dragging its empty table area and a keyboard-accessible orbit slider. Action controls stay in a flat panel for readability. Layouts adapt to mobile widths. Private roles can be concealed before handing over a device.

Quest choices, revealed cards, private allegiances, and publicly held Plot cards carry distinct symbols. The public Quest record shows revealed card types without player identities. All players can inspect the public Plot ownership register. Plot symbols distinguish immediate effects, cards held until used, and cards that remain in play.

## Included rules

The base game includes all player counts, exact Team sizes, private voting, five rejected Teams, Quest resolution, the fourth-Quest two-Fail rule, Merlin, the Assassin, and end-game assassination.

Optional characters include Percival, Mordred, Oberon, Morgana, Lancelots, Lunatic, Brute, Revealer, Cleric, Trickster, Troublemaker, either or both Rogues, Sorcerers, Messengers, and Untrustworthy Servant recruitment. The host can designate an optional Evil role as Assassin while preserving team quotas. Recruitment transfers the assassination to the recruited Servant.

At five players, Percival requires Mordred or Morgana, as stated on printed page 10. A host may plan Percival before the roster reaches five; the final start checks the actual player count.

Modules include Trapper, Lady of the Lake, Excalibur, and all nine printed Plot effects. Explicitly labeled variants and inset optional tweaks are excluded. Lancelots know each other and do not switch allegiance. The inset Junior/Senior Messenger recognition variant and optional Evil Sorcerer concealment are excluded.

The Watch is assigned only from Quest three onward at five or six players, and on every Quest at larger counts. Rogues earn an individual win through their Rogue-card conditions. A Rogue that misses those conditions can earn a partial victory when its team wins on the fifth Quest.

Good Message cards count as Success and Evil Message cards as Fail. Each Good Messenger has two Message uses. The printed text states no corresponding use cap for the Evil Messenger. Its public token count saturates at two, the threshold used for its final-Quest backup. On the fifth Quest, Good backup removes one Fail, Evil backup adds one Fail, and simultaneous backups cancel before Magic reversals.

Trickster can choose Good or Evil when loyalty is checked. Troublemaker must appear Evil. Every loyalty inspection uses the same private confirmation window, so a visible extra decision cannot identify Trickster. Only the inspecting player receives the report.

## Verification

Run `npm test` for rules, hidden information, rejected-command rollback, full game traces, reused-art checks, and Worker handler persistence tests. The forms-driven traces play every base player count and sampled valid expansion combinations, including a ten-player game combining Rogues, Sorcerers, Messengers, recruitment, Trapper, Lady, Excalibur, and Plot cards.

For a running local server, run `node test/transport-smoke.mjs http://127.0.0.1:8956 5`. This checks actual room creation, separate seat credentials, resume-token rejection, host permissions, start broadcasts, hidden-deck protection, and invalid actions.

Worker tests run the real message and resume handlers with mocked storage and sockets. They prove handler behavior and serialized reloads. They do not prove a deployed Cloudflare service. Browser results are recorded by the parent task.

See [SOURCE_NOTES.md](SOURCE_NOTES.md) for source gaps and the approved Excalibur ruling.
