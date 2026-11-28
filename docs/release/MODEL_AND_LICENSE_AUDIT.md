# Model and licence audit

Reviewed 2026-11-27 against this worktree (HEAD
`3b18556a3f67658849967cd1350c47859dc2b0e9`) and the public pages cited below.
This is not legal advice, not a clearance opinion, and not a model change.
Weights are not bundled. A visitor's browser downloads the pinned revision,
or the mirror in `VITE_MODEL_HOST` if a build sets one.

Labels:

- **Externally verified.** Fetched from the named public URL on 2026-11-27.
- **Repository evidence.** This worktree.
- **Unknown.** Not settled by either.

`docs/provenance.md` remains the distribution inventory. This file is the
decision record for the open rows in that inventory, plus the training-data
question the inventory does not yet state.

## Decision

1. **Do not describe the pinned Xenova Swin2SR ONNX files as Apache-2.0, and
   do not mirror or bundle them as cleared.** Upstream checkpoints are
   Apache-2.0. The converted repositories state no licence. The release
   alternative, if enhance must be mirrored, is a new ONNX export made from
   the `caidas` weights with the Apache notices kept. Until that export
   exists, enhance stays a runtime download of the pinned Xenova revisions,
   with the current "Not stated" notice.
2. **Do not treat BiRefNet lite's MIT tag as a commercial clearance of the
   training sets.** The weight author says he intends MIT, including
   commercial use of the weights and of an ONNX conversion. He also says
   DIS5K's non-commercial terms were a mistake in the training mix, that a
   commercially filtered checkpoint is not available, and that the operator
   has to decide. Keep the MIT notice. Do not add "cleared for commercial
   use."
3. **Do not switch the remover to BRIA RMBG-2.0 or to `@imgly/background-removal`.**
   RMBG-2.0 self-hosted weights are CC BY-NC 4.0. The IMG.LY library is AGPL.
   The `imgly/isnet-general-onnx` weight repo is a separate MIT declaration
   and may stay as the low-memory fallback.
4. **Keep the BG0 acknowledgement.** Deleting it would make the historical
   notice false. The current tree does not import `@bg0/browser`.
5. **Byte-pin enhance and depth before any mirror.** Removal files are
   SHA-256 pinned and those hashes match the Hugging Face LFS objects.
   Swin2SR and Depth Anything are revision-pinned only.

No production code, pin, or notice string was changed in this pass.

## Exact models

| Role                     | Repository and pinned revision                                                      | Tip on 2026-11-27                                        | Publisher licence on the card                 | Byte check                                  |
| ------------------------ | ----------------------------------------------------------------------------------- | -------------------------------------------------------- | --------------------------------------------- | ------------------------------------------- |
| Removal, WebGPU and WASM | `studioludens/birefnet-lite-512` `4a3c40c36c94093cc1e724d9ea428b8fa4b57dc7`         | `962e67969ec6acec9c19fab76acee4f5e22e990c` (13 Oct 2026) | `license: mit` in the card frontmatter        | LFS SHA-256 matches the tree                |
| Removal, low-memory WASM | `imgly/isnet-general-onnx` `440dea96dd4a3b06bbbf5abec3e26569dd7ec49f`               | Same commit (10 Mar 2025)                                | `license: mit` and nothing else in the README | Not re-downloaded. Tree tip equals the pin. |
| Enhance ×2               | `Xenova/swin2SR-lightweight-x2-64` `92a21aca5713f20faf9a87590cdfbdce2e34112c`       | Same commit (modified 7 Jul 2025)                        | No `license` tag and none in the README       | Not byte-pinned in the app                  |
| Enhance ×4               | `Xenova/swin2SR-compressed-sr-x4-48` `7d3f2242026e00cbd998056c2a11e200fce198a7`     | Same commit (modified 7 Jul 2025)                        | No `license` tag and none in the README       | Not byte-pinned in the app                  |
| Depth blur               | `onnx-community/depth-anything-v2-small` `4472b7362082ad9968fee890ca0f1e5aca36b93d` | Same commit (modified 14 Apr 2026)                       | `license: apache-2.0`                         | Not byte-pinned in the app                  |

