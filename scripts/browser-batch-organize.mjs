import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { unzipSync } from "fflate";
import { appCandidates, e2eUrl } from "./app-url.mjs";
import { launchChrome } from "./chrome.mjs";
import { requireCutout } from "./require-server.mjs";

const url = await requireCutout(appCandidates("http://127.0.0.1:8080/"));

test("Batch filters track individual checks and visible selection preserves hidden ZIP entries", async (t) => {
  const browser = await launchChrome();
  t.after(() => browser.close());
  const page = await browser.newPage({ hasTouch: true });
  // Hold just the last inspection. Rendering and ZIP creation still use real canvas output.
  await page.route("**/src/lib/editor/quality-live.ts*", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `
        export async function inspectEditedQuality(result, source) {
          if (source.name === "cover.png")
            await new Promise(resolve => { window.finishCheck = resolve; });
          return source.name === "frame2.png" ? [{ message: "warning" }] : [];
        }
      `,
    }),
  );
  await page.goto(e2eUrl(url));
  await page.waitForFunction(() => window.__cutoutTest?.useWorkspace);
  await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 48;
    canvas.getContext("2d").fillRect(8, 8, 32, 32);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve));
    const items = ["frame10.png", "frame2.png", "cover.png", "stopped.png"].map((name, index) => ({
      name,
      id: name,
      source: new File([blob], name, { type: "image/png" }),
      sourceUrl: URL.createObjectURL(blob),
      preview: null,
      width: 48,
      height: 48,
      resultBlob: index === 3 ? null : blob,
      resultUrl: index === 3 ? null : URL.createObjectURL(blob),
      status: index === 3 ? "error" : "done",
      cancelled: index === 3,
    }));
    window.__cutoutTest.useWorkspace.setState({
      items,
      activeId: "frame10.png",
      selectedIds: ["cover.png"],
      phase: "result",
    });
  });
  await page.getByRole("button", { name: "Batch (4)" }).click();
  const dialog = page.getByRole("dialog", { name: "Batch images" });
  const button = (name) => dialog.getByRole("button", { name, exact: true });
  const search = dialog.getByRole("searchbox", { name: "Filename" });
  const status = dialog.getByRole("combobox", { name: "Status" });
  const sort = dialog.getByRole("combobox", { name: "Sort by" });
  const names = () => dialog.locator(".batch-name span").allTextContents();
  const selection = () =>
    page.evaluate(() => window.__cutoutTest.useWorkspace.getState().selectedIds);
  await page.waitForFunction(() => typeof window.finishCheck === "function");
  await dialog.getByText("1 warning", { exact: true }).waitFor();
  await status.selectOption("ready");
  assert.deepEqual(await names(), ["frame10.png"]);
  await status.selectOption("attention");
  assert.deepEqual(await names(), ["frame2.png", "stopped.png"]);
  await status.selectOption("checking");
  assert.deepEqual(await names(), ["cover.png"]);
  const skip = dialog.getByLabel("Skip images with quality warnings in ZIP");
  await skip.check();
  assert.ok(await button("Download all ZIP").isDisabled());
  assert.ok(await button("Selected ZIP").isDisabled());
  await page.evaluate(() => window.finishCheck());
  await dialog.getByText("No images match these filters.").waitFor();
  assert.ok(await button("Select visible").isDisabled());
  assert.ok(await button("Selected ZIP").isEnabled());
  await skip.uncheck();
  await button("Clear filters").click();
  assert.ok(await search.evaluate((input) => document.activeElement === input));
  await search.fill("  FRAME ");
  await sort.selectOption("asc");
  assert.deepEqual(await names(), ["frame2.png", "frame10.png"]);
  await button("Select visible").press("Enter");
  assert.deepEqual(await selection(), ["cover.png", "frame2.png", "frame10.png"]);
  await dialog.getByText(/3 selected \(1 hidden\)/).waitFor();
  await button("Deselect visible").click();
  assert.deepEqual(await selection(), ["cover.png"]);
  await status.selectOption("ready");
  assert.deepEqual(await names(), ["frame10.png"]);
  await button("Select visible").click();
  const archive = async (name) => {
    const downloaded = page.waitForEvent("download");
    await button(name).click();
    return Object.keys(unzipSync(await readFile(await (await downloaded).path())));
  };
  assert.deepEqual(await archive("Selected ZIP"), ["frame10-cutout.png", "cover-cutout.png"]);
  assert.deepEqual(await archive("Download all ZIP"), [
    "frame10-cutout.png",
    "frame2-cutout.png",
    "cover-cutout.png",
  ]);
  await search.fill("");
  await status.selectOption("attention");
  await dialog.evaluate((node) => {
    node.scrollTop = 0;
  });
  for (const width of [412, 375, 320]) {
    await page.setViewportSize({ width, height: 740 });
    assert.ok(
      await dialog.evaluate((node) =>
        [node, node.querySelector(".batch-list")].every((el) => el.scrollWidth <= el.clientWidth),
      ),
      `horizontal overflow at ${width}px`,
    );
    assert.ok(await search.evaluate((input) => parseFloat(getComputedStyle(input).fontSize) >= 16));
  }
  await button("Select visible").tap();
  await button("Deselect visible").tap();
  assert.deepEqual(await selection(), ["cover.png", "frame10.png"]);
  await button("Close batch images").tap();
  await page.getByRole("button", { name: "Batch (4)" }).tap();
  assert.equal(await status.inputValue(), "all");
  assert.equal(await sort.inputValue(), "batch");
  assert.deepEqual(await names(), ["frame10.png", "frame2.png", "cover.png", "stopped.png"]);
});
