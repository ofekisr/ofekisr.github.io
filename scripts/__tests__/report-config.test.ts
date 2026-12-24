import { describe, expect, it } from "vitest";
import { readReportConfig } from "../lib/report-config.ts";

const ENDPOINT = "https://w.example/reports";
const KEY = "0xKEY_a-1";

describe("readReportConfig", () => {
  it.each([{}, { REPORT_ENDPOINT: "", TURNSTILE_SITE_KEY: "" }])("returns nothing for %j", (env) => {
    expect(readReportConfig(env)).toEqual({});
  });

  it("returns config for https endpoint and valid key", () => {
    const env = { REPORT_ENDPOINT: ENDPOINT, TURNSTILE_SITE_KEY: KEY };
    expect(readReportConfig(env)).toEqual({ config: { endpoint: ENDPOINT, siteKey: KEY } });
  });

  it("percent-encodes quotes so the endpoint is attribute-safe", () => {
    const env = { REPORT_ENDPOINT: 'https://w.example/r"onload="x', TURNSTILE_SITE_KEY: KEY };
    expect(readReportConfig(env).config?.endpoint).not.toContain('"');
  });

  it("accepts http on localhost", () => {
    const endpoint = "http://localhost:8787/reports";
    const env = { REPORT_ENDPOINT: endpoint, TURNSTILE_SITE_KEY: KEY };
    expect(readReportConfig(env)).toEqual({ config: { endpoint, siteKey: KEY } });
  });

  it.each([
    ["only the endpoint", { REPORT_ENDPOINT: ENDPOINT }, "TURNSTILE_SITE_KEY"],
    ["only the key", { TURNSTILE_SITE_KEY: KEY }, "REPORT_ENDPOINT"],
    ["http on a remote host", { REPORT_ENDPOINT: "http://w.example", TURNSTILE_SITE_KEY: KEY }, "REPORT_ENDPOINT"],
    ["a malformed endpoint", { REPORT_ENDPOINT: "not a url", TURNSTILE_SITE_KEY: KEY }, "REPORT_ENDPOINT"],
    ["a key with a quote", { REPORT_ENDPOINT: ENDPOINT, TURNSTILE_SITE_KEY: 'a"b' }, "TURNSTILE_SITE_KEY"],
  ])("warns for %s", (_label, env, variable) => {
    const result = readReportConfig(env);
    expect(result.config).toBeUndefined();
    expect(result.warning).toContain(variable);
  });
});
