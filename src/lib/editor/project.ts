import { bitmapFromBlob, declaresTooMuch } from "../decode-bitmap.ts";
import { processingLimits, toProcessableFile } from "../files.ts";
import { sniffRasterType } from "../formats.ts";
import { imageName } from "../url-api.ts";
import { logoPrefix } from "./decoration-settings.ts";
import { shareBackgrounds } from "./model.ts";
import { sessionSchema, type SavedSession } from "./session.ts";

// .cutout v1: CUTOUT, big-endian u16 version and u32 UTF-8 manifest length,
// then JSON and consecutive raw images. No paths, caller-supplied offsets or decompression.
const HEADER = 12;
const MAGIC = "CUTOUT";
const FILE_LIMIT = 250_000_000;
const MANIFEST_LIMIT = 8_000_000;
const POINT_LIMIT = 100_000;
const tooLarge = "Projects can contain up to 15 images and 250 MB in total.";
const tooDetailed =
  "Projects can contain up to 8 MB of settings and 100,000 brush and selection points.";
const invalid = "This file is not a valid Cutout project.";
const badImage =
  "This project contains a damaged or unsupported image, or one too large for this device.";

class ProjectError extends Error {
  name = "ProjectError";
}

function check(condition: unknown, message = invalid): asserts condition {
  if (!condition) throw new ProjectError(message);
}

function reference<T>(parts: T[], value: T) {
  const index = parts.indexOf(value);
  return index < 0 ? parts.push(value) - 1 : index;
}

function part<T>(parts: T[], index: unknown) {
  check(typeof index === "number" && Number.isInteger(index) && index >= 0 && index < parts.length);
  return parts[index]!;
}

function projectName(name: string, type: string) {
  const base = name
    .normalize("NFC")
    .replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]/gu, "")
    .trim()
    .replace(/^\.+|[. ]+$/g, "")
    .slice(0, 120);
  return imageName(base || "image", type);
}

function countPoints(entries: unknown, limit: number) {
  check(Array.isArray(entries) && entries.length <= limit);
  let count = 0;
  for (const entry of entries) {
    check(Array.isArray(entry?.points) && entry.points.length <= 4096);
    count += entry.points.length;
    if (entry.areas !== undefined) {
      check(Array.isArray(entry.areas) && entry.areas.length === entry.points.length);
    }
  }
  return count;
}

async function imageType(blob: Blob) {
  const type = sniffRasterType(new Uint8Array(await blob.slice(0, 64).arrayBuffer()));
  check(type, "Projects support raster images only. Convert drawings to images first.");
  return type;
}

type Settings = SavedSession["items"][number]["settings"];

function checkEditableSize(session: SavedSession) {
  // Resume creates a File per source and the unsaved-work guard tracks a distinct
  // result per item. Repeated references must still fit the editable workspace budget.
  const backgrounds = new Set(session.items.map((item) => item.settings.backgroundBlob));
  const mediaBytes = session.items.reduce(
    (sum, item) =>
      sum + item.source.size + (item.result?.size ?? 0) + (item.settings.watermarkPng?.length ?? 0),
    0,
  );
  check(
    [...backgrounds].reduce((sum, blob) => sum + (blob?.size ?? 0), mediaBytes) <= FILE_LIMIT,
    tooLarge,
  );
}

