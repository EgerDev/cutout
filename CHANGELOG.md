# Changelog

All notable changes to Cutout are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [0.1.0] - unreleased

First public release.

### Added

- Background removal in the browser (BiRefNet lite, or ISNet on low-memory devices without
  WebGPU), with a colour-key path for flat art.
- Brush, subject pieces, colour edits, backgrounds, shadows, framing
  presets, history.
- Exports to PNG, JPEG, WebP, BMP, AVIF and HEIC (where the browser can encode them) and
  SVG for flat art; ZIP batches, contact sheets and sprite sheets.
- Graphite is the default dark theme. Choose Paper in the header for a light theme.
  The browser remembers the choice.
- Optional saved workspace in the browser.
- URL launch parameters (`?src=`, `preset`, `format`, `bg`, `download`, `name`).
- MIT licence for original application/engine code, scoped third-party notices,
  corresponding codec/metadata source, security policy and contribution guide.
- New AI-generated sample photograph with traceable derivatives, including the
  HEIC test fixture; share card generated from Cutout's actual result.

### Changed

- A consistent workbench across editing tools, dialogs, export and image information;
  labelled mobile actions and sheets that keep the image visible.
- Task-based guide and reference pages, keyboard-operable export choices, clearer
  loading states, and motion that respects reduced-motion settings.
- Complete source SBOM includes the server build graph; Nitro's optional cache peer
  now resolves without invalid dependency entries.
- Expand / contract uses a sliding window to adjust alpha, and the edge cleanup clears
  transparent pixels faster. The [12 MP comparison](docs/release/PERFORMANCE.md#edge-edit-implementation-comparison)
  times those two pixel passes. Export encoding was outside the measurement.

### Fixed

- Pressing a button, hovering the sample and opening editor disclosures respect reduced-motion preferences.

- Model preparation has a bounded wait and caller cancellation, with safe retries
  and late-result disposal. Cancelling the wait preserves work used by another caller.
- Stop background removal without discarding finished cutouts, then Retry or Resume
  stopped images. Late results cannot replace a requested retry.
- Partial model downloads retain their Retry action and valid cached files; saved or
  linked formats unavailable in the current browser keep a keyboard entry to the format picker.
- Depth preparation skips unsupported fp16 on compatible WebGPU adapters.
- Depth recovers from failed or hung page-runtime initialization in a fresh worker,
  preserving its dtype fallback order and bounded session ownership.
- Linux CI distinguishes its ten named opt-in integrity cases from required tests;
  the strict real-model lane propagates its profile and environment explicitly.
- Third-party notices cover the generated server framework and its runtime versions.
- Corresponding-source archives download with their exact compressed bytes and correct MIME;
  generated route manifests use portable relative paths.
- Narrow Batch rows keep actions clear of names, and reduced-motion progress fills stop easing.
- Forced-colour themes retain selection and progress marks; Batch ZIP toggles keep a stable name that identifies their image.
- Retry and Dismiss hand keyboard focus to the next workspace action when their button disappears.
- Photographs no longer keep faint floor/contact shadows as a halo around subjects
  (e.g. under chair legs and caster wheels): partial-alpha pixels that are a
  near-uniform darkening of the local backdrop in a flat area are attenuated.
  Scans and flat art are unaffected.
- “Download original, cleaned” no longer refuses JPEGs that carry data after the image
  (HDR gain maps, depth maps and motion clips from phone cameras): that trailer is removed
  with the metadata, and the result is still verified before anything is saved. A notice
  says when a second picture or a clip was removed this way.
- Launch links (`?src=`) accept images served as `application/octet-stream` or
  `binary/octet-stream`, as object storage does; the file is still typed from its bytes.
- Selecting the image that is already open keeps its Info details, so the cleaned-original
  download stays available.

### Security

- Updated Zod and the affected URI/Lighthouse tooling dependencies within compatible
  ranges. Oversized saved workspaces are rejected before visiting their items.
- Removing metadata fails closed: if Cutout cannot clean a file, nothing is saved.
- SVG files are rasterised before use.
- Drawing and TIFF parsers have size and work limits.
- Links that load an image from another site ask for confirmation first.
- The server sends a Content-Security-Policy and answers unsupported methods with 405.

### Distribution

- The first release ships source and standalone Node archives. Docker builds remain available from the checkout. The release rehearsal verifies both Linux image architectures and collects corresponding source for their Alpine base.

### Model availability

- Description-based selection is unavailable pending confirmation of model-weight permissions.
- Enhance (Swin2SR 2× and 4×) is withdrawn: the pinned Xenova conversions state no licence of
  their own. Nothing downloads, prepares, mirrors or runs them; their notices and pins remain
  as provenance, earlier cached files can still be cleared, and export resizing stays local.