**Repository evidence.** Revisions and removal hashes live in
`src/lib/removal-model-specs.ts`, `src/lib/model-notices.ts`,
`src/lib/enhance.ts`, and `src/lib/editor/depth.ts`. Removal routes: BiRefNet
WebGPU fp16 (`model_fp16.onnx`), WebGPU fp32 and WASM fp32 (`model.onnx`);
ISNet WASM fp16 only. Enhance loads fp32 (`enhance.ts` says fp16 fails a Slice
kernel and q8 hangs on WebGPU for these models). Depth tries WebGPU fp16, then
WebGPU fp32, then WASM q8.

### BiRefNet lite

**Externally verified.**

- Pinned revision API:
  <https://huggingface.co/api/models/studioludens/birefnet-lite-512/revision/4a3c40c36c94093cc1e724d9ea428b8fa4b57dc7>.
  Returned `sha` equals the pin. Card: `license: mit`,
  `base_model: ZhengPeng7/BiRefNet_lite`, dataset tag `ZhengPeng7/DIS5K`.
  Files at that commit: README, config, preprocessor, two ONNX files. No
  `LICENSE` file.
- Commit list:
  <https://huggingface.co/api/models/studioludens/birefnet-lite-512/commits/main>.
  The only commit after the pin is `962e679` on 13 Oct 2026, "Add MIT LICENSE
  file and License section".
- Tree listings for both commits share the `onnx` directory oid
  `c5737ef634e74e58f204cc4ce0c0d7b43e6f9f45`, and the same config and
  preprocessor oids. The ONNX bytes did not change when the licence file was
  added.
- LFS objects at the pin
  (<https://huggingface.co/api/models/studioludens/birefnet-lite-512/tree/4a3c40c36c94093cc1e724d9ea428b8fa4b57dc7/onnx>):
  `onnx/model.onnx` oid
  `1cb0fb360dadd15af77c639085d77a9df67db0c64315560c3de005f676345ac2`
  (191,877,254 bytes) and `onnx/model_fp16.onnx` oid
  `eff9216bb2f9d3f023d9c2b7196845a7485739ab1f231593633e4d2344ffc516`
  (98,484,532 bytes). Both equal `REMOVAL_MODEL_SHA256` in this tree.
- `LICENSE` at tip `962e679`, fetched raw: MIT, copyright 2024 ZhengPeng and
  copyright 2026 Studio Ludens V.O.F.
- Upstream weight card `ZhengPeng7/BiRefNet_lite` carries `license: mit`.
  Code repository <https://github.com/ZhengPeng7/BiRefNet/blob/main/LICENSE>
  is MIT, copyright 2024 ZhengPeng.
- The pinned README (fetched raw) says 512×512 is what fits in a browser,
  that 1024 ONNX variants OOM, and that edge detail on large images is
  limited. See the competitor note for how that bounds quality claims.

**Repository evidence.** Notices already say publisher MIT and upstream
`ZhengPeng7/BiRefNet_lite` MIT. They do not yet say that the `LICENSE` file
exists only on the later commit, or that the file names Studio Ludens as well
as ZhengPeng. The bytes at the pin are the bytes at the tip. Moving the pin
forward would pick up the licence file and a README edit, not new weights.
That move is optional and was not made here. A mirror of the pinned revision
should copy the later `LICENSE` text beside the weights rather than invent a
notice.

### ISNet general ONNX

**Externally verified.** The revision API returns `sha` equal to the pin,
`license: mit`, and a README whose only content is that frontmatter. Upstream
code <https://github.com/xuebinqin/DIS> is Apache-2.0 and ships
`DIS5K-Dataset-Terms-of-Use.pdf`. The DIS README separates that dataset's
terms from the Apache code licence. A copy of those dataset terms hosted at
`huggingface.co/datasets/not-lain/DIS5K` says the dataset is for
non-commercial research or education and that commercial use needs the
authors' permission.

**Unknown.** The training mix inside the exact file `isnet-general-use` that
IMG.LY converted. The DIS project publishes it as the general-use checkpoint,
distinct from the academic comparison checkpoint. This pass did not hash the
ONNX bytes against Cutout's pin (the pin's tip equals the revision, and the
app's expected hashes are in `REMOVAL_MODEL_SHA256`; they were not
re-fetched). Also unknown: whether IMG.LY's MIT tag was meant to cover the
weights or only the conversion repo. The README does not say.

