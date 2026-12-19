import assert from "node:assert/strict";
import test from "node:test";
import { defaults } from "./model.ts";
import type { WorkspaceState } from "../workspace-types.ts";
import {
  REMOVAL_FAILURE_KEY,
  REMOVAL_RUNTIME_FINGERPRINT,
  clearRemovalFailureRecords,
  readGpuFailure,
  rememberGpuFailure,
} from "../removal-provider.ts";
import {
  deleteSavedWorkspace,
  forgetLocalData,
  hasSavedWorkspace,
  loadSession,
  sessionInputsChanged,
  sessionSchema,
  snapshotSession,
  saveSession,
  shouldOpenStore,
} from "./session.ts";
import { localWorkspaceGeneration } from "./session-events.ts";

test("oversized saved workspaces are refused before parsing their items", () => {
  let reads = 0;
  const item = {
    get name() {
      reads += 1;
      return "image.png";
    },
  };
  const parsed = sessionSchema.safeParse({
    version: 2,
    savedAt: 1,
    activeIndex: 0,
    items: Array(16).fill(item),
  });
  assert.equal(parsed.success, false);
  assert.equal(reads, 0, "the 15-image budget must be checked before visiting untrusted items");
});

test("version 1 workspaces load with new editor defaults", () => {
  const source = new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" });
  const parsed = sessionSchema.parse({
    version: 1,
    savedAt: 1,
    activeIndex: 0,
    items: [
      {
        name: "a.png",
        source,
        result: null,
        width: 10,
        height: 10,
        settings: {
          exportFormat: "png",
          exportWidth: null,
          exportHeight: null,
          background: { type: "transparent" },
          customColor: "#f4f3ef",
          backgroundImageUrl: null,
          backgroundBlob: null,
          stripMetadata: false,
          feather: 0,
          choke: 0,
          strokes: [],
          preset: "original",
          padding: 10,
          positionX: 50,
          positionY: 50,
          shadow: false,
          shadowOpacity: 25,
          shadowSoftness: 15,
          shadowDistance: 2,
          quality: 92,
          targetKB: null,
        },
      },
    ],
  });
  assert.equal(parsed.items[0]?.settings.sticker, false);
  assert.equal(parsed.items[0]?.settings.watermarkPng, null);
  assert.equal(parsed.items[0]?.settings.backgroundZoom, 100);
  assert.equal(parsed.items[0]?.settings.backgroundX, 50);
  assert.equal(parsed.items[0]?.settings.backgroundMirror, false);
  assert.equal(parsed.items[0]?.settings.exposure, 0);
  assert.equal(parsed.items[0]?.settings.toneEnabled, true);
  assert.equal(parsed.items[0]?.settings.scale, 100);
  assert.equal(parsed.items[0]?.settings.hints.length, 0);
  assert.equal(parsed.items[0]?.settings.decontaminate, "off");
  assert.equal(parsed.items[0]?.settings.shadowKind, "contact");
  assert.equal(parsed.removalMode, undefined);
  assert.equal(parsed.items[0]?.disposition, undefined);
});

test("the workspace database is only opened when something was saved or is being saved", () => {
  assert.equal(shouldOpenStore({ hasSaveFlag: false, autosave: false }), false);
  assert.equal(shouldOpenStore({ hasSaveFlag: true, autosave: false }), true);
  assert.equal(shouldOpenStore({ hasSaveFlag: false, autosave: true }), true);
});

test("deleting local data removes workspace settings and retains the deletion fence", () => {
  const entries = new Map([
    ["cutout.saved", "1"],
    ["cutout.styles.v1", "[]"],
    ["cutout.enhance.tileMs", '{"2":40}'],
    ["bg0:webgpu-failure:abc123", navigator.userAgent],
    ["bg0:webgpu-failure:def456", "Mozilla/5.0"],
    ["theme", "dark"],
    ["cutout:workspace-deleted", "receipt"],
  ]);
  const storage = keyStorage(entries);
  assert.equal(readGpuFailure(storage), false, "legacy keys do not disable WebGPU");
  assert.equal(entries.get("bg0:webgpu-failure:abc123"), navigator.userAgent);
  forgetLocalData(storage);
  assert.deepEqual([...entries.keys()], ["theme", "cutout:workspace-deleted"]);
});

