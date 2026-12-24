import type { ReportConfig } from "./report-config.ts";
import type { Result } from "./types.ts";

const SCRIPT_SRC = "/assets/report.js";
const BODY_CLOSE = /<\/body>/gi;
const TRAILING_MARKUP = /\s+|<\/html>|<!--[\s\S]*?-->/giy;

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

function findPageBodyClose(html: string): Result<number> {
  const last = [...html.matchAll(BODY_CLOSE)].at(-1);
  if (!last) return { ok: false, reason: "no </body> tag" };
  const tail = html.slice(last.index + last[0].length);
  if (tail.replace(TRAILING_MARKUP, "") !== "") return { ok: false, reason: "content after the last </body> tag" };
  return { ok: true, value: last.index };
}

export function injectReportScript(html: string, artifactId: string, config: ReportConfig): Result<string> {
  if (html.includes(`src="${SCRIPT_SRC}"`)) return { ok: true, value: html };
  const bodyClose = findPageBodyClose(html);
  if (!bodyClose.ok) return bodyClose;
  const value = html.slice(0, bodyClose.value) + buildTag(artifactId, config) + html.slice(bodyClose.value);
  return { ok: true, value };
}
