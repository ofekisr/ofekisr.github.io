import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { injectReportScript } from "./inject.ts";
import { HUB_ID, type ArtifactMeta } from "./meta-schema.ts";
import type { ReportConfig } from "./report-config.ts";
import type { AggregateOutput, AggregateWarning, Result } from "./types.ts";

export const SITE_DIR = "_site";
export const ARTIFACTS_FILE = "artifacts.json";
const HUB_PAGE = "index.html";
const HUB_FILES: readonly string[] = [HUB_PAGE, "assets", ".nojekyll", ARTIFACTS_FILE];
const STRICT_UTF8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const NOT_ADDED = "report form not added";

export async function readArtifacts(root: string): Promise<ArtifactMeta[]> {
  const output: AggregateOutput = JSON.parse(await readFile(join(root, ARTIFACTS_FILE), "utf8"));
  return output.artifacts;
}

function notAdded(id: string, detail: string): AggregateWarning[] {
  return [{ dir: id, reason: `${NOT_ADDED}: ${detail}` }];
}

async function readPage(path: string): Promise<Result<string>> {
  try {
    return { ok: true, value: STRICT_UTF8.decode(await readFile(path)) };
  } catch (error: unknown) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}

async function injectIntoPage(pagePath: string, id: string, config: ReportConfig): Promise<AggregateWarning[]> {
  const page = await readPage(pagePath);
  if (!page.ok) return notAdded(id, page.reason);
  const result = injectReportScript(page.value, id, config);
  if (!result.ok) return notAdded(id, result.reason);
  await writeFile(pagePath, result.value);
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
  const pages = [
    { id: HUB_ID, path: HUB_PAGE },
    ...artifacts.map(({ id, entry }) => ({ id, path: join(id, entry) })),
  ];
  const results = await Promise.all(pages.map(({ id, path }) => injectIntoPage(join(siteDir, path), id, config)));
  return results.flat();
}
