export interface ReportConfig {
  endpoint: string;
  siteKey: string;
}

export interface ReportConfigResult {
  config?: ReportConfig;
  warning?: string;
}

const ENDPOINT_VAR = "REPORT_ENDPOINT";
const SITE_KEY_VAR = "TURNSTILE_SITE_KEY";
const SITE_KEY_PATTERN = /^[\w-]+$/;
const LOCAL_HOSTNAME = "localhost";

function isAllowedEndpoint(endpoint: string): boolean {
  const url = URL.parse(endpoint);
  if (!url) return false;
  return url.protocol === "https:" || (url.protocol === "http:" && url.hostname === LOCAL_HOSTNAME);
}

function skip(reason: string): ReportConfigResult {
  return { warning: `report form skipped: ${reason}` };
}

export function readReportConfig(env: NodeJS.ProcessEnv): ReportConfigResult {
  const endpoint = env[ENDPOINT_VAR] ?? "";
  const siteKey = env[SITE_KEY_VAR] ?? "";
  if (!endpoint && !siteKey) return {};
  if (!endpoint) return skip(`${ENDPOINT_VAR} is not set`);
  if (!siteKey) return skip(`${SITE_KEY_VAR} is not set`);
  if (!isAllowedEndpoint(endpoint)) return skip(`${ENDPOINT_VAR} must be https, or http on ${LOCAL_HOSTNAME}`);
  if (!SITE_KEY_PATTERN.test(siteKey)) return skip(`${SITE_KEY_VAR} has invalid characters`);
  return { config: { endpoint, siteKey } };
}
