# Cutout feature review · 18 December 2026

I checked the editing, export and saved-workspace flows at `c6955bf` against the
[product audit](release/PRODUCT_AUDIT.md) and the
[November competitor review](release/COMPETITOR_RESEARCH.md). The priorities below
are based on tasks a person can complete in the editor. The review uses the
repository’s research and local tests. It does not measure competitor quality or
user demand.

## What changed

The first priority was to let people finish a product image without leaving Cutout.
The second was to make repeated edits quicker and easier to check.

| Previously missing                             | Where to try it                                | What to check                                                                        |
| ---------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------ |
| Subject-only lighting and colour               | Adjust → Subject light & colour                | Change exposure, contrast, saturation or warmth. The background stays the same.      |
| One-click looks with previews of your subject  | Adjust → Subject light & colour                | Try Bright, Warm or Mono. Neutral resets the four sliders.                           |
| Compare colour edits without losing the values | Apply subject adjustments                      | Toggle the changes off and on. The switch also affects export.                       |
| Exact brand colours                            | Adjust → any solid background → Background hex | Paste a three- or six-digit hex value and press Enter.                               |
| Preset gradients with reversible stops         | Adjust → Gradient                              | Choose a preset, swap colours and adjust the angle.                                  |
| Replacement background crop and zoom           | Adjust → Image                                 | Zoom up to 300%, drag on the thumbnail or position the crop with sliders.            |
| Background-only mirroring                      | Adjust → Image → Mirror image                  | Reverse a scene while keeping text on the subject readable.                          |
| One-click subject alignment                    | Framing & presets → a fitted preset            | Pick one of nine positions. Movement depends on available space on each axis.        |
| Quarter turns                                  | Framing & presets → rotate buttons             | Rotate by 90° while keeping the existing fine adjustment.                            |
| Adjustable brush flow                          | Brush → Flow                                   | A single light stroke has limited strength even when it overlaps itself.             |
| Straight-line mask editing                     | Brush → Line or Shift-click                    | Connect endpoints with a mouse or touch. Drag to aim before releasing.               |
| Keyboard brush placement                       | Brush → Line → focus canvas                    | Aim in one- or ten-pixel steps and press Enter to commit.                            |
| Live removed-area overlay during a stroke      | Brush → Mask                                   | Inspect removed pixels in red without applying the edit.                             |
| Filename search in a batch                     | Batch → search                                 | Isolate a group of products by name.                                                 |
| Batch filters by processing status and quality | Batch → status filter                          | Separate ready files, warnings, failures and pending checks.                         |
| Natural filename sorting and priority review   | Batch → sort                                   | Review frame2 before frame10 or show problem files first. ZIP order stays unchanged. |
| Selection across filtered views                | Batch → Select visible                         | Keep hidden selections when changing filters and check the count before exporting.   |

The [Paper study](https://app.paper.design/file/01M5PM8NTY44CHNPMKVNG630AQ/p-2-1/a3V6)
shows the two new adjustment groups. The application uses each image’s own
pixels for its look previews. No new model, account, telemetry or storage service is needed.

## What is still missing

These are proposals, in the order I would investigate them. Each has a concrete acceptance check.

| Priority | Feature                   | Acceptance check                                                                                         |
| -------- | ------------------------- | -------------------------------------------------------------------------------------------------------- |
| 1        | Saved styles              | Reuse a named combination of light, background and framing on a new batch without copying brush strokes. |
| 2        | Multiple sizes per export | Produce square, portrait and story versions in one ZIP and flag any clipped subjects.                    |
| 3        | Custom batch filenames    | Preview the exact names before download, including duplicate handling.                                   |
| 4        | Standalone mask export    | Download a grayscale PNG that preserves soft alpha and matches the source coordinates.                   |
| 5        | Variants of one cutout    | Compare two edits side by side without rerunning removal or duplicating source bytes.                    |
| 6        | Portable project files    | Restore an editable project on another device with no account and explicit size limits.                  |
| 7        | Product safe areas        | Preview platform-specific margins and catch unsafe crops before export.                                  |
| 8        | Sticker outlines          | Apply an outside stroke with adjustable width, colour and padding around fine edges.                     |
| 9        | Logo or watermark layer   | Place a local logo at a consistent size and inset on selected outputs.                                   |
| 10       | Offline restart           | Reopen the application without a connection and clearly identify which models are available.             |

Saved styles and multi-size exports would remove the most repeated setup in a
catalogue workflow. Offline restart needs separate testing for cache integrity,
updates, eviction and recovery before it can be promised.

## How to verify

Use Node 24 and the installation steps in the [contributing guide](../CONTRIBUTING.md).
Run `npm run test:unit`, then start `npm run dev` and run `npm run test:editor` in another
terminal. The added browser tests use generated images and check exported pixels,
stroke replay, touch and keyboard input, selection and ZIP entries. Mobile viewport
checks use browser emulation.
