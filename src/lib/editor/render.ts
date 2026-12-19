import { outlinePixels, stickerFrame } from "./outline.ts";
import { paintWatermark } from "./watermark.ts";
import { backgroundBitmap, canvas2d, editedMatte, matteBitmap, sourceBitmap } from "./canvas.ts";
import { inspectFill, type InspectMode } from "./inspect.ts";
import { applyColorMatch, meanOpaque, suggestMatch } from "./match-color.ts";
import {
  offsetOriginalPlacement,
  placement,
  trimCanvas,
  type EditSettings,
  type Rect,
} from "./model.ts";
import { backgroundCrop } from "./background-crop.ts";
import { retainPreview } from "./resources.ts";
import { applyTone, hasTone } from "./subject-tone.ts";
import { paintShadow } from "./shadow.ts";
import { gradientCss, previewBackground } from "../formats.ts";

export type RenderMode = "composite" | InspectMode;
export type RenderInput = Readonly<{ result: Blob; source: File; settings: EditSettings }>;

const backgroundBlobs = new Map<string, Promise<Blob>>();

// Live previews re-run this path on every slider tick; without the cache a
// background image without a stored blob would be re-fetched each time.
function fetchBackgroundBlob(url: string): Promise<Blob> {
  let pending = backgroundBlobs.get(url);
  if (!pending) {
    pending = fetch(url).then((response) => {
      if (!response.ok) throw new Error("Background image is unavailable. Choose it again.");
      return response.blob();
    });
    backgroundBlobs.set(url, pending);
    pending.catch(() => {
      if (backgroundBlobs.get(url) === pending) backgroundBlobs.delete(url);
    });
    if (backgroundBlobs.size > 8) {
      const oldest = backgroundBlobs.keys().next().value;
      if (oldest !== undefined) backgroundBlobs.delete(oldest);
    }
  }
  return pending;
}

