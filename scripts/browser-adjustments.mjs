import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import sharp from "sharp";
import { appCandidates, e2eUrl } from "./app-url.mjs";
import { launchChrome } from "./chrome.mjs";
import { requireCutout } from "./require-server.mjs";

const url = await requireCutout(appCandidates("http://127.0.0.1:8080/"));
let browser;
before(async () => {
  browser = await launchChrome();
});
after(async () => {
  await browser?.close();
});

async function openAdjust(t, mobile = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 360, height: 780 } : { width: 1366, height: 900 },
    reducedMotion: "reduce",
    hasTouch: mobile,
    isMobile: mobile,
  });
  t.after(() => page.close());
  page.setDefaultTimeout(10000);
  if (mobile) await page.addInitScript(() => localStorage.setItem("cutout:theme", "paper"));
  await page.goto(e2eUrl(url));
  await page.waitForFunction(() => window.__cutoutTest?.useWorkspace);
  const buffer = await sharp({
    create: { width: 160, height: 160, channels: 4, background: "#ffffff00" },
  })
    .composite([
      { input: { create: { width: 90, height: 90, channels: 4, background: "#af4633" } } },
    ])
    .png()
    .toBuffer();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose files", exact: true }).click();
  await (await chooser).setFiles({ name: "product.png", mimeType: "image/png", buffer });
  await page.waitForFunction(
    () => window.__cutoutTest.useWorkspace.getState().items[0]?.status === "done",
  );
  await page.getByRole("button", { name: "Adjust", exact: true }).click();
  return page;
}

const button = (page, name) => page.getByRole("button", { name, exact: true });
const edit = (page) =>
  page.evaluate(() => {
    const s = window.__cutoutTest.useWorkspace.getState();
    return s.settings[s.activeId];
  });
async function pixels(page) {
  return page.evaluate(async () => {
    const { encodeExport } = await import("/src/lib/editor/export.ts");
    const s = window.__cutoutTest.useWorkspace.getState();
    const item = s.items.find((i) => i.id === s.activeId);
    const { blob } = await encodeExport({
      source: item.source,
      result: item.resultBlob,
      settings: s.settings[s.activeId],
    });
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 160;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const pixel = (x, y) => [...ctx.getImageData(x, y, 1, 1).data];
    return { subject: pixel(80, 80), corner: pixel(6, 6) };
  });
}

test("subject looks reach PNG pixels, preserve alpha and leave the background alone", async (t) => {
  const page = await openAdjust(t);
  await page.getByText("Subject light & colour", { exact: true }).click();
  await button(page, "Mono").click();
  const mono = await pixels(page);
  assert.deepEqual(mono.corner, [0, 0, 0, 0]);
  assert.ok(
    mono.subject[0] === mono.subject[1] &&
      mono.subject[1] === mono.subject[2] &&
      mono.subject[3] === 255,
  );
  const svg = await page.evaluate(async () => {
    const { vectorizeBlob } = await import("/src/lib/editor/vectorize.ts");
    const s = window.__cutoutTest.useWorkspace.getState();
    const item = s.items.find((i) => i.id === s.activeId);
    return (await vectorizeBlob(item.resultBlob, { tone: s.settings[s.activeId] })).text();
  });
  const colours = Array.from(svg.matchAll(/rgb\((\d+),(\d+),(\d+)\)/g));
  assert.ok(colours.length > 0 && colours.every(([, r, g, b]) => r === g && g === b));
  await page.getByLabel("Apply subject adjustments").uncheck();
  const original = await pixels(page);
  assert.ok(original.subject[0] > original.subject[1]);
  await page.getByLabel("Exposure", { exact: true }).fill("0.5");
  assert.equal((await edit(page)).toneEnabled, true);
  assert.ok((await pixels(page)).subject[0] > mono.subject[0]);
  await button(page, "Neutral").click();
  assert.deepEqual(await pixels(page), original);
  await button(page, "White").click();
  await page.getByLabel("Background hex").fill("#1aC");
  await button(page, "Apply hex").click();
  await button(page, "Warm").click();
  assert.deepEqual((await pixels(page)).corner, [17, 170, 204, 255]);
  await button(page, "Gradient").click();
  await button(page, "Dusk").click();
  const gradient = (await edit(page)).background;
  await button(page, "Swap colours").click();
  assert.deepEqual((await edit(page)).background, {
    ...gradient,
    from: gradient.to,
    to: gradient.from,
  });
  await page.evaluate(() => window.__cutoutTest.useWorkspace.getState().undo());
  assert.deepEqual((await edit(page)).background, gradient);
});

test("background placement, mirroring and quick framing work in the compact sheet", async (t) => {
  const page = await openAdjust(t, true);
  const background = await sharp({
    create: { width: 320, height: 160, channels: 3, background: "blue" },
  })
    .composite([
      {
        input: { create: { width: 160, height: 160, channels: 3, background: "red" } },
        left: 0,
        top: 0,
      },
    ])
    .png()
    .toBuffer();
  await page
    .getByLabel("Choose background image", { exact: true })
    .setInputFiles({ name: "studio.png", mimeType: "image/png", buffer: background });
  await page.getByRole("slider", { name: "Background zoom" }).fill("150");
  await page.getByRole("slider", { name: "Background horizontal position" }).fill("0");
  assert.deepEqual((await pixels(page)).corner, [255, 0, 0, 255]);
  await button(page, "Mirror image").click();
  assert.deepEqual((await pixels(page)).corner, [0, 0, 255, 255]);
  const map = page.locator(".crop-map");
  await map.scrollIntoViewIfNeeded();
  const rect = await map.boundingBox();
  await page.touchscreen.tap(rect.x + rect.width * 0.95, rect.y + rect.height / 2);
  assert.equal((await edit(page)).backgroundX, 100);
  assert.deepEqual((await pixels(page)).corner, [255, 0, 0, 255]);
  await button(page, "Reset crop").click();
  assert.equal((await edit(page)).backgroundMirror, false);
  assert.equal((await edit(page)).backgroundZoom, 100);
  await page.getByText("Framing & presets", { exact: true }).click();
  await page.getByLabel("Export preset", { exact: true }).selectOption("portrait");
  await button(page, "Align bottom right").click();
  const state = await edit(page);
  assert.deepEqual([state.positionX, state.positionY], [100, 100]);
  for (let i = 0; i < 3; i++) await button(page, "Rotate right 90 degrees").click();
  assert.equal((await edit(page)).rotate, -90);
  assert.ok(
    await page.locator("#cutout-adjust").evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
  );
});
