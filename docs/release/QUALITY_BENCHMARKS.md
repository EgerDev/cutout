# Removal quality on Apple M4

On 11 annotated AIM-500 photographs, BiRefNet Lite/WebGPU averaged **0.844 mask IoU** and ISNet/WASM averaged **0.786**. Both exceeded 0.99 on the stuffed bear. Both struggled with glass, dark streaks and dandelion filaments. The flat ink logo reproduced its silhouette and interior hole on either browser configuration. This is a case study of the shipped Auto pipeline, including its recovery decisions.

Tested 2026-11-27 Pacific on Cutout 0.1.0, commit `3b18556a3f67658849967cd1350c47859dc2b0e9`, Chrome 157.0.8103.40, macOS 27.0.1 and an M4 Mac mini with 16 GB unified memory. The WebGPU adapter reported Apple/metal-3. The ISNet run used the same hardware with GPU disabled and a controlled 4 GiB device-memory hint in the page and removal worker. The hint selects the production route. Both ran real pinned weights and recorded the completed workspace item's model, method and provider. [Build and measurement procedure](PERFORMANCE.md)

## Annotated photographs

Each row compares the exported PNG's alpha channel with the corresponding publisher-supplied matte at its original dimensions. Mask IoU and Dice threshold both alphas at 128/255. Boundary F1 uses exact pixel matches between four-neighbor boundaries at that threshold. A one-pixel offset costs boundary agreement even on an otherwise good silhouette.

| AIM-500 image and subject                               | BiRefNet IoU | ISNet IoU | BiRefNet boundary F1 | ISNet boundary F1 |
| ------------------------------------------------------- | -----------: | --------: | -------------------: | ----------------: |
| 004cddc9 · monkey fur and extended arm                  |         .985 |      .938 |                 .499 |              .210 |
| 0a09b978 · stuffed bear                                 |         .994 |      .994 |                 .613 |              .675 |
| 0bcaa573 · faint diagonal streaks on dark ground        |         .340 |      .324 |                 .499 |              .479 |
| 0fc8d771 · hair and shoulders against a busy background |         .994 |      .990 |                 .657 |              .668 |
| 1b6adf19 · iris, petals and stem                        |         .996 |      .914 |                 .890 |              .837 |
| 1c321c56 · drink pouring into a glass                   |         .367 |      .146 |                 .257 |              .019 |
| 0c33063a · two separate banana peels                    |         .973 |      .820 |                 .667 |              .477 |
| 0c8f03f0 · thin upright splash and droplets             |         .731 |      .701 |                 .697 |              .582 |
| 1eb22a49 · clothing, backpack and gaps between arms     |         .998 |      .994 |                 .856 |              .757 |
| 2c03ea4e · pale chair against a pale background         |         .990 |      .990 |                 .503 |              .516 |
| 2b9227eb · dandelion filaments                          |         .912 |      .837 |                 .060 |              .110 |

| Unweighted mean across the 11 photos |  IoU | Dice | SAD/1000 | Alpha MAE | Alpha MSE | Gradient MAE | Boundary F1 |
| ------------------------------------ | ---: | ---: | -------: | --------: | --------: | -----------: | ----------: |
| BiRefNet configuration               | .844 | .892 |    34.63 |     .0200 |     .0063 |        .0044 |        .563 |
| ISNet configuration                  | .786 | .844 |    61.96 |     .0350 |     .0198 |        .0049 |        .484 |

Alpha and adjacent-pixel gradients are scored on the 0–1 scale. SAD/1000 sums absolute alpha errors per image and divides by 1,000. Each photo has equal weight in the mean. For the dark streaks the WebGPU run reported `model=birefnet`, `provider=webgpu`, `method=flood`. Its score includes the flood recovery. The other photographic runs reported the model method. Real systems choose these routes for different device capabilities, and these 11 cases do not estimate population accuracy. [Scoring implementation](../../scripts/benchmark/quality.mjs)

## Visual inspection

