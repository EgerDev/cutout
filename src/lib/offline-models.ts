import { DEPTH_MODEL, DEPTH_REVISION } from "./depth-model-spec.ts";
import { verifyRemovalModelBytes } from "./removal-model-integrity.ts";
import { REMOVAL_MODELS } from "./removal-model-specs.ts";

export type OfflineModels = { birefnet: string[]; depth: string[] };

/** Follow hub.js's cache lookup order and the runtime's exact pins. Never fetch or evict here.
 * Check variants serially so the browser need only hash one large ONNX file at a time. */
export async function offlineModels(host: string, signal: AbortSignal): Promise<OfflineModels> {
  const cache = await caches.open("transformers-cache");
  const result: OfflineModels = { birefnet: [], depth: [] };
  async function variants(
    { modelId, revision }: { modelId: string; revision: string },
    weights: Record<string, string>,
    list: string[],
  ) {
    async function valid(file: string) {
      signal.throwIfAborted();
      const response =
        (await cache.match(`/models/${modelId}/${file}`)) ??
        (await cache.match(
          `${host || "https://huggingface.co/"}${modelId}/resolve/${revision}/${file}`,
        ));
      if (!response?.ok) return false;
      try {
        await verifyRemovalModelBytes(
          modelId,
          file,
          revision,
          new Uint8Array(await response.arrayBuffer()),
        );
        return true;
      } catch {
        return false;
      }
    }
    if (!(await valid("config.json")) || !(await valid("preprocessor_config.json"))) return;
    for (const [file, label] of Object.entries(weights))
      if (await valid("onnx/" + file)) list.push(label);
  }
  await variants(
    REMOVAL_MODELS.birefnet,
    {
      "model.onnx": "BiRefNet FP32",
      "model_fp16.onnx": "BiRefNet FP16 (WebGPU)",
    },
    result.birefnet,
  );
  await variants(
    REMOVAL_MODELS.isnet,
    { "model_fp16.onnx": "ISNet (low memory)" },
    result.birefnet,
  );
  await variants(
    { modelId: DEPTH_MODEL, revision: DEPTH_REVISION },
    {
      "model_quantized.onnx": "Q8 (CPU)",
      "model.onnx": "FP32 (WebGPU)",
      "model_fp16.onnx": "FP16 (WebGPU)",
    },
    result.depth,
  );
  return result;
}
