import { describe, expect, it } from "vitest";
import { controlVisibility } from "../../assets/app.js";
import { resolveRoute } from "../../assets/shell.js";
import { isNew, type Artifact } from "../../assets/lib.js";

describe("controlVisibility", () => {
  it.each([
    [0, 0, false, false],
    [6, 3, false, false],
    [7, 3, false, true],
    [9, 3, false, true],
    [10, 3, true, true],
    [12, 0, true, false],
  ])("%i artifacts, %i tags → search %s, tags %s", (artifacts, tags, isSearchVisible, isTagFilterVisible) => {
    expect(controlVisibility(artifacts, tags)).toEqual({ isSearchVisible, isTagFilterVisible });
  });
});

describe("resolveRoute", () => {
  const artifacts = [{ id: "country-atlas" }, { id: "historical-atlas" }] as Artifact[];

  it("finds the artifact named by the hash", () => {
    expect(resolveRoute("#historical-atlas", artifacts)?.id).toBe("historical-atlas");
  });

  it.each(["", "#", "#results", "#unknown", "#Country-Atlas"])("returns undefined for %j", (hash) => {
    expect(resolveRoute(hash, artifacts)).toBeUndefined();
  });
});

describe("isNew", () => {
  const now = new Date("2026-12-24T12:00:00Z");

  it.each([
    ["2026-12-24T11:00:00Z", true],
    ["2026-12-10T12:00:00Z", true],
    ["2026-12-10T11:59:00Z", false],
    ["2026-12-25T00:00:00Z", false],
    ["not-a-date", false],
  ])("%s → %s", (updated, expected) => {
    expect(isNew(updated, now)).toBe(expected);
  });
});
