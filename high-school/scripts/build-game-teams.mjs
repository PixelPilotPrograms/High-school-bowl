import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { buildDir, gameDataDir, loadStateFiles, readTabFile } from "./lib/data.mjs";

// Column order taken from rb/html5game/Teams.txt. The game needs every value,
// so a field the data does not have yet is reported instead of invented.
export const GAME_TEAM_COLUMNS = [
  "uid",
  "name",
  "conference",
  "division",
  "colhelmet",
  "colshirt",
  "colpants",
  "coltertiary",
  "tla",
  "defense",
  "offense",
  "wins",
  "losses",
  "ties",
  "roof",
  "rainfall",
  "snowfall",
  "helmet",
];

// The compiled game holds 32 teams in two conferences of four divisions.
export const GAME_TEAM_LIMIT = 32;
export const GAME_DIVISION_SIZE = 4;

// The 6A alignment has exactly 32 schools, which fits the league table.
export const DEFAULT_CLASSIFICATION = "6A";

// Colours are placeholders, because the AHSAA publication has no school colours.
const PALETTE = [
  ["#1b2a6b", "#f2f2f2"],
  ["#7a1f2b", "#f0c75e"],
  ["#0f5132", "#ffffff"],
  ["#111111", "#f28c28"],
  ["#4b2a7b", "#ffffff"],
  ["#a4161a", "#111111"],
  ["#0b6e6e", "#ffffff"],
  ["#5a3a1a", "#f0c75e"],
];

// The game draws names in fixed boxes, so the league table needs short names.
const NAME_SUFFIXES = [
  "Senior High School",
  "Preparatory School",
  "Christian Academy",
  "High School",
  "Christian School",
  "Academy",
  "High",
  "School",
  "Senior",
];

export function makeGameName(name) {
  const withoutBrackets = name.replace(/\s*\([^)]*\)/g, "").trim();

  // Split a town qualifier off the end, for example "Central High School, Phenix City".
  const split = withoutBrackets.match(/^(.*?)\s*(?:,|\s-\s)\s*([^-(),]+)$/);
  let main = withoutBrackets;
  let qualifier = "";
  if (split && /high school|school|academy/i.test(split[1])) {
    main = split[1].trim();
    qualifier = split[2].trim();
  }

  for (const suffix of NAME_SUFFIXES) {
    if (main.endsWith(` ${suffix}`)) main = main.slice(0, -suffix.length - 1).trim();
  }

  let short = [main, qualifier].filter(Boolean).join("-").replace(/\s+/g, " ").trim();
  if (short.length <= 15) return short;

  // The standings table has about 15 characters before the win column.
  short = short.replace(/\b[A-Z]\.\s*/g, "").replace(/\s+/g, " ").trim();
  if (short.length <= 15) return short;

  const generic = /\s(County|City|Hills|Park|Station|Green|Valley|Ridge|Springs|Beach|Mountain|Woods|Lake)$/i;
  if (generic.test(short)) {
    const trimmed = short.replace(generic, "").trim();
    if (trimmed.length >= 5 && trimmed.length <= 15) return trimmed;
  }

  if (short.includes("-")) {
    const head = short.split("-")[0].trim();
    if (head.length >= 5 && head.length <= 15) return head;
  }

  // Last resort: the short form in brackets, or the initials.
  const bracketed = name.match(/\(([^)]+)\)/);
  if (bracketed && bracketed[1].length <= 6) return bracketed[1].trim();

  const words = short.split(" ").filter((word) => word.length > 1);
  const initials = words.map((word) => word[0]).join("").toUpperCase();
  return initials.length <= 4 ? initials : initials.slice(0, 4);
}

const STRIP_WORDS = new Set([
  "high", "school", "academy", "christian", "catholic", "preparatory", "prep",
  "senior", "magnet", "of", "the", "and", "county", "episcopal", "school",
]);

const isColor = (value) => typeof value === "string" && /^#[0-9A-Fa-f]{6}$/.test(value);

