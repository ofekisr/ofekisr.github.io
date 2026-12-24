import { z } from "zod";
import type { CatalogArtifact, IssueDraft } from "./issue.ts";
import { HUB_ID } from "./schema.ts";

export interface Env {
  HUB_ORIGIN: string;
  GITHUB_REPO: string;
  GITHUB_TOKEN: string;
  TURNSTILE_SECRET: string;
  REPORT_LIMITER: RateLimit;
  SHARED_REPORT_LIMITER: RateLimit;
}

export interface TurnstileVerdict {
  success: boolean;
  errorCodes: string[] | undefined;
}

export class UpstreamError extends Error {
  readonly upstreamStatus: number | undefined;
  readonly turnstileErrorCodes: string[] | undefined;

  constructor(upstreamStatus?: number, turnstileErrorCodes?: string[]) {
    super("upstream_unavailable");
    this.upstreamStatus = upstreamStatus;
    this.turnstileErrorCodes = turnstileErrorCodes;
  }
}

const HUB_PAGE: CatalogArtifact = { id: HUB_ID, title: "דף הבית", version: "hub" };
const UPSTREAM_TIMEOUT_MS = 8000;
const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const GITHUB_API = "https://api.github.com";
const GITHUB_USER_AGENT = "ofek-israel-catalog-reports";
const GITHUB_API_VERSION = "2022-11-28";
const HTTP_UNPROCESSABLE = 422;

const turnstileSchema = z.object({ success: z.boolean(), "error-codes": z.array(z.string()).optional() });
const catalogSchema = z.object({
  artifacts: z.array(z.object({ id: z.string(), title: z.string(), version: z.string() })),
});
const issueSchema = z.object({ html_url: z.url() });

const send = async (url: string, init: RequestInit, fetcher: typeof fetch): Promise<Response> => {
  try {
    return await fetcher(url, { ...init, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) });
  } catch {
    throw new UpstreamError();
  }
};

const readJson = async <T>(response: Response, schema: z.ZodType<T>): Promise<T> => {
  if (!response.ok) throw new UpstreamError(response.status);
  const parsed = schema.safeParse(await response.json().catch(() => undefined));
  if (!parsed.success) throw new UpstreamError();
  return parsed.data;
};

const githubHeaders = (env: Env): Record<string, string> => ({
  Authorization: `Bearer ${env.GITHUB_TOKEN}`,
  "User-Agent": GITHUB_USER_AGENT,
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": GITHUB_API_VERSION,
  "Content-Type": "application/json",
});

const postToGithub = (path: string, payload: unknown, env: Env, fetcher: typeof fetch): Promise<Response> =>
  send(
    `${GITHUB_API}/repos/${env.GITHUB_REPO}/${path}`,
    { method: "POST", headers: githubHeaders(env), body: JSON.stringify(payload) },
    fetcher,
  );

const readRefusalCodes = async (response: Response): Promise<string[] | undefined> =>
  turnstileSchema.safeParse(await response.json().catch(() => undefined)).data?.["error-codes"];

export async function verifyTurnstile(token: string, ip: string, env: Env, fetcher: typeof fetch): Promise<TurnstileVerdict> {
  const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token });
  if (ip) form.set("remoteip", ip);
  const response = await send(TURNSTILE_URL, { method: "POST", body: form }, fetcher);
  if (!response.ok) throw new UpstreamError(response.status, await readRefusalCodes(response));
  const verdict = await readJson(response, turnstileSchema);
  return { success: verdict.success, errorCodes: verdict["error-codes"] };
}

export async function findArtifact(id: string, env: Env, fetcher: typeof fetch): Promise<CatalogArtifact | undefined> {
  if (id === HUB_ID) return HUB_PAGE;
  const response = await send(`${env.HUB_ORIGIN}/artifacts.json`, { method: "GET" }, fetcher);
  const catalog = await readJson(response, catalogSchema);
  return catalog.artifacts.find((artifact) => artifact.id === id);
}

const ensureLabel = async (name: string, env: Env, fetcher: typeof fetch): Promise<void> => {
  const response = await postToGithub("labels", { name }, env, fetcher);
  if (response.ok || response.status === HTTP_UNPROCESSABLE) return;
  throw new UpstreamError(response.status);
};

export async function createIssue(draft: IssueDraft, artifactId: string, env: Env, fetcher: typeof fetch): Promise<string> {
  await ensureLabel(artifactId, env, fetcher);
  const response = await postToGithub("issues", draft, env, fetcher);
  return (await readJson(response, issueSchema)).html_url;
}
