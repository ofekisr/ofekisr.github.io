import { readdir } from "node:fs/promises";

const RESERVED_DIRS: ReadonlySet<string> = new Set(["scripts", "assets", "docs", "node_modules", "_site", "worker"]);

export function isCandidateDir(name: string): boolean {
  const isHidden = name.startsWith(".");
  return !isHidden && !RESERVED_DIRS.has(name);
}

export async function listCandidateDirs(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory() && isCandidateDir(entry.name))
    .map((entry) => entry.name)
    .sort();
}
