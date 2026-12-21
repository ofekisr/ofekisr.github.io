/**
 * @typedef {import("./payload.js").Report} Report
 * @typedef {{ ok: true, url: string } | { ok: false, reason: "rateLimited" | "failed" }} SendResult
 * @typedef {{ getToken(): Promise<string>, reset(): void }} BotCheck
 * @typedef {{ resolve: (token: string) => void, reject: (error: Error) => void }} Waiter
 * @typedef {{ render(container: HTMLElement, options: Record<string, unknown>): string | undefined, reset(widgetId: string): void }} Turnstile
 */

const TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const ISSUE_URL_PREFIX = "https://github.com/";
const TOKEN_TIMEOUT_MS = 60_000;
const HTTP_CREATED = 201;
const HTTP_TOO_MANY_REQUESTS = 429;

/** @type {SendResult} */
const FAILED = { ok: false, reason: "failed" };

/** @type {Promise<Turnstile> | undefined} */
let turnstileLoading;

/** @param {unknown} body @returns {SendResult} */
function toCreatedResult(body) {
  if (typeof body !== "object" || body === null || !("url" in body)) return FAILED;
  if (typeof body.url !== "string" || !body.url.startsWith(ISSUE_URL_PREFIX)) return FAILED;
  return { ok: true, url: body.url };
}

/** @param {string} endpoint @param {Report} payload @param {typeof fetch} [fetcher] @returns {Promise<SendResult>} */
export async function sendReport(endpoint, payload, fetcher = fetch) {
  try {
    const response = await fetcher(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (response.status === HTTP_TOO_MANY_REQUESTS) return { ok: false, reason: "rateLimited" };
    if (response.status !== HTTP_CREATED) return FAILED;
    return toCreatedResult(await response.json());
  } catch {
    return FAILED;
  }
}

/** @returns {Promise<Turnstile>} */
function requestTurnstile() {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      script.remove();
      turnstileLoading = undefined;
      reject(new Error("Turnstile failed to load"));
    };
    script.src = TURNSTILE_SRC;
    script.async = true;
    script.onerror = fail;
    script.onload = () => {
      const { turnstile } = /** @type {Window & { turnstile?: Turnstile }} */ (window);
      if (turnstile) resolve(turnstile);
      else fail();
    };
    document.head.append(script);
  });
}

/** @returns {Promise<Turnstile>} */
function loadTurnstile() {
  turnstileLoading ??= requestTurnstile();
  return turnstileLoading;
}

function createTokenStore() {
  let token = "";
  /** @type {Waiter | undefined} */
  let waiter;
  const clear = () => { token = ""; };
  const accept = (/** @type {string} */ value) => {
    token = value;
    waiter?.resolve(value);
  };
  const fail = () => waiter?.reject(new Error("Bot check failed"));
  /** @returns {Promise<string>} */
  const wait = () => new Promise((resolve, reject) => {
    if (token) return resolve(token);
    waiter = { resolve, reject };
    setTimeout(() => reject(new Error("Bot check timed out")), TOKEN_TIMEOUT_MS);
  });
  return { clear, accept, fail, wait };
}

/** @param {HTMLElement} container @param {string} siteKey @returns {Promise<BotCheck>} */
export async function createBotCheck(container, siteKey) {
  const turnstile = await loadTurnstile();
  const tokens = createTokenStore();
  const reset = () => {
    tokens.clear();
    if (widgetId) turnstile.reset(widgetId);
  };
  const widgetId = turnstile.render(container, {
    sitekey: siteKey,
    size: "flexible",
    "response-field": false,
    "refresh-expired": "manual",
    callback: tokens.accept,
    "expired-callback": reset,
    "error-callback": () => { tokens.fail(); return true; },
  });
  if (!widgetId) throw new Error("Turnstile failed to render");
  return { getToken: tokens.wait, reset };
}
