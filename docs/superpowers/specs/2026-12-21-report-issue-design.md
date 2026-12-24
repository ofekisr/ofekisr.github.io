# Report a problem: design

Status: approved 2026-12-21

## Intent

Let any visitor report a bug, incorrect data, missing data or an improvement idea from any artifact.
Each report becomes a public issue in `ofekisr/ofekisr.github.io`.

The behavior is shared: defined once in the hub, applied to every artifact.

| | |
|---|---|
| **Goals** | No GitHub account needed; no edits in the private repos; new artifacts get it automatically |
| **Non-goals** | Email replies to reporters, file uploads, an admin screen, routing issues to private repos |
| **Must never happen** | GitHub token reaches the browser; a broken form breaks an artifact; a private repo name appears in an issue |

## Approaches

| Approach | Trade-off | |
|---|---|---|
| **Cloudflare Worker calls the GitHub API** | One small function to deploy; token stays private; built-in bot check | **Picked** |
| Google Apps Script calls the GitHub API | No Cloudflare account; hard to test, no bot check | Rejected |
| Prefilled GitHub issue link | No backend; visitors need a GitHub account | Rejected |

## Flow

```mermaid
flowchart LR
  S[stage.ts at deploy] -->|adds script tag| P[Artifact page]
  P -->|form + Turnstile token| W[Cloudflare Worker]
  W -->|create issue, private token| G[GitHub issue]
```

## Decided by Ofek

- Anyone can report, without a GitHub account.
- Issues open from Ofek's account.
- The backend is a Cloudflare Worker.
- "הצעה לשיפור" is one of the report types.

Everything below is a proposal, accepted by approving this document.

## 1. Shared injection (hub)

- `scripts/lib/stage.ts` adds `<script type="module" src="/assets/report.js" data-artifact-id="<id>">` before the last `</body>` of each artifact's `entry` page.
- Only `_site/` is changed. The committed `<id>/` folders stay exactly as published.
- An entry page is deployed unchanged, with a warning annotation, when it has no `</body>`, has anything but whitespace, comments or `</html>` after the last one, or is not valid UTF-8.
- Secondary pages, such as `country-atlas/country-atlas.html`, do not get the form.

This is also the place for future shared behavior.

## 2. Form (`assets/report.js`)

| Type | Label |
|---|---|
| תקלה | `bug` |
| מידע שגוי | `incorrect-data` |
| מידע חסר | `missing-data` |
| הצעה לשיפור | `enhancement` |

- **Fields:** type (required), פרטים (required, 10–2000 characters), מקור / קישור (optional, up to 500).
- **Attached automatically:** artifact id and current page URL. `#hash` is kept, because `country-atlas` uses it, unless the address is over 2000 characters. The query string is always dropped, because tracking parameters would be published.
- **Notice:** "הדיווח יפורסם בפומבי. אין לכלול פרטים אישיים."
- **Language:** Hebrew or English, from the page's `lang`.
- **Placement:** in the hub, a button at the top of the home page and in the bar above an open artifact. On an artifact opened directly, a tab on the left edge, 216px from the top, below `historical-atlas`'s zoom buttons. The bottom is taken: `country-atlas` has bottom bars and `political-timeline` has a floating button and a bottom sheet.
- **Isolation:** Shadow DOM, so artifact and form styles cannot affect each other. Native `<dialog>` for focus and Escape handling.
- **Frames:** the form never appears inside a frame. When the hub frames an artifact, the hub's bar button opens the hub's form, which reports the framed page.
- **Turnstile** loads only when the form is opened.
- **Success:** closes the form and shows a message at the top of the page for 10 seconds, with a link to the new issue. It stays while hovered or focused.
- **Failure:** keeps the visitor's text and offers a retry.

## 3. Worker (`worker/`)

One endpoint, `POST /reports`, in TypeScript with Zod. In order:

1. Accept only the origin `https://ofekisr.github.io`, and limit requests per IP.
2. Validate the body with Zod. The page URL must be under `https://ofekisr.github.io/<id>/`.
3. Verify the Turnstile token with Cloudflare.
4. Look up the id in the live `artifacts.json`; reject unknown ids. Title and version come from there, not from the browser.
5. Apply a limit shared by all visitors, 10 reports per 60 seconds. It comes this late so that junk requests cannot use it up.
6. Create the issue and return its URL.

| Failure | Response |
|---|---|
| Invalid input or unknown artifact | 400 |
| Wrong origin or failed bot check | 403 |
| Too many requests | 429 |
| GitHub or `artifacts.json` unavailable | 502 |

Logs record the outcome, the artifact id once the request was read, the status of a failed upstream call, and Cloudflare's error codes when the bot check fails. They never hold the report text or IP.

### Issue format

- **Title:** `[<id>] <type>: <first 60 characters of details>`, with line breaks and tabs turned into spaces
- **Labels:** the type label, the artifact id and `visitor-report`
- **Body:** "Submitted by a visitor through the site", then details, source, page link and version
- **Safety:** visitor text goes in a code block that it cannot close, so mentions, images, HTML and issue references stay inert. Control characters are removed, except line breaks and tabs, so pasted columns stay apart

## 4. Repo changes this requires

- Add `worker` to the reserved artifact ids, so no artifact can overwrite it.
- Keep `worker/` out of `_site/`. `HUB_FILES` is an allowlist, so this already holds.
- Add a README section: how shared behavior works, plus Worker setup and token renewal.

## 5. Setup only Ofek can do

1. Create a Cloudflare account, or use an existing one.
2. Create a Turnstile widget for `ofekisr.github.io`.
3. Create a fine-grained GitHub token: this repo only, **Issues: read and write**, with an expiry date. Do not reuse `PAGES_TOKEN`.
4. Store the GitHub token and the Turnstile secret as Worker secrets.
5. In GitHub notification settings, enable "Include your own updates".

## Testing

- **Unit:** injection (normal page, missing `</body>`, idempotence), validation, issue formatting with hostile text, each failure response.
- **Browser:** all 3 artifacts on desktop and mobile, in light and dark, by keyboard, and inside the hover preview.
- **End to end:** one real report from the live site, then close the issue.

## Rollout

Deploy the Worker first, then the hub change. No artifact needs republishing to turn the feature off:

- **Hide the form:** delete the variables `REPORT_ENDPOINT` and `TURNSTILE_SITE_KEY`, then re-run "Deploy hub". The endpoint stays open to direct requests.
- **Stop all posting now:** revoke the GitHub token, or run `pnpm exec wrangler delete` in `worker/`.

## Left to the builder

Visual details of the tab and dialog, exact rate limit, module layout inside `worker/`, and how missing labels get created.
