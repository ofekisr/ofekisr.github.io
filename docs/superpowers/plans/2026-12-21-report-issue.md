# Report a Problem Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Any visitor can report a problem or idea from any artifact, and it becomes a labeled public GitHub issue.

**Architecture:** The hub's stage step adds one script tag to each artifact's entry page in `_site/`. The script shows a form and posts to a Cloudflare Worker. The Worker checks the report and creates the issue with a private token.

**Tech Stack:** TypeScript, Zod 4, Vitest 5, browser JS with JSDoc types (as in `assets/app.js`), Cloudflare Workers, Turnstile, GitHub REST API.

**Spec:** [`docs/superpowers/specs/2026-12-21-report-issue-design.md`](../specs/2026-12-21-report-issue-design.md)

## Global Constraints

- The GitHub token exists only as a Worker secret: never in the repo, the browser or logs.
- A problem with the form must never stop an artifact from deploying or working.
- Never edit files inside the committed `<id>/` folders.
- Logs contain outcome and artifact id only, never report text or IP.
- No `any`; functions up to 20 lines; no comments unless the "why" is not obvious; named constants.
- Report types, which are also the label names: `bug`, `incorrect-data`, `missing-data`, `enhancement`.
- Details: 10–2000 characters after trimming. Source: optional, up to 500. Page URL: up to 2000.
- Public notice, verbatim: `הדיווח יפורסם בפומבי. אין לכלול פרטים אישיים.`
- Hub origin: `https://ofekisr.github.io`. Repo: `ofekisr/ofekisr.github.io`.
- Work on the branch `feat/report-issue`. **Ofek creates the branch and does every push**; pushing `main` deploys the site.

## Review Focus

1. **Typing in the form triggers artifact shortcuts.** Shadow DOM hides the real input from page-level key handlers. Keys typed in the form must stay in the form (Task 5).
2. **Retry after a failure.** Turnstile tokens work once and expire after 5 minutes. A retry must use a fresh token and keep the text (Task 5).
3. **Very long `#hash`.** `country-atlas` keeps state in the hash. A URL over 2000 characters must drop the hash, not reject the report (Task 4).
4. **Hostile or odd text.** Backtick runs, bidi overrides and emoji at the cut point must not break the issue (Task 2).
5. **Missing or malformed settings.** The site must deploy without the form, with a warning (Task 1).

## File Map

| File | Responsibility |
|---|---|
| `scripts/lib/report-config.ts` | Read the endpoint and site key from the environment |
| `scripts/lib/inject.ts` | Add the script tag to HTML |
| `scripts/lib/stage.ts`, `scripts/stage.ts` | Apply injection while staging |
| `worker/src/schema.ts` | Report contract |
| `worker/src/issue.ts` | Report → issue title, body, labels |
| `worker/src/upstream.ts` | Calls to Turnstile, `artifacts.json`, GitHub |
| `worker/src/index.ts` | Request handling and responses |
| `assets/report/strings.js` | Hebrew and English copy |
| `assets/report/payload.js` | Form values → request body |
| `assets/report/api.js` | Turnstile loading and sending |
| `assets/report/view.js` | Tab, dialog, styles |
| `assets/report.js` | Entry point |

---

### Task 1: Inject the script at deploy

**Files:**
- Create: `scripts/lib/report-config.ts`, `scripts/lib/inject.ts`
- Modify: `scripts/lib/stage.ts`, `scripts/stage.ts`, `scripts/lib/scan.ts:3`, `.github/workflows/pages.yml` (stage step)
- Test: `scripts/__tests__/inject.test.ts`, `scripts/__tests__/report-config.test.ts`, `scripts/__tests__/stage.test.ts`, `scripts/__tests__/aggregate.test.ts`

