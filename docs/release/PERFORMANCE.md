# Removal performance, resource lifetime and local processing

On this M4 Mac mini, the 1024 × 1365 tabby finished in **8.06 s with BiRefNet Lite/WebGPU** and **9.24 s with ISNet/WASM** from fresh profiles. Five same-page repeats took a median **4.41 s** and **5.33 s**, respectively. The first cut fetched model files. Returning cuts reused those files, including a cut with Chrome offline after an online page reload.

## November 30 development checks

The baseline was `e1e4f09d2ac2b002ccdde2b8cc453419fc9c0ae3`. The edited tree had no recorded revision or source digest. The warm tabby comparison always measured the baseline first, so build and run order were confounded. Separate alternating first-cut and three-photo batch checks used different workloads. The November 30 runs cannot establish a removal or export speedup for a release.

For a removal comparison, use two clean, identified builds with the [reproduction procedure](#reproduction) below. Give the runner each build’s URL, commit and checkout. Use the same pinned model, provider, cache conditions, fixture and warmup count on both sides. The runner alternates pair order, checks the served bytes and records the result hashes.

For the unedited PNG case, start a Vite development server from each revision. Run `node scripts/benchmark/png-export.mjs <server-url>` from the checkout containing the runner, alternating server order between pairs. The probe draws the bundled sample onto a transparent 3000 × 4000 canvas and sets the size limit to the encoded PNG size rounded up to a decimal KB. It reports seven encoder calls after one warmup. Fixture creation and saving to disk are outside the timing. Record both commit IDs, the browser version and host with the samples.

## Build and host

Measured 2026-11-27 Pacific. Cutout 0.1.0 source commit `3b18556a3f67658849967cd1350c47859dc2b0e9`, Node 24.22.0, Playwright 1.63.0 and headless native Chrome 157.0.8103.40. Mac mini Mac16,10, Apple M4 (4 performance and 6 efficiency CPU cores, 10 GPU cores), 16 GB unified memory, macOS 27.0.1 build 26A434. Loopback production Nitro server, 1350 × 940 desktop viewport, cross-origin isolated, default Hugging Face host, Auto quality and original-size outputs.

The production build came from a clean checkout and locked offline npm install. The runner's start/end served-byte checks covered the page, version and assets (82 paths, digest `1804f1f1811f520f2e50f42fe513581fff3de0fa726f32f3017d84037d417f7b`). Lockfile SHA-256 `0de8f6bd4598cc1a38eaa52f77d53087be62c7400d0fd1e0c8282848a4696af3`. The runner and test had local instrumentation edits after the build, which the manifest recorded as release-ineligible. Both variant names pointed at this same build to assess repeatability. Other processes shared the machine. The timings characterize this build and host only.

- **BiRefNet Lite** ran on Apple/metal-3 with fp16 weights at revision `4a3c40c36c94093cc1e724d9ea428b8fa4b57dc7`.
- **ISNet** ran native WASM on the M4, fp16 weights at revision `440dea96dd4a3b06bbbf5abec3e26569dd7ec49f`. Chrome launched with GPU disabled and the page and removal worker received a 4 GiB `navigator.deviceMemory` hint to select the low-memory route. The host retained its physical 16 GB. The completed item and fetched model paths agreed on the selected model.
- **Color key** used the same file picker and workspace. The ink logo reported `method=logo`, `provider=fallback` and no model.

## Wall time and throughput

Times start just before file selection and end at publication of a usable result. They include ingest, model preparation when needed, inference, refinement and encoding. PNG hashing and copying results to the test collector occur afterwards. The consumer progress signal is throttled. The first WebGPU fur cut reached “Finding subject” at 6.62 s and finished at 8.72 s. That 6.62 s includes downloads, preparation and startup. Native model initialization was not isolated.

| Workload                                                          |           BiRefNet configuration | ISNet configuration |
| ----------------------------------------------------------------- | -------------------------------: | ------------------: |
| Cold tabby including first model download, one fresh profile each |                           8.06 s |              9.24 s |
| Warm tabby median, five consecutive replacements                  |                           4.41 s |              5.33 s |
| Same warm repeats, min–max                                        |                      4.16–4.88 s |         5.03–5.66 s |
| Cut tabby offline after online reload, initialized from cache     |                           4.60 s |             10.61 s |
| Ink logo 800 × 600, model-free output                             | 58–163 ms (four same-build runs) |     41 ms (one run) |

A separate WebGPU run on the sample resized to 3000 × 4000 completed in **6.24 s** and retained all 12 MP. A single file-picker selection of the 1630 × 1080 monkey, 1623 × 1080 bear and original tabby finished all three in **6.96 s**, or 25.8 images/minute for that batch. In separate same-build blocks, tabby cuts after other photographs ranged from 1.87 to 3.92 s across four blocks. The results do not establish a device-wide speed ratio. [Quality and route per fixture](QUALITY_BENCHMARKS.md)

## Startup and responsiveness

Lighthouse ran locally against the production landing page with its simulated network and CPU settings. Cold visits reset storage and warm visits followed an ordinary navigation in the same profile. The cold mobile trace initially failed with `NO_NAVSTART`. The retry supplied the metric. These mobile numbers are desktop emulation.

| Lighthouse profile                   | Largest contentful paint | JS/CSS and other assets counted by the audit |
| ------------------------------------ | -----------------------: | -------------------------------------------: |
| Desktop cold, two valid runs         |               524–625 ms |                                194,875 bytes |
| Desktop returning, one run           |                   186 ms |        0 transferred across 19 cached assets |
| Simulated mobile cold, one valid run |                 2,193 ms |                                194,875 bytes |
| Simulated mobile returning, one run  |                   624 ms |        0 transferred across 19 cached assets |

Total blocking time was zero in those landing-page traces. During cuts the page observer saw long tasks. From the first WebGPU image through five tabby replacements it recorded two tasks of at least 50 ms, the longest 89 ms, and seven frame gaps over 34 ms in 2,362 samples. A later interval containing the 12 MP cut and three-image batch had a 322 ms long task. The trace does not assign it to a specific renderer operation.

## Memory and cancellation

Every 500 ms the probe sampled the dedicated Chrome process tree with macOS `ps`. CPU is the sum of sampled process percentages (100% is roughly one core). RSS sums processes and can double-count shared pages. Peaks are the largest observed samples. Transient allocations between samples, GPU allocation totals and GPU utilization were unavailable.

| Measurement                                                  |        WebGPU |      ISNet/WASM |
| ------------------------------------------------------------ | ------------: | --------------: |
| Tabby repeats, process-tree CPU median / maximum             |   139% / 228% |     381% / 392% |
| Tabby repeats, highest sampled process-tree RSS              |     3,203 MiB |       2,738 MiB |
| End of repeat run, page JS heap (unforced GC)                |      7.30 MiB |        7.38 MiB |
| Separate stop/reset sequence, RSS at reset → after 63 s idle | 921 → 525 MiB | 1,525 → 387 MiB |
| Page-created ImageBitmaps closed at reset                    |      55 of 55 |        18 of 18 |
| Tracked page object URLs at reset / after idle               |         0 / 0 |           0 / 0 |
| Observed workers at reset / after idle                       |         4 / 0 |           4 / 0 |

The stop probe scheduled the workspace's Stop action 400 ms after each new item entered the working state. Three replacements per route entered “Stopped.”, remained retryable, and had no result blob after a further 350 ms. Retrying the last stopped item succeeded, as did a fresh replacement. Before reset each stopped item retained its one source URL for Retry. Reset balanced the observed page resources. The removal worker and three runtime workers retired during the following 63 seconds. The GPU sequence also changed feather 40 times and replaced the entire batch. These bounded runs did not show accumulating workers or page object URLs. Native allocators, worker-local bitmaps and long-duration editing across machines remain outside the measurement.

## Network, cache and deletion

The fresh-profile tabby probes observed six external requests per engine path. All were GETs to `huggingface.co` and `us.aws.cdn.hf.co` for the pinned model, configuration and redirects. Playwright reported zero request-body bytes, and the fixture filename did not appear in an external URL. The model host still receives an ordinary web request, including the visitor's IP. This trace covers local file selection and removal. Explicit remote-image import and other optional tools have different network behavior.

| Cold profile         | Playwright-reported external response-body bytes, including redirects | ONNX file in Cache Storage | Origin storage estimate after cut / after Clear |
| -------------------- | --------------------------------------------------------------------: | -------------------------: | ----------------------------------------------: |
| BiRefNet fp16/WebGPU |                                                            98,543,704 |           98,484,532 bytes |                            98,488,320 / 0 bytes |
| ISNet fp16/WASM      |                                                            88,205,632 |           88,152,708 bytes |                            88,156,416 / 0 bytes |

These response sizes came from browser-context `request.sizes()` on finished HTTPS requests. The benchmark CLI's page-target CDP transfer count omits worker traffic. Each clean profile gained three entries in `transformers-cache` (two JSON files and the ONNX file). Workspace reset kept the weights. The Models panel's **Clear BiRefNet lite** action removed all three entries on each route, including ISNet. There were no remote requests on repeat replacements in either lifecycle trace.

After a reload with the server online, disabling network access and selecting the tabby produced the same PNG SHA-256 as an online cut on each route. In a separate probe a hard reload with network off and the HTTP cache disabled failed with `ERR_INTERNET_DISCONNECTED`. Cached weights support processing within a loaded app. A fresh offline navigation still needs the app assets.

## Reproduction

Build in a clean checkout of the measured source commit and note its absolute path as `BUILD_DIR`. The benchmark verifies the served build on both sides of the same-build lane. The corpus manifest records each relative input and alpha path, dimensions, license and SHA-256. Keep the output directory outside the checkout. [Manifest builder](../../scripts/benchmark/build-corpus-manifest.mjs) · [Fixture IDs](QUALITY_BENCHMARKS.md)

```sh
npm ci --ignore-scripts
node scripts/patch-dependencies.mjs
npm run build
NITRO_HOST=127.0.0.1 NITRO_PORT=18453 npm start
```

In another shell, run the benchmark from a checkout containing the updated runner and its installed dependencies. Set `BUILD_DIR` to the served checkout. Set `CORPUS` to the local smoke manifest and `OUT` to a new local artifact directory. To exercise a public visual-only fixture without the photographic dataset, create a one-image smoke manifest from the shipped tabby:

```sh
scratch=$(mktemp -d)
cp "$BUILD_DIR/public/sample.jpg" "$scratch/sample.jpg"
CORPUS="$scratch/manifest.json"
OUT="$scratch/run"
cat > "$CORPUS" <<'JSON'
{
  "schemaVersion": 1,
  "heldoutState": "locked",
  "fixtures": [{
    "id": "tabby", "split": "smoke", "category": "fur", "evaluation": "visual-only",
    "input": {"path": "sample.jpg", "width": 1024, "height": 1365, "sha256": "ef1850694f1ed3393856a3031a2018875fa1d6f91c29ac07de41f70f32ef7dc7"},
    "provenance": {"sourceUrl": "repository:public/sample-provenance.md", "license": "MIT (project rights, if any)"}
  }]
}
JSON
```

```sh
rev=$(git -C "$BUILD_DIR" rev-parse HEAD)
url=http://127.0.0.1:18453
node scripts/benchmark-removal.mjs \
  --baseline-url "$url" --candidate-url "$url" \
  --baseline-commit "$rev" --candidate-commit "$rev" \
  --baseline-dir "$BUILD_DIR" --candidate-dir "$BUILD_DIR" --manifest "$CORPUS" \
  --mode auto --provider webgpu --pairs 2 --warmups 0 --output "$OUT"
node scripts/compare-removal-quality.mjs --benchmark "$OUT"
APP_URL="$url" AUDIT_RUNS=1 npm run audit:performance
```

For the WASM comparison, run the same file selection with Chrome's `--disable-gpu`. On a high-memory host, install a 4 GiB `deviceMemory` getter on the page with `addInitScript` and on each newly created removal worker via Playwright's `worker.evaluate` before route selection. Assert the completed item reports `model === "isnet"` for model outputs. Disabling the GPU alone on a 16 GB machine can select BiRefNet/WASM. Keep capture code outside the app. [Benchmark browser runner](../../scripts/benchmark/browser-runner.mjs)

For lifetime checks, scope a fresh Chrome process tree by its dedicated browser PID, count page URL creation/revocation and page bitmap creation/close, subscribe to terminal workspace states, then sample after repeat, stop, retry, reset and 63 s idle. For privacy checks, attach the request listener to the browser context before navigation so it includes workers. Keep only host/path summaries in shared records. Raw model redirects can contain expiring signed URLs.

## Edge-edit implementation comparison

A separate native Node 24.22.0 probe on the M4 compared the actual `shiftAlpha` and transparent-RGB cleanup functions at baseline `3b18556` and release-preparation commit `e6f5e20c7b4464d0b105d48ee4dc7a110f063ce2`. Release commit `af60ab0` contains the same `shiftAlpha`, `slideExtreme` and `zeroRgbIfTransparent` implementations. The 4000 × 3000 RGBA fixture used RGB (86,64,100) throughout, alpha 255 where 990 < x < 3000 and 700 < y < 2500, and alpha 0 elsewhere. Four pairs alternated version order. Each timed operation received a fresh copy. SHA-256 matched between implementations at every radius on all four pairs.

| Signed radius | Baseline median | Revised median |
| ------------- | --------------: | -------------: |
| −10 px        |        1,421 ms |         509 ms |
| +2 px         |          685 ms |         472 ms |
| +10 px        |          790 ms |         313 ms |

These times cover two pixel passes, excluding decode, display and export encoding. The 12 MP operation uses one additional 12 MB single-channel work buffer plus line scratch. Other work ran on the host. The independent review also matched a brute-force reference across 128 small cases.
