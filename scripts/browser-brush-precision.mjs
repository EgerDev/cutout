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

const button = (page, name) => page.getByRole("button", { name, exact: true });
const ready = (page, count, mode = "Erase") =>
  page
    .getByText(`${count} ${count === 1 ? "stroke" : "strokes"} · ${mode}`, { exact: true })
    .waitFor();
const saved = (page) =>
  page.evaluate(() => {
    const s = window.__cutoutTest.useWorkspace.getState();
    return s.settings[s.activeId].strokes;
  });

async function openBrush(t, touch = false) {
  const page = await browser.newPage({
    viewport: touch ? { width: 320, height: 680 } : { width: 1280, height: 800 },
    reducedMotion: "reduce",
    hasTouch: touch,
    isMobile: touch,
  });
  t.after(() => page.close());
  if (touch) await page.addInitScript(() => localStorage.setItem("cutout:theme", "paper"));
  await page.goto(e2eUrl(url));
  await page.waitForFunction(() => window.__cutoutTest?.useWorkspace);
  // A flat graphic takes the local fast path. Its centre is opaque, its border removed.
  const buffer = await sharp({
    create: { width: 200, height: 200, channels: 3, background: "white" },
  })
    .composite([
      { input: { create: { width: 100, height: 100, channels: 3, background: "black" } } },
    ])
    .png()
    .toBuffer();
  const chooser = page.waitForEvent("filechooser");
  await button(page, "Choose files").click();
  await (await chooser).setFiles({ name: "square.png", mimeType: "image/png", buffer });
  await page.waitForFunction(() => {
    const s = window.__cutoutTest.useWorkspace.getState();
    return s.items[0]?.status === "done" && !s.previewBusy;
  });
  await button(page, "Brush").click();
  await ready(page, 0);
  return page;
}

const canvas = (page) => page.getByLabel(/^(Erase|Restore) brush canvas$/);
const at = async (page, x, y) => {
  const b = await canvas(page).boundingBox();
  return [b.x + x * b.width, b.y + y * b.height];
};
const alpha = (page, x = 0.5, y = 0.5) =>
  canvas(page).evaluate(
    (c, [x, y]) => c.getContext("2d").getImageData(x * c.width, y * c.height, 1, 1).data[3],
    [x, y],
  );

test("Shift-click joins the last point after undo, then replays with the same flow", async (t) => {
  const page = await openBrush(t);
  await page.mouse.click(...(await at(page, 0.35, 0.5)));
  await ready(page, 1);
  await page.mouse.click(...(await at(page, 0.5, 0.35)));
  await ready(page, 2);
  await button(page, "Undo").click();
  await ready(page, 1);
  await page.getByRole("slider", { name: "Brush flow" }).fill("50");
  await page.keyboard.down("Shift");
  await page.mouse.click(...(await at(page, 0.65, 0.5)));
  await page.keyboard.up("Shift");
  await ready(page, 2);
  const midway = await alpha(page);
  assert.ok(Math.abs(midway - 128) <= 1);
  assert.equal(await alpha(page, 0.5, 0.35), 255);
  await button(page, "Undo").click();
  await ready(page, 1);
  assert.equal(await alpha(page), 255);
  await button(page, "Redo").click();
  await ready(page, 2);
  assert.equal(await alpha(page), midway);
  await button(page, "Apply").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  const [first, line] = await saved(page);
  assert.equal(first.flow, undefined);
  assert.equal(line.flow, 50);
  assert.equal(line.points.length, 2);
  assert.deepEqual(line.points[0], first.points.at(-1));
  await button(page, "Brush").click();
  await ready(page, 2);
  assert.equal(await alpha(page), midway);
});