**Interfaces:**
- Produces:
  - `interface ReportConfig { endpoint: string; siteKey: string }`
  - `readReportConfig(env: NodeJS.ProcessEnv): { config?: ReportConfig; warning?: string }`
  - `injectReportScript(html: string, artifactId: string, config: ReportConfig): Result<string>` (`Result` from `types.ts`)
  - `readArtifacts(root: string): Promise<ArtifactMeta[]>`, replacing `readArtifactIds`
  - `stageSite(root: string, siteDir: string, artifacts: readonly ArtifactMeta[], config?: ReportConfig): Promise<AggregateWarning[]>`
  - Tag read by Task 5: `<script type="module" src="/assets/report.js" data-artifact-id="…" data-endpoint="…" data-site-key="…"></script>`

- [ ] **Step 1: Write failing config tests**

| Environment | Result |
|---|---|
| neither variable set, or both empty | `{}` |
| `REPORT_ENDPOINT=https://w.example/reports`, `TURNSTILE_SITE_KEY=0xKEY_a-1` | `{ config: { endpoint, siteKey } }` |
| `REPORT_ENDPOINT=http://localhost:8787/reports` with a key | config returned |
| only one set; `REPORT_ENDPOINT=http://w.example`; key containing `"` | `config` undefined, `warning` contains the variable name |

Rules: endpoint is `https:`, or `http:` on `localhost`. Site key matches `/^[\w-]+$/`.

- [ ] **Step 2: Write failing injection tests**

```ts
const config = { endpoint: "https://w.example/reports", siteKey: "0xKEY" };
const TAG = '<script type="module" src="/assets/report.js" data-artifact-id="atlas" data-endpoint="https://w.example/reports" data-site-key="0xKEY"></script>';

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
```

- [ ] **Step 3: Write failing stage and reserved-folder tests**

Update the existing stage test to the new signature, then add:
- `"injects only the entry page of the staged copy"`: entry `main.html` plus `other.html`, both with `</body>`. Staged `main.html` contains `data-artifact-id="good"`; staged `other.html` and the source `main.html` are unchanged.
- `"stages unchanged and warns without </body>"`: returns `[{ dir: "good", reason: "report form not added: no </body> tag" }]` and staged bytes equal the source.
- `"does not inject without config"`: staged bytes equal the source, warnings `[]`.
- Add `"worker"` to the `it.each` list in `aggregate: reserved dirs`.

- [ ] **Step 4: Run `npm test`.** Expected: FAIL, missing modules and `worker` not ignored.

- [ ] **Step 5: Implement**

Use the signatures above. Add `"worker"` to `RESERVED_DIRS`. `scripts/stage.ts` passes `readReportConfig(process.env)` and prints each warning as `::warning title=report form::<dir>: <reason>`. In `pages.yml`, give the stage step:

```yaml
      - run: npm run stage
        env:
          REPORT_ENDPOINT: ${{ vars.REPORT_ENDPOINT }}
          TURNSTILE_SITE_KEY: ${{ vars.TURNSTILE_SITE_KEY }}
```

- [ ] **Step 6: Verify.** `npm test` passes. Then `npm run aggregate && REPORT_ENDPOINT=http://localhost:8787/reports TURNSTILE_SITE_KEY=1x00000000000000000000AA npm run stage && grep -c 'data-artifact-id' _site/*/index.html` prints `1` for all 3 artifacts, and `git status` shows no changes in artifact folders.

- [ ] **Step 7: Commit** `feat(hub): inject shared report script at deploy`

---

### Task 2: Worker contract and issue format

**Files:**
- Create: `worker/package.json`, `worker/package-lock.json`, `worker/tsconfig.json`, `worker/src/schema.ts`, `worker/src/issue.ts`
- Test: `worker/test/schema.test.ts`, `worker/test/issue.test.ts`

**Interfaces:**
- Produces:
  - `REPORT_TYPES = ["bug", "incorrect-data", "missing-data", "enhancement"] as const`
  - `createReportSchema(hubOrigin: string)`, parsing to `Report = { artifactId: string; type: ReportType; details: string; source?: string; pageUrl: string; turnstileToken: string }`
  - `interface CatalogArtifact { id: string; title: string; version: string }`
  - `interface IssueDraft { title: string; body: string; labels: string[] }`
  - `toInertBlock(text: string): string`
  - `buildIssue(report: Report, artifact: CatalogArtifact): IssueDraft`

