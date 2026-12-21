import { describe, expect, it } from "vitest";
import { injectReportScript } from "../lib/inject.ts";

const config = { endpoint: "https://w.example/reports", siteKey: "0xKEY" };
const TAG =
  '<script type="module" src="/assets/report.js" data-artifact-id="atlas" data-endpoint="https://w.example/reports" data-site-key="0xKEY"></script>';

describe("injectReportScript", () => {
  it("inserts before the last </body>", () => {
    const html = "<body><script>const s = '</body>';</script><p>x</p></BODY></html>";
    expect(injectReportScript(html, "atlas", config)).toEqual({
      ok: true,
      value: `<body><script>const s = '</body>';</script><p>x</p>${TAG}</BODY></html>`,
    });
  });

  it("fails without </body>", () => {
    expect(injectReportScript("<p>x</p>", "atlas", config)).toEqual({ ok: false, reason: "no </body> tag" });
  });

  it.each([
    ["nothing", ""],
    ["</html> and whitespace", "\n</HTML>\n\t"],
    ["comments around </html>", "<!-- build 7 -->\n</html>\n<!--\nmulti\nline\n-->"],
  ])("accepts a last </body> followed by %s", (_name, tail) => {
    expect(injectReportScript(`<body></body>${tail}`, "atlas", config)).toEqual({
      ok: true,
      value: `<body>${TAG}</body>${tail}`,
    });
  });

  it.each([
    ["inline JavaScript", "<body><script>const s = '</body></html>';</script><p>x</p>"],
    ["an element", "<body></body><p>x</p></html>"],
    ["a comment that never closes", "<body></body><!-- x"],
  ])("fails when the last </body> is followed by %s", (_name, html) => {
    expect(injectReportScript(html, "atlas", config)).toEqual({
      ok: false,
      reason: "content after the last </body> tag",
    });
  });

  it("stays fast on a large page with many unclosed comments", () => {
    const html = `<body></body>${"<!-- ".repeat(1_000_000)}`;
    const start = performance.now();
    expect(injectReportScript(html, "atlas", config).ok).toBe(false);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("does not inject twice", () => {
    const once = `<body>${TAG}</body>`;
    expect(injectReportScript(once, "atlas", config)).toEqual({ ok: true, value: once });
  });
});
