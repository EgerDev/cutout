// Local storage hygiene (F-PRIV-04): a visit that never saves leaves no database, Delete
// removes the database and workspace settings (including the owned GPU failure record and the
// legacy bg0 note) and resets the page's in-process GPU failure flag, and resuming keeps
// autosave as the user set it. npm run dev or a production server must be running at APP_URL;
// the in-process flag row needs the dev server (it imports /src/lib/removal-provider.ts).
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { webkit } from "playwright";
import { after, before, test as nodeTest } from "node:test";
import { launchChrome, tolerantTest } from "./chrome.mjs";
import { defaults } from "../src/lib/editor/model.ts";

// A "… in webkit" test skips if Linux WPE WebKit crashes.
const test = tolerantTest(nodeTest, (name) => name.endsWith(" in webkit"));
import { appCandidates } from "./app-url.mjs";
import { requireCutout } from "./require-server.mjs";

const appUrl = await requireCutout(appCandidates("http://127.0.0.1:8080/"));
let browser;
before(async () => {
  browser = await launchChrome();
});
after(async () => {
  await browser?.close();
});

const databases = (page) =>
  page.evaluate(async () => (await indexedDB.databases()).map((db) => db.name));

async function openWorkspace(context) {
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  await page.goto(new URL("/?e2e", appUrl).href, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /^Saved? workspace$/ }).waitFor();
  return page;
}

async function openDialog(page, label) {
  await page.getByRole("button", { name: label }).click();
  return page.getByRole("dialog");
}

test("save, resume and delete touch storage only as far as the user asked", async (t) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    const page = await openWorkspace(context);
    await openDialog(page, "Save workspace");
    await page.getByText("Local autosave is off.", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    assert.equal((await databases(page)).includes("cutout-workspace"), false);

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
    await page.getByRole("button", { name: "Choose files", exact: true }).click();
    await (
      await chooser
    ).setFiles({
      name: "graphic.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
    await page.getByRole("toolbar", { name: "Image actions" }).waitFor();
    let dialog = await openDialog(page, "Save workspace");
    await dialog.getByRole("button", { name: "Enable local autosave" }).click();
    await dialog.getByText("Saved on this device.").waitFor();
    await dialog.getByRole("button", { name: "Pause autosave" }).click();
    assert.ok(await page.evaluate(() => localStorage.getItem("cutout.saved")));

    // A fresh page: the saved copy is found, and resuming leaves autosave off.
    await page.evaluate(() => {
      localStorage.setItem("cutout.enhance.tileMs", '{"2":40}');
      localStorage.setItem("bg0:webgpu-failure:test", navigator.userAgent);
      // The owned record (Q8): a colon key the Delete sweep must also remove.
      localStorage.setItem(
        "cutout:removal-webgpu-failure:v1",
        JSON.stringify({ version: 1, fingerprint: "seed", kind: "gpu-mask" }),
      );
    });
    const second = await openWorkspace(context);
    dialog = await openDialog(second, "Saved workspace");
    await dialog.getByRole("button", { name: "Resume saved workspace" }).click();
    await second.waitForFunction(
      () => window.__cutoutTest.useWorkspace.getState().items.length === 1,
    );
    dialog = await openDialog(second, "Saved workspace");
    await dialog.getByText("Workspace restored. Autosave is off.").waitFor();
    assert.equal(await dialog.getByRole("button", { name: "Enable local autosave" }).count(), 1);

    await page.close();
    // Q7: besides the stored keys, Delete resets the page's in-process failure flag. The
    // dev server serves the same module instance the app uses; a production build does not.
    const flagRow = await second.evaluate(async () => {
      try {
        const provider = await import("/src/lib/removal-provider.ts");
        provider.rememberGpuFailure();
        return provider.readGpuFailure() === true ? "armed" : "flag not set";
      } catch {
        return "no source modules";
      }
    });
    if (flagRow !== "armed") {
      assert.equal(flagRow, "no source modules", flagRow);
      if (process.env.CUTOUT_REQUIRE_E2E) assert.fail("flag row needs the dev server");
      t.diagnostic("Delete flag row skipped: this server does not serve /src modules.");
    }
    second.once("dialog", (confirmation) => confirmation.accept());
    await dialog.getByRole("button", { name: "Delete saved workspace" }).click();
    await dialog.getByText("Saved workspace deleted. Autosave is off.").waitFor();
    assert.equal((await databases(second)).includes("cutout-workspace"), false);
    const keys = await second.evaluate(() => Object.keys(localStorage));
    assert.deepEqual(
      keys.filter(
        (key) =>
          key.startsWith("cutout.") ||
          key === "cutout:removal-webgpu-failure:v1" ||
          key.startsWith("bg0:webgpu-failure:"),
      ),
      [],
    );
    if (flagRow === "armed") {
      assert.equal(
        await second.evaluate(async () =>
          (await import("/src/lib/removal-provider.ts")).readGpuFailure(),
        ),
        false,
        "Delete saved workspace resets the page's in-process GPU failure flag",
      );
    }
  } finally {
    await context.close();
  }
});

test("failed autosave shows plain copy, marks the header unsaved and retains the old saved copy", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    const page = await openWorkspace(context);
    await page.waitForFunction(() => Boolean(window.__cutoutTest?.useWorkspace));
    await page.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 32;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = "black";
      ctx.fillRect(8, 8, 16, 16);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve));
      const file = new File([blob], "a.png", { type: "image/png" });
      window.__cutoutTest.useWorkspace.getState().receiveFiles([file]);
    });
    await page.waitForFunction(() =>
      window.__cutoutTest.useWorkspace.getState().items.some((item) => item.status === "done"),
    );
    const dialog = await openDialog(page, "Save workspace");
    await dialog.getByRole("button", { name: "Enable local autosave" }).click();
    await dialog.getByText("Saved on this device.", { exact: true }).waitFor();
    await page.evaluate(() => {
      const store = window.__cutoutTest.useWorkspace,
        state = store.getState();
      state.changeEdit({
        recolors: Array.from({ length: 25 }, () => ({ from: "#112233", to: null })),
      });
    });
    await dialog.getByText(/Not saved/).waitFor();
    const text = await dialog.innerText();
    assert.ok(!/too_big|maximum|"path"|Zod/.test(text), text);
    assert.equal(
      await page
        .locator(".header-label-full")
        .filter({ hasText: /^Save workspace$/ })
        .count(),
      1,
    );
    assert.equal(
      await dialog.getByRole("button", { name: "Delete saved workspace" }).count(),
      1,
      "last successful save remains available",
    );
    assert.equal(
      await page.evaluate(() => {
        const s = window.__cutoutTest.useWorkspace.getState();
        return s.settings[s.activeId].recolors.length;
      }),
      25,
      "failed saves preserve edits",
    );
  } finally {
    await context.close();
  }
});

