# Rules recheck

The requested recheck uses the supplied `Modern-Art-Ph_Rulebook_English.pdf`, including its full auction explanations on pages 3–6 and summary on page 8. The earlier Card Game rulebook is not a source for this engine.

## Ties

Page 4 gives the auctioneer priority in a tied Hidden auction. Otherwise the first tied player clockwise from that auctioneer wins. In a Double takeover, that means the second contributor, who becomes the new auctioneer. Submission arrival order does not affect priority. Tests exercise every auctioneer position and every tied pair at five players with both forward and reverse submission order.

Page 5 breaks popularity ties by the artist's board position. The five replacement groups retain that order. A four-way popularity tie at the paid cutoff verifies that the earlier groups receive the remaining value tiles and later groups receive nothing.

Page 7 says the most money wins but gives no additional final-score tiebreak. The implementation records all players tied for the most money as shared winners. It does not apply the Hidden-auction clockwise tiebreak to final scores.

## Card counts

Page 2 establishes 70 cards and artist totals of 12, 13, 14, 15, and 16. Page 6 gives opening and later deals of 10/6/6/0 at three players, 9/4/4/0 at four, and 8/3/3/0 at five. Tests observe these transitions in complete actual games and verify the unused deck ends with four, two, or zero cards respectively.

The supplied Philippine-edition book does not enumerate every artist's auction-symbol counts. The existing older standard reference inventory remains documented in `SOURCE_NOTES.md`; this review checks that the deck matches that inventory without claiming physical Philippine-edition certification.

## Double auctions

Pages 4–5 establish the following behavior. The original auctioneer gets the first optional opportunity to contribute the second work. Declining passes the opportunity clockwise. The second work must be the same artist and cannot itself be Double. Its auction method sells both works as one lot. The contributor is the new auctioneer and receives the full payment. If that player buys the lot, the payment goes to the bank once for the pair. Play continues clockwise from the new auctioneer, skipping players between the contributors. If everyone declines, only the original Double painting is awarded, for free.

When the first work is an artist's fifth, the round ends immediately before any contribution. When the second work is fifth, both remain unsold. Both offered cards count toward popularity. The engine also ends without selling a final available painting when all hands are exhausted. The recheck covers exhaustion in either Double position as well as all four possible second-card auction methods.

## Result

No engine rule defect was found in this recheck. Thirteen additional source-focused tests were added. The existing and new engine, interaction, and demo tests all pass, 45 tests total:

```sh
node --test modern-art/test/engine.test.js modern-art/test/interactions.test.js modern-art/test/demo.test.js modern-art/test/rules-review.test.js
```

`src/engine.js` and `public/engine.js` remain unchanged and byte-identical. Presentation and card-art changes are verified separately.
