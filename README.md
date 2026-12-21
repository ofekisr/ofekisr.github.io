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
| `id` | string | kebab-case, equals the folder name, not `assets`/`scripts`/`docs`/`node_modules`/`_site`/dot-name |
| `title` | string | 1–120 chars |
| `description` | string | 1–500 chars |
| `tags` | string[] | kebab-case, ≤ 10, deduplicated |
| `version` | string | `1.2`, `1.2.3`, `1.2.3-beta.1` |
| `updated` | string | ISO date `2026-12-20` or datetime with offset |
| `lang` | `he` \| `en` | card language and direction |
| `entry` | string | default `index.html`; relative path inside the folder, no `..` |
| `highlights` | string[] | optional; 1–4 card bullets, ≤ 80 chars each; replaces the description on the card |
| `preview` | string | optional; screenshot (webp/png/jpg/avif) inside the folder; shown on hover, else a live preview |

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
| `hub-repository` | `ofekisr/ofekisr.github.io` | |

Commit messages in the hub are `publish(<id>): <version>` — the private repo name and SHA are never written here.

## Versioning the reusable workflow

Callers pin `@v1`. After changing `publish-artifact.yml`:

```bash
git tag -f v1 && git push -f origin v1
```

Breaking input changes get `v2`; for maximum safety a caller can pin a full commit SHA instead.

## Hub setup (once)

- Settings → Pages → Source: **GitHub Actions**.
- `pages.yml` runs on every push to `main` and on demand.

## Local development

```bash
pnpm install --frozen-lockfile
pnpm test              # tsc (incl. assets/app.js) + vitest
pnpm aggregate          # writes artifacts.json (git-ignored)
python3 -m http.server 8000 --bind 127.0.0.1
```

| Script | Does |
|---|---|
| `aggregate [root]` | scan folders → `artifacts.json` |
| `stage [root]` | copy hub files + valid artifacts → `_site/` |
| `check-artifact <root> <id>` | validate one staged artifact (used by the reusable workflow) |
