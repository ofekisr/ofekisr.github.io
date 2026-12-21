/**
 * @typedef {import("./payload.js").Report} Report
 * @typedef {"light" | "dark" | "auto"} Theme
 * @typedef {{ ok: true, url: string } | { ok: false, reason: "rateLimited" | "failed" }} SendResult
 * @typedef {{ getToken(): Promise<string>, reset(): void }} BotCheck
 * @typedef {{ resolve: (token: string) => void, reject: (error: Error) => void }} Waiter
 * @typedef {{ render(container: HTMLElement, options: Record<string, unknown>): string | undefined, reset(widgetId: string): void }} Turnstile
 */

const TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const ISSUE_URL_PREFIX = "https://github.com/";
const TOKEN_TIMEOUT_MS = 60_000;
const SCRIPT_TIMEOUT_MS = 15_000;
const SEND_TIMEOUT_MS = 40_000;
const BOT_CHECK_FAILED = "Bot check failed";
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
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (response.status === HTTP_TOO_MANY_REQUESTS) return { ok: false, reason: "rateLimited" };
    if (response.status !== HTTP_CREATED) return FAILED;
    return toCreatedResult(await response.json());
  } catch (error) {
    console.warn("Report was not completed", error);
    return FAILED;
  }
}

/** @param {HTMLScriptElement} script @returns {Promise<void>} */
function loadScript(script) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Turnstile load timed out")), SCRIPT_TIMEOUT_MS);
    script.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    script.onerror = () => {
      clearTimeout(timer);
      reject(new Error("Turnstile failed to load"));
    };
    document.head.append(script);
  });
}

/** @returns {Promise<Turnstile>} */
async function requestTurnstile() {
  const script = document.createElement("script");
  script.src = TURNSTILE_SRC;
  script.async = true;
  try {
    await loadScript(script);
    const { turnstile } = /** @type {Window & { turnstile?: Turnstile }} */ (window);
    if (!turnstile) throw new Error("Turnstile is missing after load");
    return turnstile;
  } catch (error) {
    script.remove();
    turnstileLoading = undefined;
    throw error;
  }
}

/** @returns {Promise<Turnstile>} */
function loadTurnstile() {
  turnstileLoading ??= requestTurnstile();
  return turnstileLoading;
}

function createTokenStore() {
  let token = "";
  let hasFailed = false;
  /** @type {Waiter | undefined} */
  let waiter;
  const update = (/** @type {string} */ value, /** @type {boolean} */ isFailure) => { token = value; hasFailed = isFailure; };
  const clear = () => update("", false);
  const accept = (/** @type {string} */ value) => { update(value, false); waiter?.resolve(value); };
  const fail = () => { update("", true); waiter?.reject(new Error(BOT_CHECK_FAILED)); };
  /** @returns {Promise<string>} */
  const wait = () => new Promise((resolve, reject) => {
    if (token) return resolve(token);
    if (hasFailed) return reject(new Error(BOT_CHECK_FAILED));
    waiter = { resolve, reject };
    setTimeout(() => reject(new Error("Bot check timed out")), TOKEN_TIMEOUT_MS);
  });
  return { clear, accept, fail, wait };
}

/** @param {{ fail(): void }} tokens @returns {(code: string) => boolean} */
const createErrorHandler = (tokens) => (code) => {
  console.warn("Turnstile error", code);
  tokens.fail();
  return true;
};

/** @param {HTMLElement} container @param {string} siteKey @param {Theme} [theme] @returns {Promise<BotCheck>} */
export async function createBotCheck(container, siteKey, theme = "auto") {
  const turnstile = await loadTurnstile();
  const tokens = createTokenStore();
  const reset = () => {
    tokens.clear();
    if (widgetId) turnstile.reset(widgetId);
  };
  const widgetId = turnstile.render(container, {
    sitekey: siteKey,
    size: "flexible",
    theme,
    "response-field": false,
    "refresh-expired": "manual",
    callback: tokens.accept,
    "expired-callback": reset,
    "error-callback": createErrorHandler(tokens),
  });
  if (!widgetId) throw new Error("Turnstile failed to render");
  return { getToken: tokens.wait, reset };
}
