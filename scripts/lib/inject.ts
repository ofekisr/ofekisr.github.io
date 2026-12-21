import type { ReportConfig } from "./report-config.ts";
import type { Result } from "./types.ts";

const SCRIPT_SRC = "/assets/report.js";
const BODY_CLOSE = /<\/body>/gi;

function buildTag(artifactId: string, config: ReportConfig): string {
  const attributes = [
    'type="module"',
    `src="${SCRIPT_SRC}"`,
    `data-artifact-id="${artifactId}"`,
    `data-endpoint="${config.endpoint}"`,
    `data-site-key="${config.siteKey}"`,
  ];
  return `<script ${attributes.join(" ")}></script>`;
}

function lastBodyCloseIndex(html: string): number {
  const matches = [...html.matchAll(BODY_CLOSE)];
  return matches.at(-1)?.index ?? -1;
}

export function injectReportScript(html: string, artifactId: string, config: ReportConfig): Result<string> {
  if (html.includes(`src="${SCRIPT_SRC}"`)) return { ok: true, value: html };
  const index = lastBodyCloseIndex(html);
  if (index === -1) return { ok: false, reason: "no </body> tag" };
  const value = html.slice(0, index) + buildTag(artifactId, config) + html.slice(index);
  return { ok: true, value };
}
