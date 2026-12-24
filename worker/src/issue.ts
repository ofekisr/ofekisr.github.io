import type { Report, ReportType } from "./schema.ts";

export interface CatalogArtifact {
  id: string;
  title: string;
  version: string;
}

export interface IssueDraft {
  title: string;
  body: string;
  labels: string[];
}

const TITLE_EXCERPT_LENGTH = 60;
const MIN_FENCE_LENGTH = 3;
const BACKTICK_RUN = /`+/g;
const TITLE_BREAKS = /[\t\n]/g;
const VISITOR_LABEL = "visitor-report";
const UNSAFE_CHARACTERS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g;

const TYPE_NAMES_HE: Record<ReportType, string> = {
  bug: "תקלה",
  "incorrect-data": "מידע שגוי",
  "missing-data": "מידע חסר",
  enhancement: "הצעה לשיפור",
};

const sanitize = (text: string): string => text.replace(UNSAFE_CHARACTERS, "");

const longestBacktickRun = (text: string): number =>
  Math.max(0, ...(text.match(BACKTICK_RUN) ?? []).map((run) => run.length));

export function toInertBlock(text: string): string {
  const fence = "`".repeat(Math.max(MIN_FENCE_LENGTH, longestBacktickRun(text) + 1));
  return `${fence}text\n${text}\n${fence}`;
}

const buildTitle = (report: Report): string => {
  const flattened = sanitize(report.details).replace(TITLE_BREAKS, " ");
  const excerpt = Array.from(flattened).slice(0, TITLE_EXCERPT_LENGTH).join("");
  return `[${report.artifactId}] ${TYPE_NAMES_HE[report.type]}: ${excerpt}`;
};

const buildSourceSections = (source: string | undefined): string[] =>
  source ? ["**Source**", toInertBlock(sanitize(source))] : [];

export function buildIssue(report: Report, artifact: CatalogArtifact): IssueDraft {
  const sections = [
    "Submitted by a visitor through the site.",
    "**Details**",
    toInertBlock(sanitize(report.details)),
    ...buildSourceSections(report.source),
    `**Page:** <${sanitize(report.pageUrl)}>`,
    `**Artifact:** ${sanitize(artifact.title)} (${sanitize(artifact.version)})`,
  ];
  return {
    title: buildTitle(report),
    body: sections.join("\n\n"),
    labels: [report.type, report.artifactId, VISITOR_LABEL],
  };
}
