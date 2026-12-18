import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test, { type TestContext } from "node:test";
import { defaults } from "./editor/model.ts";
import { sessionSchema, snapshotSession, type SavedSession } from "./editor/session.ts";
import type { WorkspaceState } from "./workspace-types.ts";
import { runtime } from "./workspace-runtime.ts";

const queued: string[][] = [];
(globalThis as Record<string, unknown>).__cutoutRestoredQueue = queued;

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes("workspace-lifecycle.ts")) {
      const stubs: Record<string, string> = {
        "./workspace-queue": `export const runQueue = async (_token, get) => {
          const { items, removalMode } = get();
          globalThis.__cutoutRestoredQueue.push([removalMode, ...items.filter((item) => item.status === "queued").map((item) => item.name)]);
        };`,
        "./workspace-ingest": "export const hydratePreview = async () => {};",
        "./editor/canvas": "export const clearSourceBitmapCache = () => {};",
      };
      const stub = stubs[specifier];
      if (stub)
        return { url: `data:text/javascript,${encodeURIComponent(stub)}`, shortCircuit: true };
      if (specifier.startsWith("./") && !specifier.endsWith(".ts"))
        return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});
const { resumeWorkspace } = await import("./workspace-lifecycle.ts");
test.after(() => {
  hooks.deregister();
  Reflect.deleteProperty(globalThis, "__cutoutRestoredQueue");
});
const jpeg = readFileSync(new URL("./fixtures/gps.jpg", import.meta.url));

function restoreStore(t: TestContext) {
  let state = {
    items: [],
    settings: {},
    variants: [],
    past: [],
    future: [],
    reset() {
      runtime.job++;
    },
  } as unknown as WorkspaceState;
  t.after(() => {
    for (const { sourceUrl, resultUrl } of state.items) {
      URL.revokeObjectURL(sourceUrl);
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    }
    for (const { backgroundImageUrl } of Object.values(state.settings))
      if (backgroundImageUrl) URL.revokeObjectURL(backgroundImageUrl);
  });
  return {
    getState: () => state,
    setState(patch: Partial<WorkspaceState> | ((s: WorkspaceState) => Partial<WorkspaceState>)) {
      state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
    },
  };
}

const source = new Blob([jpeg], { type: "image/jpeg" });
const savedImage = (
  name: string,
  patch: Partial<SavedSession["items"][number]> = {},
): SavedSession["items"][number] => ({
  name,
  source,
  result: source,
  width: 96,
  height: 96,
  settings: {
    ...defaults,
    background: { type: "transparent" as const },
    strokes: [],
    hints: [],
    recolors: [],
  },
  ...patch,
});

test("resume starts only pending removals in the saved mode, including pending reprocesses", async (t) => {
  const store = restoreStore(t);
  const items = [
    savedImage("stop.jpg", { result: null, disposition: "stopped" }),
    savedImage("kept.jpg", { disposition: "stopped" }),
    savedImage("failed.jpg", {
      result: null,
      disposition: "failed",
      error: "Damaged image.",
      retryable: false,
    }),
    savedImage("legacy-pending.jpg", { result: null }),
    savedImage("legacy-ready.jpg"),
    savedImage("reprocess.jpg", { disposition: "pending" }),
  ];
  await resumeWorkspace(
    sessionSchema.parse({ version: 2, savedAt: 0, activeIndex: 0, removalMode: "maximum", items }),
    store,
  );
  const state = store.getState();
  assert.deepEqual(queued.pop(), ["maximum", "legacy-pending.jpg", "reprocess.jpg"]);
  assert.deepEqual(
    state.items.map((item) => item.status),
    ["error", "done", "error", "queued", "done", "queued"],
  );
  assert.equal(state.items[0]!.cancelled, true);
  assert.equal(state.items[1]!.cancelled, true);
  assert.equal(state.items[1]!.resultBlob, source);
  assert.equal(state.items[2]!.error, "Damaged image.");
  assert.equal(state.items[2]!.retryable, false);
  assert.equal(state.items[5]!.resultBlob, source);
  assert.deepEqual(
    snapshotSession(state).items.map((item) => item.disposition),
    ["stopped", "stopped", "failed", "pending", "ready", "pending"],
  );
});

