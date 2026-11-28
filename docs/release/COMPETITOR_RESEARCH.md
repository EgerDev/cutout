# Competitor research

Reviewed 2026-11-27 for the release candidate. This is product research, not a
quality benchmark and not legal advice. It does not change models, copy, or
runtime behaviour.

Labels used below:

- **Externally verified.** Fetched from the named public page on 2026-11-27,
  unless a sentence gives another date.
- **Reported.** A dated secondary page quotes a vendor. The vendor page was
  not retrieved in full in this pass.
- **Repository evidence.** Read from this worktree. HEAD at review was
  `3b18556a3f67658849967cd1350c47859dc2b0e9`.
- **Unknown.** Not established by either of the above.

## Decision

Keep Cutout as a local editor, not as a clone of a cloud remover and not as a
second BG0.

Marketplace templates are the lead this pass can point at. First-use speed
and high-resolution hair were not measured on any competitor, so this note
does not award them. On the measured build a cold cut is a model download
plus several seconds, and a high silhouette score is not a fine edge. The
cloud products do require accounts, uploads, and per-image or plan fees, and
remove.bg is closing the standalone product. The appendix has the numbers
and the exceptions. BG0 is the closest
product: same privacy claim, same lite model revision, no editor. Cutout's
reason to exist beside it is the editor (brush, pieces, backgrounds, batch,
sheets, optional enhance and depth blur), which BG0's own contributor notes
refuse to add.

Do not claim parity with remove.bg, PhotoRoom, or BRIA. The removal model
Cutout actually runs is a 512×512 browser export whose publisher says full-frame
1024 matting should stay on a server. See the model audit for the licence
consequences.

## What this tree ships

**Repository evidence.** [architecture.md](../architecture.md) and
[README.md](../../README.md): the photo never goes to Cutout's server. The
server serves files. Removal is BiRefNet lite, or ISNet when the device is
low-memory and has no WebGPU. Refine, recolour, backgrounds, depth blur,
2×/4× enhance, and export (including batch ZIP and sheets) run in the browser.
The first removal downloads about 90–192 MB from Hugging Face. There is no
service worker, so a new visit needs the network for the app even after models
are cached.

That download range matches the pinned BiRefNet files
(**externally verified** on the pinned revision's ONNX tree): fp16
98,484,532 bytes and fp32 191,877,254 bytes, plus small JSON. A compatibility
retry can fetch the other file.

## Named competitors

Prices and limits move. The table is what the cited pages said, not a promise
that checkout still matches.

| Product                 | Where the photo goes | What it costs to cut out                                           | What it is better at                                                             | What it refuses                                                   |
| ----------------------- | -------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| remove.bg               | Vendor servers       | Standalone site is closing; see below                              | Hair and product cutouts at full photo size, plugins, an API people already call | A local, account-free app after 1 Dec 2026                        |
| Adobe Firefly / Express | Adobe, after sign-in | Account required; free daily generations claimed for removal       | Generative fill, Photoshop and Express around the cutout                         | A no-account local tool; batch is a separate, moving surface      |
| PhotoRoom               | PhotoRoom            | App plans are separate from the API. API: $0.02 remove, $0.10 edit | Product scenes, shadows, relight, marketplace presets, batch                     | Offline use; unused API images do not roll over                   |
| Pixelcut                | Pixelcut             | Free tier is capped; Pro is the unlimited-removal plan             | Product photos, batch export, phone app                                          | Clear free-tier numbers on the pricing page itself                |
| Canva                   | Canva                | Background Remover is paid-plan only                               | Design around the cutout, bulk folders                                           | Files over 9 MB; results over 10 MP are downscaled; free accounts |
| BG0                     | The browser          | Free, Apache-2.0 app                                               | The same local promise, with a full 512 model when the GPU can take it           | An editor, library, or accounts                                   |
| rembg                   | The user's machine   | MIT code; default weights are not                                  | Many checkpoints, CLI, batch, HTTP                                               | The browser; a single commercial-safe default                     |
| background-removal-js   | Browser or Node      | AGPL software, other terms by asking IMG.LY                        | A packaged browser SDK                                                           | Being linked into an MIT app without adopting AGPL                |

### remove.bg

**Externally verified.** <https://www.remove.bg/faq>, fetched 2026-11-27, is
titled "remove.bg is moving to Canva". The extracted page says remove.bg became
part of Canva in 2021 and that background removal is moving into Canva. The
same fetch did not include a clock time.

**Externally verified.** <https://www.remove.bg/gtc>, last updated
9 September 2026: all credits, including pay-as-you-go and monthly rollover,
may be used until 1 December 2026 only. Unused credits expire that date and
are non-refundable. The terms state no clock time. A fresh fetch of the FAQ
URL still returned the migration headline and the image-contribution dialog,
not an API stop or an account-closure time. Those details stay reported.

**Reported.** Several independent write-ups quote the vendor FAQ and API page
for the rest of the timetable: the standalone site and accounts stop on
1 December 2026 at 09:00 CET, unused credits expire, the self-serve API stops
and is pointed at Leonardo.Ai, and existing enterprise API contracts continue.
Examples, each quoting the vendor rather than inventing the date:

- <https://www.backgroundless.io/blog/remove-bg-shutting-down> (7 Sep 2026)
- <https://www.lassocut.com/remove-bg-shutdown/> (updated 25 Nov 2026)
- <https://hokai.io/hub/tools/removebg> (pricing page read by that author on
  23 Nov 2026: subscriptions and pay-as-you-go packs no longer listed; one
  trial credit; enterprise from 100,000 images a year)

