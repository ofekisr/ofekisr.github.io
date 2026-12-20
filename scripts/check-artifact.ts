import { isCandidateDir } from "./lib/scan.ts";
import { loadArtifact } from "./lib/validate.ts";

const USAGE_EXIT_CODE = 2;

function fail(reason: string): void {
  console.error(`::error title=artifact rejected::${reason}`);
  process.exitCode = 1;
}

async function main(): Promise<void> {
  const [root, id] = process.argv.slice(2);
  if (!root || !id) {
    console.error("usage: node scripts/check-artifact.ts <root> <id>");
    process.exitCode = USAGE_EXIT_CODE;
    return;
  }
  if (!isCandidateDir(id)) return fail(`"${id}" is a reserved folder name in the hub`);
  const outcome = await loadArtifact(root, id);
  if (!outcome.ok) return fail(outcome.warning.reason);
  console.log(`${id}: meta.json is valid`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
