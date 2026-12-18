import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { webkit } from "playwright";
import { launchFirefox } from "./firefox.mjs";
import { launchChrome, tolerantTest } from "./chrome.mjs";
import { appCandidates } from "./app-url.mjs";
import { requireCutout } from "./require-server.mjs";
import { expectConfirm, waitForCutout } from "./e2e/cutout-result.mjs";
import { ENHANCE_OFFERED, ENHANCE_WITHDRAWN_MESSAGE } from "../src/lib/model-notices.ts";

/**
 * The enforced Content-Security-Policy must not break the product: every page, a
 * sample removal, a HEIC decode (heic-to's blob: worker), enhance ×2 and depth-aware
 * blur run with zero `securitypolicyviolation` events. While
 * Swin2SR is withdrawn (model-notices.ts), the enhance stage instead proves that a direct
 * enhance call refuses and that no page, worker or stage ever requests a Swin2SR file.
 * Needs a production build (dev sends no CSP): `npm run build && npm start`, then
 * APP_URL=http://127.0.0.1:<port>/ node --test scripts/browser-csp.mjs
 * First run downloads every model from Hugging Face (several hundred MB per browser).
 * Stages run on fresh pages in one shared context: page.close() releases the renderer's
 * model sessions while the context keeps the model caches, so nothing re-downloads.
 */
const url = await requireCutout(appCandidates("http://127.0.0.1:8081/"));
const at = (path) => new URL(path, url).href;
const MODEL_WAIT = 15 * 60_000;
const browserTest = tolerantTest(test, (name) => name.startsWith("WebKit:"));

function modelResponse(response, path) {
  if (!response.ok()) return false;
  let request = response.request();
  while (request) {
    if (path.test(new URL(request.url()).pathname)) return true;
    request = request.redirectedFrom();
  }
  return false;
}

const hasGpuAdapter = async () => {
  for (const options of [
    { powerPreference: "high-performance" },
    { powerPreference: "low-power" },
    undefined,
  ]) {
    try {
      if (await navigator.gpu?.requestAdapter(options)) return true;
    } catch {
      // Try the next preference, just as removal does.
    }
  }
  return false;
};

