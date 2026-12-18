import { imageSizeOf } from "../decode-bitmap.ts";
import { sniffImage } from "../formats.ts";
import { canvas2d } from "./canvas.ts";
import { validLogo, type Decorations } from "./decoration-settings.ts";

export async function prepareLogo(file: File) {
  const kind = sniffImage(new Uint8Array(await file.slice(0, 32).arrayBuffer()));
  if (!kind || kind === "tiff" || file.size > 5 * 1024 * 1024)
    throw new Error("Choose a PNG, JPEG or WebP up to 5 MB.");
  const size = await imageSizeOf(file);
  if (!size || Math.max(size.width, size.height) > 4096)
    throw new Error("Choose a logo up to 4096 pixels on each side.");
  const bitmap = await createImageBitmap(file);
  try {
    if (Math.max(bitmap.width, bitmap.height) > 4096) throw new Error("Logo is too large.");
    for (let side = 512; side >= 128; side /= 2) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const { canvas, context } = canvas2d(bitmap.width * scale, bitmap.height * scale);
      try {
        context.imageSmoothingQuality = "high";
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const png = canvas.toDataURL("image/png");
        if (validLogo(png)) return png;
      } finally {
        canvas.width = canvas.height = 0;
      }
    }
    throw new Error("Choose a smaller logo.");
  } finally {
    bitmap.close();
  }
}

export function watermarkBox(
  w: number,
  h: number,
  logoWidth: number,
  logoHeight: number,
  s: Decorations,
) {
  const unit = Math.min(w, h) / 100;
  const scale = (unit * s.watermarkSize) / Math.max(logoWidth, logoHeight);
  const width = logoWidth * scale,
    height = logoHeight * scale;
  const inset = unit * s.watermarkInset,
    position = s.watermarkPosition;
  return {
    x:
      position === "centre"
        ? (w - width) / 2
        : position.endsWith("left")
          ? inset
          : w - width - inset,
    y:
      position === "centre"
        ? (h - height) / 2
        : position.startsWith("top")
          ? inset
          : h - height - inset,
    width,
    height,
  };
}

export async function paintWatermark(ctx: CanvasRenderingContext2D, s: Decorations) {
  if (!s.watermarkPng || !validLogo(s.watermarkPng)) throw new Error("Choose the logo again.");
  const image = new Image();
  image.src = s.watermarkPng;
  await image.decode();
  const box = watermarkBox(
    ctx.canvas.width,
    ctx.canvas.height,
    image.naturalWidth,
    image.naturalHeight,
    s,
  );
  ctx.save();
  try {
    ctx.globalAlpha = s.watermarkOpacity / 100;
    ctx.drawImage(image, box.x, box.y, box.width, box.height);
  } finally {
    ctx.restore();
  }
}