async function poll(page, fn, timeout = 20000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    if (await page.evaluate(fn)) return;
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  throw new Error("poll timeout");
}

async function holdLegacyWorkspace(context) {
  // A v1 tab could never run the current app's v2 reader. A static same-origin document holds v1.
  const page = await context.newPage();
  await page.goto(new URL("/favicon.svg", appUrl).href);
  await page.evaluate(
    async (settings) => {
      const source = await (await fetch("/icon-192.png")).blob();
      const snapshot = {
        version: 1,
        savedAt: 1,
        activeIndex: 0,
        items: [
          {
            source,
            result: source,
            name: "legacy.png",
            width: 192,
            height: 192,
            settings,
          },
        ],
      };
      window.foreignDb = await new Promise((resolve, reject) => {
        const r = indexedDB.open("cutout-workspace", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("sessions").put(snapshot, "current");
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      localStorage.setItem("cutout.saved", "1");
    },
    { ...defaults, feather: 4 },
  );
  return page;
}
async function holdForeignWorkspace(context) {
  const holder = await openWorkspace(context);
  await holder.evaluate(async () => {
    window.foreignDb = await new Promise((resolve, reject) => {
      const r = indexedDB.open("cutout-workspace");
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  });
  return holder;
}

async function confirmDeletion(page, button) {
  const accepted = page.waitForEvent("dialog").then(async (question) => {
    assert.equal(question.type(), "confirm");
    assert.match(
      question.message(),
      /Delete the saved workspace and all saved styles from this device/,
    );
    await question.accept();
  });
  await button.click();
  await accepted;
}

const blockedDelete =
  "Could not delete the saved workspace yet. Close other Cutout tabs to finish deleting it.";

async function trackDeletes(page) {
  const wrapped = await page.evaluate(() => {
    window.nativeEvents = [];
    let n = 0;
    // WebKit may replace the IDBFactory instance; wrap the prototype so page calls are counted.
    const nativeDelete = IDBFactory.prototype.deleteDatabase;
    IDBFactory.prototype.deleteDatabase = function (...args) {
      const id = ++n;
      window.nativeEvents.push("request" + id);
      const request = nativeDelete.apply(this, args);
      for (const event of ["blocked", "success", "error"])
        request.addEventListener(event, () => window.nativeEvents.push(event + id));
      return request;
    };
    return IDBFactory.prototype.deleteDatabase !== nativeDelete;
  });
  assert.equal(wrapped, true, "native deleteDatabase wrap must stick");
}

async function addGraphic(page) {
  await poll(page, () => Boolean(window.__cutoutTest?.useWorkspace));
  await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = "black";
    ctx.fillRect(8, 8, 16, 16);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve));
    await window.__cutoutTest.useWorkspace
      .getState()
      .receiveFiles([new File([blob], "graphic.png", { type: "image/png" })]);
  });
  await poll(page, () => window.__cutoutTest.useWorkspace.getState().items[0]?.status === "done");
}

async function retryContext(engine) {
  if (engine !== "webkit") {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      bypassCSP: false,
    });
    return { context, close: () => context.close() };
  }
  // Ephemeral WebKit contexts cannot store Blob/File values in IndexedDB.
  // Persistent profile workflow matches review-p2-editor-low webkit-resume.mjs.
  const profile = await mkdtemp(
    join(process.env.CUTOUT_BROWSER_PROFILE || tmpdir(), "cutout-webkit-retry-"),
  );
  try {
    const context = await webkit.launchPersistentContext(profile, {
      headless: true,
      viewport: { width: 1280, height: 800 },
    });
    return {
      context,
      close: async () => {
        try {
          await context.close();
        } finally {
          await rm(profile, { recursive: true, force: true });
        }
      },
    };
  } catch (error) {
    await rm(profile, { recursive: true, force: true });
    throw error;
  }
}

