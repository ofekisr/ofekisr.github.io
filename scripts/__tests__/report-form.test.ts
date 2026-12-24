import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendReport } from "../../assets/report/api.js";
import { toPayload, reportablePageUrl, validateForm } from "../../assets/report/payload.js";
import { STRINGS, pickLang } from "../../assets/report/strings.js";

const VALID_DETAILS = "The map is missing a city";
const MAX_URL_LENGTH = 2000;
const BASE_URL = "https://hub.example/atlas/";

const urlOfLength = (length: number, suffix: string): string =>
  `${BASE_URL}${"a".repeat(length - BASE_URL.length - suffix.length)}${suffix}`;

describe("pickLang", () => {
  it.each([
    ["he", "he"],
    ["he-IL", "he"],
    ["", "he"],
    ["en-US", "en"],
    ["fr", "en"],
  ])("%j → %s", (input, expected) => {
    expect(pickLang(input)).toBe(expected);
  });
});

describe("STRINGS", () => {
  it("has the same keys in both languages", () => {
    expect(Object.keys(STRINGS.he).sort()).toEqual(Object.keys(STRINGS.en).sort());
  });
});

describe("validateForm", () => {
  const valid = { type: "bug", details: VALID_DETAILS, source: "" };

  it("accepts valid values", () => {
    expect(validateForm(valid)).toBeUndefined();
  });

  it.each([
    ["9 characters", "123456789"],
    ["20 spaces", " ".repeat(20)],
  ])("rejects details of %s", (_label, details) => {
    expect(validateForm({ ...valid, details })).toEqual({ field: "details" });
  });

  it("rejects a missing type and an unknown type", () => {
    expect(validateForm({ ...valid, type: "" })).toEqual({ field: "type" });
    expect(validateForm({ ...valid, type: "other" })).toEqual({ field: "type" });
  });

  it("rejects a 501-character source", () => {
    expect(validateForm({ ...valid, source: "s".repeat(501) })).toEqual({ field: "source" });
  });

  it("reports the first invalid field in order type, details, source", () => {
    expect(validateForm({ type: "", details: "", source: "s".repeat(501) })).toEqual({ field: "type" });
    expect(validateForm({ ...valid, details: "", source: "s".repeat(501) })).toEqual({ field: "details" });
  });
});

describe("reportablePageUrl", () => {
  it("drops the query and keeps the hash", () => {
    expect(reportablePageUrl(`${BASE_URL}?fbclid=abc&q=1#top`)).toBe(`${BASE_URL}#top`);
  });

  it("keeps the hash at exactly 2000 characters", () => {
    const url = urlOfLength(MAX_URL_LENGTH, "#top");
    expect(url).toHaveLength(MAX_URL_LENGTH);
    expect(reportablePageUrl(url)).toBe(url);
  });

  it("drops the hash at 2001 characters", () => {
    const url = urlOfLength(MAX_URL_LENGTH + 1, "#top");
    expect(reportablePageUrl(url)).toBe(url.slice(0, url.indexOf("#")));
  });

  it("keeps the hash when only the query made the address too long", () => {
    const url = `${BASE_URL}?q=${"b".repeat(MAX_URL_LENGTH)}#top`;
    expect(reportablePageUrl(url)).toBe(`${BASE_URL}#top`);
  });

  it("measures the normalized href", () => {
    const url = `${BASE_URL}${"é".repeat(400)}`;
    const result = reportablePageUrl(`${url}#top`);
    expect(result).toBe(new URL(url).href);
    expect(result.length).toBeGreaterThan(MAX_URL_LENGTH);
  });
});

describe("toPayload", () => {
  const context = { artifactId: "atlas", href: `${BASE_URL}#x`, token: "tok" };

  it("trims text and omits an empty source", () => {
    const payload = toPayload({ type: "bug", details: `  ${VALID_DETAILS}  `, source: "   " }, context);
    expect(payload).toEqual({
      artifactId: "atlas",
      type: "bug",
      details: VALID_DETAILS,
      pageUrl: `${BASE_URL}#x`,
      turnstileToken: "tok",
    });
    expect("source" in payload).toBe(false);
  });

  it("includes a trimmed source", () => {
    const payload = toPayload({ type: "bug", details: VALID_DETAILS, source: " https://s.example " }, context);
    expect(payload.source).toBe("https://s.example");
  });
});

