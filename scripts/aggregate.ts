import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { aggregate } from "./lib/aggregate.ts";
import type { AggregateWarning } from "./lib/types.ts";

const OUTPUT_FILE = "artifacts.json";
const JSON_INDENT = 2;

function reportWarnings(warnings: readonly AggregateWarning[]): void {
  for (const { dir, reason } of warnings) console.warn(`::warning title=skipped ${dir}::${reason}`);
}

async function main(): Promise<void> {
  const root = process.argv[2] ?? process.cwd();
  const output = await aggregate(root, new Date());
  await writeFile(join(root, OUTPUT_FILE), `${JSON.stringify(output, null, JSON_INDENT)}\n`);
  reportWarnings(output.warnings);
  console.log(`artifacts: ${output.artifacts.length} valid, ${output.warnings.length} skipped`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
