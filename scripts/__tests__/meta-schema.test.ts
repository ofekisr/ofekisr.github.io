import { describe, expect, it } from "vitest";
import { ArtifactMetaSchema, isSafeEntryPath } from "../lib/meta-schema.ts";

const BASE_META = {
  id: "demo",
  title: "Demo",
  description: "Demo artifact",
  tags: [],
  version: "1.0.0",
  updated: "2026-12-24",
  lang: "he",
};

describe("card copy fields", () => {
  it("are optional", () => {
    expect(ArtifactMetaSchema.safeParse(BASE_META).success).toBe(true);
  });

  it("are trimmed when present", () => {
    const parsed = ArtifactMetaSchema.parse({ ...BASE_META, kind: " אטלס ", hook: " שאלה? ", cta: " לטייל " });
    expect([parsed.kind, parsed.hook, parsed.cta]).toEqual(["אטלס", "שאלה?", "לטייל"]);
  });

  it.each([
    ["kind", "x".repeat(21)],
    ["hook", "x".repeat(121)],
    ["cta", "x".repeat(31)],
    ["hook", "   "],
  ])("rejects a bad %s", (field, value) => {
    expect(ArtifactMetaSchema.safeParse({ ...BASE_META, [field]: value }).success).toBe(false);
  });
});

describe("artifact id", () => {
  it("cannot be the id that reports about the hub page use", () => {
    expect(ArtifactMetaSchema.safeParse({ ...BASE_META, id: "hub" }).success).toBe(false);
  });
});

describe("isSafeEntryPath", () => {
  it.each(["index.html", "main.html", "app/index.html", "v2/docs/page.html"])("accepts %s", (entry) => {
    expect(isSafeEntryPath(entry)).toBe(true);
  });

  it.each([
    ["empty", ""],
    ["absolute path", "/index.html"],
    ["parent traversal", "../other/index.html"],
    ["nested traversal", "app/../../index.html"],
    ["http url", "https://evil.example/index.html"],
    ["protocol-relative url", "//evil.example/index.html"],
    ["javascript scheme", "javascript:alert(1)"],
    ["backslash path", "app\\index.html"],
  ])("rejects %s", (_label, entry) => {
    expect(isSafeEntryPath(entry)).toBe(false);
  });
});
