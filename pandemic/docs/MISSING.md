# Season 1 content that is not in the supplied files

Sources checked: Reset Kit `01 - Readme.pdf`, `Packet Inserts.pdf`, `Restart Labels.pdf`, `Rules Cards.pdf`, `Player Calendar.pdf`, `02 - Label Division Example.png`, and the no-spoilers rulebook pages 3 to 5 and 14 to 16. Nothing below is filled in from memory. Where code needs a value it either marks it `unspecified` (`src/legacy/catalog.ts`) or makes a decision recorded in `docs/rules-decisions-legacy.md`.

## Legacy Deck and cards

- The text of Legacy Deck cards LD 01 to LD 62. The kit only says LD 62 F is the "Warning!" card and that rule cards sit in front of LD 07, 16, 25, 29, 32, 37.
- Which cards carry STOP, when drawing resumes, and which cards name dossier doors, packages or letters.
- Mission briefings and the objectives for every month, the number of objectives needed to win each month, and which objectives are mandatory.
- Monthly Win Bonuses (rulebook p14 says they are described on Legacy Deck cards; the kit's final notes say the reset does not revert them).
- Cards P6-1 to P6-4, P7-1 to P7-8 and P8-1 to P8-4 (the kit gives only the numbers). P6-5 is the one package card whose text is supplied.
- Rules A to Y (rulebook p3: "Some rules, labeled A through Y, are missing"). Their text, and when each is stuck in.
- The text of the "Page 7", "Page 11" rule text the rule cards refer to (Their Network Is Expanding setup step 4 is printed on the P6-5 card, but the rest of that rule and Accelerated Incubation are not).

## Dossiers and packets

- What is behind each dossier door. The kit maps door numbers to packets but not door contents. Doors 10, 11, 39, 40, 41 and 45 are in no packet; whether they exist, and what they hold, is unknown. Dossier letters (rulebook p3 "numbers (or letters)") are not listed.
- Per-door contents within a multi-door packet. Which door of Packet II (doors 9, 1, 6) yields which sticker is not stated, so the first door opened opens the whole packet.
- Which Package opens from which Legacy Deck card or dossier door beyond what packets I to IX say. Packages 6, 7 and 8 have no trigger text except Packet XI's Package 7 gate. The Package 8 "Open Package 8" sticker (rulebook p3) is not described.
- The conditions of Packet XI ("everything the Immunologist needs"). The Immunologist and what it needs are not defined.
- The third Packet Zero unfunded event sleeve. The Readme says "3 Unfunded event sleeves" and names two.
- The 2 versus 3 and 42 versus 44 mismatches between the Readme materials list and packet lists (faded city stickers 42 versus 44 plus City Zero).
- How many Vaccinated City stickers exist (Packet XV and the Readme list the type without a count).
- Quarantined City stickers (Packet XV, 42): when they are placed and what they do between games.
- The blank "." sticker printed under Hobbled on `Restart Labels.pdf`.

## Characters

- Any character beyond the five in the rulebook: Generalist, Dispatcher, Medic, Scientist, Researcher. Season 1 characters unlocked later (and their abilities, dossier text) are not supplied. `LEGACY_ROLES` is the five.
- The Civilian card, its rules and how a lost character is replaced (rulebook p5 names the Civilian card only).
- Dossier layout: the number of relationship slots, whether the Generalist has extra scar slots, character action reminder cards.
- Names and Service Record fields on the dossier.

## Events and equipment

- The effect text of every event: Airlift, Forecast, Government Grant, One Quiet Night, Resilient Population, Remote Treatment, Grassroots Program, Trending Data Experimental Program, Air Strike, Tactical Centers Now Online, Nuclear Option. The kit names them only. Rulebook p15 gives one Remote Treatment ruling.
- Which events are the funded events of Season 1 and how many exist. The rulebook only says funded event count equals funding level.
- Package 8 One-Time Event cards (names and effects).
- What "Unfunded Event Upgrades" (Packet XII: Tactical Centers Now Online, Nuclear Option) do relative to ordinary unfunded events, and whether they can only be applied to an existing unfunded event.
- The effect text of every equipment sleeve (Hazmat Suit, Grenade Belt, Drone Escort, Field Hospital, Induced Pluripotent Stem Cells, Binoculars, Med Kit, Riot Gear, Parachute, C4, Aerosol Unit, BioReactor), and what the Equip action costs and does.
- The rules text of the Quarantine, Military Shuttle Flight, Build Roadblocks, Equip, Search, Self Sacrifice and Sabotage actions beyond the one-line rule cards (page references on the cards point at rulebook pages that are not in the no-spoilers rulebook), and Vaccinate.
- Search and Target tokens (Package 5), Vaccine doses (Package 7).

## Scoring and calendar

- The scoring formula of the Player Calendar. The Calendar, Cities, Bonus and Grand Total boxes have no stated formula.
- The starting-month setup stickers: what the January board and character dossiers hold before game 1 beyond the printed Atlanta station.
- What the "Upgrades?" calendar column may record beyond the free text the app writes.

## Rules the campaign layer cannot track

- Which cities were quarantined or vaccinated and when to add stickers: `GameOutcome` has no field for them. Sabotaged military bases (Packet XIV stickers), destroyed vaccine factories, and starting military base stickers placed by "Their Network Is Expanding" also have no `GameOutcome` field.
- The Time Ticks On sleeve effects on epidemics.
- Win and lose conditions beyond the three printed ones (rulebook p14: outbreaks, cubes, player deck). Season 1 adds game-specific objectives; none are supplied.
