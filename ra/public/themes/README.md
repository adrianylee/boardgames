# Themes

Players pick a theme in **Settings**; the choice is saved on their device.

## Add a theme

1. Make a folder here, e.g. `themes/my-theme/`.
2. Put your custom art in it — one image per tile you want to replace
   (PNG, WebP or SVG with a transparent background; roughly square, 256px or larger).
3. Optionally add `theme.css` to restyle the table (copy `basalt/theme.css` as a start;
   it overrides the custom properties declared at the top of `/style.css`, including the
   tile background colours `--t-pharaoh`, `--t-nile`, … and their `-ink` icon colours).
4. Add an entry to `index.json`:

   ```json
   {
     "id": "my-theme",
     "name": "My Theme",
     "description": "One line shown in Settings.",
     "swatches": ["#112233", "#445566", "#778899"],
     "css": "/themes/my-theme/theme.css",
     "art": {
       "pharaoh": "/themes/my-theme/pharaoh.png",
       "ra": "/themes/my-theme/ra.png"
     }
   }
   ```

5. Redeploy (`npx wrangler deploy`).

Any tile left out of `art` keeps the built-in icon, so a theme can be added a few
models at a time.

**Tile keys:** `ra` `pharaoh` `nile` `flood` `gold` `god` · `art` `religion` `writing`
`agriculture` `astronomy` · `sphinx` `pyramids` `obelisks` `statues` `mortuary` `shrine`
`temple` `steppyramid` · `funeral` `drought` `war` `earthquake` · `trader`

The first entry in `index.json` is the default theme. Images are flat renders: a 3D
model needs to be exported to an image first.

## The Diorama theme

`"renderer": "diorama"` draws every tile as a low-poly isometric scene instead of an icon.
`diorama/iso.js` is a small renderer (convex meshes, flat shading, SVG output) and
`diorama/art.js` is the registry: one entry per tile key with its slab colour, its arrival
effect, and a builder returning the scene. `diorama/theme.css` holds the animations;
looping keyframes are named `dzl-*` so `art.js` can keep them in step across re-renders.
To restyle a tile, edit its entry in `art.js`; an `art` image still takes priority.
`prototypes/diorama.html` compares the three framings that were tried.