function makeTla(name, taken) {
  const words = name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const significant = words.filter((word) => !STRIP_WORDS.has(word.toLowerCase()));
  const source = significant.length ? significant : words;

  const candidates = [];
  candidates.push(source[0].slice(0, 3).toUpperCase());
  candidates.push(source.map((word) => word[0]).join("").slice(0, 3).toUpperCase());
  candidates.push((source[0].slice(0, 2) + (source[1]?.[0] ?? "X")).toUpperCase());

  for (const candidate of candidates) {
    if (candidate.length === 3 && !taken.has(candidate)) return candidate;
  }

  const base = candidates[0].padEnd(3, "X");
  for (let i = 0; i < 100; i += 1) {
    const candidate = (base.slice(0, 2) + String.fromCharCode(65 + (i % 26))).slice(0, 3);
    if (!taken.has(candidate)) return candidate;
  }
  return base;
}

// Picks one class and lays its regions out across the game's conferences and divisions.
export function buildGameTeams(classification = DEFAULT_CLASSIFICATION) {
  const schools = [];
  for (const { data } of loadStateFiles()) {
    for (const region of data.regions ?? []) {
      if (region.classification !== classification) continue;
      for (const [index, school] of (region.schools ?? []).entries()) {
        schools.push({ ...school, regionNumber: region.region, indexInRegion: index });
      }
    }
  }

  schools.sort((a, b) => a.regionNumber - b.regionNumber || a.indexInRegion - b.indexInRegion);

  const regions = [...new Set(schools.map((school) => school.regionNumber))].sort((a, b) => a - b);
  const included = schools.slice(0, GAME_TEAM_LIMIT);
  const excluded = schools.slice(GAME_TEAM_LIMIT);

  const rows = [];
  const report = [];
  const takenTla = new Set();

  included.forEach((school, slot) => {
    const palette = PALETTE[slot % PALETTE.length];
    const regionPosition = regions.indexOf(school.regionNumber);
    const conference = String(Math.floor(regionPosition / 2));
    const division = String((regionPosition % 2) * 2 + Math.floor(school.indexInRegion / GAME_DIVISION_SIZE));
    const tla = makeTla(school.name, takenTla);
    takenTla.add(tla);

    const colors = isColor(school.colors?.primary) ? school.colors : null;
    const primary = colors?.primary ?? palette[0];
    const secondary = colors?.secondary ?? palette[1];

    const row = {
      uid: String(slot),
      name: makeGameName(school.name),
      conference,
      division,
      colhelmet: primary,
      colshirt: primary,
      colpants: secondary,
      coltertiary: colors?.accent ?? secondary,
      tla,
      defense: "7",
      offense: "7",
      wins: "0",
      losses: "0",
      ties: "0",
      roof: "0",
      rainfall: "0",
      snowfall: "0",
      helmet: "0",
    };
    rows.push(row);

    const unverified = [];
    if (!colors) unverified.push("colors");
    if (!school.mascot) unverified.push("mascot");
    unverified.push("ratings");
    report.push({ id: school.id, name: school.name, gameName: row.name, uid: row.uid, region: school.regionNumber, unverified });
  });

  return { classification, rows, report, excluded: excluded.map((school) => ({ id: school.id, name: school.name })) };
}

const toLine = (row) =>
  GAME_TEAM_COLUMNS.map((column) => {
    const value = row[column];
    if (value === null || value === undefined) return "";
    if (["colhelmet", "colshirt", "colpants", "coltertiary"].includes(column)) {
      return `$${String(value).replace(/^#/, "").toLowerCase()}`;
    }
    return String(value);
  }).join("\t");

export function writeBuild(result) {
  fs.mkdirSync(buildDir, { recursive: true });
  const tsv = [GAME_TEAM_COLUMNS.join("\t"), ...result.rows.map(toLine)].join("\n") + "\n";
  fs.writeFileSync(path.join(buildDir, "teams.tsv"), tsv);
  fs.writeFileSync(path.join(buildDir, "teams.json"), JSON.stringify(result, null, 2) + "\n");
  return buildDir;
}

