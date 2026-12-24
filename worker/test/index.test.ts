import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleRequest, type Env } from "../src/index.ts";

const HUB = "https://ofekisr.github.io";
const REPO = "ofekisr/ofekisr.github.io";
const TOKEN = "ghp_secret_token";
const IP = "203.0.113.7";
const ISSUE_URL = `https://github.com/${REPO}/issues/42`;
const TURNSTILE = "POST https://challenges.cloudflare.com/turnstile/v0/siteverify";
const CATALOG = `GET ${HUB}/artifacts.json`;
const LABELS = `POST https://api.github.com/repos/${REPO}/labels`;
const ISSUES = `POST https://api.github.com/repos/${REPO}/issues`;
const DETAILS = "the year shown is wrong, secret-details-text";

type Handler = (init: RequestInit) => Response | Promise<Response>;
interface Call {
  key: string;
  init: RequestInit;
}

const json = (body: unknown, status = 200): Response => Response.json(body, { status });

const okRoutes = (): Record<string, Handler> => ({
  [TURNSTILE]: () => json({ success: true }),
  [CATALOG]: () => json({ artifacts: [{ id: "country-atlas", title: "Atlas", version: "4.11.0", extra: 1 }] }),
  [LABELS]: () => json({}, 201),
  [ISSUES]: () => json({ html_url: ISSUE_URL }, 201),
});

const makeFetcher = (routes: Record<string, Handler>) => {
  const calls: Call[] = [];
  const fetcher = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const key = `${init.method ?? "GET"} ${String(input)}`;
    calls.push({ key, init });
    const handler = routes[key];
    if (!handler) throw new Error(`unexpected request ${key}`);
    return handler(init);
  }) as typeof fetch;
  return { fetcher, calls };
};

const makeEnv = (success = true): Env => ({
  HUB_ORIGIN: HUB,
  GITHUB_REPO: REPO,
  GITHUB_TOKEN: TOKEN,
  TURNSTILE_SECRET: "turnstile-secret",
  REPORT_LIMITER: { limit: async () => ({ success }) },
  SHARED_REPORT_LIMITER: { limit: async () => ({ success: true }) },
});

const validReport = {
  artifactId: "country-atlas",
  type: "bug",
  details: DETAILS,
  pageUrl: `${HUB}/country-atlas/#a=1`,
  turnstileToken: "token",
};

const post = (body: unknown, headers: Record<string, string> = {}): Request =>
  new Request("https://worker.example/reports", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { Origin: HUB, "CF-Connecting-IP": IP, ...headers },
  });

const run = async (request: Request, overrides: Record<string, Handler> = {}, env: Env = makeEnv()) => {
  const { fetcher, calls } = makeFetcher({ ...okRoutes(), ...overrides });
  const response = await handleRequest(request, env, fetcher);
  return { response, calls, body: (await response.json().catch(() => undefined)) as Record<string, unknown> | undefined };
};

const keys = (calls: Call[]): string[] => calls.map((call) => call.key);

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});

afterEach(() => vi.restoreAllMocks());