for (const [name, launch] of [
  ["Chromium", () => launchChrome({ bypassCSP: false })],
  ["Firefox", () => launchFirefox()],
  ["WebKit", () => webkit.launch()],
]) {
  browserTest(
    `${name}: pages and every model feature run without a CSP violation`,
    { timeout: 60 * 60_000 },
    async (t) => {
      const policy = (await fetch(url)).headers.get("content-security-policy");
      assert.match(
        policy ?? "",
        /script-src 'self' 'wasm-unsafe-eval' 'sha256-/,
        `${url} must be a production build`,
      );

      const browser = await launch();
      try {
        const violations = [];
        const errors = [];
        const unexpectedDialogs = [];
        // A fresh context has empty caches, so each model family's first load must be a
        // real .onnx response — count them instead of trusting a settled state alone.
        const fetched = { removal: 0, enhance: 0, depth: 0 };
        const adapters = new WeakMap();
        /** Every Swin2SR request any page or worker makes, answered or not. */
        const swinRequests = [];
        const record = (source) => (message) => {
          const text = message.text();
          if (/\[csp-violation\]|Content[- ]Security[- ]Policy/i.test(text))
            violations.push(`${source}: ${text}`);
        };
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
        context.on("request", (request) => {
          if (/swin2sr/i.test(request.url())) swinRequests.push(request.url());
        });
        context.on("response", (response) => {
          if (modelResponse(response, /(?:birefnet|isnet)[^?]*\.onnx$/i)) fetched.removal++;
          if (modelResponse(response, /swin2sr[^?]*\.onnx$/i)) fetched.enhance++;
          if (modelResponse(response, /depth-anything.*\.onnx$/i)) fetched.depth++;
        });
        // Bound event/locator waits. Evaluate still awaits returned promises without
        // this deadline, so Enhance below is scheduled before a bounded state wait.
        context.setDefaultTimeout(MODEL_WAIT);
        await context.addInitScript(() =>
          document.addEventListener("securitypolicyviolation", (e) =>
            console.warn("[csp-violation]", e.violatedDirective, e.blockedURI, e.sample),
          ),
        );

        /** A wired page: page-scope CSP listener, worker-scope listeners, model counters. */
        const freshPage = async () => {
          const page = await context.newPage();
          page.on("console", record("page"));
          page.on("pageerror", (error) => errors.push(error.message));
          // Worker violations fire in the worker's own scope, which init scripts never reach.
          page.on("worker", (worker) => {
            if (/removal-worker/.test(worker.url()) && !adapters.has(page))
              adapters.set(
                page,
                worker.evaluate(hasGpuAdapter).catch(() => null),
              );
            worker.on("console", record(`worker ${worker.url()}`));
            worker
              .evaluate(() =>
                self.addEventListener("securitypolicyviolation", (e) =>
                  console.warn("[csp-violation]", e.violatedDirective, e.blockedURI, e.sample),
                ),
              )
              .catch(() => {});
          });
          return page;
        };
        const done = (page, name) => waitForCutout(page, name, null, MODEL_WAIT);
        /** What the store recorded for the stage's active item (provider/device evidence). */
        const readProviders = (page) =>
          page.evaluate(() => {
            const s = window.__cutoutTest.useWorkspace.getState();
            const item = s.items.find((i) => i.id === s.activeId);
            return {
              name: item?.name ?? null,
              provider: item?.provider ?? null,
              enhanced: item?.enhanced ?? null,
            };
          });
        /** Stage B/C pages start empty: any dialog here is unexpected and fails the test. */
        const watchDialogs = (page) =>
          page.on("dialog", (dialog) => {
            unexpectedDialogs.push(`${dialog.type()}: ${dialog.message()}`);
            dialog.dismiss().catch(() => {});
          });
        const providerMap = { browser: name, version: browser.version() };

        // Stage A: enforcement probe, every page, a real removal, the HEIC decode.
        let page = await freshPage();

        // The listener works: an unhashed inline script is reported.
        await page.goto(at("/guide"), { waitUntil: "load" });
        await page.evaluate(() => {
          const script = document.createElement("script");
          script.textContent = "window.cspProbe = 1";
          document.head.append(script);
        });
        await assert.doesNotReject(
          waitFor(() => violations.length > 0),
          "violations are detected",
        );
        assert.equal(
          await page.evaluate(() => window.cspProbe),
          undefined,
          "the policy is enforced",
        );
        violations.length = 0;

        for (const path of [
          "/",
          "/guide",
          "/library",
          "/licenses",
          "/privacy",
          "/terms",
          "/nope",
        ]) {
          await page.goto(at(path), { waitUntil: "load" });
          await page.locator("h1").first().waitFor();
          await page.waitForTimeout(500);
        }
        assert.equal(await page.title(), "Page not found · Cutout");

        await page.goto(at("/?e2e"), { waitUntil: "load" });
        await page.waitForFunction(() => window.__cutoutTest?.useWorkspace);
        assert.ok(await page.evaluate(() => crossOriginIsolated), "cross-origin isolated");

        await page.getByText("Try a sample").click();
        const sample = await done(page, "sample.jpg");
        const adapter = adapters.has(page)
          ? await adapters.get(page)
          : await page.evaluate(hasGpuAdapter);
        assert.equal(sample.method, "model");
        assert.match(sample.model, /^(birefnet|isnet)$/);
        assert.match(sample.provider, /^(webgpu|wasm)$/);
        if (adapter !== null) {
          assert.equal(
            sample.provider,
            adapter ? "webgpu" : "wasm",
            "sample uses the available inference provider",
          );
        }
        const alpha = await page.evaluate(async () => {
          const state = window.__cutoutTest.useWorkspace.getState();
          const item = state.items.find((entry) => entry.id === state.activeId);
          const bitmap = await createImageBitmap(item.resultBlob);
          const canvas = document.createElement("canvas");
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(bitmap, 0, 0);
          bitmap.close();
          const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
          let clear = 0,
            opaque = 0;
          for (let i = 3; i < data.length; i += 4) {
            if (data[i] <= 16) clear++;
            if (data[i] >= 239) opaque++;
          }
          return { clear: (clear * 4) / data.length, opaque: (opaque * 4) / data.length };
        });
        providerMap.sample = { ...sample, adapter, ...alpha };
        assert.ok(
          alpha.clear > 0.05 && alpha.opaque > 0.05,
          `sample has a subject and removed background: ${JSON.stringify(alpha)}`,
        );

        // Opening a file replaces the sample; Chromium and Firefox decode HEIC with heic-to.
        const heic = await readFile(new URL("./fixtures/sample.heic", import.meta.url));
        await Promise.all([
          expectConfirm(page, /^Replace the open images\?/),
          page
            .getByLabel("Choose files", { exact: true })
            .setInputFiles({ name: "sample.heic", mimeType: "image/heic", buffer: heic }),
        ]);
        const replaced = await waitForCutout(page, "sample.heic", sample.id, MODEL_WAIT);
        assert.equal(replaced.count, 1);
        assert.ok(fetched.removal > 0, "no BiRefNet/ISNet .onnx response was seen");
        providerMap.A = await readProviders(page);
        await page.close();

        // CSP coverage needs real model execution, not a large inference workload.
        // Keep the HEIC decode/removal above, then use an owned 32px control so both
        // x2 runs stay within Swin2SR's minimum 64px tile and do not exhaust a dev Mac.
        // Stage B: a fresh page (stage A's sessions released) with an empty workspace,
        // so opening the control asks nothing — a dialog here would be unexpected.
        page = await freshPage();
        watchDialogs(page);
        await page.goto(at("/?e2e"), { waitUntil: "load" });
        await page.waitForFunction(() => window.__cutoutTest?.useWorkspace);
        const control = await page.evaluate(() => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 32;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, 32, 32);
          ctx.fillStyle = "#273b51";
          ctx.fillRect(8, 8, 16, 16);
          return canvas.toDataURL("image/png").split(",")[1];
        });
        await page.getByLabel("Choose files", { exact: true }).setInputFiles({
          name: "csp-control.png",
          mimeType: "image/png",
          buffer: Buffer.from(control, "base64"),
        });
        await done(page, "csp-control.png");

        // Withdrawn: a direct call (no UI offers it) refuses at once and starts nothing.
        if (!ENHANCE_OFFERED) {
          const refused = await page.evaluate(async () => {
            const store = window.__cutoutTest.useWorkspace;
            await store.getState().enhanceActive({ scale: 2 });
            const s = store.getState();
            const item = s.items.find((i) => i.id === s.activeId);
            return { error: s.errorMessage, enhancing: s.enhancing, enhanced: item?.enhanced };
          });
          assert.deepEqual(refused, {
            error: ENHANCE_WITHDRAWN_MESSAGE,
            enhancing: null,
            enhanced: undefined,
          });
          assert.equal(await page.getByRole("button", { name: "Enhance", exact: true }).count(), 0);
        }
        // Enhancing is set synchronously, so each wait starts while the run is in flight.
        // The evaluate must not return enhanceActive's promise: page.evaluate would await
        // the whole run with no deadline of its own, outside MODEL_WAIT.
        for (let round = 0; ENHANCE_OFFERED && round < 2; round++) {
          await page.evaluate(() => {
            void window.__cutoutTest.useWorkspace.getState().enhanceActive({ scale: 2 });
          });
          await page.waitForFunction(
            () => {
              const s = window.__cutoutTest.useWorkspace.getState();
              if (s.errorMessage) throw new Error(s.errorMessage);
              const item = s.items.find((i) => i.id === s.activeId);
              return !s.enhancing && item.enhanced && item.status === "done";
            },
            null,
            { timeout: MODEL_WAIT, polling: 500 },
          );
        }
        if (ENHANCE_OFFERED) assert.ok(fetched.enhance > 0, "no Swin2SR .onnx response was seen");
        providerMap.B = await readProviders(page);
        await page.close();

        // Stage C: another fresh page; depth-aware blur loads Depth Anything and renders.
        page = await freshPage();
        watchDialogs(page);
        await page.goto(at("/?e2e"), { waitUntil: "load" });
        await page.waitForFunction(() => window.__cutoutTest?.useWorkspace);
        await page.getByLabel("Choose files", { exact: true }).setInputFiles({
          name: "csp-control.png",
          mimeType: "image/png",
          buffer: Buffer.from(control, "base64"),
        });
        await done(page, "csp-control.png");

        const changeBlur = (patch) =>
          page.evaluate((patch) => {
            const store = window.__cutoutTest.useWorkspace;
            window.cspPreviousPreview = store.getState().previewBitmap;
            store.getState().changeEdit(patch);
          }, patch);
        const waitForPreview = () =>
          page.waitForFunction(
            () => {
              const s = window.__cutoutTest.useWorkspace.getState();
              if (s.errorMessage) throw new Error(s.errorMessage);
              return (
                !s.previewBusy && s.previewBitmap && s.previewBitmap !== window.cspPreviousPreview
              );
            },
            null,
            { timeout: MODEL_WAIT, polling: 500 },
          );
        // A 28px blur averages almost the entire 32px control into one colour.
        await changeBlur({ background: { type: "blur" }, blurAmount: 6 });
        await waitForPreview();
        const previewPixels = () => {
          const { previewBitmap } = window.__cutoutTest.useWorkspace.getState();
          const canvas = document.createElement("canvas");
          canvas.width = previewBitmap.width;
          canvas.height = previewBitmap.height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(previewBitmap, 0, 0);
          return Array.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
        };
        const plain = await page.evaluate(previewPixels);
        await changeBlur({ blurDepth: true });
        await waitForPreview();
        assert.ok(fetched.depth > 0, "no successful Depth Anything weight response was seen");
        const depth = await page.evaluate(previewPixels);
        assert.equal(plain.length, 32 * 32 * 4);
        assert.equal(depth.length, plain.length);
        let changedPixels = 0;
        for (let p = 0; p < 32 * 32; p++) {
          const x = p % 32,
            y = Math.floor(p / 32);
          if (x >= 8 && x < 24 && y >= 8 && y < 24) continue;
          if (Math.abs(depth[p * 4] - plain[p * 4]) >= 3) changedPixels++;
        }
        assert.ok(changedPixels >= 8, `depth-aware blur changed ${changedPixels} control pixels`);

        assert.equal(await page.getByLabel("Describe what to find").count(), 0);
        providerMap.C = { ...(await readProviders(page)), changedPixels };
        await page.close();

        t.diagnostic(JSON.stringify({ ...providerMap, fetched, swinRequests }));
        if (!ENHANCE_OFFERED) assert.deepEqual(swinRequests, [], "a withdrawn model was requested");
        assert.deepEqual(unexpectedDialogs, [], "no unexpected dialogs");
        assert.deepEqual(errors, [], "no uncaught page errors");
        assert.deepEqual(violations, [], "no Content-Security-Policy violations");
      } finally {
        await browser.close();
      }
    },
  );
}

async function waitFor(check, timeout = 5000) {
  const end = Date.now() + timeout;
  while (!check()) {
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((r) => setTimeout(r, 50));
  }
}
