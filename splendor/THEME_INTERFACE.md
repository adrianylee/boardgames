# Add a presentation overlay later

The engine contains game mechanics and source lookup names. It has no UI, artwork, network service, or deployment configuration. A later renderer can use a JSON overlay without editing the engine.

## Overlay contract

`theme.schema.json` describes the overlay. `labels` and `assets` each map a category to a dictionary of stable IDs and strings. Categories can include resources, locations, cards, nobles, skills, and UI text. Use the exact IDs exported by the engine and content catalog. Names in the reference catalog are lookup labels from the source game.

```js
import { createPresentation } from './src/presentation.js';
const display = createPresentation(JSON.parse(overlayJSON));
const title = display.label('cards', card.id, card.sourceName ?? card.id);
const imagePath = display.asset('cards', card.id);
```

An absent label falls back to the supplied source label or the stable ID. An absent asset returns `null`. The helper copies the overlay so later caller mutations cannot change it. This folder includes no authored overlay.

## Keep mechanics stable

Change display strings, resource pictures, card art, colors, typography, sound, and layout in the renderer. Keep IDs, costs, point values, skill requirements, adjacency, decks, choices, and effect operations in the rules data. A new label for a resource must keep its resource ID. A new card title must keep its card ID.

Use `getPlayerView` for client-facing state. Keep the authoritative state and reducer on a trusted host. An overlay is not a reason to expose private hands, deck order, hidden contents, or pending secret choices.

Render labels as text. Treat asset strings as paths or URLs to be validated by the future renderer. The presentation helper does not fetch files, execute code, or render HTML.

A theme overlay cannot complete missing rules data. Fill a missing content pack using verified card faces and the engine's content schema before standard play.
