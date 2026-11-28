import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";
import { ENHANCE_WITHDRAWN_MESSAGE } from "./model-notices.ts";

/**
 * Swin2SR is withdrawn (model-notices.ts), so the real enhance.ts refuses every load. The
 * loader's own lifecycle is still exercised: a case loaded with `loadEnhance("open")` sees a
 * test-only model-notices.ts whose gate is open, while every network-free fake stays in place.
 */
const NOTICES = new URL("./model-notices.ts", import.meta.url).href;
const HOOKS = `
export async function resolve(specifier, context, next) {
  const parent = context.parentURL ?? "";
  const enhance = ["/src/lib/enhance.ts", "/src/lib/enhance-worker.ts"].some((path) =>
    parent.includes(path),
  );
  if (enhance && specifier === "./transformers.ts")
    return { url: "cutout-test:enhance-tf", shortCircuit: true };
  const tag = /[?&]case=([^&#]+)/.exec(parent)?.[1];
  if (enhance && specifier === "./model-notices.ts" && tag?.endsWith("-open"))
    return { url: "cutout-test:open-notices", shortCircuit: true };
  const resolved = await next(specifier, context);
  const inSource =
    resolved.url.startsWith("file:") &&
    resolved.url.includes("/src/") &&
    !resolved.url.includes("node_modules");
  if (tag && inSource && !resolved.url.includes("?"))
    return { ...resolved, url: resolved.url + "?case=" + tag };
  return resolved;
}
export async function load(url, context, next) {
  if (url === "cutout-test:open-notices")
    return {
      format: "module",
      shortCircuit: true,
      source: ${JSON.stringify(`export * from ${JSON.stringify(NOTICES)}; export const offersModel = () => true;`)},
    };
  if (url === "cutout-test:enhance-tf")
    return {
      format: "module",
      shortCircuit: true,
      source:
        "export function transformers(){return globalThis.__enhanceTf;} export function prefetchRuntime(){}",
    };
  return next(url, context);
}
`;
register("data:text/javascript," + encodeURIComponent(HOOKS), import.meta.url);

type EnhanceModule = typeof import("./enhance.ts");

class FakeWorker extends EventTarget {
  static instances: FakeWorker[] = [];
  terminated = false;
  sent: { type: string }[] = [];
  constructor() {
    super();
    FakeWorker.instances.push(this);
  }
  postMessage(data: { type: string }) {
    this.sent.push(data);
  }
  terminate() {
    this.terminated = true;
  }
  receive(data: unknown) {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }
}

function installEnv(adapter: () => Promise<unknown>) {
  const originals = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  const scope = new EventTarget();
  FakeWorker.instances = [];
  install("document", Object.assign(new EventTarget(), { hidden: false }));
  install("addEventListener", scope.addEventListener.bind(scope));
  install("removeEventListener", scope.removeEventListener.bind(scope));
  install("Worker", FakeWorker);
  install("navigator", { gpu: { requestAdapter: adapter } });
  return {
    scope,
    restore() {
      for (const [key, descriptor] of originals) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else Reflect.deleteProperty(globalThis, key);
      }
    },
  };
}

let enhanceCase = 0;
/** A fresh enhance.ts; "open" swaps in a model-notices.ts that offers Swin2SR (tests only). */
async function loadEnhance(gate: "real" | "open" = "real"): Promise<EnhanceModule> {
  enhanceCase += 1;
  const tag = gate === "open" ? `${enhanceCase}-open` : `${enhanceCase}`;
  return (await import(`./enhance.ts?case=${tag}`)) as EnhanceModule;
}

const tick = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("prepareUpscaler timeout and cancel cover a never-settling page adapter wait", async (t) => {
  const env = installEnv(() => new Promise(() => {}));
  t.after(env.restore);
  const { prepareUpscaler } = await loadEnhance("open");
  const worker = new Promise<FakeWorker>((resolve) => {
    const watch = setInterval(() => {
      if (FakeWorker.instances[0]) {
        clearInterval(watch);
        resolve(FakeWorker.instances[0]!);
      }
    }, 0);
  });
  const pending = prepareUpscaler(2, undefined, { timeoutMs: 30 });
  (await worker).receive({ type: "loaded", device: "wasm" });
  const started = Date.now();
  await assert.rejects(pending, { name: "TimeoutError" });
  assert.ok(Date.now() - started < 200, "adapter wait must use the original deadline");
  env.scope.dispatchEvent(new Event("pagehide"));
});

