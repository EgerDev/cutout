import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import sharp from "sharp";
import { appCandidates, e2eUrl } from "./app-url.mjs";
import { launchChrome } from "./chrome.mjs";
import { requireCutout } from "./require-server.mjs";
import { defaults } from "../src/lib/editor/model.ts";

const url = await requireCutout(appCandidates("http://127.0.0.1:8080/"));
let browser;
before(async () => {
  browser = await launchChrome();
});
after(async () => {
  await browser?.close();
});
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function workspace(t, mobile = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 320, height: 780 } : { width: 1366, height: 900 },
    reducedMotion: "reduce",
    hasTouch: mobile,
    isMobile: mobile,
  });
  t.after(() => page.close());
  page.setDefaultTimeout(12000);
  await page.goto(e2eUrl(url));
  await page.waitForFunction(() => window.__cutoutTest?.useWorkspace);
  await page.evaluate(async (defaults) => {
    const c = document.createElement("canvas");
    c.width = 200;
    c.height = 100;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#cc0000";
    ctx.fillRect(50, 20, 100, 60);
    ctx.fillStyle = "rgba(255,0,0,0.5)";
    ctx.fillRect(45, 20, 5, 60);
    const result = await new Promise((resolve) => c.toBlob(resolve));
    const items = ["first", "other", "untouched"].map((id) => ({
      id,
      name: id + ".png",
      source: new File([result], id + ".png", { type: "image/png" }),
      sourceUrl: URL.createObjectURL(result),
      preview: null,
      width: 200,
      height: 100,
      resultBlob: result,
      resultUrl: URL.createObjectURL(result),
      status: "done",
    }));
    window.__cutoutTest.useWorkspace.setState({
      items,
      activeId: "first",
      phase: "result",
      selectedIds: ["other"],
      settings: { first: defaults, other: { ...defaults, exposure: 1 } },
    });
  }, defaults);
  await button(page, "Adjust").click();
  return page;
}

async function pixels(file) {
  const { data, info } = await sharp(await file.path())
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [200, 100]);
  return (x, y) => [...data.slice((y * 200 + x) * 4, (y * 200 + x + 1) * 4)];
}
test("outline, padding and selected logo placement reach downloaded PNG pixels", async (t) => {
  const page = await workspace(t, true);
  await page.getByText("Sticker outline", { exact: true }).click();
  await page.getByLabel("Add an outside stroke").check();
  await page.getByLabel("Outline width", { exact: true }).fill("5");
  await page.getByLabel("Sticker padding", { exact: true }).fill("5");
  await page.getByText("Watermark", { exact: true }).click();
  const input = page.locator('input[aria-label="Watermark file"]');
  await input.setInputFiles({
    name: "fake.png",
    mimeType: "image/png",
    buffer: Buffer.from("<svg/>"),
  });
  await page.getByText(/Choose a PNG, JPEG/).waitFor();
  await input.setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: await sharp({ create: { width: 50, height: 25, channels: 4, background: "#00ff00" } })
      .png()
      .toBuffer(),
  });
  await page.getByLabel("Logo position").selectOption("top-left");
  await page.getByLabel("Logo opacity", { exact: true }).fill("100");
  await button(page, "Copy logo to 1 selected").click();
  assert.deepEqual(
    await page.evaluate(() => {
      const store = window.__cutoutTest.useWorkspace;
      const { settings } = store.getState();
      store.getState().undo();
      return [
        !!settings.other.watermarkPng,
        settings.other.exposure,
        settings.other.sticker,
        !!settings.untouched?.watermarkPng,
        !!store.getState().settings.other.watermarkPng,
        document.documentElement.scrollWidth <= innerWidth,
      ];
    }),
    [true, 1, false, false, false, true],
  );
  await button(page, "Close adjust").click();
  const downloading = page.waitForEvent("download");
  await button(page, "Download PNG").click();
  const pixel = await pixels(await downloading);
  assert.deepEqual(pixel(0, 0), [0, 0, 0, 0]);
  assert.deepEqual(pixel(7, 7), [0, 255, 0, 255]);
  assert.deepEqual(pixel(100, 50), [204, 0, 0, 255]);
  assert.deepEqual(pixel(100, 23), [255, 255, 255, 255]);
  assert.equal(pixel(100, 18)[3], 0);
});
test("mask download keeps source coordinates, partial alpha and brush edits despite styling", async (t) => {
  const page = await workspace(t);
  await button(page, "Close adjust").click();
  await page.evaluate(() =>
    window.__cutoutTest.useWorkspace.getState().changeEdit({
      sticker: true,
      shadow: true,
      background: { type: "color", color: "#ff0000" },
      rotate: 60,
      exportWidth: 80,
      exportHeight: 80,
      strokes: [{ mode: "erase", size: 0.25, points: [{ x: 0.5, y: 0.5 }], hardness: 100 }],
    }),
  );
  await button(page, "Download format").click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Mask PNG" }).click();
  const mask = await downloading;
  assert.equal(mask.suggestedFilename(), "first-mask.png");
  const pixel = await pixels(mask);
  assert.deepEqual(pixel(0, 0), [0, 0, 0, 255]);
  assert.deepEqual(pixel(60, 30), [255, 255, 255, 255]);
  assert.deepEqual(pixel(100, 50), [0, 0, 0, 255]);
  const [r, g, b, a] = pixel(46, 40);
  assert.ok(Math.abs(r - 128) <= 1 && r === g && r === b && a === 255);
});
test("marketplace guides mark the actual image and fit restores a safe composition", async (t) => {
  const page = await workspace(t);
  await page.getByText("Framing & presets", { exact: true }).click();
  await page.getByLabel("Export preset").selectOption("etsy");
  await button(page, "Show margin").click();
  const guide = page.locator(".stage-media .product-margin");
  await guide.waitFor();
  await page.waitForFunction(() => {
    const s = window.__cutoutTest.useWorkspace.getState();
    return s.previewWidth === s.previewHeight && s.previewWidth > 0;
  });
  assert.equal(await guide.evaluate((el) => el.style.inset), "10%");
  await page.getByLabel("Padding", { exact: true }).fill("0");
  const issues = () =>
    page.evaluate(async () => {
      const { inspectEditedQuality } = await import("/src/lib/editor/quality-live.ts");
      const s = window.__cutoutTest.useWorkspace.getState();
      const item = s.items[0];
      return (
        await inspectEditedQuality(item.resultBlob, item.source, s.settings.first, 200, 100)
      ).map((issue) => issue.id);
    });
  assert.ok((await issues()).includes("safe-area"));
  await button(page, "Fit to margin").click();
  assert.ok(!(await issues()).includes("safe-area"));
  await button(page, "Show margin").click();
  assert.equal(await guide.count(), 0);
});
