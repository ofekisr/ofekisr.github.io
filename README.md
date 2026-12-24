# ofekisr.github.io — artifact hub

Public hub for artifacts (HTML models, atlases, docs) built in **private** repos.
Each private repo pushes only its built output into its own top-level folder here;
this repo serves those folders plus an auto-generated index at <https://ofekisr.github.io/>.

> Nothing private lands here: only built output and hub code.

## How it works

```mermaid
flowchart LR
  P[Private repo<br/>publish.yml] -->|calls| R[publish-artifact.yml<br/>reusable, in this repo]
  R -->|build → meta.json → leak guard → schema check| X[push &lt;id&gt;/ to main]
  X -->|push trigger| D[pages.yml]
  D -->|test → aggregate → stage → deploy| S[ofekisr.github.io]
```

| Step | Where | Fails when |
|---|---|---|
| Build, write `meta.json` | private repo run | build fails |
| Leak guard | private repo run | output has `*.map` or `.env*` |
| Schema check | private repo run | `meta.json` breaks the contract, or `id` is reserved |
| Push `<id>/` | private repo run (PAT) | token expired; one retry on concurrent push |
| Aggregate + deploy | this repo | hub tests fail (last good site stays live) |

`artifacts.json` is generated at deploy time and never committed, so deploys cannot trigger themselves.

## `meta.json` contract

Written by the reusable workflow into `<id>/meta.json`. Source of truth: [`scripts/lib/meta-schema.ts`](scripts/lib/meta-schema.ts).

| Field | Type | Rule |
|---|---|---|
| `id` | string | kebab-case, equals the folder name, not `assets`/`scripts`/`docs`/`worker`/`node_modules`/`_site`/dot-name |
| `title` | string | 1–120 chars |
| `description` | string | 1–500 chars |
| `tags` | string[] | kebab-case, ≤ 10, deduplicated |
| `version` | string | `1.2`, `1.2.3`, `1.2.3-beta.1` |
| `updated` | string | ISO date `2026-12-20` or datetime with offset |
| `lang` | `he` \| `en` | card language and direction |
| `entry` | string | default `index.html`; relative path inside the folder, no `..` |
| `highlights` | string[] | optional; 1–4 card bullets, ≤ 80 chars each; replaces the description on the card |
| `preview` | string | optional; screenshot (webp/png/jpg/avif) inside the folder; the card image (16:10) |
| `kind` | string | optional; ≤ 20 chars; type badge on the card (`אטלס`, `ציר זמן`) |
| `hook` | string | optional; ≤ 120 chars; opening question shown on hover, or under the image on touch |
| `cta` | string | optional; ≤ 30 chars; card action label; default `לפתוח` / `Open` |

Invalid artifacts are skipped with a warning annotation; the rest of the site still deploys.

## Onboard a private repo

1. **Create a fine-grained PAT** — GitHub → Settings → Developer settings → Fine-grained tokens:
   - Resource owner: `ofekisr`
   - Repository access: **Only select repositories** → `ofekisr.github.io`
   - Permissions: **Contents: Read and write** (Metadata: read is added automatically)
   - Expiration: set one and add a calendar reminder
2. **Save it** in the private repo: Settings → Secrets and variables → Actions → `PAGES_TOKEN`.
3. **Copy** [`docs/publish-template.yml`](docs/publish-template.yml) to `.github/workflows/publish.yml`.
4. **Edit** the `with:` block: `id`, `title`, `description`, `tags`, `version`, `lang`, `output-dir`, `build-command`.
   Plain-HTML repos: put the files in a subfolder (e.g. `site/`) and leave `build-command` empty.
   The template's `build-command` installs pnpm from `packageManager` in the private repo's own `package.json`, so a repo that builds with pnpm must set that field. The reusable workflow does not set up pnpm for your build.
5. **Run** it (push to `main` or *Run workflow*). The card appears ~1 min after the hub deploy finishes.

### Inputs

| Input | Default | Notes |
|---|---|---|
| `output-dir` | — | subfolder with the built site; `.` is rejected so `.git` and sources never leak |
| `build-command` | empty | runs with `bash -euo pipefail` |
| `node-version` | `22` | for your build; validation always uses Node 22 |
| `entry` | `index.html` | page the card links to |
| `highlights` | `""` | card bullets, one per line |
| `preview` | `""` | screenshot path inside `output-dir` |
| `kind` | `""` | card type badge |
| `hook` | `""` | card opening question |
| `cta` | `""` | card action label |
| `hub-repository` | `ofekisr/ofekisr.github.io` | |