test("autosave ignores queue progress and previews, but not saved content", () => {
  const source = new Blob(["a"]);
  const settings = { a: {} } as never;
  const item = {
    id: "a",
    name: "a.png",
    source,
    resultBlob: null,
    width: 10,
    height: 10,
    status: "queued",
  };
  const old = { items: [item], settings, activeId: "a", removalMode: "auto" };
  const progress = {
    ...old,
    items: [{ ...item, status: "working", preview: {} }],
  };
  assert.equal(sessionInputsChanged(progress as never, old as never), false);
  const result = { ...progress, items: [{ ...item, resultBlob: new Blob(["b"]) }] };
  assert.equal(sessionInputsChanged(result as never, old as never), true);
  assert.equal(
    sessionInputsChanged({ ...progress, settings: { a: {} } } as never, old as never),
    true,
  );
  assert.equal(sessionInputsChanged({ ...progress, activeId: null } as never, old as never), true);
  assert.equal(sessionInputsChanged({ ...progress, items: [] } as never, old as never), true);
  assert.equal(
    sessionInputsChanged({ ...progress, removalMode: "maximum" } as never, old as never),
    true,
  );
  assert.equal(
    sessionInputsChanged(
      { ...progress, items: [{ ...item, status: "error", cancelled: true }] } as never,
      old as never,
    ),
    true,
  );
  assert.equal(
    sessionInputsChanged(
      { ...progress, items: [{ ...item, status: "error" }] } as never,
      old as never,
    ),
    true,
  );
});

function keyStorage(entries: Map<string, string>) {
  return {
    get length() {
      return entries.size;
    },
    key: (index: number) => [...entries.keys()][index] ?? null,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  };
}

// Q8 (design r9): the owned failure record is Cutout's own key, so forgetLocalData
// sweeps it by exact name; the legacy record was written by bg0 and holds the UA.
test("forgetLocalData removes cutout:removal-webgpu-failure:v1 and the legacy prefix, by exact name", () => {
  assert.equal(REMOVAL_FAILURE_KEY, "cutout:removal-webgpu-failure:v1");
  const entries = new Map([
    ["cutout:removal-webgpu-failure:v1", '{"version":1}'],
    ["bg0:webgpu-failure:4a3c40c36c94093cc1e724d9ea428b8fa4b57dc7", "Mozilla/5.0"],
    ["cutout:removal-webgpu-failure:v2", "kept: not a key Cutout writes"],
    ["theme", "dark"],
  ]);
  forgetLocalData(keyStorage(entries));
  assert.deepEqual([...entries.keys()], ["cutout:removal-webgpu-failure:v2", "theme"]);
});

// A page with fake localStorage/indexedDB globals, restored afterwards.
function fakePage(t: { after(fn: () => void): void }, entries: Map<string, string>) {
  const storage = keyStorage(entries);
  // A store that never holds a record: reading through it shows only the in-process flag.
  const flagOnly = keyStorage(new Map());
  const globals = globalThis as Record<string, unknown>;
  const saved = {
    localStorage: Object.getOwnPropertyDescriptor(globalThis, "localStorage"),
    indexedDB: Object.getOwnPropertyDescriptor(globalThis, "indexedDB"),
  };
  const define = (name: string, value: unknown) =>
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  t.after(() => {
    for (const [name, descriptor] of Object.entries(saved)) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globals[name];
    }
    clearRemovalFailureRecords(flagOnly);
  });
  clearRemovalFailureRecords(flagOnly);
  define("localStorage", storage);
  define("indexedDB", {
    deleteDatabase() {
      const request: { onsuccess?: () => void } = {};
      queueMicrotask(() => request.onsuccess?.());
      return request;
    },
  });
  return { storage, flagOnly };
}

