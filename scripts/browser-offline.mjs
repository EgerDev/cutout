// Run against a production server. CUTOUT_OFFLINE_MODEL=1 adds real inference and a model download.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { appCandidates } from "./app-url.mjs";
import { launchChrome, launchChromeContext } from "./chrome.mjs";
import { requireCutout } from "./require-server.mjs";

const production = await requireCutout(appCandidates("http://127.0.0.1:8081/"));
const realModel = process.env.CUTOUT_OFFLINE_MODEL === "1";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const open = (page) => button(page, "On-device models · download ahead").click();
const ready = (page) => page.getByText(/App files verified/).waitFor();
const keys = (page) =>
  page.evaluate(async () =>
    (await caches.keys()).filter((key) => /^cutout-app-[a-f0-9]{64}$/.test(key)),
  );

// A service worker can have its own network context. Drop the connection at the origin too.
// Simulate another release by changing the worker identity and optionally corrupting one file.
async function deployment(t) {
  // Only the trusted production build supplies upstream URLs. A client can
  // select a listed file but cannot add a path, change the host or follow a redirect.
  const worker = await fetch(new URL("/cutout-sw.js", production), { redirect: "error" });
  const manifest = /^const CONFIG = (.+);$/m.exec(await worker.text());
  assert.ok(manifest, "production worker manifest");
  const paths = [
    ...Object.keys(JSON.parse(manifest[1]).files),
    "/cutout-sw.js",
    "/version.json",
    "/sample.jpg?src=private",
  ];
  const routes = new Map(
    paths.map((path) => {
      const target = new URL(path, production);
      assert.equal(target.origin, new URL(production).origin);
      return [path, () => fetch(target, { redirect: "error" })];
    }),
  );
  const state = { offline: false, next: false, broken: false };
  const server = createServer(async (req, res) => {
    if (state.offline) return req.socket.destroy();
    try {
      const upstream = routes.get(req.url);
      if (req.method !== "GET" || !upstream) {
        res.writeHead(404).end();
        return;
      }
      const response = await upstream();
      const headers = new Headers(response.headers);
      for (const key of ["content-length", "content-encoding", "transfer-encoding", "connection"])
        headers.delete(key);
      let bytes = Buffer.from(await response.arrayBuffer());
      if (state.next && req.url === "/cutout-sw.js") {
        bytes = bytes
          .toString()
          .replace(/const BUILD = "[a-f0-9]{64}"/, 'const BUILD = "' + "a".repeat(64) + '"');
        headers.delete("etag");
      }
      if (state.broken && req.url === "/sample.jpg") bytes = Buffer.from("not the pinned sample");
      res.writeHead(response.status, Object.fromEntries(headers));
      res.end(bytes);
    } catch (error) {
      res.destroy(error);
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  return { url: `http://127.0.0.1:${server.address().port}/`, state };
}

test(
  "production restart, verified app and model files, eviction, repair and removal",
  { timeout: 600_000 },
  async (t) => {
    const { url, state } = await deployment(t);
    assert.equal((await fetch(new URL("/unlisted", url))).status, 404);
    const profile = await mkdtemp(join(tmpdir(), "cutout-offline-"));
    const launch = () =>
      launchChromeContext(profile, { bypassCSP: false, args: ["--disable-gpu"] });
    let context = await launch();
    t.after(async () => {
      await context.close();
      await rm(profile, { recursive: true, force: true });
    });
    let page = await context.newPage();
    const original = await page.goto(url);
    const csp = original.headers()["content-security-policy"];
    assert.match(csp, /script-src 'self' 'wasm-unsafe-eval' 'sha256-/);
    await page.evaluate(async () => {
      await caches.open("unrelated");
      const cache = await caches.open("transformers-cache");
      await cache.put(
        "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/config.json",
        new Response("{}"),
      );
    });
    await open(page);
    await page.getByText(/Incomplete or outdated/).waitFor();
    assert.deepEqual(await keys(page), []);
    await button(page, "Save app offline").click();
    await ready(page);
    const [key] = await keys(page);
    assert.ok(key);
    if (realModel) {
      await button(page, "Download BiRefNet lite").click();
      await page.getByText(/Verified offline · (BiRefNet|ISNet)/).waitFor({ timeout: 300_000 });
    }
    const entries = await page.evaluate(async (key) => {
      await fetch("/sample.jpg?src=private");
      await fetch("/version.json");
      return (await (await caches.open(key)).keys()).map((req) => req.url);
    }, key);
    const paths = entries.map((entry) => {
      const parsed = new URL(entry);
      assert.equal(parsed.origin, new URL(url).origin);
      assert.equal(parsed.search, "");
      assert.doesNotMatch(parsed.pathname, /models?\/|version\.json|third-party/);
      assert.doesNotMatch(parsed.pathname, /\.(?:map|onnx)$/);
      return parsed.pathname;
    });
    assert.ok(paths.includes("/"));
    assert.ok(paths.some((path) => path.endsWith(".wasm")));
    assert.ok(paths.some((path) => path.includes("active-workspace")));
    assert.ok(paths.some((path) => path.includes("removal-worker")));
    await context.close();

    // New browser process and renderer. Empty HTTP cache, no network and enforced production CSP.
    context = await launch();
    page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.clearBrowserCache");
    state.offline = true;
    await context.setOffline(true);
    const violations = [];
    page.on("console", (msg) => {
      if (/Content Security Policy|Content-Security-Policy/i.test(msg.text()))
        violations.push(msg.text());
    });
    for (const path of ["/guide", "/"]) {
      const response = await page.goto(new URL(path, url).href);
      assert.equal(response.fromServiceWorker(), true);
      assert.equal(response.status(), 200);
      if (path === "/") assert.equal(response.headers()["content-security-policy"], csp);
      assert.ok(await page.evaluate(() => crossOriginIsolated && document.styleSheets.length > 0));
    }
    await page.evaluate(() => {
      delete window.showSaveFilePicker;
    });
    await open(page);
    await ready(page);
    if (realModel) await page.getByText(/Verified offline · (BiRefNet|ISNet)/).waitFor();
    await page.keyboard.press("Escape");
    if (realModel) {
      await button(page, "Try a sample").click();
    } else {
      const png = await page.evaluate(() => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 96;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, 96, 96);
        ctx.fillStyle = "black";
        ctx.fillRect(24, 24, 48, 48);
        return canvas.toDataURL().split(",")[1];
      });
      const chooser = page.waitForEvent("filechooser");
      await button(page, "Choose files").click();
      await (
        await chooser
      ).setFiles({
        name: "private.png",
        mimeType: "image/png",
        buffer: Buffer.from(png, "base64"),
      });
    }
    await button(page, "Adjust").click({ timeout: realModel ? 150_000 : 15_000 });
    await page.getByText("Framing & presets", { exact: true }).waitFor();
    const download = page.waitForEvent("download");
    await button(page.locator("#cutout-adjust"), "Download PNG").click();
    assert.ok((await stat(await (await download).path())).size > 0);
    assert.deepEqual(violations, []);
    if (realModel) {
      await page.evaluate(async () => {
        const cache = await caches.open("transformers-cache");
        for (const req of await cache.keys())
          if (req.url.endsWith(".onnx")) await cache.put(req, new Response("corrupt"));
      });
    }
    await page.evaluate(async (key) => {
      const cache = await caches.open(key);
      await cache.put("/", new Response("<script>window.injected=true</script>"));
    }, key);
    const damaged = await page.goto(url);
    assert.equal(damaged.status(), 503);
    await page.getByText(/missing or damaged/).waitFor();
    state.offline = false;
    await context.setOffline(false);
    await page.goto(url);
    await open(page);
    if (realModel)
      await page
        .locator("li", { hasText: "BiRefNet lite" })
        .getByText(/Incomplete or outdated/)
        .waitFor();
    await button(page, "Repair offline app").click();
    await ready(page);
    await page.evaluate((key) => caches.delete(key), key);
    await page.reload();
    await open(page);
    await button(page, "Repair offline app").click();
    await ready(page);
    await button(page, "Remove offline app").click();
    await button(page, "Save app offline").waitFor();
    assert.deepEqual(await keys(page), []);
    assert.deepEqual(await page.evaluate(async () => (await caches.keys()).sort()), [
      "transformers-cache",
      "unrelated",
    ]);
    assert.equal(
      await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration("/"))),
      false,
    );
  },
);

test("a corrupt update preserves the live cache, activation and rollback retire only old builds", async (t) => {
  const { url, state } = await deployment(t);
  const browser = await launchChrome({ bypassCSP: false });
  t.after(() => browser.close());
  const context = await browser.newContext();
  let page = await context.newPage();
  await page.goto(url);
  await open(page);
  await button(page, "Save app offline").click();
  await ready(page);
  const [first] = await keys(page);
  const second = "cutout-app-" + "a".repeat(64);
  assert.ok(first && first !== second);
  state.next = true;
  state.broken = true;
  await button(page, "Check for updates").click();
  await page.getByText(/Couldn’t verify the offline app/).waitFor();
  assert.deepEqual(await keys(page), [first]);
  state.broken = false;
  await button(page, "Repair offline app").click();
  for (const target of [second, first]) {
    await page.getByText(/Update verified/).waitFor();
    assert.deepEqual((await keys(page)).sort(), [first, second].sort());
    await page.close();
    page = await context.newPage();
    await page.goto(url);
    await open(page);
    await ready(page);
    assert.deepEqual(await keys(page), [target]);
    if (target === second) {
      state.next = false;
      await button(page, "Check for updates").click();
    }
  }
});