- [ ] **Step 1: Scaffold `worker/`**

Private ESM package. Dependency `zod`; dev dependencies `wrangler`, `@cloudflare/workers-types`, `vitest`, `typescript`. Scripts: `"test": "tsc --noEmit && vitest run"`, `"dev": "wrangler dev"`, `"deploy": "wrangler deploy"`. Same strict compiler options as the root, with `types: ["@cloudflare/workers-types"]`.

- [ ] **Step 2: Write failing schema tests**

With hub origin `https://ofekisr.github.io` and `artifactId: "country-atlas"`:
- Accepts details of exactly 10 and 2000 characters, `source` missing, and `pageUrl` `https://ofekisr.github.io/country-atlas/index.html#a=1`.
- Trims details and source; an empty source becomes `undefined`.
- Rejects: 9 characters; 2001; 20 spaces; a 501-character source; type `spam`; id `../x`; an empty token; a page URL over 2000 characters.
- Rejects page URLs `https://evil.example/country-atlas/`, `https://ofekisr.github.io/other/`, `https://ofekisr.github.io/country-atlas/../other/` and `https://ofekisr.github.io/country-atlas-old/`.

Compare the parsed URL's `origin` and `pathname`, not the raw string.

- [ ] **Step 3: Write failing issue tests**

```ts
const artifact = { id: "country-atlas", title: "בניית מדינה", version: "4.11.0" };
const report: Report = {
  artifactId: "country-atlas", type: "incorrect-data", details: "השנה שגויה @octocat #1",
  source: "https://example.com", pageUrl: "https://ofekisr.github.io/country-atlas/#a=1", turnstileToken: "t",
};

it("formats the issue", () => {
  const issue = buildIssue(report, artifact);
  expect(issue.title).toBe("[country-atlas] מידע שגוי: השנה שגויה @octocat #1");
  expect(issue.labels).toEqual(["incorrect-data", "country-atlas", "visitor-report"]);
  expect(issue.body).toBe([
    "Submitted by a visitor through the site.",
    "**Details**", "```text\nהשנה שגויה @octocat #1\n```",
    "**Source**", "```text\nhttps://example.com\n```",
    "**Page:** <https://ofekisr.github.io/country-atlas/#a=1>",
    "**Artifact:** בניית מדינה (4.11.0)",
  ].join("\n\n"));
});
it("uses a fence longer than any backtick run in the text", () => {
  expect(toInertBlock("a ```` b")).toBe("`````text\na ```` b\n`````");
});
```

Also assert:
- Without a source, the body has no `**Source**`.
- The title uses the first 60 code points of details, with line breaks turned into spaces; 59 letters followed by `😀x` ends in a whole `😀`.
- Control characters except `\n`, and bidi controls `U+202A–U+202E` and `U+2066–U+2069`, are removed from title and body.
- Hebrew type names in titles: `תקלה`, `מידע שגוי`, `מידע חסר`, `הצעה לשיפור`.

- [ ] **Step 4: Run `cd worker && npm test`.** Expected: FAIL, missing modules.

- [ ] **Step 5: Implement `schema.ts` and `issue.ts`, except `toInertBlock`**

- [ ] **Step 6: Ofek writes `toInertBlock`** (5–8 lines, Learn by Doing)

Leave one `TODO(human)` in `issue.ts` and ask. Rule: the fence is one backtick longer than the longest backtick run in the text, and at least 3. If Ofek passes, the implementer writes it.

- [ ] **Step 7: Run `cd worker && npm test`.** Expected: PASS.

- [ ] **Step 8: Commit** `feat(worker): add report contract and issue format`

---

### Task 3: Worker endpoint

**Files:**
- Create: `worker/src/upstream.ts`, `worker/src/index.ts`, `worker/wrangler.jsonc`, `worker/.dev.vars.example`, `.github/workflows/worker.yml`
- Modify: `.gitignore` (`.dev.vars`, `.wrangler/`), `.github/dependabot.yml` (npm in `/worker`)
- Test: `worker/test/index.test.ts`

**Interfaces:**
- Consumes: everything Task 2 produces
- Produces:
  - `interface Env { HUB_ORIGIN: string; GITHUB_REPO: string; GITHUB_TOKEN: string; TURNSTILE_SECRET: string; REPORT_LIMITER: RateLimit }`
  - `handleRequest(request: Request, env: Env, fetcher: typeof fetch): Promise<Response>`
  - `verifyTurnstile(token: string, ip: string, env: Env, fetcher: typeof fetch): Promise<boolean>`
  - `findArtifact(id: string, env: Env, fetcher: typeof fetch): Promise<CatalogArtifact | undefined>`
  - `createIssue(draft: IssueDraft, artifactId: string, env: Env, fetcher: typeof fetch): Promise<string>`, returning the issue URL
  - HTTP: `POST /reports` with JSON `Report` → `201 { "url": string }` or `{ "error": code }`

- [ ] **Step 1: Write failing endpoint tests** with a fake `fetcher` keyed by URL and a fake limiter

| Test | Status | `error` |
|---|---|---|
| valid report | 201, `url` from GitHub's `html_url` | |
| `OPTIONS /reports` from the hub origin | 204, allows `POST` and `content-type` | |
| other path / other method | 404 / 405 | `not_found` / `method_not_allowed` |
| missing or other `Origin` | 403, no CORS header | `forbidden_origin` |
| limiter returns `success: false` | 429 | `rate_limited` |
| not JSON, over 20,000 characters, or schema failure | 400 | `invalid_input` |
| Turnstile returns `success: false` | 403 | `bot_check_failed` |
| id missing from `artifacts.json` | 400 | `unknown_artifact` |
| Turnstile, catalog or GitHub returns 500 or throws | 502 | `upstream_unavailable` |

Also assert:
- Every response to the hub origin carries `Access-Control-Allow-Origin: https://ofekisr.github.io`, including errors.
- An invalid body never reaches Turnstile, and a failed bot check never reaches GitHub.
- The GitHub request has `Authorization: Bearer <token>`, `User-Agent: ofek-israel-catalog-reports`, `Accept: application/vnd.github+json` and `X-GitHub-Api-Version: 2022-11-28`.
- `createIssue` first posts the artifact id to `/repos/{repo}/labels`; a 422 (already exists) is accepted and the issue is still created.
- With `console.log` spied, no logged line contains the details text, the IP or the token.