// Q7/Q8 (design r9, F6): Delete saved workspace removes the owned record and the legacy note.
test("deleteSavedWorkspace removes the owned and legacy failure records and the save flag", async (t) => {
  const entries = new Map([
    ["cutout.saved", "1"],
    ["bg0:webgpu-failure:abc123", "Mozilla/5.0"],
    ["theme", "dark"],
  ]);
  const { storage } = fakePage(t, entries);
  // A gpu-mask record an earlier version persisted (E10-S-01: no longer written, still read and cleared).
  entries.set(
    REMOVAL_FAILURE_KEY,
    JSON.stringify({ version: 1, fingerprint: REMOVAL_RUNTIME_FINGERPRINT, kind: "gpu-mask" }),
  );
  assert.equal(readGpuFailure(storage), true);

  await deleteSavedWorkspace();

  assert.deepEqual([...entries.keys()], ["theme", "cutout:workspace-deleted"]);
  assert.match(entries.get("cutout:workspace-deleted")!, /^[0-9a-f-]{36}$/);
  assert.equal(readGpuFailure(storage), false);
});

// Q7 (design r9, F6): it also resets this page's in-process flag. Needs the flag from
// removal-provider (S1 commit 1); until then the precondition below fails.
test("deleteSavedWorkspace resets the page's in-process GPU failure flag", async (t) => {
  const { flagOnly } = fakePage(t, new Map());
  rememberGpuFailure();
  assert.equal(readGpuFailure(flagOnly), true, "precondition: the in-process flag is set");

  await deleteSavedWorkspace();

  assert.equal(readGpuFailure(flagOnly), false, "the in-process flag was reset");
});

function heldDelete(t: { after(fn: () => void): void }, entries: Map<string, string>) {
  fakePage(t, entries);
  const request: {
    onblocked?: () => void;
    onsuccess?: () => void;
    onerror?: () => void;
    error?: Error;
  } = {};
  let requests = 0;
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: {
      deleteDatabase() {
        requests += 1;
        // A later native delete queues behind the outstanding one and gets no events.
        if (requests > 1) return {};
        queueMicrotask(() => request.onblocked?.());
        return request;
      },
    },
  });
  t.after(() => {
    request.error ??= new Error("test cleanup");
    request.onerror?.();
  });
  return {
    request,
    nativeDeletes: () => requests,
    settle: (status: "success" | "error", error?: Error) => {
      if (status === "error") {
        request.error = error ?? new Error("Local storage is unavailable.");
        request.onerror?.();
      } else request.onsuccess?.();
      return Promise.resolve();
    },
  };
}

async function settles(operation: Promise<unknown>, ms = 50): Promise<string> {
  return Promise.race([
    operation.then(
      () => "resolved",
      (e: Error) => e.message,
    ),
    new Promise<string>((resolve) => setTimeout(() => resolve("still pending"), ms)),
  ]);
}

test("blocked deletion rejects promptly and preserves the saved-data flag", async (t) => {
  const entries = new Map([["cutout.saved", "1"]]);
  const held = heldDelete(t, entries);
  const outcome = await settles(deleteSavedWorkspace());
  assert.match(outcome, /Close other Cutout tabs/);
  assert.equal(entries.get("cutout.saved"), "1");
  assert.equal(held.nativeDeletes(), 1);
});

test("a second delete while the native request is still blocked fails immediately without another native request", async (t) => {
  const entries = new Map([["cutout.saved", "1"]]);
  const held = heldDelete(t, entries);
  assert.match(await settles(deleteSavedWorkspace()), /Close other Cutout tabs/);
  const retry = await settles(deleteSavedWorkspace());
  assert.match(retry, /Close other Cutout tabs/);
  assert.notEqual(retry, "still pending");
  assert.equal(held.nativeDeletes(), 1);
  assert.equal(entries.get("cutout.saved"), "1");
});

