import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { buildDir, loadStateFiles } from "./lib/data.mjs";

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

const COLOR_COLUMNS = ["colhelmet", "colshirt", "colpants", "coltertiary"];

export function buildGameTeams() {
  const rows = [];
  const missing = [];
  let uid = 0;

  for (const { data } of loadStateFiles()) {
    const publicClasses = data.classificationSystem?.public ?? [];
    const privateClasses = data.classificationSystem?.private ?? [];
    const classes = [...publicClasses, ...privateClasses];

    for (const region of data.regions ?? []) {
      for (const school of region.schools ?? []) {
        const colors = school.colors ?? {};
        const row = {
          uid: String(uid++),
          name: school.name,
          conference: String(classes.indexOf(region.classification)),
          division: String((region.region ?? 1) - 1),
          colhelmet: colors.primary ?? null,
          colshirt: colors.primary ?? null,
          colpants: colors.secondary ?? null,
          coltertiary: colors.accent ?? null,
          tla: null,
          defense: null,
          offense: null,
          wins: null,
          losses: null,
          ties: null,
          roof: null,
          rainfall: null,
          snowfall: null,
          helmet: null,
        };

        const blanks = Object.entries(row)
          .filter(([, value]) => value === null || value === "")
          .map(([key]) => key);
        rows.push(row);
        missing.push({ id: school.id, name: school.name, fields: blanks });
      }
    }
  }

  return { rows, missing };
}

const toLine = (row) =>
  GAME_TEAM_COLUMNS.map((column) => {
    const value = row[column];
    if (value === null || value === undefined) return "";
    if (COLOR_COLUMNS.includes(column)) return `$${String(value).replace(/^#/, "").toLowerCase()}`;
    return String(value);
  }).join("\t");

export function writeBuild({ rows, missing }) {
  fs.mkdirSync(buildDir, { recursive: true });
  const tsv = [GAME_TEAM_COLUMNS.join("\t"), ...rows.map(toLine)].join("\n") + "\n";
  fs.writeFileSync(path.join(buildDir, "teams.tsv"), tsv);
  fs.writeFileSync(path.join(buildDir, "teams.json"), JSON.stringify({ columns: GAME_TEAM_COLUMNS, rows, missing }, null, 2) + "\n");
  return buildDir;
}

export function run() {
  const result = buildGameTeams();
  const problems = [];

  if (result.rows.length === 0) problems.push("build game teams: no schools to export.");
  for (const entry of result.missing) {
    if (entry.fields.includes("name")) problems.push(`build game teams: ${entry.id} has no name.`);
  }

  const folder = writeBuild(result);
  const blocked = result.missing.filter((entry) => entry.fields.length > 0).length;

  return {
    name: "build game teams",
    problems,
    detail: `${result.rows.length} team row(s) written to ${path.relative(process.cwd(), folder) || folder}; ${blocked} need verified fields`,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { problems, detail } = run();
  if (problems.length) {
    console.error("High-school game export failed:");
    for (const problem of problems) console.error(`- ${problem}`);
    process.exitCode = 1;
  } else {
    console.log(`High-school game export OK: ${detail}.`);
  }
}
