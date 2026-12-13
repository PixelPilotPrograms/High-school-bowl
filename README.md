# High School Bowl

A high school football career game. Pick a state, a classification, a region and a school. Play your senior season. Earn college offers and sign.

## Play it
Serve the repository root with any static server, then open it in a browser:
```sh
python3 -m http.server 3000
```
Open `http://localhost:3000/`. Do not open `index.html` from the file system, because the game loads its data files over HTTP.

The page also works from a subfolder, so a GitHub Pages project site (`/<repo>/`) serves the same game.

## Look and phones
- The game uses the arcade pixel look: the Press Start 2P font, blue panels, white borders and a yellow week strip. The font is in `assets/fonts/` with its license.
- The layout is a fixed 800x450 stage (430x820 in portrait) that scales to fit the screen, the same way the game canvas scales.
- Landscape is the main view. Portrait works too, with larger buttons and the week strip that scrolls sideways.
- Buttons are at least 44 pixels high, so they are easy to tap. Pinch zoom and page scroll are off.

## The career game
- `index.html`, `styles.css`, `app.js` — the game. Plain JavaScript, no build step and no dependencies.
- The home menu has three tabs: Home, Play and Extras. It holds Dynasty (the career), Retro Bowl (the full game in `rb/`), Quick Play (one exhibition game), Saves & Backups (export or import a career file), How to Play and Credits.
- The Retro Bowl card opens `rb/`. A small `MENU` button at the top left of that page returns to the career game.
- `assets/fonts/press-start-2p.woff2` — the pixel font, with `OFL.txt`.
- **New Career** — first name, last name, position, star rating and difficulty.
- **Starting High School** — state, then classification (1A to 6A, the private classes, or all conferences), then region, then school. Schools come from the loaded state data.
- **Senior Season** — record, a ten-week schedule, your recruiting table, this week's opponent and your stock.
- **Week** — eight plays. Choose Run, Short Pass or Deep Pass. The score decides the result, and your yards and touchdowns move your stock from 1 to 5 stars.
- **Offers** — colleges come from `rb/html5game/Colleges.txt`. Offers appear once your stock reaches 3.0. Each offer shows a tier (walk-on, preferred walk-on or scholarship) and an interest score. You get three visits, and you can commit after week 10.
- **Recap** — season record, final stats, the offers and your commitment.

Progress saves in the browser with `localStorage`. The reset button starts a new career.

Only Alabama has school data. Other states are disabled and say `NO DATA`.

## The classic Retro Bowl build
`rb/` keeps the compiled Retro Bowl HTML5 build. Its league table uses Class 6A, because `rb/html5game/Teams.txt` holds 32 teams and 6A has exactly 32 schools:
```sh
node high-school/scripts/build-game-teams.mjs --apply
```
That command rewrites `Teams.txt`, `uniforms_default.txt` and `uniforms_custom_1.txt` to `uniforms_custom_5.txt`. Each save slot reads its own custom set.

What the league uses:
- Game names are cut to 15 characters, because longer names run into the win column of the standings.
- Colours come from a fixed eight-colour palette, because the AHSAA publication has no school colours. They are placeholders.
- Ratings are 7 for offense and defense, and every record starts 0-0.
- The schedule is the existing 32-team schedule in `Schedule17.txt`.
- The conference labels (`AFC EAST`, `NFC SOUTH`) and the division names come from the compiled game, so they keep their old text.

## Data
- `high-school/data/states.json` — 50-state directory and implementation status.
- `high-school/data/alabama-2026-2028.json` — the full AHSAA 2026-2028 alignment: 393 schools in 50 regions, public 1A to 6A and the private Single-A and Double-A classes, with sources.
- `high-school/schemas/school.schema.json` — reusable school record schema.
- `high-school/scripts/lib/data.mjs` — shared loaders and schema checks.
- `high-school/scripts/validate-data.mjs` — checks every state file and the state index.
- `high-school/scripts/build-game-teams.mjs` — builds the 32-team league and writes the game tables.
- `high-school/scripts/check-game-data.mjs` — checks `rb/html5game` data and the league against the game's format.
- `high-school/scripts/test.mjs` — runs all checks in order.

## Run the checks
From the repository root:
```sh
node high-school/scripts/test.mjs
```
This runs the data check, the league build and the game data check. It exits with a non-zero code if any check fails.

Run one step alone if you need it:
```sh
node high-school/scripts/validate-data.mjs
node high-school/scripts/build-game-teams.mjs
node high-school/scripts/check-game-data.mjs
```
The build writes `high-school/build/teams.tsv` and `high-school/build/teams.json`. That folder is not committed.

## Data accuracy
Every real alignment must carry a source URL and season range. Do not infer mascots, colors, enrollment, classifications, or regions from school names. Unknown fields stay `null` until verified. State association rules change, so alignments are versioned by season.

The school colours in the game are placeholders for the same reason: the AHSAA publication has no colours.
