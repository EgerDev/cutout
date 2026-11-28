import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";
import { ENHANCE_OFFERED, ENHANCE_WITHDRAWN_MESSAGE, MODEL_NOTICES } from "./model-notices.ts";
import {
  MODELS,
  MODEL_PREPARE_TIMEOUT_MS,
  clearModelCache,
  formatMB,
  listModelCache,
  type ModelId,
} from "./models.ts";

const HOOKS = `
export async function resolve(specifier, context, next) {
  const parent = context.parentURL ?? "";
  // Each test imports models.ts under its own ?case= tag so its lazy backend
  // imports resolve to fresh stub modules — a cached module would skip the delay.
  const tag = /[?&]case=([^&#]+)/.exec(parent)?.[1];
  const suffix = tag ? "?case=" + tag : "";
  if (parent.includes("/src/lib/models.ts") && specifier.endsWith("/removal-client.ts"))
    return { url: "cutout-test:prepare-birefnet" + suffix, shortCircuit: true };
  if (parent.includes("/src/lib/models.ts") && specifier.endsWith("/enhance.ts"))
    return { url: "cutout-test:prepare-enhance" + suffix, shortCircuit: true };
  if (parent.includes("/src/lib/models.ts") && specifier.endsWith("/editor/depth.ts"))
    return { url: "cutout-test:prepare-depth" + suffix, shortCircuit: true };
  return next(specifier, context);
}
export async function load(url, context, next) {
  // A top-level await makes the import promise itself hang in flight — the same
  // observable shape as a slow module fetch for the importer.
  const held = (ms, source) => ({
    format: "module",
    shortCircuit: true,
    source: "await new Promise((resolve) => setTimeout(resolve, " + ms + "));\\n" + source,
  });
  const base = url.split("?")[0];
  if (base === "cutout-test:prepare-birefnet")
    return held(
      200,
      "export async function warmupRemoval(onProgress, options){ globalThis.__prepareCalls.push({ id: 'birefnet', options }); onProgress?.(0.5); }",
    );
  if (base === "cutout-test:prepare-enhance")
    return held(
      15,
      "globalThis.__enhanceImported = true; export async function prepareUpscaler(scale, onProgress, options){ globalThis.__prepareCalls.push({ id: scale === 2 ? 'swin2sr-x2' : 'swin2sr-x4', scale, options }); onProgress?.(1); }",
    );
  if (base === "cutout-test:prepare-depth")
    return held(
      200,
      "export async function prepareDepth(onProgress, options){ globalThis.__prepareCalls.push({ id: 'depth', options }); onProgress?.(1); }",
    );
  return next(url, context);
}
`;
register("data:text/javascript," + encodeURIComponent(HOOKS), import.meta.url);

type ModelsModule = typeof import("./models.ts");
const loadModels = async (caseTag: string) =>
  (await import(`./models.ts?case=${caseTag}`)) as ModelsModule;

test("formatMB and the default prepare deadline are stable", () => {
  assert.equal(formatMB(12_000_000), "12 MB");
  assert.equal(formatMB(1_500_000_000), "1.50 GB");
  assert.equal(MODEL_PREPARE_TIMEOUT_MS, 120_000);
});

test("MODELS groups cover every model notice", () => {
  const groups = new Set(MODELS.map((model) => model.id));
  for (const notice of MODEL_NOTICES) assert.ok(groups.has(notice.group), notice.id);
});

test("withdrawn Swin2SR stays listed only to clear, and each group matches only its own files", () => {
  // The two Xenova conversions state no licence at their pins (docs/provenance.md).
  assert.equal(ENHANCE_OFFERED, false);
  for (const model of MODELS) {
    const notices = MODEL_NOTICES.filter((notice) => notice.group === model.id);
    assert.ok(notices.length > 0, `${model.id} has a notice`);
    assert.equal(
      model.offered,
      notices.every((notice) => !notice.withdrawn),
      model.id,
    );
    for (const other of MODEL_NOTICES)
      assert.equal(
        model.match.test(`https://huggingface.co/${other.id}/resolve/main/config.json`),
        other.group === model.id,
        `${model.id} vs ${other.id}`,
      );
  }
  assert.deepEqual(
    MODELS.filter((model) => !model.offered).map((model) => model.id),
    ["swin2sr-x2", "swin2sr-x4"],
  );
});

test("files an earlier version cached for a withdrawn model can be listed and cleared alone", async (t) => {
  const keys = new Map(
    MODEL_NOTICES.map((notice) => [
      `https://huggingface.co/${notice.id}/resolve/${notice.revision}/config.json`,
      new Response("{}", { headers: { "content-length": "2" } }),
    ]),
  );
  const cache = {
    keys: async () => [...keys.keys()].map((url) => ({ url })),
    match: async (request: { url: string }) => keys.get(request.url),
    delete: async (request: { url: string }) => keys.delete(request.url),
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "caches");
  Object.defineProperty(globalThis, "caches", {
    configurable: true,
    value: { open: async () => cache },
  });
  t.after(() =>
    original
      ? Object.defineProperty(globalThis, "caches", original)
      : Reflect.deleteProperty(globalThis, "caches"),
  );
  const files = async () =>
    Object.fromEntries((await listModelCache()).map((entry) => [entry.id, entry.files]));
  assert.deepEqual(await files(), { birefnet: 2, "swin2sr-x2": 1, "swin2sr-x4": 1, depth: 1 });
  assert.equal(await clearModelCache("swin2sr-x2"), 1);
  assert.equal(await clearModelCache("swin2sr-x4"), 1);
  assert.deepEqual(await files(), { birefnet: 2, "swin2sr-x2": 0, "swin2sr-x4": 0, depth: 1 });
});

