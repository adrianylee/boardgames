# The card artwork catalog

Salon is the default presentation. Every canonical card id owns one registered artwork. The registry contains 70 distinct subjects and 70 different image files, with source provenance and a SHA-256 hash of the actual image bytes. Auction type remains a rule property of the card; it does not choose or cycle through its art.

The alternative was to select art from the last number in each card id. That repeated subjects when ids restarted for a different auction method. Model the Domain replaces that selection with the explicit `CARD_ART` registry in `public/card-art.js`.

| Collection | Cards | Distinct original-game subjects |
| --- | --- | --- |
| Magical Athlete | 12 | Big Baby, Long Legs, Flip Flop, Alchemist, Babayaga, Banana, Blimp, Centaur, Cheerleader, Coach, Copycat, and Dicemonger |
| Sea Salt & Paper | 13 | Boat, seahorse, fish, penguin, crab, mermaid, jellyfish, lobster, starfish, shark, swimmer, shell, and octopus |
| Architects | 14 | Five building captures, three island captures, and six different apprentices drawn in the original game’s art kit |
| Kaiten Party | 15 | Fifteen existing distinct sushi, soup, and side-dish illustrations |
| Long Shot | 16 | Each of the eight individual horses, ducks, racecourse, grandstand, winner’s circle, stables, tote board, clubhouse, and dice tray |

The Long Shot images capture the original game scene’s models and scenery. The existing whole-racecourse cover is no longer reused on every Long Shot card. No new raster illustrations were needed because the original game assets supplied enough distinct subjects.

## Rebuild and verify

Run `npm run art:build` from this folder after the Long Shot captures exist. The script reads the original native art libraries, rewrites the generated native artwork, reads the eight packaged Architects captures and sixteen Long Shot PNGs and manifest, and rebuilds the registry. A missing capture fails the complete build. `--native-only` is a preparation option that explicitly reports pending captures; it is not a successful complete asset check.

`test/card-art.test.js` verifies the exact deck mapping, artist counts, unique artwork identities, unique paths, unique actual file hashes, valid SVG or PNG files, provenance, and the correct symbol on every full and compact card. It also seeds missing or repeated inputs and confirms that validation rejects them. Prove It Works makes the test read the actual image files rather than accepting seventy different filenames as proof of seventy different artworks.

## Symbols and browsing

Open uses opposing bid arrows. One Offer uses one arrow. Hidden uses a sealed envelope. Fixed uses a price tag. Double uses paired cards and a `2×` label. Every badge has a tooltip and accessible auction name, and the table shows a five-symbol legend.

The same card contents render in private hands, auction lots, owned collection thumbnails, inspected artwork, and the full catalog. Open **70 artworks** to inspect the entire deck or filter a collection. Select an owned thumbnail or catalog card to view the artwork at a larger size.

Artwork files retain their exact bytes across checkouts. `.gitattributes` disables newline conversion for `public/art/` because the registry verifies image content hashes.