for (const engine of ["chromium", "webkit"]) {
  test(`deletion queued behind a blocked workspace upgrade settles in ${engine}`, async () => {
    const launched = await retryContext(engine);
    const { context } = launched;
    try {
      const holder = await holdLegacyWorkspace(context);
      const page = await openWorkspace(context);
      const dialog = await openDialog(page, "Save workspace");
      await dialog.getByText("Close other Cutout tabs and try again.", { exact: true }).waitFor();
      const clear = dialog.getByRole("button", { name: "Clear local workspace data" });
      await confirmDeletion(page, clear);
      await dialog.getByText(blockedDelete, { exact: true }).waitFor({ timeout: 2000 });
      assert.equal(await clear.isEnabled(), true);
      assert.equal(await page.evaluate(() => localStorage.getItem("cutout.saved")), "1");
      await holder.close();
      await dialog
        .getByText("Saved workspace deleted. Autosave is off.", { exact: true })
        .waitFor();
      assert.equal((await databases(page)).includes("cutout-workspace"), false);
    } finally {
      await launched.close();
    }
  });

  test(`blocked storage deletion retry settles in ${engine}`, async () => {
    const launched = await retryContext(engine);
    try {
      const page = await openWorkspace(launched.context);
      await addGraphic(page);
      const dialog = await openDialog(page, "Save workspace");
      await dialog.getByRole("button", { name: "Enable local autosave" }).click();
      await dialog.getByText("Saved on this device.", { exact: true }).waitFor();
      const receipt = await page.evaluate(() => localStorage.getItem("cutout.saved"));
      assert.ok(receipt);
      const holder = await holdForeignWorkspace(launched.context);
      await trackDeletes(page);
      const remove = dialog.getByRole("button", { name: "Delete saved workspace" });
      for (let attempt = 0; attempt < 2; attempt++) {
        await confirmDeletion(page, remove);
        await dialog.getByText(blockedDelete, { exact: true }).waitFor({ timeout: 2000 });
        await remove.click({ trial: true, timeout: 2000 });
        assert.equal(await page.evaluate(() => localStorage.getItem("cutout.saved")), receipt);
      }
      const events = await page.evaluate(() => [...window.nativeEvents]);
      assert.deepEqual(
        events,
        ["request1", "blocked1"],
        "retry must not queue a second native delete",
      );
      await holder.close();
      await dialog
        .getByText("Saved workspace deleted. Autosave is off.", { exact: true })
        .waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem("cutout.saved")), null);

      await dialog.getByRole("button", { name: "Enable local autosave" }).click();
      await dialog.getByText("Saved on this device.", { exact: true }).waitFor();
      assert.ok(await page.evaluate(() => localStorage.getItem("cutout.saved")));
      assert.equal(
        await page.evaluate(async () => {
          const db = await new Promise((resolve, reject) => {
            const request = indexedDB.open("cutout-workspace");
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          const value = await new Promise((resolve, reject) => {
            const get = db.transaction("sessions").objectStore("sessions").get("current");
            get.onsuccess = () => resolve(get.result);
            get.onerror = () => reject(get.error);
          });
          const part = await new Promise((resolve, reject) => {
            const get = db
              .transaction("sessions")
              .objectStore("sessions")
              .get(value.items[0].source);
            get.onsuccess = () => resolve(get.result);
            get.onerror = () => reject(get.error);
          });
          db.close();
          return part instanceof Blob;
        }),
        true,
        "subsequent save must store a real image Blob",
      );

      page.once("dialog", (confirmation) => confirmation.accept());
      await dialog.getByRole("button", { name: "Delete saved workspace" }).click();
      await dialog
        .getByText("Saved workspace deleted. Autosave is off.", { exact: true })
        .waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem("cutout.saved")), null);
    } finally {
      await launched.close();
    }
  });
}