export async function writeProject(snapshot: SavedSession) {
  check(snapshot.items.length > 0 && snapshot.items.length <= 15, tooLarge);
  checkEditableSize(snapshot);
  const blobs = [
    ...new Set(
      snapshot.items.flatMap(({ source, result, settings }) =>
        [source, result, settings.backgroundBlob].filter((blob): blob is Blob => !!blob),
      ),
    ),
  ];
  // IndexedDB may have given identical backgrounds distinct Blob objects.
  const unique: Blob[] = [];
  const refs = await shareBackgrounds(blobs, async (blob) => unique.push(blob) - 1);
  const ref = (blob: Blob) => {
    const index = refs[blobs.indexOf(blob)];
    check(index != null, badImage);
    return index;
  };
  const strokes: Settings["strokes"][] = [],
    hints: Settings["hints"][] = [];
  let points = 0;
  const items = snapshot.items.map(({ source, result, settings, ...item }) => {
    const { backgroundBlob, ...edit } = settings;
    points += countPoints(edit.strokes, 500) + countPoints(edit.hints, 80);
    check(points <= POINT_LIMIT, tooDetailed);
    check(edit.background.type !== "image" || backgroundBlob, badImage);
    return {
      ...item,
      error: undefined,
      source: ref(source),
      result: result && ref(result),
      settings: {
        ...edit,
        backgroundBlob: backgroundBlob && ref(backgroundBlob),
        strokes: reference(strokes, edit.strokes),
        hints: reference(hints, edit.hints),
      },
    };
  });
  const manifest = new TextEncoder().encode(
    JSON.stringify({
      ...snapshot,
      items,
      strokes,
      hints,
      sizes: unique.map((blob) => blob.size),
    }),
  );
  check(manifest.length <= MANIFEST_LIMIT, tooDetailed);
  check(
    unique.reduce((sum, blob) => sum + blob.size, HEADER + manifest.length) <= FILE_LIMIT,
    tooLarge,
  );
  // Never offer a backup that cannot be decoded, e.g. an item that failed on ingest.
  for (const [index, image] of unique.entries()) {
    const type = await imageType(image);
    check(type === "image/png" || !items.some((item) => item.result === index), badImage);
    await decode(image.slice(0, image.size, type)).catch(() => {
      throw new ProjectError(badImage);
    });
  }
  const header = new Uint8Array(HEADER);
  header.set(new TextEncoder().encode(MAGIC));
  const view = new DataView(header.buffer);
  view.setUint16(6, 1);
  view.setUint32(8, manifest.length);
  return new Blob([header, manifest, ...unique], { type: "application/octet-stream" });
}

function record(value: unknown): asserts value is Record<string, unknown> {
  check(value !== null && typeof value === "object" && !Array.isArray(value));
}

async function parseProject(file: Blob) {
  check(file.size <= FILE_LIMIT, tooLarge);
  check(file.size >= HEADER);
  const header = new DataView(await file.slice(0, HEADER).arrayBuffer());
  const decoder = new TextDecoder("utf-8", { fatal: true });
  check(decoder.decode(new Uint8Array(header.buffer, 0, 6)) === MAGIC);
  check(header.getUint16(6) === 1, "This Cutout project version isn’t supported.");
  const length = header.getUint32(8);
  check(length <= MANIFEST_LIMIT, tooDetailed);
  let offset = HEADER + length;
  check(offset < file.size);
  // Count delimiters before parsing. A small manifest can otherwise describe millions of
  // nested empty arrays. Even 100k points with per-point areas fit below this ceiling.
  const json = decoder.decode(await file.slice(HEADER, offset).arrayBuffer());
  let delimiters = 0;
  for (let i = 0; i < json.length; i++) {
    if (json[i] === "[" || json[i] === "{" || json[i] === ",") check(++delimiters <= 500_000);
  }
  const raw: unknown = JSON.parse(json);
  record(raw);
  const { items, sizes, strokes, hints } = raw;
  check(raw.version === 2 && Array.isArray(items) && items.length > 0 && items.length <= 15);
  check(Array.isArray(sizes) && sizes.length <= items.length * 3);
  check(Array.isArray(strokes) && strokes.length <= items.length);
  check(Array.isArray(hints) && hints.length <= items.length);
  const images: Blob[] = [];
  for (const size of sizes) {
    check(Number.isSafeInteger(size) && size > 0 && size <= file.size - offset);
    images.push(file.slice(offset, offset + size));
    offset += size;
  }
  check(offset === file.size);
  const used = new Set<Blob>();
  function image(index: unknown) {
    const blob = part(images, index);
    used.add(blob);
    return blob;
  }
  // Bound the expanded work before asking the session validator to visit any points.
  let points = 0;
  const restored = items.map((item: unknown) => {
    record(item);
    const edit = item.settings;
    record(edit);
    const lines = part(strokes, edit.strokes);
    const marks = part(hints, edit.hints);
    points += countPoints(lines, 500) + countPoints(marks, 80);
    check(points <= POINT_LIMIT, tooDetailed);
    return {
      ...item,
      source: image(item.source),
      result: item.result === null ? null : image(item.result),
      settings: {
        ...edit,
        backgroundBlob: edit.backgroundBlob === null ? null : image(edit.backgroundBlob),
        strokes: lines,
        hints: marks,
      },
    };
  });
  check(used.size === images.length);
  const parsed = sessionSchema.safeParse({ ...raw, items: restored });
  check(parsed.success);
  const session = parsed.data;
  check(session.activeIndex < session.items.length);
  checkEditableSize(session);
  const sharedStrokes = new Map<unknown, Settings["strokes"]>();
  const sharedHints = new Map<unknown, Settings["hints"]>();
  for (const [i, item] of session.items.entries()) {
    // sessionSchema makes defensive copies. Reuse validated edits for repeated references.
    const { strokes, hints } = restored[i]!.settings;
    const edit = item.settings;
    edit.strokes = sharedStrokes.get(strokes) ?? edit.strokes;
    edit.hints = sharedHints.get(hints) ?? edit.hints;
    sharedStrokes.set(strokes, edit.strokes);
    sharedHints.set(hints, edit.hints);
    const { backgroundImageUrl, background, backgroundBlob } = item.settings;
    check(
      backgroundImageUrl === null &&
        (background.type !== "image" || (background.url === "" && backgroundBlob)),
    );
    check(item.disposition && (item.disposition !== "ready" || item.result));
    // Opening a file must never start a model download or replace a previous result.
    if (item.disposition === "pending") item.disposition = "stopped";
    delete item.error;
  }
  return session;
}

