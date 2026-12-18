import { CutoutError } from "./errors.ts";

/** UTIF needs the complete compressed file, including its directory chains. */
export const TIFF_BYTE_LIMIT = 50 * 1024 * 1024;

export function assertTiffFileSize(bytes: number) {
  if (bytes > TIFF_BYTE_LIMIT)
    throw new CutoutError("memory", "This TIFF is too large. Choose a file of 50 MiB or less.");
}

/** A page's declared size from its IFD tags (ImageWidth, ImageLength); no pixel data. */
export function pageDimensions(page: object | undefined) {
  const tags = page as { t256?: number[]; t257?: number[] } | undefined;
  const width = tags?.t256?.[0];
  const height = tags?.t257?.[0];
  return width && height ? { width, height } : null;
}

type Size = { width: number; height: number };

/**
 * Declared size of the first page: IFD0's ImageWidth (256) and ImageLength (257), classic
 * TIFF or BigTIFF. Reads one directory and never follows the next-IFD, SubIFD or EXIF
 * pointers, so a directory that points back at itself costs one table. Null when the size
 * cannot be read; callers refuse such a file rather than let a decoder measure it.
 */
export async function tiffDimensions(source: Blob | ArrayBuffer): Promise<Size | null> {
  const length = "size" in source ? source.size : source.byteLength;
  assertTiffFileSize(length);
  const range = async (at: number, size: number) =>
    "size" in source
      ? new DataView(await source.slice(at, at + size).arrayBuffer())
      : new DataView(source, at, size);
  if (length < 8) return null;
  const head = await range(0, Math.min(16, length));
  const little = head.getUint16(0) === 0x4949;
  if (!little && head.getUint16(0) !== 0x4d4d) return null;
  const big = head.getUint16(2, little) === 43;
  if (!big && head.getUint16(2, little) !== 42) return null;
  if (big && (length < 16 || head.getUint16(4, little) !== 8)) return null;
  const word = big ? 8 : 4;
  const read = (view: DataView, at: number, size: number) =>
    size === 2
      ? view.getUint16(at, little)
      : size === 4
        ? view.getUint32(at, little)
        : Number(view.getBigUint64(at, little));
  const ifd = read(head, big ? 8 : 4, word);
  const countSize = big ? 8 : 2;
  const entrySize = big ? 20 : 12;
  if (ifd < 8 || ifd + countSize > length) return null;
  const count = read(await range(ifd, countSize), 0, countSize);
  const start = ifd + countSize;
  if (count > Math.floor((length - start) / entrySize)) return null;
  let width = 0;
  let height = 0;
  // BigTIFF directories can span megabytes. Read entries in blocks, wherever IFD0 sits.
  for (let first = 0; first < count; first += 1024) {
    const entries = await range(
      start + first * entrySize,
      Math.min(count - first, 1024) * entrySize,
    );
    for (let entry = 0; entry < entries.byteLength; entry += entrySize) {
      const tag = entries.getUint16(entry, little);
      if (tag !== 256 && tag !== 257) continue;
      const type = entries.getUint16(entry + 2, little);
      const size = type === 3 ? 2 : type === 4 ? 4 : big && type === 16 ? 8 : 0;
      const values = read(entries, entry + 4, word);
      if (!size || values < 1) return null;
      const field = entry + 4 + word;
      let value: number;
      if (size * values <= word) value = read(entries, field, size);
      else {
        const at = read(entries, field, word);
        if (at + size > length) return null;
        value = read(await range(at, size), 0, size);
      }
      // Decoders disagree on which duplicate wins: budget the larger.
      if (tag === 256) width = Math.max(width, value);
      else height = Math.max(height, value);
    }
  }
  return width >= 1 && height >= 1 ? { width, height } : null;
}

/** A 138-byte TIFF can declare 16000×16000; decoding it allocates two 1 GB buffers. An
 *  unreadable size is refused too: it would leave the decoder to measure the file. */
export function assertTiffWithinBudget(dims: Size | null, maxPixels: number) {
  if (!dims) throw tiffUnreadable();
  if (dims.width * dims.height > maxPixels) {
    throw new CutoutError(
      "memory",
      "This image is too large for this device. Try a smaller photo.",
    );
  }
}

const tiffUnreadable = () =>
  new CutoutError("memory", "This TIFF's size could not be checked safely. Try a simpler export.");

/** Directories UTIF.decode may visit across one file (the page chain and its SubIFD, EXIF,
 *  GPS, DNG and Fuji sub-directories). Long multi-page scans have hundreds; the entry and
 *  value budgets below bound the work, this only bounds the walk. */
