import path from "node:path";
import { pathToFileURL } from "node:url";
import { GAME_TEAM_COLUMNS, GAME_TEAM_LIMIT, buildGameTeams } from "./build-game-teams.mjs";
import { gameDataDir, readTabFile } from "./lib/data.mjs";

const COLOR = /^\$[0-9a-fA-F]{1,6}$/;
const FULL_COLOR = /^\$[0-9a-fA-F]{6}$/;
const NUMBER = /^-?\d+(\.\d+)?$/;

function checkTeams(problems, notes) {
  const { file, header, rows } = readTabFile(path.join(gameDataDir, "Teams.txt"));
  const where = path.basename(file);

  if (header.join("\t") !== GAME_TEAM_COLUMNS.join("\t")) {
    problems.push(`${where}: header does not match the expected ${GAME_TEAM_COLUMNS.length} columns.`);
    return { uids: new Set(), count: 0 };
  }

  const uids = new Set();
  for (const [index, row] of rows.entries()) {
    const label = `${where} row ${index + 2}`;
    if (row.length !== header.length) problems.push(`${label}: ${row.length} columns, expected ${header.length}.`);
    if (!NUMBER.test(row[0] ?? "")) problems.push(`${label}: uid is not a number.`);
    if (uids.has(row[0])) problems.push(`${label}: duplicate uid ${row[0]}.`);
    uids.add(row[0]);
    if (!row[1]) problems.push(`${label}: name is empty.`);
    if ((row[8] ?? "").length !== 3) problems.push(`${label}: tla "${row[8]}" must be three characters.`);
    for (const column of [4, 5, 6, 7]) {
      const value = row[column] ?? "";
      if (!COLOR.test(value)) problems.push(`${label}: ${header[column]} "${value}" must look like $rrggbb.`);
      else if (!FULL_COLOR.test(value)) notes.push(`${where} ${row[1]}: ${header[column]} ${value} is shorter than six hex digits, as shipped.`);
    }
    for (const column of [2, 3, 9, 10, 11, 12, 13, 14, 15, 16, 17]) {
      if (!NUMBER.test(row[column] ?? "")) problems.push(`${label}: ${header[column]} "${row[column]}" is not a number.`);
    }
  }

  return { uids, count: rows.length };
}

function checkSchedule(problems, teamUids) {
  const { file, header, rows } = readTabFile(path.join(gameDataDir, "Schedule17.txt"));
  const where = path.basename(file);

  if (header.length !== 6) problems.push(`${where}: header must have 6 columns, found ${header.length}.`);
  for (const [index, row] of rows.entries()) {
    const label = `${where} row ${index + 2}`;
    if (row.length !== header.length) problems.push(`${label}: ${row.length} columns, expected ${header.length}.`);
    for (const column of [2, 3]) {
      if (!teamUids.has(row[column])) problems.push(`${label}: team id ${row[column]} is not in Teams.txt.`);
    }
  }

  return rows.length;
}

function checkUniforms(problems, teamCount) {
  const { file, header, rows } = readTabFile(path.join(gameDataDir, "uniforms_default.txt"));
  const where = path.basename(file);

  if (rows.length !== teamCount) problems.push(`${where}: ${rows.length} rows, expected ${teamCount} (one per team).`);
  for (const [index, row] of rows.entries()) {
    if (row.length !== header.length) {
      problems.push(`${where} row ${index + 2}: ${row.length} columns, expected ${header.length}.`);
    }
  }
}

function checkColleges(problems) {
  const { rows } = readTabFile(path.join(gameDataDir, "Colleges.txt"));
  if (rows.length === 0) problems.push("Colleges.txt: no colleges listed.");
  for (const [index, row] of rows.entries()) {
    if (row.length !== 1 || !row[0].trim()) problems.push(`Colleges.txt row ${index + 1}: name is empty or has tabs.`);
  }
  return rows.length;
}

function checkExport(problems, teamCount) {
  const { rows, report, excluded } = buildGameTeams();
  if (rows.length !== teamCount) {
    problems.push(`high-school build: ${rows.length} teams, but the game table holds ${teamCount}.`);
  }
  if (rows.length !== GAME_TEAM_LIMIT) {
    problems.push(`high-school build: ${rows.length} teams, the game needs ${GAME_TEAM_LIMIT}.`);
  }
  for (const row of rows) {
    if (Object.keys(row).length !== GAME_TEAM_COLUMNS.length) {
      problems.push(`high-school build: ${row.name} has ${Object.keys(row).length} fields, expected ${GAME_TEAM_COLUMNS.length}.`);
    }
  }
  const tlas = rows.map((row) => row.tla);
  if (new Set(tlas).size !== tlas.length) problems.push("high-school build: three-letter names must be unique.");
  const unverified = report.filter((entry) => entry.unverified.length > 0).length;
  return { count: rows.length, unverified, excluded: excluded.length };
}

export function checkGameData() {
  const problems = [];
  const notes = [];
  const teams = checkTeams(problems, notes);
  const scheduleRows = checkSchedule(problems, teams.uids);
  checkUniforms(problems, teams.count);
  const colleges = checkColleges(problems);
  const exported = checkExport(problems, teams.count);

  return {
    problems,
    notes,
    detail: `${teams.count} game teams, ${scheduleRows} schedule rows, ${colleges} colleges; export ${exported.count} teams (${exported.unverified} with placeholder colours or ratings, ${exported.excluded} outside the league)${notes.length ? `, ${notes.length} note(s)` : ""}`,
    exported,
  };
}

export function run() {
  const { problems, notes, detail } = checkGameData();
  return { name: "check game data", problems, notes, detail };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { problems, notes, detail } = run();
  for (const note of notes) console.log(`note: ${note}`);
  if (problems.length) {
    console.error("Game data check failed:");
    for (const problem of problems) console.error(`- ${problem}`);
    process.exitCode = 1;
  } else {
    console.log(`Game data OK: ${detail}.`);
  }
}
