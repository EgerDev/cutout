import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { REMOVAL_MODELS } from "../src/lib/removal-model-specs.ts";
import { appCandidates } from "./app-url.mjs";
import { launchChrome } from "./chrome.mjs";
import { requireCutout } from "./require-server.mjs";
import { modelHostFrom } from "./site-files.mjs";

const mirror = modelHostFrom(process.env.VITE_MODEL_HOST);
assert.ok(mirror, "Set VITE_MODEL_HOST to the HTTPS base URL used for the production build");
const app = new URL(await requireCutout(appCandidates("http://127.0.0.1:8081/")));
const { modelId, revision, routes } = REMOVAL_MODELS.birefnet;
const modelFile = (file) => new URL(`${modelId}/resolve/${revision}/${file}`, mirror).href;

// The pinned BiRefNet JSON bytes must pass integrity checks before the loader can fetch ONNX.
const metadata = new Map(
  Object.entries({
    "config.json": { model_type: "swin", "transformers.js_config": { dtype: "fp16" } },
    "preprocessor_config.json": {
      do_normalize: true,
      do_rescale: true,
      do_resize: true,
      feature_extractor_type: "ViTFeatureExtractor",
      image_mean: [0.485, 0.456, 0.406],
      image_processor_type: "ViTFeatureExtractor",
      image_std: [0.229, 0.224, 0.225],
      resample: 2,
      rescale_factor: 0.00392156862745098,
      size: { height: 512, width: 512 },
    },
  }).map(([file, contents]) => [modelFile(file), JSON.stringify(contents, null, 2)]),
);
const weights = modelFile(`onnx/${routes.wasm.onnxFile}`);
const unique = (urls) => [...new Set(urls)].sort();

let browser;
before(async () => {
  browser = await launchChrome({ bypassCSP: false, args: ["--disable-gpu"] });
});
after(() => browser?.close());

for (const realm of ["page", "worker"]) {
  for (const [failure, status] of [
    ["weights are missing", 404],
    ["the mirror is down", 503],
  ]) {
    test(
      `${realm} loader uses only the configured mirror when ${failure}`,
      { timeout: 30_000 },
      async (t) => {
        const context = await browser.newContext({ serviceWorkers: "block" });
        t.after(() => context.close());
        const serveMetadata = status === 404;
        const expected = [...metadata.keys(), ...(serveMetadata ? [weights] : [])];
        const requests = [];
        await context.route(
          (url) => url.origin !== app.origin,
          (route) => {
            const url = route.request().url();
            requests.push(url);
            if (!expected.includes(url)) return route.abort();
            const body = serveMetadata ? metadata.get(url) : undefined;
            return route.fulfill({
              status: body ? 200 : status,
              contentType: body ? "application/json" : "text/plain",
              headers: { "Access-Control-Allow-Origin": "*" },
              body: body ?? "Unavailable",
            });
          },
        );

        // Dedicated-worker requests also reach context.route. Trace page fetches separately
        // so a quiet fallback to the main thread cannot satisfy the worker case.
        await context.addInitScript(
          ({ forcePage }) => {
            if (forcePage) {
              window.Worker = new Proxy(window.Worker, {
                construct() {
                  throw new DOMException(
                    "Worker creation blocked for the page loader test",
                    "SecurityError",
                  );
                },
              });
            }
            const fetch = window.fetch;
            window.modelHostPageRequests = [];
            window.fetch = (input, init) => {
              const url = new URL(input instanceof Request ? input.url : input, location.href);
              if (url.origin !== location.origin) window.modelHostPageRequests.push(url.href);
              return fetch(input, init);
            };
          },
          { forcePage: realm === "page" },
        );
        const page = await context.newPage();
        page.setDefaultTimeout(15_000);
        await page.goto(app.href);
        await page
          .getByRole("button", { name: "On-device models · download ahead", exact: true })
          .click();
        await page.getByRole("button", { name: "Download BiRefNet lite", exact: true }).click();
        await page.getByRole("status").filter({ hasText: "Check your connection" }).waitFor();

        assert.deepEqual(
          unique(requests),
          unique(expected),
          "only the pinned mirror URLs were requested",
        );
        const pageRequests = await page.evaluate(() => window.modelHostPageRequests);
        assert.deepEqual(unique(pageRequests), realm === "page" ? unique(expected) : []);
        assert.equal(page.workers().length > 0, realm === "worker", "removal worker was used");
      },
    );
  }
}
