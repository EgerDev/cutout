import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { unzipSync } from "fflate";
import sharp from "sharp";
import { appCandidates, e2eUrl } from "./app-url.mjs";
import { launchChrome } from "./chrome.mjs";
import { requireCutout } from "./require-server.mjs";

const url = await requireCutout(appCandidates("http://127.0.0.1:8080/"));

test("ZIP sizes honor edits, flag clipped versions and match both filename previews", async (t) => {
  const browser = await launchChrome();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(e2eUrl(url));
  await page.waitForFunction(() => window.__cutoutTest?.useWorkspace);
  await page.evaluate(async () => {
    const store = window.__cutoutTest.useWorkspace;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 640;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ff0000";
    ctx.fillRect(230, 140, 90, 360);
    ctx.fillStyle = "#0000ff";
    ctx.fillRect(320, 140, 90, 360);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve));
    const items = ["Hat.png", "hat.jpg", "coat.png"].map((name) => ({
      name,
      id: name,
      source: new File([blob], name, { type: "image/png" }),
      sourceUrl: URL.createObjectURL(blob),
      preview: null,
      width: 640,
      height: 640,
      resultBlob: blob,
      resultUrl: URL.createObjectURL(blob),
      status: "done",
    }));
    store.setState({ items, activeId: "hat.jpg", selectedIds: ["hat.jpg"], phase: "result" });
    // With this tall subject and 10% padding, only the story version clips.
    store.getState().changeEdit({
      scale: 114,
      flipX: true,
      background: { type: "color", color: "#00ff00" },
    });
    window.originalSettings = store.getState().settings;
  });
  await page.getByRole("button", { name: "Batch (3)" }).click();
  const dialog = page.getByRole("dialog", { name: "Batch images" });
  const button = (name) => dialog.getByRole("button", { name, exact: true });
  const preview = async (label) => {
    const list = dialog.locator(`ol[aria-label="${label} filenames"]`);
    await list.waitFor({ state: "attached" });
    if (!(await list.isVisible())) await list.locator("..").locator("summary").click();
    return list.locator("li").allTextContents();
  };
  const archive = async (name, expected) => {
    const download = page.waitForEvent("download");
    await button(name).click();
    const entries = unzipSync(await readFile(await (await download).path()));
    assert.deepEqual(Object.keys(entries), expected);
    return entries;
  };
  await button("Skip ZIP for coat.png").click();
  await dialog.getByRole("searchbox").fill("coat");
  await dialog.getByLabel("Story · 9:16").check();
  await dialog.getByLabel("Square · 1:1").check();
  await dialog.getByLabel("Portrait · 4:5").check();
  await dialog.getByLabel("Filename pattern").fill("../Launch/{name}");
  const whole = await preview("Whole batch");
  assert.deepEqual(whole, [
    "LaunchHat-square.png",
    "LaunchHat-portrait.png",
    "LaunchHat-story.png",
    "Launchhat-square-2.png",
    "Launchhat-portrait-2.png",
    "Launchhat-story-2.png",
  ]);
  await dialog.locator(".batch-clipping li").first().waitFor();
  assert.deepEqual(await dialog.locator(".batch-clipping li").allTextContents(), [
    "hat.jpg · Story · 9:16",
  ]);
  const entries = await archive("Download all ZIP", whole);
  for (const [index, width] of [640, 512, 360].entries()) {
    const image = sharp(entries[whole[index + 3]]);
    const meta = await image.metadata();
    assert.deepEqual([meta.width, meta.height], [width, 640]);
    const data = await image.removeAlpha().raw().toBuffer();
    const pixel = (x, y) => [...data.subarray((y * width + x) * 3, (y * width + x) * 3 + 3)];
    assert.deepEqual(pixel(0, 0), [0, 255, 0], "background");
    assert.deepEqual(pixel(width / 2 - 20, 320), [0, 0, 255], "mirrored subject");
  }
  await dialog.getByLabel("Skip images with quality warnings in ZIP").check();
  const selected = await preview("Selection");
  assert.deepEqual(selected, ["Launchhat-square.png", "Launchhat-portrait.png"]);
  await archive("Selected ZIP", selected);
  await dialog.getByText(/Skipped: hat.jpg \(story\)/).waitFor();
  await dialog.getByLabel("Square · 1:1").uncheck();
  await dialog.getByLabel("Filename pattern").fill("spring-{n}");
  assert.deepEqual(await preview("Selection"), ["spring-001-portrait.png"]);
  assert.ok(
    await page.evaluate(
      () => window.__cutoutTest.useWorkspace.getState().settings === window.originalSettings,
    ),
  );
  await dialog.getByLabel("Skip images with quality warnings in ZIP").uncheck();
  await page.evaluate(() => window.__cutoutTest.useWorkspace.getState().setExportFormat("jpeg"));
  const pair = await preview("Selection");
  assert.deepEqual(pair, ["spring-001-portrait.jpg", "spring-001-story.jpg"]);
  await archive("Selected ZIP", pair);
  await dialog.getByLabel("Portrait · 4:5").uncheck();
  await dialog.getByLabel("Story · 9:16").uncheck();
  assert.deepEqual(await preview("Whole batch"), ["spring-001.jpg", "spring-002.jpg"]);
  await dialog.getByLabel("Filename pattern").fill("x".repeat(100));
  await page.setViewportSize({ width: 320, height: 740 });
  assert.ok(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth), "mobile layout");
});
