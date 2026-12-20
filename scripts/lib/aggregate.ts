import type { ArtifactMeta } from "./meta-schema.ts";
import { listCandidateDirs } from "./scan.ts";
import type { AggregateOutput, AggregateWarning, ArtifactOutcome } from "./types.ts";
import { loadArtifact } from "./validate.ts";

const byUpdatedDescThenId = (a: ArtifactMeta, b: ArtifactMeta): number =>
  Date.parse(b.updated) - Date.parse(a.updated) || a.id.localeCompare(b.id);

export function sortByUpdatedDesc(artifacts: readonly ArtifactMeta[]): ArtifactMeta[] {
  return [...artifacts].sort(byUpdatedDescThenId);
}

export function buildOutput(outcomes: readonly ArtifactOutcome[], now: Date): AggregateOutput {
  const artifacts: ArtifactMeta[] = [];
  const warnings: AggregateWarning[] = [];
  for (const outcome of outcomes) {
    if (outcome.ok) artifacts.push(outcome.meta);
    else warnings.push(outcome.warning);
  }
  return { generatedAt: now.toISOString(), artifacts: sortByUpdatedDesc(artifacts), warnings };
}

export async function aggregate(root: string, now: Date): Promise<AggregateOutput> {
  const dirs = await listCandidateDirs(root);
  const outcomes = await Promise.all(dirs.map((dir) => loadArtifact(root, dir)));
  return buildOutput(outcomes, now);
}