**Decision.** Keep both notices, as `docs/provenance.md` already requires:
publisher MIT, upstream Apache-2.0 code. Add no claim that the weights are
free of the DIS5K dataset terms. Do not import the AGPL library that IMG.LY
ships around other copies of this model
(<https://github.com/imgly/background-removal-js>, README licence section,
fetched 2026-11-27).

### Swin2SR conversions

**Externally verified.**

- Both Xenova READMEs at the pinned revisions are a Transformers.js usage
  note. Frontmatter is `base_model` and `library_name` only. The model API
  returns no `license:` tag. Last modified 7 Jul 2025, and the returned `sha`
  equals each pin, so the missing licence is the current tip, not a stale
  commit.
- Upstream cards state Apache-2.0:
  `caidas/swin2SR-lightweight-x2-64` (README frontmatter `license: apache-2.0`)
  and `caidas/swin2SR-compressed-sr-x4-48` (API `license:apache-2.0`, sha
  `1079c3c5fcea8a2c047b270ac8f4c6c18adb27c9`, last modified 13 Dec 2024).
- Code and the author's statement of the project licence:
  <https://github.com/mv-lab/swin2sr>, fetched 2026-11-27. "This project is
  released under the Apache 2.0 license." The README also points at Swin
  Transformer, KAIR, BasicSR, and SwinIR and says to follow their licences.
  Paper: <https://arxiv.org/abs/2209.11345> (ECCV 2022 workshop).

**What that does and does not grant.** Apache-2.0 on the upstream weights and
code allows derivative works if the notices and attribution stay with the
derivative. It does not by itself put a licence on a file a third party
converted and published without a licence. Hugging Face does not fill a
missing licence with Apache-2.0. The Xenova cards attribute the base model.
Attribution is not a grant to redistribute those ONNX bytes.

**Repository evidence.** `model-notices.ts` already says "Not stated" and
names the Apache upstream. `docs/provenance.md` marks both rows OPEN and
forbids inventing a publisher declaration or mirroring them as cleared.
`docs/release-status.md` repeats that the converted-model publisher terms
remain unresolved. This audit agrees. No new fact closes the row.

There is no SHA-256 pin for these files. A mirror that served different bytes
at the same revision path would not be caught by `verifyRemovalModelBytes`,
which ignores unknown model ids.

#### Release alternatives

In order:

1. **Leave the pins and the notices. Do not mirror these two repos.**
   Visitors download them from Hugging Face when they use Enhance. That is
   the current behaviour. It is not a statement that Cutout has the right to
   re-host the files. Acceptable for a candidate that already tells the
   truth in `/licenses`. Not acceptable as a "models included, Apache-2.0"
   release note.
2. **Export ONNX ourselves from the `caidas` Apache-2.0 checkpoints** with
   Optimum or the upstream PyTorch code, write Apache-2.0 and the Conde /
   mv-lab / caidas notices on that new artifact, and pin its hashes. The
   app's measured path is fp32. The comment in `enhance.ts` says fp16 and q8
   are not usable on WebGPU for these graphs, so a new export still has to
   be proven on that fp32 WebGPU path before it replaces the pin. This is
   the alternative that produces a licence Cutout can state. It is engineering
   work, and it is out of scope for this document.
3. **Ship Enhance only when the operator accepts (1), and drop it from a
   build that must mirror every model.** The feature is optional. Removal
   does not depend on it. Dropping it is a product cut, not a patch.
4. **Do not substitute Real-ESRGAN, SwinIR, or another super-resolution
   family in the same change.** Their code licences and their weight licences
   differ, several popular weight files were trained on datasets with their
   own terms, and none of them is wired to this runtime. **Unknown** which
   single public ONNX file would be a drop-in with a stated licence and a
   working WebGPU fp32 graph. That unknown is why (2) is the concrete
   alternative and a swap is not.

### Depth Anything V2 small

**Externally verified.**

- Conversion card at the pinned sha: `license: apache-2.0`,
  `base_model: depth-anything/Depth-Anything-V2-Small`, and
  `new_version: onnx-community/depth-anything-v2-small-ONNX`. The README is
  the usual Transformers.js note plus that licence line.
- Upstream `depth-anything/Depth-Anything-V2-Small` API tag
  `license:apache-2.0`. The weight file there is `depth_anything_v2_vits.pth`,
  not ONNX. Tip sha `03876f8651c73a60fe4c2c48294e09fcb6838fcf` (8 Jul 2024).

