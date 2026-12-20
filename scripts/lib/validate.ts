import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { ArtifactMetaSchema, type ArtifactMeta } from "./meta-schema.ts";
import type { ArtifactOutcome, Result } from "./types.ts";

export const META_FILE = "meta.json";

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = <T>(reason: string): Result<T> => ({ ok: false, reason });

function isMissingFileError(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

export async function readJsonFile(path: string): Promise<Result<unknown>> {
  try {
    return ok(JSON.parse(await readFile(path, "utf8")));
  } catch (error: unknown) {
    if (isMissingFileError(error)) return fail(`missing ${META_FILE}`);
    return fail(`${META_FILE} is not valid JSON`);
  }
}

export function parseMeta(raw: unknown): Result<ArtifactMeta> {
  const parsed = ArtifactMetaSchema.safeParse(raw);
  if (!parsed.success) return fail(`invalid ${META_FILE}: ${z.prettifyError(parsed.error)}`);
  return ok(parsed.data);
}

export function checkIdMatchesDir(meta: ArtifactMeta, dir: string): Result<ArtifactMeta> {
  if (meta.id !== dir) return fail(`id "${meta.id}" does not match folder "${dir}"`);
  return ok(meta);
}

async function fileExists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

const reject = (dir: string, reason: string): ArtifactOutcome => ({ ok: false, warning: { dir, reason } });

export async function loadArtifact(root: string, dir: string): Promise<ArtifactOutcome> {
  const raw = await readJsonFile(join(root, dir, META_FILE));
  if (!raw.ok) return reject(dir, raw.reason);
  const parsed = parseMeta(raw.value);
  if (!parsed.ok) return reject(dir, parsed.reason);
  const matched = checkIdMatchesDir(parsed.value, dir);
  if (!matched.ok) return reject(dir, matched.reason);
  const hasEntry = await fileExists(join(root, dir, matched.value.entry));
  if (!hasEntry) return reject(dir, `entry not found: ${matched.value.entry}`);
  const { preview } = matched.value;
  const hasPreview = preview === undefined || (await fileExists(join(root, dir, preview)));
  if (!hasPreview) return reject(dir, `preview not found: ${preview}`);
  return { ok: true, meta: matched.value };
}