test("restore validates at most two images at a time and keeps failed backgrounds for a later save", async (t) => {
  const store = restoreStore(t);
  let inFlight = 0,
    peak = 0,
    backgroundReads = 0;
  const slice = File.prototype.slice;
  File.prototype.slice = function (...args) {
    const part = slice.apply(this, args);
    if (args[0] !== 0 || args[1] !== 64) return part;
    const read = part.arrayBuffer.bind(part);
    part.arrayBuffer = async () => {
      if (this.name === "background") backgroundReads++;
      peak = Math.max(peak, ++inFlight);
      try {
        await new Promise((resolve) => setImmediate(resolve));
        return await read();
      } finally {
        inFlight--;
      }
    };
    return part;
  };
  t.after(() => {
    File.prototype.slice = slice;
  });
  const items = Array.from({ length: 6 }, (_, index) => savedImage(`saved-${index}.jpg`));
  const backgrounds = items.map(
    (_, index) => new Blob([`broken ${index}`], { type: "image/svg+xml" }),
  );
  items.forEach((item, index) => {
    item.settings.background = { type: "image", url: "" };
    item.settings.backgroundBlob = backgrounds[index]!;
  });
  await resumeWorkspace({ version: 1, savedAt: 0, activeIndex: 2, items }, store);
  assert.equal(peak, 2);
  assert.equal(backgroundReads, 6);
  const state = store.getState();
  assert.equal(state.removalMode, "auto");
  assert.equal(state.activeId, state.items[2]!.id);
  assert.equal(state.phase, "result");
  assert.deepEqual(queued, []);
  assert.match(
    state.errorMessage!,
    /saved background for saved-0\.jpg.*saved-5\.jpg.*Choose a replacement/,
  );
  for (const [index, item] of state.items.entries()) {
    assert.equal(state.settings[item.id]?.backgroundBlob, backgrounds[index]);
    assert.equal(state.settings[item.id]?.backgroundImageUrl, null);
    assert.deepEqual(state.settings[item.id]?.background, { type: "image", url: null });
  }
  const saved = snapshotSession(state);
  assert.deepEqual(saved.items[2]!.settings.background, { type: "image", url: "" });
  assert.equal(saved.items[2]!.settings.backgroundBlob, backgrounds[2]);
});

for (const action of ["reset", "new upload", "upload validation"] as const) {
  test(`a pending saved-workspace restore cannot overwrite a newer ${action}`, async () => {
    let release!: () => void;
    let entered!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const reading = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const slice = File.prototype.slice;
    File.prototype.slice = function (...args) {
      const part = slice.apply(this, args);
      if (this.name === "saved.jpg") {
        const read = part.arrayBuffer.bind(part);
        part.arrayBuffer = async () => {
          entered();
          await held;
          return read();
        };
      }
      return part;
    };
    const snapshot: SavedSession = {
      version: 2,
      savedAt: Date.now(),
      activeIndex: 0,
      items: [
        {
          name: "saved.jpg",
          source: new Blob([jpeg], { type: "image/jpeg" }),
          result: new Blob([jpeg]),
          width: 96,
          height: 96,
          settings: {
            ...defaults,
            background: { type: "transparent" },
            strokes: [],
            hints: [],
            recolors: [],
          },
        },
      ],
    };
    let resets = 0;
    let state = {
      items: [],
      settings: {},
      phase: "idle",
      activeId: null,
      reset: () => {
        resets++;
        runtime.job++;
      },
    } as unknown as WorkspaceState;
    const store = {
      getState: () => state,
      setState: (
        patch: Partial<WorkspaceState> | ((s: WorkspaceState) => Partial<WorkspaceState>),
      ) => {
        state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
      },
    };
    try {
      const pending = resumeWorkspace(snapshot, store);
      await reading;
      if (action === "upload validation") runtime.drop++;
      else runtime.job++;
      const newerItems =
        action === "new upload" ? [{ id: "new-upload", source: new File([jpeg], "new.jpg") }] : [];
      store.setState({
        items: newerItems as WorkspaceState["items"],
        phase: action === "reset" ? "idle" : "processing",
      });
      release();
      await assert.rejects(pending, /workspace changed while restoring/i);
      assert.equal(state.items, newerItems);
      assert.equal(resets, 0, "a stale restore must not reset the newer workspace");
    } finally {
      release();
      File.prototype.slice = slice;
    }
  });
}