test("when a blocked native delete later succeeds, the saved flag is cleared and a later delete can run", async (t) => {
  const entries = new Map([["cutout.saved", "1"]]);
  const held = heldDelete(t, entries);
  assert.match(await settles(deleteSavedWorkspace()), /Close other Cutout tabs/);
  await held.settle("success");
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(entries.has("cutout.saved"), false);
  let later = 0;
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: {
      deleteDatabase() {
        later += 1;
        const next: { onsuccess?: () => void } = {};
        queueMicrotask(() => next.onsuccess?.());
        return next;
      },
    },
  });
  await deleteSavedWorkspace();
  assert.equal(later, 1);
});

test("when a blocked native delete later fails, the saved flag remains and a later delete can run", async (t) => {
  const entries = new Map([["cutout.saved", "1"]]);
  const held = heldDelete(t, entries);
  assert.match(await settles(deleteSavedWorkspace()), /Close other Cutout tabs/);
  await held.settle("error");
  await Promise.resolve();
  assert.equal(entries.get("cutout.saved"), "1");
  let later = 0;
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: {
      deleteDatabase() {
        later += 1;
        const next: { onsuccess?: () => void } = {};
        queueMicrotask(() => next.onsuccess?.());
        return next;
      },
    },
  });
  await deleteSavedWorkspace();
  assert.equal(later, 1);
  assert.equal(entries.has("cutout.saved"), false);
});

test("saving rejects promptly while a blocked delete is still outstanding", async (t) => {
  const entries = new Map([["cutout.saved", "1"]]);
  heldDelete(t, entries);
  assert.match(await settles(deleteSavedWorkspace()), /Close other Cutout tabs/);
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: {
      open() {
        return {};
      },
    },
  });
  const save = await settles(saveSession(null));
  assert.match(save, /Close other Cutout tabs/);
  assert.notEqual(save, "still pending");
  assert.equal(entries.get("cutout.saved"), "1");
});

test("an open that succeeds after reporting blocked closes its unused connection", async (t) => {
  fakePage(t, new Map());
  let closed = 0;
  const request: { onblocked?: () => void; onsuccess?: () => void; result: unknown } = {
    result: { close: () => closed++ },
  };
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: {
      open() {
        queueMicrotask(() => request.onblocked?.());
        return request;
      },
    },
  });
  await assert.rejects(saveSession(null), /Close other Cutout tabs/);
  request.onsuccess?.();
  assert.equal(closed, 1);
});

test("concurrent readers both settle when only the first native open receives a blocked event", async (t) => {
  fakePage(t, new Map([["cutout.saved", "1"]]));
  const opening: { onblocked?: () => void; onerror?: () => void } = {};
  let opens = 0;
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: {
      open() {
        return ++opens === 1 ? opening : {};
      },
    },
  });
  const first = assert.rejects(loadSession(), /Close other Cutout tabs/);
  const second = assert.rejects(loadSession(), /Close other Cutout tabs/);
  await new Promise((resolve) => setImmediate(resolve));
  opening.onblocked?.();
  await Promise.all([first, second]);
  assert.equal(opens, 1);
  opening.onerror?.();
});

test("a pending delete reports a blocked upgrade even if the delete never gets its own blocked event", async (t) => {
  fakePage(t, new Map([["cutout.saved", "1"]]));
  const opening: { onblocked?: () => void; onerror?: () => void } = {};
  const deletion: { onsuccess?: () => void } = {};
  let deletes = 0;
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: {
      open: () => opening,
      deleteDatabase() {
        deletes++;
        return deletion;
      },
    },
  });
  const reading = assert.rejects(loadSession(), /Close other Cutout tabs/);
  const removing = deleteSavedWorkspace();
  const rejected = assert.rejects(removing, /Close other Cutout tabs/);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(deletes, 1);
  opening.onblocked?.();
  await reading;
  await rejected;
  await assert.rejects(deleteSavedWorkspace(), /Close other Cutout tabs/);
  assert.equal(deletes, 1);
  opening.onerror?.();
  deletion.onsuccess?.();
  assert.equal(localStorage.getItem("cutout.saved"), null);
});