test("a settings-only autosave reuses stored pixels and brush data", async () => {
  const context = await browser.newContext();
  try {
    const page = await openWorkspace(context);
    await addGraphic(page);
    const dialog = await openDialog(page, "Save workspace");
    await dialog.getByRole("button", { name: "Enable local autosave" }).click();
    await dialog.getByText("Saved on this device.", { exact: true }).waitFor();
    await page.evaluate(() => {
      window.writtenKeys = [];
      const original = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (value, key) {
        if (this.name === "sessions") window.writtenKeys.push(key);
        return original.call(this, value, key);
      };
      window.__cutoutTest.useWorkspace.getState().changeEdit({ feather: 6 });
    });
    await dialog.getByText("Saved on this device.", { exact: true }).waitFor();
    const keys = await page.evaluate(() => window.writtenKeys);
    assert.equal(keys.filter((key) => key.startsWith("part:")).length, 0);
    assert.ok(keys.includes("current"));
    await page.reload();
    const restored = await openDialog(page, "Saved workspace");
    await restored.getByRole("button", { name: "Resume saved workspace" }).click();
    await page.waitForFunction(() => {
      const s = window.__cutoutTest.useWorkspace.getState();
      return s.settings[s.activeId]?.feather === 6 && s.items[0]?.resultBlob?.size > 0;
    });
  } finally {
    await context.close();
  }
});

test("cancelling clear after a saved workspace fails to load retains the stored bytes", async () => {
  const context = await browser.newContext();
  try {
    const page = await openWorkspace(context);
    await page.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const r = indexedDB.open("cutout-workspace");
        r.onupgradeneeded = () => r.result.createObjectStore("sessions");
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      const tx = db.transaction("sessions", "readwrite");
      tx.objectStore("sessions").put({ unsupported: true }, "current");
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = reject;
      });
      db.close();
      localStorage.setItem("cutout.saved", "1");
    });
    await page.reload();
    const dialog = await openDialog(page, "Save workspace");
    await dialog.getByText(/This saved workspace cannot be restored/).waitFor();
    const decision = page.waitForEvent("dialog").then((question) => {
      assert.match(question.message(), /Delete the saved workspace/);
      return question.dismiss();
    });
    await dialog.getByRole("button", { name: "Clear local workspace data" }).click();
    await decision;
    await page.reload();
    await openDialog(page, "Save workspace");
    await page.getByText(/This saved workspace cannot be restored/).waitFor();
  } finally {
    await context.close();
  }
});

test("an existing v1 database preserves its workspace and rejects the old writer after upgrade", async () => {
  const context = await browser.newContext();
  try {
    const holder = await holdLegacyWorkspace(context);
    await holder.close();
    const page = await openWorkspace(context);
    const dialog = await openDialog(page, "Saved workspace");
    await dialog.getByRole("button", { name: "Resume saved workspace" }).click();
    await page.waitForFunction(() => {
      const s = window.__cutoutTest.useWorkspace.getState();
      return (
        s.items[0]?.name === "legacy.png" &&
        s.settings[s.activeId]?.feather === 4 &&
        s.items[0].resultBlob?.size > 0
      );
    });
    assert.equal(
      await page.evaluate(
        () =>
          new Promise((resolve) => {
            const r = indexedDB.open("cutout-workspace", 1);
            r.onerror = () => resolve(r.error.name);
            r.onsuccess = () => {
              r.result.close();
              resolve("opened");
            };
          }),
      ),
      "VersionError",
    );
  } finally {
    await context.close();
  }
});