// Writes the league into the files the game loads. Pass --apply to run it.
export function applyGameTeams(result) {
  const teamsFile = path.join(gameDataDir, "Teams.txt");
  fs.writeFileSync(teamsFile, [GAME_TEAM_COLUMNS.join("\t"), ...result.rows.map(toLine)].join("\n") + "\n");

  // Each save slot reads its own custom set and falls back to the default set.
  // A missing custom file leaves the away kit in a magenta fallback colour.
  const uniformNames = [
    "uniforms_default.txt",
    ...Array.from({ length: 5 }, (_, index) => `uniforms_custom_${index + 1}.txt`),
  ];
  const uniformsFiles = uniformNames.map((name) => path.join(gameDataDir, name));
  const { header, rows } = readTabFile(uniformsFiles[0]);
  const template = rows[0] ?? [];
  const lines = [header.join("\t")];

  result.rows.forEach((row, index) => {
    const base = template.slice();
    while (base.length < header.length) base.push("");
    const values = Object.fromEntries(header.map((column, position) => [column, base[position] ?? ""]));

    const primary = `$${String(row.colshirt).replace(/^#/, "").toLowerCase()}`;
    const secondary = `$${String(row.colpants).replace(/^#/, "").toLowerCase()}`;
    const tertiary = `$${String(row.coltertiary).replace(/^#/, "").toLowerCase()}`;
    const white = "$ffffff";

    values[""] = String(index);
    values.name = row.name;
    values.tla = row.tla;
    values.home_helmet = primary;
    values.home_logo = white;
    values.home_shirt = primary;
    values.home_sleeve = primary;
    values.home_pants = secondary;
    values.home_stripe = white;
    values.home_socks1 = secondary;
    values.home_socks2 = secondary;
    values.away_helmet = white;
    values.away_logo = primary;
    values.away_shirt = white;
    values.away_sleeve = white;
    values.away_pants = primary;
    values.away_stripe = secondary;
    values.away_socks1 = primary;
    values.away_socks2 = primary;
    values.alt_helmet = secondary;
    values.alt_logo = white;
    values.alt_shirt = secondary;
    values.alt_sleeve = secondary;
    values.alt_pants = white;
    values.alt_stripe = primary;
    values.alt_socks1 = white;
    values.alt_socks2 = white;
    values.rush_helmet = primary;
    values.rush_logo = white;
    values.rush_shirt = primary;
    values.rush_sleeve = primary;
    values.rush_pants = secondary;
    values.rush_stripe = tertiary;
    values.rush_socks1 = secondary;
    values.rush_socks2 = secondary;

    lines.push(header.map((column) => values[column] ?? "").join("\t"));
  });

  for (const file of uniformsFiles) fs.writeFileSync(file, lines.join("\n") + "\n");
  return { teamsFile, uniformsFiles };
}

export function run({ apply = false } = {}) {
  const result = buildGameTeams();
  const problems = [];

  if (result.rows.length !== GAME_TEAM_LIMIT) {
    problems.push(`build game teams: ${result.rows.length} teams, the game needs ${GAME_TEAM_LIMIT}.`);
  }
  for (const row of result.rows) {
    if (!row.name) problems.push(`build game teams: team ${row.uid} has no name.`);
    if (!/^[A-Z0-9]{3}$/.test(row.tla)) problems.push(`build game teams: team ${row.name} has bad tla ${row.tla}.`);
  }

  const folder = writeBuild(result);
  if (apply) applyGameTeams(result);

  return {
    name: "build game teams",
    problems,
    detail: `${result.rows.length} ${result.classification} teams written to ${path.relative(process.cwd(), folder) || folder}${apply ? " and applied to rb/html5game" : ""}; ${result.excluded.length} school(s) over the 32-team limit`,
    result,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const apply = process.argv.includes("--apply");
  const { problems, detail } = run({ apply });
  if (problems.length) {
    console.error("High-school game export failed:");
    for (const problem of problems) console.error(`- ${problem}`);
    process.exitCode = 1;
  } else {
    console.log(`High-school game export OK: ${detail}.`);
  }
}