export async function renderCanvas(
  input: RenderInput,
  options: Readonly<{
    maxSide?: number;
    matteMaxSide?: number;
    mode?: RenderMode;
    /** Full output pixels drawn per fraction of the uncropped matte, before rotation. */
    onPlacement?: (width: number, height: number) => void;
    signal?: AbortSignal;
  }> = {},
) {
  const { settings: s, source, result } = input;
  const mode = options.mode ?? "composite";
  options.signal?.throwIfAborted();
  const matte = await editedMatte(result, source, s, {
    tight: s.preset !== "original" || s.shadow || s.positionX !== 50 || s.positionY !== 50,
    maxSide: options.matteMaxSide,
    signal: options.signal,
  });
  const releaseMatte = options.matteMaxSide ? retainPreview(matte.bitmap) : () => {};
  let canvas: HTMLCanvasElement | undefined;
  let bitmap: ImageBitmap | undefined;
  let ownsBitmap = true;
  let matched: HTMLCanvasElement | undefined;
  try {
    // A capped preview or sheet matte is smaller than the source; geometry is in source pixels.
    const scale = 1 / matte.ratio;
    options.signal?.throwIfAborted();
    const out = outputSize(matte, s, scale);
    const ratio = Math.min(
      1,
      (options.maxSide ?? Math.max(out.width, out.height)) / Math.max(out.width, out.height),
    );
    const surface = canvas2d(out.width * ratio, out.height * ratio);
    canvas = surface.canvas;
    const ctx = surface.context;
    const w = canvas.width,
      h = canvas.height;
    const bounds =
      s.preset === "original"
        ? { x: 0, y: 0, width: matte.width, height: matte.height }
        : matte.bounds;
    const rawPlaced = placement(scaleBox(bounds, scale), w, h, s);
    const placed =
      s.preset === "original" && !matte.empty && (s.positionX !== 50 || s.positionY !== 50)
        ? offsetOriginalPlacement(
            rawPlaced,
            { width: matte.width, height: matte.height },
            matte.bounds,
            w,
            h,
            s,
          )
        : rawPlaced;
    const padding = s.preset === "original" || s.preset === "trim" ? 0 : s.padding;
    const frame = s.sticker ? stickerFrame(placed, w, h, s, ratio, padding) : null;
    const dest = frame?.box ?? placed;
    options.onPlacement?.(
      (dest.width / w) * out.width * (matte.width / Math.max(1, bounds.width)),
      (dest.height / h) * out.height * (matte.height / Math.max(1, bounds.height)),
    );
    await paintPlate(
      ctx,
      w,
      h,
      s,
      source,
      mode,
      out.width,
      Boolean(options.matteMaxSide),
      options.signal,
    );
    options.signal?.throwIfAborted();
    const shared = await matteBitmap(matte);
    bitmap = shared.bitmap;
    ownsBitmap = shared.owned;
    if (mode !== "overlay") matched = adjustSubject(bitmap, ctx, w, h, s, mode) ?? undefined;
    const drawSource = matched ?? bitmap;
    const bw = drawSource.width / matte.width,
      bh = drawSource.height / matte.height;
    if (
      !matte.empty &&
      s.shadow &&
      (mode === "composite" || mode === "checker" || mode === "white" || mode === "black")
    ) {
      paintShadow(ctx, subjectFoot(matte, dest, s), h, s, drawSource, {
        x: matte.bounds.x * bw,
        y: matte.bounds.y * bh,
        width: matte.bounds.width * bw,
        height: matte.bounds.height * bh,
      });
    }
    ctx.imageSmoothingQuality = "high";
    if (frame && mode !== "mask" && mode !== "edge" && mode !== "overlay") {
      const layer = canvas2d(w, h);
      try {
        layer.context.imageSmoothingQuality = "high";
        drawSubject(layer.context, drawSource, bounds, dest, s, bw, bh);
        const pixels = layer.context.getImageData(0, 0, w, h);
        outlinePixels(pixels, frame.radius, s.stickerColor);
        layer.context.putImageData(pixels, 0, 0);
        ctx.drawImage(layer.canvas, 0, 0);
      } finally {
        layer.canvas.width = layer.canvas.height = 0;
      }
    }
    if (mode === "overlay") {
      const overlay = canvas2d(w, h);
      drawSubject(overlay.context, drawSource, bounds, dest, s, bw, bh);
      paintOverlay(overlay.context, w, h);
      ctx.drawImage(overlay.canvas, 0, 0);
      overlay.canvas.width = 0;
      overlay.canvas.height = 0;
    } else drawSubject(ctx, drawSource, bounds, dest, s, bw, bh);
    if (mode === "composite" && s.watermarkPng) await paintWatermark(ctx, s);
    if (mode === "mask") paintMask(ctx, w, h);
    if (mode === "edge") paintEdgeBand(ctx, w, h);
    options.signal?.throwIfAborted();
    return canvas;
  } catch (error) {
    if (canvas) canvas.width = canvas.height = 0;
    throw error;
  } finally {
    if (ownsBitmap) bitmap?.close();
    releaseMatte();
    if (!options.matteMaxSide) matte.bitmap?.close();
    if (matched) {
      matched.width = 0;
      matched.height = 0;
    }
  }
}

function scaleBox(box: Rect, scale: number): Rect {
  if (scale === 1) return box;
  return {
    x: box.x * scale,
    y: box.y * scale,
    width: box.width * scale,
    height: box.height * scale,
  };
}

/**
 * Full-resolution output size. `scale` maps matte pixels to source pixels. Trim crops to
 * the subject plus padding; explicit export dimensions win over that crop and the
 * renderer contains the crop in them.
 */
export function outputSize(
  matte: Readonly<{ bounds: Rect; width: number; height: number }>,
  s: EditSettings,
  scale = 1,
) {
  const natural =
    s.preset === "trim"
      ? trimCanvas(scaleBox(matte.bounds, scale), s)
      : { width: matte.width * scale, height: matte.height * scale };
  return {
    width: s.exportWidth ?? Math.max(1, Math.round(natural.width)),
    height: s.exportHeight ?? Math.max(1, Math.round(natural.height)),
  };
}

