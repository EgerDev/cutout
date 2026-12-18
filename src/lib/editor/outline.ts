import type { Rect } from "./model.ts";
import type { Decorations } from "./decoration-settings.ts";

/** Fit the extra border inside the chosen output, scaling both distances on tiny canvases. */
export function stickerFrame(
  box: Rect,
  w: number,
  h: number,
  settings: Decorations,
  ratio: number,
  padding = 0,
) {
  // Reserve the stroke inside the padded frame. Shrinking relative to the
  // entire canvas would spend part of the requested margin on the outline.
  const side = Math.min(w, h) * (1 - (2 * padding) / 100);
  const space = settings.stickerWidth + settings.stickerPadding;
  const unit = Math.min(ratio, (side * 0.4) / space);
  const scale = 1 - (2 * space * unit) / side;
  return {
    radius: settings.stickerWidth * unit,
    box: {
      x: (box.x - w / 2) * scale + w / 2,
      y: (box.y - h / 2) * scale + h / 2,
      width: box.width * scale,
      height: box.height * scale,
    },
  };
}

/** Replace a subject layer with its outside stroke. Use the red channel as scratch
 * space for horizontal distances (stroke radius is at most 80 output pixels). */
export function outlinePixels(
  { data, width, height }: Pick<ImageData, "data" | "width" | "height">,
  radius: number,
  hex: string,
) {
  const rgb = parseInt(hex.slice(1), 16);
  for (let y = 0; y < height; y++) {
    const start = y * width * 4;
    let d = 255;
    for (let i = start; i < start + width * 4; i += 4) {
      d = data[i + 3] > 8 ? 0 : d + 1;
      data[i] = d;
    }
    d = 255;
    for (let i = start + (width - 1) * 4; i >= start; i -= 4) {
      d = Math.min(d + 1, data[i]);
      data[i] = d;
    }
  }

  // Each row contributes dx² + (y-row)². Keep only the parabolas that are
  // nearest somewhere in this column. Each is pushed and popped at most once.
  const rows = new Int32Array(height),
    costs = new Int32Array(height),
    starts = new Float64Array(height);
  for (let x = 0; x < width; x++) {
    let last = -1;
    for (let y = 0; y < height; y++) {
      const dx = data[(y * width + x) * 4];
      if (dx > radius + 0.5) continue;
      const cost = dx * dx;
      let start = -Infinity;
      while (last >= 0) {
        const row = rows[last];
        start = (y + row) / 2 + (cost - costs[last]) / (2 * (y - row));
        if (start > starts[last]) break;
        last--;
      }
      last++;
      rows[last] = y;
      costs[last] = cost;
      starts[last] = last === 0 ? -Infinity : start;
    }
    let index = 0;
    for (let y = 0; y < height; y++) {
      const i = (y * width + x) * 4;
      while (index < last && starts[index + 1] <= y) index++;
      if (last < 0 || data[i + 3] > 8) {
        data[i + 3] = 0;
        continue;
      }
      const distance = Math.sqrt(costs[index] + (y - rows[index]) ** 2);
      data[i] = rgb >> 16;
      data[i + 1] = (rgb >> 8) & 255;
      data[i + 2] = rgb & 255;
      data[i + 3] = 255 * (radius + 0.5 - distance);
    }
  }
}
