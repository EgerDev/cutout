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
const openSection = (page, name) => page.getByText(name, { exact: true }).click();
const stored = (page) => page.evaluate(() => localStorage.getItem("cutout.styles.v1"));

async function open(t, mobile = false) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 360, height: 780 } : { width: 1366, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: "reduce",
  });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.goto(e2eUrl(url));
  return page;
}

async function ingest(page, names) {
  const buffer = await sharp({
    create: { width: 160, height: 160, channels: 4, background: "#ffffff00" },
  })
    .composite([
      { input: { create: { width: 90, height: 90, channels: 4, background: "#af4633" } } },
    ])
    .png()
    .toBuffer();
  const chooser = page.waitForEvent("filechooser");
  await button(page, "Choose files").click();
  await (await chooser).setFiles(names.map((name) => ({ name, mimeType: "image/png", buffer })));
  await page.waitForFunction((count) => {
    const { items } = window.__cutoutTest.useWorkspace.getState();
    return items.length === count && items.every((entry) => entry.status === "done");
  }, names.length);
  await button(page, "Adjust").click();
}

test("named styles survive a reload and apply to a new batch in one undo step", async (t) => {
  const page = await open(t, true);
  await ingest(page, ["private-name.png"]);
  await openSection(page, "Saved styles");
  await button(page, "Gradient").click();
  await button(page, "Dusk").click();
  await page.evaluate(() => {
    const state = window.__cutoutTest.useWorkspace.getState();
    state.setPreset("portrait");
    state.changeEdit({
      warmth: 35,
      strokes: [{ mode: "erase", size: 0.12, points: [{ x: 0.5, y: 0.5 }] }],
    });
  });
  assert.equal(await stored(page), null);
  await page.getByLabel("Style name").fill("Catalogue");
  await button(page, "Save style").click();
  assert.doesNotMatch(await stored(page), /strokes|private-name|blob|url|watermark/i);
  await page.getByLabel("Style name").fill(" Catalogue ");
  assert.ok(await button(page, "Save style").isDisabled());
  await page.evaluate(() => window.__cutoutTest.useWorkspace.getState().reset());
  await page.reload();
  await ingest(page, ["item-1.png", "item-2.png"]);
  await openSection(page, "Saved styles");
  const style = page.getByRole("combobox", { name: "Saved style" });
  assert.equal(await style.inputValue(), "Catalogue");
  await page.evaluate(() => {
    const state = window.__cutoutTest.useWorkspace.getState();
    state.changeEdit({ strokes: [{ mode: "restore", size: 0.06, points: [{ x: 0.2, y: 0.2 }] }] });
  });
  const edits = () =>
    page.evaluate(() => {
      const { items, settings } = window.__cutoutTest.useWorkspace.getState();
      return items.map(({ id }) => {
        const s = settings[id];
        return [s.preset, s.background.type, s.warmth, s.strokes[0]?.mode ?? null];
      });
    });
  const before = await edits();
  await button(page, "Apply to all (2)").click();
  assert.deepEqual(await edits(), [
    ["portrait", "gradient", 35, "restore"],
    ["portrait", "gradient", 35, null],
  ]);
  await page.evaluate(() => window.__cutoutTest.useWorkspace.getState().undo());
  assert.deepEqual(await edits(), before);
  await button(page, "Apply to image").click();
  assert.deepEqual(await edits(), [["portrait", "gradient", 35, "restore"], before[1]]);
  assert.ok(
    await page
      .locator("#cutout-adjust")
      .evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
  );
  await button(page, "Delete style").click();
  assert.equal(await stored(page), null);
});

