# War of the Ring: Solo Companion

A helper for playing *War of the Ring* (2nd Edition) alone on the real board. You play one side, the Free Peoples or the Shadow; the app plays the other, with a computer player of its own. You need the board game to play.

**Play it: [solo.kdc.sh/war-of-the-ring](https://solo.kdc.sh/war-of-the-ring/)**. It also works offline once opened.

**Working now (0.9):** guided setup (or skip it), then the whole game, from either side. The app rolls its own dice, holds its own cards, draws the Hunt tiles, and shows what your move came to, then its own move, each on the map with what to change on your board. You roll your own dice, keep your own cards, and tell the app what you do. It never sees your hand, only how many cards you hold.
New to the game? **Learn the game** teaches it in short lessons with pictures, for either side, with a quick refresher for when you come back.
The app plays at three levels: Easy, Normal and Hard. All use the same rules and dice. Play as the Shadow and you meet one of three Free Peoples opponents: a steady walker, a runner for Mount Doom, or a captain who takes the war to you.

**At the table:** a history of every action with its details, suggestions for your move when you ask, a short How to play guide with rulebook pages, saved games with export and import, text sizes, night colours, a screen that stays awake, and full screen. It installs as an app and works offline.

## Plans

- **Now:** real games on a real board, fixing whatever is unclear or wrong.
- **Later: expansions.** *Lords of Middle-earth* first, then *Warriors of Middle-earth* and *Kings of Middle-earth*. Each one starts only when a copy is on the table here, because every region, card and figure is checked against the real thing. No dates.
- **Want to speed that up?** We are open to receiving any of these expansions (Second Edition, in English; new, or used if complete and as good as new). A copy here means work on it can start sooner. Please [open an issue](https://github.com/KDC-Solo/war-of-the-ring/issues/new) first, and keep addresses and other private details out of it, because issues are public. This is entirely optional: the app is free either way, and a gift doesn't come with a promised date.

## Run it

- `npm run dev`: work on it, with live reload
- `npm test`: rules and map data tests
- `npm run test:e2e`: builds the app and tests it in a browser, desktop and phone
- `npm run build`, then `python3 tools/make_single_file.py wotr.html`: one file to open anywhere

## Where things are

- `data/`: regions and borders (checked against the real board), Hunt tiles
- `src/engine/`: setup and saved games, no screens
- `src/engine/game/`: the rules of play. They stop and ask whenever a player must decide or dice are rolled, so a person or a computer can answer
- `src/engine/game/cardlist.ts`: what each Event card does, in our own words
- `src/engine/game/bot.ts`: the computer players
- `src/engine/game/table.ts`: a game at the table, with saving and undo
- `src/ui/`: the map, setup, play screens and styling
- `src/data/shapes.json`: region outlines, made by `tools/trace_regions.py`, which stops if they disagree with `data/regions.json`

The map tools read photos of the board, which are not in this repo because they show the publisher's artwork. You don't need them to build or run the app.

## Visit counts

The live app counts visits with [Cloudflare Web Analytics](https://www.cloudflare.com/web-analytics/), which uses no cookies. Games and settings stay on the player's device. Copies you build yourself count nothing: only the deploy workflow sets `CF_BEACON_TOKEN`.

## Contributing

Bug reports, rule questions and ideas are welcome: open an issue. **Please don't send code without asking first.** The app is [all rights reserved](#copyright), so a code contribution needs an agreement before it can be merged. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Disclaimer

This is an **unofficial fan-made companion** for solo play of *War of the Ring* (Second Edition). It is not affiliated with, endorsed or sponsored by Ares Games or Middle-earth Enterprises. You need your own copy of the board game. No game art or card scans are included: the map, figures and icons are drawn for this project, and rules and cards are described in our own words.

War of the Ring, Middle-earth and The Lord of the Rings, and the characters, items, events and places therein, are trademarks of Middle-earth Enterprises, LLC, used under license by Ares Games srl. War of the Ring Second Edition is © Ares Games srl. Nothing in this repository claims or grants any rights to them.

## Copyright

© 2026 Ian Dela Cruz. All rights reserved.

This covers the original work in this repository: the code, the app's own text and design, and the drawn map. The repository is public so you can read the code and play the app, but no license is granted to copy, modify, redistribute or sell it without written permission.

Third-party parts keep their own licenses: React (MIT) and the font IM Fell English by Igino Marini (SIL Open Font License 1.1). Their texts are in [`public/licenses.txt`](public/licenses.txt).
