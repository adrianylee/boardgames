# Verification

`node --test avalon/test/*.test.js` passed all 55 tests from the repository root. `node --check avalon/public/app.js` also passed.

The Dossier source recheck added literal five-through-ten-player team and Quest table assertions, every possible approval split at each count, the fourth-Quest Fail threshold at all six counts, and rejection-track reset after approval. A regression first reproduced the missing five-player Percival restriction. Five-player starts now require Mordred or Morgana with Percival; an incomplete lobby may still plan its roles. Symbol tests check distinct accessible Quest and allegiance icons and the printed Plot timing categories.

The independent source probes passed seven additional assertions for Message polarity, odd Magic, final-Quest Message and backup interactions, and transfer of assassination to a recruited Servant. Run `npm run test:source` from this folder.

The independent composition run passed 2,596 games and 221,842 valid commands. It exercised 14 gameplay phases, crossing valid role pairs with all 16 module selections at ten players, plus module selections and valid solo roles at five through nine players. Thirty-three intentionally invalid role configurations were skipped after their validation errors. Every accepted game finished within the command limit, and private cards, decks, and loyalty queues stayed out of player projections. Run `npm run test:combinations` from this folder. The saved result is `test/composition-result.json`.

This run does not enumerate every larger role subset or possible decision history. Source assertions and targeted regressions establish printed-rule behavior; the composition run checks legal command progression and privacy across the sampled combinations.

The suite includes 38 complete forms-driven expanded games, six complete base games across five to ten players, targeted role and module interactions, private projections, rejected-command rollback, real copied-racer availability, unchanged copied-art bytes, and the Worker’s actual persistence/resume handlers with storage and socket mocks.

The focused interactions include the fourth-Quest threshold, odd/even Magic, ordinary and special-card Excalibur behavior, hidden replacement protection, Trapper removal, fifth-Quest Message backup cancellation, Rogue Watch timing, solo Rogues, Rogue full and partial outcomes, recruitment actor transfer, Trickster truth and lies across all loyalty sources, Troublemaker’s forced false allegiance, all nine Plot effects, and simultaneous Charge reveal.

Live local transport was verified with `node avalon/test/transport-smoke.mjs http://127.0.0.1:8956 5`. The server served the table, created distinct authenticated seats, rejected an invalid resume token, preserved a valid resumed seat, denied a non-host start, broadcast a host start, excluded server-only deck data, and rejected an unknown action.

The parent task visually inspected all four styles in the in-app browser and used demo controls to propose a Team, cast all seven votes, submit Quest cards, and resolve a Quest. That inspection found missing Athlete racer identifiers and low-contrast 3D action labels. The final visual recheck confirmed real portraits for every Athlete seat and readable 3D action labels. A real room-creation check confirmed that all optional role and module checkboxes initially remain off, and saving Excalibur changes the host's game to Expanded.

The hub release was deployed through the repository workflow. Storage mocks alone do not establish deployed Durable Object behavior. Plot draw frequencies remain a disclosed source gap because the supplied rulebook omits the physical deck’s exact multiplicities.

The latest Dossier browser check confirmed allegiance and Plot timing symbols, a public owned Plot card, and a resolved Quest record containing both revealed Success symbols and Message totals. The five-seat authenticated transport check was repeated successfully after these changes.

One clarification remains open: the printed Messenger backup says a qualifying team may apply its fifth-Quest effect. The current implementation applies it automatically. A private optional decision and a way to resolve disagreement within a team await the user's ruling; this behavior is not certified as the complete printed rule.

## Hub release

The release at `c718ce041b804943f75361da147bbd70f204a2d4` was pushed to GitHub main. The [Cloudflare workflow](https://github.com/adrianylee/boardgames/actions/runs/46117060717) completed successfully for Modern Art, Avalon, the hub, and the merged Crew branch. The actual deployed [Dossier table](https://avalon.beancryptomogul.workers.dev/?style=dossier) passed the transport smoke with five authenticated seats. The browser submitted a Team proposal and reached voting. Both deployed probes checked create/join, invalid-token rejection, valid resume, non-host start rejection, host start broadcast, private-state protection, and unknown-command rejection.

The deployed hub displayed both game names inside their cover images with their actual game art. Secret Hitler appeared under Extras with its original cover and external link. The integrated release suite passed all 163 tests, including the merged Crew and Wavelength checks; seven separate Avalon source probes also passed.

The smoke script uses the API shared by the local server and Worker. A local-only `/api/health` assertion was removed after confirming the deployed Worker does not define that route. Game endpoint assertions remain unchanged. Deployed persistence was exercised by seat resume, without claiming a forced Worker restart.