test("flow limits a whole freehand stroke, and a cancelled restore leaves it intact", async (t) => {
  const page = await openBrush(t);
  const flow = page.getByRole("slider", { name: "Brush flow" });
  await flow.fill("51");
  await flow.press("ArrowLeft");
  assert.equal(await flow.getAttribute("aria-valuetext"), "50%");
  await page.mouse.move(...(await at(page, 0.4, 0.5)));
  await page.mouse.down();
  for (const x of [0.6, 0.4, 0.6]) await page.mouse.move(...(await at(page, x, 0.5)), { steps: 4 });
  const live = await alpha(page);
  assert.ok(Math.abs(live - 128) <= 1);
  await page.mouse.up();
  await ready(page, 1);
  assert.equal(await alpha(page), live);
  await button(page, "Restore").click();
  await button(page, "Soft").click();
  await page.mouse.move(...(await at(page, 0.5, 0.5)));
  await page.mouse.down();
  const restored = await alpha(page);
  assert.ok(Math.abs(restored - 191) <= 1);
  await canvas(page).dispatchEvent("pointercancel", { pointerId: 1 });
  await page.mouse.up();
  assert.equal(await alpha(page), live);
  await page.mouse.click(...(await at(page, 0.5, 0.5)));
  await ready(page, 2, "Restore");
  assert.equal(await alpha(page), restored);
  await button(page, "Cancel").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.deepEqual(await saved(page), []);
});

test("touch Line and Mask work at 320px, through zoom and a cancelled pinch", async (t) => {
  const page = await openBrush(t, true);
  const line = button(page, "Straight line");
  const mask = button(page, "Mask overlay");
  for (const control of [line, mask, page.getByRole("slider", { name: "Brush flow" })]) {
    const box = await control.boundingBox();
    assert.ok(box.width >= 44 && box.x >= 0 && box.x + box.width <= 320);
  }
  await mask.tap();
  assert.ok(await button(page, "Apply").isDisabled());
  const pixel = async () => {
    const png = await canvas(page).screenshot({ animations: "disabled" });
    const { data, info } = await sharp(png)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const i = (Math.floor(info.height * 0.5) * info.width + Math.floor(info.width * 0.5)) * 3;
    return Array.from(data.subarray(i, i + 3));
  };
  assert.deepEqual(await pixel(), [0, 0, 0]);
  await line.tap();
  await page.touchscreen.tap(...(await at(page, 0.35, 0.5)));
  await ready(page, 1);
  await button(page, "Zoom in").tap();
  await page.getByText("125%", { exact: true }).waitFor();
  const [clientX, clientY] = await at(page, 0.5, 0.35);
  for (const [type, pointerId] of [
    ["pointerdown", 11],
    ["pointerdown", 12],
    ["pointerup", 12],
    ["pointerup", 11],
  ]) {
    await canvas(page).dispatchEvent(type, { pointerType: "touch", pointerId, clientX, clientY });
  }
  await ready(page, 1);
  await page.touchscreen.tap(...(await at(page, 0.65, 0.5)));
  await ready(page, 2);
  assert.equal(await alpha(page), 0);
  const [red, green, blue] = await pixel();
  assert.ok(
    red > green + 80 && red > blue + 80,
    `expected a red tint, got RGB ${red}, ${green}, ${blue}`,
  );
  await button(page, "Show original").tap();
  assert.equal(await mask.getAttribute("aria-pressed"), "false");
  await mask.tap();
  assert.equal(await button(page, "Show original").getAttribute("aria-pressed"), "false");
  await button(page, "Apply").tap();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  const strokes = await saved(page);
  assert.equal(strokes.length, 2);
  assert.deepEqual(strokes[1].points[0], strokes[0].points.at(-1));
});

test("keyboard aiming moves one or ten image pixels, committing only on Enter", async (t) => {
  const page = await openBrush(t);
  await button(page, "Straight line").press("Enter");
  const view = page.getByLabel("Scrollable brush canvas");
  await view.press("ArrowLeft");
  await view.press("Enter");
  await ready(page, 1);
  await view.press("Shift+ArrowDown");
  assert.equal(await alpha(page, 0.5, 0.55), 255);
  await view.press("Enter");
  await ready(page, 2);
  assert.equal(await alpha(page, 0.5, 0.55), 0);
  await button(page, "Apply").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  const [first, second] = await saved(page);
  assert.deepEqual(first.points, [{ x: 0.495, y: 0.5 }]);
  assert.deepEqual(second.points, [first.points[0], { x: 0.495, y: 0.55 }]);
});
