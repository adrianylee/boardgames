# Rules source and decisions

The supplied `Avalon Big Box Edition Rules.pdf` is the rules authority. It was visually read from page renders because its text is scanned. Relevant physical page numbers are 4–9 for the base game, 10–11 for optional characters, 12–16 for role modules, and 16–20 for named optional modules and Plot cards.

## Excalibur with special Quest cards

The book describes switching a submitted Quest card with “the other” Quest card but does not define that exchange for Rogue, Magic, or Message cards. The user explicitly chose to allow those module combinations while switching only ordinary Success and Fail cards. Special cards remain unchanged. Excalibur still privately shows its holder the original target card, and the original player does not learn any replacement through their private projection.

The Leader cannot keep Excalibur. Its holder cannot target themselves, a faceup card, or a card removed by Trapper. Trapper resolves first, then Excalibur, then Ambush.

## Plot deck inventory

The supplied book states seven Plot cards at five or six players and fifteen at seven or more, but does not provide each type’s multiplicity or the five-plus/seven-plus markings. The reference composition follows [avalon-game.com’s Plot implementation](https://avalon-game.com/wiki/expansions/plot_cards/). It is not certified as the supplied physical edition’s exact deck.

The seven-card reference deck contains two Lead to Victory, two Ambush, one The King Returns, one Restore Your Honor, and one Charge. The fifteen-card reference deck adds two The King Returns, one Charge, one Show Your True Nature, two Are You the One, one We Found You, and one Show Your Strength.

The host can replace this composition in lobby settings. The engine checks card kinds and the correct total for the player count. This source gap affects draw frequency, not the implementation of each printed effect.

Two Charge holders submit privately and reveal simultaneously before other players choose, as expressly stated on page 19. General clockwise Plot priority does not override that exception.

## Role interpretation

The page 11 text lets Trickster lie, while requiring Troublemaker to lie. Trickster therefore chooses either apparent loyalty for each check. An ordinary checked character receives a single forced confirmation. This preserves privacy across the common inspection interaction.

Page 15 makes Good Message a Success and Evil Message a Fail. Only Good Messengers receive an explicit two-use restriction. The Evil Message token count is capped at its two printed tokens; its card remains a legal submission afterward.

Page 13 allows either Rogue or both. At five or six players, the Watch is absent during the first two Quests. Page 14 grants a Rogue a partial team victory only after the fifth Quest when individual conditions were not met. Page 16 transfers the final assassination to a correctly recruited Untrustworthy Servant.

The second source review checked printed pages 4–20 directly at readable resolution. Page 10's five-player Percival instruction was missing from configuration validation. A regression reproduced the missing rejection, and actual five-player starts now require Mordred or Morgana with Percival. Earlier incomplete lobbies may still plan their setup before players join.

The public display now includes all held Plot owners and each Quest's revealed cards, including Rogue and Message symbols. These were already public in engine projections but were not all visible in the Dossier table.

Printed page 15 describes qualifying Messenger backup effects as optional. The existing engine applies them automatically. A private team decision procedure is awaiting user clarification; the book does not specify how a team resolves disagreement. This remains an open rules connection, including when odd Magic makes declining one's own backup useful.

## Reused art

The following copied modules retain their original bytes and are checked by `test/art.test.js`:

- `magical-athlete/public/art.js` and `art-1.js` provide the racer art kit and drawings.
- `dutch-blitz/public/art.js` and `rules.js` provide the original SVG figure and motif objects.
- `coup/public/index.html` supplies the complete hidden SVG portrait sprite, extracted into `public/art/coup.svg`.

The layouts, council tokens, and CSS 3D scene are new code. No raster image generation was used.

## Source review matrix

| Printed page | Rule checked against the book | Engine connection |
| --- | --- | --- |
| 10 | Mordred is hidden from Merlin. Oberon neither knows nor is known by other Evil players. | Initial private information filters. |
| 10 | Morgana requires Percival. Non-variant Lancelots know each other. | Configuration and initial private information. |
| 10–11 | Lunatic must Fail. Brute may Fail only on the first three Quests. Revealer reveals after the second failure. | Quest options and public role transition. |
| 11 | Cleric checks the initial Leader. Trickster may lie. Troublemaker must lie. | Private loyalty response and continuation. |
| 13 | Either Rogue can be included alone. Evil Rogue is hidden from Evil and Merlin. | Role selection and private information. |
| 13 | At five or six players, the Watch is unused on the first two Quests. | Count-dependent Watch phase. |
| 14 | Rogue individual victory needs its Rogue card on the third matching result and at least one earlier Rogue card. Partial victory is possible after the fifth Quest. | Separate full and partial outcomes. |
| 14 | Evil Sorcerer cannot Fail. Odd Magic reverses a result; even Magic cancels. | Card legality and result resolution. |
| 15 | Good Message is Success; Evil Message is Fail. Only Good Messengers have a printed two-use limit. | Message card options and Fail counting. |
| 15 | Backup affects the fifth Quest, including final Messages. Opposing backups cancel. | Backup before Magic and victory. |
| 16 | Correct recruitment transfers assassination to the Untrustworthy Servant. | Role permission and UI forms. |
| 16 | Trapper removes one card and only the Leader sees it. | Hidden removal before the result. |
| 17 | Lady acts after Quests two, three, and four. Past holders cannot be checked. | Timing and target eligibility. |
| 18 | Leader cannot hold Excalibur. The holder sees the original target card. | Assignment, targeting, and private information. |
| 18 | Excalibur precedes Ambush and cannot change a faceup We Found You card. | Ordered card-resolution windows. |
| 19 | Two Charge holders reveal simultaneously before other players choose. | Charge submission barrier. |
| 19–20 | Plot ownership is public. Immediate effects resolve on receipt. Retained cards get clockwise opportunities from the Leader. | Plot distribution and decision windows. |
