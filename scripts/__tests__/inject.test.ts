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

  it("does not inject twice", () => {
    const once = `<body>${TAG}</body>`;
    expect(injectReportScript(once, "atlas", config)).toEqual({ ok: true, value: once });
  });
});
