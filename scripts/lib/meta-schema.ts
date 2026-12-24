import { z } from "zod";

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const VERSION = /^\d+\.\d+(\.\d+)?(-[0-9A-Za-z.]+)?$/;
const MAX_TITLE_LENGTH = 120;
const MAX_DESCRIPTION_LENGTH = 500;
const MAX_TAGS = 10;
const MAX_HIGHLIGHTS = 4;
const MAX_HIGHLIGHT_LENGTH = 80;
const MAX_KIND_LENGTH = 20;
const MAX_HOOK_LENGTH = 120;
const MAX_CTA_LENGTH = 30;
const PREVIEW_IMAGE = /\.(webp|png|jpe?g|avif)$/i;
const RELATIVE_PATH = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;
const PATH_SEPARATOR = "/";
const PARENT_SEGMENT = "..";

export const HUB_ID = "hub";
export const DEFAULT_ENTRY = "index.html";
export const SUPPORTED_LANGS = ["he", "en"] as const;

export function isSafeEntryPath(entry: string): boolean {
  const hasOnlySafeSegments = RELATIVE_PATH.test(entry);
  const climbsToParent = entry.split(PATH_SEPARATOR).includes(PARENT_SEGMENT);
  return hasOnlySafeSegments && !climbsToParent;
}

export const isPreviewImagePath = (path: string): boolean => isSafeEntryPath(path) && PREVIEW_IMAGE.test(path);

const dedupe = (values: string[]): string[] => [...new Set(values)];

export const ArtifactMetaSchema = z.object({
  id: z.string().regex(KEBAB_CASE, "id must be kebab-case").refine((id) => id !== HUB_ID, `id "${HUB_ID}" is reserved`),
  title: z.string().trim().min(1).max(MAX_TITLE_LENGTH),
  description: z.string().trim().min(1).max(MAX_DESCRIPTION_LENGTH),
  tags: z.array(z.string().regex(KEBAB_CASE, "tags must be kebab-case")).max(MAX_TAGS).transform(dedupe),
  version: z.string().regex(VERSION, "version must look like 1.2 or 1.2.3[-label]"),
  updated: z.union([z.iso.date(), z.iso.datetime({ offset: true })]),
  lang: z.enum(SUPPORTED_LANGS),
  entry: z
    .string()
    .refine(isSafeEntryPath, "entry must be a relative path inside the artifact folder")
    .default(DEFAULT_ENTRY),
  highlights: z.array(z.string().trim().min(1).max(MAX_HIGHLIGHT_LENGTH)).min(1).max(MAX_HIGHLIGHTS).optional(),
  preview: z
    .string()
    .refine(isPreviewImagePath, "preview must be an image path (webp/png/jpg/avif) inside the artifact folder")
    .optional(),
  kind: z.string().trim().min(1).max(MAX_KIND_LENGTH).optional(),
  hook: z.string().trim().min(1).max(MAX_HOOK_LENGTH).optional(),
  cta: z.string().trim().min(1).max(MAX_CTA_LENGTH).optional(),
});

export type ArtifactMeta = z.infer<typeof ArtifactMetaSchema>;
