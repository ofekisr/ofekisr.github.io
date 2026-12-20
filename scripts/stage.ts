import { join } from "node:path";
import { readArtifactIds, SITE_DIR, stageSite } from "./lib/stage.ts";

async function main(): Promise<void> {
  const root = process.argv[2] ?? process.cwd();
  const artifactIds = await readArtifactIds(root);
  await stageSite(root, join(root, SITE_DIR), artifactIds);
  console.log(`staged ${SITE_DIR}/: hub files + ${artifactIds.length} artifacts`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