/**
 * The edited subject's bounds at full resolution, as the export sees them; the size controls
 * derive the trim preset's exact output from it. It runs the export's matte pipeline, so
 * callers debounce it and key it on the matte edits only.
 */
export async function subjectBounds(input: RenderInput, signal?: AbortSignal): Promise<Rect> {
  const matte = await editedMatte(input.result, input.source, input.settings, {
    tight: true,
    signal,
  });
  try {
    return matte.bounds;
  } finally {
    matte.bitmap?.close();
  }
}

function subjectFoot(
  matte: {
    bounds: { x: number; y: number; width: number; height: number };
    width: number;
    height: number;
  },
  dest: { x: number; y: number; width: number; height: number },
  s: EditSettings,
) {
  if (s.preset !== "original") return dest;
  const offsetX = s.flipX ? matte.width - matte.bounds.x - matte.bounds.width : matte.bounds.x;
  const width = (matte.bounds.width / matte.width) * dest.width;
  const height = (matte.bounds.height / matte.height) * dest.height;
  if (!s.rotate) {
    return {
      x: dest.x + (offsetX / matte.width) * dest.width,
      y: dest.y + (matte.bounds.y / matte.height) * dest.height,
      width,
      height,
    };
  }
  const relX = ((offsetX + matte.bounds.width / 2) / matte.width - 0.5) * dest.width;
  const relY = ((matte.bounds.y + matte.bounds.height / 2) / matte.height - 0.5) * dest.height;
  const rad = (s.rotate * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = dest.x + dest.width / 2 + (relX * cos - relY * sin);
  const cy = dest.y + dest.height / 2 + (relX * sin + relY * cos);
  return { x: cx - width / 2, y: cy - height / 2, width, height };
}

function drawSubject(
  ctx: CanvasRenderingContext2D,
  bitmap: CanvasImageSource & { width: number; height: number },
  bounds: { x: number; y: number; width: number; height: number },
  dest: { x: number; y: number; width: number; height: number },
  s: EditSettings,
  bw: number,
  bh: number,
) {
  ctx.save();
  ctx.translate(dest.x + dest.width / 2, dest.y + dest.height / 2);
  ctx.rotate((s.rotate * Math.PI) / 180);
  ctx.scale(s.flipX ? -1 : 1, 1);
  ctx.drawImage(
    bitmap,
    bounds.x * bw,
    bounds.y * bh,
    bounds.width * bw,
    bounds.height * bh,
    -dest.width / 2,
    -dest.height / 2,
    dest.width,
    dest.height,
  );
  ctx.restore();
}

async function paintPlate(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: EditSettings,
  source: File,
  mode: RenderMode,
  outputWidth: number,
  capped: boolean,
  signal?: AbortSignal,
) {
  // Both mask views read the subject's own alpha, so they start from a transparent plate.
  if (mode === "mask" || mode === "edge") return;
  const fill = inspectFill(mode);
  if (mode === "checker") {
    paintChecker(ctx, w, h);
    return;
  }
  if (mode === "overlay") {
    const { bitmap, release } = await sourceBitmap(source, w, h);
    try {
      const scale = Math.max(w / bitmap.width, h / bitmap.height);
      ctx.drawImage(
        bitmap,
        (w - bitmap.width * scale) / 2,
        (h - bitmap.height * scale) / 2,
        bitmap.width * scale,
        bitmap.height * scale,
      );
    } finally {
      release();
    }
    return;
  }
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  await paintBackground(ctx, w, h, s, source, outputWidth, capped, signal);
}

function paintChecker(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const cell = 16;
  for (let y = 0; y < h; y += cell)
    for (let x = 0; x < w; x += cell) {
      ctx.fillStyle = ((x / cell) | 0) % 2 === ((y / cell) | 0) % 2 ? "#e7e3d8" : "#f6f3eb";
      ctx.fillRect(x, y, cell, cell);
    }
}

/**
 * White subject that keeps its alpha. Every stage path (WebGPU, WebGL, 2D and the CSS
 * mask-image fallback) turns that alpha into the grey ramp, so the layer must stay
 * transparent where the subject is.
 */
function paintMask(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function paintOverlay(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = "rgba(200, 32, 32, 0.45)";
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Opaque view of the transparent subject layer: partly transparent pixels white, the rest black. */
function paintEdgeBand(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const image = ctx.getImageData(0, 0, w, h);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] ?? 0;
    if (a > 8 && a < 247) {
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = 255;
    } else {
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

function adjustSubject(
  bitmap: ImageBitmap,
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: EditSettings,
  mode: RenderMode,
) {
  if (mode === "mask" || mode === "edge") return null;
  const match =
    mode === "composite" &&
    s.matchBackground &&
    s.matchStrength > 0 &&
    s.background.type !== "transparent" &&
    !(s.background.type === "image" && s.background.url === null);
  const tone = hasTone(s);
  if (!match && !tone) return null;
  const { canvas, context } = canvas2d(bitmap.width, bitmap.height);
  try {
    context.drawImage(bitmap, 0, 0);
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    if (match) {
      // Sample the entire plate so a sky in the top corner doesn't dominate the match.
      const sample = canvas2d(Math.min(32, w), Math.min(32, h));
      try {
        sample.context.drawImage(ctx.canvas, 0, 0, sample.canvas.width, sample.canvas.height);
        const plate = sample.context.getImageData(0, 0, sample.canvas.width, sample.canvas.height);
        applyColorMatch(
          image.data,
          suggestMatch(meanOpaque(image.data), meanOpaque(plate.data)),
          s.matchStrength,
        );
      } finally {
        sample.canvas.width = sample.canvas.height = 0;
      }
    }
    if (tone) applyTone(image.data, s);
    context.putImageData(image, 0, 0);
    return canvas;
  } catch (error) {
    canvas.width = canvas.height = 0;
    throw error;
  }
}

async function paintBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: EditSettings,
  source: File,
  outputWidth: number,
  capped: boolean,
  signal?: AbortSignal,
) {
  const bg = previewBackground(s.background, s.exportFormat);
  if (s.exportFormat === "jpeg") {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
  }
  if (bg.type === "color") {
    ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  if (bg.type === "gradient") {
    ctx.fillStyle = canvasGradient(ctx, w, h, bg);
    ctx.fillRect(0, 0, w, h);
    return;
  }
  if (bg.type !== "image" && bg.type !== "blur") return;
  let blob: Blob | null = null;
  if (bg.type === "image") {
    blob = s.backgroundBlob ?? (await fetchBackgroundBlob(bg.url));
    if (!blob) throw new Error("Background image is unavailable. Choose it again.");
  }
  // Panning uses the same bounded preview bitmap at every zoom. A full export
  // can need more source pixels than its output dimensions suggest.
  const resolution = capped ? 1 : s.backgroundZoom / 100;
  const { bitmap, release } = blob
    ? await backgroundBitmap(blob, w * resolution, h * resolution)
    : await sourceBitmap(source, w, h);
  try {
    if (bg.type === "image") {
      const crop = backgroundCrop(bitmap.width / bitmap.height, w / h, s);
      ctx.save();
      if (s.backgroundMirror) {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      const left = s.backgroundMirror ? 1 - crop.width - crop.x : crop.x;
      ctx.drawImage(
        bitmap,
        Math.max(0, left) * bitmap.width,
        crop.y * bitmap.height,
        crop.width * bitmap.width,
        crop.height * bitmap.height,
        0,
        0,
        w,
        h,
      );
      ctx.restore();
      return;
    }
    const scale = Math.max(w / bitmap.width, h / bitmap.height) * 1.16;
    const x = (w - bitmap.width * scale) / 2,
      y = (h - bitmap.height * scale) / 2,
      bw = bitmap.width * scale,
      bh = bitmap.height * scale;
    // Blur amount is in pixels of the full-size output; smaller renders scale it down so
    // the preview, sheets and download look the same at the same displayed size.
    const radius = (s.blurAmount * w) / Math.max(1, outputWidth);
    if (
      s.blurDepth &&
      (await paintDepthBlur(ctx, w, h, source, bitmap, radius, x, y, bw, bh, signal))
    )
      return;
    drawBlurred(ctx, bitmap, radius, x, y, bw, bh);
  } finally {
    release();
  }
}

function drawBlurred(
  ctx: CanvasRenderingContext2D,
  bitmap: ImageBitmap,
  radius: number,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  if (radius <= 0) {
    ctx.drawImage(bitmap, x, y, width, height);
    return;
  }
  ctx.save();
  try {
    if (Reflect.has(ctx, "filter")) {
      ctx.filter = `blur(${radius}px)`;
      ctx.drawImage(bitmap, x, y, width, height);
      return;
    }
    // WebKit can sample just the centre texel on a large reduction, even at "high" quality.
    // Halve the visible region in steps so each bilinear sample combines neighbouring pixels.
    const step = Math.max(1, radius * 2);
    const targetW = Math.max(1, Math.round(ctx.canvas.width / step));
    const targetH = Math.max(1, Math.round(ctx.canvas.height / step));
    let sx = (-x * bitmap.width) / width,
      sy = (-y * bitmap.height) / height;
    let sw = (ctx.canvas.width * bitmap.width) / width,
      sh = (ctx.canvas.height * bitmap.height) / height;
    let layer: HTMLCanvasElement | undefined;
    try {
      do {
        const next = canvas2d(
          Math.max(targetW, Math.ceil(sw / 2)),
          Math.max(targetH, Math.ceil(sh / 2)),
        );
        const previous = layer;
        layer = next.canvas;
        try {
          next.context.imageSmoothingQuality = "low";
          next.context.drawImage(
            previous ?? bitmap,
            sx,
            sy,
            sw,
            sh,
            0,
            0,
            layer.width,
            layer.height,
          );
        } finally {
          if (previous) previous.width = previous.height = 0;
        }
        sx = sy = 0;
        sw = layer.width;
        sh = layer.height;
      } while (sw > targetW || sh > targetH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "low";
      ctx.drawImage(layer, 0, 0, ctx.canvas.width, ctx.canvas.height);
    } finally {
      if (layer) layer.width = layer.height = 0;
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Blur by distance: three blur strengths of the original, mixed per pixel by
 * the depth map so nearby ground and walls stay more legible than the far
 * background. Falls back to the plain blur when the model is unavailable.
 */
async function paintDepthBlur(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  source: File,
  bitmap: ImageBitmap,
  radius: number,
  x: number,
  y: number,
  bw: number,
  bh: number,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  let depth;
  try {
    const { depthOf } = await import("./depth.ts");
    depth = await depthOf(source, undefined, signal);
  } catch {
    // Abort must not fall through to the plain blur; a live model failure still does.
    signal?.throwIfAborted();
    return false;
  }
  signal?.throwIfAborted();
  const layer = (blur: number) => {
    const { canvas, context } = canvas2d(w, h);
    try {
      drawBlurred(context, bitmap, Math.max(0.3, blur), x, y, bw, bh);
      return context.getImageData(0, 0, w, h).data;
    } finally {
      canvas.width = canvas.height = 0;
    }
  };
  const { blendByDepth } = await import("./depth.ts");
  const out = ctx.createImageData(w, h);
  blendByDepth(out.data, layer(radius * 0.25), layer(radius * 0.6), layer(radius), w, h, depth);
  signal?.throwIfAborted();
  ctx.putImageData(out, 0, 0);
  return true;
}

/**
 * Canvas equivalent of `linear-gradient(angle, from, to)`: 0deg points up and
 * angles turn clockwise, and the line spans the corners like CSS does.
 */
export function canvasGradient(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bg: { from: string; to: string; angle: number },
) {
  const rad = ((bg.angle % 360) * Math.PI) / 180;
  const dx = Math.sin(rad),
    dy = -Math.cos(rad);
  const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
  const cx = w / 2,
    cy = h / 2;
  const gradient = ctx.createLinearGradient(
    cx - dx * half,
    cy - dy * half,
    cx + dx * half,
    cy + dy * half,
  );
  gradient.addColorStop(0, bg.from);
  gradient.addColorStop(1, bg.to);
  return gradient;
}
export { gradientCss };
