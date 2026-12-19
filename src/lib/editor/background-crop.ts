import type { defaultCrop } from "./model.ts";

/** Visible fraction of a cover-fitted backdrop, in screen coordinates after mirroring. */
export function backgroundCrop(
  sourceAspect: number,
  frameAspect: number,
  crop: typeof defaultCrop,
) {
  const zoom = crop.backgroundZoom / 100;
  const width = Math.min(1, frameAspect / sourceAspect) / zoom;
  const height = Math.min(1, sourceAspect / frameAspect) / zoom;
  return {
    x: (1 - width) * (crop.backgroundX / 100),
    y: (1 - height) * (crop.backgroundY / 100),
    width,
    height,
  };
}
