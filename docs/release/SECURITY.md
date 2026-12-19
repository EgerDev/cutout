# Security and supply-chain review

Reviewed 28 November 2026 against `3b18556a3f67658849967cd1350c47859dc2b0e9` (`main`,
also `origin/main`). This is a source and configuration review. No exploit was
constructed, no dependency was installed, no server or browser was started, and no
GitHub setting, pull request, or message was changed.

The public disclosure policy stays at the repository root, `SECURITY.md`. This file
is the release record: what was checked, how serious it is, and what should happen
before publication.

## Release disposition

No release-blocking security defect was found in the application, server, or
lockfile. Publication is still not a security approval of hosting, model licenses,
or the owner settings that are not yet what `docs/github-settings.md` describes.

| Item                                                                  | Severity                                                            | Disposition                                                         |
| --------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Open Dependabot alerts and OSV hits on the reviewed lockfile set      | None found                                                          | Accept                                                              |
| [PR 15](https://github.com/EgerDev/cutout/pull/15) action pin refresh | None                                                                | Routine maintenance after review; no release dependency             |
| [PR 2](https://github.com/EgerDev/cutout/pull/2) Node 26 image        | Not an advisory                                                     | Do not merge                                                        |
| [PR 4](https://github.com/EgerDev/cutout/pull/4) lucide-react 1.68.0  | Not an advisory                                                     | Do not merge as a security update                                   |
| [PR 1](https://github.com/EgerDev/cutout/pull/1) Caddy digest         | Not an advisory                                                     | Do not merge this stale PR; refresh later                           |
| Actions allowed from any source, SHA pinning not enforced             | Medium, control gap                                                 | Owner setting. Workflows in git are already pinned                  |
| Baseline depth and enhance weights had revision pins only             | Medium if a mirror is used; low on the default Hugging Face commits | Superseded. Depth is hash-checked on HTTPS. Enhance is withdrawn.   |
| Production `?e2e` exposes the workspace store                         | Low                                                                 | Fix before or just after release; not a remote compromise by itself |
| Contributor `npm ci` still runs dependency lifecycle scripts          | Low                                                                 | Align local install with CI when the docs are next touched          |

## Sources

Live reads on 28 November 2026, repository `EgerDev/cutout`:

- Open pull requests, each Dependabot diff, and the failing job steps on PRs 1, 2, and 4.
- `repos/EgerDev/cutout` security settings, vulnerability-alert status (HTTP 204),
  private vulnerability reporting, Actions permissions, both rulesets, open
  Dependabot alerts, open code-scanning alerts, and open secret-scanning alerts.
- Code scanning default setup (`not-configured`, which is what the advanced CodeQL
  workflow requires).
- Successful CI run [42352387027](https://github.com/EgerDev/cutout/actions/runs/42352387027)
  on this SHA. Its `Dependency security audit` step passed (`npm audit --omit=dev --audit-level=moderate`
  and `npm audit --audit-level=high`).
- OSV `querybatch` for 484 deduplicated npm package versions taken from
  `package-lock.json` (every direct dependency, plus onnxruntime, minimatch, Nitro,
  Vite, and sharp). Zero vulnerability records.
- Tag commits for every `uses:` pin in `.github/workflows/` and for every pin in PR 15.
  Each SHA matched the tag it claims.

Source read for this review: workflows, Dependabot config, Dockerfile,
`scripts/patch-dependencies.mjs`, `scripts/install-wabt.sh`, `scripts/csp.mjs`,
`server/headers.ts`, `server/plugins/headers.ts`, `server/middleware/methods.ts`,
`deploy/Caddyfile`, `src/lib/url-api.ts`, `src/lib/limits.ts`, `src/lib/files.ts`,
`src/lib/cad.ts`, `src/lib/decode-bitmap.ts`, `src/lib/transformers.ts`,
`src/lib/removal-model-integrity.ts`, `src/lib/removal-worker.ts`,
`src/lib/enhance.ts`, `src/lib/enhance-worker.ts`, `src/lib/editor/depth.ts`,
`src/lib/editor/depth-worker.ts`, `src/lib/editor/session.ts`,
`src/lib/workspace-store.ts`, `src/routes/privacy.tsx`, `package.json`, and `.npmrc`.

`npm audit` was not re-run in this worktree. There is no `node_modules`, and this
review does not install packages or run lifecycle scripts.

## Outstanding Dependabot pull requests

The final GitHub query returned ten open PRs by Dependabot targeting `main` at `3b18556`. The review of 1, 2, 4 and 15 follows below. PRs 1 and 2 also had a failing dev-server job. The following six were examined individually in a second pass. None was applied to this candidate.

| PR and dependency                                                     | Reviewed head | Required checks and disposition                                                                                                                                                          |
| --------------------------------------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [5 · TypeScript 7](https://github.com/EgerDev/cutout/pull/5)          | `889121bb`    | npm refuses the installed typescript-eslint peer range below 6.1. Defer the compiler migration.                                                                                          |
| [6 · globals 17](https://github.com/EgerDev/cutout/pull/6)            | `94d9f98a`    | Installation succeeded. Two browser jobs failed on a page crash and a WebKit click timeout. Defer this dev-only major.                                                                   |
| [7 · Node types 26](https://github.com/EgerDev/cutout/pull/7)         | `a2822946`    | Runtime patches applied. TypeScript failed in the metadata test. Retain Node 24 types for the release toolchain.                                                                         |
| [8 · Vite React plugin 6](https://github.com/EgerDev/cutout/pull/8)   | `ed102668`    | Seven checks passed on a base one commit behind. Schedule this tooling upgrade separately.                                                                                               |
| [9 · Transformers.js 4.3.2](https://github.com/EgerDev/cutout/pull/9) | `576e27f3`    | Both safety and recovery patch anchors are absent, and the ONNX Web runtime changes. Retain 3.8.1 until replacement patches and inference are verified.                                  |
| [14 · 21 npm updates](https://github.com/EgerDev/cutout/pull/14)      | `2c5d770c`    | Six checks passed. The WABT download returned HTTP 504. Review the browser/runtime changes and update the ExifReader corresponding source and notices with any upgrade. Defer the group. |

PRs 5–9 were based on `55173fd`. PR 14 was based on `3b18556`. These are checks on the PR heads. The integration branch uses the original public lockfile.

### PR 15 — action pins

<https://github.com/EgerDev/cutout/pull/15>

Head `63411be72ad8cf80d56bb8cd4a6dbf4b3065f596`. Even with `main`. Not a draft.
Review required. Checks: 7 passed, none failed.

SHA-only bumps, each checked against the tag commit:

| Action                                             | From    | To      | SHA matches tag |
| -------------------------------------------------- | ------- | ------- | --------------- |
| `actions/setup-node`                               | v7.0.0  | v7.1.0  | yes             |
| `github/codeql-action` init, analyze, upload-sarif | v4.38.1 | v4.39.3 | yes             |
| `actions/dependency-review-action`                 | v5.0.0  | v5.0.1  | yes             |
| `docker/login-action`                              | v4.6.0  | v4.8.0  | yes             |
| `ossf/scorecard-action`                            | v2.4.4  | v2.6.0  | yes             |
| `actions/upload-artifact`                          | v7.0.1  | v7.0.2  | yes             |

The diff does not change permissions, triggers, or `run:` scripts. Scorecard's
workflow does not run on `pull_request`, so the new scorecard action was not
executed by this PR's checks. The other updated actions were on the green checks.

Disposition: merge when a review is available. It is maintenance, not a product
change. CodeQL 4.39.4 exists upstream; 4.39.3 is still a correct pin.

### PR 4 — lucide-react 0.510.0 to 1.68.0

<https://github.com/EgerDev/cutout/pull/4>

Head `7cde45238a664249383668313cc716e4ea549135`. One commit behind `main`.
Major bump of an icon package. Dependabot notes a new npm publisher ("GitHub
Actions") since 0.510.0. That is a maintainer-change signal, not an advisory.
There is no open Dependabot alert on the current tree, and lucide is not a
security fix.

The only failing check is `test`. The log shows 1146 passed and 1 failed:
`scripts/third-party-notices.test.mjs` because `public/third-party/THIRD_PARTY_NOTICES.txt`
was not regenerated. Dependency review, CodeQL, the dev-server suites, the model
mirror, and the Docker stack passed on that run.

Disposition: do not merge. If the icons are wanted later, regenerate the notices,
check renamed icon imports, and review the publisher change. It does not belong in
the security queue.

### PR 2 — Node 24 to Node 26

<https://github.com/EgerDev/cutout/pull/2>

Head `487f6dfbad1281de86a53aaef90bbfccee803af6`. Six commits behind `main`.
The diff changes only the Docker build and runtime bases, from
`node:24-bookworm-slim` / `node:24-alpine` to Node 26 digests. `package.json`
allows `>=24 <27`, but CI and the release workflow still install Node 24 with
`actions/setup-node`. This PR does not make CI exercise Node 26.

Failures are from 2 November 2026, on an old base:

- `review` failed because dependency review was unsupported. The message was that
  the dependency graph was not enabled. Vulnerability alerts now answer HTTP 204,
  and PR 15's `review` check later passed, so that failure is stale.
- `test` failed in `Dependency security audit`. Current `main` passes that step.
- `docker stack` failed in `Served identity and malformed-path rejection`, the same
  step PR 1 failed. The image identity check on that old merge is not evidence of a
  bad digest.

Disposition: close or leave closed to new pushes. Keep the runtime image on the
Node 24 line CI and the release workflow test. Move to Node 26 only by changing
the workflow's `node-version` and re-running CI. This PR is not an advisory bump.

### PR 1 — Caddy digest, same tag

<https://github.com/EgerDev/cutout/pull/1>

Head `14a4321b80ede04d774573e3a31f3990d8ca5c2c`. Six commits behind `main`.
`compose.yaml` stays on `caddy:2-alpine` and changes the digest only. The current
file is already digest-pinned, which is the right shape. The PR body names no CVE.

`test` failed in the same stale `Dependency security audit` step as PR 2.
`docker stack` failed in `Served identity and malformed-path rejection`. The log
tail still shows the proxy answering `/healthz` and `/version.json` with the
expected security headers, then tearing the stack down. The job is red because of
that later identity step, on a base that current `main` has replaced.

Disposition: do not merge this commit. A current digest refresh is ordinary base
hygiene and can be recreated against `main` after release work settles. It is not
a security fix.

## Advisories

| Source                                       | Result    |
| -------------------------------------------- | --------- |
| GitHub Dependabot alerts, state open         | 0         |
| Secret scanning alerts, state open           | 0         |
| OSV, 484 lockfile versions, 28 November 2026 | 0 records |
| CI `npm audit` on `3b18556`                  | passed    |

Pinned versions that matter to the runtime, and why they stay:

- `@huggingface/transformers` `3.8.1`, with `onnxruntime-web` `1.22.0-dev.20250409-89f8206ba4`.
  The nightly pin is the one transformers 3.8.1 ships. Root `SECURITY.md` already
  calls it pre-release. Do not bump it to chase a green Dependabot PR.
- `onnxruntime-node` is overridden to `1.30.0`. CI and Docker pass
  `--ignore-scripts` and set `ONNXRUNTIME_NODE_INSTALL_CUDA=skip`. The server does
  not load it.
- The 28 November review found `minimatch` pinned to `11.0.5` for `eslint`,
  `@eslint/config-array`, and `@typescript-eslint/typescript-estree`. On 2 December
  those overrides moved to `11.0.8`. The same lockfile update brought `cross-spawn`
  to `7.1.2` and both copies of `ws` to `7.5.14` and `8.23.1`. Both the full
  and production-only npm audits reported zero advisories on the updated lockfile.
- `nitro` `3.0.260610-beta` is the server builder. It is a devDependency. The
  release SBOM comment in `.github/workflows/release.yml` is right to include it,
  because Nitro emits shipped server code.
- `sharp` `^0.35.5` is dev-only and overridden so it is not floated by a parent.

### 18 December 2026 dependency fixes

The lockfile at `033577a` had four open Dependabot alerts. Vite `8.2.6` fixes
[development server code execution](https://github.com/advisories/GHSA-p4f5-76q4-ffq7).
The three scoped minimatch overrides now use `11.0.18` for the
[matcher cache fix](https://github.com/advisories/GHSA-3924-r96c-gp9w).
All copies of semver moved to `6.3.2` or `7.8.6` for the
[range parsing fix](https://github.com/advisories/GHSA-rfgr-cjwv-66j6).

With Node 24.22.0 and npm 11.19.1, both `npm audit` and `npm audit --omit=dev`
reported zero vulnerabilities for lockfile SHA-256
`6c9651a510169af716306a552f4c665651966a940e82921aba688b2deb725d53`.

## GitHub Actions, rules, and security settings

Compared with `docs/github-settings.md`. Nothing here was changed.

| Control                           | Live value                      | Doc                                            | Verdict                                                       |
| --------------------------------- | ------------------------------- | ---------------------------------------------- | ------------------------------------------------------------- |
| Private vulnerability reporting   | enabled                         | enable                                         | matches                                                       |
| Vulnerability alerts              | HTTP 204 (enabled)              | enable                                         | matches                                                       |
| Dependabot security updates       | enabled                         | enable                                         | matches                                                       |
| Secret scanning                   | enabled                         | enable                                         | matches                                                       |
| Push protection                   | enabled                         | enable                                         | matches                                                       |
| Secret scanning validity checks   | disabled                        | not required                                   | optional hardening                                            |
| Non-provider secret patterns      | disabled                        | not required                                   | optional hardening                                            |
| Code scanning default setup       | not-configured                  | leave off                                      | matches. `.github/workflows/codeql.yml` is the advanced setup |
| Actions                           | enabled, `allowed_actions: all` | selected actions only                          | gap                                                           |
| Require SHA-pinned actions        | `sha_pinning_required: false`   | required                                       | gap                                                           |
| Default workflow token            | read                            | read                                           | matches                                                       |
| Actions may approve pull requests | false                           | unchecked                                      | matches                                                       |
| Fork pull-request approval        | not in the permissions payload  | require approval for all external contributors | not verified                                                  |
| Ruleset `main` (26402992)         | active                          | active                                         | matches the listed rules                                      |
| Ruleset `release tags` (26402994) | active on `refs/tags/v*`        | active                                         | matches                                                       |

`main` requires a pull request, one approving review, code-owner review, stale-review
dismissal, conversation resolution, an extra approval for unattributed changes,
linear history, no deletion, and no force-push. Required checks are `test`,
`dev-server suites`, `model mirror build`, `docker stack`,
`analyze (javascript-typescript)`, and `review`, all strict. One repository role,
id 5, may always bypass. Scorecard alert 1 describes that same shape: administrators
are exempt, one review is required, and last-push approval is off. That is the solo
maintainer bypass the settings doc chose. It is not a missing ruleset.

Workflows:

- Triggers are `push`, `pull_request`, `workflow_call`, `schedule`, `workflow_dispatch`,
  and tag `v*.*.*`. There is no `pull_request_target` and no `workflow_run`.
- Top-level permissions are `contents: read`, `permissions: {}` on release, or
  `read-all` on scorecard with a tighter job. CodeQL and scorecard add
  `security-events: write`. The archive release adds `contents: write`,
  `id-token: write`, and `attestations: write` only on the tag-triggered signing
  and publication job. The build job has read-only repository access. The signing
  job downloads the artifact by ID and runs without a checkout.
- Checkout uses `persist-credentials: false`.
- Every `uses:` is a 40-character SHA with a version comment. Those SHAs match the tags.
- `run:` scripts do not interpolate `github.event` issue or pull-request text.
  `GITHUB_REF_NAME` and `github.sha` are used as data. `UPTIME_URL` is a repository
  variable, quoted when it is expanded into a command.
- The archive publication step passes the workflow-scoped `github.token` to the GitHub CLI. The release workflow has no package-write permission or registry login.
- CI and Docker install with `npm ci --ignore-scripts` and then run
  `node scripts/patch-dependencies.mjs`. The audit step refuses a moderate advisory
  in production dependencies and a high advisory anywhere.

The settings gap is real and unexploited: a later pull request could introduce an
unpinned or unexpected action, and GitHub would not reject it. The in-repo files do
not do that today.

## Code scanning still open

Nine open alerts. None are a demonstrated production vulnerability.

| Alert      | Tool                                                  | What it is                                                                                                                                                                                                                                                                          | Disposition                                                                                                                                                 |
| ---------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 35, 36, 37 | CodeQL `js/http-to-file-access`, medium               | `scripts/benchmark-removal.mjs` writes a manifest, a run log, and `failure.json`. Output paths come from the operator's output directory and local fixture ids. Bytes saved from the page are checked against a SHA-256 the page computed (`scripts/benchmark/browser-runner.mjs`). | Dev-only taint. Dismiss with that reason, or leave open. Not a web-app bug                                                                                  |
| 2          | Scorecard binary artifacts, high                      | `src/lib/key-simd.wasm`                                                                                                                                                                                                                                                             | The bytes are the wabt 1.0.37 build of `src/lib/key-simd.wat`. `scripts/wasm-build.test.mjs` checks them in CI when `CUTOUT_REQUIRE_TOOLS=1`. Keep the wasm |
| 1          | Scorecard branch protection, high                     | Admin bypass, one review, no last-push approval                                                                                                                                                                                                                                     | Matches the intended solo-maintainer ruleset. Revisit when there is a second maintainer                                                                     |
| 4, 6, 7, 8 | Scorecard fuzzing, maintained, code review, CII badge | Repository maturity                                                                                                                                                                                                                                                                 | Not code defects. Do not block release on them                                                                                                              |

Scorecard alerts were last updated 2 November 2026. The branch-protection text still
matches the live ruleset, so a re-run is unlikely to clear alert 1 while the admin
bypass remains.

## Install scripts and patches

`package.json` `postinstall` runs `node scripts/patch-dependencies.mjs`. The script
edits two known kinds of file under the project root: the transformers.js browser
bundle, and onnxruntime-web builds that contain the GatherND shader. If an anchor
is missing and the marker is missing, install fails. Writes are to a temporary file
and then renamed. CI, Docker, and `DEPLOYMENT.md` skip dependency lifecycle scripts
and run this patch explicitly. `npm run build` runs the patch in `--check` mode, so
an unpatched tree does not build.

`scripts/install-wabt.sh` downloads wabt 1.0.37 and checks a SHA-256 before it
unpacks. CI uses that. It is not part of `npm ci`.

`README.md` and `CONTRIBUTING.md` still tell a contributor to run `npm ci` without
`--ignore-scripts`. That runs third-party lifecycle scripts on a developer machine,
including onnxruntime-node unless `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` is set. The
published image does not take that path. `.npmrc` sets `engine-strict=true` only.

Vendored HEIC sources under `public/third-party/source/` are not executed by install.
Their build instructions live in `public/third-party/source/BUILD.md`.

## Importer limits

Checked in source. These are the caps an untrusted file hits before decode or parse:

| Path                   | Limit                                                                                                       |
| ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| Full-size processing   | 96 megapixels and 16384 px on the long side (`src/lib/limits.ts`). Phones and low `deviceMemory` lower both |
| Declared raster size   | Refused above twice the pixel budget or twice the side limit, before decode (`declaresTooMuch`)             |
| Main-thread decode     | 3 MB, or 1 MB for HEIC. Larger files go to the decode worker. TIFF uses its own IFD budget                  |
| CAD                    | 50 MB file, 20 MB DXF, 1,000,000 points, 100,000 inserts. PDF inflation stops at 256 MB                     |
| Linked image (`?src=`) | 50 MB, stall timeout 30 s, `credentials: "omit"`, exact image content types, magic-byte sniff               |
| Background image       | 30 MB, and SVG is rasterized before it is kept                                                              |
| Saved workspace        | 250 MB of blobs (`src/lib/editor/session.ts`)                                                               |

SVG and HTML-looking bytes are detected by content, not by the claimed type
(`src/lib/svg-safety.test.ts`). Launch URLs that sniff as markup are refused because
a `blob:` URL of SVG would run as this origin. Raster SVG uses an `<img>` and a
canvas, not `innerHTML`. No `innerHTML`, `DOMParser`, or `document.write` in `src/`.

A header that declares a huge image is rejected. A decoder that ignores the header
and expands anyway is outside what these checks can see. That remains a browser and
codec limit, not something this review executed.

## Workers and session trust

Workers are dedicated module workers created from same-origin URLs
(`removal-worker.ts`, `decode-worker.ts`, `enhance-worker.ts`, `depth-worker.ts`).
The original baseline used only dedicated workers. Current production builds also
offer an optional service worker through **Save app offline**. It verifies SHA-256
digests of allowlisted public files on installation and cache reads and rebuilds
response headers from trusted build settings. Requests with query strings bypass
this cache. Models and personal files have separate storage paths. A failed
installation removes its own cache and leaves the active build intact.

Portable projects have an 8 MB settings limit and a 250 MB total limit. Import
checks the manifest, point counts, raster content, image dimensions and decodability
before replacing an empty workspace. Project files carry original metadata and
should be protected like the source images.

The removal worker's `env` message is `ClientEnv` in `src/lib/device.ts`: user agent,
touch, and viewport. It does not carry a model host or a model id. Depth loads
`onnx-community/depth-anything-v2-small` at revision
`4472b7362082ad9968fee890ca0f1e5aca36b93d`. The worker message selects `webgpu` or
`wasm` and a dtype, not a repository. Enhance posts the model id from
`ENHANCE_VARIANTS`, which is only the two pinned Swin2SR repositories. The worker
itself would pass any string through to `loadPipeline`, and an unknown id would be
fetched with `revision: undefined`. Nothing in the app sends such an id. Tightening
the worker is defense in depth, not an open hole.

Saved workspaces stay in IndexedDB `cutout-workspace` on this origin, capped at
250 MB, and are not uploaded. The server answers non-GET/HEAD with 405.

One production footgun: `src/lib/workspace-store.ts` assigns `window.__cutoutTest`
when `import.meta.env.DEV` is set or the page URL contains `e2e`. A production
visit to `?e2e` puts the workspace store on `window`. Another origin cannot read
that property. It does give any script that can already run on the page, or a
person who adds the query, a direct handle to image blobs. The comment says this
is for browser tests. The query gate should not ship.

## Remote fetch, privacy, and CSP

`fetch` in the application is used for the same-origin sample, same-origin ONNX
Runtime files, the optional knock-out wasm, and `?src=` images. The server does not
fetch those URLs. `?src=` must be `https:`, or `http:` on the same host as an http
page. Cross-origin sources and `download=1` wait for confirmation
(`needsConfirmation`). Redirects are the browser's. `credentials: "omit"` means
cookies are not attached. A confirmed link can still cause the visitor's browser to
request the final URL. That is the documented image-link behavior, not a server-side
request.

`src/routes/privacy.tsx` matches that design: images are not uploaded, there are no
accounts or analytics, Hugging Face (or the configured mirror) sees model GETs, and
`?src=` is named as a third-party request the visitor approves. Access logs can
contain the query string. The privacy page says so.

`VITE_MODEL_HOST` is a build-time operator setting. It becomes transformers.js
`remoteHost`. It is not a visitor parameter. A mirror is trusted for whatever the
removal hash does not cover.

CSP (`scripts/csp.mjs`), on pages:

- `script-src 'self' 'wasm-unsafe-eval'` plus a hash per inline script. No
  `'unsafe-inline'` and no `'unsafe-eval'`.
- `worker-src 'self' blob:` because heic-to starts a blob worker.
- `connect-src 'self' blob: data: https:` so a `?src=` link and a model host can be
  fetched. A script gadget on the page could therefore contact any `https:` host.
  That is the cost of those features.
- `style-src` includes `'unsafe-inline'` for React style attributes.
- `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`,
  `frame-ancestors 'self'`.
- Non-pages use `default-src 'none'; frame-ancestors 'none'`.

Every response also gets COOP `same-origin`, COEP `require-corp`, `nosniff`,
`Referrer-Policy`, and a locked-down `Permissions-Policy` (`server/headers.ts`).
Caddy adds HSTS on the public site and strips `Server`. The Node server sends the
same isolation headers without Caddy. HSTS on the public site is `max-age=31536000`
without `includeSubDomains`, which matches the Caddyfile comment.

## Optional depth and enhance integrity

This section records the baseline at `3b18556`. The candidate checks pinned depth files on secure origins and has withdrawn Enhance. [Current policy](../../SECURITY.md#accepted-risks)

`verifyRemovalModelBytes` hashes every removal-model read, including a browser-cache
hit, before cache put, JSON parse, or ONNX Runtime. Unknown removal files and
mismatched bytes throw. If WebCrypto is missing in an insecure context, the function
returns without hashing. Root `SECURITY.md` describes that as plain-HTTP LAN. The
code is any insecure context: a public `http://` deployment skips the check too.
That does not add a new exposure, because the script itself is replaceable on plain
HTTP. On a secure context, a missing digest fails closed.

Depth and both Swin2SR variants pass through the same hub hook. The hook returns
immediately when the repository id is not a removal model (`if (!model) return`).
Those three models are pinned to full commit revisions and are not in
`REMOVAL_MODEL_SHA256`. A mirror, or a cache entry written by script on this
origin, can substitute their bytes without a hash failure. Default Hugging Face
commit URLs are immutable unless that host is compromised. This is the accepted
risk already written in root `SECURITY.md`. Hash verification of removal weights
does not mean the runtime or the optional models are free of vulnerabilities.
WebAssembly and WebGPU contain the session; they do not make a hostile model safe.

## Fixes for Astra, in order

Do not change GitHub settings, merge, or comment on the Dependabot pull requests
from the security lane. The owner applies the settings. Astra applies the code.

1. Leave the lockfile, transformers 3.8.1, the onnxruntime pins, the minimatch
   overrides, and Nitro where they are. There is no open advisory to take.
2. Merge only Dependabot PR 15, after a normal review. Do not merge PRs 1, 2, or 4.
   Close PR 2, or ignore that major Node line. Recreate a Caddy digest PR later if
   the base image should move. Treat lucide as a product change, not a security PR.
3. Ask the owner to set Actions to the selected allow-list and to require SHA pins,
   as `docs/github-settings.md` section 2 already says. Confirm fork-PR workflow
   approval, which this review could not read. Optionally enable secret-scanning
   validity checks. Leave CodeQL default setup off.
4. Add a unit test that every `.github/workflows/*.yml` `uses:` value is a
   40-character SHA. That keeps the pin if the GitHub setting stays off. Do not
   unpin anything to satisfy Scorecard or Dependabot.
5. Remove the production `?e2e` branch in `src/lib/workspace-store.ts`. Keep the
   dev-only test handle. Browser suites that need the hook should set the dev build
   or a test-only flag that production bundles drop.
6. When install docs are next edited, make `README.md` and `CONTRIBUTING.md` use
   the CI install: `npm ci --ignore-scripts`, then `node scripts/patch-dependencies.mjs`.
   Keep `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` for anyone who does not pass
   `--ignore-scripts`.
7. **Superseded in the candidate.** The baseline recommendation was to give depth and the two Swin2SR files the same
   SHA-256 check as removal, or make `verifyRemovalModelBytes` fail closed on those
   ids instead of returning. Until that exists, do not describe optional models as
   hash-verified. Root `SECURITY.md` is already accurate on that point. Its
   "plain-HTTP LAN" sentence can say "any insecure origin" the next time that file
   is edited.
8. Dismiss CodeQL alerts 35–37 and Scorecard alert 2 with the reasons above, when
   someone is already in the code-scanning UI. Do not change the benchmark or delete
   `key-simd.wasm` to clear them.

## Checked, and not reported as a defect

- No `pull_request_target`, no workflow script injection from pull-request text, no
  extra Actions secrets.
- Current and PR 15 action SHAs match their tags.
- Removal models are hashed on every read in a secure context.
- Launch fetches omit credentials, cap size, sniff bytes, and refuse SVG.
- SVG is not assigned through HTML parsing.
- The site is GET/HEAD only.
- Privacy copy matches the fetch and storage behavior that was read.
- `key-simd.wasm` has a source file and a byte-for-byte rebuild test.
- wabt's CI download checks a SHA-256.
- The patch script fails closed when upstream anchors move.

## Not covered

- No local `npm audit`, no browser session, no image pull, and no replay of the
  historical macOS, Linux, or Windows runs in `docs/release-status.md`.
- Fork-PR workflow approval was not in the Actions permissions response.
- Whether today's `caddy:2-alpine` or `node:24-*` digest still equals the digest
  committed on `main` was not re-resolved. The committed references are digests,
  not floating tags.
- Model-weight licenses and the Swin2SR publisher terms are out of this file.
  `docs/release-status.md` already holds that hold.
- Decoder bugs inside the browser, libheif, or ONNX Runtime were not executed.
  The caps above are what the source enforces before those decoders run.

## Candidate follow-through

The source review above covers the public baseline. The integrated candidate verifies depth-model bytes on network and cache reads, redownloads a corrupt cached file, limits production workspace test access to an automated browser opened with the test query, omits request access logs in the default Caddyfile and checks external Actions references in the unit suite. The install instructions now run only the project's explicit patch step. Local npm audit returned zero known advisories on the tested lockfile. No GitHub settings or Dependabot branches were changed. [Deployment guidance](../../DEPLOYMENT.md)