Commit messages in the hub are `publish(<id>): <version>` — the private repo name and SHA are never written here.

## Versioning the reusable workflow

Callers pin `@v1`. After changing `publish-artifact.yml`, re-tag from `main`:

```bash
git switch main && git pull --ff-only
git tag -f v1 main
git push --atomic origin main +v1
```

The workflow file comes from the tag, but its schema-check step checks out this repo's `main` (`scripts`, `package.json`, `pnpm-lock.yaml`, `tsconfig.json`). A change that affects both, such as the move to pnpm, must reach `main` and `v1` together; `--atomic` pushes both or neither.

Do not merge such a change with GitHub's merge button: `main` would move without `v1`. Merge it into `main` locally after the `git pull`, then tag and push as above.

Breaking input changes get `v2`. A caller can pin a full commit SHA, but that fixes only the workflow file: validation always uses this repo's `main`, so an old SHA can stop working.

## Hub setup (once)

- Settings → Pages → Source: **GitHub Actions**.
- `pages.yml` runs on every push to `main` and on demand.

## Shared behavior

Behavior every artifact needs is defined once in the hub and added at deploy. Private repos change nothing.

| Lives in the hub | Stays in the private repo |
|---|---|
| `assets/report.js` and `assets/report/`: the report form | Artifact source and build |
| `worker/`: the Worker that opens issues | `publish.yml` and `PAGES_TOKEN` |
| Injection: `scripts/lib/inject.ts`, `scripts/lib/stage.ts` | |
| Built output in `<id>/`, pushed by the private repo's workflow | |

How `pnpm run stage` injects it:

- Adds `<script type="module" src="/assets/report.js" ...>` before the last `</body>` of each artifact's `entry` page.
- Edits only the `_site/` copy. Committed `<id>/` folders are never touched.
- Adds no tag when `REPORT_ENDPOINT` and `TURNSTILE_SITE_KEY` are both unset. With only one set, or an invalid value, it adds none and warns.
- An entry page deploys unchanged, with a warning, when it has no `</body>`, has anything but whitespace, comments or `</html>` after the last one, or is not valid UTF-8.
- The hub page gets the same tag, with the reserved id `hub`.
- Other pages of an artifact get no form when opened directly.
- The tag carries the artifact id, endpoint and site key as `data-` attributes. Those are public.

Add another shared script:

1. Put it in `assets/`.
2. `buildTag` in `scripts/lib/inject.ts` builds only the report tag. Add a function for the new tag next to it, and call it from `injectIntoPage` in `scripts/lib/stage.ts`. `stageSite` skips `injectIntoPage` when the report form is off, so move that check if the new script must not depend on it.
3. Cover it in `scripts/__tests__/` and run `pnpm test`.

## Visitor reports

A form opens a public issue in this repo, without a GitHub account. It opens from:

- **The hub:** the button at the top of the home page, and the one in the bar above an open artifact. The bar button reports the framed artifact and page.
- **An artifact opened directly:** a tab on the left edge, on its entry page.

```mermaid
flowchart LR
  V[Visitor] -->|form + Turnstile token| W[Worker<br/>POST /reports]
  W -->|private token| G[GitHub issue]
```

The Worker checks, in order: origin, the limit per IP address, input, Turnstile token, the artifact id in the live `artifacts.json`, and the limit shared by all visitors.

| In the issue | Comes from |
|---|---|
| Artifact title and version | The catalog (`artifacts.json`), not the browser |
| Issue title | Artifact id, report type and a cleaned excerpt of the visitor's text |
| Details and source | The visitor, in a code block, so they stay inert |
| Page address | The visitor's page; the form removes the query string, which can hold tracking parameters |

| Rate limit (`worker/wrangler.jsonc`) | Reports per 60 seconds | Counts |
|---|---|---|
| `REPORT_LIMITER` | 5 per IP address | every form submission from the hub origin |
| `SHARED_REPORT_LIMITER` | 10 for all visitors together | only requests that passed the bot check and artifact lookup |

Cloudflare counts each limit separately in each of its locations, so the totals are approximate.

### Setup (once)

Keep this order: deploy the Worker and add its secrets before setting the variables, because the variables make the form appear.

