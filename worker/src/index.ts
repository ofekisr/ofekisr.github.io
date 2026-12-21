import { buildIssue } from "./issue.ts";
import { createReportSchema, type Report } from "./schema.ts";
import { createIssue, findArtifact, UpstreamError, verifyTurnstile, type Env } from "./upstream.ts";

export type { Env };

const REPORTS_PATH = "/reports";
const MAX_BODY_LENGTH = 20_000;
const SHARED_LIMIT_KEY = "all-visitors";
const PREFLIGHT_MAX_AGE_SECONDS = "86400";
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_METHOD_NOT_ALLOWED = 405;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_INTERNAL_ERROR = 500;
const HTTP_BAD_GATEWAY = 502;

class RequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

interface LogEntry {
  outcome: string;
  artifactId?: string;
  upstreamStatus?: number;
  turnstileErrorCodes?: string[];
}

const corsHeaders = (request: Request, env: Env): Headers => {
  const headers = new Headers({ Vary: "Origin" });
  if (request.headers.get("Origin") === env.HUB_ORIGIN) {
    headers.set("Access-Control-Allow-Origin", env.HUB_ORIGIN);
  }
  return headers;
};

const respond = (status: number, body: unknown, headers: Headers): Response =>
  Response.json(body, { status, headers });

const assertRoute = (request: Request): void => {
  if (new URL(request.url).pathname !== REPORTS_PATH) throw new RequestError(HTTP_NOT_FOUND, "not_found");
  if (request.method !== "POST" && request.method !== "OPTIONS") throw new RequestError(HTTP_METHOD_NOT_ALLOWED, "method_not_allowed");
};

const assertOrigin = (request: Request, env: Env): void => {
  if (request.headers.get("Origin") !== env.HUB_ORIGIN) throw new RequestError(HTTP_FORBIDDEN, "forbidden_origin");
};

const readReport = async (request: Request, env: Env): Promise<Report> => {
  const text = await request.text();
  if (text.length > MAX_BODY_LENGTH) throw new RequestError(HTTP_BAD_REQUEST, "invalid_input");
  const parsed = createReportSchema(env.HUB_ORIGIN).safeParse(JSON.parse(text));
  if (!parsed.success) throw new RequestError(HTTP_BAD_REQUEST, "invalid_input");
  return parsed.data;
};

const parseReport = async (request: Request, env: Env): Promise<Report> => {
  try {
    return await readReport(request, env);
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(HTTP_BAD_REQUEST, "invalid_input");
  }
};

const assertWithinLimit = async (limiter: RateLimit, key: string): Promise<void> => {
  const { success } = await limiter.limit({ key });
  if (!success) throw new RequestError(HTTP_TOO_MANY_REQUESTS, "rate_limited");
};

const assertHuman = async (token: string, ip: string, env: Env, fetcher: typeof fetch, log: LogEntry): Promise<void> => {
  const { success, errorCodes } = await verifyTurnstile(token, ip, env, fetcher);
  if (success) return;
  log.turnstileErrorCodes = errorCodes;
  throw new RequestError(HTTP_FORBIDDEN, "bot_check_failed");
};

const submitReport = async (request: Request, env: Env, fetcher: typeof fetch, log: LogEntry): Promise<string> => {
  const ip = request.headers.get("CF-Connecting-IP") ?? "";
  await assertWithinLimit(env.REPORT_LIMITER, ip);
  const report = await parseReport(request, env);
  log.artifactId = report.artifactId;
  await assertHuman(report.turnstileToken, ip, env, fetcher, log);
  const artifact = await findArtifact(report.artifactId, env, fetcher);
  if (!artifact) throw new RequestError(HTTP_BAD_REQUEST, "unknown_artifact");
  await assertWithinLimit(env.SHARED_REPORT_LIMITER, SHARED_LIMIT_KEY);
  return createIssue(buildIssue(report, artifact), report.artifactId, env, fetcher);
};

const preflight = (headers: Headers): Response => {
  headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "content-type");
  headers.set("Access-Control-Max-Age", PREFLIGHT_MAX_AGE_SECONDS);
  return new Response(null, { status: HTTP_NO_CONTENT, headers });
};

const route = async (request: Request, env: Env, fetcher: typeof fetch, log: LogEntry, headers: Headers): Promise<Response> => {
  assertRoute(request);
  assertOrigin(request, env);
  if (request.method === "OPTIONS") return preflight(headers);
  const url = await submitReport(request, env, fetcher, log);
  log.outcome = "created";
  return respond(HTTP_CREATED, { url }, headers);
};

const failureOf = (error: unknown, log: LogEntry): RequestError => {
  if (error instanceof RequestError) return error;
  if (error instanceof UpstreamError) {
    log.upstreamStatus = error.upstreamStatus;
    log.turnstileErrorCodes = error.turnstileErrorCodes;
    return new RequestError(HTTP_BAD_GATEWAY, "upstream_unavailable");
  }
  return new RequestError(HTTP_INTERNAL_ERROR, "internal_error");
};

export async function handleRequest(request: Request, env: Env, fetcher: typeof fetch): Promise<Response> {
  const headers = corsHeaders(request, env);
  const log: LogEntry = { outcome: "" };
  try {
    return await route(request, env, fetcher, log, headers);
  } catch (error) {
    const failure = failureOf(error, log);
    log.outcome = failure.code;
    return respond(failure.status, { error: failure.code }, headers);
  } finally {
    console.log(JSON.stringify(log));
  }
}

export default {
  fetch: (request: Request, env: Env): Promise<Response> => handleRequest(request, env, fetch),
} satisfies ExportedHandler<Env>;