- [ ] **Step 2: Run `cd worker && npm test`.** Expected: FAIL, missing modules.

- [ ] **Step 3: Implement**

Order: route → origin → rate limit → parse → Turnstile → catalog → GitHub. Rate-limit key: `CF-Connecting-IP`. Every upstream call uses `AbortSignal.timeout(8000)`. Parse upstream JSON with Zod. Log one JSON line per request: `{ outcome, artifactId }`, adding `upstreamStatus` on upstream errors, so an expired token shows as 401.

`wrangler.jsonc`: name `ofek-catalog-reports`, main `src/index.ts`, observability enabled, vars `HUB_ORIGIN` and `GITHUB_REPO` from Global Constraints, and:

```jsonc
"ratelimits": [{ "name": "REPORT_LIMITER", "namespace_id": "1001", "simple": { "limit": 5, "period": 60 } }]
```

`worker.yml` runs `npm ci && npm test` in `worker/` on pushes and pull requests that touch `worker/**`. It does not deploy.

- [ ] **Step 4: Verify.** `cd worker && npm test` passes, and `npx wrangler deploy --dry-run` builds.

- [ ] **Step 5: Commit** `feat(worker): create GitHub issues from visitor reports`

---

### Task 4: Form copy and payload

**Files:**
- Create: `assets/report/strings.js`, `assets/report/payload.js`
- Test: `scripts/__tests__/report-form.test.ts`