| # | Step | Where |
|---|---|---|
| 1 | Create a **Turnstile** widget for `ofekisr.github.io`; note the site key and secret | Cloudflare dashboard |
| 2 | Create a fine-grained **GitHub token**: only this repo, **Issues: read and write**, with an expiry and a calendar reminder. Do not reuse `PAGES_TOKEN` | GitHub → Developer settings |
| 3 | `pnpm install --frozen-lockfile && pnpm exec wrangler login && pnpm exec wrangler deploy` | `worker/` |
| 4 | `pnpm exec wrangler secret put GITHUB_TOKEN`, then `... put TURNSTILE_SECRET` | `worker/` |
| 5 | Create the labels `incorrect-data`, `missing-data`, `visitor-report` (`bug` and `enhancement` are GitHub defaults; the Worker creates one label per artifact id) | repo → Issues → Labels |
| 6 | Set repository variables `REPORT_ENDPOINT` (`https://<worker-name>.<subdomain>.workers.dev/reports`) and `TURNSTILE_SITE_KEY`. Check that the endpoint ends in `/reports`; the deploy does not | repo → Settings → Variables → Actions |
| 7 | Run **Deploy hub** (or push to `main`) | Actions |
| 8 | Enable **Include your own updates** | GitHub → Settings → Notifications |

Step 8 is needed because issues are opened from the owner's account.

| Value | Visibility |
|---|---|
| Turnstile site key, `REPORT_ENDPOINT` | Public: shipped in every page |
| `GITHUB_TOKEN`, `TURNSTILE_SECRET` | Secret: type them only into `wrangler secret put`, never into files, chat or variables |

### Local development

Turnstile publishes test keys: site key `1x00000000000000000000AA` and secret `1x0000000000000000000000000000000AA` (always pass).

```bash
cd worker
pnpm install --frozen-lockfile
cp .dev.vars.example .dev.vars   # git-ignored; uncomment HUB_ORIGIN=http://localhost:8000
pnpm dev                         # Worker on http://localhost:8787
```

In a second terminal, from the repo root:

```bash
pnpm install --frozen-lockfile
pnpm aggregate
REPORT_ENDPOINT=http://localhost:8787/reports TURNSTILE_SITE_KEY=1x00000000000000000000AA pnpm run stage
python3 -m http.server 8000 --bind 127.0.0.1 --directory _site
```

Open an artifact page, such as <http://localhost:8000/country-atlas/>, or the hub at <http://localhost:8000/>. Use `localhost`, not `127.0.0.1`: the Worker allows only the `HUB_ORIGIN` origin.

With the placeholder `GITHUB_TOKEN` the Worker answers 502 after the bot check. A real token opens a real public issue.

### Maintenance

| Task | How |
|---|---|
| Renew the token | Create a new one with the same settings, run `pnpm exec wrangler secret put GITHUB_TOKEN` in `worker/`, delete the old one, reset the reminder |
| Read logs | `pnpm exec wrangler tail` in `worker/`, or Workers Logs in the Cloudflare dashboard. Each line has the outcome, plus the artifact id once the request was read. Bot-check failures include Cloudflare's error codes: `invalid-input-secret` means a wrong `TURNSTILE_SECRET` (visitors get a 502), `invalid-input-response` a failed visitor (403). `rate_limited` with an artifact id is the shared limit, without one the limit per IP address. Invocation logs are off (`worker/wrangler.jsonc`), so visitor IP addresses are not kept |
| Hide the form | Delete the variables `REPORT_ENDPOINT` and `TURNSTILE_SITE_KEY`, then re-run **Deploy hub**. The endpoint stays open to direct requests |
| Stop all posting now | Revoke the GitHub token, or run `pnpm exec wrangler delete` in `worker/`. Then hide the form, or visitors get an error |

## Local development

```bash
pnpm install --frozen-lockfile
pnpm test               # tsc (incl. assets/app.js) + vitest
pnpm aggregate          # writes artifacts.json (git-ignored)
python3 -m http.server 8000 --bind 127.0.0.1
```

| Script | Does |
|---|---|
| `aggregate [root]` | scan folders → `artifacts.json` |
| `stage [root]` | copy hub files + valid artifacts → `_site/` |
| `check-artifact <root> <id>` | validate one staged artifact (used by the reusable workflow) |
