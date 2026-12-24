import { describe, expect, it } from "vitest";
import { createReportSchema } from "../src/schema.ts";

const HUB = "https://ofekisr.github.io";
const schema = createReportSchema(HUB);
const validPageUrl = `${HUB}/country-atlas/index.html#a=1`;

const makeInput = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  artifactId: "country-atlas",
  type: "bug",
  details: "Something is wrong here",
  pageUrl: validPageUrl,
  turnstileToken: "token",
  ...overrides,
});

const isAccepted = (overrides: Record<string, unknown> = {}): boolean =>
  schema.safeParse(makeInput(overrides)).success;

describe("createReportSchema accepts", () => {
  it.each([10, 2000])("details of exactly %i characters", (length) => {
    expect(isAccepted({ details: "x".repeat(length) })).toBe(true);
  });

  it("a missing source", () => {
    expect(schema.parse(makeInput()).source).toBeUndefined();
  });

  it.each(["/", "/#country-atlas", "/index.html"])("a report about the hub page %s", (path) => {
    expect(isAccepted({ artifactId: "hub", pageUrl: `${HUB}${path}` })).toBe(true);
  });

  it("a page URL with a file and a hash", () => {
    expect(isAccepted({ pageUrl: validPageUrl })).toBe(true);
  });
});

describe("createReportSchema normalizes", () => {
  it("trims details and source", () => {
    const report = schema.parse(makeInput({ details: "  padded details  ", source: "  src  " }));
    expect(report.details).toBe("padded details");
    expect(report.source).toBe("src");
  });

  it("turns an empty source into undefined", () => {
    expect(schema.parse(makeInput({ source: "   " })).source).toBeUndefined();
  });
});

describe("createReportSchema rejects", () => {
  it.each([
    ["9 characters of details", { details: "x".repeat(9) }],
    ["2001 characters of details", { details: "x".repeat(2001) }],
    ["20 spaces of details", { details: " ".repeat(20) }],
    ["a 501-character source", { source: "x".repeat(501) }],
    ["an unknown type", { type: "spam" }],
    ["a path-like artifact id", { artifactId: "../x" }],
    ["an empty token", { turnstileToken: "" }],
    ["a page URL over 2000 characters", { pageUrl: `${validPageUrl}${"a".repeat(2000)}` }],
  ])("%s", (_name, overrides) => {
    expect(isAccepted(overrides)).toBe(false);
  });

  it.each([
    "https://evil.example/country-atlas/",
    "https://ofekisr.github.io/other/",
    "https://ofekisr.github.io/country-atlas/../other/",
    "https://ofekisr.github.io/country-atlas-old/",
  ])("page URL %s", (pageUrl) => {
    expect(isAccepted({ pageUrl })).toBe(false);
  });
});

describe("createReportSchema ties the hub id to the hub page", () => {
  it.each([
    ["hub", `${HUB}/country-atlas/`],
    ["hub", "https://evil.example/"],
    ["country-atlas", `${HUB}/`],
  ])("rejects %s with %s", (artifactId, pageUrl) => {
    expect(isAccepted({ artifactId, pageUrl })).toBe(false);
  });
});

describe("createReportSchema normalizes the page URL", () => {
  it.each([
    ["a > followed by a mention in the hash", `${HUB}/country-atlas/#a=1> @octocat`],
    ["a newline", `${HUB}/country-atlas/\n#a=1`],
    ["angle brackets and quotes in the query", `${HUB}/country-atlas/?q=<b>"x"`],
  ])("leaves no markup or whitespace for %s", (_name, pageUrl) => {
    const parsed = schema.parse(makeInput({ pageUrl })).pageUrl;
    expect(parsed).not.toMatch(/[<>"\s]/);
  });

  it("rejects a URL whose normalized form exceeds 2000 characters", () => {
    const pageUrl = `${HUB}/country-atlas/#${"<".repeat(700)}`;
    expect(pageUrl.length).toBeLessThanOrEqual(2000);
    expect(isAccepted({ pageUrl })).toBe(false);
  });
});
