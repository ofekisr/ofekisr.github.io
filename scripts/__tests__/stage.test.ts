import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { aggregate } from "../lib/aggregate.ts";
import { ARTIFACTS_FILE, readArtifactIds, SITE_DIR, stageSite } from "../lib/stage.ts";
import { makeRoot, validMeta, writeArtifactDir } from "./fixtures.ts";

let root: string;

async function writeHubFiles(): Promise<void> {
  await writeFile(join(root, "index.html"), "<!doctype html>");
  await writeFile(join(root, ".nojekyll"), "");
  await writeFile(join(root, "package.json"), "{}");
  await mkdir(join(root, "assets"));
  await writeFile(join(root, "assets", "app.js"), "");
  await mkdir(join(root, "scripts"));
}

beforeEach(async () => {
  root = await makeRoot();
  await writeHubFiles();
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("stageSite", () => {
  it("copies hub files and valid artifacts only", async () => {
    await writeArtifactDir(root, "good", validMeta("good"));
    await writeArtifactDir(root, "bad", validMeta("bad", { lang: "fr" }));
    const output = await aggregate(root, new Date());
    await writeFile(join(root, ARTIFACTS_FILE), JSON.stringify(output));
    const siteDir = join(root, SITE_DIR);
    await stageSite(root, siteDir, await readArtifactIds(root));
    const staged = (await readdir(siteDir)).sort();
    expect(staged).toEqual([".nojekyll", "artifacts.json", "assets", "good", "index.html"]);
  });
});
