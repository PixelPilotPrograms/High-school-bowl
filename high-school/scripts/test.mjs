import { pathToFileURL } from "node:url";
import { run as runBuild } from "./build-game-teams.mjs";
import { run as runCheck } from "./check-game-data.mjs";
import { run as runValidate } from "./validate-data.mjs";

const steps = [
  ["validate data", runValidate],
  ["build game teams", runBuild],
  ["check game data", runCheck],
];

export function testAll() {
  const results = [];
  for (const [name, step] of steps) {
    let result;
    try {
      result = step();
    } catch (error) {
      result = { name, problems: [`${name} crashed: ${error.message}`], detail: "" };
    }
    results.push(result);
    console.log(result.problems.length ? `FAIL ${result.name}` : `PASS ${result.name}: ${result.detail}`);
    for (const note of result.notes ?? []) console.log(`  note: ${note}`);
    for (const problem of result.problems) console.log(`  - ${problem}`);
  }

  const problems = results.flatMap((result) => result.problems);
  return { results, problems };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const { results, problems } = testAll();
  if (problems.length) {
    console.error(`\n${problems.length} problem(s) in ${results.length} checks.`);
    process.exitCode = 1;
  } else {
    console.log(`\nAll ${results.length} checks passed.`);
  }
}
