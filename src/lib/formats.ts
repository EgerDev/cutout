export type ExportFormat = "png" | "webp" | "avif" | "heic" | "jpeg" | "bmp";
export type ExportCaps = Readonly<{ webp: boolean; avif: boolean; heic: boolean }>;
export const defaultExportCaps: ExportCaps = { webp: true, avif: false, heic: false };
export type BackgroundMode =
  | { type: "transparent" }
  | { type: "color"; color: string }
  | { type: "blur" }
  | { type: "gradient"; from: string; to: string; angle: number }
  | { type: "image"; url: string }
  // A saved image can still be selected even when its bytes failed restore validation.
  | { type: "image"; url: null };

/** CSS for a gradient background, shared by the swatch and the live preview. */
export function gradientCss(bg: { from: string; to: string; angle: number }) {
  return `linear-gradient(${bg.angle}deg, ${bg.from}, ${bg.to})`;
}

export function exportFormats(caps: ExportCaps): ExportFormat[] {
  const formats: ExportFormat[] = ["png"];
  if (caps.webp) formats.push("webp");
  if (caps.avif) formats.push("avif");
  if (caps.heic) formats.push("heic");
  formats.push("jpeg", "bmp");
  return formats;
}

export function formatLabel(format: ExportFormat) {
  if (format === "jpeg") return "JPG";
  if (format === "webp") return "WebP";
  if (format === "avif") return "AVIF";
  if (format === "heic") return "HEIC";
  if (format === "bmp") return "BMP";
  return "PNG";
}

export function formatExtension(format: ExportFormat) {
  if (format === "jpeg") return "jpg";
  return format;
}

export function formatMime(format: ExportFormat) {
  if (format === "jpeg") return "image/jpeg";
  if (format === "webp") return "image/webp";
  if (format === "avif") return "image/avif";
  if (format === "heic") return "image/heic";
  if (format === "bmp") return "image/bmp";
  return "image/png";
}

export function formatTrait(format: ExportFormat) {
  return format === "jpeg" || format === "avif" ? "Solid background" : "Transparency";
}

export function formatHasQuality(format: ExportFormat) {
  return format === "jpeg" || format === "webp" || format === "avif" || format === "heic";
}

export function previewBackground(
  background: BackgroundMode,
  format: ExportFormat,
): Exclude<BackgroundMode, { type: "image"; url: null }> {
  if (background.type === "image" && background.url === null) background = { type: "transparent" };
  if (format === "jpeg" && background.type === "transparent") {
    return { type: "color", color: "#ffffff" };
  }
  return background;
}

/** Container from a file's first bytes, for when its MIME type is missing or wrong. */
export function sniffImage(bytes: Uint8Array): "png" | "jpeg" | "webp" | "tiff" | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  const magic = ascii(0, 4);
  if (magic === "\x89PNG") return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (magic === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  // Classic and BigTIFF, both byte orders.
  if (["II*\0", "II+\0", "MM\0*", "MM\0+"].includes(magic)) return "tiff";
  return null;
}

export const HEIC_BRANDS = new Set([
  "heic",
  "heix",
  "hevc",
  "hevx",
  "heim",
  "heis",
  "hevm",
  "hevs",
  "mif1",
  "msf1",
  "heif",
]);
export const AVIF_BRANDS = new Set(["avif", "avis"]);

export function isoBmffBrand(bytes: Uint8Array) {
  if (bytes.length < 12) return "";
  if (bytes[4] !== 0x66 || bytes[5] !== 0x74 || bytes[6] !== 0x79 || bytes[7] !== 0x70) return "";
  return String.fromCharCode(
    bytes[8] ?? 0,
    bytes[9] ?? 0,
    bytes[10] ?? 0,
    bytes[11] ?? 0,
  ).toLowerCase();
}

/** The image type a file's first bytes prove, or null. Only this may pass a file on with an
 *  object URL: a type-less blob of markup opened in its own tab renders as a page on the
 *  app's origin, and looking for "<" missed it behind a form feed or 64 spaces. */
export function sniffRasterType(head: Uint8Array): string | null {
  const kind = sniffImage(head);
  if (kind) return `image/${kind}`;
  const ascii = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to));
  if (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a") return "image/gif";
  if (ascii(0, 2) === "BM") return "image/bmp";
  const major = isoBmffBrand(head);
  if (major) {
    // Some AVIF writers lead with the generic HEIF brand and list "avif" after it.
    const brands = [major];
    const end = Math.min(head.length, new DataView(head.buffer, head.byteOffset).getUint32(0));
    for (let at = 16; at + 4 <= end; at += 4) brands.push(ascii(at, at + 4).toLowerCase());
    if (brands.some((brand) => AVIF_BRANDS.has(brand))) return "image/avif";
    if (brands.some((brand) => HEIC_BRANDS.has(brand))) return "image/heic";
    return null;
  }
  // ICO and CUR.
  if (head[0] === 0 && head[1] === 0 && (head[2] === 1 || head[2] === 2) && head[3] === 0)
    return "image/x-icon";
  // JPEG XL, bare or in its container (Safari decodes it).
  if ((head[0] === 0xff && head[1] === 0x0a) || ascii(4, 12) === "JXL \r\n\x87\n")
    return "image/jxl";
  return null;
}
