# High School Bowl

Retro Bowl HTML5 build plus the data foundation for the High School Bowl overhaul.

## Repository layout
- `index.html` — shell page that loads the game in an iframe.
- `rb/` — the existing Retro Bowl HTML5 game and compiled GameMaker runtime.
- `high-school/` — high-school rules, school data, schemas and tooling.

## Play the game
Serve the repository root with any static server, then open it in a browser:
```sh
python3 -m http.server 3000
```
Open `http://localhost:3000/`. Do not open `index.html` from the file system, because the game loads its data files over HTTP.

The page works from a subfolder too, so a GitHub Pages project site (`/<repo>/`) loads the game from the same files.

## The game league
`rb/html5game/Teams.txt` holds 32 teams, so the game league is Class 6A, which has exactly 32 schools. The builder maps the four 6A regions onto two conferences with four divisions of four:
```sh
node high-school/scripts/build-game-teams.mjs --apply
```
That command rewrites `Teams.txt`, `uniforms_default.txt` and `uniforms_custom_1.txt` to `uniforms_custom_5.txt`. Each save slot reads its own custom set.

What the league uses now:
- Game names are cut to 15 characters, because longer names run into the win column of the standings.
- Colours come from a fixed eight-colour palette, because the AHSAA publication has no school colours. They are placeholders.
- Ratings are 7 for offense and defense, and every record starts 0-0.
- The schedule is the existing 32-team schedule in `Schedule17.txt`.
- The conference labels (`AFC EAST`, `NFC SOUTH`) and the division names come from the compiled game, so they keep their old text.

## Design goals
- Keep the existing Retro Bowl HTML5 game and compiled GameMaker runtime intact.
- Store high-school rules and school data outside the compiled runtime.
- Support state-specific governing bodies, classification systems, regions, and season formats.
- Keep school identity separate from competitive alignment.
- Model freshman-to-senior progression, graduation, and college recruiting.
- Build schedules, standings, tiebreakers, playoff qualification, brackets, and championships as separate systems.

## Current status
The first data slice is Alabama's 2026-2028 AHSAA football alignment. It contains the verified Class 5A, Region 6 schools from the 2026-2027 AHSAA football publication. Other Alabama regions and all other states are intentionally not fabricated.

The 50-state index is a directory, not a claim that all state rules have already been researched.

## Files
- `high-school/data/states.json` — 50-state directory and implementation status.
- `high-school/data/alabama-2026-2028.json` — Alabama season rules and an initial verified region.
- `high-school/schemas/school.schema.json` — reusable school record schema.
- `high-school/scripts/lib/data.mjs` — shared loaders and schema checks.
- `high-school/scripts/validate-data.mjs` — checks every state file and the state index.
- `high-school/scripts/build-game-teams.mjs` — converts school data into the game's `Teams.txt` column order.
- `high-school/scripts/check-game-data.mjs` — checks `rb/html5game` data and the export against the game's format.
- `high-school/scripts/test.mjs` — runs all checks in order.

## Run the checks
From the repository root:
```sh
node high-school/scripts/test.mjs
```
This runs the data check, the game export, and the game data check. It exits with a non-zero code if any check fails.

Run one step alone if you need it:
```sh
node high-school/scripts/validate-data.mjs
node high-school/scripts/build-game-teams.mjs
node high-school/scripts/check-game-data.mjs
```
The export writes `high-school/build/teams.tsv` and `high-school/build/teams.json`. That folder is not committed. The game still reads `rb/html5game/Teams.txt`, so the export is a review file until a school record has every field the game needs.

## Integration plan
1. Complete and validate state association data.
2. Add a runtime adapter translating this data model into the game's existing team and schedule formats.
3. Add the adapter behind a feature flag and test new careers without changing existing save data.
4. Replace the fictional selection flow with state → classification → region → school selection.
5. Add high-school seasons, roster grade progression, graduation, recruiting, and playoffs.
6. Only change compiled GameMaker output when a behavior cannot safely be implemented through the adapter.

## Data accuracy
Every real alignment must carry a source URL and season range. Do not infer mascots, colors, enrollment, classifications, or regions from school names. Unknown fields should remain `null` until verified. State association rules change, so alignments must be versioned by season.