- Against a light gray replacement background, the BiRefNet glass result lost almost all of the bottle, handle and rim. ISNet kept their outline but made large regions of the glass opaque. The reference preserved partial alpha along the reflected light. Checking only whether the glass was recognizable would miss this difference.
- BiRefNet kept both banana peels. ISNet lost the white ends of the right-hand lobes. Both kept the backpack and the background gaps between the subject's arms. On the monkey, ISNet left patches below the extended arm.
- The dandelion looked broadly round on both paths, yet both produced a dark, ragged fringe against gray. Its high silhouette IoU and low boundary F1 describe different visible properties. Dark streaks became patchy, with many faint segments missing.
- The project's 1024 × 1365 silver tabby retained its ears, tail and paws on both paths. It has no reference matte and contributes no numeric score. [Sample provenance](../../public/sample-provenance.md)

## Known-alpha controls

| Generated control                                                         | Result                                                                       | BiRefNet configuration IoU | ISNet configuration IoU |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------: | ----------------------: |
| Black 800 × 600 triangle with an interior triangular hole on white        | Color key (`logo`), hole retained, boundary F1 1.000                         |                      1.000 |                   1.000 |
| Twelve dark linked ellipses, 4 px stroke on a near-black field, 900 × 510 | Both used a model. Broken links remained visible on gray.                    |                       .192 |                    .269 |
| Opaque rectangle with a soft contact shadow on a pale field, 900 × 510    | Both used `illustration` and retained the shadow. The reference excludes it. |                       .811 |                    .811 |

The chain tests jewelry-like geometry. Actual jewelry photography, cast reflections across multiple surfaces and a held-out model comparison remain unmeasured. These generated controls are CC0 and are excluded from the photographic means.

## Fixture provenance and repeatability

The six photos through 1c321c56 above, the logo and the tabby ran first. Five additional smoke/tune photographs broadened coverage of multiple objects, thin details, clothing, pale backgrounds and fine strands. All selected results appear above. No held-out fixtures were opened. The two same-build WebGPU profiles completed 32 runs on the first eight inputs. The first-pair PNG and decoded RGBA hashes matched for all eight, and every repeated PNG matched its first-pair hash. ISNet returned identical PNG bytes over five consecutive repeat cuts of the tabby.

The photographs and reference mattes are from Li, Zhang and Tao, _Deep Automatic Natural Image Matting_, IJCAI 2021, AIM-500 v1.0. The dataset agreement identifies MIT terms and reserves underlying image copyrights to their owners. Source IDs, input and matte SHA-256s were checked from the local corpus manifest. The photographs, outputs, contact sheets, browser profiles and raw traces stay outside the source and build distributions. [Dataset and release agreement](https://jizhizili.github.io/files/aim_dataset_agreement/AIM-500_Dataset_Release_Agreement.pdf) · [Dataset repository at reviewed revision](https://github.com/JizhiziLi/AIM/tree/48e3dc8d0f7308b42fe0593beb51f33e63ed2ddc)

## Integrated engine comparison

On the same M4 and Chrome, the engine at `08fc7b466a8a7e59be96eb7b1cbd96a1975f23b8` matched `3b18556` on every one of 15 inputs across two providers. All 30 outputs matched on PNG, decoded RGBA, alpha, native dimensions, method, model and provider. Each photograph's ground-truth metric delta was zero. Four additional downloads with ±10 px edge adjustment on the hair and logo fixtures matched encoded and decoded pixels.

The WebGPU comparison used one fresh pair of clean production builds. The runner's served-byte checks passed at both ends and its manifest marked the measurement release-eligible. The CPU/WASM comparison used a new candidate profile, a 4 GiB device-memory hint and the baseline's recorded image bytes, dimensions, route and SHA-256. The combined fixture manifest SHA-256 was `550d287c899d2086308d146b3f0e955b3a1fb04dfb8e182300587c5ed8a6ba43`. The difficult glass, streak and filament outcomes in the table persisted.
