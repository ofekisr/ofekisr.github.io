import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { injectReportScript } from "./inject.ts";
import type { ArtifactMeta } from "./meta-schema.ts";
import type { ReportConfig } from "./report-config.ts";
import type { AggregateOutput, AggregateWarning, Result } from "./types.ts";

export const SITE_DIR = "_site";
export const ARTIFACTS_FILE = "artifacts.json";
const HUB_FILES: readonly string[] = ["index.html", "assets", ".nojekyll", ARTIFACTS_FILE];
const STRICT_UTF8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const NOT_ADDED = "report form not added";

export async function readArtifacts(root: string): Promise<ArtifactMeta[]> {
  const output: AggregateOutput = JSON.parse(await readFile(join(root, ARTIFACTS_FILE), "utf8"));
  return output.artifacts;
}

function notAdded(artifact: ArtifactMeta, detail: string): AggregateWarning[] {
  return [{ dir: artifact.id, reason: `${NOT_ADDED}: ${detail}` }];
}

async function readEntry(path: string): Promise<Result<string>> {
  try {
    return { ok: true, value: STRICT_UTF8.decode(await readFile(path)) };
  } catch (error: unknown) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}

async function injectIntoEntry(siteDir: string, artifact: ArtifactMeta, config: ReportConfig): Promise<AggregateWarning[]> {
  const entryPath = join(siteDir, artifact.id, artifact.entry);
  const page = await readEntry(entryPath);
  if (!page.ok) return notAdded(artifact, page.reason);
  const result = injectReportScript(page.value, artifact.id, config);
  if (!result.ok) return notAdded(artifact, result.reason);
  await writeFile(entryPath, result.value);
  return [];
}

export async function stageSite(
  root: string,
  siteDir: string,
  artifacts: readonly ArtifactMeta[],
  config?: ReportConfig,
): Promise<AggregateWarning[]> {
  await rm(siteDir, { recursive: true, force: true });
  await mkdir(siteDir, { recursive: true });
  for (const path of [...HUB_FILES, ...artifacts.map((artifact) => artifact.id)]) {
    await cp(join(root, path), join(siteDir, path), { recursive: true });
  }
  if (!config) return [];
  const results = await Promise.all(artifacts.map((artifact) => injectIntoEntry(siteDir, artifact, config)));
  return results.flat();
}