test("variant previews render separate edits from one result, restore after URL eviction and expire on re-cut", async (t) => {
  const page = await open(t);
  await ingest(page, ["subject.png", "another.png"]);
  const background = await sharp({
    create: { width: 48, height: 48, channels: 3, background: "blue" },
  })
    .png()
    .toBuffer();
  await page
    .getByLabel("Choose background image", { exact: true })
    .setInputFiles({ name: "studio.png", mimeType: "image/png", buffer: background });
  await openSection(page, "Saved styles");
  await page.getByText(/Image backgrounds can’t be saved/).waitFor();
  assert.equal(await stored(page), null);
  await openSection(page, "Variants");
  await button(page, "Keep variant").click();
  await page.evaluate(() => {
    const state = window.__cutoutTest.useWorkspace.getState();
    const [first, second] = state.items;
    window.firstItem = first;
    window.oldBackground = state.settings[first.id].backgroundImageUrl;
    state.selectItem(second.id);
  });
  await button(page, "Keep variant").waitFor();
  await page.evaluate(() => {
    const state = window.__cutoutTest.useWorkspace.getState();
    state.selectItem(state.items[0].id);
    state.resetAdjust();
    // Evict the saved background from the bounded history.
    for (let index = 1; index <= 41; index++)
      state.changeEdit({ warmth: index }, `warmth-${index}`);
    state.setCustomColor("#ff0000");
  });
  assert.equal(
    await page.evaluate(() =>
      fetch(window.oldBackground).then(
        () => true,
        () => false,
      ),
    ),
    false,
  );
  await button(page, "Compare variants").click();
  const dialog = page.getByRole("dialog", { name: "Compare variants" });
  await dialog.locator("canvas").nth(1).waitFor();
  // A different batch item can finish while the comparison is open.
  await page.evaluate(() => {
    const store = window.__cutoutTest.useWorkspace;
    store.setState(({ items }) => ({
      items: items.map((item, index) => (index ? { ...item } : item)),
    }));
  });
  assert.deepEqual(
    await dialog
      .locator("canvas")
      .evaluateAll((canvases) =>
        canvases.map((canvas) => [...canvas.getContext("2d").getImageData(4, 4, 1, 1).data]),
      ),
    [
      [0, 0, 255, 255],
      [255, 0, 0, 255],
    ],
  );
  await page.setViewportSize({ width: 360, height: 780 });
  assert.ok(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth + 1));
  assert.ok(
    await dialog
      .locator("canvas")
      .evaluateAll(
        (nodes) =>
          nodes.length === 2 &&
          nodes.every(
            (node) =>
              node.offsetWidth <= node.parentElement.clientWidth &&
              node.offsetHeight <= node.parentElement.clientHeight,
          ),
      ),
  );
  await button(page, "Restore variant").click();
  const result = await page.evaluate(async () => {
    const state = window.__cutoutTest.useWorkspace.getState();
    const current = () => window.__cutoutTest.useWorkspace.getState().settings[state.activeId];
    const item = state.items[0];
    const restored = current().backgroundImageUrl;
    const ok = (await fetch(restored)).ok;
    state.undo();
    const undo = current().background.color;
    state.redo();
    return {
      sameSource: item.source === window.firstItem.source,
      sameResult: item.resultBlob === window.firstItem.resultBlob,
      ok,
      undo,
      redo: current().background.url === restored,
    };
  });
  assert.deepEqual(result, {
    sameSource: true,
    sameResult: true,
    ok: true,
    undo: "#ff0000",
    redo: true,
  });
  await button(page, "Compare variants").click();
  await dialog.waitFor();
  await page.evaluate(() => {
    const state = window.__cutoutTest.useWorkspace.getState();
    state.replaceResult(state.items[0].source);
  });
  await dialog.waitFor({ state: "hidden" });
  await button(page, "Keep variant").waitFor();
  assert.equal(await stored(page), null);
});

test("storage failures leave the style library recoverable and clearing propagates across tabs", async (t) => {
  const page = await open(t);
  await page.evaluate(() => localStorage.setItem("cutout.styles.v1", "broken"));
  await ingest(page, ["item.png"]);
  await openSection(page, "Saved styles");
  await page.getByText(/Saved styles are damaged/).waitFor();
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Clear all styles").click();
  assert.equal(await stored(page), null);
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "cutout.styles.v1") {
        Storage.prototype.setItem = write;
        throw new DOMException("Full", "QuotaExceededError");
      }
      return write.call(this, key, value);
    };
  });
  await page.getByLabel("Style name").fill("Retry");
  await button(page, "Save style").click();
  await page.getByText(/Couldn’t update styles/).waitFor();
  assert.equal(await stored(page), null);
  await button(page, "Save style").click();
  await page.getByLabel("Style name").fill("Another");
  await button(page, "Save style").click();
  const other = await page.context().newPage();
  await other.goto(e2eUrl(url));
  await other.evaluate(() => localStorage.removeItem("cutout.styles.v1"));
  await page.getByRole("combobox", { name: "Saved style" }).waitFor({ state: "hidden" });
  await other.close();
  await page.getByLabel("Style name").fill("Only");
  await button(page, "Save style").click();
  assert.deepEqual(
    JSON.parse(await stored(page)).map((entry) => entry.name),
    ["Only"],
  );
  await button(page, "Save workspace").click();
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Clear local workspace data").click();
  await page.getByText("Saved workspace deleted. Autosave is off.").waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await stored(page), null);
  assert.equal(await page.locator(".style-row select").count(), 0);
});
