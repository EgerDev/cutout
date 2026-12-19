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

## Ten follow-up features

| Feature                   | Where to try it                     | What to check                                                                                                    |
| ------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Saved styles              | Adjust → Saved styles               | Apply named colour, background and framing settings to an image or batch. Brush edits and logos remain separate. |
| Multiple sizes per export | Batch → Output sizes                | Include square, portrait and story in one ZIP. Review clipping warnings for each size.                           |
| Custom batch filenames    | Batch → Filename pattern            | Combine `{name}` and `{n}`. Expand the final names for the selection or whole batch.                             |
| Standalone mask           | Download format → Mask              | Check a grayscale PNG in source coordinates, including soft alpha and brush work.                                |
| Variants                  | Adjust → Variants                   | Keep a temporary version per image, compare both edits side by side and undo a restore.                          |
| Portable projects         | Save workspace → Save project       | Open a `.cutout` file in an empty workspace without enabling autosave.                                           |
| Product safe areas        | Framing & presets → Show margin     | Check suggested margins for Product, Amazon, Etsy and eBay. Fit to margin resets scale and rotation.             |
| Sticker outlines          | Adjust → Sticker outline            | Change stroke width, colour and padding while keeping the output dimensions.                                     |
| Logo layer                | Adjust → Watermark                  | Add a local logo, set its position, size, inset and opacity, then copy it to selected images.                    |
| Offline restart           | On-device models → Save app offline | Download the required models separately, verify them and restart at the site root without a connection.          |

Styles stay in this browser and exclude image backgrounds. Projects include originals and
metadata along with the current edits. Limits are 15 raster images, 250 MB total, 8 MB
of settings and 100,000 brush and selection points. Temporary variants and undo history
stay in memory. Product margins are Cutout suggestions, not marketplace requirements.

## How to verify

Use Node 24 and the installation steps in the [contributing guide](../CONTRIBUTING.md).
Run `npm run test:unit`, then start `npm run dev` and run `npm run test:editor` in another
terminal. The added browser tests use generated images and check exported pixels,
stroke replay, touch and keyboard input, selection and ZIP entries. Mobile viewport
checks use browser emulation.

For offline verification use a production build and `CUTOUT_OFFLINE_MODEL=1 node --test scripts/browser-offline.mjs`
with `APP_URL` pointing to the server. The tests exercise a browser restart, model verification,
PNG download, damaged and evicted data, repair, update and rollback.
