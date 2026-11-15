# Question bank

The active deck is hand-written: about 520 estimation questions in `data/bank/*.tsv`, weighted toward
pop culture and news from 2016 onward (most from 2021–2026). Music, film, TV and games make up roughly
half; the rest covers sport, technology, business, science, space, food, travel and everyday trivia.
Question shapes vary — ages, distances, prices, durations, counts, player numbers and in-game stats —
and "In what year…" questions are kept under a quarter of the deck.

Each line is `category|difficulty|subject|answer|unit|prompt|source`. The source is a Wikipedia
article name or any full https URL (fan wikis such as Fandom, Bulbapedia or the Minecraft Wiki, and
official sites). Players see the link after the reveal.

Rebuild after editing:

```sh
node scripts/build-bank.mjs
```

The script assigns stable IDs, names the publisher from the URL, drops duplicate prompts and facts,
and prints the category, difficulty and date-question balance. `--retire` first copies the current
deck into `data/questions-retired.json`, so rooms already in play can still resolve their cards.

The previous 2,309-card deck (built from public datasets by `scripts/refresh_deck.py`) is retired.
Those scripts would overwrite the hand-written deck, so do not run them without reason.