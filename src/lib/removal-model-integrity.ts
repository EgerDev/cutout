import { DEPTH_MODEL, DEPTH_REVISION } from "./depth-model-spec.ts";
import { REMOVAL_MODELS, REMOVAL_MODEL_SHA256 } from "./removal-model-specs.ts";

// JSON digests come from the resolved revision, ONNX digests from its Git LFS objects.
const DEPTH_SHA256: Readonly<Record<string, string>> = {
  "config.json": "3aee5b9bc4f711ee885c2526d871f0c8c6c8c4b26b8e04253d0167f6a83264f5",
  "preprocessor_config.json": "03576db3c13dd0471fdf5f5e1428befcb95de063fe699879150b293dc9e0a2c6",
  "onnx/model.onnx": "afb6a5c28f3b6bf1618c6e43f02073ef9dfdc70e937502d51603e57b0a1df10c",
  "onnx/model_fp16.onnx": "2df6223f206b5164e21f664ace61dabeb9bb6a49b8b5a3e00510b4807d0f5b04",
  "onnx/model_quantized.onnx": "fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d",
};

export class RemovalModelIntegrityError extends Error {
  readonly name = "RemovalModelIntegrityError";
  readonly code = "removal-model-integrity";
  readonly file: string;
  constructor(file: string) {
    super(
      "The model download failed its safety check. Check your connection or model mirror, then reload the page.",
    );
    this.file = file;
  }
}

/** Shared with mirror validation. A known model must use its reviewed revision. */
export function modelFileHashes(
  modelId: string,
  revision: string,
): Readonly<Record<string, string>> | undefined {
  if (modelId === DEPTH_MODEL) {
    if (revision !== DEPTH_REVISION) throw new RemovalModelIntegrityError("revision");
    return DEPTH_SHA256;
  }
  const model = (Object.keys(REMOVAL_MODELS) as (keyof typeof REMOVAL_MODELS)[]).find(
    (model) => REMOVAL_MODELS[model].modelId === modelId,
  );
  if (!model) return undefined;
  if (revision !== REMOVAL_MODELS[model].revision) throw new RemovalModelIntegrityError("revision");
  return REMOVAL_MODEL_SHA256[model];
}

/** Called by our hub.js patch on its existing buffer, before cache.put, JSON parse or ORT.
 *  Hash every read: no trusted-URL memo can hide a later replacement in Cache Storage. */
export async function verifyRemovalModelBytes(
  modelId: string,
  file: string,
  revision: string,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<void> {
  const hashes = modelFileHashes(modelId, revision);
  if (!hashes) return;
  const expected = hashes[file];
  if (!expected) throw new RemovalModelIntegrityError(file);
  // An insecure origin (`npm run dev:lan` over plain HTTP) has no WebCrypto. There the page's
  // own code is unauthenticated too, so a pin proves nothing; damaged bytes still fail to
  // parse. Anywhere else, being unable to hash is a failed check, not a pass.
  if (!globalThis.crypto?.subtle) {
    if (globalThis.isSecureContext === false) return;
    throw new RemovalModelIntegrityError(file);
  }
  let digest: ArrayBuffer;
  try {
    digest = await crypto.subtle.digest("SHA-256", bytes);
  } catch {
    throw new RemovalModelIntegrityError(file);
  }
  const actual = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  if (actual !== expected) throw new RemovalModelIntegrityError(file);
}

/** By code too: the code survives the worker's error serialization, the class does not. */
export function isRemovalModelIntegrityError(error: unknown): error is RemovalModelIntegrityError {
  return (
    error instanceof RemovalModelIntegrityError ||
    (typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "removal-model-integrity")
  );
}

/** The stock custom-cache hooks swallow errors, so verification cannot live in put().
 *  Use Cache Storage when allowed; the independent buffer hook also runs without it. */
export function removalModelCache(env: { useBrowserCache: boolean }) {
  async function cache() {
    try {
      return env.useBrowserCache ? await globalThis.caches?.open("transformers-cache") : undefined;
    } catch {
      return undefined;
    }
  }
  return {
    async match(key: string): Promise<Response | undefined> {
      return (await cache())?.match(key);
    },
    async put(key: string, response: Response): Promise<void> {
      await (await cache())?.put(key, response);
    },
    verify: verifyRemovalModelBytes,
  };
}