test("prepareModel refuses withdrawn Swin2SR before importing its backend", async () => {
  const { prepareModel } = await loadModels("withdrawn");
  const calls: unknown[] = [];
  const globals = globalThis as { __prepareCalls?: unknown; __enhanceImported?: boolean };
  globals.__prepareCalls = calls;
  globals.__enhanceImported = false;
  for (const id of ["swin2sr-x2", "swin2sr-x4"] as const)
    await assert.rejects(prepareModel(id, undefined, { timeoutMs: 1_000 }), {
      name: "CutoutError",
      code: "unsupported",
      message: ENHANCE_WITHDRAWN_MESSAGE,
    });
  assert.deepEqual(calls, []);
  assert.equal(globals.__enhanceImported, false, "the enhance backend was imported");
});

test("prepareModel rejects a pre-aborted wait before calling a backend", async () => {
  const { prepareModel } = await import("./models.ts");
  const calls: unknown[] = [];
  (globalThis as { __prepareCalls?: unknown }).__prepareCalls = calls;
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(prepareModel("depth", undefined, { signal: controller.signal }), {
    name: "AbortError",
  });
  assert.deepEqual(calls, []);
});

test("prepareModel checks abort after a lazy backend import", async () => {
  const { prepareModel } = await import("./models.ts");
  const calls: unknown[] = [];
  (globalThis as { __prepareCalls?: unknown }).__prepareCalls = calls;
  const controller = new AbortController();
  const pending = prepareModel(
    "depth",
    (fraction) => {
      assert.notEqual(fraction, 1, "cancelled prepare must not report final progress");
    },
    { signal: controller.signal, timeoutMs: 1_000 },
  );
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.deepEqual(calls, []);
});

test("prepareModel forwards signal and a remaining budget to each backend", async () => {
  const { prepareModel } = await loadModels("forwards");
  const calls: Array<{ id: string; options?: { timeoutMs?: number } }> = [];
  (globalThis as { __prepareCalls?: unknown }).__prepareCalls = calls;
  const controller = new AbortController();
  const ids: ModelId[] = MODELS.filter((model) => model.offered).map((model) => model.id);
  const progress: Partial<Record<ModelId, number>> = {};
  for (const id of ids) {
    await prepareModel(
      id,
      (fraction) => {
        progress[id] = fraction;
      },
      { signal: controller.signal, timeoutMs: 1_000 },
    );
  }
  assert.deepEqual(
    calls.map((call) => call.id),
    ["birefnet", "depth"],
  );
  // The backend receives the budget the import left: never more than the
  // original, visibly less wherever the import actually consumed time.
  const byId = new Map(calls.map((call) => [call.id, call.options?.timeoutMs]));
  for (const forwarded of byId.values()) {
    assert.equal(typeof forwarded, "number");
    assert.ok(forwarded! > 0 && forwarded! <= 1_000, `budget out of range (${forwarded})`);
  }
  assert.ok(byId.get("birefnet")! < 900, `held import left no deduction (${byId.get("birefnet")})`);
  assert.ok(byId.get("depth")! < 900, `held import left no deduction (${byId.get("depth")})`);
  assert.equal(progress.birefnet, 1);
  assert.equal(progress.depth, 1);
});

const tick = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("prepareModel cancel covers a held lazy import; a late import starts no backend", async () => {
  const { prepareModel } = await loadModels("held-cancel");
  const calls: unknown[] = [];
  (globalThis as { __prepareCalls?: unknown }).__prepareCalls = calls;
  const progress: number[] = [];
  const controller = new AbortController();
  const started = Date.now();
  const pending = prepareModel("depth", (fraction) => progress.push(fraction), {
    signal: controller.signal,
  });
  setTimeout(() => controller.abort(), 20);
  await assert.rejects(pending, { name: "AbortError" });
  // The depth import resolves ~200ms in; the cancelled wait must not ride along.
  assert.ok(
    Date.now() - started < 150,
    `cancelled wait outlived the held import (${Date.now() - started}ms)`,
  );
  await tick(260);
  assert.deepEqual(calls, [], "late import completion started a backend");
  assert.deepEqual(progress, [], "stale progress reported after cancellation");
});

test("prepareModel timeout covers a held lazy import", async () => {
  const { prepareModel } = await loadModels("held-timeout");
  const calls: unknown[] = [];
  (globalThis as { __prepareCalls?: unknown }).__prepareCalls = calls;
  const progress: number[] = [];
  const started = Date.now();
  await assert.rejects(
    prepareModel("birefnet", (fraction) => progress.push(fraction), { timeoutMs: 40 }),
    { name: "TimeoutError" },
  );
  assert.ok(Date.now() - started < 150, "the held import escaped the deadline");
  await tick(230);
  assert.deepEqual(calls, [], "backend ran after the deadline expired");
  assert.deepEqual(progress, [], "stale progress reported after timeout");
});
