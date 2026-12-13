# High School Bowl

Retro Bowl HTML5 build plus the data foundation for the High School Bowl overhaul.

## Repository layout
- `index.html` — shell page that loads the game in an iframe.
- `rb/` — the existing Retro Bowl HTML5 game and compiled GameMaker runtime.
- `high-school/` — high-school rules, school data, schemas and tooling.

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
- `high-school/scripts/validate-data.mjs` — dependency-free data validation.

## Run the validator
From the repository root:
```sh
node high-school/scripts/validate-data.mjs
```

## Integration plan
1. Complete and validate state association data.
2. Add a runtime adapter translating this data model into the game's existing team and schedule formats.
3. Add the adapter behind a feature flag and test new careers without changing existing save data.
4. Replace the fictional selection flow with state → classification → region → school selection.
5. Add high-school seasons, roster grade progression, graduation, recruiting, and playoffs.
6. Only change compiled GameMaker output when a behavior cannot safely be implemented through the adapter.

## Data accuracy
Every real alignment must carry a source URL and season range. Do not infer mascots, colors, enrollment, classifications, or regions from school names. Unknown fields should remain `null` until verified. State association rules change, so alignments must be versioned by season.
