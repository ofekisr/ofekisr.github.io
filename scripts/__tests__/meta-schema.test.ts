import { describe, expect, it } from "vitest";
import { isSafeEntryPath } from "../lib/meta-schema.ts";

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
