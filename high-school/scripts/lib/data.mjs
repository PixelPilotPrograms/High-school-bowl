import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

export const highSchoolRoot = path.resolve(scriptsDir, "..");
export const repoRoot = path.resolve(highSchoolRoot, "..");
export const dataDir = path.join(highSchoolRoot, "data");
export const buildDir = path.join(highSchoolRoot, "build");
export const gameDataDir = path.join(repoRoot, "rb", "html5game");

export const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

export const loadStates = () => readJson(path.join(dataDir, "states.json"));

export const loadSchoolSchema = () => readJson(path.join(highSchoolRoot, "schemas", "school.schema.json"));

export function loadStateFiles() {
  return fs
    .readdirSync(dataDir)
    .filter((file) => file.endsWith(".json") && file !== "states.json")
    .sort()
    .map((file) => ({ file, data: readJson(path.join(dataDir, file)) }));
}

export function readTabFile(file) {
  const text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  return {
    file,
    header: lines.length ? lines[0].split("\t") : [],
    rows: lines.slice(1).map((line) => line.split("\t")),
  };
}

const typeOf = (value) => {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (Number.isInteger(value)) return "integer";
  return typeof value;
};

const matchesType = (value, type) => {
  if (type === "null") return value === null;
  if (type === "integer") return Number.isInteger(value);
  if (type === "number") return typeof value === "number";
  if (type === "array") return Array.isArray(value);
  if (type === "object") return typeof value === "object" && value !== null && !Array.isArray(value);
  return typeof value === type;
};

// Checks the JSON Schema keywords that this project's schema uses.
export function validateAgainstSchema(value, schema, label, errors) {
  const fail = (message) => errors.push(`${label}: ${message}`);

  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((type) => matchesType(value, type))) {
      fail(`expected ${types.join(" or ")}, found ${typeOf(value)}`);
      return;
    }
  }

  if (schema.enum !== undefined && !schema.enum.includes(value)) {
    fail(`${JSON.stringify(value)} is not one of ${schema.enum.join(", ")}`);
  }

  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) fail("string is too short");
    if (schema.pattern !== undefined && !new RegExp(schema.pattern).test(value)) {
      fail(`"${value}" does not match ${schema.pattern}`);
    }
  }

  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) fail(`${value} is below ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) fail(`${value} is above ${schema.maximum}`);
  }

  if (matchesType(value, "object")) {
    for (const key of schema.required ?? []) {
      if (!(key in value)) fail(`missing required field "${key}"`);
    }
    const properties = schema.properties ?? {};
    for (const [key, child] of Object.entries(value)) {
      if (properties[key]) {
        validateAgainstSchema(child, properties[key], `${label}.${key}`, errors);
      } else if (schema.additionalProperties === false) {
        fail(`unexpected field "${key}"`);
      }
    }
  }
}
