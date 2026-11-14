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

Any card type left out of `art` keeps the built-in folded-paper drawing, so a theme can
be added a few models at a time.

**Card keys:** `crab` `boat` `fish` `swimmer` `shark` `shell` `octopus` `penguin`
`sailor` `lighthouse` `shoal` `colony` `captain` `mermaid`

The first entry in `index.json` is the default theme. Images are flat renders: a 3D
model needs to be exported to an image first.
