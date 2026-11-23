# Source notes

## Supplied files

- `68 Splendor Instructions.pdf`, pages 2-4. Setup, actions, nobles, and end scoring.
- `Splendor_Card_List_with_Pics.pdf`, pages 1-5. Complete development costs and points, with photographs showing each color's eight level-one, six level-two, and four level-three cards.

All 90 development table rows were compared through `tools/verify-source.py`. All five table pages were rendered and visually inspected, including column order and photographed level groups. Costs use the source column order black, white, red, blue, green. IDs preserve source row order.

Four distinct noble requirements are readable in the rulebook. Page 2 shows black-red-white at three each, black-white at four each, and black-red-green at three each. Page 3 shows white-blue-green at three each. Each awards three points. Six other noble requirements are missing. Their values remain unknown.

## Publisher clarifications

The [publisher's rulebook](https://cdn.svc.asmodee.net/production-asmodeeca/uploads/2022/01/SCSPL01EN_SPLENDOR_RULES_LIGHT.pdf), page 2, confirms that fewer different gems can be taken when fewer than three colors remain. It also permits gold instead of an owned matching gem and shared victory after both tie-breaks. The engine uses these clarifications with the supplied original development inventory.

The [publisher's current game page](https://www.spacecowboys-games.com/fr/game/splendor/) links an [official noble identity reference](https://cdn.svc.asmodee.net/production-spacecowboys/uploads/2026/08/FR_Splendor_nobles_doc.pdf). That reference identifies characters but does not show mechanical requirements. Official product layout pictures show only a subset of the tiles. These sources cannot certify the six absent requirements.

No noble requirements have been inferred from symmetry, card names, or unofficial inventories. A standard game requires a complete verified pack supplied through the API. Scenario mode is explicitly identified in state and uses the known tiles.

## Interpretation boundaries

The supplied page 3 overview's immediate-end sentence conflicts with page 4's detailed end procedure. Page 4 controls. Everyone finishes the same round after a player reaches fifteen points.

No expansion, alternative balance change, theme, art, UI, hosting, or deployment is included. Original source labels are lookup names, not a proposed theme.
