import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { defaults } from "../src/lib/editor/model.ts";
import { appCandidates, e2eUrl } from "./app-url.mjs";
import { launchChrome } from "./chrome.mjs";
import { requireCutout } from "./require-server.mjs";

const url = await requireCutout(appCandidates("http://127.0.0.1:8080/"));

async function open(page, buffer, from = page) {
  const picker = page.waitForEvent("filechooser");
  await from.getByRole("button", { name: "Open project" }).click();
  await (await picker).setFiles({ name: "untrusted.cutout", mimeType: "text/html", buffer });
}

test("portable projects restore an editable batch on a fresh device and leave local autosave alone", async (t) => {
  const browser = await launchChrome();
  t.after(() => browser.close());
  const fresh = async () => {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(e2eUrl(url));
    await page.waitForFunction(() => window.__cutoutTest?.useWorkspace);
    return page;
  };
  const page = await fresh();
  const bytes = await page.evaluate(async (defaults) => {
    const store = window.__cutoutTest.useWorkspace;
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 40;
    const ctx = canvas.getContext("2d");
    const image = async (color) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 64, 40);
      return new Promise((resolve) => canvas.toBlob(resolve));
    };
    const source = await image("red");
    const result = await image("green");
    const backgroundBlob = await image("blue");
    const url = URL.createObjectURL(backgroundBlob);
    const items = ["one.png", "two.png"].map((name) => ({
      name,
      id: name,
      source: new File([source], name, { type: "image/png" }),
      sourceUrl: URL.createObjectURL(source),
      preview: null,
      width: 64,
      height: 40,
      resultBlob: result,
      resultUrl: URL.createObjectURL(result),
      status: "done",
    }));
    const edit = {
      ...defaults,
      backgroundBlob,
      backgroundImageUrl: url,
      background: { type: "image", url },
      strokes: [{ mode: "erase", size: 0.1, points: [{ x: 0.5, y: 0.2 }] }],
      hints: [{ kind: "keep", size: 0.1, points: [{ x: 0.2, y: 0.3 }] }],
      sticker: true,
      watermarkPng: canvas.toDataURL(),
    };
    store.setState({
      items,
      activeId: "two.png",
      phase: "result",
      removalMode: "quick",
      settings: { "one.png": edit, "two.png": { ...edit, exposure: 0.5 } },
    });
    return Promise.all(
      [source, result, backgroundBlob].map(async (blob) => [
        ...new Uint8Array(await blob.arrayBuffer()),
      ]),
    );
  }, defaults);
  await page.getByRole("button", { name: "Save workspace" }).click();
  const dialog = page.getByRole("dialog");
  assert.ok(await dialog.getByRole("button", { name: "Open project" }).isDisabled());
  const pending = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Save project" }).click();
  const download = await pending;
  assert.equal(download.suggestedFilename(), "Cutout.cutout");
  const project = await readFile(await download.path());
  assert.equal(project.includes("blob:"), false);
  const target = await fresh();
  const damaged = Buffer.from(project);
  const payload = 12 + damaged.readUInt32BE(8);
  const manifest = JSON.parse(project.subarray(12, payload).toString());
  assert.equal(manifest.sizes.length, 3);
  assert.equal(manifest.strokes.length, 1);
  // Keep PNG signatures and dimensions but destroy the encoded pixels.
  damaged.fill(0, payload + bytes[0].length + 24, payload + bytes[0].length + bytes[1].length);
  await open(target, damaged);
  await target.getByText(/damaged or unsupported image/).waitFor();
  assert.equal(
    await target.evaluate(() => window.__cutoutTest.useWorkspace.getState().items.length),
    0,
  );
  // An upload can arrive during project validation. Even if that upload fails and
  // returns to idle, the pending project must not reappear over the user's new action.
  await target.evaluate(() => {
    const create = window.createImageBitmap;
    window.createImageBitmap = async (...args) => {
      window.createImageBitmap = create;
      await new Promise((resolve) => {
        window.finishDecode = resolve;
      });
      return create(...args);
    };
  });
  await open(target, project);
  await target.waitForFunction(() => !!window.finishDecode);
  await target.evaluate(async () => {
    await window.__cutoutTest.useWorkspace
      .getState()
      .receiveFiles([
        new File([new Uint8Array([137, 80, 78, 71])], "new.png", { type: "image/png" }),
      ]);
    window.finishDecode();
  });
  await target.getByRole("button", { name: "Open project" }).waitFor();
  assert.equal(
    await target.evaluate(() => window.__cutoutTest.useWorkspace.getState().items.length),
    0,
  );
  await open(target, project);
  await target.waitForFunction(
    () => window.__cutoutTest.useWorkspace.getState().items.length === 2,
  );
  const restored = await target.evaluate(async () => {
    const store = window.__cutoutTest.useWorkspace;
    const { items, activeId, settings, removalMode } = store.getState();
    const edit = settings[activeId];
    const blobs = [items[1].source, items[1].resultBlob, edit.backgroundBlob];
    const bytes = await Promise.all(
      blobs.map(async (blob) => [...new Uint8Array(await blob.arrayBuffer())]),
    );
    const wouldWarn = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    const before = wouldWarn();
    store.getState().changeEdit({ exposure: 0.75 });
    return {
      bytes,
      warnings: [before, wouldWarn()],
      active: items.find((item) => item.id === activeId).name,
      removalMode,
      settings: [
        edit.strokes[0].mode,
        edit.hints[0].kind,
        edit.sticker,
        edit.watermarkPng.startsWith("data:image/png;base64,"),
        edit.exposure,
      ],
      shared: edit.backgroundBlob === settings[items[0].id].backgroundBlob,
      url: edit.background.url.startsWith("blob:"),
      changed: store.getState().settings[activeId].exposure,
      persisted: (await indexedDB.databases()).some((db) => db.name === "cutout-workspace"),
    };
  });
  assert.deepEqual(restored, {
    bytes,
    warnings: [false, true],
    active: "two.png",
    removalMode: "quick",
    settings: ["erase", "keep", true, true, 0.5],
    shared: true,
    url: true,
    changed: 0.75,
    persisted: false,
  });
  // The file is independent of the single browser-local save.
  await dialog.getByRole("button", { name: "Enable local autosave" }).click();
  await dialog.getByText("Saved on this device.").waitFor();
  await page.reload();
  await page.getByRole("button", { name: "Saved workspace" }).click();
  await open(page, project, dialog);
  await dialog.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Saved workspace" }).click();
  assert.ok(await dialog.getByRole("button", { name: "Enable local autosave" }).isEnabled());
  assert.ok(await dialog.getByRole("button", { name: "Delete saved workspace" }).isVisible());
});
