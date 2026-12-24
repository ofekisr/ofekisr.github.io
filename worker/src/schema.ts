import { z } from "zod";

export const REPORT_TYPES = ["bug", "incorrect-data", "missing-data", "enhancement"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const HUB_ID = "hub";
const HUB_PATHS = ["/", "/index.html"];
const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MIN_DETAILS_LENGTH = 10;
const MAX_DETAILS_LENGTH = 2000;
const MAX_SOURCE_LENGTH = 500;
const MAX_PAGE_URL_LENGTH = 2000;

const isPageOfArtifact = (pageUrl: string, artifactId: string, hubOrigin: string): boolean => {
  const parsed = URL.parse(pageUrl);
  if (!parsed) return false;
  const isOnPath = artifactId === HUB_ID ? HUB_PATHS.includes(parsed.pathname) : parsed.pathname.startsWith(`/${artifactId}/`);
  return parsed.origin === hubOrigin && isOnPath && parsed.href.length <= MAX_PAGE_URL_LENGTH;
};

const normalizePageUrl = (pageUrl: string): string => URL.parse(pageUrl)?.href ?? pageUrl;

export const createReportSchema = (hubOrigin: string): z.ZodType<Report, unknown> =>
  z
    .object({
      artifactId: z.string().regex(KEBAB_CASE),
      type: z.enum(REPORT_TYPES),
      details: z.string().trim().min(MIN_DETAILS_LENGTH).max(MAX_DETAILS_LENGTH),
      source: z
        .string()
        .trim()
        .max(MAX_SOURCE_LENGTH)
        .optional()
        .transform((source) => source || undefined),
      pageUrl: z.string().max(MAX_PAGE_URL_LENGTH),
      turnstileToken: z.string().min(1),
    })
    .refine((report) => isPageOfArtifact(report.pageUrl, report.artifactId, hubOrigin), {
      path: ["pageUrl"],
      message: "pageUrl must belong to the artifact on the hub origin",
    })
    .transform((report) => ({ ...report, pageUrl: normalizePageUrl(report.pageUrl) }));

export interface Report {
  artifactId: string;
  type: ReportType;
  details: string;
  source?: string;
  pageUrl: string;
  turnstileToken: string;
}
