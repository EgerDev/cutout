/**
 * Every model the browser downloads at runtime, at the revision the code pins.
 * One list feeds the Models panel (models.ts), the /licenses page and
 * THIRD_PARTY_NOTICES.txt; scripts/third-party-notices.test.mjs fails when it
 * drifts from the ids and revisions in the code. Weights are never bundled.
 * A `withdrawn` entry stays listed for provenance, but nothing may fetch it.
 */
export type ModelGroup = "birefnet" | "swin2sr-x2" | "swin2sr-x4" | "depth";

export type ModelNotice = Readonly<{
  /** Hugging Face repository the weights are fetched from. */
  id: string;
  revision: string;
  group: ModelGroup;
  use: string;
  /** As declared by the publisher of `id`; "Not stated" when the repository declares none. */
  licence: string;
  /** The work `id` was converted from, and its licence. */
  upstream: string;
  note?: string;
  /**
   * Set when this version no longer downloads, prepares, mirrors or runs the model; the
   * text says why. The entry and its pin stay as the record of what earlier builds fetched.
   */
  withdrawn?: string;
}>;

/** Neither Xenova conversion declares a licence of its own (checked at both pins, 2026-11-27). */
const SWIN2SR_WITHDRAWN =
  "Not downloaded by this version: the converted weights at this revision state no licence of their own.";

export const MODEL_NOTICES: readonly ModelNotice[] = [
  {
    id: "studioludens/birefnet-lite-512",
    revision: "4a3c40c36c94093cc1e724d9ea428b8fa4b57dc7",
    group: "birefnet",
    use: "Background removal (loaded by Cutout's removal engine via Transformers.js)",
    licence: "MIT",
    upstream: "ZhengPeng7/BiRefNet_lite (MIT)",
  },
  {
    id: "imgly/isnet-general-onnx",
    revision: "440dea96dd4a3b06bbbf5abec3e26569dd7ec49f",
    group: "birefnet",
    use: "Background removal on low-memory devices without WebGPU",
    licence: "MIT",
    upstream: "ISNet general-use weights from xuebinqin/DIS (Apache License 2.0)",
    note: "The repository declares MIT; the ISNet weights it converts were published under the Apache License 2.0.",
  },
  {
    id: "Xenova/swin2SR-lightweight-x2-64",
    revision: "92a21aca5713f20faf9a87590cdfbdce2e34112c",
    group: "swin2sr-x2",
    use: "Enhance 2×",
    licence: "Not stated",
    upstream: "caidas/swin2SR-lightweight-x2-64 (Apache License 2.0), Swin2SR by mv-lab",
    withdrawn: SWIN2SR_WITHDRAWN,
  },
  {
    id: "Xenova/swin2SR-compressed-sr-x4-48",
    revision: "7d3f2242026e00cbd998056c2a11e200fce198a7",
    group: "swin2sr-x4",
    use: "Enhance 4×",
    licence: "Not stated",
    upstream: "caidas/swin2SR-compressed-sr-x4-48 (Apache License 2.0), Swin2SR by mv-lab",
    withdrawn: SWIN2SR_WITHDRAWN,
  },
  {
    id: "onnx-community/depth-anything-v2-small",
    revision: "4472b7362082ad9968fee890ca0f1e5aca36b93d",
    group: "depth",
    use: "Depth-aware background blur",
    licence: "Apache License 2.0",
    upstream: "depth-anything/Depth-Anything-V2-Small (Apache License 2.0)",
  },
];

export const modelUrl = (id: string) => `https://huggingface.co/${id}`;

/** Whether this version may fetch `id` (a listed, not withdrawn repository). */
export const offersModel = (id: string) =>
  MODEL_NOTICES.some((model) => model.id === id && !model.withdrawn);

/** Whether this version may fetch every model of `group`. */
export const offersGroup = (group: ModelGroup) => {
  const models = MODEL_NOTICES.filter((model) => model.group === group);
  return models.length > 0 && models.every((model) => !model.withdrawn);
};

/** Enhance needs both Swin2SR conversions; while either is withdrawn it is not offered. */
export const ENHANCE_OFFERED = offersGroup("swin2sr-x2") && offersGroup("swin2sr-x4");

/** Shown when something still asks for Enhance while its models are withdrawn. */
export const ENHANCE_WITHDRAWN_MESSAGE =
  "Enhance isn’t available in this version: the licence of its upscaling models hasn’t been confirmed.";
