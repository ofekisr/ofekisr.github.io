import { describe, expect, it } from "vitest";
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
  it("keeps a URL of exactly 2000 characters", () => {
    const url = urlOfLength(MAX_URL_LENGTH, "?q=1#top");
    expect(url).toHaveLength(MAX_URL_LENGTH);
    expect(reportablePageUrl(url)).toBe(url);
  });

  it("drops the hash at 2001 characters", () => {
    const url = urlOfLength(MAX_URL_LENGTH + 1, "?q=1#top");
    expect(reportablePageUrl(url)).toBe(url.slice(0, url.indexOf("#")));
  });

  it("drops the query too when still too long", () => {
    const url = `${BASE_URL}?q=${"b".repeat(MAX_URL_LENGTH)}#top`;
    expect(reportablePageUrl(url)).toBe(BASE_URL);
  });

  it("measures the normalized href", () => {
    const url = `${BASE_URL}${"é".repeat(400)}`;
    const result = reportablePageUrl(url);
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
