/**
 * @typedef {"bug" | "incorrect-data" | "missing-data" | "enhancement"} ReportType
 * @typedef {{ artifactId: string, type: ReportType, details: string, source?: string, pageUrl: string, turnstileToken: string }} Report
 * @typedef {{ type: string, details: string, source: string }} FormValues
 * @typedef {{ artifactId: string, href: string, token: string }} ReportContext
 * @typedef {{ field: "type" | "details" | "source" }} FormError
 */

/** @type {readonly ReportType[]} */
export const REPORT_TYPES = ["bug", "incorrect-data", "missing-data", "enhancement"];
const MIN_DETAILS_LENGTH = 10;
const MAX_DETAILS_LENGTH = 2000;
const MAX_SOURCE_LENGTH = 500;
const MAX_PAGE_URL_LENGTH = 2000;

/** @param {string} value @returns {value is ReportType} */
const isReportType = (value) => REPORT_TYPES.some((type) => type === value);

/** @param {string} text @param {number} min @param {number} max @returns {boolean} */
const isLengthBetween = (text, min, max) => text.length >= min && text.length <= max;

/** @param {FormValues} values @returns {FormError | undefined} */
export function validateForm({ type, details, source }) {
  if (!isReportType(type)) return { field: "type" };
  if (!isLengthBetween(details.trim(), MIN_DETAILS_LENGTH, MAX_DETAILS_LENGTH)) return { field: "details" };
  if (source.trim().length > MAX_SOURCE_LENGTH) return { field: "source" };
  return undefined;
}

/** @param {string} href @returns {string} */
export function reportablePageUrl(href) {
  const url = new URL(href);
  if (url.href.length <= MAX_PAGE_URL_LENGTH) return url.href;
  url.hash = "";
  if (url.href.length <= MAX_PAGE_URL_LENGTH) return url.href;
  url.search = "";
  return url.href;
}

/** @param {FormValues} values @param {ReportContext} context @returns {Report} */
export function toPayload({ type, details, source }, { artifactId, href, token }) {
  if (!isReportType(type)) throw new TypeError(`Unknown report type: ${type}`);
  const trimmedSource = source.trim();
  return {
    artifactId,
    type,
    details: details.trim(),
    ...(trimmedSource && { source: trimmedSource }),
    pageUrl: reportablePageUrl(href),
    turnstileToken: token,
  };
}
