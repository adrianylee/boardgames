The active deck has 2,309 questions after retiring 100 niche cards. Retired IDs still resolve in existing rooms. Every active card has an easy, normal (stored as medium), or hard rating. Legacy ratings are editorial estimates.

| Display category | Easy | Normal | Hard | Total |
| --- | ---: | ---: | ---: | ---: |
| Animals & Pets | 36 | 0 | 0 | 36 |
| Business | 2 | 52 | 41 | 95 |
| Climate | 34 | 87 | 15 | 136 |
| Culture | 2 | 0 | 89 | 91 |
| Everyday Life | 164 | 88 | 14 | 266 |
| Food & Drink | 68 | 0 | 0 | 68 |
| Games | 6 | 0 | 0 | 6 |
| Health | 1 | 41 | 22 | 64 |
| History | 0 | 0 | 19 | 19 |
| Measurements | 3 | 38 | 0 | 41 |
| Movies | 61 | 0 | 154 | 215 |
| Music | 60 | 110 | 0 | 170 |
| Nature | 5 | 44 | 0 | 49 |
| Science | 1 | 20 | 1 | 22 |
| Space | 16 | 57 | 31 | 104 |
| Sports | 87 | 139 | 38 | 264 |
| TV & Streaming | 115 | 0 | 0 | 115 |
| Technology | 30 | 112 | 8 | 150 |
| Travel & Landmarks | 16 | 125 | 0 | 141 |
| United States | 0 | 50 | 88 | 138 |
| World | 0 | 45 | 74 | 119 |
| **Total** | **707** | **1,008** | **594** | **2,309** |

Lobby sliders adjust relative weights. The displayed percentages normalize each set of sliders to its total weight. A set of all zeros or a combination matching no cards cannot be saved. Category weights describe the broad groups in the picker, while the table above shows the finer display categories. For example, the Science weight includes Space, Health, Nature, and Climate. Demographic families form a separate picker group.

New rooms target 20% Science, 15% Everyday, 5% Demographics, and 10% each for Sports, Music, Culture, Business, Technology, and Geography. The default difficulty mix is 40% easy, 50% normal, and 10% hard. The defaults are defined in `src/game/deck.mjs`. The `/api/deck` endpoint reports the active deck totals and default weights without exposing prompts or answers. Category and difficulty draws use the saved room settings. The default picker favors variety, while custom category mixes follow the host's proportions where the deck can support them. The draw prioritizes new questions and can relax constraints when a custom pool is exhausted. A player's final choice can also shift the played mix. Replay voting does not reset any weights.