async function decode(image: Blob) {
  const limits = processingLimits();
  const source =
    image.type === "image/tiff"
      ? await toProcessableFile(new File([image], "image.tiff", { type: image.type }))
      : image;
  const bitmap = await bitmapFromBlob(source, limits);
  try {
    const { width, height } = bitmap;
    check(width && height && !declaresTooMuch({ width, height }, limits), badImage);
    return { width, height };
  } finally {
    bitmap.close();
  }
}

export async function readProject(file: Blob): Promise<SavedSession> {
  const session = await parseProject(file).catch((error) => {
    throw error instanceof ProjectError ? error : new ProjectError(invalid);
  });
  // Detach each validated image from the file before resume: moving or overwriting the
  // project on disk must not invalidate open edits. Never expose untyped slices as URLs.
  const images = new Map<Blob, { blob: Blob; width: number; height: number }>();
  const logos = new Set<string>();
  const validate = async (slice: Blob) => {
    const cached = images.get(slice);
    if (cached) return cached;
    const type = await imageType(slice);
    const blob = new Blob([await slice.arrayBuffer()], { type });
    const image = { blob, ...(await decode(blob)) };
    images.set(slice, image);
    return image;
  };
  try {
    for (const item of session.items) {
      const source = await validate(item.source);
      item.source = source.blob;
      item.name = projectName(item.name, source.blob.type);
      const result = item.result && (await validate(item.result));
      check(!result || result.blob.type === "image/png", badImage);
      // Separate identities share the same bytes. Marking one item saved must not
      // replace the saved settings of another with an identical result.
      item.result = result ? result.blob.slice(0, result.blob.size, result.blob.type) : null;
      item.width = (result ?? source).width;
      item.height = (result ?? source).height;
      const edit = item.settings;
      if (edit.backgroundBlob) edit.backgroundBlob = (await validate(edit.backgroundBlob)).blob;
      if (edit.watermarkPng && !logos.has(edit.watermarkPng)) {
        const bytes = Uint8Array.from(atob(edit.watermarkPng.slice(logoPrefix.length)), (c) =>
          c.charCodeAt(0),
        );
        await decode(new Blob([bytes], { type: "image/png" }));
        logos.add(edit.watermarkPng);
      }
    }
  } catch {
    throw new ProjectError(badImage);
  }
  return session;
}
