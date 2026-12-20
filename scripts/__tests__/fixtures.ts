import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface MetaInput {
  [key: string]: unknown;
}

export function validMeta(id: string, overrides: MetaInput = {}): MetaInput {
  return {
    id,
    title: `Title of ${id}`,
    description: `Description of ${id}`,
    tags: ["model"],
    version: "1.0.0",
    updated: "2026-12-01",
    lang: "he",
    ...overrides,
  };
}

export async function makeRoot(): Promise<string> {
  return mkdtemp(join(tmpdir(), "hub-aggregate-"));
}

export async function writeArtifactDir(
  root: string,
  dir: string,
  metaContent: MetaInput | string | null,
  files: readonly string[] = ["index.html"],
): Promise<void> {
  const artifactDir = join(root, dir);
  await mkdir(artifactDir, { recursive: true });
  for (const file of files) await writeFile(join(artifactDir, file), "<!doctype html>");
  if (metaContent === null) return;
  const body = typeof metaContent === "string" ? metaContent : JSON.stringify(metaContent);
  await writeFile(join(artifactDir, "meta.json"), body);
}