describe("sendReport", () => {
  const endpoint = "https://worker.example/reports";
  const issueUrl = "https://github.com/ofekisr/ofekisr.github.io/issues/1";
  const payload = toPayload(
    { type: "bug", details: VALID_DETAILS, source: "" },
    { artifactId: "atlas", href: BASE_URL, token: "tok" },
  );
  const respondWith = (status: number, body: unknown) => async (): Promise<Response> => Response.json(body, { status });

  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("posts the payload as JSON and returns the issue URL on 201", async () => {
    const fetcher = vi.fn<typeof fetch>(respondWith(201, { url: issueUrl }));
    expect(await sendReport(endpoint, payload, fetcher)).toEqual({ ok: true, url: issueUrl });
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe(endpoint);
    expect(init).toMatchObject({ method: "POST", headers: { "content-type": "application/json" } });
    expect(JSON.parse(String(init?.body))).toEqual(payload);
  });

  it("returns rateLimited on 429", async () => {
    const result = await sendReport(endpoint, payload, respondWith(429, { error: "rate_limited" }));
    expect(result).toEqual({ ok: false, reason: "rateLimited" });
  });

  it.each([400, 403, 502])("returns failed on %i", async (status) => {
    const result = await sendReport(endpoint, payload, respondWith(status, { error: "x" }));
    expect(result).toEqual({ ok: false, reason: "failed" });
  });

  it("returns failed when fetch rejects, and logs the error without visitor text", async () => {
    const error = new TypeError("offline");
    const result = await sendReport(endpoint, payload, () => Promise.reject(error));
    expect(result).toEqual({ ok: false, reason: "failed" });
    expect(console.warn).toHaveBeenCalledExactlyOnceWith("Report was not completed", error);
    const logged = vi.mocked(console.warn).mock.calls.flat().map(String).join(" ");
    expect(logged).not.toContain(payload.details);
    expect(logged).not.toContain(payload.turnstileToken);
  });

  it("gives up after 40 seconds", async () => {
    const controller = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(controller.signal);
    const stalled: typeof fetch = (_url, init) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)));
    const pending = sendReport(endpoint, payload, stalled);
    expect(timeout).toHaveBeenCalledExactlyOnceWith(40_000);
    controller.abort();
    expect(await pending).toEqual({ ok: false, reason: "failed" });
    timeout.mockRestore();
  });

  it.each([
    ["another host", { url: "https://github.com.evil.example/1" }],
    ["a script URL", { url: "javascript:alert(1)" }],
    ["no URL", {}],
    ["a null body", null],
  ])("returns failed on a 201 with %s", async (_label, body) => {
    expect(await sendReport(endpoint, payload, respondWith(201, body))).toEqual({ ok: false, reason: "failed" });
  });

  it("returns failed on a 201 that is not JSON", async () => {
    const result = await sendReport(endpoint, payload, async () => new Response("<html>", { status: 201 }));
    expect(result).toEqual({ ok: false, reason: "failed" });
  });
});

