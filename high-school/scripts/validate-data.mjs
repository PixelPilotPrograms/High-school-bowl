import { pathToFileURL } from "node:url";
import { loadSchoolSchema, loadStateFiles, loadStates, validateAgainstSchema } from "./lib/data.mjs";

const SEASON = /^\d{4}-\d{4}$/;
const STATUSES = ["loaded", "planned"];
const slug = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function validateData() {
  const problems = [];
  const states = loadStates();
  const stateFiles = loadStateFiles();
  const schoolSchema = loadSchoolSchema();

  if (states.schemaVersion !== 1) problems.push("data/states.json: schemaVersion must be 1.");
  if (!Array.isArray(states.states)) {
    problems.push("data/states.json: states must be an array.");
    return { problems, states, stateFiles, schools: [] };
  }
  if (states.states.length !== 50) problems.push(`data/states.json: expected 50 states, found ${states.states.length}.`);

  const abbreviations = states.states.map((state) => state.abbreviation);
  if (new Set(abbreviations).size !== abbreviations.length) problems.push("data/states.json: state abbreviations must be unique.");

  for (const state of states.states) {
    const where = `data/states.json: ${state.abbreviation ?? "unknown state"}`;
    if (!/^[A-Z]{2}$/.test(state.abbreviation ?? "")) problems.push(`${where}: abbreviation must be two capital letters.`);
    if (!state.name) problems.push(`${where}: name is empty.`);
    if (!STATUSES.includes(state.status)) problems.push(`${where}: status must be ${STATUSES.join(" or ")}.`);
  }

  const index = new Map(states.states.map((state) => [state.abbreviation, state]));
  if (index.get("AL")?.status !== "loaded") problems.push("data/states.json: Alabama must be marked loaded.");

  const schools = [];
  const loadedFiles = new Set();

  for (const { file, data } of stateFiles) {
    const where = `data/${file}`;
    if (loadedFiles.has(file)) problems.push(`${where}: file loaded twice.`);
    loadedFiles.add(file);

    if (data.schemaVersion !== 1) problems.push(`${where}: schemaVersion must be 1.`);
    if (!index.has(data.state)) problems.push(`${where}: state "${data.state}" is not in data/states.json.`);
    if (index.get(data.state)?.status !== "loaded") problems.push(`${where}: state ${data.state} must be marked loaded in data/states.json.`);
    if (index.get(data.state) && index.get(data.state).name !== data.stateName) {
      problems.push(`${where}: stateName "${data.stateName}" does not match data/states.json.`);
    }
    if (data.sport !== "football") problems.push(`${where}: sport must be "football".`);

    const seasons = data.alignmentSeasons ?? [];
    if (!Array.isArray(seasons) || seasons.length === 0) problems.push(`${where}: alignmentSeasons must not be empty.`);
    for (const season of seasons) {
      if (!SEASON.test(season ?? "")) problems.push(`${where}: season "${season}" must look like 2026-2027.`);
    }
    if (seasons.length) {
      const expected = `${slug(data.stateName ?? "")}-${seasons[0].slice(0, 4)}-${seasons[seasons.length - 1].slice(5)}.json`;
      if (file !== expected) problems.push(`${where}: file name should be ${expected} for these seasons.`);
    }

    const publicClasses = data.classificationSystem?.public ?? [];
    const privateClasses = data.classificationSystem?.private ?? [];
    const allClasses = [...publicClasses, ...privateClasses];
    if (!allClasses.length) problems.push(`${where}: classificationSystem must list at least one classification.`);
    if (new Set(allClasses).size !== allClasses.length) problems.push(`${where}: classifications must be unique.`);

    if (!Array.isArray(data.regions) || data.regions.length === 0) {
      problems.push(`${where}: regions must not be empty.`);
      continue;
    }

    for (const region of data.regions) {
      const regionWhere = `${where}: ${region.classification} region ${region.region}`;
      if (!allClasses.includes(region.classification)) problems.push(`${regionWhere}: unknown classification.`);
      if (!Number.isInteger(region.region) || region.region < 1 || region.region > 20) {
        problems.push(`${regionWhere}: region number must be 1 to 20.`);
      }
      if (!Array.isArray(region.schools) || region.schools.length === 0) {
        problems.push(`${regionWhere}: schools must not be empty.`);
        continue;
      }
      const regionIds = new Set(region.schools.map((school) => school.id));
      if (region.coordinatorSchool && !region.schools.some((school) => school.name === region.coordinatorSchool)) {
        problems.push(`${regionWhere}: coordinatorSchool "${region.coordinatorSchool}" is not in this region.`);
      }

      for (const school of region.schools) {
        const schoolWhere = `${regionWhere}: ${school.id ?? "school without id"}`;
        validateAgainstSchema(school, schoolSchema, schoolWhere, problems);
        if (!(school.id ?? "").startsWith(`${data.state}-`)) problems.push(`${schoolWhere}: school ID must start with ${data.state}-.`);
        if (school.classification !== region.classification) problems.push(`${schoolWhere}: classification does not match its region.`);
        if (school.region !== region.region) problems.push(`${schoolWhere}: region does not match its region block.`);
        if (school.colors && !school.colors.primary) problems.push(`${schoolWhere}: colors need a primary value.`);
        schools.push({ ...school, state: data.state });
      }
      if (regionIds.size !== region.schools.length) problems.push(`${regionWhere}: school IDs must be unique inside the region.`);
    }

    const sources = data.sources ?? [];
    if (!Array.isArray(sources) || sources.length === 0) problems.push(`${where}: sources must not be empty.`);
    for (const source of sources) {
      if (!/^https?:\/\//.test(source.url ?? "")) problems.push(`${where}: source "${source.title}" needs an http(s) URL.`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(source.accessed ?? "")) problems.push(`${where}: source "${source.title}" needs an accessed date like 2026-12-12.`);
    }
  }

  if (stateFiles.length === 0) problems.push("data: no state data files found.");

  const ids = schools.map((school) => school.id);
  if (new Set(ids).size !== ids.length) problems.push("School IDs must be unique across all state files.");

  return { problems, states, stateFiles, schools };
}

export function run() {
  const { problems, states, stateFiles, schools } = validateData();
  return { name: "validate data", problems, detail: `${states.states.length} states indexed, ${stateFiles.length} state file(s), ${schools.length} schools checked` };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { problems, detail } = run();
  if (problems.length) {
    console.error("High-school data validation failed:");
    for (const problem of problems) console.error(`- ${problem}`);
    process.exitCode = 1;
  } else {
    console.log(`High-school data OK: ${detail}.`);
  }
}
