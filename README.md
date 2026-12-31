# War of the Ring: Solo Companion

A helper for playing *War of the Ring* (2nd Edition) alone on the real board. You play the Free Peoples; the app will play the Shadow, following [Queller Bot](https://boardgamegeek.com/filepage/141333/queller-bot-solo-play) by Quitch. You need the board game to play.

**Working now (0.1):** the map of all 105 regions, the starting armies, and a guided setup.
**Next:** the Shadow's turns.

## Run it

- `npm run dev`: work on it, with live reload
- `npm test`: rules and map data tests
- `npm run test:e2e`: builds the app and tests it in a browser, desktop and phone
- `npm run build`, then `python3 tools/make_single_file.py wotr.html`: one file to open anywhere

## Where things are

- `data/`: regions and borders (checked against the real board), Hunt tiles
- `src/engine/`: rules and game state, no screens
- `src/ui/`: the map, setup steps and styling
- `src/data/shapes.json`: region outlines, made by `tools/trace_regions.py`, which stops if they disagree with `data/regions.json`

The map tools read photos of the board, which are not in this repo because they show the publisher's artwork. You don't need them to build or run the app.

## Credits

- **Queller Bot** (version 3.3) is © Quitch, licensed under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). The Shadow's turns, not built yet, will follow its rules and flowcharts.
- **[Queller Bot Runner](https://github.com/Quitch/wotr-queller-bot)**, Quitch's own app for the bot, is © 2026 Quitch under the MIT License. This project plans to build on its code.
- **IM Fell English**, the lettering, is by Igino Marini, under the SIL Open Font License.
- The map, figures and icons in the app are drawn for this project.

## Licence

© 2026 Ian Dela Cruz. All rights reserved. That does not cover Queller Bot: its rules, flowcharts and text stay under CC BY-NC 4.0, so any version of this app that includes them can't be used commercially.

War of the Ring, Middle-earth and The Lord of the Rings, and the characters, items, events and places therein, are trademarks of Middle-earth Enterprises, LLC, used under license by Ares Games srl. War of the Ring Second Edition is © Ares Games srl. This is an unofficial fan-made tool, not affiliated with, endorsed or sponsored by Ares Games or Middle-earth Enterprises.
