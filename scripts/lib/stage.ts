import { cp, mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import type { AggregateOutput } from "./types.ts";

export const SITE_DIR = "_site";
export const ARTIFACTS_FILE = "artifacts.json";
const HUB_FILES: readonly string[] = ["index.html", "assets", ".nojekyll", ARTIFACTS_FILE];

export async function readArtifactIds(root: string): Promise<string[]> {
  const output: AggregateOutput = JSON.parse(await readFile(join(root, ARTIFACTS_FILE), "utf8"));
  return output.artifacts.map((artifact) => artifact.id);
}

export async function stageSite(root: string, siteDir: string, artifactIds: readonly string[]): Promise<void> {
  await rm(siteDir, { recursive: true, force: true });
  await mkdir(siteDir, { recursive: true });
  for (const path of [...HUB_FILES, ...artifactIds]) {
    await cp(join(root, path), join(siteDir, path), { recursive: true });
  }
}
