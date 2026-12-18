# Product audit: frontend, editor UX, mobile and accessibility

Audit date 2026-11-27, against `3b18556` (main) on branch `t3/frontend-accessibility-ux-audit`.
This records what was exercised, what was found, what was fixed and what stays
unverified. [COMPATIBILITY.md](COMPATIBILITY.md) holds the per-browser and per-device
matrix. The interface rules being audited are in [../design.md](../design.md).

## Summary

One release-blocking defect was found and fixed: on a phone held sideways, Brush and Choose
subject showed no photo at all (UX-01). Three more fixes make Safari's form fields match the
design (UX-02), give two controls names that match what they show (A11Y-01, A11Y-02,
WCAG 2.5.3) and keep Undo beside Redo on phones (UX-03). Each fix has a browser regression
that failed before it. Remaining findings are P3 and recorded below. No spoken screen-reader
output, native Safari, iOS device or simulator was available; see Coverage gaps.

## Method

| Pass            | Tooling                                                                                            | Scope                                                                                                                                                                                                                                                                                                                                                 |
| --------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Existing suites | `npm run test:a11y` (axe-core 4.13, serious/critical gate)                                         | Idle, workspace, Adjust, Info, shortcut help, forced colours, focus hand-off                                                                                                                                                                                                                                                                          |
| Walkthrough     | Playwright 1.63 driving Chrome 157.0.8103.40 and Playwright WebKit 26.6 on macOS 27.0.1 (Apple M4) | 6 viewport profiles × light/dark: idle, Models, workspace, Adjust (all disclosures open), Info, Download menu, Brush, Subject, Enhance, shortcut help, 3-image batch + Batch dialog, Guide/Library/Privacy/Terms/Licenses/404. Each state: screenshot, axe (all impacts), horizontal overflow, targets under 24 px (44 px on touch), text under 12 px |
| Height probe    | Playwright, 11 viewports from 1280×800 to iPhone SE landscape                                      | Usable height of the Brush and Subject canvases and of the Adjust sheet's scrolling body; whether Apply stays in view                                                                                                                                                                                                                                 |
| Label in name   | In-page scan of every `aria-label` against its visible text                                        | Idle, workspace, Adjust, Info, Brush, Subject, Enhance, Batch                                                                                                                                                                                                                                                                                         |
| Real model      | Production build, Chrome, persistent profile                                                       | Try a sample → BiRefNet download and cut (≈14 s cold on M4) → Compare (arrow keys, `aria-valuetext`) → White background → Brush stroke + Apply                                                                                                                                                                                                        |
| Code review     | `better-accessibility` checklist patterns over `src/`                                              | `outline: none`, click handlers on non-interactive elements, positive tabindex, live regions, `alt`, viewport meta, drag alternatives                                                                                                                                                                                                                 |

Scratch scripts and raw outputs stayed outside the repository; the regressions that matter
were added to the committed suites (see Fixes).

## Findings

Severity: **P1** blocks a task or fails WCAG 2.2 AA; **P2** makes a task harder or
inconsistent across supported browsers; **P3** polish.

