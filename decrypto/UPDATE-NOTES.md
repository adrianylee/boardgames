# Version 1.3 — sound, themes, and table activity

- Small sound and light/dark buttons sit immediately left of How to Play. Preferences persist locally.
- Gentle synthesized cues for public moves, phase changes, and notices; mute stops all cues. Browser interaction is required to enable audio. No audio files or extra network requests.
- Subtle phase/button animations respect reduced-motion settings.
- Table talk includes a compact scrolling table log with player-colored banners and a highlighted latest action. Private drafts, guesses, notes, and chat are excluded.

# Version 1.2 — rejoining, short-team pauses, and clearer rules

- Kicked players may join again in the same browser with a fresh seat. Old seat credentials stay invalid.
- Standard play pauses below two players on either team; three-player mode keeps its 2 + 1 minimum. Pending game checks exclude removed seats.
- The clue timer freezes while paused and resumes with its remaining time. A removed clue giver’s unfinished transmission resets.
- Expanded Laser Drive into a step-by-step guide with examples and linked both official publisher rulebooks inside How to Play.

## Deploy this update

1. Extract the updated ZIP into a fresh folder.
2. Open a terminal in `decrypto-cloudflare`.
3. Run `npm ci`, `npm test`, then `npm run deploy` (run `npx wrangler login` first if needed).
4. Open the **new URL printed by Wrangler** and hard-refresh. Create a new room for this version.

The Worker name is now **`decrypto`**. If you previously used `eucalyptus-private-table` or `decrypto-private-table`, the new name creates a separate Worker and URL. It does not automatically rename or delete the older deployment. Existing games and saved seats on the old hostname do not migrate. This package does not modify your Beananza deployments.

## Changes

- Copy invite URL opens the Join tab with the room code prefilled. Passwords are never included in invite URLs.
- No seat/capacity selector. Maximum 12 players; the thirteenth is rejected.
- Three-player checkbox unlocks only at exactly three actual lobby players. Otherwise it is disabled; a joining fourth player disables it in a pregame lobby. Standard games cannot start with fewer than two per team.
- Teams can rename themselves before play. Hosts can rename either. Names follow scores, stands, sheets, announcements, and final results.
- New players can join during play and are assigned to the smaller team, randomly on a tie. They enter the upcoming turn queue before the current encryptor repeats. Already-locked team decisions remain locked.
- Added majority kick/draw votes underneath chat, with confirmation, table-wide notification, 30-second server deadline, and no as the default for unanswered ballots. Voters are fixed at proposal time.
- Kick removes the seat and pending ballots, replaces a removed encryptor/verifier, and invalidates its saved seat token. The same browser can immediately join again with a fresh seat.
- A draw ends play immediately. Any remaining player can return everyone to the lobby.
- Added Full Rules at the top of every page, with a sticky close button and a scrollable explanation. The sidebar now highlights the current step in a turn-order cheatsheet.
- Compact Table talk / Round talk: inline name and message, scrollable history, one-line composer, Enter-to-send, and a send icon.
- Pregame replacement voting uses player-color pointers on the stand. Teams can revise choices until the last eligible player at the entire table votes.
- The secret code is vertical and aligned with the clue-entry rows, replacing confusing clue-number labels.
- Pen draws immediately on the sender’s screen and sends one completed stroke to teammates. Strokes fade over five seconds.
- Both teams prepare final guesses concurrently and reveal together. The challenger is verified first. Only the opposing team’s next encryptor confirms exact/close-enough matches.
- Four final guesses appear in one row, in slot order.
- Larger visual tokens have antenna / crossed-signal / disc symbols. Award notices stack across the table and fade after five seconds.
- Timer is exactly 35 seconds. Display uses server-relative time plus monotonic browser elapsed time, avoiding the reported 133-second clock-skew display.
- Any wrong own-code sequence produces one miscommunication token total, not one per digit. A category penalty and own-code failure cannot give the same team more than one black token in a round.

## Word-bank edit

Interpreted the examples as a request to remove **multi-word entries**, not two-character words. Removed only these 13 entries; every other word and its order is unchanged:

`big bang`, `big ben`, `ice age`, `ice cream`, `joan of arc`, `king arthur`, `kung fu`, `loch ness`, `mona lisa`, `new york`, `notre dame`, `scuba diver`, `st patrick`.

Remaining: **1,356** words.

## Joining and removal edge cases

- A fourth player joining an active three-player game finishes that round under three-player rules. If the game continues, the next round switches to standard play and Black receives a private stand. A game-ending result in the current round still stands.
- A kicked encryptor’s unfinished clues and hourglass reset for the replacement; already-submitted clues stay fixed.
- If there is no teammate left to decode a giver’s code, play pauses without a penalty; the giver cannot decode their own known code.
- If either team falls below two players, play pauses until new players restore the minimum (2 + 1 in three-player mode). Chat and draw voting remain usable.
- New joiners vote on unlocked decisions. They cannot revise a previous locked decision or vote in a kick/draw ballot begun before they joined.

## Verification

Automated rules, server-contract, privacy, clock, and HTML-generation checks are included in `test/`. Run `npm test`. Cloudflare deployment dry-run is also checked before packaging.

Live browser layout and real-network multiplayer QA remain unverified in this workspace: the local Cloudflare preview cannot start because of its `uv_interface_addresses` environment error. Follow the deployment smoke test before your next full game.
