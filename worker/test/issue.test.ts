import { describe, expect, it } from "vitest";
import { buildIssue, toInertBlock, type CatalogArtifact } from "../src/issue.ts";
import type { Report } from "../src/schema.ts";

const artifact: CatalogArtifact = { id: "country-atlas", title: "בניית מדינה", version: "4.11.0" };
const report: Report = {
  artifactId: "country-atlas",
  type: "incorrect-data",
  details: "השנה שגויה @octocat #1",
  source: "https://example.com",
  pageUrl: "https://ofekisr.github.io/country-atlas/#a=1",
  turnstileToken: "t",
};

const withDetails = (details: string): Report => ({ ...report, details });

describe("buildIssue", () => {
  it("formats the issue", () => {
    const issue = buildIssue(report, artifact);
    expect(issue.title).toBe("[country-atlas] מידע שגוי: השנה שגויה @octocat #1");
    expect(issue.labels).toEqual(["incorrect-data", "country-atlas", "visitor-report"]);
    expect(issue.body).toBe(
      [
        "Submitted by a visitor through the site.",
        "**Details**",
        "```text\nהשנה שגויה @octocat #1\n```",
        "**Source**",
        "```text\nhttps://example.com\n```",
        "**Page:** <https://ofekisr.github.io/country-atlas/#a=1>",
        "**Artifact:** בניית מדינה (4.11.0)",
      ].join("\n\n"),
    );
  });

  it("omits the source section without a source", () => {
    const { source: _source, ...withoutSource } = report;
    expect(buildIssue(withoutSource, artifact).body).not.toContain("**Source**");
  });

  it("limits the title excerpt to 60 code points without splitting a surrogate pair", () => {
    const issue = buildIssue(withDetails(`${"a".repeat(59)}😀x`), artifact);
    expect(issue.title).toBe(`[country-atlas] מידע שגוי: ${"a".repeat(59)}😀`);
  });

  it("turns line breaks in the title into spaces", () => {
    const issue = buildIssue(withDetails("first line\nsecond line\r\nthird"), artifact);
    expect(issue.title).toBe("[country-atlas] מידע שגוי: first line second line third");
  });

  it("keeps tabs in the body so pasted columns stay apart", () => {
    const issue = buildIssue(withDetails("1948\t650000"), artifact);
    expect(issue.body).toContain("```text\n1948\t650000\n```");
  });

  it("turns tabs in the title into spaces", () => {
    const issue = buildIssue(withDetails("1948\t650000"), artifact);
    expect(issue.title).toBe("[country-atlas] מידע שגוי: 1948 650000");
  });

  it("strips control and bidi characters from title and body", () => {
    const dirty = "a\u0000b\u0007c\u202Ed\u2066e\u2069f\ng";
    const issue = buildIssue(withDetails(dirty), artifact);
    expect(issue.title).toContain("abcdef g");
    expect(issue.body).toContain("```text\nabcdef\ng\n```");
  });

  it.each([
    ["bug", "תקלה"],
    ["incorrect-data", "מידע שגוי"],
    ["missing-data", "מידע חסר"],
    ["enhancement", "הצעה לשיפור"],
  ] as const)("uses the Hebrew name for %s", (type, hebrew) => {
    const issue = buildIssue({ ...report, type }, artifact);
    expect(issue.title).toContain(`${hebrew}:`);
    expect(issue.labels[0]).toBe(type);
  });
});

describe("toInertBlock", () => {
  it("uses a fence longer than any backtick run in the text", () => {
    expect(toInertBlock("a ```` b")).toBe("`````text\na ```` b\n`````");
  });

  it("uses a three-backtick fence for text without backticks", () => {
    expect(toInertBlock("plain")).toBe("```text\nplain\n```");
  });

  it("keeps text that contains its own closing fence inside the block", () => {
    const text = "x\n```\n@octocat";
    expect(toInertBlock(text)).toBe("````text\nx\n```\n@octocat\n````");
  });
});