| ID      | Sev | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Evidence                                                                                                                                                                                                                                                                                                                 | Status                                                  |
| ------- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| UX-01   | P1  | **Brush and Choose subject are unusable on a phone in landscape.** The canvas viewport collapses to its 2 px border: its height is `min(56dvh, 100dvh − 25rem)`, negative below ~400 px of height. Short desktop windows degrade the same way (82 px at 1024×480), and the 400% reflow size (320×256) collapses too.                                                                                                                                                                                                                 | Height probe: iPhone 13 landscape, iPhone SE landscape, Pixel 7 landscape → canvas 2 px; 960×540 → 142 px; 1024×480 → 82 px. Screenshot: Brush dialog in iPhone 13 landscape shows tools, sliders and Apply but no image. `browser-mobile.mjs` already rotates to 844×390 but only asserts the dialog fits the viewport. | Fixed, `8c31365`                                        |
| UX-02   | P2  | **Selects render as unstyled 21–23 px pop-ups in WebKit.** Chromium honours `min-height: 2.5rem`, border and radius on `<select>`; WebKit keeps the native menulist (21 px on desktop WebKit, 23 px with touch). Affects View, Preset, Shadow kind, Decontaminate, Removal detail (Adjust), Printing it? (Enhance) and Preset for selected (Batch).                                                                                                                                                                                  | Walkthrough, Playwright WebKit on macOS for every profile including the iPhone 13 profile. This is Playwright's macOS WebKit, not iOS Safari; Mobile Safari was not available (see Coverage gaps).                                                                                                                       | Fixed, `ef540a6`                                        |
| A11Y-01 | P2  | **Zoom percentage button: visible "100%", name "Fit to view"** (WCAG 2.5.3 Label in Name, Level A). Speech users cannot say what they see, and screen-reader users never hear the zoom level.                                                                                                                                                                                                                                                                                                                                        | Label-in-name scan, Brush and Subject dialogs. `zoom-controls.tsx`                                                                                                                                                                                                                                                       | Fixed, `9378b24`                                        |
| A11Y-02 | P2  | **Batch preset select: visible "Preset for selected", name "Batch preset"** (2.5.3).                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Label-in-name scan, Batch dialog. `batch-manager.tsx`                                                                                                                                                                                                                                                                    | Fixed, `9378b24`                                        |
| A11Y-03 | P3  | Download format menu: axe `aria-hidden-focus` (serious) plus three moderate landmark rules while the menu is open. Radix's modal menu hides the page with `aria-hidden` but does not make it inert; focus is trapped in the menu, so no keyboard or virtual-cursor path reaches the hidden controls. Switching to `modal={false}` would let an outside tap fall through to the dock or stage on phones, so it is left as is. The current format is marked by a check icon only; the split button's name ("Download PNG") carries it. | Walkthrough, every profile, both engines.                                                                                                                                                                                                                                                                                | Accepted, recorded                                      |
| A11Y-04 | P3  | The stage image has no text alternative (`alt=""`, canvas `aria-hidden`). The image summary line ("sample.jpg 1024 × 1365 Ready") gives name, size and state in text.                                                                                                                                                                                                                                                                                                                                                                | Code review, `stage.tsx`                                                                                                                                                                                                                                                                                                 | Recorded                                                |
| UX-03   | P3  | Phone Choose subject toolbar wraps Undo onto the first row and Redo onto the second.                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Pixel 7 walkthrough screenshot; test: Undo at y 363, Redo at y 416                                                                                                                                                                                                                                                       | Fixed, `8686195`                                        |
| UX-04   | P3  | Editor zoom buttons are 36 × 36 px on touch (WCAG 2.5.8 passes; below the 44 px touch target in design.md §7). Colour-rule swatch inputs are 36 × 44 px.                                                                                                                                                                                                                                                                                                                                                                             | Walkthrough, touch profiles                                                                                                                                                                                                                                                                                              | Recorded                                                |
| UX-05   | P3  | Enhance dialog orders the primary action first ("Enhance 2×", "Close"), unlike the other dialogs (design.md §5), and its description sits 4 px above the scale choice.                                                                                                                                                                                                                                                                                                                                                               | Walkthrough screenshots                                                                                                                                                                                                                                                                                                  | Recorded; moot while Enhance is withdrawn (see Swin2SR) |
| UX-06   | P3  | Touch copy says "Click a piece…" in Choose subject on phones.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Pixel 7 screenshot                                                                                                                                                                                                                                                                                                       | Recorded                                                |
| UX-07   | P3  | In landscape the Brush tool column scrolls on a 320 px-tall phone with no visual cue beyond the clipped row.                                                                                                                                                                                                                                                                                                                                                                                                                         | iPhone SE landscape screenshot after UX-01                                                                                                                                                                                                                                                                               | Recorded                                                |

What passed with no finding: no horizontal overflow at 320 px in any state; no text under
12 px; axe clean (all impacts) on every reading page, every dialog and every sheet in light
and dark; keyboard order on the start screen follows the visual order with a visible ring at
every stop; the compare slider reports `aria-valuetext` ("65% original, 35% result") and
moves by arrow key; Brush, Subject, Enhance and Batch dialogs trap focus and close on
Escape.

## Fixes and regressions

The four commits below identify the versions tested on the frontend audit branch.
Release commit `af60ab0cb383b4f2bde7a2ac0437cfffb4e52993` incorporated the fixes
and browser regressions in one snapshot. The measurements belong to the audit builds.

| Commit    | Fix                                                                                                                                                                                                                         | Regression (red before, green after)                                                                                                                                     |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `8c31365` | Short landscape (≤ 500 px tall, ≥ 540 px wide): canvas full height on the left, tools in a column beside it with title and Apply fixed. Elsewhere the canvas never drops below 10rem. Desktop and portrait sizes unchanged. | `browser-mobile.mjs`: iPhone 13, iPhone SE, Pixel 7 landscape and 320×256 — canvas height, photo visible, a stroke lands, Apply in view. All four failed at 2 px before. |
| `ef540a6` | Selects drop native appearance and draw the disclosure chevron from the muted token; forced colours restore the native control.                                                                                             | `browser-mobile.mjs`: View select ≥ 44 px with no native appearance on the iPhone (WebKit) and Android profiles. Failed at 23 px before.                                 |
| `9378b24` | Zoom button named "100%, fit to view" (tracks the level); batch preset named "Preset for selected".                                                                                                                         | `browser-a11y.mjs`: label-in-name check across workspace, Adjust (all sections), Info, Brush, Subject, Enhance, Batch. Reported exactly these two before.                |
| `8686195` | Undo and Redo grouped so a wrapping tool row keeps them together.                                                                                                                                                           | `browser-mobile.mjs`: same row in Brush and Choose subject on iPhone and Android profiles. Choose subject failed before.                                                 |

