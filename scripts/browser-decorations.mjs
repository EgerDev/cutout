import { readFile } from "node:fs/promises";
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
  await page.evaluate(() =>
    window.__cutoutTest.useWorkspace.getState().changeEdit({
      sticker: true,
      stickerPadding: 0,
      stickerWidth: 80,
      exportWidth: 500,
      exportHeight: 500,
    }),
  );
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

test("mask follows the clean aperture and quarter turn of a portrait HEIC", async (t) => {
  // Add an essential irot property after the fixture's 64 × 48 crop of a 64 × 64 image.
  const bytes = await readFile(new URL("../src/lib/fixtures/tiny.heic", import.meta.url));
  const ipma = bytes.indexOf("ipma");
  const mdat = bytes.indexOf("mdat");
  const rotate = Buffer.from([0, 0, 0, 9, 105, 114, 111, 116, 1]);
  for (const [box, delta] of [
    ["meta", 10],
    ["iprp", 10],
    ["ipco", 9],
    ["ipma", 1],
  ]) {
    const offset = bytes.indexOf(box) - 4;
    bytes.writeUInt32BE(bytes.readUInt32BE(offset) + delta, offset);
  }
  bytes.writeUInt32BE(mdat + 4 + 10, bytes.indexOf("iloc") + 16);
  bytes[ipma + 14]++;
  const portrait = Buffer.concat([
    bytes.subarray(0, ipma - 4),
    rotate,
    bytes.subarray(ipma - 4, mdat - 4),
    Buffer.from([0x86]),
    bytes.subarray(mdat - 4),
  ]);
  const page = await workspace(t);
  const sizes = await page.evaluate(
    async ({ bytes, settings }) => {
      const { processable, pngSize } = await import("/src/lib/editor/canvas.ts");
      const { encodeMask } = await import("/src/lib/editor/mask-export.ts");
      const source = new File(
        [Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))],
        "portrait.heic",
        { type: "image/heic" },
      );
      const result = await processable(source);
      const mask = await encodeMask({ source, result, settings });
      return [await pngSize(result), mask && (await pngSize(mask))];
    },
    { bytes: portrait.toString("base64"), settings: defaults },
  );
  assert.deepEqual(sizes, [
    { width: 48, height: 64 },
    { width: 48, height: 64 },
  ]);
});

test("iOS 17 mask export offers the processed size and respects cancellation", async (t) => {
  const page = await browser.newPage({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
  });
  t.after(() => page.close());
  await page.goto(e2eUrl(url));
  const source = await sharp({
    create: { width: 6000, height: 4000, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const result = await page.evaluate(
    async ({ bytes, settings }) => {
      const { encodeMask } = await import("/src/lib/editor/mask-export.ts");
      const { pngSize } = await import("/src/lib/editor/canvas.ts");
      const source = new File([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], "large.png", {
        type: "image/png",
      });
      const c = document.createElement("canvas");
      c.width = 3000;
      c.height = 2000;
      c.getContext("2d").fillRect(0, 0, 1500, 2000);
      const result = await new Promise((resolve) => c.toBlob(resolve));
      const input = { source, result, settings };
      let message;
      const cancelled = await encodeMask(input, undefined, (text) => {
        message = text;
        return false;
      });
      const mask = await encodeMask(input, undefined, () => true);
      return { message, cancelled: cancelled === null, size: await pngSize(mask) };
    },
    { bytes: source.toString("base64"), settings: defaults },
  );
  assert.equal(result.cancelled, true);
  assert.match(result.message, /6000 × 4000.*3000 × 2000.*50%/);
  assert.deepEqual(result.size, { width: 3000, height: 2000 });
});
