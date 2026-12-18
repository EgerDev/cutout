import assert from "node:assert/strict";
import test, { after } from "node:test";
import { defaults } from "./model.ts";
import { snapshotSession } from "./session.ts";
import { readProject, writeProject } from "./project.ts";
import type { WorkspaceState } from "../workspace-types.ts";

// Browser coverage exercises the real decoder. Here count decodes and closes to check
// that malformed projects fail before allocating pixels, including in repeated parts.
let decoded = 0,
  closed = 0;
const original = globalThis.createImageBitmap;
globalThis.createImageBitmap = (async () => {
  decoded++;
  return {
    width: 1,
    height: 1,
    close() {
      closed++;
    },
  };
}) as typeof createImageBitmap;
after(() => {
  globalThis.createImageBitmap = original;
});
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
function snapshot() {
  const source = new File([png], "renamed.html", { type: "text/html" });
  const resultBlob = new Blob([png], { type: "image/png" });
  const edit = {
    ...defaults,
    backgroundBlob: resultBlob,
    backgroundImageUrl: "blob:old",
    background: { type: "image", url: "blob:old" },
    strokes: [{ mode: "restore", size: 0.1, points: [{ x: 0.5, y: 0.75 }] }],
    hints: [{ kind: "keep", size: 0.1, points: [{ x: 0.1, y: 0.4 }] }],
  };
  const item = {
    name: "../evil\\photo\u202e.svg",
    source,
    resultBlob,
    width: 0xffffffff,
    height: 12,
    status: "done",
  };
  return snapshotSession({
    items: [
      { ...item, id: "a" },
      { ...item, id: "b", name: "雪.png", status: "working" },
    ],
    settings: { a: edit, b: edit },
    activeId: "b",
    removalMode: "maximum",
  } as unknown as WorkspaceState);
}

async function unpack() {
  const file = await writeProject(snapshot());
  const bytes = Buffer.from(await file.arrayBuffer());
  const offset = 12 + bytes.readUInt32BE(8);
  const manifest = JSON.parse(bytes.subarray(12, offset).toString());
  const payload = bytes.subarray(offset);
  const pack = (data = manifest, images = payload) => {
    const header = Buffer.from(bytes.subarray(0, 12));
    const json = Buffer.from(JSON.stringify(data));
    header.writeUInt32BE(json.length, 8);
    return new Blob([header, json, images]);
  };
  return { file, bytes, manifest, payload, pack };
}

test("project preserves original bytes, shares repeated parts, retypes images and pauses pending work", async () => {
  const { file, manifest, bytes } = await unpack();
  assert.equal(bytes.includes("blob:old"), false);
  assert.equal(manifest.strokes.length, 1);
  assert.equal(manifest.hints.length, 1);
  assert.equal(manifest.sizes.length, 2);
  decoded = closed = 0;
  const restored = await readProject(new File([file], "not-an-image.svg", { type: "text/html" }));
  const [a, b] = restored.items;
  assert.equal(restored.activeIndex, 1);
  assert.equal(restored.removalMode, "maximum");
  assert.equal(a.name, "evilphoto.png");
  assert.equal(b.name, "雪.png");
  assert.equal(a.source.type, "image/png");
  assert.deepEqual(Buffer.from(await a.source.arrayBuffer()), png);
  assert.notEqual(a.result, b.result);
  assert.deepEqual(Buffer.from(await b.result!.arrayBuffer()), png);
  assert.equal(a.settings.backgroundBlob, b.settings.backgroundBlob);
  assert.equal(a.settings.strokes, b.settings.strokes);
  assert.equal(a.settings.hints, b.settings.hints);
  assert.deepEqual(a.settings.strokes, snapshot().items[0].settings.strokes);
  assert.equal(b.disposition, "stopped");
  assert.equal(a.width, 1);
  assert.equal(a.height, 1);
  assert.equal(decoded, 2);
  assert.equal(closed, decoded);
});

test("unknown format, invalid byte ranges, trailing data and oversized files are refused", async () => {
  const { file, bytes, manifest, pack } = await unpack();
  decoded = 0;
  await assert.rejects(readProject({ size: 250_000_001 } as Blob), /250 MB/);
  await assert.rejects(readProject(file.slice(0, 11)));
  await assert.rejects(readProject(file.slice(0, -1)));
  await assert.rejects(readProject(new Blob([file, "tail"])));
  for (const sizes of [
    [1],
    [png.length, -1],
    [png.length - 0.5, png.length + 0.5],
    [0, 2 * png.length],
    [1, png.length - 1, png.length],
  ])
    await assert.rejects(readProject(pack({ ...manifest, sizes })));
  bytes.writeUInt32BE(8_000_001, 8);
  await assert.rejects(readProject(new Blob([bytes])), /8 MB/);
  bytes.writeUInt16BE(2, 6);
  await assert.rejects(readProject(new Blob([bytes])), /version/);
  bytes[0] = 0;
  await assert.rejects(readProject(new Blob([bytes])), /valid Cutout/);
  assert.equal(decoded, 0);
});

test("manifest references, URLs, settings, lengths and expanded point counts are checked before decode", async () => {
  const { manifest, pack } = await unpack();
  const [first, second] = manifest.items;
  decoded = 0;
  const edits = [
    { backgroundImageUrl: "https://example.org/image.png" },
    { background: { type: "image", url: "javascript:bad" } },
    { backgroundBlob: null },
    { backgroundBlob: "0" },
    { strokes: 1 },
    { hints: -1 },
    { quality: 200 },
    { watermarkPng: "data:image/svg+xml;base64,AAAA" },
  ];
  for (const patch of [
    { source: -1 },
    { result: 2 },
    { source: "__proto__" },
    { result: null },
    ...edits.map((edit) => ({ settings: { ...first.settings, ...edit } })),
  ]) {
    await assert.rejects(
      readProject(pack({ ...manifest, items: [{ ...first, ...patch }, second] })),
    );
  }
  const line = { ...manifest.strokes[0][0], points: Array(4096).fill({ x: 0.25, y: 0.5 }) };
  for (const patch of [
    { items: Array(16).fill(first) },
    { activeIndex: 2 },
    { version: 3 },
    { strokes: [[{ ...line, points: [{ x: 2, y: 0 }] }]] },
    { strokes: [Array(13).fill(line)] },
  ])
    await assert.rejects(readProject(pack({ ...manifest, ...patch })));
  const huge = snapshot();
  huge.items[0].settings.strokes = Array(25).fill(line);
  await assert.rejects(writeProject(huge), /100,000/);
  assert.equal(decoded, 0);
});

test("markup, oversized raster headers and unsupported drawings cannot become project images", async () => {
  const { payload, pack, manifest } = await unpack();
  decoded = 0;
  for (const part of [Buffer.from("<html>"), Buffer.from("<svg/>"), Buffer.from("%PDF")]) {
    const damaged = Buffer.from(payload);
    part.copy(damaged);
    await assert.rejects(readProject(pack(manifest, damaged)), /damaged/);
  }
  payload.writeUInt32BE(0xffffffff, 16);
  await assert.rejects(readProject(pack(manifest, payload)), /too large/);
  const drawing = snapshot();
  drawing.items[0].source = new Blob(["%PDF"], { type: "image/png" });
  await assert.rejects(writeProject(drawing), /raster images only/);
  assert.equal(decoded, 0);
});
