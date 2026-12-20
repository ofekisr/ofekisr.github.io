import type { ArtifactMeta } from "./meta-schema.ts";

export interface AggregateWarning {
  dir: string;
  reason: string;
}

export type Result<T> = { ok: true; value: T } | { ok: false; reason: string };

export type ArtifactOutcome = { ok: true; meta: ArtifactMeta } | { ok: false; warning: AggregateWarning };

export interface AggregateOutput {
  generatedAt: string;
  artifacts: ArtifactMeta[];
  warnings: AggregateWarning[];
}