test("a save queued before deletion is fenced, while an explicit save after deletion succeeds", async (t) => {
  fakePage(t, new Map());
  const generation = localWorkspaceGeneration();
  const deletion: { onsuccess?: () => void } = {};
  let writes = 0,
    closed = 0;
  const opening: { onsuccess?: () => void; result: unknown } = {
    result: {
      close() {
        closed++;
      },
      transaction() {
        writes++;
        const keys = { result: [], onsuccess: () => {} };
        const transaction = {
          objectStore: () => ({ getAllKeys: () => keys, clear() {} }),
          oncomplete: () => {},
        };
        queueMicrotask(() => {
          keys.onsuccess();
          transaction.oncomplete();
        });
        return transaction;
      },
    },
  };
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: { deleteDatabase: () => deletion, open: () => opening },
  });
  const removing = deleteSavedWorkspace();
  await new Promise((resolve) => setImmediate(resolve));
  const saving = saveSession(null);
  const rejected = assert.rejects(saving, /saved workspace was deleted/);
  await new Promise((resolve) => setImmediate(resolve));
  // Native opens wait behind deletion. The old snapshot must not recreate the database.
  deletion.onsuccess?.();
  await removing;
  opening.onsuccess?.();
  await rejected;
  assert.equal(writes, 0);
  assert.equal(closed, 1);
  const fresh = saveSession(null);
  await new Promise((resolve) => setImmediate(resolve));
  opening.onsuccess?.();
  assert.equal(await fresh, generation + 2);
  assert.equal(writes, 1);
});

test("a delayed storage notification cannot let a stale save recreate the database during upgrade", async (t) => {
  const entries = new Map<string, string>();
  const { storage } = fakePage(t, entries);
  let aborted = 0,
    stores = 0;
  const opening: { onupgradeneeded?: () => void; result: unknown; transaction: unknown } = {
    result: {
      createObjectStore() {
        stores++;
      },
    },
    transaction: {
      abort() {
        aborted++;
      },
    },
  };
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: { open: () => opening },
  });
  const saving = saveSession(null);
  const rejected = assert.rejects(saving, /saved workspace was deleted/);
  await new Promise((resolve) => setImmediate(resolve));
  // Another tab committed deletion; deliberately do not dispatch a storage event here.
  storage.setItem("cutout:workspace-deleted", "another-tab-deletion");
  opening.onupgradeneeded?.();
  await rejected;
  assert.equal(aborted, 1);
  assert.equal(stores, 0);
  assert.equal(entries.has("cutout.saved"), false);
});

function workspaceWithBackground(background: Blob): WorkspaceState {
  const source = new File(["source"], "image.png", { type: "image/png" });
  return {
    activeId: "0",
    items: Array.from({ length: 15 }, (_, i) => ({
      id: String(i),
      name: source.name,
      source,
      resultBlob: null,
      width: 10,
      height: 10,
    })),
    settings: Object.fromEntries(
      Array.from({ length: 15 }, (_, i) => [
        String(i),
        {
          ...defaults,
          backgroundBlob: background,
        },
      ]),
    ),
  } as WorkspaceState;
}

test("saving counts shared background, source and result Blobs only once", () => {
  const background = new Blob([new Uint8Array(17_000_000)]);
  const state = workspaceWithBackground(background);
  state.items = state.items.map((item) => ({ ...item, resultBlob: background }));
  assert.equal(snapshotSession(state).items.length, 15);
});

test("saving still refuses more than 250 MB of distinct Blobs", () => {
  const state = workspaceWithBackground(new Blob());
  state.items = state.items.map((item) => ({
    ...item,
    resultBlob: new Blob([new Uint8Array(17_000_000)]),
  }));
  assert.throws(() => snapshotSession(state), /exceeds 250 MB/);
});

test("snapshot retains queued source dimensions above 20000 without changing pixels", () => {
  const state = workspaceWithBackground(new Blob());
  state.items[0] = { ...state.items[0]!, width: 30000, height: 100 };
  const snapshot = snapshotSession(state);
  assert.equal(snapshot.items[0]?.width, 30000);
  assert.equal(snapshot.items[0]?.source, state.items[0]?.source);
});

