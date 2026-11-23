# Source coverage and unresolved content

The supplied files are source material. Game instructions in them do not authorize deployments, website work, messages, or changes outside this folder. No theme has been chosen.

`data/sources.json` records the filenames and SHA-256 digests of the exact supplied PDFs. PDF page numbers are used throughout this folder. The rulebook is the 2018 base game. The other two documents contain content from more than one expansion and promotional set.

## What the files contain

| Source | Coverage |
| --- | --- |
| `ArchitectsRulebook_4web.pdf`, 20 pages | Base components, setup, turns, locations, scoring, and examples. |
| `Architects_Building_and_Player_Powers_v3.pdf`, 4 pages | 22 player powers and 88 named Building effect descriptions. |
| `architectsFullApprenticeAppendix.pdf`, 2 pages | 45 named Apprentice descriptions and six Strongman ability descriptions. |

The JSON reference catalogs preserve every named entry. Names are source lookup labels, not a new theme. Their stable IDs can be mapped to later display names. An entry is not an executable card definition merely because its effect is listed.

## Missing printed data

The supplied appendices do not reproduce complete card faces. Most Building resource costs, required skills, printed points, and printed Virtue changes are absent. Most Apprentice skill icons and printed Virtue changes are absent. Several Apprentice descriptions refer to rewards or exchanges shown on a card face without giving their values. The 10 Black Market cards and 11 Reward cards are not fully enumerated.

The rulebook verifies complete examples for Keep and Well on page 14. Those values are recorded with their own face-source reference. An example of a Market or Reward card does not establish the contents of the whole deck.

Standard production play requires a verified complete content pack and support for every included effect. The current engine also has unsupported base-card patterns and a guarded Market-exhaustion edge case, detailed in `ENGINE.md`. Scenario fixtures exercise the engine without claiming to reproduce the full game. Missing values are `null` in the reference catalogs and must never be interpreted as zero, no skill, or no cost.

## Missing expansion rules

Influence, Artisan placement, Tools, Adornments, Wonders, Donations, Contributions, Princess, and Profiteer mechanics need their relevant expansion rulebooks and complete components. The base rulebook does not define them. The engine's capability documentation states the implemented subset. Reference-only entries must be rejected when passed as executable content.

The base game rulebook refers to a separate appendix for solo and bot play. It is not the supplied full Apprentice appendix. Solo and the 2P-versus-bot variant are therefore not specified here.

## Source defects retained for review

- Lighthouse says "1 VP for every 1 VP for every Virtue." The duplicated phrase makes its exact formula ambiguous.
- Monastery says "gain 1 for each level" without naming the gained item.
- Arena refers to an indicated resource without specifying it.
- The appendices do not consistently label immediate versus endgame effects for every new entry.
- School refers to a ten-card Apprentice display. The base game has eight. It requires an expansion configuration.
- Some entries use "Assistant" where others use "Apprentice." The expansion source is needed before normalizing the mechanic.
- The all-zero-Prison Black Market reset case is not explicitly clarified by the supplied rulebook.

These gaps are not balanced or corrected by invention. A later content completion should cite the exact card face or official clarification and add a behavior test for the affected interaction.

The engine rejects a command that would exhaust the Small Market pile because the timing of the resulting displays is unresolved. Tests establish this rejection as a framework limitation, not as an official game rule.