describe("createBotCheck", () => {
  interface WidgetOptions {
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": (code: string) => boolean;
    theme: string;
  }
  interface FakeScript {
    src: string;
    onload: (() => void) | null;
    onerror: (() => void) | null;
    remove: () => void;
  }

  let createBotCheck: typeof import("../../assets/report/api.js").createBotCheck;
  const container = {} as HTMLElement;
  const scripts: FakeScript[] = [];
  const turnstile = { render: vi.fn((_container: HTMLElement, _options: WidgetOptions) => "widget"), reset: vi.fn() };

  const widget = (): WidgetOptions => {
    const options = turnstile.render.mock.calls.at(-1)?.[1];
    if (!options) throw new Error("widget was not rendered");
    return options;
  };

  const start = async (): Promise<Awaited<ReturnType<typeof createBotCheck>>> => {
    const pending = createBotCheck(container, "site-key");
    scripts.at(-1)?.onload?.();
    return pending;
  };

  beforeEach(async () => {
    vi.resetModules();
    ({ createBotCheck } = await import("../../assets/report/api.js"));
    scripts.length = 0;
    vi.clearAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal("window", { turnstile });
    vi.stubGlobal("document", {
      createElement: () => ({ remove: vi.fn() }),
      head: { append: (script: FakeScript) => scripts.push(script) },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("rejects when the script fails to load, and a later call loads it again", async () => {
    const failed = createBotCheck(container, "site-key");
    scripts[0]?.onerror?.();
    await expect(failed).rejects.toThrow();
    await start();
    expect(scripts).toHaveLength(2);
    expect(scripts[1]?.src).toBe("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit");
  });

  it("waits for a token and returns it", async () => {
    const botCheck = await start();
    const token = botCheck.getToken();
    widget().callback("first");
    expect(await token).toBe("first");
    expect(await botCheck.getToken()).toBe("first");
  });

  it.each(["reset", "expire"])("never returns the old token after %s", async (action) => {
    const botCheck = await start();
    widget().callback("old");
    if (action === "reset") botCheck.reset();
    else widget()["expired-callback"]();
    expect(turnstile.reset).toHaveBeenCalledExactlyOnceWith("widget");
    const token = botCheck.getToken();
    widget().callback("new");
    expect(await token).toBe("new");
  });

  it("rejects a waiting getToken when the widget reports an error", async () => {
    const token = (await start()).getToken();
    const outcome = expect(token).rejects.toThrow();
    expect(widget()["error-callback"]("300010")).toBe(true);
    await outcome;
    expect(console.warn).toHaveBeenCalledWith(expect.any(String), "300010");
  });

  it("rejects at once when the error came before getToken", async () => {
    const botCheck = await start();
    widget()["error-callback"]("300010");
    vi.useFakeTimers();
    await expect(botCheck.getToken()).rejects.toThrow();
  });

  it("succeeds with a new token after an error and a reset", async () => {
    const botCheck = await start();
    widget()["error-callback"]("300010");
    botCheck.reset();
    const token = botCheck.getToken();
    widget().callback("new");
    expect(await token).toBe("new");
  });

  it("returns a token that arrives after an error without a reset", async () => {
    const botCheck = await start();
    widget()["error-callback"]("300010");
    widget().callback("recovered");
    expect(await botCheck.getToken()).toBe("recovered");
  });

  it.each(["before", "after"])("rejects at once when the error repeats after a reset, %s getToken", async (order) => {
    const botCheck = await start();
    widget()["error-callback"]("300010");
    botCheck.reset();
    vi.useFakeTimers();
    if (order === "before") widget()["error-callback"]("300010");
    const outcome = expect(botCheck.getToken()).rejects.toThrow();
    if (order === "after") widget()["error-callback"]("300010");
    await outcome;
  });

  it("stops waiting for the script after 15 seconds, ignores it later, and can load it again", async () => {
    vi.useFakeTimers();
    let isSettled = false;
    const stalled = createBotCheck(container, "site-key");
    const outcome = expect(stalled.finally(() => { isSettled = true; })).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(14_999);
    expect(isSettled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await outcome;
    const retry = createBotCheck(container, "site-key");
    expect(scripts).toHaveLength(2);
    scripts[0]?.onerror?.();
    const sameLoad = createBotCheck(container, "site-key");
    expect(scripts).toHaveLength(2);
    scripts[1]?.onload?.();
    await expect(Promise.all([retry, sameLoad])).resolves.toHaveLength(2);
  });

  it("passes the theme to the widget", async () => {
    const pending = createBotCheck(container, "site-key", "dark");
    scripts.at(-1)?.onload?.();
    await pending;
    expect(widget().theme).toBe("dark");
  });

  it("rejects when no token arrives in time", async () => {
    const botCheck = await start();
    vi.useFakeTimers();
    const outcome = expect(botCheck.getToken()).rejects.toThrow();
    await vi.runAllTimersAsync();
    await outcome;
  });
});
