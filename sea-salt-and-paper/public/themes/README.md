# Themes

Players pick a theme in **Settings**; the choice is saved on their device.

## Add a theme

1. Make a folder here, e.g. `themes/my-theme/`.
2. Put your custom art in it — one image per card type you want to replace
   (PNG, WebP or SVG with a transparent background; roughly square, 512px or larger).
3. Optionally add `theme.css` to restyle the table (copy `tide/theme.css` as a start;
   it overrides the custom properties declared at the top of `/style.css`).
4. Add an entry to `index.json`:

   ```json
   {
     "id": "my-theme",
     "name": "My Theme",
     "description": "One line shown in Settings.",
     "swatches": ["#112233", "#445566", "#778899"],
     "css": "/themes/my-theme/theme.css",
     "art": {
       "crab": "/themes/my-theme/crab.png",
       "boat": "/themes/my-theme/boat.png"
     }
   }
   ```

5. Redeploy (`npx wrangler deploy`).

## Themes with their own card art (kits)

A theme can also bring scripts. `js` lists files loaded once, in order, before the theme is
shown; they register a kit under `window.ThemeKits[<kit>]`, and `kit` names it:

```json
{ "id": "paper-cloth", "css": "/themes/paper-cloth/theme.css",
  "js": ["/themes/paper-cloth/cards.js", "/themes/paper-cloth/tools.js", "/themes/paper-cloth/fx.js"],
  "kit": "paper-cloth" }
```

A kit may provide `card(card, extra, attrs)` (the whole card element, replacing `cardHTML`),
`eventArt(key, group)` (extra markup inside an Extra Pepper event card) and `onEvents(events, state)`
(called with each batch of new game events right after the table is drawn, in the same task, so an
animation can hide a card before it is painted). It must keep the card
element's classes and `data-*` attributes so selection and hover details keep working.
`origami/` (Paper & Cloth, the default) and `paper-cloth/` (the corkboard) are the reference kits.
A kit may also fan the hand: its stylesheet sets `--fan-rot`, `--fan-rot-open`, `--fan-dip` and `--fan-o` on `.hand`
(see `origami/theme.css`), and app.js keeps the fanned cards inside the hand box.

Any card type left out of `art` keeps the built-in folded-paper drawing, so a theme can
be added a few models at a time.

**Card keys:** `crab` `boat` `fish` `swimmer` `shark` `shell` `octopus` `penguin`
`sailor` `lighthouse` `shoal` `colony` `captain` `mermaid`, and with Extra Salt `jellyfish`
`lobster` `castcrabs` `seahorse` `starfish`

The first entry in `index.json` is the default theme. Images are flat renders: a 3D
model needs to be exported to an image first.
