# Cutout 0.1.0 acceptance

**Conditional go for a local release candidate. Hold public publication.** The candidate is a weight-free source archive, prebuilt Node server and two Linux OCI platform images. Its build manifest names the exact Git commit, source archive, output archive and two CycloneDX inventories. The checksum file and OCI index digest identify the deliverables. The technical decision applies only to artifacts with a successful rehearsal for that commit.

| Area                  | Acceptance evidence and limits                                                                                                                                                                                                                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Removal               | BiRefNet Lite on native Apple WebGPU, ISNet on real WASM and color-key processing were exercised. Glass, faint subjects and fine filaments can need manual refinement. Compare and Brush remain available. [Quality](QUALITY_BENCHMARKS.md)                                                                                     |
| Resources and privacy | Timings and model traffic were measured on one M4. Repeat, Stop, Retry and reset were exercised. Fresh offline startup requires a reachable app server. [Performance](PERFORMANCE.md)                                                                                                                                           |
| Editing and export    | The browser suites cover file, drop, paste and consented URL workflows, editing, session recovery, metadata removal, capability-gated formats and batch outputs. Phone landscape canvases and WebKit controls received specific fixes. [Product audit](PRODUCT_AUDIT.md) · [Progress](PROGRESS.md)                              |
| Licensing             | Original Cutout code is MIT. Historical Apache grants, BG0 attribution, upstream notices and codec/metadata sources are retained. The pinned decoder rebuild matched. Swin2SR stays withdrawn. Commercial training-data questions for removal weights remain disclosed for mirror operators. [Provenance](../provenance.md)     |
| Platforms             | Mac and Linux results have distinct scopes. Hosted baseline logs contain Linux WPE omissions. Physical mobile, current native Windows and spoken screen-reader output remain unverified. [Compatibility](COMPATIBILITY.md) · [Linux results](LINUX_VERIFICATION.md)                                                             |
| Distribution          | Build twice from the clean source archive, verify every packaged file against its inventory, boot the extracted server and both OCI platforms, then rehearse rollback. The local evidence directory retains the commands’ exit statuses, checksums, Git identity and release notes. [Rehearsal procedure](RELEASE_CHECKLIST.md) |

## Conditions for publication

