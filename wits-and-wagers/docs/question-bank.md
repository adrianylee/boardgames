# Question bank

The active deck keeps 1,000 of the more approachable original cards and adds 561 new estimation questions drawn from published data and hand-checked facts. New cards cover familiar films and TV shows, U.S. household surveys, food labels, travel distances, sports dimensions, and landmarks. The first prompt in each pair comes from the new cards when one is available. The other comes from a different category.

Every card stores a numeric answer, unit, publisher, and source. The player sees the link after reveal. Survey questions specify their year and population. Published records use named subjects and dates rather than claiming a world record is still current. Retired cards can resolve games that were already in progress.

Run `python3 scripts/refresh_deck.py --collect` to refresh the public datasets, then `python3 scripts/refresh_deck.py` to assemble the deck. The park data needs `pdftotext`. The collector caches responses in the ignored `.question-cache` directory. The hand-checked cards are in [casual_facts.tsv](../scripts/casual_facts.tsv). The original deck compiler remains in `scripts/generate_deck.py`. It builds the original cards and is separate from the refresh process.
