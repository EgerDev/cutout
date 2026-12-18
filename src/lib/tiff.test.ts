import assert from "node:assert/strict";
import { test } from "node:test";
import { CutoutError } from "./errors.ts";
import {
  TIFF_MAX_DIRECTORIES,
  TIFF_MAX_VALUES,
  assertTiffStructure,
  assertTiffWithinBudget,
  tiffDimensions,
} from "./tiff.ts";

/** Little-endian TIFF with one IFD and a strip pointing past EOF: 138 bytes. */
function tinyTiff(width: number, height: number) {
  const tags = [
    [256, 4, width],
    [257, 4, height],
    [258, 3, 8],
    [259, 3, 1],
    [262, 3, 2],
    [273, 4, 200],
    [277, 3, 4],
    [278, 4, height],
    [279, 4, 16],
  ] as const;
  const buffer = new ArrayBuffer(8 + 2 + tags.length * 12 + 4 + 16);
  const view = new DataView(buffer);
  view.setUint16(0, 0x4949);
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  view.setUint16(8, tags.length, true);
  tags.forEach(([tag, type, value], i) => {
    const at = 10 + i * 12;
    view.setUint16(at, tag, true);
    view.setUint16(at + 2, type, true);
    view.setUint32(at + 4, 1, true);
    if (type === 3) view.setUint16(at + 8, value, true);
    else view.setUint32(at + 8, value, true);
  });
  return buffer;
}

test("a 138-byte TIFF declaring 16000×16000 is measured and refused without decoding", async () => {
  const buffer = tinyTiff(16000, 16000);
  assert.equal(buffer.byteLength, 138);
  const heap = process.memoryUsage().heapUsed;
  // CPU time, not wall time: a busy machine must not fail this, a 1 GB decode would.
  const started = process.cpuUsage();
  const dims = await tiffDimensions(buffer);
  assert.deepEqual(dims, { width: 16000, height: 16000 });
  assert.throws(
    () => assertTiffWithinBudget(dims, 96_000_000),
    (error) => error instanceof CutoutError && error.code === "memory",
  );
  const cpu = process.cpuUsage(started);
  assert.ok((cpu.user + cpu.system) / 1000 < 100);
  assert.ok(process.memoryUsage().heapUsed - heap < 20_000_000);
});

test("a TIFF inside the pixel budget passes", async () => {
  const dims = await tiffDimensions(tinyTiff(4000, 3000));
  assert.deepEqual(dims, { width: 4000, height: 3000 });
  assertTiffWithinBudget(dims, 96_000_000);
});

test("bytes that are not a TIFF have no dimensions", async () => {
  assert.equal(await tiffDimensions(new Uint8Array([1, 2, 3, 4]).buffer), null);
});

/** A classic TIFF of one or more directories, each `[tag, type, count, value]` entries and a
 *  next pointer. Values that fit stay inline; this builds structure, never pixel data. */
function classicTiff(
  directories: Array<{
    at: number;
    entries: Array<[number, number, number, number]>;
    next?: number;
  }>,
  length: number,
  little = true,
) {
  // Built at full size, then cut to `length`, so a fixture can end inside its own table.
  const buffer = new ArrayBuffer(Math.max(length, 1024 + 20 * directories.length * 20));
  const view = new DataView(buffer);
  view.setUint16(0, little ? 0x4949 : 0x4d4d);
  view.setUint16(2, 42, little);
  view.setUint32(4, directories[0]!.at, little);
  for (const { at, entries, next = 0 } of directories) {
    view.setUint16(at, entries.length, little);
    entries.forEach(([tag, type, count, value], i) => {
      const entry = at + 2 + i * 12;
      view.setUint16(entry, tag, little);
      view.setUint16(entry + 2, type, little);
      view.setUint32(entry + 4, count, little);
      if (type === 3 && count === 1) view.setUint16(entry + 8, value, little);
      else view.setUint32(entry + 8, value, little);
    });
    view.setUint32(at + 2 + entries.length * 12, next, little);
  }
  return buffer.slice(0, length);
}

const size = (width: number, height: number): Array<[number, number, number, number]> => [
  [256, 3, 1, width],
  [257, 3, 1, height],
];
const damaged = (error: unknown) => error instanceof CutoutError && error.code === "decode";

test("the first page's size is read from IFD0 alone, whatever its next pointer says", async () => {
  // IFD0's next pointer leads back to IFD0: one table is read, the loop never followed.
  const looped = classicTiff([{ at: 8, entries: size(10, 10), next: 8 }], 64);
  assert.deepEqual(await tiffDimensions(looped), { width: 10, height: 10 });
  // A SubIFD pointing at IFD0 cannot hide the declared size either.
  const sub = classicTiff([{ at: 8, entries: [...size(60000, 60000), [330, 4, 1, 8]] }], 64);
  const subSize = await tiffDimensions(sub);
  assert.deepEqual(subSize, { width: 60000, height: 60000 });
  assert.throws(() => assertTiffWithinBudget(subSize, 96_000_000), CutoutError);
  // Both byte orders, LONG sizes, and the larger of duplicate tags.
  const big = classicTiff(
    [
      {
        at: 8,
        entries: [
          [256, 4, 1, 70000],
          [257, 4, 1, 3],
          [256, 3, 1, 5],
        ],
      },
    ],
    64,
    false,
  );
  assert.deepEqual(await tiffDimensions(big), { width: 70000, height: 3 });
});

