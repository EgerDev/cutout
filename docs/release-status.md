# Release candidate status

The source is public at <https://github.com/EgerDev/cutout>, published as one squashed
snapshot of the private development tree. No version has been tagged or released, and
production hosting has not been set up.

## Current public-source verification

The 0.1.0 candidate is identified by the Git commit in its build manifest. The public baseline was `3b18556a3f67658849967cd1350c47859dc2b0e9`. See the [candidate acceptance record](release/ACCEPTANCE.md), [current platform evidence](release/COMPATIBILITY.md) and [test receipts](release/PROGRESS.md).

## Historical verification

The following receipts predate the release-readiness branch. Their browser versions, source identity and environments differ from the current verification.

| Environment                               | Recorded result and limits                                                                                                                                                                                                                                                                                              |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Native macOS arm64, Apple hardware WebGPU | Clean install/build/server and relevant browser suites passed. All ten named integrity cases passed. The retained-session removal-to-depth workload completed within the declared 6 GiB budget. Installed Safari automation and VoiceOver speech were unavailable.                                                      |
| Linux x86_64 containers                   | Unit/server and supported browser scopes, model mirror, production Caddy stack, local restart/rollback and artifact checks were exercised. WPE-WebKit renderer/codec stress crashes and missing fp16 hardware remain recorded environment limits; the complete Linux matrix is not described as an exception-free pass. |
| Native Windows x64                        | Native build/server and Chromium scopes passed. GPU-less fp16 cases, Windows WebKit without OffscreenCanvas, missing HEIC/AVIF encoders and speech capture without an audio endpoint remain limitations.                                                                                                                |
| External HTTPS site                       | A deployment on the intended domain/operator configuration has not been verified. Local container HTTPS/restart/rollback evidence does not establish external hosting.                                                                                                                                                  |

The integrated verification reported 1,118 strict units, with additional focused
harness regression checks. Raw platform logs and private datasets are retained
outside the source distribution. Emulation, software WebGPU and accessibility-tree
inspection are narrower evidence than physical hardware or spoken assistive
technology. Codec exports remain capability-gated.

## Source and license scope

Eligible original application/engine code is MIT. Third-party software, model
weights, codec/metadata corresponding sources and notices retain their own terms.
The current generated sample and its thumbnail/share-card/HEIC derivatives have
recorded provenance. See [provenance.md](provenance.md), root `NOTICE`, and
`public/sample-provenance.md`.

The local OCI rehearsal identifies the pinned Node/Alpine base and produces a corresponding-source bundle. Public image distribution is held for review of base-image notices and source delivery. The tag workflow publishes source and standalone server artifacts. See
[provenance.md](provenance.md#container-base-image).

The exact Xenova Swin2SR 2×/4× converted-model publisher terms remain unresolved.
New upscaling jobs and mirror downloads of those two conversions are disabled. Earlier saved, already-enhanced results remain accessible. The [model audit](release/MODEL_AND_LICENSE_AUDIT.md) records the publisher evidence and the separate training-data question for BiRefNet.

Publication snapshots exclude original private Git history, internal audit/agent
records and restricted benchmark material. The original private repository and
evidence remain preserved. A clean snapshot does not revoke a credential from old
history or authorize making that original repository public.

## Release and hosting

Tests and artifact packaging can run outside GitHub Actions. Hosted CI runs on the public
repository. On its Linux runners WPE WebKit can crash mid-test in any suite that renders
the app. The CI coverage check fails on a skipped WebKit leg or a browser assertion failure.
The independent local macOS WebKit checks use Apple hardware and Playwright’s WebKit build. [Linux verification receipts](release/LINUX_VERIFICATION.md)

No release, signature or GitHub-generated attestation exists yet.

A release needs an exact source/build identity, source/output archives, full
source/build SBOM, checksums, accurate notes and final publication authorization.
Do not push a version tag merely to prepare one: the existing version-tag workflow
attempts publication. This cleanup does not execute it.

For a hosted copy, follow [DEPLOYMENT.md](../DEPLOYMENT.md), set the intended
build-time origin/operator/contact/model-host values, and verify the actual HTTPS
site before launch. No paid CI service is required for local use or verification.