1. Require a successful CI run on the commit to be tagged, including strict Linux browser coverage. Treat a renderer crash or missing required browser run as an open gate. A historical green Actions badge does not satisfy this condition.
2. Verify each distribution against its own checksum manifest and immutable image digest. The local identifiers below cover the rehearsal on its recorded host and origin. On authorized archive publication, verify the hosted artifacts against the signed SHA256SUMS. BuildKit adds per-run attestation metadata. A change to the commit or build-time site configuration requires a new rehearsal.
3. Obtain the owner's explicit authorization before tagging or publishing. Registry promotion and GitHub OIDC attestations can be verified only after the authorized workflow runs. For a hosted launch, verify public DNS, TLS, headers, operator configuration and an actual removal on the intended domain.
4. The first release is archive-only. The local OCI rehearsal covers both architectures. The tag workflow has no registry login or package-write permission. Base-image notice delivery and corresponding-source terms require review before public image distribution can be enabled. [Container provenance](../provenance.md#container-base-image)

No public image, model mirror, site deployment, tag or release was created during this local rehearsal.

## Frozen local rehearsal · 2026-11-28 UTC

The reviewed 0.1.0 source is `cb7f733ab664cff9f9de16fd5c18c114d0ebe02e` on the local `release/candidate-0.1.0` branch. It descends from the public baseline through two release-automation commits. The engineering branches and their sign-offs are outside that ancestry. A contributor who can personally certify the Developer Certificate of Origin must supply the sign-off required by CONTRIBUTING before upstream integration. A resulting new commit needs its own verification.

Two clean builds on macOS ARM64 with Node 24.22.0, npm 11.19.1 and an unset SITE_URL produced identical checksum manifests. Independent comparison matched the bytes, modes and timestamps of all 447 source members to the exported Git tree and the source SBOM. Both CycloneDX inventories passed schema and reference validation. Each Linux image contained all 377 inventoried application files. Both architectures served the recorded commit. Standalone and isolated HTTPS Compose checks exercised a previous local 0.1.0 build, this candidate and rollback to the previous build.

| Subject                 | SHA-256                                                            |
| ----------------------- | ------------------------------------------------------------------ |
| Source archive          | `6a788251d210446c02aabc8eda4621cc4af670e119962844a272e4966a48eba6` |
| Prebuilt server archive | `5f0339479d7d5b81c3ef2d4f0158825bed939aba171ec4e27bc7c11c3b68ce13` |
| Local OCI index         | `0c8436ec5375c0edc351f86b9f2b87ba232ffaf2adbeea8b8ee398fced8ac85b` |

The first frozen format run at `af60ab0` exposed an invalid blank-frame test. On macOS Chrome, creating an ImageBitmap from an OffscreenCanvas without a rendering context threw before the pixel verifier could inspect it. The HEIC fallback decoded the healthy bytes. Allocating a 2D context in the test produced the intended transparent bitmap. At the candidate commit all 35 Mac format tests passed. Both Chrome and WebKit refused blank and corrupt HEIC, displayed the export error and kept the saved flag clear. The candidate's application code is identical to `af60ab0`.

The strict Linux ARM64 formats run failed on a WPE WebKit renderer closure. The raw command reported 30 passes and one skip. The coverage verifier rejected the named encoder skip. This failure prevents a public GO. Hosted CI on the intended release commit, the required contributor certification and explicit publication authorization remain outstanding.

## Archive-only release candidate · RC3

**Conditional GO for local evaluation. NO-GO for public release.** The frozen source is `9ce5a1190f4cdb5d9aadd830076fe3f0f213b964` on `release/0.1.0-rc3`. The version remains 0.1.0. This candidate's potential public distribution consists of the source and standalone server archives, source and runtime CycloneDX inventories, build manifest and SHA-256 checksums. The workflow has no registry login or package-write permission. The prepared OCI index and Alpine sources are for local review.

| Subject                        | SHA-256                                                            |
| ------------------------------ | ------------------------------------------------------------------ |
| Source archive, 449 files      | `b5bacf8d573eea08e3c76064855308eeda1c2ad09d86d71f390b689a06d9833e` |
| Standalone server, 377 files   | `e1d1dda880761567a0b20c04f8fce0f755afc1f1b1776a06b82d80679aa8ffab` |
| Local OCI index                | `fc7ab9f84728f7a7b665b4f75cd05ce11e5aa3dd28cd23a17f1c84a60b69a8ce` |
| Local base-image source bundle | `5439b86be6e0c8fb2e3a5c5a8e90e9a430c56ff9c56ecf8b7d6877d620c0faf5` |

Two clean macOS builds reproduced the complete release checksum manifest. A separate Linux ARM64 build from the frozen Git tree reproduced both archives and both SBOMs byte-for-byte with Node 24.22.0 and npm 11.19.1. The build manifests record their individual platform. Both packaged Linux architectures verified every application file, booted and returned the candidate commit. The isolated HTTPS Compose stack upgraded from the retained `ece283a` image and rolled back to it. A separate ARM64 Dockerfile build booted the same source commit. A real Docker save of that image and the dual-architecture rehearsal yielded the same inventory of Alpine package sources.

The sorted release file checksums and the two SBOMs validated locally. The serial unit run passed 1,173/1,173 with zero skips. The final Linux ARM64 formats run recorded 30 passes and two skipped WPE subtests. Its strict verifier failed. An ordinary npm exit of zero for that run does not satisfy the release gate.

Outstanding public gates include strict browser CI on the release commit, DCO certification by an authorized contributor, and explicit authorization to publish. An archive release would use its own hosted build attestations. Public image promotion stays disabled pending base-image notice and source-delivery review. A hosted launch additionally needs real DNS/TLS and deployment verification. Installation on a physical phone, installed Safari automation and spoken screen-reader output remain unverified.