export const TIFF_MAX_DIRECTORIES = 4096;
/** Entries plus tag values UTIF copies into JavaScript arrays, across the whole file. Strip
 *  and tile offset tables of a 96 MP image are tens of thousands; ICC, XMP and other byte
 *  blobs are views, not copies, and are not counted. */
export const TIFF_MAX_VALUES = 1_000_000;

/** Bytes per value for the types UTIF copies one by one (UTIF._readIFD). */
const COPIED_TYPE_SIZE: Record<number, number> = {
  3: 2,
  4: 4,
  5: 8,
  8: 2,
  9: 4,
  10: 8,
  11: 4,
  12: 8,
  13: 4,
};
/** Tags whose values UTIF follows as directory offsets. */
const DIRECTORY_TAGS = new Set([330, 34665, 34853, 61440]);
const DNG_PRIVATE = 50740;

/**
 * Walks every directory UTIF.decode would read, before it reads them: the page chain and
 * the sub-directories it follows, iteratively. UTIF re-reads a directory each time one is
 * referenced, so any second reference (a cycle, or a shared table) is refused, as are a
 * table or value list that runs past the file and more directories or copied values than
 * any real image has. MakerNotes are not walked: the worker decodes with parseMN off.
 * Offsets past the end are skipped: UTIF reads them as empty directories.
 */
export function assertTiffStructure(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 8) throw tiffDamaged();
  const little = bytes[0] === 0x49 && bytes[1] === 0x49;
  const view = new DataView(buffer);
  if ((!little && !(bytes[0] === 0x4d && bytes[1] === 0x4d)) || view.getUint16(2, little) !== 42)
    throw tiffDamaged();
  const u16 = (at: number) => view.getUint16(at, little);
  const u32 = (at: number) => view.getUint32(at, little);
  const seen = new Set<number>();
  let values = 0;
  let text = 0;
  // [offset, isPageChain]: pages continue through their next pointer; a sub-directory is
  // one table, exactly as UTIF reads them.
  const pending: Array<[number, boolean]> = [[u32(4), true]];
  while (pending.length) {
    const [ifd, chain] = pending.pop()!;
    if (ifd + 2 > bytes.length) continue;
    if (seen.has(ifd) || seen.size >= TIFF_MAX_DIRECTORIES) throw tiffDamaged();
    seen.add(ifd);
    const count = u16(ifd);
    const end = ifd + 2 + count * 12;
    if (end > bytes.length) throw tiffDamaged();
    // UTIF stops the page chain at a directory whose first type is unknown (UTIF.decode),
    // and stops reading any directory whose first value it cannot read (_readIFD).
    const firstType = count ? u16(ifd + 4) : 0;
    if (chain && count && (firstType < 1 || firstType > 13)) continue;
    for (let k = 0; k < count; k++) {
      const entry = ifd + 2 + k * 12;
      const tag = u16(entry);
      const type = u16(entry + 2);
      const num = u32(entry + 4);
      if (k === 0 && num && !(type in COPIED_TYPE_SIZE) && ![1, 2, 7].includes(type)) break;
      const size = COPIED_TYPE_SIZE[type];
      if (size && num * size > bytes.length) throw tiffDamaged();
      // Every entry costs one; a copied list costs its length.
      values += 1 + (size ? num : 0);
      if (values > TIFF_MAX_VALUES) throw tiffDamaged();
      // ASCII is copied into a string, up to the end of the file: across all entries, no
      // more text than the file holds (real tags do not overlap).
      if (type === 2 && num > 4) {
        text += Math.min(num, bytes.length);
        if (text > bytes.length) throw tiffDamaged();
      }
      if (DIRECTORY_TAGS.has(tag) && num) {
        // UTIF follows any values here as offsets; real files store them as LONG or IFD.
        if (type !== 4 && type !== 13) throw tiffDamaged();
        const first = num < 2 ? entry + 8 : u32(entry + 8);
        if (first + num * 4 > bytes.length) throw tiffDamaged();
        for (let j = 0; j < num; j++) pending.push([u32(first + 4 * j), false]);
      }
      if (tag === DNG_PRIVATE && num) {
        if (type !== 1 && type !== 7) throw tiffDamaged();
        if (num < 4) continue;
        const data = num < 5 ? entry + 8 : u32(entry + 8);
        if (data + 4 > bytes.length) throw tiffDamaged();
        const target = u32(data);
        // UTIF follows it only when it looks like a directory (fewer than 300 entries).
        if (target + 2 <= bytes.length && u16(target) < 300) pending.push([target, false]);
      }
    }
    if (chain && end + 4 <= bytes.length) {
      const next = u32(end);
      if (next) pending.push([next, true]);
    }
  }
}

const tiffDamaged = () =>
  new CutoutError("decode", "This TIFF is damaged or too complex to open here. Try a PNG or JPG.");
