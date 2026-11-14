The active bank grew from **1,561 to 2,409 questions**. All original active records and IDs were preserved, and retired records still resolve saved rounds. New cards retain the normal reveal source link and include a short verification note.

| New cards | Target | Added |
| --- | ---: | ---: |
| Music and pop culture | 150 | 150 |
| Sports | 150 | 150 |
| Business and finance | 100 | 100 |
| Science, technology and distances | 300 | 273 |
| Everyday life | 200 | 175 |
| Total | 900 | 848 |

The new cards are labeled 321 easy, 364 medium, and 163 hard (38%, 43%, 19%). These labels are editorial; the selection simulation does not measure human guessing accuracy. Some iTunes and TVmaze requests returned errors and Spotify was omitted from the SEC source path because it did not use the same filing taxonomy. Unusable records were skipped. The source pipeline rejected 19 exact or topic-specific near-duplicate candidates (including reversed routes, routes already present as airport distances, and same-show episode-count variants). The active bank passes unique ID and normalized-prompt checks.

| Display category | Before | After |
| --- | ---: | ---: |
| Animals & Pets | 36 | 36 |
| Business | 0 | 100 |
| Climate | 92 | 144 |
| Culture | 96 | 96 |
| Everyday Life | 117 | 266 |
| Food & Drink | 42 | 68 |
| Games | 6 | 6 |
| Health | 75 | 76 |
| History | 54 | 54 |
| Measurements | 3 | 41 |
| Movies | 183 | 223 |
| Music | 110 | 170 |
| Nature | 43 | 49 |
| Science | 0 | 22 |
| Space | 20 | 104 |
| Sports | 124 | 274 |
| Technology | 89 | 159 |
| Travel & Landmarks | 141 | 141 |
| TV & Streaming | 65 | 115 |
| United States | 146 | 146 |
| World | 119 | 119 |

The deck now samples by configurable broad-category weights. It offers two different broad categories when available, avoids the last chosen category, reduces the weight of categories already used in the current game, and avoids topics from the last three selected rounds when possible. Demographics has a low weight and is limited to one selection per game with a full pool. The room remembers the last 120 offered IDs across rematches.

The test suite runs 1,200 seven-round games across two picker strategies: random and always choosing demographics when offered. It checks for distinct options, no adjacent broad-category repeats, no repeats within the game or from the immediately preceding game, balanced exposure to the major categories, and a demographics share of at most 10% across the sample.

To regenerate with Python 3, run `python3 scripts/expand_deck.py --write`. Public responses are cached in the ignored `.question-cache` directory. This is a source refresh, so evolving public datasets can change the candidate set; the checked-in bank is the release snapshot. `GET /api/deck` returns only totals by category so the production smoke test can confirm the correct bank is live without exposing answers.
