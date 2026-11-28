# Release task ledger

Public baseline `3b18556a3f67658849967cd1350c47859dc2b0e9`. The numbered phases below have acceptance criteria and a reviewer. See [progress](PROGRESS.md) for verification and [decisions](COUNCIL_DECISIONS.md) for scope.

| Phase and priority               | Engineering owner | Independent review             | Depends on      | Acceptance evidence / next action                                                                            |
| -------------------------------- | ----------------- | ------------------------------ | --------------- | ------------------------------------------------------------------------------------------------------------ |
| 1. Public baseline · P0          | Astra             | Grok                           | Public HEAD     | Fresh install, strict unit, lint, build and server checks. Recorded in progress.                             |
| 2. Research · P1                 | Astra             | Grok research, Opus review     | Model revisions | Source-linked competitor and rights inventory. Evaluate actual user pain and rights separately.              |
| 3. Release scope · P1            | Astra             | Opus and Grok                  | 1–2             | Decisions explain retention, gating and deferral.                                                            |
| 4. Licensing · P0                | Opus              | Grok and Astra                 | 2               | Every enabled model has adequate provenance. Exclude unclear weights from preparation, inference and mirror. |
| 5. Quality · P1                  | Astra             | Grok                           | 1               | Report all fixture outcomes, providers, fallback and difficult photos.                                       |
| 6. Reliability · P1              | Opus and Astra    | Independent engineering review | 1               | Exercise import to export, persistence, interruption and metadata paths.                                     |
| 7. Performance · P1              | Astra             | Grok                           | 1, 5            | Hardware, repeatability, resource measurements and before/after evidence for optimizations.                  |
| 8. Editor and accessibility · P1 | Opus              | Astra                          | 1, 6            | Inspect rendered editor and test keyboard, mobile layout and focus.                                          |
| 9. Compatibility · P1            | Opus              | Astra                          | 4, 8            | Report supported and unavailable native environments and test skips.                                         |
| 10. Security · P0                | Astra             | Grok                           | 1, 4            | Verify model bytes, trust boundaries, advisory/PR triage, privacy and release controls.                      |
| 11. Documentation · P1           | Opus and Astra    | Grok                           | 2–10            | User-facing descriptions match verified functionality.                                                       |
| 12. Packaging · P0               | Astra             | Independent artifact review    | 4, 10, 11       | Local archives, checksums, SBOM, notices, identities, container and extracted-app checks.                    |
| 13. Acceptance · P0              | Astra             | Opus and Grok                  | 1–12            | Give a disposition for the exact candidate, with evidence and open gates.                                    |

## Disposition by phase

| Phase | Status and evidence                                                                                                                                                                                           |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1–3   | Baseline reproduced. Research and scope decisions recorded in [progress](PROGRESS.md), [competitive research](COMPETITOR_RESEARCH.md) and [council decisions](COUNCIL_DECISIONS.md).                          |
| 4     | Swin2SR withdrawn from every new inference and mirror path. Original MIT grant retained. [Model and license audit](MODEL_AND_LICENSE_AUDIT.md)                                                                |
| 5–7   | Visible quality limits, measured processing and resource costs, and the recovery-predicate regression documented. [Quality](QUALITY_BENCHMARKS.md) · [Performance](PERFORMANCE.md)                            |
| 8–9   | Desktop and phone-layout findings tracked in the [product audit](PRODUCT_AUDIT.md). Limits on physical-device and assistive-technology coverage remain explicit. [Compatibility](COMPATIBILITY.md)            |
| 10–11 | Reviewed lockfile, patches, trust boundaries and GitHub settings. Published-source installation and removal instructions, license inventory and editor screenshot updated. [Security review](SECURITY.md)     |
| 12–13 | Evidence for each build is tied to its manifest. Local packaging, verification and external publication gates are described in [acceptance](ACCEPTANCE.md) and the [release checklist](RELEASE_CHECKLIST.md). |
