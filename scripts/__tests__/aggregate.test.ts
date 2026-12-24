import { rm } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { aggregate } from "../lib/aggregate.ts";
import { makeRoot, validMeta, writeArtifactDir } from "./fixtures.ts";

const NOW = new Date("2026-12-20T10:00:00Z");

let root: string;

beforeEach(async () => {
  root = await makeRoot();
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("aggregate: valid meta", () => {
  it("includes the artifact and applies the default entry", async () => {
    await writeArtifactDir(root, "atlas-israel", validMeta("atlas-israel"));
    const output = await aggregate(root, NOW);
    expect(output.warnings).toEqual([]);
    expect(output.artifacts).toHaveLength(1);
    expect(output.artifacts[0]).toMatchObject({ id: "atlas-israel", entry: "index.html" });
  });

  it("accepts a custom entry that exists", async () => {
    await writeArtifactDir(root, "model-a", validMeta("model-a", { entry: "main.html" }), ["main.html"]);
    const output = await aggregate(root, NOW);
    expect(output.artifacts[0]?.entry).toBe("main.html");
  });

  it("dedupes tags and strips unknown fields", async () => {
    await writeArtifactDir(root, "model-a", validMeta("model-a", { tags: ["a", "a", "b"], extra: true }));
    const [artifact] = (await aggregate(root, NOW)).artifacts;
    expect(artifact?.tags).toEqual(["a", "b"]);
    expect(artifact).not.toHaveProperty("extra");
  });

  it("sorts by updated desc, mixing dates and datetimes", async () => {
    await writeArtifactDir(root, "old", validMeta("old", { updated: "2026-01-01" }));
    await writeArtifactDir(root, "newest", validMeta("newest", { updated: "2026-12-10T08:00:00+02:00" }));
    await writeArtifactDir(root, "middle", validMeta("middle", { updated: "2026-12-10" }));
    const ids = (await aggregate(root, NOW)).artifacts.map((artifact) => artifact.id);
    expect(ids).toEqual(["newest", "middle", "old"]);
  });
});

describe("aggregate: invalid meta", () => {
  it.each([
    ["bad lang", validMeta("x-a", { lang: "fr" }), "x-a"],
    ["bad version", validMeta("x-b", { version: "latest" }), "x-b"],
    ["bad date", validMeta("x-c", { updated: "20-12-26" }), "x-c"],
    ["missing title", validMeta("x-d", { title: undefined }), "x-d"],
    ["non-kebab tag", validMeta("x-e", { tags: ["Not Kebab"] }), "x-e"],
  ])("skips %s with a warning", async (_label, meta, dir) => {
    await writeArtifactDir(root, dir, meta);
    const output = await aggregate(root, NOW);
    expect(output.artifacts).toEqual([]);
    expect(output.warnings).toEqual([{ dir, reason: expect.stringContaining("invalid meta.json") }]);
  });

  it("warns on missing meta.json", async () => {
    await writeArtifactDir(root, "no-meta", null);
    const { warnings } = await aggregate(root, NOW);
    expect(warnings).toEqual([{ dir: "no-meta", reason: "missing meta.json" }]);
  });

  it("warns on malformed JSON", async () => {
    await writeArtifactDir(root, "broken", "{ not json");
    const { warnings } = await aggregate(root, NOW);
    expect(warnings).toEqual([{ dir: "broken", reason: "meta.json is not valid JSON" }]);
  });

  it("warns when the entry file does not exist", async () => {
    await writeArtifactDir(root, "model-a", validMeta("model-a", { entry: "app.html" }));
    const { warnings } = await aggregate(root, NOW);
    expect(warnings).toEqual([{ dir: "model-a", reason: "entry not found: app.html" }]);
  });

  it("rejects an entry that escapes into a sibling artifact", async () => {
    await writeArtifactDir(root, "victim", validMeta("victim"));
    await writeArtifactDir(root, "escaper", validMeta("escaper", { entry: "../victim/index.html" }));
    const { warnings } = await aggregate(root, NOW);
    expect(warnings).toEqual([{ dir: "escaper", reason: expect.stringContaining("entry must be a relative path") }]);
  });

  it("keeps valid artifacts when a sibling is invalid", async () => {
    await writeArtifactDir(root, "good", validMeta("good"));
    await writeArtifactDir(root, "bad", validMeta("bad", { lang: "fr" }));
    const output = await aggregate(root, NOW);
    expect(output.artifacts.map((artifact) => artifact.id)).toEqual(["good"]);
    expect(output.warnings.map((warning) => warning.dir)).toEqual(["bad"]);
  });
});

describe("aggregate: id/folder mismatch", () => {
  it("skips the artifact with a warning", async () => {
    await writeArtifactDir(root, "folder-name", validMeta("other-id"));
    const output = await aggregate(root, NOW);
    expect(output.artifacts).toEqual([]);
    expect(output.warnings).toEqual([
      { dir: "folder-name", reason: 'id "other-id" does not match folder "folder-name"' },
    ]);
  });
});

describe("aggregate: reserved dirs", () => {
  it.each(["scripts", "assets", "docs", "node_modules", "_site", "worker", ".github", ".obsidian"])(
    "ignores %s silently",
    async (dir) => {
      await writeArtifactDir(root, dir, validMeta(dir));
      const output = await aggregate(root, NOW);
      expect(output).toMatchObject({ artifacts: [], warnings: [] });
    },
  );
});

describe("aggregate: empty repo", () => {
  it("returns empty lists and a generatedAt timestamp", async () => {
    const output = await aggregate(root, NOW);
    expect(output).toEqual({ generatedAt: "2026-12-20T10:00:00.000Z", artifacts: [], warnings: [] });
  });
});

describe("aggregate: highlights and preview", () => {
  it("keeps trimmed highlights and an existing preview image", async () => {
    const meta = validMeta("atlas", { highlights: [" one ", "two"], preview: "preview.webp" });
    await writeArtifactDir(root, "atlas", meta, ["index.html", "preview.webp"]);
    const [artifact] = (await aggregate(root, NOW)).artifacts;
    expect(artifact).toMatchObject({ highlights: ["one", "two"], preview: "preview.webp" });
  });

  it.each([
    ["too many highlights", { highlights: ["a", "b", "c", "d", "e"] }],
    ["empty highlights", { highlights: [] }],
    ["over-long highlight", { highlights: ["x".repeat(81)] }],
    ["non-image preview", { preview: "index.html" }],
    ["escaping preview", { preview: "../other/preview.webp" }],
  ])("skips %s with a warning", async (_label, overrides) => {
    await writeArtifactDir(root, "atlas", validMeta("atlas", overrides));
    const output = await aggregate(root, NOW);
    expect(output.artifacts).toEqual([]);
    expect(output.warnings[0]?.reason).toContain("invalid meta.json");
  });

  it("skips an artifact whose preview file is missing", async () => {
    await writeArtifactDir(root, "atlas", validMeta("atlas", { preview: "preview.webp" }));
    expect((await aggregate(root, NOW)).warnings).toEqual([{ dir: "atlas", reason: "preview not found: preview.webp" }]);
  });
});
