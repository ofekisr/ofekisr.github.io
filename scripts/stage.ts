import { join } from "node:path";
import { readReportConfig } from "./lib/report-config.ts";
import { readArtifacts, SITE_DIR, stageSite } from "./lib/stage.ts";

const WARNING_PREFIX = "::warning title=report form::";

async function main(): Promise<void> {
  const root = process.argv[2] ?? process.cwd();
  const { config, warning } = readReportConfig(process.env);
  if (warning) console.log(`${WARNING_PREFIX}${warning}`);
  const artifacts = await readArtifacts(root);
  const warnings = await stageSite(root, join(root, SITE_DIR), artifacts, config);
  for (const { dir, reason } of warnings) console.log(`${WARNING_PREFIX}${dir}: ${reason}`);
  console.log(`staged ${SITE_DIR}/: hub files + ${artifacts.length} artifacts`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
