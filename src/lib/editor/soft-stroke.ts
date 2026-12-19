/** Canvas-pixel point. */
type Px = Readonly<{ x: number; y: number }>;
export type PixelRect = Readonly<{ x: number; y: number; width: number; height: number }>;
export type SmartGuide = Readonly<{
  data: Uint8ClampedArray;
  width: number;
  height: number;
  tolerance?: number;
}>;

/** Coverage 0..1 at distance `d` from the stroke's spine: solid to `inner`, smooth to 0 at `radius`. */
export function falloff(d: number, inner: number, radius: number): number {
  if (d <= inner) return 1;
  if (d >= radius) return 0;
  const t = (radius - d) / Math.max(1e-6, radius - inner);
  return t * t * (3 - 2 * t);
}

/** Perceptually weighted Redmean RGB distance, scaled to 0..255. */
function colorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  const wr = 2 + rMean / 256;
  const wb = 2 + (255 - rMean) / 256;
  return Math.sqrt((wr * dr * dr + 4 * dg * dg + wb * db * db) / 9);
}

/** Local 3x3 average RGB around a point on the source plate for edge-aware brushing. */
function sampleRgb(guide: SmartGuide, p: Px, step = 1): readonly [number, number, number] {
  const { data, width, height } = guide;
  const cx = Math.max(0, Math.min(width - 1, Math.round(p.x)));
  const cy = Math.max(0, Math.min(height - 1, Math.round(p.y)));
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let dy = -step; dy <= step; dy += step) {
    const ny = cy + dy;
    if (ny < 0 || ny >= height) continue;
    for (let dx = -step; dx <= step; dx += step) {
      const nx = cx + dx;
      if (nx < 0 || nx >= width) continue;
      const o = (ny * width + nx) * 4;
      r += data[o] ?? 0;
      g += data[o + 1] ?? 0;
      b += data[o + 2] ?? 0;
      n += 1;
    }
  }
  return n ? [r / n, g / n, b / n] : [0, 0, 0];
}

/**
 * A soft stroke's coverage over part of the canvas (0..255 per pixel). Each pixel
 * keeps the strongest coverage of any segment, so where segments overlap the
 * stroke never builds up past its edge profile, however slowly it was drawn.
 */
export class StrokeMask {
  readonly data: Uint8ClampedArray;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly radius: number;
  readonly inner: number;
  constructor(
    left: number,
    top: number,
    width: number,
    height: number,
    radius: number,
    inner: number,
  ) {
    this.left = left;
    this.top = top;
    this.width = width;
    this.height = height;
    this.radius = radius;
    this.inner = inner;
    this.data = new Uint8ClampedArray(Math.max(0, width * height));
  }

