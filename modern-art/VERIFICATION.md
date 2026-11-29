# Verification

The independent completion pass ran these checks on 2026-11-27.

| Check | Observed result |
| --- | --- |
| `node --test modern-art/test/*.test.js` from the repo root | 50 tests passed, none failed after the Salon card update |
| Complete engine traces | Five games at each of three, four, and five players terminated |
| Complete demonstration traces | All five auction fixtures terminated with no duplicate live card ids |
| Browser source parity | Served engine and demo files exactly matched their source files |
| JavaScript parse checks | App, scene, and extracted horse module parsed |
| Actual HTTP/WebSocket smoke at `http://127.0.0.1:8955` with three independent seats | Passed create, join, distinct tokens, invalid-token rejection, valid resume, non-host start rejection, host start broadcast, hidden-deck protection, and unknown-command rejection |

The independent review found duplicate cards in the initial demonstration fixture. Some cards appeared in both a private hand and a public collection, and the deck still contained cards assigned elsewhere. The fixture now reserves every card from one 70-card pool. Tests check unique inventory and complete games for each demo auction type.

Core interaction tests include Double takeovers resolving through Open, One Offer, Hidden, and Fixed Price auctions. They verify payment to the new auctioneer, no payment to the first contributor, and clockwise continuation from the new auctioneer. Other tests cover fifth cards in either Double position, an exhausted final card, empty-handed bidders, cumulative valuation only for artists ranked this round, hidden ties, affordability, and invalid-action rollback.

The first transport attempt ran into Windows network isolation. The preview server was restarted outside that isolation and the actual HTTP/WebSocket smoke then passed. The failed network attempt is not counted as verification.

Visual browser inspection is owned by the parent task. Engine and transport tests do not prove visual layout or successful WebGL rendering. Persistence across a deployed Worker restart and physical Philippine-edition symbol counts were not verified.

The Salon update adds tests that read all seventy actual artwork files and confirm unique identities, paths, and content hashes, printed artist counts, canonical card mapping, and original-game provenance. Every full and compact card render must include its matching auction symbol. Negative controls reject repeated paths, changed bytes, and missing inventory. The complete art build and JavaScript parse check passed.

The parent inspected the Salon table, card symbols, owned collection thumbnails, and the filterable artwork catalog in the real browser. All seventy catalog images decoded successfully. Long Shot's catalog showed eight individual horses and distinct duck, track, and venue captures. An independent reviewer reproduced the complete registry byte-for-byte in a scratch build and found no blocking presentation or action-wiring defects. The parent reran all 50 tests and the three-client HTTP/WebSocket smoke successfully after the presentation changes.

## Hub release

The release at `c718ce041b804943f75361da147bbd70f204a2d4` was pushed to GitHub main. The [Cloudflare workflow](https://github.com/adrianylee/boardgames/actions/runs/46117060717) completed successfully for Modern Art, Avalon, the hub, and the merged Crew branch. The actual deployed [Salon table](https://modern-art.beancryptomogul.workers.dev/?style=salon) passed the transport smoke with three authenticated seats. The browser loaded all seventy catalog images and submitted a bid. Both deployed probes checked create/join, invalid-token rejection, valid resume, non-host start rejection, host start broadcast, private-state protection, and unknown-command rejection.

The deployed hub displayed both game names inside their cover images with their actual game art. Secret Hitler appeared under Extras with its original cover and external link. The integrated release suite passed all 163 tests, including the merged Crew and Wavelength checks; seven separate Avalon source probes also passed.

The smoke script uses the API shared by the local server and Worker. A local-only `/api/health` assertion was removed after confirming the deployed Worker does not define that route. Game endpoint assertions remain unchanged. Deployed persistence was exercised by seat resume, without claiming a forced Worker restart.
