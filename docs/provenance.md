# Code, model and asset provenance

Reviewed during release preparation. This records distribution
evidence and open decisions; an SPDX label alone is not proof of ownership.

## Application license and scope

The owner requested MIT for eligible original Cutout application code, including
the independently implemented removal engine. `LICENSE`, package metadata, the
site and generated notices reflect that grant. Dependencies, vendored source,
model weights and third-party artwork keep their own terms. Previous Apache-2.0
grants remain valid; `public/third-party/Apache-2.0.txt` preserves the prior text.

The application grant covers the owner's eligible original work. It does not
establish ownership of dependency code, external artwork or model weights.
DCO sign-offs certify contributions rather than transferring copyright.
AI-assisted/generated code alone does not establish rights to third-party
templates or assets. Required third-party and historical notices are retained.

## Distribution inventory

| Component / exact version or revision                                                                                                                                       | Origin and declared terms                                                                                                                                                                                                                                                                                              | Changes / distributed form                                                                           | Required evidence and status                                                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Original Cutout application and removal engine                                                                                                                              | Owner's code; MIT                                                                                                                                                                                                                                                                                                      | TypeScript, workers, built client/server                                                             | Root LICENSE and NOTICE; runtime/import/network independence regressions retained. Earlier BG0 acknowledgment retained; no BG0 source used in this work.                                                                                                              |
| Transformers.js 3.8.1                                                                                                                                                       | [Hugging Face](https://github.com/huggingface/transformers.js/tree/3.8.1); Apache-2.0                                                                                                                                                                                                                                  | Install-time model-buffer verification and rejected-inference-chain recovery patches; browser chunks | Exact patches in `scripts/patch-dependencies.mjs`; package license/notices included in generated notices.                                                                                                                                                             |
| ONNX Runtime Web 1.22.0-dev.20250409-89f8206ba4                                                                                                                             | [89f8206ba4f1c22c39e0297fb55272e8ce8cd7d0](https://github.com/microsoft/onnxruntime/tree/89f8206ba4f1c22c39e0297fb55272e8ce8cd7d0); MIT plus compiled third-party notices                                                                                                                                              | GatherND shader-index patches in installed JS; browser WASM/JS                                       | Patch script, `scripts/data/onnxruntime-{LICENSE,ThirdPartyNotices}.txt`, generated notices. Node runtime override is separate.                                                                                                                                       |
| ExifReader 4.45.0                                                                                                                                                           | [Exact npm source](https://registry.npmjs.org/exifreader/-/exifreader-4.45.0.tgz); MPL-2.0                                                                                                                                                                                                                             | Unmodified source bundled for metadata                                                               | Exact package including `src/` and LICENSE served at `/third-party/source/exifreader-4.45.0.tgz`; SHA-512 matches lockfile; SHA-256 `8e082955b0974d78dca9ba632b11e441f551d7a67c96204619a6a778870f8b07`.                                                               |
| heic-to 1.5.2, libheif 1.23.5, libde265 1.1.3                                                                                                                               | [heic-to](https://github.com/hoppergee/heic-to), [libheif](https://github.com/strukturag/libheif), [libde265](https://github.com/strukturag/libde265); LGPL-3.0-or-later                                                                                                                                               | Separate rebuilt CSP asm.js decoder, two Emscripten compatibility patches                            | Corresponding source archives, hashes, patches, pinned build recipe and replacement/relink instructions in `public/third-party/source/BUILD.md`; LGPL/GPL texts served. The pinned Docker rebuild reproduced the vendored decoder byte-for-byte on November 27, 2026. |
| BiRefNet lite conversion `4a3c40c36c94093cc1e724d9ea428b8fa4b57dc7`                                                                                                         | [studioludens/birefnet-lite-512](https://huggingface.co/studioludens/birefnet-lite-512/tree/4a3c40c36c94093cc1e724d9ea428b8fa4b57dc7); publisher MIT; upstream ZhengPeng7/BiRefNet_lite MIT                                                                                                                            | Pinned downloaded weights/config; unmodified                                                         | Revisions and byte hashes in removal-model specs; publisher and upstream remain distinct.                                                                                                                                                                             |
| ISNet conversion `440dea96dd4a3b06bbbf5abec3e26569dd7ec49f`                                                                                                                 | [imgly/isnet-general-onnx](https://huggingface.co/imgly/isnet-general-onnx/tree/440dea96dd4a3b06bbbf5abec3e26569dd7ec49f); publisher MIT; [DIS upstream](https://github.com/xuebinqin/DIS) Apache-2.0                                                                                                                  | Pinned downloaded weights/config; unmodified                                                         | Preserve both declarations and upstream obligations. This is the model repository, not a separate IMG.LY software-package license.                                                                                                                                    |
| Swin2SR ×2 conversion `92a21aca5713f20faf9a87590cdfbdce2e34112c`                                                                                                            | [Xenova/swin2SR-lightweight-x2-64](https://huggingface.co/Xenova/swin2SR-lightweight-x2-64/tree/92a21aca5713f20faf9a87590cdfbdce2e34112c); publisher license not stated; upstream caidas/mv-lab Apache-2.0                                                                                                             | Withdrawn: not downloaded, prepared, mirrored or run by this candidate; not bundled                  | **OPEN; WITHDRAWN:** no licence at this pin (card, API metadata, file list; checked 2026-11-27). Base-model attribution is not a grant for this converted artifact. Do not invent one or mirror it as cleared.                                                        |
| Swin2SR ×4 conversion `7d3f2242026e00cbd998056c2a11e200fce198a7`                                                                                                            | [Xenova/swin2SR-compressed-sr-x4-48](https://huggingface.co/Xenova/swin2SR-compressed-sr-x4-48/tree/7d3f2242026e00cbd998056c2a11e200fce198a7); publisher license not stated; upstream caidas/mv-lab Apache-2.0                                                                                                         | Withdrawn: not downloaded, prepared, mirrored or run by this candidate; not bundled                  | **OPEN; WITHDRAWN:** same evidence and decision as ×2. Pin and notices kept as provenance; Enhance stays unadvertised and off until a licence for this exact artifact is verified.                                                                                    |
| Depth Anything V2 Small conversion `4472b7362082ad9968fee890ca0f1e5aca36b93d`                                                                                               | [onnx-community/depth-anything-v2-small](https://huggingface.co/onnx-community/depth-anything-v2-small/tree/4472b7362082ad9968fee890ca0f1e5aca36b93d); Apache-2.0; upstream Depth-Anything-V2-Small Apache-2.0                                                                                                         | Unmodified runtime download                                                                          | Small variant only; other variants' terms are not interchangeable. Both configs and each supported ONNX variant have pinned SHA-256 digests checked before use on secure origins.                                                                                     |
| Remaining npm production closure and Nitro server/build closure                                                                                                             | Exact versions/integrities in `package-lock.json`; each package's own declared license                                                                                                                                                                                                                                 | Browser modules, generated server code and build tools as identified in notices                      | `public/third-party/THIRD_PARTY_NOTICES.txt` includes Nitro 3.0.260610-beta and its separately locked h3/rou3/srvx runtime versions, with package copyright/license text. No global Apache-to-MIT replacement.                                                        |
| Container runtime base `node:24-alpine@sha256:ebfe2f90462722a7a4de65e91990e97fe0d401c70e0e762c5b53302f905ec1c1` (Alpine 3.24.2, Node.js 24.21.0, npm 11.19.0, Yarn 1.22.22) | [Docker official image](https://github.com/nodejs/docker-node); 18 Alpine packages from [aports](https://gitlab.alpinelinux.org/alpine/aports) under GPL-2.0-only, GPL-2.0-or-later AND LGPL-2.1-or-later (gcc runtime), MPL-2.0 AND MIT, MIT, Apache-2.0 and Zlib; Node.js MIT with bundled notices; npm Artistic-2.0 | Unmodified lower layers of the OCI images only; not in the source or prebuilt server archives        | See "Container base image" below. The local image rehearsal produces `cutout-<version>-base-image-source.tar` with the exact aports recipes and sha512-verified upstream sources. The image's licence label covers only the application layer.                        |
| Mark, icons, sample, share card and fonts                                                                                                                                   | See `public/CREDITS.md` and `public/sample-provenance.md`                                                                                                                                                                                                                                                              | Generated sample, deterministic thumbnail/share card and HEIC fixture; system/local fonts            | Current sample derivatives have recorded origins and byte hashes. Thumbnail/share card independently reproduced byte-for-byte. No font used in the share card. This record does not license former assets.                                                            |

Model files are downloaded separately; they do not become MIT through use by Cutout.
Removal-file byte verification proves identity, not the provenance or safety of a
neural model. A local model mirror is a distribution decision and must retain the
corresponding upstream obligations. No model pin changes are part of this migration.

The README screenshot in `docs/editor-compare.png` shows **Try a sample → Compare** in native Chrome. The capture used release-preparation build `fceafbc7a0f120e0bde4e282442c5289c1a8b0c3`. The release line first included the PNG at `af60ab0cb383b4f2bde7a2ac0437cfffb4e52993`. Its SHA-256 is `38583e9b4a2027fda597eed91fbd124ef7f9b329c3b136e3f738b9ac9009aadc`. The original project UI and sample retain the terms in [the asset inventory](../public/CREDITS.md).

## Container base image

Checked against the `ece283a` rehearsal image, 2026-11-27. Both platforms install the same 18 Alpine
packages from 11 aports origins. Each package's `/lib/apk/db/installed` record names the aports
commit it was built from, and the platform SPDX attestations list the same set. Package licences
as declared by Alpine:

| Origin and version             | Packages                           | Declared licence                                                                      | Source bundled |
| ------------------------------ | ---------------------------------- | ------------------------------------------------------------------------------------- | -------------- |
| alpine-baselayout 3.7.2-r1     | alpine-baselayout, -data           | GPL-2.0-only                                                                          | yes            |
| apk-tools 3.0.8-r0             | apk-tools, libapk                  | GPL-2.0-only                                                                          | yes            |
| busybox 1.37.0-r31             | busybox, busybox-binsh, ssl_client | GPL-2.0-only                                                                          | yes            |
| pax-utils 1.3.9-r1             | scanelf                            | GPL-2.0-only                                                                          | yes            |
| gcc 15.2.0-r5                  | libgcc, libstdc++                  | GPL-2.0-or-later AND LGPL-2.1-or-later (Alpine's label for the GCC runtime libraries) | yes            |
| musl 1.2.6-r2                  | musl, musl-utils                   | MIT; musl-utils MIT AND BSD-2-Clause AND GPL-2.0-or-later                             | yes            |
| ca-certificates 20260909-r0    | ca-certificates-bundle             | MPL-2.0 AND MIT                                                                       | yes            |
| openssl 3.5.8-r0               | libcrypto3, libssl3                | Apache-2.0                                                                            | no             |
| alpine-base, alpine-keys, zlib | alpine-release, alpine-keys, zlib  | MIT, MIT, Zlib                                                                        | no             |

The Node.js layers hold Node 24.21.0, npm 11.19.0 (Artistic-2.0), Corepack and Yarn 1.22.22
(BSD-2-Clause). npm's bundled dependencies keep the licences listed in each platform's SPDX
attestation. That SPDX document also covers the application layer, so its package count is not
a count of the base alone. npm and Yarn ship as JavaScript source. Node's LICENSE lists permissive
terms for its runtime components. Its GPL entries are ICU build scripts with an Autoconf
exception, not part of the binary. The amd64 image carries Node's LICENSE at `/usr/local/LICENSE`;
the arm64 image does not. The current docker-node Alpine Dockerfile unpacks the official musl
tarball only on x64 and compiles Node elsewhere. That was checked on its main branch, not at the
pinned digest. The source bundle includes the LICENSE text. The Alpine layer carries no licence
files of its own, so recipients get the base's licence texts only through the bundle's sources
and recipes.

Distribution scope:

- **Archives.** The source and prebuilt server archives contain no base image and stay
  independently usable. A systemd operator supplies their own Node 24.
- **Build stage.** The `node:24-bookworm-slim` build stage is not distributed; only `.output` is
  copied out of it.
- **Release labels.** `scripts/release/image.sh` labels only the application layer
  (`io.cutout.application.licenses=MIT`). It no longer sets `org.opencontainers.image.licenses`,
  because no single expression is substantiated for the whole image; syft reports Node as NOASSERTION.
  It records `org.opencontainers.image.base.name` and `.base.digest`, read from the Dockerfile `FROM`
  pin, and `io.cutout.base-image-source`, the local bundle filename. `verify_image.py` rejects an
  image-wide licence label. It also requires the base digest label to equal the `node` material in
  each platform's SLSA provenance.
- **Source bundle.** `scripts/release/base_source.py` reads each platform's apk database. It
  fetches the aports directory at the recorded commit and every file in the recipe's `sha512sums`,
  using Alpine's distfiles mirror for upstream tarballs. It verifies each against those checksums and
  writes a deterministic tar plus manifest. Packages whose declared licences all fall in a permissive
  allowlist are listed but not bundled; anything else, including an unrecognised licence, is bundled.
  Any missing recipe, version mismatch, checksum mismatch or SPDX/apk disagreement fails the run. The
  rehearsal for `ece283a` bundled 7 origins (about 106 MB, mostly the GCC tarball).
- **First release.** The tag workflow verifies the local image and bundle, then publishes the source and standalone server archives. Registry promotion is disabled while the accompanying base-image notices and source distribution terms remain under review.
- **Locally built images.** These come from `docker compose up --build` and contain the same kind of
  base. Running one privately distributes nothing. An operator who publishes or hands on such an
  image takes on the base-image obligations. DEPLOYMENT.md shows how to produce the bundle for it.

Open for the owner (not legal advice):

- Whether a release asset in the same repository counts as access to source "from the same place"
  as the GHCR image, or whether a written offer is also wanted.
- How long to keep each bundle. Keep it at least as long as any image digest that uses that base
  remains published. GPLv2 §3(b) offers run three years.
- Whether the arm64 Node LICENSE gap, and the absence of licence texts in the Alpine layer, need
  a fix in the image itself.

## Source snapshot and remaining model decisions

The publication snapshot contains the current application, tests, development
documentation, generated project assets and required third-party materials. It
excludes private development history, internal orchestration/audit records and
restricted benchmark datasets. Those records remain private; this cleanup does
not relicense them or resolve credentials retained in the original private history.

The current `scripts/fixtures/sample.heic` derives from the generated sample in
`public/sample-provenance.md`. No former sample or historical benchmark copy is
included in this source snapshot.

The two pinned Xenova Swin2SR conversion-license decisions in the table remain
open. Upstream terms and publisher metadata are recorded separately. Preserve
their exact revisions and required notices; do not describe an unstated publisher
license as an established grant or redistribute a mirror as cleared. This source
cleanup does not resolve that question or change the models the app downloads.
The later withdrawal below does change them; the licence question stays open.

## Swin2SR withdrawal (2026-11-27)

Evidence, checked at both pinned revisions on 2026-11-27: each Xenova repository's
`README.md` front matter declares only `base_model` and `library_name`; the Hugging Face
API reports no `license` tag or `cardData.license`; the file list holds no LICENSE or
NOTICE file. The card names the caidas base model (Apache-2.0) but states no terms for
the converted ONNX files. Their publisher licence is therefore "not stated", which is
not the same as unlicensed and is not a grant either.

Decision: until a licence for the exact converted artifacts is verified, this candidate
marks both entries `withdrawn` in `src/lib/model-notices.ts`, and every path refuses them:

- **Inference and preparation:** `enhance.ts` (page and worker loaders, `enhanceFile`),
  `enhance-worker.ts`, `prepareModel` and the store's `enhanceActive` reject before a
  worker, Transformers.js import or request.
- **UI:** the Enhance tool and dialog are not rendered; the guide and privacy page no
  longer describe it as available. The Models panel offers no Download for Swin2SR and
  Download all skips it.
- **Mirror:** `scripts/mirror-models.mjs` neither lists nor fetches withdrawn models.
- **Kept:** both entries, their revisions and upstream attribution stay on `/licenses`
  and in `THIRD_PARTY_NOTICES.txt`, under a separate withdrawn heading. Files an earlier
  version cached still appear in the Models panel with Clear only, and clearing local
  data still removes the legacy `cutout.enhance.tileMs` timing key.

Existing work is preserved: a saved workspace holds each image's name, size, source and
result files and edit settings, with no model or enhancement record, so a session that
contains an enhanced image restores as an ordinary image. To enlarge without a model,
the export width and height in Adjust (up to 4096 px) perform a standard local resize,
labelled in the guide as adding pixels but no detail.
To restore Enhance, verify sufficient terms for the exact converted files at the pins,
record them here, and remove the `withdrawn` markers. Until then, tests reach the dormant
loader and dialog only through test-only module mocks that open the gate, with every
Swin2SR request held or refused; nothing in the app bypasses it.

Before publication, review the exact source/output archive contents, notices,
checksums and verification scope. Packaging a clean snapshot does not authorize
publishing a repository, release or deployment. See
[release-status.md](release-status.md) for the current disposition.
