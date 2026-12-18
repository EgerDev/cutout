import { tiffHeader } from "./flat-tiff.ts";

/**
 * The smallest well-formed header of every raster type sniffRasterType accepts, each
 * declaring `width` x `height`. Headers only: nothing here has pixel data to decode. The
 * size gate must measure every one of them; a type it cannot measure is refused.
 */
const text = (value: string) => [...value].map((char) => char.charCodeAt(0));
const be16 = (value: number) => [value >> 8, value & 0xff];
const be32 = (value: number) => [
  value >>> 24,
  (value >> 16) & 0xff,
  (value >> 8) & 0xff,
  value & 0xff,
];
const le16 = (value: number) => [value & 0xff, value >> 8];
const le24 = (value: number) => [value & 0xff, (value >> 8) & 0xff, value >> 16];
const le32 = (value: number) => [...le16(value & 0xffff), ...le16(value >>> 16)];

export const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function pngHead(width: number, height: number) {
  return [
    ...PNG_SIGNATURE,
    ...be32(13),
    ...text("IHDR"),
    ...be32(width),
    ...be32(height),
    8,
    6,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  ];
}

export function jpegHead(width: number, height: number) {
  return [
    ...[0xff, 0xd8, 0xff, 0xe0, ...be16(16), ...text("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0],
    ...[
      0xff,
      0xc0,
      ...be16(17),
      8,
      ...be16(height),
      ...be16(width),
      3,
      1,
      0x22,
      0,
      2,
      0x11,
      1,
      3,
      0x11,
      1,
    ],
    0xff,
    0xd9,
  ];
}

function box(type: string, payload: number[]) {
  return [...be32(8 + payload.length), ...text(type), ...payload];
}

/** ISO-BMFF still image: ftyp padded to `ftypSize`, then meta → iprp → ipco → ispe. */
export function heifHead(brands: string, width: number, height: number, ftypSize = 0) {
  const ftyp = box("ftyp", text(brands));
  while (ftypSize && ftyp.length < ftypSize) ftyp.push(0);
  if (ftypSize) ftyp.splice(0, 4, ...be32(ftyp.length));
  const ispe = box("ispe", [0, 0, 0, 0, ...be32(width), ...be32(height)]);
  return [...ftyp, ...box("meta", [0, 0, 0, 0, ...box("iprp", box("ipco", ispe))])];
}

/** An animated AVIF's moov with one track header (version 0), 16.16 fixed width and height. */
export function sequenceMoov(width: number, height: number) {
  const tkhd = new Array<number>(4 + 72 + 8).fill(0);
  tkhd.splice(76, 8, ...be32(width * 65536), ...be32(height * 65536));
  return box("moov", box("trak", box("tkhd", tkhd)));
}

/** ICO with one entry: either a PNG or a BITMAPINFOHEADER whose height counts the mask. */
export function iconHead(width: number, height: number, kind: "png" | "dib" = "png") {
  const image =
    kind === "png"
      ? pngHead(width, height)
      : [...le32(40), ...le32(width), ...le32(2 * height), ...le16(1), ...le16(32)];
  // The directory's own bytes say 256×256 (0), whatever the entry holds.
  return [0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 32, 0, ...le32(image.length), ...le32(22), ...image];
}

/** A bare JPEG XL codestream signature and SizeHeader (ISO/IEC 18181-1), LSB-first bits. */
export function jxlCodestream(width: number, height: number, ratio = 0) {
  const bits: number[] = [];
  const put = (value: number, n: number) => {
    for (let i = 0; i < n; i++) bits.push(Math.floor(value / 2 ** i) % 2);
  };
  const dimension = (value: number) => {
    const minus = value - 1;
    const selector = minus < 512 ? 0 : minus < 8192 ? 1 : minus < 262144 ? 2 : 3;
    put(selector, 2);
    put(minus, [9, 13, 18, 30][selector]!);
  };
  put(0xff, 8);
  put(0x0a, 8);
  put(0, 1); // not "small"
  dimension(height);
  put(ratio, 3);
  if (ratio === 0) dimension(width);
  const out = new Array<number>(Math.ceil(bits.length / 8) + 8).fill(0);
  bits.forEach((bit, i) => (out[i >> 3]! |= bit << (i & 7)));
  return out;
}

/** The container form: signature box, ftyp, then a jxlc box holding the codestream. */
export function jxlContainer(width: number, height: number) {
  const code = jxlCodestream(width, height);
  return [
    ...be32(12),
    ...text("JXL \r\n"),
    0x87,
    0x0a,
    ...box("ftyp", text("jxl \0\0\0\0jxl ")),
    ...box("jxlc", code),
  ];
}

export function rasterHeads(width: number, height: number): Array<[string, number[], string]> {
  const gif = [...text("GIF89a"), ...le16(width), ...le16(height), 0, 0, 0];
  gif.push(0x2c, 0, 0, 0, 0, ...le16(width), ...le16(height), 0, 2, 2, 0x4c, 1, 0, 0x3b);
  const webp = [...text("RIFF"), ...le32(22), ...text("WEBPVP8X"), ...le32(10), 0, 0, 0, 0];
  webp.push(...le24(width - 1), ...le24(height - 1));
  const bmp = [
    ...text("BM"),
    ...le32(54),
    0,
    0,
    0,
    0,
    ...le32(54),
    ...le32(40),
    ...le32(width),
    ...le32(height),
  ];
  return [
    ["png", pngHead(width, height), "image/png"],
    ["jpeg", jpegHead(width, height), "image/jpeg"],
    ["gif", gif, "image/gif"],
    ["webp", webp, "image/webp"],
    ["bmp", bmp, "image/bmp"],
    ["tiff", [...tiffHeader(width, height, 0, true)], "image/tiff"],
    ["big-endian tiff", [...tiffHeader(width, height, 0, false)], "image/tiff"],
    // A 60-byte ftyp starts 00 00 00 3C: padding, then "<", to a markup check.
    ["heic", heifHead("heic\0\0\0\0mif1heic", width, height, 60), "image/heic"],
    ["avif", heifHead("avif\0\0\0\0mif1avif", width, height, 60), "image/avif"],
    // Some AVIF writers lead with the generic HEIF brand and list "avif" after it.
    ["mif1 avif", heifHead("mif1\0\0\0\0mif1avifmiaf", width, height), "image/avif"],
    ["icon", iconHead(width, height), "image/x-icon"],
    ["icon bitmap", iconHead(width, height, "dib"), "image/x-icon"],
    ["jpeg xl", jxlCodestream(width, height), "image/jxl"],
    ["jpeg xl container", jxlContainer(width, height), "image/jxl"],
  ];
}