  /** Adds the segment a→b (a dab when a = b); returns the canvas area it changed. */
  add(a: Px, b: Px, guide?: SmartGuide): PixelRect | null {
    const { radius, inner, left, top, width, height, data } = this;
    const x0 = Math.max(left, Math.floor(Math.min(a.x, b.x) - radius)),
      y0 = Math.max(top, Math.floor(Math.min(a.y, b.y) - radius)),
      x1 = Math.min(left + width, Math.ceil(Math.max(a.x, b.x) + radius)),
      y1 = Math.min(top + height, Math.ceil(Math.max(a.y, b.y) + radius));
    if (x1 <= x0 || y1 <= y0) return null;
    const dx = b.x - a.x,
      dy = b.y - a.y,
      length2 = dx * dx + dy * dy,
      invLength2 = length2 > 0 ? 1 / length2 : 0,
      radius2 = radius * radius,
      inner2 = inner * inner,
      invBand = 1 / Math.max(1e-6, radius - inner);

    if (guide && guide.width > 0 && guide.height > 0) {
      const sampleStep = Math.max(1, Math.min(3, Math.round(radius * 0.08)));
      const [ar, ag, ab] = sampleRgb(guide, a, sampleStep);
      const [br, bg, bb] = length2 > 0 ? sampleRgb(guide, b, sampleStep) : [ar, ag, ab];
      const tol = guide.tolerance ?? 36;
      const low = tol * 0.45;
      const high = tol * 1.55;
      const invColorBand = 1 / Math.max(1e-6, high - low);
      const pinRadius = Math.max(1, radius * 0.16);
      const gData = guide.data;
      const gWidth = guide.width;
      const gHeight = guide.height;
      for (let y = y0; y < y1; y += 1) {
        const py = y + 0.5;
        const gy = Math.max(0, Math.min(gHeight - 1, y));
        const gRow = gy * gWidth;
        const mRow = (y - top) * width - left;
        for (let x = x0; x < x1; x += 1) {
          const px = x + 0.5;
          let t = invLength2 ? ((px - a.x) * dx + (py - a.y) * dy) * invLength2 : 0;
          if (t < 0) t = 0;
          else if (t > 1) t = 1;
          const rx = px - (a.x + t * dx);
          const ry = py - (a.y + t * dy);
          const d2 = rx * rx + ry * ry;
          if (d2 >= radius2) continue;
          const d = Math.sqrt(d2);
          let spatial = 1;
          if (d2 > inner2) {
            const u = (radius - d) * invBand;
            spatial = u * u * (3 - 2 * u);
          }
          const gx = Math.max(0, Math.min(gWidth - 1, x));
          const go = (gRow + gx) * 4;
          const tr = ar + (br - ar) * t;
          const tg = ag + (bg - ag) * t;
          const tb = ab + (bb - ab) * t;
          const cd = colorDistance(
            gData[go] ?? 0,
            gData[go + 1] ?? 0,
            gData[go + 2] ?? 0,
            tr,
            tg,
            tb,
          );
          let colorWeight: number;
          if (cd <= low) colorWeight = 1;
          else if (cd >= high) colorWeight = 0;
          else {
            const u = (high - cd) * invColorBand;
            colorWeight = u * u * (3 - 2 * u);
          }
          if (d < pinRadius) {
            const pin = 1 - d / pinRadius;
            if (pin > colorWeight) colorWeight = pin;
          }
          const value = spatial * colorWeight * 255;
          const i = mRow + x;
          if (value > (data[i] ?? 0)) data[i] = value;
        }
      }
      return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    }

    for (let y = y0; y < y1; y += 1) {
      const py = y + 0.5;
      const mRow = (y - top) * width - left;
      for (let x = x0; x < x1; x += 1) {
        const px = x + 0.5;
        let t = invLength2 ? ((px - a.x) * dx + (py - a.y) * dy) * invLength2 : 0;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const rx = px - (a.x + t * dx);
        const ry = py - (a.y + t * dy);
        const d2 = rx * rx + ry * ry;
        if (d2 >= radius2) continue;
        let spatial = 1;
        if (d2 > inner2) {
          const u = (radius - Math.sqrt(d2)) * invBand;
          spatial = u * u * (3 - 2 * u);
        }
        const value = spatial * 255;
        const i = mRow + x;
        if (value > (data[i] ?? 0)) data[i] = value;
      }
    }
    return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  }

  /** Every segment of a stroke given in canvas pixels. */
  addAll(points: readonly Px[], guide?: SmartGuide) {
    const first = points[0];
    if (!first) return;
    if (points.length === 1) this.add(first, first, guide);
    for (let i = 1; i < points.length; i += 1) this.add(points[i - 1]!, points[i]!, guide);
  }