for (const mutation of ["delete", "replace", "clear"] as const) {
  test(`open restored bytes survive ${mutation} invalidating native database backing`, async (t) => {
    const { deleteSavedWorkspace, saveSession, snapshotSession } =
      await import("./editor/session.ts");
    const { hasUnsavedWork, markSaved } = await import("./workspace-saved.ts");
    let available = true;
    const databaseFiles = new WeakSet<File>();
    const reads = new Map<Blob, number>();
    const slice = File.prototype.slice;
    const read = File.prototype.arrayBuffer;
    File.prototype.slice = function (...args) {
      if (this.name === "saved.jpg" || this.name === "background") databaseFiles.add(this);
      return slice.apply(this, args);
    };
    File.prototype.arrayBuffer = function () {
      if (databaseFiles.has(this)) reads.set(this, (reads.get(this) ?? 0) + 1);
      return !available && databaseFiles.has(this)
        ? Promise.reject(new DOMException("Missing database backing", "NotFoundError"))
        : read.call(this);
    };
    class StoredBlob extends Blob {
      override arrayBuffer() {
        reads.set(this, (reads.get(this) ?? 0) + 1);
        return available
          ? super.arrayBuffer()
          : Promise.reject(new DOMException("Missing database backing", "NotFoundError"));
      }
    }
    const previous = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
    const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        length: 0,
        getItem: () => null,
        setItem() {},
        removeItem() {},
      },
    });
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      value: {
        deleteDatabase() {
          const request = { onsuccess: () => {} };
          queueMicrotask(() => {
            available = false;
            request.onsuccess();
          });
          return request;
        },
        open() {
          const request = {
            onsuccess: () => {},
            result: {
              close() {},
              transaction() {
                const keys = { result: [], onsuccess: () => {} };
                const tx = {
                  oncomplete: () => {},
                  objectStore: () => ({ getAllKeys: () => keys, put() {}, clear() {} }),
                };
                queueMicrotask(() => {
                  keys.onsuccess();
                  available = false;
                  tx.oncomplete();
                });
                return tx;
              },
            },
          };
          queueMicrotask(() => request.onsuccess());
          return request;
        },
      },
    });
    t.after(() => {
      File.prototype.slice = slice;
      File.prototype.arrayBuffer = read;
      for (const [key, descriptor] of [
        ["indexedDB", previous],
        ["localStorage", previousStorage],
      ] as const)
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else Reflect.deleteProperty(globalThis, key);
    });
    const background = new StoredBlob([jpeg], { type: "image/jpeg" });
    const snapshot: SavedSession = {
      version: 2,
      savedAt: 0,
      activeIndex: 0,
      items: [
        {
          name: "saved.jpg",
          source: new Blob([jpeg], { type: "image/jpeg" }),
          result: new StoredBlob([jpeg], { type: "image/jpeg" }),
          width: 96,
          height: 96,
          settings: {
            ...defaults,
            background: { type: "transparent" },
            strokes: [],
            hints: [],
            recolors: [],
            backgroundBlob: background,
          },
        },
      ],
    };
    let state = {
      items: [],
      settings: {},
      variants: [],
      past: [],
      future: [],
      reset() {
        runtime.job++;
      },
    } as unknown as WorkspaceState;
    const store = {
      getState: () => state,
      setState: (
        patch: Partial<WorkspaceState> | ((s: WorkspaceState) => Partial<WorkspaceState>),
      ) => {
        state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
      },
    };
    await resumeWorkspace(snapshot, store);
    const item = state.items[0]!;
    markSaved(item.resultBlob!, state.settings[item.id]);
    assert.equal(hasUnsavedWork(state), false);
    assert.equal(reads.size, 0, "resume never copies full restored Blobs into RAM");
    const originalSettings = state.settings;
    state = {
      ...state,
      settings: { ...state.settings, [item.id]: { ...state.settings[item.id]!, feather: 2 } },
      variants: [{ id: item.id, result: item.resultBlob!, settings: originalSettings[item.id]! }],
      past: [{ settings: originalSettings, key: "feather", time: 0 }],
    };
    assert.equal(hasUnsavedWork(state), true);
    if (mutation === "delete") await deleteSavedWorkspace();
    else await saveSession(mutation === "clear" ? null : snapshotSession(state));
    assert.deepEqual(
      new Uint8Array(await state.items[0]!.source.arrayBuffer()),
      new Uint8Array(jpeg),
    );
    assert.deepEqual(
      new Uint8Array(await state.items[0]!.resultBlob!.arrayBuffer()),
      new Uint8Array(jpeg),
    );
    assert.deepEqual(
      new Uint8Array(await state.settings[item.id]!.backgroundBlob!.arrayBuffer()),
      new Uint8Array(jpeg),
    );
    assert.equal(hasUnsavedWork(state), true, "detachment does not save a new edit");
    assert.equal(state.variants[0]!.result, state.items[0]!.resultBlob);
    assert.equal(state.variants[0]!.settings, state.past[0]!.settings[item.id]);
    assert.ok(!("variants" in snapshotSession(state)));
    assert.deepEqual(
      [...reads.values()],
      [1, 1, 1],
      "source, result and shared historical background copied once",
    );
    state = { ...state, settings: state.past[0]!.settings };
    assert.equal(hasUnsavedWork(state), false, "undo retains independent saved provenance");
    URL.revokeObjectURL(state.items[0]!.sourceUrl);
    URL.revokeObjectURL(state.items[0]!.resultUrl!);
    URL.revokeObjectURL(state.settings[item.id]!.backgroundImageUrl!);
  });
}
