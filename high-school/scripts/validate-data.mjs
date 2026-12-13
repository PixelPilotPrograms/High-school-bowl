import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const readJson = (relativePath) => JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8"));

const states = readJson("data/states.json");
const alabama = readJson("data/alabama-2026-2028.json");
const errors = [];

if (states.states.length !== 50) errors.push(`Expected 50 states, found ${states.states.length}.`);
const abbreviations = states.states.map((state) => state.abbreviation);
if (new Set(abbreviations).size !== abbreviations.length) errors.push("State abbreviations must be unique.");
if (!states.states.some((state) => state.abbreviation === "AL" && state.status === "loaded")) {
  errors.push("Alabama must be marked loaded.");
}

const schoolIds = [];
for (const region of alabama.regions) {
  if (!alabama.classificationSystem.public.includes(region.classification) &&
      !alabama.classificationSystem.private.includes(region.classification)) {
    errors.push(`Unknown classification: ${region.classification}`);
  }
  for (const school of region.schools) {
    schoolIds.push(school.id);
    if (!school.id.startsWith("AL-")) errors.push(`Invalid Alabama school ID: ${school.id}`);
    if (!school.name.trim()) errors.push(`School ${school.id} has an empty name.`);
    if (school.classification !== region.classification || school.region !== region.region) {
      errors.push(`School alignment mismatch: ${school.id}`);
    }
  }
}
if (new Set(schoolIds).size !== schoolIds.length) errors.push("School IDs must be unique.");
if (!alabama.sources.length) errors.push("Alabama alignment data must include sources.");

if (errors.length) {
  console.error("High-school data validation failed:");
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log(`High-school data OK: ${states.states.length} states indexed; ${schoolIds.length} Alabama schools loaded.`);
}