  /** A mask just big enough for these canvas-pixel points, clipped to the canvas. */
  static around(
    points: readonly Px[],
    radius: number,
    inner: number,
    canvasWidth: number,
    canvasHeight: number,
  ): StrokeMask {
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (const p of points) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    const left = Math.max(0, Math.floor(minX - radius)),
      top = Math.max(0, Math.floor(minY - radius)),
      right = Math.min(canvasWidth, Math.ceil(maxX + radius)),
      bottom = Math.min(canvasHeight, Math.ceil(maxY + radius));
    return new StrokeMask(
      left,
      top,
      Math.max(0, right - left),
      Math.max(0, bottom - top),
      radius,
      inner,
    );
  }
}

type Scratch = {
  layer: HTMLCanvasElement;
  layerCtx: CanvasRenderingContext2D;
  alpha: HTMLCanvasElement;
  alphaCtx: CanvasRenderingContext2D;
};

let scratch: Scratch | null = null;

function ensureScratch(width: number, height: number): Scratch | null {
  if (!scratch) {
    const layer = document.createElement("canvas");
    const alpha = document.createElement("canvas");
    layer.width = alpha.width = width;
    layer.height = alpha.height = height;
    const layerCtx = layer.getContext("2d");
    const alphaCtx = alpha.getContext("2d");
    if (!layerCtx || !alphaCtx) {
      layer.width = layer.height = alpha.width = alpha.height = 0;
      return null;
    }
    scratch = { layer, layerCtx, alpha, alphaCtx };
    return scratch;
  }
  if (scratch.layer.width < width || scratch.layer.height < height) {
    const nextW = Math.max(scratch.layer.width, width);
    const nextH = Math.max(scratch.layer.height, height);
    scratch.layer.width = scratch.alpha.width = nextW;
    scratch.layer.height = scratch.alpha.height = nextH;
  }
  return scratch;
}

/** Releases cached stroke scratch canvases when brush editing or replay ends. */
export function releaseStrokeScratch() {
  if (!scratch) return;
  scratch.layer.width = scratch.layer.height = 0;
  scratch.alpha.width = scratch.alpha.height = 0;
  scratch = null;
}

/**
 * Applies `rect` of the mask to the canvas: erase cuts the matte by the mask,
 * restore paints `source` (the original, canvas-sized) back through it.
 * `opacity` caps the whole stroke without letting overlaps add up.
 */
export function compositeMask(
  ctx: CanvasRenderingContext2D,
  mask: StrokeMask,
  rect: PixelRect,
  mode: "erase" | "restore",
  source: CanvasImageSource,
  opacity = 1,
) {
  const { x, y, width, height } = rect;
  if (width <= 0 || height <= 0) return;
  const pool = ensureScratch(width, height);
  if (!pool) return;
  const { layer, layerCtx, alpha, alphaCtx } = pool;
  const image = new ImageData(width, height);
  const out = image.data;
  const mData = mask.data;
  const mWidth = mask.width;
  const offsetX = x - mask.left;
  const offsetY = y - mask.top;
  for (let row = 0; row < height; row += 1) {
    const srcRow = (offsetY + row) * mWidth + offsetX;
    const dstRow = row * width;
    for (let col = 0; col < width; col += 1) {
      out[(dstRow + col) * 4 + 3] = (mData[srcRow + col] ?? 0) * opacity;
    }
  }
  ctx.save();
  layerCtx.globalCompositeOperation = "source-over";
  layerCtx.clearRect(0, 0, width, height);
  if (mode === "erase") {
    layerCtx.putImageData(image, 0, 0);
    ctx.globalCompositeOperation = "destination-out";
  } else {
    alphaCtx.clearRect(0, 0, width, height);
    alphaCtx.putImageData(image, 0, 0);
    layerCtx.drawImage(source, x, y, width, height, 0, 0, width, height);
    layerCtx.globalCompositeOperation = "destination-in";
    layerCtx.drawImage(alpha, 0, 0, width, height, 0, 0, width, height);
    layerCtx.globalCompositeOperation = "source-over";
    ctx.globalCompositeOperation = "source-over";
  }
  ctx.drawImage(layer, 0, 0, width, height, x, y, width, height);
  ctx.restore();
}
