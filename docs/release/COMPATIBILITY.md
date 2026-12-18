# Browser and device compatibility

The 2026-11-27 checks covered baseline `3b18556` and the frontend audit branch through
`8686195`. The release line incorporated those fixes at `af60ab0`. Each result below
identifies the environment used in that audit. The supported-browser promise is in the
[README](../../README.md#supported-browsers); the
recorded platform receipts are in [../release-status.md](../release-status.md). This file
adds the frontend/UX evidence from [PRODUCT_AUDIT.md](PRODUCT_AUDIT.md) and names what
was not observed.

Evidence levels, strongest first: **device** (physical hardware, real browser),
**native** (the shipping desktop browser on this machine), **engine** (Playwright's build
of the same engine), **emulated** (an engine with a phone viewport, touch and user agent).
Nothing below is device-level.

## Machine

macOS 27.0.1, Apple M4, 16 GiB. Installed: Google Chrome 157.0.8103.40, Safari 27.0.1.
Playwright 1.63.0 with Chromium 153.0.8010.12 and WebKit 26.6.

## What each engine offered

Read from the running production build after a cutout (`window.__cutoutTest`, the Download
format menu and feature checks the app itself makes).

| Engine (level)                                       | WebGPU adapter | Cross-origin isolated | Save picker | Share | Export formats offered                                           |
| ---------------------------------------------------- | -------------- | --------------------- | ----------- | ----- | ---------------------------------------------------------------- |
| Chrome 157, macOS (native, headless)                 | yes            | yes                   | yes         | yes   | PNG, WebP, AVIF, HEIC, JPG, BMP, SVG                             |
| Playwright Chromium 153 (engine)                     | no             | yes                   | yes         | no    | PNG, WebP, AVIF, JPG, BMP, SVG                                   |
| Playwright WebKit 26.6, desktop (engine)             | yes            | yes                   | no          | yes   | PNG, AVIF, HEIC, JPG, BMP, SVG (no WebP encoder)                 |
| Playwright WebKit 26.6, iPhone 13 profile (emulated) | yes            | yes                   | no          | yes   | PNG, AVIF, HEIC, JPG, BMP, SVG; dock shows Share instead of Copy |
| Chrome 157, Pixel 7 profile (emulated)               | yes            | yes                   | yes         | yes   | PNG, WebP, AVIF, HEIC, JPG, BMP, SVG                             |

Formats are capability-gated at run time, so these lists describe this machine, not every
copy of each browser.

## Workflows

| Workflow                                                      | Chrome (native)                 | WebKit (engine)                                 | Phone profiles (emulated)                | Notes                                                                                                         |
| ------------------------------------------------------------- | ------------------------------- | ----------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Start screen, keyboard order, focus ring                      | pass                            | pass                                            | pass                                     | Tab order follows the visual order                                                                            |
| Model download + photo cut (BiRefNet)                         | pass, ≈14 s cold                | not run                                         | not run                                  | Real model only in Chrome; other engines used the flat-art (colour-key) path, which skips the model           |
| Flat-art cut, Adjust, Info, Download menu, batch of 3         | pass                            | pass                                            | pass                                     | axe clean apart from A11Y-03                                                                                  |
| Compare slider by pointer and arrow keys                      | pass                            | not run                                         | not run                                  | `aria-valuetext` reads "65% original, 35% result"                                                             |
| Brush and Choose subject, portrait                            | pass                            | pass                                            | pass                                     |                                                                                                               |
| Brush and Choose subject, phone landscape                     | pass at 1024×480 (side-by-side) | pass (iPhone 13/SE landscape profiles)          | pass after `8c31365` (was 2 px canvas)   | Canvas 280–320 px with Apply in view; 320×256 scrolls to Apply                                                |
| Form fields (selects)                                         | 40 px styled                    | 40 px styled after `ef540a6` (was 21 px native) | 44 px after `ef540a6` (WebKit was 23 px) | Chevron drawn from the muted token; native under forced colours                                               |
| Reading pages (Guide, Library, Privacy, Terms, Licenses, 404) | pass                            | pass                                            | pass                                     | Light and dark                                                                                                |
| Download a file                                               | not completed by script         | not run                                         | not run                                  | Chrome opens the system save picker; the committed suites remove `showSaveFilePicker` to test the anchor path |

## Viewports exercised

1440×900, 1280×720, 1280×800, 820×1180 (touch), 412×839 (Pixel 7), 390×664 (iPhone 13),
320×640, 844×390 (touch), plus the height probe at 1366×600, 960×540 (1920×1080 at 200%),
1024×480 and the iPhone SE, iPhone 13, Pixel 7 and iPad Mini landscape profiles.

## Not observed

- iOS and iPadOS Safari on any device or simulator (no simulator runtime installed).
- Desktop Safari itself: `safaridriver` could not attach (`session not created … timed out
while connecting to a Safari instance`).
- Spoken VoiceOver, TalkBack or NVDA output.
- Firefox: Playwright's Firefox failed to launch here; rely on `browser-firefox-worker.mjs`
  and the platform receipts in release-status.md.
- Samsung Internet, Android Chrome on hardware, Windows and Linux desktops (see
  release-status.md for the earlier Windows and Linux receipts).
- Physical touch: gestures were synthesized by Playwright (`tap`, `touchscreen`).

## Additional native browser check

Headed Microsoft Edge Stable 158.0.4370.45, running ARM64 on the M4, imported the local project sample, removed its background with Apple WebGPU and downloaded a transparent 1024 × 1365 PNG on release-preparation build `fceafbc` (outside the release line). The file contained 35,120 partially transparent pixels. The test exercised the browser download fallback. The native Save dialog remains unverified. [Run details](PROGRESS.md)

## Reduced motion and final browser receipts

The macOS walkthrough of `ece283a` exercised production Chrome and Playwright WebKit on desktop and phone profiles, with both motion preferences. In all four reduced-motion runs the measured interactions produced zero movement, scale or blur events. Pressed controls kept their original size. In the four normal-motion runs, the same pressed buttons scaled to 0.97. The automated accessibility suite also checks the import button and sample thumbnail with reduced motion enabled.

On that commit the Mac production suites passed 140/140, including the nine accessibility and ten mobile-emulation cases. The Linux ARM64 accessibility suite also passed 9/9. Linux WPE lost four format-test legs, one route navigation and the emulated iPhone prepared-share page. The strict runner rejected all three affected suites. These results concern the Linux WPE test port; installed Safari, physical iOS and spoken assistive technology remain outside the verified matrix.
