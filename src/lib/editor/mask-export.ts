import { imageSizeOf } from "../decode-bitmap.ts";
import { CutoutError } from "../errors.ts";
import { createDisplayPreview, processingLimits } from "../files.ts";
import { canvas2d, editedMatte, encodeCanvas, matteBitmap, pngSize } from "./canvas.ts";
import type { RenderInput } from "./render.ts";

type Size = Readonly<{ width: number; height: number }>;

async function sourceSize(source: File, result: Size) {
  const header = await imageSizeOf(source);
  if (header?.width === result.width && header.height === result.height) return result;
  // HEIF ispe describes coded pixels. A clean aperture and quarter turn can
  // both change the dimensions. Use the same oriented decode as ingest.
  if (source.type === "image/jpeg" || source.type === "image/png") return header ?? result;
  const preview = await createDisplayPreview(source);
  preview.bitmap?.close();
  return preview.width && preview.height
    ? { width: preview.width, height: preview.height }
    : result;
}

export function maskSize(source: Size, result: Size, limits = processingLimits()) {
  const fits = ({ width, height }: Size) =>
    Math.max(width, height) <= limits.side && width * height <= limits.pixels;
  // Refuse an oversized restored matte before the brush or edge passes allocate a canvas.
  if (!fits(result))
    throw new CutoutError(
      "export",
      "This mask is too large for this device. Reprocess the image or export it on a larger device.",
    );
  // A saved result can come from a different device. Only restore source
  // dimensions if it was scaled uniformly (allow rounding to whole pixels).
  const scale = Math.min(result.width / source.width, result.height / source.height);
  const aligned =
    Math.abs(source.width * scale - result.width) <= 1 &&
    Math.abs(source.height * scale - result.height) <= 1;
  return fits(source) && aligned ? source : result;
}

/** Unframed alpha after brush and edge edits. White over black keeps fractional coverage. */
export async function encodeMask(
  { result, source, settings }: RenderInput,
  signal?: AbortSignal,
  acceptResize?: (message: string) => boolean,
) {
  signal?.throwIfAborted();
  const native = await pngSize(result);
  if (!native)
    throw new CutoutError(
      "export",
      "The cutout could not be measured. Reprocess the image and try again.",
    );
  const original = await sourceSize(source, native);
  const { width, height } = maskSize(original, native);
  signal?.throwIfAborted();
  if (width !== original.width || height !== original.height) {
    const percent =
      Math.round((1000 * Math.max(width, height)) / Math.max(original.width, original.height)) / 10;
    const message = `The original is ${original.width} × ${original.height} px. Download the processed mask at ${width} × ${height} px (${percent}% scale) to keep the cutout aligned within this device’s limits?`;
    if (!acceptResize?.(message)) return null;
  }
  const matte = await editedMatte(result, source, settings, { tight: false, signal });
  let bitmap = matte.bitmap;
  let canvas: HTMLCanvasElement | undefined;
  try {
    signal?.throwIfAborted();
    bitmap = (await matteBitmap(matte)).bitmap;
    const surface = canvas2d(width, height);
    canvas = surface.canvas;
    const ctx = surface.context;
    ctx.drawImage(bitmap, 0, 0, width, height);
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, width, height);
    signal?.throwIfAborted();
    return await encodeCanvas(canvas);
  } finally {
    // Uncapped matte bitmaps and fresh decodes both belong to this export.
    bitmap?.close();
    if (canvas) canvas.width = canvas.height = 0;
  }
}
