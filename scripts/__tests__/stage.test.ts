import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { aggregate } from "../lib/aggregate.ts";
import type { AggregateWarning } from "../lib/types.ts";
import { ARTIFACTS_FILE, readArtifacts, SITE_DIR, stageSite } from "../lib/stage.ts";
import { makeRoot, validMeta, writeArtifactDir } from "./fixtures.ts";

let root: string;

async function writeHubFiles(): Promise<void> {
  await writeFile(join(root, "index.html"), "<!doctype html><body></body>");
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
    await stageSite(root, siteDir, await readArtifacts(root));
    const staged = (await readdir(siteDir)).sort();
    expect(staged).toEqual([".nojekyll", "artifacts.json", "assets", "good", "index.html"]);
  });

  describe("report script injection", () => {
    const config = { endpoint: "https://w.example/reports", siteKey: "0xKEY" };
    const PAGE = "<body><p>x</p></body>";

    async function stageGood(
      files: Record<string, string | Uint8Array>,
      entry?: string,
    ): Promise<{ siteDir: string; warnings: AggregateWarning[] }> {
      await writeArtifactDir(root, "good", validMeta("good", entry ? { entry } : {}));
      for (const [name, content] of Object.entries(files)) await writeFile(join(root, "good", name), content);
      await writeFile(join(root, ARTIFACTS_FILE), JSON.stringify(await aggregate(root, new Date())));
      const siteDir = join(root, SITE_DIR);
      const warnings = await stageSite(root, siteDir, await readArtifacts(root), config);
      return { siteDir, warnings };
    }

    it("injects only the entry page of the staged copy", async () => {
      const { siteDir, warnings } = await stageGood({ "main.html": PAGE, "other.html": PAGE }, "main.html");
      expect(await readFile(join(siteDir, "good", "main.html"), "utf8")).toContain('data-artifact-id="good"');
      expect(await readFile(join(siteDir, "good", "other.html"), "utf8")).toBe(PAGE);
      expect(await readFile(join(root, "good", "main.html"), "utf8")).toBe(PAGE);
      expect(warnings).toEqual([]);
    });

    it("stages unchanged and warns without </body>", async () => {
      const { siteDir, warnings } = await stageGood({ "index.html": "<p>x</p>" });
      expect(warnings).toEqual([{ dir: "good", reason: "report form not added: no </body> tag" }]);
      expect(await readFile(join(siteDir, "good", "index.html"), "utf8")).toBe("<p>x</p>");
    });

    it("stages a page that is not UTF-8 byte for byte and warns", async () => {
      const shalomInWindows1255 = [0xf9, 0xec, 0xe5, 0xed];
      const bytes = Buffer.concat([Buffer.from("<body>"), Buffer.from(shalomInWindows1255), Buffer.from("</body>")]);
      const { siteDir, warnings } = await stageGood({ "index.html": bytes });
      expect((await readFile(join(siteDir, "good", "index.html"))).equals(bytes)).toBe(true);
      expect(warnings).toHaveLength(1);
      expect(warnings[0]?.reason).toContain("report form not added");
    });

    it("keeps a byte order mark and still injects", async () => {
      const { siteDir, warnings } = await stageGood({ "index.html": `\uFEFF${PAGE}` });
      const staged = await readFile(join(siteDir, "good", "index.html"));
      expect([...staged.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
      expect(staged.toString("utf8")).toContain('data-artifact-id="good"');
      expect(warnings).toEqual([]);
    });

    it("warns for an artifact whose entry is a directory and still injects the others", async () => {
      await writeArtifactDir(root, "good", validMeta("good"));
      await writeFile(join(root, "good", "index.html"), PAGE);
      await writeArtifactDir(root, "bad", validMeta("bad", { entry: "pages" }));
      await mkdir(join(root, "bad", "pages"));
      await writeFile(join(root, ARTIFACTS_FILE), JSON.stringify(await aggregate(root, new Date())));
      const siteDir = join(root, SITE_DIR);
      const warnings = await stageSite(root, siteDir, await readArtifacts(root), config);
      expect(await readFile(join(siteDir, "good", "index.html"), "utf8")).toContain('data-artifact-id="good"');
      expect(warnings).toHaveLength(1);
      expect(warnings[0]?.dir).toBe("bad");
      expect(warnings[0]?.reason).toContain("report form not added");
    });

    it("adds the form to the staged hub page", async () => {
      await writeFile(join(root, "index.html"), PAGE);
      const { siteDir, warnings } = await stageGood({ "index.html": PAGE });
      expect(await readFile(join(siteDir, "index.html"), "utf8")).toContain('data-artifact-id="hub"');
      expect(await readFile(join(root, "index.html"), "utf8")).toBe(PAGE);
      expect(warnings).toEqual([]);
    });

    it("does not inject without config", async () => {
      await writeArtifactDir(root, "good", validMeta("good"));
      await writeFile(join(root, "good", "index.html"), PAGE);
      await writeFile(join(root, ARTIFACTS_FILE), JSON.stringify(await aggregate(root, new Date())));
      const siteDir = join(root, SITE_DIR);
      const warnings = await stageSite(root, siteDir, await readArtifacts(root));
      expect(await readFile(join(siteDir, "good", "index.html"), "utf8")).toBe(PAGE);
      expect(warnings).toEqual([]);
    });
  });
});