Apache-2.0 on both the upstream card and the conversion card is a stated
grant, unlike Swin2SR. It still requires the Apache notice to travel with a
redistribution. The `new_version` pointer means the publisher considers
another repository the current home. **Unknown** whether that newer
repository's files match the pinned graph. Do not move the pin because the
card says `new_version`. A move needs an output comparison this pass did not
run.

**Repository evidence.** Depth is outside `REMOVAL_MODEL_SHA256`. A mirror
can serve it only with the Apache notice retained, and only the small
variant. Other Depth Anything sizes are not covered by this card.

## Training-data rights on the remover

DIS5K terms, as copied with the DIS code and as the PDF text retrieved from
the `not-lain/DIS5K` dataset repo: non-commercial research and education;
commercial use needs the dataset authors' permission. The BiRefNet code
licence does not rewrite those terms.

**Externally verified.** <https://github.com/ZhengPeng7/BiRefNet/issues/306>,
read 2026-11-27.

- 6 Jun 2026, ZhengPeng7: he tried to collect commercially usable datasets;
  DIS code is Apache-2.0 but DIS5K "is under another strictly set license";
  other sets have the same problem; other public models did this too; for
  practical-use models in v2 he intended to separate academic and commercial
  training and state the licence per weights file.
- 24 Oct 2026, same thread: "From my perspective, you can use all the codes /
  model weights under the MIT license." He also says a model that cannot
  regenerate the training images is, in his view, not a conflict; that this
  is his opinion; that the operator is responsible and should talk to a
  lawyer; and that contacting each dataset author is still the formal step.
- 25 Oct 2026: v2 practical-use weights were not trained yet. He would not
  guarantee a version trained only on datasets that "clearly claim commercial
  availability," because few such sets exist.

**Externally verified.** <https://github.com/ZhengPeng7/BiRefNet/issues/331>,
read 2026-11-27. On 17 Nov 2026 ZhengPeng7 answered a question about
`BiRefNet_lite` specifically: from his perspective the MIT tag covers the
weights, an online service, and an ONNX conversion; on whether he obtained
DIS5K commercial permission and whether a commercially filtered lite
checkpoint exists, "No, and it's almost impossible."

**How to use those comments.** They are the author's stated intent, on the
record, that MIT is meant to cover the weights. They are also an admission
that DIS5K's terms were not cleared and that no replacement checkpoint
exists. An intent is not a licence from the DIS5K authors. This audit does
not choose between "ship under the author's MIT grant" and "refuse the
weights." It refuses the sentence "commercially cleared."

The same open question sits on ISNet if that checkpoint was trained with
DIS5K. It sits on BG0's full `BiRefNet_512x512` export as well. Moving from
lite to that export does not escape it.

BRIA's answer to the same problem is a different licence, not a cleaner
BiRefNet. **Externally verified**, <https://huggingface.co/briaai/RMBG-2.0>,
fetched 2026-11-27: weights are open for non-commercial use under
CC BY-NC 4.0; commercial use needs a BRIA agreement; the architecture is
BiRefNet trained on BRIA's own licensed set. The repository is gated. RMBG
2.0 is the wrong drop-in for an MIT app that fetches weights into the
visitor's browser. rembg making `bria-rmbg` the default does not change that.

## BG0 historical notices

**Repository evidence.**

- `NOTICE`, `/licenses` (`src/routes/licenses.tsx`), and `docs/provenance.md`
  say earlier Cutout used BG0 by OpenCoreDev (`@bg0/browser`, Apache-2.0),
  that the current engine was written independently from a behaviour
  specification without BG0's source, and that it contains no code copied
  from BG0.
- `src/lib/no-bg0-import.test.ts` scans `src/` and `server/` for `@bg0/`
  specifiers. `src/lib/engine.test.ts` fails the run if that module is
  imported.
- `src/routes/privacy.tsx` says old `bg0:webgpu-failure:…` entries stored a
  user agent, that Cutout no longer reads them for routing, and that clearing
  local data removes them. Tests in `removal-provider.test.ts` and
  `editor/session.test.ts` lock that behaviour.

**Externally verified.** `@bg0/browser` on npm is Apache-2.0 and tells
readers that model weights keep the licences in the upstream notices. The
live BG0 notices pin the same lite revision Cutout pins, and a different full
model. See [COMPETITOR_RESEARCH.md](COMPETITOR_RESEARCH.md).

