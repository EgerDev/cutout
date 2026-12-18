# Linux browser verification

## Running mobile and formats on Linux

The GitHub wrapper uses WebKitGTK under Xvfb for the mobile and formats suites when `xvfb-run` is installed. Install the pinned Playwright browsers with their Linux dependencies and ensure `xauth` is on the path. Chromium keeps its usual headless launcher. A GTK renderer closure fails the test. The wrapper still rejects missing coverage, including WPE closure skips on hosts without Xvfb.

Run `bash scripts/linux-ci-suite.sh mobile` against the production server and `bash scripts/linux-ci-suite.sh formats` against Vite. Set `RUNNER_TEMP` to a writable log directory, `APP_URL` to the corresponding server URL and `CUTOUT_REQUIRE_E2E=1`. For production, set `CUTOUT_EXPECT_COMMIT` to the build SHA.

Playwright 1.63.0 on Noble arm64 with GTK and mobile emulation reports the new window dimensions one resize before CSS sees them. The rotation test delivers a second resize and requires a CSS viewport of 844 × 390 before checking the brush dialog. This emulation does not establish native iPhone behavior.

## Hosted CI

GitHub marked the November 7 run of `3b18556a3f67658849967cd1350c47859dc2b0e9` successful on Ubuntu 24.04 x64, runner image `20261101.360.1`, Node 24.22.2. Replaying the saved output for all 15 npm suites under the revised verifier rejects six suites. [Original run and logs](https://github.com/EgerDev/cutout/actions/runs/42352387027)

| Suite        | Passed / total | What the original run omitted                                                                      |
| ------------ | -------------: | -------------------------------------------------------------------------------------------------- |
| routes       |          1 / 2 | One WPE target closure                                                                             |
| ingest:audit |        67 / 98 | 31 WPE target closures                                                                             |
| ui:audit     |        21 / 25 | Four WPE target closures                                                                           |
| formats      |        31 / 32 | One HEIC capability skip. Two WebKit legs also emitted closure diagnostics outside the skip count. |
| ui           |      133 / 139 | Six WebGPU checks                                                                                  |
| editor       |        53 / 54 | One WebGPU check across two Node invocations                                                       |

The other nine suites meet their ordinary-lane contracts, including `advanced` with 53 passes and its ten named opt-in model exclusions. CI now verifies each suite’s npm exit, expected Node summaries and named skips. Mixed-browser closures get their own skipped subtests, so sibling assertions still run. Each executed suite writes its counts and coverage verdict to the GitHub job summary. Release CI calls this same workflow.

## Local Docker receipts

November 28 UTC, same application commit. Docker Desktop 4.95.0 / Engine 29.8.2 on an arm64 Mac, LinuxKit 7.0.14, Ubuntu 24.04.4, Node 24.20.0, npm 11.19.0, Playwright 1.63.0, headless WPE WebKit 26.6 (revision 2359). Each architecture used a separate container, 1 GiB of shared memory and container-local ports. Playwright Noble image index `sha256:eff16c30e6f3f4af0a03fa4b706120d5e9b0891c344a27d64559aff5900a4a27`. Both servers returned the requested commit from `/version.json`.

| Linux execution               | Test                                           | Pass / fail / skip | Observation                                                                                                                                                                |
| ----------------------------- | ---------------------------------------------- | -----------------: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| arm64, native CPU in Linux VM | Production mobile emulation                    |          4 / 0 / 0 | On a second run, 3 passed and one iPhone case failed with `page.waitForEvent: Page crashed`.                                                                               |
| arm64                         | Production routes                              |          1 / 1 / 0 | Chromium passed. WebKit reported `page.goto: Page crashed` during alias navigation. Its filtered rerun passed.                                                             |
| arm64                         | Production ingest:audit                        |        81 / 13 / 4 | Includes 11 explicit `locator.waitFor: Page crashed` errors and four WPE closure skips                                                                                     |
| arm64                         | Dev formats, original harness                  |         29 / 0 / 1 | npm exited zero with the WebKit encoder skipped. Its isolated rerun passed all four test rows.                                                                             |
| arm64                         | Dev formats, revised harness                   |         30 / 1 / 4 | Three mixed-browser continuations became named WebKit skips. One whole WebKit test skipped. A separate evaluation lost its execution context. The coverage check exited 1. |
| arm64                         | Dev mobile, same three iPhone cases as amd64   |          3 / 0 / 0 | All three passed on the native Linux architecture.                                                                                                                         |
| amd64, emulated on arm64      | Dev mobile, filtered to the three iPhone cases |          0 / 3 / 0 | All three hit 30-second application waits. The browser logs and timeouts do not establish a renderer crash.                                                                |

A headless WPE control rendered plain HTML and opened the styled dev app. The containers’ cgroup OOM-kill counters were zero at inspection. The cause of the renderer failures remains unresolved. The local runs covered the listed suites only. Native x64 evidence comes from the archived GitHub runner. The local inventory exposed no physical mobile device or linked Windows host.

For a comparable run, use a clean checkout and the pinned Playwright image above. Install with `npm ci --ignore-scripts --no-audit --no-fund`, then `node scripts/patch-dependencies.mjs`. Set `GITHUB_SHA` before build or dev startup, and set `CUTOUT_REQUIRE_E2E=1`, `CUTOUT_EXPECT_COMMIT` and `APP_URL` for the tests. Use the production server for routes, ingest and mobile, or the Vite dev server for formats. Save the uncolored npm output and its exit code. Replay with `node scripts/linux-ci.mjs --verify-skips LOG SUITE COMMAND_EXIT`. For an advanced run with actual models, append `--real-models` to the replay command. The verifier requires zero skips and exactly one pass for each of the ten named integrity cases.

The revised wrapper and verifier passed all 36 focused tests (`node --test scripts/linux-ci.test.mjs scripts/native-decoders.test.mjs`) on Linux arm64. Local raw log SHA-256 receipts include `a729ba9debae12c30dfd727c43b10657a6c4532f5262b87802947fda4514b20a` for the original formats run and `413247d6fddb81d9095c79e5ee04db87f686bc8b49222e50e6baab34e3893d07` for the checked formats run.

## Graphics and encoder follow-up

At the harness checkpoint `74af885`, all seven previously omitted graphics checks passed using a verified SwiftShader fallback adapter on Linux arm64. Regular Chromium still reported no adapter. The focused harness passed 40/40. Chromium exercised the unsupported HEIC export refusal and WebKit successfully encoded a control before refusing corrupt bytes.

The full formats run recorded 33 passes and one named WebKit closure. npm exited zero and the strict verifier exited one. CPU painting and single-thread painting both left WPE crashes. One local core identified a SIGSEGV on the compositor thread in libWPEWebKit. The runner recorded zero cgroup OOM kills. This locates the local fault and leaves the underlying cause on hosted x64 open.

## Headed WebKitGTK comparison

On November 28 UTC the pinned Noble arm64 image ran the same browser assertions against application commit `74af885` with Playwright 1.63.0, revision 2359. The trial passed `headless: false` to WebKit launches and persistent contexts under `xvfb-run -a`. The running process was `/ms-playwright/webkit-2359/minibrowser-gtk/bin/MiniBrowser`. WPE closure handling was disabled for GTK, so any GTK closure would fail the test. Chromium retained its normal launch configuration.

| GTK trial                                                                                 | Passed | Failed | Skipped |
| ----------------------------------------------------------------------------------------- | -----: | -----: | ------: |
| Production ingest pending native encoding lifetime and linked pending native export cases |     13 |      0 |       0 |
| Full dev formats suite                                                                    |     33 |      0 |       0 |
| Full dev formats suite through the candidate CI launcher                                  |     32 |      1 |       0 |
| Production routes                                                                         |      2 |      0 |       0 |
| Dev UI audit, including nine persistent WebKit cases                                      |     25 |      0 |       0 |
| Production mobile emulation                                                               |      3 |      1 |       0 |

In the iPhone mobile case, the brush stroke and alpha checks passed. After switching to an 844 × 390 viewport, the brush dialog failed the assertion that all its edges fit within the viewport. The Android control and both iPhone share cases passed. The strict verifier rejected the mobile suite. This was an assertion failure with no reported renderer crash. The initial formats trial passed. The candidate CI launcher run lost the execution context during the mixed-browser AVIF workspace test. Its log does not establish the cause. Required CI still used headless WPE at the time of that trial.

Separately, the full WPE formats run recorded in `74af885` served application commit `154fe84`, passed 33 tests and lost one WebKit target. The strict verifier exited 1. Earlier WPE production ingest trials still failed with Skia CPU rendering or one painting thread. A WPEWebProcess core recorded SIGSEGV on the compositor thread. The cause of the historical hosted x64 failures remains unverified.

To reproduce the WPE diagnostic, start the matching Vite dev server, set `APP_URL`, `CUTOUT_REQUIRE_E2E=1` and `CUTOUT_EXPECT_COMMIT`, and run the complete formats suite once with the ordinary Linux launcher.

```bash
export RUNNER_TEMP="$(mktemp -d)"
bash scripts/linux-ci-suite.sh formats
```

The wrapper preserves the raw output at `$RUNNER_TEMP/test-formats.log` and fails on either a test failure or an undeclared skip. SHA-256 receipts for the GTK trial are `10c8df5c6e7c1fc16d9978b6834eebfc37f3b025cfd4b383b00106fa3d168826` for the initial formats trial, `3c74fdcc95797bd4ec0b40f8ae0e48643ae7d94acce955b574941f865d464d93` for the candidate launcher formats run and `f8a9cb183296c9784ce0802e047dfe015e6fab568d8719440e3e750e0e762c36` for mobile.

## Frozen 0.1.0 candidate

The ordinary Linux ARM64 Playwright Docker run on `cb7f733ab664cff9f9de16fd5c18c114d0ebe02e` produced these strict results. The local host was an Apple Silicon Mac. The amd64 container boot check in the release rehearsal used emulation. Hosted GitHub Actions on x64 has not run this commit.

| Suite             | Passed | Failed | Skipped | Observation                                                                                             |
| ----------------- | -----: | -----: | ------: | ------------------------------------------------------------------------------------------------------- |
| Mobile emulation  |     10 |      0 |       0 | The changed short-screen editor paths passed.                                                           |
| Formats           |     30 |      0 |       1 | A WPE encoder renderer closed. The strict verifier rejected the skip.                                   |
| Production routes |      1 |      1 |       0 | Chromium navigated the aliases. The WPE page crashed during navigation.                                 |
| Production ingest |     76 |     19 |       3 | Multiple WPE launch, cancellation and native-export cases lost their page, including three named skips. |
| UI audit          |     23 |      1 |       1 | WPE lost a target during saved-workspace and download checks.                                           |

Both job environments installed dependencies and the production build passed. These selected suites establish a reproducible Linux gate failure. They are not a complete CI matrix.

Independent follow-up on Linux ARM64 at `cb7f733` reproduced a WPE page-process crash in 13 of 16 isolated pixel-suite runs and in all three full format runs. The AVIF encoder produced valid bytes before one later operation lost the page. The traced browser processes exited normally. A page-process core recorded SIGSEGV, and stripped symbols prevent identification of the precise WebKit function. The DMABUF atlas and vblank timer settings tested in this follow-up both continued to crash. Missing encoded outputs also prevented the associated cross-decoder comparisons. The strict coverage requirement remains in place.
