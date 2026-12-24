import { describe, expect, it } from "vitest";
import { isShownBySite } from "../../assets/report/frame.js";

const SITE = "https://hub.example";
const pageAt = (origin: string) => ({ location: { origin } });
const blockedPage = {
  get location(): { origin: string } {
    throw new DOMException("Blocked a frame", "SecurityError");
  },
};

describe("isShownBySite", () => {
  it("accepts a page opened directly", () => {
    const page = pageAt(SITE);
    expect(isShownBySite({ ...page, top: page })).toBe(true);
  });

  it("accepts a page framed by the hub", () => {
    expect(isShownBySite({ ...pageAt(SITE), top: pageAt(SITE) })).toBe(true);
  });

  it.each([
    ["another site", blockedPage],
    ["a page with another origin", pageAt("https://other.example")],
    ["no reachable top window", null],
  ])("rejects a page framed by %s", (_name, top) => {
    expect(isShownBySite({ ...pageAt(SITE), top })).toBe(false);
  });
});