**Interfaces:**
- Consumes: the `Report` JSON shape from Task 2
- Produces:
  - `STRINGS: Record<"he" | "en", ReportStrings>` and `pickLang(lang: string): "he" | "en"`
  - `validateForm({ type, details, source }): { field: "type" | "details" | "source" } | undefined`
  - `reportablePageUrl(href: string): string`
  - `toPayload(values, context: { artifactId: string, href: string, token: string }): Report`

- [ ] **Step 1: Write failing tests**
- `pickLang`: `"he"`, `"he-IL"` and `""` → `"he"`; `"en-US"` and `"fr"` → `"en"`.
- `validateForm`: 9 characters or 20 spaces → `{ field: "details" }`; no type → `{ field: "type" }`; a 501-character source → `{ field: "source" }`; valid → `undefined`.
- `reportablePageUrl`: a URL of 2000 characters is unchanged; at 2001 the hash is dropped; if still too long, the query is dropped too.
- `toPayload`: trims text and omits an empty source.
- `STRINGS.he` and `STRINGS.en` have the same keys.

- [ ] **Step 2: Run `npm test`.** Expected: FAIL, missing modules.

- [ ] **Step 3: Implement** with this copy:

| Key | he | en |
|---|---|---|
| open | דיווח על בעיה | Report a problem |
| type | סוג הדיווח | Report type |
| bug | תקלה | Bug |
| incorrect-data | מידע שגוי | Incorrect data |
| missing-data | מידע חסר | Missing data |
| enhancement | הצעה לשיפור | Suggestion |
| details | פרטים | Details |
| source | מקור / קישור (לא חובה) | Source / link (optional) |
| notice | הדיווח יפורסם בפומבי. אין לכלול פרטים אישיים. | Your report will be public. Do not include personal details. |
| send | שליחה | Send |
| sending | שולח… | Sending… |
| close | סגירה | Close |
| success | תודה! הדיווח נשלח. | Thank you! Your report was sent. |
| viewIssue | צפייה בדיווח | View the report |
| invalidType | יש לבחור סוג דיווח. | Choose a report type. |
| invalidDetails | יש לכתוב בין 10 ל־2000 תווים. | Write between 10 and 2000 characters. |
| invalidSource | המקור ארוך מדי (עד 500 תווים). | The source is too long (up to 500 characters). |
| rateLimited | נשלחו יותר מדי דיווחים. נסו שוב בעוד דקה. | Too many reports. Try again in a minute. |
| failed | השליחה נכשלה. הטקסט נשמר, אפשר לנסות שוב. | Sending failed. Your text is still here, so you can try again. |

- [ ] **Step 4: Run `npm test`.** Expected: PASS.

- [ ] **Step 5: Commit** `feat(report): add form copy and payload`

---

### Task 5: Form UI

**Files:**
- Create: `assets/report.js`, `assets/report/view.js`, `assets/report/api.js`
- Test: `scripts/__tests__/report-form.test.ts` (API), browser checks (UI)

**Interfaces:**
- Consumes: Task 1's script tag, Task 3's HTTP responses, Task 4's functions
- Produces:
  - `sendReport(endpoint: string, payload: Report, fetcher?: typeof fetch): Promise<{ ok: true, url: string } | { ok: false, reason: "rateLimited" | "failed" }>`
  - `createBotCheck(container: HTMLElement, siteKey: string): Promise<{ getToken(): Promise<string>, reset(): void }>`
  - `mountReport(config: { artifactId: string, endpoint: string, siteKey: string }): void`

- [ ] **Step 1: Write failing `sendReport` tests**

201 → `{ ok: true, url }`. 429 → `rateLimited`. 400, 403, 502, a rejected fetch, and a 201 whose URL does not start with `https://github.com/` → `failed`.