test("a TIFF whose first-page size cannot be read is refused, not passed on", async () => {
  const unreadable = (error: unknown) =>
    error instanceof CutoutError && error.code === "memory" && /checked safely/.test(error.message);
  for (const buffer of [
    classicTiff([{ at: 8, entries: [[256, 3, 1, 10]] }], 64), // no ImageLength
    classicTiff(
      [
        {
          at: 8,
          entries: [
            [256, 2, 1, 10],
            [257, 3, 1, 10],
          ],
        },
      ],
      64,
    ), // ASCII width
    classicTiff([{ at: 8, entries: size(0, 10) }], 64), // zero width
    classicTiff([{ at: 60, entries: size(10, 10) }], 64), // table runs past the end
    classicTiff(
      [
        {
          at: 8,
          entries: [
            [256, 4, 4, 1000],
            [257, 3, 1, 10],
          ],
        },
      ],
      64,
    ), // value past the end
  ]) {
    const dims = await tiffDimensions(buffer);
    assert.equal(dims, null);
    assert.throws(() => assertTiffWithinBudget(dims, 96_000_000), unreadable);
  }
});

test("BigTIFF's first page is measured too", async () => {
  const buffer = new ArrayBuffer(64);
  const view = new DataView(buffer);
  view.setUint16(0, 0x4949);
  view.setUint16(2, 43, true);
  view.setUint16(4, 8, true);
  view.setBigUint64(8, 16n, true);
  view.setBigUint64(16, 2n, true);
  [
    [256, 16, 30000],
    [257, 3, 20000],
  ].forEach(([tag, type, value], i) => {
    const entry = 24 + i * 20;
    view.setUint16(entry, tag!, true);
    view.setUint16(entry + 2, type!, true);
    view.setBigUint64(entry + 4, 1n, true);
    if (type === 3) view.setUint16(entry + 12, value!, true);
    else view.setBigUint64(entry + 12, BigInt(value!), true);
  });
  assert.deepEqual(await tiffDimensions(buffer), { width: 30000, height: 20000 });
});

test("the structure walk accepts real layouts and refuses loops, shared tables and oversized counts", () => {
  // A page, an EXIF directory and a second page: what cameras and scanners write.
  const real = classicTiff(
    [
      { at: 8, entries: [...size(16, 8), [34665, 4, 1, 60]], next: 100 },
      { at: 60, entries: [[0x9003, 2, 4, 0]] },
      { at: 100, entries: size(8, 4) },
    ],
    160,
  );
  assertTiffStructure(real);
  assertTiffStructure(tinyTiff(4000, 3000));
  for (const [label, buffer] of [
    ["page chain loop", classicTiff([{ at: 8, entries: size(10, 10), next: 8 }], 64)],
    [
      "two-page loop",
      classicTiff(
        [
          { at: 8, entries: size(10, 10), next: 40 },
          { at: 40, entries: size(10, 10), next: 8 },
        ],
        80,
      ),
    ],
    [
      "SubIFD back to IFD0",
      classicTiff([{ at: 8, entries: [...size(10, 10), [330, 4, 1, 8]] }], 64),
    ],
    [
      "EXIF and GPS sharing one table",
      classicTiff(
        [
          { at: 8, entries: [...size(10, 10), [34665, 4, 1, 60], [34853, 4, 1, 60]] },
          { at: 60, entries: [] },
        ],
        80,
      ),
    ],
    [
      "count larger than the file",
      classicTiff([{ at: 8, entries: [...size(10, 10), [273, 4, 0x40000000, 0]] }], 64),
    ],
    [
      "directory offsets as text",
      classicTiff([{ at: 8, entries: [...size(10, 10), [330, 2, 4, 0]] }], 64),
    ],
    ["table past the end", classicTiff([{ at: 8, entries: size(10, 10) }], 30)],
  ] as const)
    assert.throws(() => assertTiffStructure(buffer), damaged, label);
});

test("the structure walk caps directories and copied values across the whole file", () => {
  // TIFF_MAX_DIRECTORIES + 1 pages in a straight chain, each 18 bytes.
  const pages = TIFF_MAX_DIRECTORIES + 1;
  const chain = Array.from({ length: pages }, (_, i) => ({
    at: 8 + i * 20,
    entries: [[277, 3, 1, 1]] as Array<[number, number, number, number]>,
    next: i + 1 < pages ? 8 + (i + 1) * 20 : 0,
  }));
  assert.throws(() => assertTiffStructure(classicTiff(chain, 8 + pages * 20)), damaged);
  assertTiffStructure(
    classicTiff(
      chain.slice(0, -1).map((d, i, all) => (i === all.length - 1 ? { ...d, next: 0 } : d)),
      8 + pages * 20,
    ),
  );
  // Each count fits the file, but together they exceed the copied-value budget.
  const length = 2 * 1024 * 1024;
  const many = Array.from(
    { length: 4 },
    () => [273, 3, length / 2 - 8, 16] as [number, number, number, number],
  );
  assert.ok(4 * (length / 2 - 8) > TIFF_MAX_VALUES);
  assert.throws(
    () => assertTiffStructure(classicTiff([{ at: 8, entries: many }], length)),
    damaged,
  );
});

test("the structure walk charges ASCII copies and every entry, not only numeric lists", () => {
  // Thousands of ASCII entries each pointing at the same 4 KB of text: each fits the file,
  // but UTIF would copy the text once per entry.
  const entries = Array.from(
    { length: 2000 },
    () => [270, 2, 4096, 30_000] as [number, number, number, number],
  );
  assert.throws(() => assertTiffStructure(classicTiff([{ at: 8, entries }], 40_000)), damaged);
  // One ordinary description is fine.
  assertTiffStructure(
    classicTiff([{ at: 8, entries: [...size(16, 8), [270, 2, 4096, 100]] }], 8192),
  );
});