**Unknown.** The private history that would show the old dependency and prove
the rewrite never copied source. This public snapshot omits that history on
purpose (`docs/release-status.md`). Absence of an import today does not
reconstruct the rewrite. The acknowledgement is how the project records the
history it is not republishing. Keep it. Do not expand it into a claim this
tree cannot show, and do not delete it.

BG0's notice calls the shared lite export MIT-licensed. That is BG0's summary.
Cutout's notice should keep saying the publisher declared MIT, and this file
records the DIS5K limit on that sentence.

## Shipped software, assets, and what is not a model

**Repository evidence**, from `public/third-party/THIRD_PARTY_NOTICES.txt`,
`public/third-party/source/BUILD.md`, `public/CREDITS.md`, and
`public/sample-provenance.md`. Counts below are `License:` lines in the
generated notices file at this HEAD.

| Kind                                        | What ships                                                                                                                                                  | Terms                                                                | Status                                                                                                                                                                                                                                                                                    |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Application and removal engine              | TypeScript in this repo                                                                                                                                     | MIT, copyright 2026 EgerDev                                          | Stated in `LICENSE` and `NOTICE`. Does not relicense dependencies or weights.                                                                                                                                                                                                             |
| npm closure in the notices                  | 166 MIT, 13 BSD-3-Clause, 10 ISC, 7 Apache-2.0, plus the rows below                                                                                         | Each package's own text                                              | Generated from the lockfile. Not re-audited package by package in this pass.                                                                                                                                                                                                              |
| Odd but permissive notices                  | `caniuse-lite` CC-BY-4.0 (data), `argparse` Python-2.0, `lru-cache` BlueOak-1.0.0, `pako` MIT AND Zlib, `tslib` 0BSD, `imagetracerjs` and `isbot` Unlicense | As named                                                             | No copyleft surprise in that set. `imagetracerjs` is the SVG tracer and is Unlicense in the notices.                                                                                                                                                                                      |
| ExifReader 4.45.0                           | Unmodified, MPL-2.0                                                                                                                                         | Source tarball served at `/third-party/source/exifreader-4.45.0.tgz` | Corresponding source is in-tree. `lightningcss` is also MPL-2.0 and is a build tool, not the photo pipeline.                                                                                                                                                                              |
| HEIC decoder                                | heic-to 1.5.2 rebuilt with libheif 1.23.5 and libde265 1.1.3, asm.js, separate chunk                                                                        | LGPL-3.0-or-later                                                    | Patched to build with Emscripten 5. Corresponding source, patches, and the rebuild recipe are under `public/third-party/source/`. The stock heic-to bundle (libheif 1.22.2, libde265 1.0.16) is not what ships. BG0 still documents that older trio; Cutout's newer pins are intentional. |
| ONNX Runtime Web                            | `1.22.0-dev.20250409-89f8206ba4`, commit `89f8206ba4f1c22c39e0297fb55272e8ce8cd7d0`                                                                         | MIT plus upstream third-party notices                                | Notices copied into `scripts/data/` because the npm package omitted them. Install-time patches are in `scripts/patch-dependencies.mjs`.                                                                                                                                                   |
| Transformers.js                             | `@huggingface/transformers` 3.8.1                                                                                                                           | Apache-2.0                                                           | Same patch script.                                                                                                                                                                                                                                                                        |
| Mark, icons                                 | Project artwork                                                                                                                                             | MIT as part of Cutout                                                | `public/CREDITS.md`.                                                                                                                                                                                                                                                                      |
| Sample, thumbnail, share card, HEIC fixture | Generated 24 Oct 2026                                                                                                                                       | MIT to the extent rights are held                                    | `public/sample-provenance.md`. The OpenAI terms URL in that file was checked by the project on the generation date. This pass did not re-read those terms. AI-output copyright is not settled by an MIT grant. The file already says that.                                                |
| Model weights                               | Not in the git tree or the Docker image's app bundle                                                                                                        | See the tables above                                                 | A mirror is a redistribution. Removal and depth can be mirrored only with their notices. Swin2SR cannot, until alternative 2 above.                                                                                                                                                       |

**Unknown.** Whether every transitive notice in the generated file is complete
beyond the SPDX label the generator printed. The generator's job is that
file; this audit did not open all 166 MIT texts. Copyleft that the generator
did label is only the LGPL HEIC decoder and the MPL packages, and those have
source offers in-tree.

