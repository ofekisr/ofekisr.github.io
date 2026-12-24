import { describe, expect, it } from "vitest";
import { isOpenedDirectly, reportTarget } from "../../assets/report/target.js";

const HUB_HREF = "https://hub.example/#atlas";

describe("isOpenedDirectly", () => {
  it("accepts a top-level page", () => {
    const page: { top: unknown } = { top: null };
    page.top = page;
    expect(isOpenedDirectly(page)).toBe(true);
  });

  it.each([["framed", {}], ["detached", null]])("rejects a %s page", (_name, top) => {
    expect(isOpenedDirectly({ top })).toBe(false);
  });
});

describe("reportTarget", () => {
  const page = { artifactId: "hub", href: HUB_HREF };

  it("reports the page itself when no artifact is framed", () => {
    expect(reportTarget(page, undefined)).toEqual(page);
  });

  it.each([
    "https://hub.example/atlas/index.html#a=1",
    "https://hub.example/atlas/second.html",
  ])("reports the framed artifact page %s", (href) => {
    expect(reportTarget(page, href)).toEqual({ artifactId: "atlas", href });
  });

  it.each(["about:blank", "https://other.example/atlas/", "https://hub.example/"])("falls back to the page for %s", (href) => {
    expect(reportTarget(page, href)).toEqual(page);
  });
});