test("prepareUpscaler cancel during adapter selection rejects without a full new budget", async (t) => {
  const env = installEnv(() => new Promise(() => {}));
  t.after(env.restore);
  const { prepareUpscaler } = await loadEnhance("open");
  const cancel = new AbortController();
  const pending = prepareUpscaler(2, undefined, { timeoutMs: 200, signal: cancel.signal });
  await tick(0);
  FakeWorker.instances[0]?.receive({ type: "loaded", device: "wasm" });
  await tick(5);
  cancel.abort();
  const started = Date.now();
  await assert.rejects(pending, { name: "AbortError" });
  assert.ok(Date.now() - started < 100);
  env.scope.dispatchEvent(new Event("pagehide"));
});

test("worker, adapter and page load share one end-to-end deadline", async (t) => {
  let pageLoads = 0;
  (globalThis as { __enhanceTf?: unknown }).__enhanceTf = {
    env: {},
    pipeline: async () => {
      pageLoads += 1;
      await tick(60);
      return Object.assign(async () => ({ rgba: () => ({ data: new Uint8Array() }) }), {
        dispose: async () => {},
      });
    },
  };
  let adapterCalls = 0;
  const env = installEnv(async () => {
    adapterCalls += 1;
    // Slow page-compat probe only; loadPipeline's own probe stays instant.
    if (adapterCalls === 1) await tick(40);
    return { requestDevice: async () => ({}) };
  });
  t.after(env.restore);
  const { prepareUpscaler } = await loadEnhance("open");
  const started = Date.now();
  const pending = prepareUpscaler(2, undefined, { timeoutMs: 100 });
  await tick(10);
  FakeWorker.instances[0]?.receive({ type: "loaded", device: "wasm" });
  // Worker ~10ms + adapter ~40ms leaves ~50ms; the ~60ms page load cannot finish
  // inside the original budget and must not get a fresh one.
  await assert.rejects(pending, { name: "TimeoutError" });
  assert.equal(pageLoads, 1);
  assert.ok(Date.now() - started < 170, "page load reused a stale budget past the deadline");
  env.scope.dispatchEvent(new Event("pagehide"));
});

test("a slow worker failure falls back to the page inside the original budget", async (t) => {
  let pageLoads = 0;
  (globalThis as { __enhanceTf?: unknown }).__enhanceTf = {
    env: {},
    pipeline: async () => {
      pageLoads += 1;
      return Object.assign(async () => ({ rgba: () => ({ data: new Uint8Array() }) }), {
        dispose: async () => {},
      });
    },
  };
  const env = installEnv(async () => ({ requestDevice: async () => ({}) }));
  t.after(env.restore);
  const { prepareUpscaler } = await loadEnhance("open");
  const pending = prepareUpscaler(2, undefined, { timeoutMs: 80 });
  await tick(0);
  FakeWorker.instances[0]?.receive({ type: "error", message: "worker compile failed" });
  await pending;
  assert.equal(pageLoads, 1);
  env.scope.dispatchEvent(new Event("pagehide"));
});

test("already-cancelled prepareUpscaler starts no worker", async (t) => {
  const env = installEnv(async () => null);
  t.after(env.restore);
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => unhandled.push(String(reason));
  process.on("unhandledRejection", onUnhandled);
  t.after(() => process.off("unhandledRejection", onUnhandled));
  const { prepareUpscaler } = await loadEnhance();
  const cancel = new AbortController();
  cancel.abort();
  await assert.rejects(prepareUpscaler(2, undefined, { signal: cancel.signal, timeoutMs: 20 }), {
    name: "AbortError",
  });
  assert.equal(FakeWorker.instances.length, 0);
  FakeWorker.instances[0]?.dispatchEvent(new Event("error"));
  await tick(10);
  assert.deepEqual(unhandled, []);
});

