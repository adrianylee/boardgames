# Rules audit

Reference: Rio Grande Games, Bohnanza Version 5.0 (2017), https://www.riograndegames.com/wp-content/uploads/2013/02/Bohnanza-Rules.pdf.

The printed card illustrations on pages 2 and 7 were visually checked, including the gold icons beneath Garden and Cocoa's numbers. The implementation follows that specific edition.

| Rulebook page | Implementation | Automated coverage in `test/engine.test.js` |
|---|---|---|
| 2 | `newGame`, `beanTypes` | Every requested mode/count, deck inventory, initial hands/fields |
| 2–3 | `plantHand`, `beginTrade` | Fixed hand order, first/second card limits, empty hand, mixed fields |
| 4 | `offer`, `accept`, `cancel`, `available`, `take` | Active-player participation, arbitrary ratios, consent, gifts, preserved order, unavailable cards, duplicate acceptance |
| 5 | `endTrade`, `plantReceived` | Received cards remain separate; all players complete planting before drawing |
| 5–6 | `harvest`, `canHarvest`, `payout` | Every payout boundary, whole fields, out-of-turn harvests, protection, physical cards used as coins |
| 6 | `draw`, `reshuffle`, `finish` | Immediate reshuffle; final exhaustion during reveal/draw for all eight setups; final scoring; tie order |
| 7 | `beanTypes`, `drawOne` | All expansion counts 3–7; correct removed types; clockwise one-card draw; second exhaustion for 3 players and third for 4–7 |

## Explicit digital choices

- Game type and exact seat count are selected at room creation; the host selects the starter before the deal. No third-field purchase or custom house-rule toggles are provided.
- One-card draw buttons create opportunities to harvest between draws. Trading unlocks after the reveal is complete (or after the only available final card).
- Harvests automatically turn the correct number of actual field cards into coins; there is no coin-card selection prompt. All cards in a field are the same type, so the identity choice cannot change future bean composition. Remaining cards go to discard, and coin cards never reenter circulation.
- Rules & reminders appear on the homepage, in lobbies and at game tables. Mode-specific field and draw rules are displayed.
- Offers are proposals, not reservations. Accepting one revalidates the cards atomically and invalidates overlapping offers. Stale table revisions cannot change game state. Revise / reoffer withdraws the existing offer and copies it into the draft editor; sending the replacement requires fresh acceptance. Declined deals can also be proposed again.
- Players select which of their matching cards to send when accepting an offer; they may choose a revealed card when active. Requested types do not reveal the recipient's hidden hand.
- The rulebook does not specify a recovery procedure for the unusual state where the draw and discard piles are both empty before the last deck exhaustion. The app does not fabricate cards or declare a winner: it pauses drawing until a legal harvest supplies discards. If no such harvest is possible, the game remains paused; this undefined case needs an agreed ruling rather than an invented rule.

These choices concern online interaction and an explicitly unspecified edge case. They do not add alternative scoring, flexible hand ordering, automatic forced trades, or older-edition field purchases.

## Uploaded-rulebook reconciliation

The user-uploaded Bohnanza-Rules.pdf is byte-identical to the previously selected publisher PDF (SHA-256 c0c14fc97fe28df6fd3f315ca7d6ad1b5469c91131307b867877682b50ad610f). It is Version 5.0 (2017), not a different later edition.

This revision completes the multiplayer expansion settings from page 7 by adding 3- and 4-player expansion rooms, including the 3-player two-pass ending. Both supported modes now explicitly identify Rio Grande in room creation. Existing rules that already matched the PDF remain in force, including page 6 singleton protection. “At any time” means harvesting is allowed outside your turn; it does not remove that protection or allow harvesting another player’s fields. Page 8’s distinct two-player Bean Duel remains outside the multiplayer implementation.

The original sprite atlas, bean definitions, and payout values remain unchanged. Card rendering now uses brighter coin icons and visual trade/field aids.

## Optional online table actions

`src/table-controls.js` implements majority-authorized turn automation, agreed draws, market annotations and targeted reminders separately from the normal engine. Automatic turns only call the existing `act()` rules engine; none of its ordinary rules were changed. The only engine-file change is exposing an agreed-draw outcome to the client. Agreed draws do not masquerade as a rulebook tie or calculate a final score. Skip automation never controls another player's pending planting and resumes after those required moves.

Presence is tracked by authenticated sockets and heartbeat timestamps. A socket close/error begins a 60-second empty-room grace only if no other live socket remains. Silent sockets time out after 90 seconds. Reconnection cancels the empty timer; a room already past the grace cannot be revived by a stale recovery key or heartbeat.