- [ ] **Step 2: Run `npm test`.** Expected: FAIL, missing module.

- [ ] **Step 3: Implement `api.js`**

Load `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` once, on first open. Render with `size: "flexible"`. `getToken` waits for a valid token; the expired callback resets the widget. If the script fails to load, sending returns `failed`.

- [ ] **Step 4: Implement `view.js` and `report.js`**

- `report.js` finds its tag with `document.querySelector("script[data-artifact-id]")`, because `document.currentScript` is `null` in modules. It returns early when `window.self !== window.top`.
- One host element holds an open shadow root with the tab and a native `<dialog>`.
- The Turnstile container is a normal child of the host, shown inside the dialog through `<slot>`. Turnstile inside a shadow root is not documented, and this avoids depending on it.
- The host stops propagation of `keydown`, `keyup`, `keypress` and `wheel`.
- The tab is fixed at mid-height on the physical left edge, at least 44px in its touch direction, with z-index 50: above page content, below the `political-timeline` mobile sheet (60–62).
- Colors use `light-dark()`. The host copies `data-theme` from `<html>` when set, as `country-atlas` uses it.
- Errors show in an `aria-live="polite"` region, with focus moved to the invalid field. The send button is disabled while sending.
- Any failure calls `reset()` and keeps the text. Success clears the form and shows the issue link.

- [ ] **Step 5: Run `npm test`.** Expected: PASS.

- [ ] **Step 6: Check in the browser against a local Worker**

Use Turnstile test keys: site `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA`. Set `HUB_ORIGIN=http://localhost:8000` in `worker/.dev.vars` and serve `_site/` on port 8000. Leave `GITHUB_TOKEN` as a dummy value, so nothing reaches GitHub and sending ends in the failure state.

For each of the 3 artifacts, on desktop and at 375×812:
- [ ] The tab covers no control, in light and dark.
- [ ] The form opens and closes by keyboard, Escape closes it, and focus returns to the tab.
- [ ] Typing letters, arrows and space in פרטים does not move or change the artifact.
- [ ] A failed send keeps the text, and a second send uses a new token.
- [ ] The success state appears when the Worker's response is stubbed with a 201.
- [ ] The hub's hover preview shows no tab, and the console has no new errors.

- [ ] **Step 7: Commit** `feat(report): add report form to all artifacts`

---

### Task 6: Documentation and rollout

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Update the README**

Add a "Shared behavior" section: what goes in the hub and what stays in the private repo, how injection works, and how to add another shared script. Add a "Visitor reports" section: Worker setup, local development, token renewal, reading logs, turning it off. Add `worker` to the reserved ids in the `meta.json` table.

- [ ] **Step 2: Run both test suites and commit** `docs: explain shared behavior and visitor reports`

- [ ] **Step 3: Ofek sets up the accounts**
1. Create a Turnstile widget for `ofekisr.github.io`; note the site key and secret.
2. Create a fine-grained GitHub token: only `ofekisr.github.io`, **Issues: read and write**, with an expiry date and a calendar reminder.
3. In `worker/`, run `npx wrangler login` and `npx wrangler deploy`, then `npx wrangler secret put GITHUB_TOKEN` and `npx wrangler secret put TURNSTILE_SECRET`.
4. Enable "Include your own updates" in GitHub notification settings.

- [ ] **Step 4: Create the fixed labels** (with Ofek's OK): `incorrect-data`, `missing-data`, `visitor-report`

- [ ] **Step 5: Turn it on** (with Ofek's OK)

Set the repository variables `REPORT_ENDPOINT` (the Worker URL ending in `/reports`) and `TURNSTILE_SITE_KEY`. Ofek merges to `main` and pushes.

- [ ] **Step 6: Verify live**

Ofek sends one real report from each artifact. Check title, labels, body and notification email, then close the issues.

**Turning it off:** delete the `REPORT_ENDPOINT` and `TURNSTILE_SITE_KEY` variables and re-run "Deploy hub". No code change is needed.
