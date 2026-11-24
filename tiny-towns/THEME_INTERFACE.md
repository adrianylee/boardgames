# Add a presentation overlay later

The engine contains game mechanics and source lookup names. It has no UI, artwork, network service, or deployment configuration. A later renderer can use a JSON overlay without editing the engine.

## Overlay contract

`theme.schema.json` describes the overlay. `labels` and `assets` each map a category to a dictionary of stable IDs and strings. Categories can include resources, buildings, monuments, steps and UI text. Use the exact IDs from `data/buildings.json`, `data/monuments.json` and the five resource IDs `wood`, `wheat`, `brick`, `glass`, `stone`.

```js
import { createPresentation } from './src/presentation.js';
const display = createPresentation(JSON.parse(overlayJSON));
const title = display.label('buildings', card.id, card.name);
const art = display.asset('buildings', card.id);
```

An absent label falls back to the supplied label or the stable ID. An absent asset returns `null`. The helper copies the overlay so later caller mutations cannot change it.

## Keep mechanics stable

Change names, cube colors, building pictures, typography, sound and layout in the renderer. Keep IDs, patterns, scores and effects in the rules data. A new name for a resource must keep its ID. A new title for a building must keep its ID.

Use `getPlayerView` for client-facing state. Keep the authoritative state and reducer on a trusted host. Render labels as text. Treat asset strings as paths or URLs to be validated by the renderer.