Height probe after `8c31365` (canvas px / viewport height): iPhone SE landscape 280/320,
iPhone 13 landscape 302/342, Pixel 7 landscape 320/360, 1024×480 440/480, 960×540 162/540;
Apply in view and no dialog scroll in each. 1280×800, 1280×720, 1366×600, Pixel 7, iPhone
SE portrait and iPad Mini landscape are unchanged.

Suites run against the dev server on this branch (Chrome 157, Playwright WebKit 26.6):
`browser-mobile` 10/10, `browser-a11y` 8/8, `browser-stage-ui` 38/38,
`browser-editor-features` 34/34, `browser-async-recovery` 9/9; baseline before the
changes: 4/4, 7/7, 38/38, 34/34, 9/9 and `browser-advanced-exports` 12/12. `typecheck`,
`eslint` and `prettier --check` pass on the changed files.

## Swin2SR and release-candidate scope (independent recommendation)

The Xenova Swin2SR 2×/4× converted-model publisher terms are unresolved
([../release-status.md](../release-status.md)). This branch does not change Enhance; the
integration branch withdraws it.

**Recommendation: ship the release candidate without Enhance, removed rather than
disabled.** Background removal, refinement, backgrounds, framing and export are the product;
Enhance is an optional step with its own model download. A greyed-out Enhance button with
no path forward fails "every state is honest" (design.md §1) and invites support questions.
When it is withdrawn, every surface that names it has to go with it, or say why it is
unavailable:

- Editing tools button and its dialog (`active-workspace.tsx`, `enhance-editor.tsx`). On
  phones the tool row becomes five equal columns; design.md §5 says six.
- Models panel rows "Swin2SR ×2" and "Swin2SR ×4" and their sizes (`models-panel.tsx`,
  `models.ts`), and _Download all now_, which must not fetch them.
- Info → "How it was cut out" → "Enhanced … with Swin2SR" (`info-panel.tsx`). Keep it for
  a restored saved workspace whose image was enhanced earlier: it describes the file.
- Guide prose ("Enhance enlarges an image 2× or 4×…", `guide.tsx`), Privacy and Terms
  mentions, `/licenses` model rows, README Features ("enhance (2× and 4×)"), design.md §5
  and §9 (Enhancement family).
- Download size copy: "90–192 MB" covers removal only and stays correct.

The withdrawn state should be covered by the integration branch's accessibility suite (it
reports asserting it) and by the label-in-name check here, which walks whichever editors the toolbar offers.

Beyond Enhance, nothing found in this audit argues for narrowing the RC: with UX-01 fixed,
every workflow above completes in Chrome and Playwright WebKit at every profile tested. The
RC notes should state the Coverage gaps below rather than imply Safari, iOS or
screen-reader verification.

## Coverage gaps

- **Native Safari automation**: `safaridriver -p 4456` then `POST /session` returned
  `session not created: The session timed out while connecting to a Safari instance … waiting
for its RWIApplication to appear and become ready` (Safari 27.0.1). WebKit evidence above
  is Playwright's WebKit build, which shares the engine but not Safari's form-control
  rendering, media/codec stack or storage policy.
- **iOS Safari / VoiceOver**: no iOS Simulator runtime is installed on this machine
  (`xcrun simctl list runtimes` is empty; the device tool reports no iOS devices). No
  physical iPhone or iPad was used.
- **VoiceOver speech**: not captured. Screen-reader evidence is axe plus accessible-name and
  role reads from the DOM, which is narrower than spoken output.
- **Android**: Pixel 7 is Chrome's device emulation (touch, viewport, user agent), not a
  device. No Android SDK is installed.
- **Firefox**: Playwright's Firefox failed to launch in this run; the walkthrough did not
  cover it. The committed `browser-firefox-worker.mjs` suite is the Firefox evidence.
- **Windows forced colours**: covered only by the existing emulated suite
  (`forced-colors: active` in Chromium).
- **Real-model runs outside Chrome**: WebKit and the phone profiles used flat-art images,
  which take the colour-key path and skip the model. Enhance 2×/4× was not run.
- **Scripted file download**: Chrome's save picker was not driven; the committed suites
  remove `showSaveFilePicker` to test the anchor download path.

## Design acceptance follow-up

The independent review at `af60ab0` walked 115 interface states per engine in Chrome and Playwright WebKit. It found that button presses, swatch presses, disclosure chevrons and thumbnail hover still moved when the operating system requested reduced motion. The correction in `ece283a` passed all nine production accessibility cases. The desktop and phone-profile walkthroughs recorded zero movement, scale or blur events in all four reduced-motion runs. Normal-motion press feedback remained at scale 0.97. [Compatibility results](COMPATIBILITY.md)

Two findings remain P2. Reading pages reached about 89 characters per line on a wide viewport. At 960 × 540, equivalent to 200% zoom on a 1080p desktop, the pinned export footer left 99 pixels for the scrollable Adjust settings. The controls remained reachable. The council deferred both layout changes for this candidate. Spoken screen-reader output and physical phone interaction remain unverified.