test("an enhanced image saves and restores as plain pixels, with no model reference", () => {
  // Saved workspaces record no enhancement or model, so withdrawing Swin2SR
  // (model-notices.ts) cannot strand a session that holds an image enhanced earlier.
  const state = workspaceWithBackground(new Blob());
  const source = new File(["upscaled"], "photo-enhanced-x2.png", { type: "image/png" });
  const result = new Blob(["cutout"], { type: "image/png" });
  state.items = [
    {
      ...state.items[0]!,
      source,
      resultBlob: result,
      width: 20,
      height: 20,
      enhanced: { scale: 2, model: "Xenova/swin2SR-lightweight-x2-64", device: "wasm" },
    },
  ];
  const restored = sessionSchema.parse(snapshotSession(state));
  const [item] = restored.items;
  assert.deepEqual(Object.keys(item!).sort(), [
    "disposition",
    "height",
    "name",
    "result",
    "settings",
    "source",
    "width",
  ]);
  assert.equal(item!.source, source);
  assert.equal(item!.result, result);
  assert.deepEqual([item!.width, item!.height], [20, 20]);
});

test("invalid editor state has a plain save failure rather than validator JSON", () => {
  const state = workspaceWithBackground(new Blob());
  state.settings = {
    ...state.settings,
    "0": {
      ...defaults,
      recolors: Array.from({ length: 25 }, () => ({ from: "#112233", to: null })),
    },
  };
  assert.throws(
    () => snapshotSession(state),
    (error) =>
      error instanceof Error &&
      /adjustments.*cannot be saved/.test(error.message) &&
      !error.message.includes("too_big"),
  );
  assert.equal(state.settings["0"].recolors.length, 25, "invalid edits are not silently discarded");
});

test("blocked local storage still discovers IndexedDB and rejects mutations without erasing a workspace", async (t) => {
  fakePage(t, new Map());
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new DOMException("Denied", "SecurityError");
    },
  });
  let deletes = 0;
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: {
      databases: async () => [{ name: "cutout-workspace" }],
      deleteDatabase() {
        deletes++;
      },
    },
  });
  assert.equal(await hasSavedWorkspace(), true);
  await assert.rejects(saveSession(null), { name: "SecurityError" });
  await assert.rejects(deleteSavedWorkspace(), { name: "SecurityError" });
  assert.equal(deletes, 0);
});

test("a slider edit reuses already validated brush points", () => {
  const state = workspaceWithBackground(new Blob());
  let reads = 0;
  const point = {
    get x() {
      reads++;
      return 0.5;
    },
    y: 0.5,
  };
  state.settings = {
    ...state.settings,
    "0": { ...defaults, strokes: [{ mode: "erase", size: 0.1, points: [point] }] },
  };
  const before = snapshotSession(state);
  assert.ok(reads > 0);
  reads = 0;
  state.settings = { ...state.settings, "0": { ...state.settings["0"], feather: 3 } };
  const after = snapshotSession(state);
  assert.equal(after.items[0]?.settings.strokes, before.items[0]?.settings.strokes);
  assert.equal(after.items[0]?.settings.feather, 3);
  assert.equal(reads, 0);
});

test("a denied receipt write preserves the previous database", async (t) => {
  fakePage(t, new Map());
  const existing = keyStorage(new Map([["cutout.saved", "1"]]));
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      ...existing,
      setItem() {
        throw new DOMException("Disabled", "QuotaExceededError");
      },
    },
  });
  let opens = 0;
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: {
      open() {
        opens++;
      },
    },
  });
  const snapshot = snapshotSession(workspaceWithBackground(new Blob()));
  await assert.rejects(saveSession(snapshot), { name: "QuotaExceededError" });
  assert.equal(opens, 0);
  assert.equal(existing.getItem("cutout.saved"), "1");
});
