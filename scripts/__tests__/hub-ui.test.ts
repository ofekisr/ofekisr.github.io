import { describe, expect, it } from "vitest";
import { controlVisibility } from "../../assets/app.js";
import { PREVIEW_SIZE, placePreview } from "../../assets/preview.js";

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

describe("placePreview", () => {
  const viewport = { width: 1200, height: 800 };
  const card = { left: 400, width: 300, height: 180 };

  it("centers above the card when there is room", () => {
    const { top, left } = placePreview({ ...card, top: 400 }, viewport);
    expect(top).toBe(400 - 8 - PREVIEW_SIZE.height);
    expect(left).toBe(400 + 150 - PREVIEW_SIZE.width / 2);
  });

  it("flips below the card near the top of the viewport", () => {
    expect(placePreview({ ...card, top: 50 }, viewport).top).toBe(50 + 180 + 8);
  });

  it("stays inside the viewport at the edges", () => {
    const { left } = placePreview({ ...card, top: 400, left: viewport.width - 100, width: 90 }, viewport);
    expect(left).toBe(viewport.width - PREVIEW_SIZE.width - 8);
    expect(placePreview({ ...card, top: 400, left: 0, width: 50 }, viewport).left).toBe(8);
  });
});