test("a cancelled in-flight worker load is observed and a sibling still prepares", async (t) => {
  const env = installEnv(async () => ({ requestDevice: async () => ({}) }));
  t.after(env.restore);
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => unhandled.push(String(reason));
  process.on("unhandledRejection", onUnhandled);
  t.after(() => process.off("unhandledRejection", onUnhandled));
  const { prepareUpscaler } = await loadEnhance("open");
  const cancel = new AbortController();
  const first = prepareUpscaler(2, undefined, { signal: cancel.signal, timeoutMs: 1_000 });
  await tick(0);
  assert.equal(FakeWorker.instances.length, 1);
  const live = prepareUpscaler(2, undefined, { timeoutMs: 1_000 });
  cancel.abort();
  await assert.rejects(first, { name: "AbortError" });
  FakeWorker.instances[0]?.receive({ type: "loaded", device: "webgpu" });
  await live;
  await tick(10);
  assert.deepEqual(unhandled, []);
  env.scope.dispatchEvent(new Event("pagehide"));
});

test("withdrawn Swin2SR: every loader refuses before a worker, Transformers.js or a decode", async (t) => {
  const env = installEnv(async () => ({ requestDevice: async () => ({}) }));
  t.after(env.restore);
  const reached: string[] = [];
  // Reading the Transformers.js stub means its import ran; decoding means a run started.
  Object.defineProperty(globalThis, "__enhanceTf", {
    configurable: true,
    get: () => void reached.push("transformers"),
  });
  t.after(() => Reflect.deleteProperty(globalThis, "__enhanceTf"));
  const decode = Object.getOwnPropertyDescriptor(globalThis, "createImageBitmap");
  Object.defineProperty(globalThis, "createImageBitmap", {
    configurable: true,
    value: async () => void reached.push("decode"),
  });
  t.after(() =>
    decode
      ? Object.defineProperty(globalThis, "createImageBitmap", decode)
      : Reflect.deleteProperty(globalThis, "createImageBitmap"),
  );
  const { ENHANCE_VARIANTS, enhanceFile, loadPipeline, prepareUpscaler } = await loadEnhance();
  const refused = { name: "CutoutError", code: "unsupported", message: ENHANCE_WITHDRAWN_MESSAGE };
  for (const scale of [2, 4] as const) {
    await assert.rejects(prepareUpscaler(scale, undefined, { timeoutMs: 1_000 }), refused);
    await assert.rejects(
      loadPipeline(ENHANCE_VARIANTS[scale].model, () => {}),
      refused,
    );
    await assert.rejects(enhanceFile(new File(["x"], "x.png"), { scale }), refused);
  }
  await tick(10);
  assert.equal(FakeWorker.instances.length, 0, "an enhance worker was started");
  assert.deepEqual(reached, []);
});

test("withdrawn Swin2SR: the enhance worker answers a load with the refusal alone", async (t) => {
  const env = installEnv(async () => null);
  t.after(env.restore);
  const reached: string[] = [];
  Object.defineProperty(globalThis, "__enhanceTf", {
    configurable: true,
    get: () => void reached.push("transformers"),
  });
  t.after(() => Reflect.deleteProperty(globalThis, "__enhanceTf"));
  const posted: unknown[] = [];
  const post = Object.getOwnPropertyDescriptor(globalThis, "postMessage");
  Object.defineProperty(globalThis, "postMessage", {
    configurable: true,
    value: (message: unknown) => posted.push(message),
  });
  t.after(() =>
    post
      ? Object.defineProperty(globalThis, "postMessage", post)
      : Reflect.deleteProperty(globalThis, "postMessage"),
  );
  enhanceCase += 1;
  await import(`./enhance-worker.ts?case=${enhanceCase}`);
  const { ENHANCE_VARIANTS } = await loadEnhance();
  env.scope.dispatchEvent(
    new MessageEvent("message", { data: { type: "load", model: ENHANCE_VARIANTS[2].model } }),
  );
  await tick(10);
  assert.deepEqual(posted, [{ type: "error", message: ENHANCE_WITHDRAWN_MESSAGE }]);
  assert.deepEqual(reached, []);
});