`onnxruntime-node` 1.30.0 is an override so the build does not pull a second
native stack into the server trace. It is not the browser runtime. Do not
describe the browser as running 1.30.0.

## Distribution risks, in the order they can block a release

1. **Swin2SR mirror or a false Apache claim.** Open, and already recorded.
   Blocks a model mirror that includes Enhance, and blocks release notes that
   flatten every weight file to one licence. Does not by itself block a build
   that leaves Enhance on the Hugging Face pins and keeps "Not stated."
2. **DIS5K and the other non-commercial sets inside BiRefNet lite, and
   possibly ISNet.** Open. The author's MIT intent is documented and is not
   a dataset licence. A release note can say the publisher declared MIT. It
   cannot say the training data was cleared. The owner accepts that residual
   risk or does not ship the weights. This document does not make that
   business call.
3. **Unhashed enhance and depth bytes.** A revision pin stops an upstream
   _commit_ from moving. It does not let the app prove the body. Removal
   already can. Extend that check before relying on a mirror. Not done here.
4. **Third-party model hosts.** `studioludens`, `imgly`, `Xenova`, and
   `onnx-community` are not this project. Pins stop silent weight updates.
   They do not stop the host from returning 429 or deleting the repo. The
   README already warns about anonymous rate limits.
5. **LGPL HEIC only if the corresponding source is dropped from a release
   archive.** The source is in the tree now. A release checklist should
   confirm the archive still contains `public/third-party/source/`.
6. **Sample copyright.** Already qualified. Do not register the cat image as
   if it were a wholly owned photograph.
7. **BG0 notice drift.** The dangerous edit is deletion. The current text
   matches the code.

## What remains unknown

- A lawyer's reading of DIS5K terms against a weight file that cannot emit
  the training images. Not researched as case law here.
- IMG.LY's intent behind the one-line MIT card on `isnet-general-onnx`.
- Whether Xenova, or Hugging Face as the later home of those conversions,
  would add an Apache-2.0 tag if asked. No one was contacted. No paid
  licence was requested from BRIA, Adobe, PhotoRoom, or IMG.LY.
- Equality of `onnx-community/depth-anything-v2-small-ONNX` with the pinned
  small graph.
- Private-history proof of the BG0 rewrite.
- SHA-256 of the Swin2SR and depth files the browser actually fetches. The
  revisions were confirmed to resolve; the bodies were not hashed in this
  pass, except BiRefNet's two ONNX files via the Hub's LFS oids.

## Prioritized actions

Do these in order. None of them is implemented by this commit.

1. Keep Swin2SR notices as "Not stated." If a public mirror is part of
   launch, either leave Enhance on Hugging Face or replace those two files
   with an export from the Apache-2.0 `caidas` weights and pin the new
   hashes. Do not copy the Xenova ONNX into the mirror.
2. When removal notices are next edited, cite the Studio Ludens / ZhengPeng
   `LICENSE` text from commit `962e679` even if the weight pin stays on
   `4a3c40c`, and point at BiRefNet issues 306 and 331 instead of calling the
   weights commercially cleared.
3. Add SHA-256 checks for the enhance and depth files the app loads, on the
   same pattern as removal, before those files are served from anywhere but
   the pinned Hugging Face URLs.
4. Leave ISNet, the AGPL IMG.LY SDK, BRIA, and `@bg0/browser` out of the
   dependency tree.
5. Keep the BG0 paragraph in `NOTICE` and on `/licenses`.

## Integrated candidate disposition

The preceding audit describes the public baseline. On the release branch the council elected to gate the Xenova conversions for every new user workflow while their publisher terms remain unclear. The 0.1.0 archives and container images are weight-free. The enabled depth loader verifies the exact pinned JSON and ONNX bytes on secure origins before use. A cache mismatch evicts the affected file and retries once. On native Chrome all three depth variants produced a map from the project sample. A separate cold load replaced a bad cached config with the pinned file and successfully opened the WASM session.

The mirror includes the BiRefNet MIT text from the publisher's later license-only commit, the Apache-2.0 license and a revision-specific model notice. Treat MIT as the publisher's weight grant. The upstream DIS5K commercial-use question remains open. Shipping the application, distributing these models in a mirror, and redistributing training data are distinct decisions. [Mirror attribution](../../public/third-party/model-notices/NOTICE.txt)