describe("handleRequest success", () => {
  it("creates the issue and returns its url", async () => {
    const { response, body } = await run(post(validReport));
    expect(response.status).toBe(201);
    expect(body).toEqual({ url: ISSUE_URL });
    expect(response.headers.get("access-control-allow-origin")).toBe(HUB);
    expect(response.headers.get("vary")).toBe("Origin");
  });

  it("calls upstreams in order with the required GitHub headers", async () => {
    const { calls } = await run(post(validReport));
    expect(keys(calls)).toEqual([TURNSTILE, CATALOG, LABELS, ISSUES]);
    const headers = new Headers(calls[3]?.init.headers);
    expect(headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(headers.get("user-agent")).toBe("ofek-israel-catalog-reports");
    expect(headers.get("accept")).toBe("application/vnd.github+json");
    expect(headers.get("x-github-api-version")).toBe("2022-11-28");
  });

  it("posts the artifact id as a label before the issue", async () => {
    const { calls } = await run(post(validReport));
    expect(JSON.parse(String(calls[2]?.init.body))).toMatchObject({ name: "country-atlas" });
  });

  it("builds the issue from catalog data", async () => {
    const { calls } = await run(post(validReport));
    const issue = JSON.parse(String(calls[3]?.init.body)) as { title: string; body: string; labels: string[] };
    expect(issue.labels).toEqual(["bug", "country-atlas", "visitor-report"]);
    expect(issue.body).toContain("**Artifact:** Atlas (4.11.0)");
  });

  it("opens an issue about the hub page without a catalog lookup", async () => {
    const { response, calls } = await run(post({ ...validReport, artifactId: "hub", pageUrl: `${HUB}/` }));
    expect(response.status).toBe(201);
    expect(keys(calls)).toEqual([TURNSTILE, LABELS, ISSUES]);
    const issue = JSON.parse(String(calls[2]?.init.body)) as { labels: string[] };
    expect(issue.labels).toEqual(["bug", "hub", "visitor-report"]);
  });

  it("accepts an existing label (422) and still creates the issue", async () => {
    const { response, body } = await run(post(validReport), { [LABELS]: () => json({}, 422) });
    expect(response.status).toBe(201);
    expect(body).toEqual({ url: ISSUE_URL });
  });

  it("sends the visitor ip to Turnstile", async () => {
    const { calls } = await run(post(validReport));
    const form = new URLSearchParams(String(calls[0]?.init.body));
    expect(form.get("remoteip")).toBe(IP);
    expect(form.get("secret")).toBe("turnstile-secret");
    expect(form.get("response")).toBe("token");
  });
});

describe("handleRequest routing and origin", () => {
  it("answers the preflight from the hub origin", async () => {
    const request = new Request("https://worker.example/reports", { method: "OPTIONS", headers: { Origin: HUB } });
    const { response } = await run(request);
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe(HUB);
    expect(response.headers.get("access-control-allow-methods")).toContain("POST");
    expect(response.headers.get("access-control-allow-headers")?.toLowerCase()).toContain("content-type");
  });

  it("returns 404 for another path", async () => {
    const request = new Request("https://worker.example/other", { method: "POST", headers: { Origin: HUB } });
    const { response, body } = await run(request);
    expect(response.status).toBe(404);
    expect(body).toEqual({ error: "not_found" });
    expect(response.headers.get("access-control-allow-origin")).toBe(HUB);
  });

  it("returns 405 for another method", async () => {
    const request = new Request("https://worker.example/reports", { method: "GET", headers: { Origin: HUB } });
    const { response, body } = await run(request);
    expect(response.status).toBe(405);
    expect(body).toEqual({ error: "method_not_allowed" });
    expect(response.headers.get("access-control-allow-origin")).toBe(HUB);
  });

  it.each([
    ["missing", {}],
    ["other", { Origin: "https://evil.example" }],
  ])("rejects a %s origin without a CORS header", async (_name, headers) => {
    const request = new Request("https://worker.example/reports", {
      method: "POST",
      body: JSON.stringify(validReport),
      headers,
    });
    const { response, body, calls } = await run(request);
    expect(response.status).toBe(403);
    expect(body).toEqual({ error: "forbidden_origin" });
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
    expect(response.headers.get("vary")).toBe("Origin");
    expect(calls).toEqual([]);
  });

  it("rejects a preflight from another origin", async () => {
    const request = new Request("https://worker.example/reports", {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example" },
    });
    const { response } = await run(request);
    expect(response.status).toBe(403);
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("handleRequest validation", () => {
  it("rate limits before reading the body", async () => {
    const { response, body, calls } = await run(post(validReport), {}, makeEnv(false));
    expect(response.status).toBe(429);
    expect(body).toEqual({ error: "rate_limited" });
    expect(response.headers.get("access-control-allow-origin")).toBe(HUB);
    expect(calls).toEqual([]);
  });

  it("keys the limiter by the connecting ip", async () => {
    const limit = vi.fn(async () => ({ success: true }));
    const env: Env = { ...makeEnv(), REPORT_LIMITER: { limit } };
    await run(post(validReport), {}, env);
    expect(limit).toHaveBeenCalledWith({ key: IP });
  });

  it.each([
    ["not json", "{nope"],
    ["over 20,000 characters", JSON.stringify({ ...validReport, details: "x".repeat(20_000) })],
    ["schema failure", JSON.stringify({ ...validReport, type: "other" })],
    ["a page on another origin", JSON.stringify({ ...validReport, pageUrl: "https://evil.example/country-atlas/" })],
  ])("rejects %s with 400 before any upstream call", async (_name, raw) => {
    const { response, body, calls } = await run(post(raw));
    expect(response.status).toBe(400);
    expect(body).toEqual({ error: "invalid_input" });
    expect(response.headers.get("access-control-allow-origin")).toBe(HUB);
    expect(calls).toEqual([]);
  });

  it("rejects a failed bot check and never reaches GitHub", async () => {
    const { response, body, calls } = await run(post(validReport), { [TURNSTILE]: () => json({ success: false }) });
    expect(response.status).toBe(403);
    expect(body).toEqual({ error: "bot_check_failed" });
    expect(response.headers.get("access-control-allow-origin")).toBe(HUB);
    expect(keys(calls)).toEqual([TURNSTILE]);
  });

  it("rejects an id missing from the catalog", async () => {
    const { response, body, calls } = await run(post(validReport), { [CATALOG]: () => json({ artifacts: [] }) });
    expect(response.status).toBe(400);
    expect(body).toEqual({ error: "unknown_artifact" });
    expect(response.headers.get("access-control-allow-origin")).toBe(HUB);
    expect(keys(calls)).toEqual([TURNSTILE, CATALOG]);
  });
});

describe("handleRequest shared limit", () => {
  const withSharedLimit = (success: boolean) => {
    const limit = vi.fn(async (_options: { key: string }) => ({ success }));
    return { limit, env: { ...makeEnv(), SHARED_REPORT_LIMITER: { limit } } satisfies Env };
  };

  it("answers 429 without a GitHub call when exceeded", async () => {
    const { response, body, calls } = await run(post(validReport), {}, withSharedLimit(false).env);
    expect(response.status).toBe(429);
    expect(body).toEqual({ error: "rate_limited" });
    expect(response.headers.get("access-control-allow-origin")).toBe(HUB);
    expect(keys(calls)).toEqual([TURNSTILE, CATALOG]);
  });

  it("uses the same key for every visitor", async () => {
    const { limit, env } = withSharedLimit(true);
    await run(post(validReport), {}, env);
    await run(post(validReport, { "CF-Connecting-IP": "198.51.100.9" }), {}, env);
    expect(limit).toHaveBeenCalledTimes(2);
    expect(limit.mock.calls[0]).toEqual(limit.mock.calls[1]);
  });

  it.each<[string, Record<string, Handler>]>([
    ["a failed bot check", { [TURNSTILE]: () => json({ success: false }) }],
    ["an unknown artifact", { [CATALOG]: () => json({ artifacts: [] }) }],
  ])("is not consumed by %s", async (_name, overrides) => {
    const { limit, env } = withSharedLimit(true);
    await run(post(validReport), overrides, env);
    expect(limit).not.toHaveBeenCalled();
  });
});

describe("handleRequest upstream failures", () => {
  const failures: [string, string, Handler][] = [
    ["Turnstile 500", TURNSTILE, () => json({}, 500)],
    ["Turnstile throw", TURNSTILE, () => Promise.reject(new Error("network"))],
    ["Turnstile garbage", TURNSTILE, () => json({ nope: true })],
    ["Turnstile malformed error codes", TURNSTILE, () => json({ success: false, "error-codes": [1] })],
    ["catalog 500", CATALOG, () => json({}, 500)],
    ["catalog throw", CATALOG, () => Promise.reject(new Error("network"))],
    ["label 500", LABELS, () => json({}, 500)],
    ["GitHub 401", ISSUES, () => json({}, 401)],
    ["GitHub throw", ISSUES, () => Promise.reject(new Error("network"))],
    ["GitHub garbage", ISSUES, () => json({ nope: true }, 201)],
  ];

  it.each(failures)("%s gives 502 with the CORS header", async (_name, key, handler) => {
    const { response, body } = await run(post(validReport), { [key]: handler });
    expect(response.status).toBe(502);
    expect(body).toEqual({ error: "upstream_unavailable" });
    expect(response.headers.get("access-control-allow-origin")).toBe(HUB);
  });

  it("answers an unexpected exception with a JSON 500 and the CORS header", async () => {
    const env: Env = {
      ...makeEnv(),
      REPORT_LIMITER: {
        limit: async () => {
          throw new Error("boom");
        },
      },
    };
    const { response, body } = await run(post(validReport), {}, env);
    expect(response.status).toBe(500);
    expect(body).toEqual({ error: "internal_error" });
    expect(response.headers.get("access-control-allow-origin")).toBe(HUB);
  });
});

describe("handleRequest logging", () => {
  it("logs one line with outcome and artifact id only", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    await run(post(validReport));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(spy.mock.calls[0]?.[0]))).toEqual({ outcome: "created", artifactId: "country-atlas" });
  });

  it("adds the upstream status on an upstream error", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    await run(post(validReport), { [ISSUES]: () => json({}, 401) });
    expect(JSON.parse(String(spy.mock.calls[0]?.[0]))).toEqual({
      outcome: "upstream_unavailable",
      artifactId: "country-atlas",
      upstreamStatus: 401,
    });
  });

  it("logs only the Turnstile error codes on a failed bot check", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const verdict = { success: false, "error-codes": ["invalid-input-secret"], hostname: "visitor.example", messages: ["m"] };
    const { response, body } = await run(post(validReport), { [TURNSTILE]: () => json(verdict) });
    expect(response.status).toBe(403);
    expect(body).toEqual({ error: "bot_check_failed" });
    expect(JSON.parse(String(spy.mock.calls[0]?.[0]))).toEqual({
      outcome: "bot_check_failed",
      artifactId: "country-atlas",
      turnstileErrorCodes: ["invalid-input-secret"],
    });
  });

  it("logs the error codes when Turnstile refuses the secret with a 400", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const refusal = { success: false, "error-codes": ["invalid-input-secret"], messages: [] };
    const { response, body } = await run(post(validReport), { [TURNSTILE]: () => json(refusal, 400) });
    expect(response.status).toBe(502);
    expect(body).toEqual({ error: "upstream_unavailable" });
    expect(JSON.parse(String(spy.mock.calls[0]?.[0]))).toEqual({
      outcome: "upstream_unavailable",
      artifactId: "country-atlas",
      upstreamStatus: 400,
      turnstileErrorCodes: ["invalid-input-secret"],
    });
  });

  it("does not log Turnstile error codes on success", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    await run(post(validReport), { [TURNSTILE]: () => json({ success: true, "error-codes": [] }) });
    expect(JSON.parse(String(spy.mock.calls[0]?.[0]))).toEqual({ outcome: "created", artifactId: "country-atlas" });
  });

  it.each([
    ["Turnstile malformed JSON", TURNSTILE, () => new Response("not json", { status: 200 })],
    ["GitHub malformed JSON", ISSUES, () => new Response("not json", { status: 201 })],
    ["catalog body failure", CATALOG, () => json({ artifacts: "no" }, 200)],
  ])("omits a 2xx upstream status for %s", async (_name, key, handler) => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    await run(post(validReport), { [key]: handler });
    const entry = JSON.parse(String(spy.mock.calls[0]?.[0])) as Record<string, unknown>;
    expect(entry.outcome).toBe("upstream_unavailable");
    expect(entry).not.toHaveProperty("upstreamStatus");
  });

  it("never logs the details, the ip or the token", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await run(post(validReport));
    await run(post(validReport), { [ISSUES]: () => json({}, 401) });
    await run(post("{nope"));
    const output = [...spy.mock.calls, ...errorSpy.mock.calls].flat().map(String).join("\n");
    for (const secret of [DETAILS, IP, TOKEN, "turnstile-secret"]) expect(output).not.toContain(secret);
  });
});

describe("wrangler.jsonc", () => {
  it("keeps invocation logs off so request headers and the ip are not retained", () => {
    const raw = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
    const config = JSON.parse(raw) as { observability: { enabled: boolean; logs: { invocation_logs: boolean } } };
    expect(config.observability.enabled).toBe(true);
    expect(config.observability.logs.invocation_logs).toBe(false);
  });

  it("limits each visitor to 5 and all visitors together to 10 reports a minute", () => {
    const raw = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
    const config = JSON.parse(raw) as { ratelimits: { name: string; namespace_id: string; simple: unknown }[] };
    expect(config.ratelimits.map(({ name, simple }) => ({ name, simple }))).toEqual([
      { name: "REPORT_LIMITER", simple: { limit: 5, period: 60 } },
      { name: "SHARED_REPORT_LIMITER", simple: { limit: 10, period: 60 } },
    ]);
    expect(new Set(config.ratelimits.map((limiter) => limiter.namespace_id)).size).toBe(2);
  });
});
