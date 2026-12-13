# High School Bowl

Retro Bowl with high school teams. The site opens the full Retro Bowl game, and the league uses the real Alabama Class 6A schools from the AHSAA 2026-2028 alignment.

## Play it
Serve the repository root with any static server, then open it in a browser:
```sh
python3 -m http.server 3000
```
Open `http://localhost:3000/`. Do not open `index.html` from the file system, because the game loads its data files over HTTP.

The page also works from a subfolder, so a GitHub Pages project site (`/<repo>/`) serves the same game.

The root `index.html` loads `rb/index.html` in a frame, so the game fills the screen and keeps its own saves.

## The career game (not linked)
The career game with the menu, senior season and college offers is still in the repository, but the home page no longer opens it. Its files are `app.js`, `styles.css` and `assets/fonts/`. To use it again, put its shell back in `index.html` or open it from a page that loads those files.

Notes for that game:
- A career uses ten weeks, eight plays a week, three visits and a commitment after week 10.
- College names come from `rb/html5game/Colleges.txt`; school data comes from `high-school/data/`.
- Only Alabama has school data.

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