Older credit prices ($9 / 40 full-resolution credits and similar) are still
repeated by roundups dated November 2026. Treat those as the pre-closure list,
not as a plan someone can buy after the pricing page dropped it.

A negative-rating dialog on the FAQ fetch offers to contribute the image so
the model can be trained. That is a vendor upload product. Cutout does not
have that path.

Pain that is public and checkable: credits and preview resolution before the
closure; after it, account loss, expired prepaid credits, and an API rewrite.
Fine hair and low-contrast edges are still described as manual-cleanup cases
by reviewers, including <https://thetoolsverse.com/tools/remove-bg>
(21 Nov 2026). That review is one editor's judgement, not a measured set.

### Adobe Firefly and Express

**Externally verified** via Adobe's own help and product pages as returned in
search snippets dated 24–26 Nov 2026 (the help page
<https://helpx.adobe.com/firefly/web/work-with-images/edit-images/remove-background.html>
says "Last updated on Nov 24, 2026"):

- Removal lives in Firefly's image editor and as a quick action. Express is
  the place with more layout around the result.
- Upload is JPEG, PNG, or WEBP up to 50 MB.
- The product page says to sign in with an Adobe ID. It also says free users
  get free daily generations that can be spent on removal.

**Reported.** An Adobe Community thread on 23 Nov 2026
(<https://community.adobe.com/questions-404/background-removal-seems-to-have-disappeared-from-the-creative-production-area-1657550>)
says background removal disappeared from Creative Production. Staff pointed
the poster at a one-image Firefly quick action, then at a Production search.
Batch removal inside Adobe is not a stable surface.

Pain: an account, an upload, and a tool that moved between Express, Firefly,
and Production during 2026. Generative features sit next to the cutout, which
is a different job from a matte.

### PhotoRoom

**Externally verified.** <https://www.photoroom.com/api/pricing>, fetched
2026-11-27:

- Remove Background API (Basic) is $0.02 per image. Image Editing API (Plus)
  is $0.10. A Plus call made on a Basic plan is billed at $0.10.
- 1,000 watermarked sandbox calls a month on the Image Editing API, and 10
  free production Remove Background calls with an account. No card for that
  trial.
- Unused images do not roll over. Self-serve plans are monthly fixed packs
  (the page's example is $20 for 1,000 Basic images, $40 for 2,000). Raising
  the pack charges the new amount immediately and drops unused images from
  the old pack.
- App plans named Pro, Max, and Ultra do not include API calls.
- Remove Background accepts PNG, JPEG, WEBP, and HEIC up to 50 MB, and
  recommends staying within 6,000 px on the long side. The editing API's
  stated cap is 30 MB and 5,000 px.

**Reported.** Photta's check of the consumer app on 10 Nov 2026
(<https://www.photta.app/pricing-and-reviews/photoroom>): Free is personal and
non-commercial with 100 exports a month; Pro $12.99, Max $34.99, Ultra $99
per month in the US, with background removal not drawing AI credits on those
plans. Confirm at checkout. This pass did not open the app pricing page.

Pain: watermarked tests, a small production trial, prepaid images that expire
at the month, and a consumer plan that still is not a local or private tool.
The product is ahead of Cutout on scenes, shadows, mannequins, and try-on.
Those are hosted generative features, not a matte model Cutout can vendor.

### Pixelcut

**Reported**, not re-fetched from pixelcut.ai in this pass. Three write-ups
agree on the October–November 2026 price card:

- <https://toolist.ai/tools/pixelcut/pricing> (20 Nov 2026)
- <https://academy.techpresso.co/reviews/is-pixelcut-worth-it> (25 Oct 2026)
- <https://www.photta.app/pricing-and-reviews/pixelcut> (checked 10 Nov 2026)

Free exists and exports without a watermark. Background removal on Free is
"limited"; the help center, as quoted by those reviews and dated by one of
them to 21 May 2026, says free users typically get 3 uses a day. Pro is $10
a month or $8 billed yearly, with unlimited background removal, 600 AI credits,
1,000 batch exports, a team of 3, and a commercial licence. Business is $30
or $24 billed yearly.

The same toolist page says Trustpilot showed 1.7/5 from 69 reviews, mostly
billing and cancellation complaints, while the US App Store score was much
higher. Store scores and a small unclaimed Trustpilot profile measure
different populations. Do not treat either as an edge-quality result. This
pass could not reload Trustpilot, so the score stays second-hand.

Pain: a vague free cap, credits that the generative tools burn, and batch
limits even on Pro. The useful contrast for Cutout is "unlimited local
cutouts versus a paid commercial licence," not a claim that the mattes match.

### Canva

**Externally verified.** <https://www.canva.com/help/background-remover/>,
fetched 2026-11-27:

- "Background remover is included with paid plans."
- Bulk removal is one folder at a time, at most 50 uploaded images. Library
  assets in the folder are skipped.
- Photos must be under 9 MB. Vectors are excluded.
- An upload over 10 megapixels is downscaled to 10 megapixels after removal.

**Externally verified.** Canva's 19 Nov 2026 newsroom post
(<https://www.canva.com/newsroom/news/ai-controls-canva/>) calls Background
Remover an assistive edit, not a generative feature, and says it stays
available when generative AI is switched off and does not by itself add an
AI-generated label.

**Unknown.** The dollar price of Pro. Secondary pages in October and November
2026 say about $18 a month or $144 a year. This pass did not open Canva's
pricing page, so the fee stays reported, not verified. The help page is enough
for the product fact that matters: the help page says a free Canva account
does not include the remover, and a print-resolution original can come back
smaller. The feature page at
<https://www.canva.com/features/background-remover/>, fetched the same day,
still says to try the remover for free. When that headline and the help page
disagree, use the help page.

Pain: the paywall, the 9 MB and 10 MP caps, and the upload. Canva wins when
the cutout is one step inside a design the person is already making.

### BG0

**Externally verified.**

- Repository: <https://github.com/opencoredev/bg0>, Apache-2.0, described as
  private unlimited removal in the browser. The README fetched via search on
  this date says images stay in browser memory and the app downloads a pinned
  BiRefNet ONNX model.
- Package: <https://www.npmjs.com/package/@bg0/browser>, version 0.1.1, listed
  as published two months before a 15 Sep 2026 package date in search. Licence
  line is Apache-2.0, with model weights called out separately.
- Docs: <https://bg0.dev/docs> (page dated 16 Sep 2026 in search) and
  <https://bg0.dev/docs/library>. The library doc says PNG, JPG, WebP, HEIC,
  and HEIF, and that callers can force a lite or full tier. One snippet on
  that page uses "94 MiB instead of 452 MiB" as the reason to pick lite.
- Notices, raw file fetched 2026-11-27:
  <https://raw.githubusercontent.com/opencoredev/bg0/main/THIRD_PARTY_NOTICES.md>.
  Full tier is `naddy24/birefnet-512-webgpu` at
  `ca02a86c094927479e2be583abe87f8ea73fcfda` (a 512 px Swin-L export). Lite
  tier is `studioludens/birefnet-lite-512` at
  `4a3c40c36c94093cc1e724d9ea428b8fa4b57dc7`. That is the same lite revision
  Cutout pins. BG0 calls both exports MIT-licensed. This audit does not adopt
  that sentence as a clearance; see the model audit for DIS5K.
- Contributor file `AGENTS.md` on that repository, fetched via search: local
  mode is the whole product; no accounts, billing, or hosted inference; do not
  add an editor, asset library, or project system; model licences must permit
  commercial use and stay documented.

**Repository evidence.** Cutout does not import `@bg0/browser`. `NOTICE`,
`/licenses`, and the privacy page still say an earlier Cutout used that
package, that the current engine was written from a behaviour specification
without BG0's source, and that legacy `bg0:webgpu-failure:*` keys are deleted
with local data and no longer choose the runtime. Sharing a public model
revision is not evidence that the engine was copied.

**Unknown.** Whether the people who chose Cutout's pin had BG0's pin in front
of them. The public snapshot has no private history to settle that. It does
not matter for the acknowledgement, which stays either way.

BG0 is the competitor a visitor will confuse with Cutout. Differentiation has
to be visible in the product: refine tools, backgrounds, batch and sheets, and
optional enhance. Matching BG0's full Swin-L 512 export would raise download
size toward the 452 MiB figure their docs use, and that export has its own
unresolved training-data question. It is not the recommended swap.

### rembg

**Externally verified** from the GitHub README and release pages as retrieved
on 2026-11-27:

- <https://github.com/danielgatis/rembg> is MIT software by Daniel Gatis.
  Weights download on first use and are not part of that MIT grant.
- The model list includes U²-Net and its variants, ISNet general and anime,
  SAM, and several BiRefNet sessions (general, general-lite, portrait, DIS,
  HRSOD, plus a dynamic session added in the 24 Nov 2026 release v2.0.88).
- Commit history on that date shows `bria-rmbg` made the default in the
  change described as "feat: make bria-rmbg the default model". BRIA RMBG-2.0
  is CC BY-NC 4.0 for self-hosted weights, with commercial use behind a BRIA
  agreement. See the model audit. A MIT wrapper does not relicense that
  checkpoint.

**Reported.** A small ground-truth comparison of `u2net`, `silueta`, and
`isnet-general-use` only, checksums matched to rembg's session files on
19 Nov 2026: <https://dev.to/jacobpark/comparing-rembg-models-on-edges-and-residual-background-with-ground-truth-2lh0>.
On that author's fixtures, ISNet beat U²-Net on edge error, and thin-fiber
recall was poor for all three. BiRefNet was not in the run. Do not generalize
it to Cutout's 512 lite export.

rembg is the practical local alternative for someone with Python and a GPU.
It is not a browser competitor. Its lesson for Cutout is the default-model
trap: the highest-rated open checkpoint in that ecosystem is the one a
commercial product cannot ship.

### background-removal-js

**Externally verified.** <https://github.com/imgly/background-removal-js>,
fetched 2026-11-27. `@imgly/background-removal` and the Node package remove
backgrounds in-browser or in Node. The README's licence section says the
software is free under the AGPL and points other terms at `support@img.ly`.

Cutout does not depend on that package. It downloads `imgly/isnet-general-onnx`,
which is a different repository and declares MIT. Those two grants are not
interchangeable. Linking the AGPL library into this MIT app would put the
combination under the AGPL. Do not do that to "reuse a proven pipeline."

### Other local projects, only where they change a decision

- **ZhengPeng7/BiRefNet** (MIT code) is the upstream of the removal weights.
  Third-party browser apps are now numerous enough that the maintainer tracks
  them in the README. Cutout is one more client of the weights, not a unique
  technical position.
- **BRIA RMBG-2.0** is the quality bar rembg and hosted APIs are chasing. It
  is gated and non-commercial for self-hosting. It is not a candidate.
- Browser toys that wrap the AGPL IMG.LY SDK, or that call remove.bg and
  PhotoRoom, do not change the architecture.

**Unknown.** A complete census of every Hugging Face Space named in the
BiRefNet model card. The card's space list is long and many entries look
unmaintained. They are not product competitors.

## Quality assumptions that the model card contradicts

**Externally verified** on the pinned BiRefNet card
(`studioludens/birefnet-lite-512` at `4a3c40c`, README fetched 2026-11-27):

- The export exists because 1024×1024 BiRefNet lite ONNX, including
  `onnx-community/BiRefNet_lite-ONNX`, ran out of memory in the author's
  browser tests on WebGPU fp16, WebGPU fp32, and WASM.
- 512×512 is described as a crop-level trade. The limitations section says
  the input "limits edge detail on large images" and tells readers to use
  crops or smaller inputs, and to prefer upstream PyTorch or server ONNX for
  full-image 1024 matting.

**Repository evidence.** Cutout runs that 512 graph on the whole frame
(`inputDims` `[1, 3, 512, 512]` in `src/lib/removal-model-specs.ts`) and
finishes the matte with a guided filter and defringe. Those passes can clean
an edge. They cannot put back detail the 512 resize discarded. The sample
write-up in `public/sample-provenance.md` says the cat sample was accepted on
the real WebGPU and ISNet paths, and it says that acceptance is not a
universal quality claim. Marketing and the guide should stay at that strength.

ISNet is the other way around: 1024×1024 input, WASM, fp16 file, and only when
WebGPU is missing or the device is low-memory. A larger tensor is not a better
matte. ISNet general-use is the 2022 DIS model. On the measured host it was
slower and weaker on average, and not on every image. Say that in docs if the
fallback is mentioned. Do not call it the high-quality mode. The appendix has
the exceptions.

Enhance timing in `src/lib/enhance.ts` is a comment: about 10 s per 512 px ×2
tile and 7 s per 256 px ×4 tile on an integrated GPU, fp32, with fp16 failing
a Slice kernel and q8 hanging on WebGPU. "Under a minute" is attached to a
four-tile measurement. `planEnhance` does not stop at four tiles. For ×2,
`planTiles` steps by 480 px and pulls the last 512 px tile back to the edge.
A square 2048×2048 source, the variant's maximum, is 25 tiles (starts at 0,
480, 960, 1440 and 1536 on each axis). At the commented 10 s that is several
minutes, before shader compile. This pass did not run the model. Do not quote
"under a minute" for a max-size enhance.

## Pain mapped to decisions

| Public pain                         | Who has it                                                  | Cutout's position                                                                   | Decision                                                                                                                                             |
| ----------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Upload, training opt-in, accounts   | remove.bg, Adobe, PhotoRoom, Pixelcut, Canva                | No account, no upload, no analytics                                                 | Keep. It is the reason to pick Cutout once remove.bg's site closes.                                                                                  |
| Per-image credits and expired packs | remove.bg, PhotoRoom API, Pixelcut generative tools         | No fee in the app                                                                   | Keep. Do not add a quota to look "serious."                                                                                                          |
| Free tier too small to finish a job | Canva free, Pixelcut free, PhotoRoom free exports           | Limited by the machine and the first download, not by a counter                     | Say the download size before the first run. The Models panel already can prefetch.                                                                   |
| Hair and fine product edges         | Every automatic tool, including the 512 export              | 512 full-frame ceiling plus brush and piece tools                                   | Lead with the brush when the matte is wrong. Do not promise remove.bg hair.                                                                          |
| Batch                               | PhotoRoom, Pixelcut, Canva (50), rembg                      | Browser queue, one at a time, ZIP and sheets                                        | Keep the queue honest. A 15-file local batch is not a 10,000-image catalog API.                                                                      |
| First run is slow or huge           | BG0 (up to a 452 MiB full model), any BiRefNet web app      | ~99 MB fp16 on the measured run; fp32 traffic and Safari eviction were not measured | Prefetch and persistent-storage copy already exist. A mirror is a hosting choice and is blocked for Swin2SR until the conversion licence is settled. |
| Tool moved or renamed               | remove.bg into Canva, Adobe across Firefly and Express      | One static app                                                                      | Stability is a feature. Do not chase their template galleries in this release.                                                                       |
| Commercial licence of the weights   | rembg's new default, BG0's own notice rule, BiRefNet issues | Open. See the model audit.                                                          | Do not write "MIT weights, commercial use cleared."                                                                                                  |

## Prioritized decisions

1. **Position against the 1 Dec 2026 remove.bg closure and against BG0.**
   Local, no account, and an editor. One sentence in the README is enough
   when copy is next touched. This document does not edit the README.
2. **Do not promise server-model edges.** For the pinned export, the 512
   card is the quality spec. A different browser 1024 graph was not run
   here; see the appendix.
3. **Do not adopt PhotoRoom or Pixelcut feature parity** (AI backgrounds,
   mannequins, try-on, video). Those are hosted generative products with
   their own paid terms.
4. **Do not depend on `@bg0/browser` or `@imgly/background-removal`.** The
   first is the retired engine and a competing product. The second is AGPL.
5. **Leave the removal checkpoints where they are** until the model audit's
   rights notes are accepted. Switching to BG0's full Swin-L export or to
   RMBG-2.0 does not clear the rights and does change memory.
6. **Treat Hugging Face as a launch dependency**, the way the README already
   does. Cloud competitors do not expose this. A mirror is allowed only for
   artifacts whose licence this audit marks as distributable.

## What this pass did not do

No images were cut out on any competitor. No paid plan was purchased. No
private benchmark set was scored. Browser apps were not clicked; vendor
pages and dated write-ups were read. Where a price came only from a review,
the section says so.

The appendix is a same-day supplement. It checks the conclusions above
against public user reports and the measurements in commit `d4294ef`. It
does not replace the price table.

## Appendix: user reports and measured priority

File base: `41874e6`. Cutout figures are from `d4294ef`, in
`docs/release/PERFORMANCE.md` and `docs/release/QUALITY_BENCHMARKS.md` on
that commit. The run was 2026-11-27 Pacific on source `3b18556`, Chrome 157,
an M4 Mac mini with 16 GB unified memory. That write-up limits the timings
to this host, says
the 11 photographs do not estimate population accuracy, and records
release-ineligible instrumentation on the runner. No competitor image was
cut. Nobody was contacted.

Priority here is what this release may say.

### P0 — leave these sentences out

- **First-use speed.** Cold BiRefNet on the 1024×1365 tabby took 8.06 s and
  fetched 98,543,704 external body bytes. Five warm repeats had a median of
  4.41 s (4.16–4.88 s). A hard reload with the network off failed with
  `ERR_INTERNET_DISCONNECTED`. No cloud tool was timed.
- **Hair at high resolution.** AIM-500 `0fc8d771` (hair and shoulders) scored
  BiRefNet IoU 0.994 and boundary F1 0.657. Monkey fur scored IoU 0.985 and
  boundary F1 0.499. Dandelion filaments scored boundary F1 0.060. No
  competitor matte was scored.
- **Parity with remove.bg, PhotoRoom, or BRIA.** The pouring-glass photo
  scored IoU 0.367 (BiRefNet) and 0.146 (ISNet). Faint dark streaks scored
  0.340 and 0.324. The linked-ellipse control scored 0.192 and 0.269.

### P1 — this build, and worth saying

- **Glass, low contrast, and fine boundaries.** Against gray, BiRefNet lost
  almost all of the bottle, handle, and rim. ISNet kept their outline and
  made large regions of the glass opaque. A comment on the 9 Sep 2026
  remove.bg thread tells people to inspect hair and transparent packaging at
  full size, because a preview hides where the mask breaks:
  <https://www.reddit.com/r/EnhancerAI/comments/1wb954n/removebg_is_shutting_down_on_dec_1_use_your/>.
  Ideogram's own 25 Nov 2026 write-up says a PhotoRoom kitchen scene left the
  garden showing through a glass bottle:
  <https://www.reddit.com/r/ideogramai/comments/1y5b1yz/we_tested_ai_background_changers_on_product/>.
  That write-up is from Ideogram. The release answer on a bad matte is the
  brush. The checkpoints stay where the model audit left them.
- **The first cut downloads the weights.** fp16 BiRefNet stored an ONNX file
  of 98,484,532 bytes after 98,543,704 response-body bytes. fp16 ISNet
  transferred 88,205,632. Repeat cuts in that trace made no remote requests.
  After an online reload, an offline cut matched the online PNG on each
  route. fp32 traffic was not in the run. BG0's library page lists the same
  lite file size, 98,484,532 bytes
  (<https://bg0.dev/docs/library>). BG0's separate "one to three seconds"
  sentence was not run on this host.
- **Lite is already a large process.** Sampled process-tree RSS peaked at
  3,203 MiB on WebGPU and 2,738 MiB on ISNet. RSS can double-count shared
  pages, and GPU allocation was not sampled. That peak is the reason to
  leave BG0's larger tier out of this release. Workers did return to zero
  after the measured idle.

### P2 — holds, with a counterexample

- **ISNet is the low-memory route.** Mean IoU was 0.786 against 0.844, warm
  median 5.33 s against 4.41 s, and the offline-after-reload cut 10.61 s
  against 4.60 s. The stuffed bear was 0.994 on both. The pale chair was
  0.990 on both. The chain control was higher on ISNet (0.269 against
  0.192). The ink logo was color key, IoU 1.000, and used no model.
- **A small local batch is the honest claim.** Three images finished in
  6.96 s on this host. Paying PhotoRoom users describe a different batch
  problem. On 7 Oct 2026 one said the batch view can no longer open the full
  editor, and that they were canceling:
  <https://www.reddit.com/r/photoroom/comments/1wzxynf/getting_to_the_fuller_editor_from_batch_is_gone/>.
  On 5 Nov 2025 sellers wrote that a prepaid unlimited batch was moving
  toward a monthly cap; a reply signed as Photoroom's CEO offered earlier
  subscribers a temporary higher cap:
  <https://www.reddit.com/r/Flipping/comments/1op1gc0/photoroom_removing_bulk_background_from_prepaid/>
  and
  <https://www.reddit.com/r/Flipping/comments/1opjagi/do_not_get_a_photoroom_plan_terrible/>.
  One of those users still credited the AI shadow. Another said they used
  the app to remove backgrounds and nothing more.
- **Accounts and expiry match the table, with a primary date.** The
  remove.bg terms cited above set 1 December 2026 with no clock time.
  PhotoRoom's API page, fetched the same day, still shows $0.02 for remove,
  $0.10 for an edit, 1,000 watermarked sandbox calls, 10 free production
  remove calls, no rollover, and the $20 for 1,000 images example. Canva's
  help page still says paid plans, one folder, 50 images, under 9 MB, and a
  downscale above 10 megapixels. The feature page's "for free" line is the
  counterexample, recorded in the Canva section.
- **Hard edges are routed to other models by people who publish a stack.**
  A 26 Nov 2026 post says that author's local tool uses BiRefNet for a quick
  cut, RMBG 3.0 for hair and fur, and another model for logos and glass:
  <https://www.reddit.com/r/StableDiffusion/comments/1y5shvo/how_to_cut_out_a_character_with_its_hair_and_fur/>.
  The same post calls RMBG 3.0 non-commercial and many gigabytes. It is not
  a candidate. A rembg user script names `bria-rmbg` as its high-quality
  model: <https://github.com/danielgatis/rembg/issues/867>.
  <https://github.com/danielgatis/rembg/issues/775> asks whether that
  checkpoint allows commercial use. The stale bot closed it with no
  maintainer answer.

### P3 — not a decision from this pass

- **Enhance.** `d4294ef` did not run it. The body's caution on "under a
  minute" stands. There is no new number.
- **Safari eviction.** Not measured. The pain table no longer states it.
- **09:00 CET, the self-serve API stop, and account closure.** The FAQ fetch
  described above did not contain them. Secondary pages still attribute the
  timetable to the FAQ. It stays reported. An X post the same week treats
  the move as a paid Canva feature, which is the poster's conclusion:
  <https://x.com/D0NTLETSSTART/status/2126507510396055731>.
- **Pixelcut's review score and price card.** Trustpilot did not load.
  August 2025 Reddit posts describe unexpected GCash charges after Pixelcut,
  and after a site the poster called pixelcutout:
  <https://www.reddit.com/r/DigitalbanksPh/comments/1msnhzc/i_need_help_pixelcut_took_my_money/>
  and <https://www.reddit.com/r/Scams/comments/1mjad1v/pixelcutout_scammm_ph/>.
  Those are billing stories. The second name may be a different site.
  Neither is an edge test.
- **Adobe's file limit and free daily generations.** A fetch of the Firefly
  help URL returned the help navigation, not the article body. The snippet
  evidence in the Adobe section was not re-checked.
- **A browser 1024 graph from another publisher.**
  <https://huggingface.co/imquentinn/birefnet-lite-1024-webgpu> reports its
  own edge-gradient comparison with 512 and tells the reader to re-measure.
  Cutout did not run that graph. The pinned card still says full-frame 1024
  matting should stay on a server.
- **Weight rights.** <https://github.com/ZhengPeng7/BiRefNet/issues/331>
  (16 Nov 2026) asks whether MIT covers the lite weights for a commercial
  online service, whether DIS5K commercial permission was obtained, and
  whether a commercial-safe lite checkpoint exists. The maintainer replied
  on 17 Nov 2026: "1, 2, 3: From my perspective, yes. 4, 5: No, and it's
  almost impossible to do that. 6. According to the MIT license." Questions
  4 and 5 are the permission and commercial-safe-checkpoint questions. This
  reply is not a clearance. The model audit still governs. On the pinned
  export, <https://huggingface.co/studioludens/birefnet-lite-512/discussions/1>
  asked about commercial browser redistribution; the publisher later added a
  LICENSE file. <https://github.com/opencoredev/bg0/issues/50> (23 Nov 2026)
  asks whether an iOS int8 artifact may be redistributed in a closed-source
  app. The issue had no reply when this pass read it.

### Access limits

Public search supplied the Reddit wording. This pass did not open logged-in
comment trees, archives, or a paid plan, and it did not write to anyone.
The FAQ, Trustpilot, and Adobe gaps are the missing primary pages. BG0's
issue list is mostly pull requests; finding no quality complaint there is
not evidence that users are satisfied. The X sample is the public posts the
search returned, not a full corpus. One rembg report of lost image quality
(<https://github.com/danielgatis/rembg/issues/765>) has no model name in
the report, so it is not scored against Cutout.
