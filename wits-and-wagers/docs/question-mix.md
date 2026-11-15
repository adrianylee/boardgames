The active deck is the hand-written bank described in [question-bank.md](question-bank.md): about 520
cards across 18 display categories, roughly 45% easy, 47% normal and 8% hard. Run
`node scripts/build-bank.mjs` to print the current per-category and difficulty counts.

Lobby sliders adjust relative weights. The displayed percentages normalize each set of sliders to its total weight. A set of all zeros or a combination matching no cards cannot be saved. Category weights describe the broad groups in the picker: Science includes Space, Health, Nature and Climate; Culture includes Movies, TV & Streaming, Games and History; Everyday includes Food & Drink and Animals & Pets; anything else counts as Geography.

New rooms target 20% Science, 15% Everyday, 5% Demographics, and 10% each for Sports, Music, Culture, Business, Technology, and Geography. The default difficulty mix is 40% easy, 50% normal, and 10% hard. The defaults are defined in `src/game/deck.mjs`. The `/api/deck` endpoint reports the active deck totals and default weights without exposing prompts or answers.