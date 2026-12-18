import { imageSizeOf } from "../decode-bitmap.ts";
import { PROCESS_PIXEL_BUDGET, PROCESS_SIDE_LIMIT } from "../limits.ts";
import { canvas2d, editedMatte, encodeCanvas, matteBitmap } from "./canvas.ts";
import type { RenderInput } from "./render.ts";

/** Unframed alpha after brush and edge edits. White over black keeps fractional coverage. */
export async function encodeMask({ result, source, settings }: RenderInput, signal?: AbortSignal) {
  const size = await imageSizeOf(source);
  const matte = await editedMatte(result, source, settings, { tight: false, signal });
  let bitmap = matte.bitmap;
  let canvas: HTMLCanvasElement | undefined;
  try {
    signal?.throwIfAborted();
    bitmap = (await matteBitmap(matte)).bitmap;
    const { width, height } = size ?? matte;
    if (width * height > PROCESS_PIXEL_BUDGET || Math.max(width, height) > PROCESS_SIDE_LIMIT)
      throw new Error("Source exceeds the mask canvas limit.");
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
