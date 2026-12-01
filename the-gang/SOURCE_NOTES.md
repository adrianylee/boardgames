# Rules source and decisions

The source is the user-supplied `683890-GangDeluxe-Rulebook-012726.pdf`, Deluxe Edition, document code 683890-02-210126. Base rules are on pages 4–11. More Players is on pages 12–13, Joker rules on page 17, tools and vaults on page 18, and the specialist effects used by Burner Phone on page 16. Exit-chip variants are on page 13, difficulty modes on page 14, challenge cards on page 15, poker variants on pages 17 and 18, and the Dealer on page 19.

The book lists ten tool cards but describes four types without giving their frequencies. The user approved a provisional mix of three Goggles, three Lock Picks, two Smoke Grenades, and two Burner Phones. The lobby and game state label it provisional. A host-imported inventory replaces the mix and is labeled host-provided, without claiming independent verification. The current importer supports at most five Burner Phones because each needs two distinct cards from the ten-card specialist deck.

The extra vault deck is three blanks and one lock for each of yellow and orange. The source states that two of five vault cards have numbered chips and shows the two different color cards on page 18.

The base game has no voluntary round-ending vote. The implementation advances immediately when every required chip is held, matching the printed rule. A pocket-card readiness phase is an online timing adaptation to permit the immediate specialist effects before chips are taken. Readiness resets when an immediate effect changes the cards.

Smoke Grenade changes the selected one or two pocket cards to the one chosen suit. This follows the card's singular “a suit of your choice” wording.

Public Goggles exposure follows the card if Coordinator passes it. Con Artist turns mixed cards face down, removing that exposure. Informant information is retained as a dated private observation and does not grant continuing visibility into a player's pocket.

The Jack specialist replaces another pocket card, unlike Hacker, whose drawn card may itself be discarded. The fifth suitless Jack is evaluated as four Jacks plus a Jack kicker as specified by the specialist explanation.

The code does not use artwork or original printed component designs. Cards are plain rank and suit labels, chips are plain numbers, and tools are text controls.

## Deluxe modules added later

Every module below is off by default. Each numbered item is a reading the rulebook leaves open, with the rule the engine applies.

### Exit chips (page 13)

1. Mega Mastermind is printed for ten players only. At seven to nine players it uses the Mastermind count.
2. Mastermind and Mega Mastermind change nothing below seven players. The easier variant changes nothing outside five and six players.

### Difficulty modes (page 14)

3. `stackOrder` is `ordered` by default, the rulebook's rule for a first play, or `shuffled`.
4. Professional and Master Thief reveal their opening challenges at random even when the stack is ordered. The rest of the stack keeps its order. Quick Access is removed first.
5. Master Thief puts the discarded lowest-numbered challenge at the bottom of the stack. The stack cannot run out in one game either way.
6. The rulebook lets the group decide who uses a revealed specialist and when. Online, any one player sends the action and names the target, and the card is then spent. An unused card is lost at the end of the heist.
7. A mode specialist keeps the timing of the same card on a Burner Phone. Investor, Coordinator, Math Whiz and Con Artist are used during the readiness check after the deal. The others are used before the showdown.
8. The game has one specialist deck. With Tools on, the specialists held by Burner Phones are taken out of the mode stack. If phones hold all ten, a failed heist reveals nothing.
9. Master Thief removes the specialist cards revealed after failures. Burner Phones still work there, because the Tools rules say the phone needs the specialist cards.

### Challenge cards (page 15)

10. A round whose chips are skipped (Quick Access, Hasty Getaway) still deals its cards. Under Stud the personal card is dealt, under Vote of Change the vote is held, and a dealer still picks.
11. Motion Detector and Laser Tripwires name "the community cards in Round 2". Hold'em and Omaha use the flop, including a flop a dealer chose. Stud uses the personal cards dealt in round 2. Banana Split uses the first card between each pair. Vote of Change uses the five community cards after the round 2 vote. Any alternative in a Joker stack counts.
12. The redrawing player draws as many cards as they hold at that moment. A Variant 1 dealer holds four after the flop.
13. If the white chips were skipped, nobody redraws. The printed modes never combine Quick Access with these two cards.
14. Retina Scan and Fingerprint Scan target the highest red star chip among the players in the showdown. A player holding an exit chip is not scanned.
15. The group guess is one submission from any other player, exit holders included, and it is final. It is checked when the heist is settled, so a Lock Pick used at the reveal counts.
16. Retina Scan looks at pocket cards only, not Stud face-up cards. Fingerprint Scan uses the variant's hand ranking.
17. With both scans active, Retina Scan is asked first.
18. Noise Sensors locks the 1-star chips. The 0-star chips at nine and ten players are not locked.
19. Blackout hides earlier rounds' chips from every projection until the heist is settled. The engine still remembers the white chips for Motion Detector and Laser Tripwires.
20. Security Cameras says three pocket cards instead of two. Under other variants it adds one card to that variant's pocket. Omaha still uses exactly two.

### Poker variants (pages 17 and 18)

21. Omaha before the flop reports the best two pocket cards. While the board fills it uses two pocket cards and up to three community cards.
22. Banana Split seats are a ring in join order. Each player uses the cards on both sides.
23. Vote of Change votes are hidden until everyone has voted, the online form of pointing on a count of three. Replaced cards go to the discard pile.
24. A Joker dealt face up in any variant becomes a stack of two alternatives, the printed community Joker rule.

### The Dealer (page 19)

25. The Dealer needs a flop, turn and river, so it is allowed with Hold'em and Omaha and refused with Stud, Banana Split and Vote of Change.
26. "Left" is the next seat in join order, as for the Coordinator.
27. Variants 1 and 3 offer the chip to the host's seat for the first heist and to the left of the last dealer afterwards. A decline passes it on. Once every other player has declined, the last player takes it.
28. Variant 2 prints no decline. The host's seat starts with the chip and it keeps travelling from heist to heist.
29. A Joker among a Variant 2 or 3 dealer's drawn cards may be played, where it becomes a Joker stack, or left to be discarded.

### Deck size

30. The rulebook does not say what happens when the deck runs out. The engine shuffles the discard pile into a new draw pile, leaving out Jokers and the Jack specialist card.
31. `start` refuses a table whose pockets and face-up cards could exceed 52 cards at once. The count adds one pocket card per player when the mode has challenge cards, one card for Hacker when specialists can appear, two for Joker stacks, and one for a drawing dealer. Seven Card Stud therefore seats at most seven players, or six with a difficulty mode.

No card frequencies were invented. The challenge and specialist stacks hold one card of each number, as the rulebook numbers them 1 to 10.
