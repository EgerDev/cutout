import assert from "node:assert/strict";
import test from "node:test";
import { defaults, presetPatch } from "./model.ts";
import { outlinePixels, stickerFrame } from "./outline.ts";
import { validLogo } from "./decoration-settings.ts";
import { inspectQuality } from "./quality.ts";
import { sessionSchema } from "./session.ts";
import { watermarkBox } from "./watermark.ts";

test("outside stroke matches distance to the nearest fine detail at fractional radii", () => {
  const width = 27,
    height = 41;
  const seeds = [
    [1, 3],
    [4, 15],
    [11, 20],
    [12, 25],
    [0, 40],
    [26, 40],
    [25, 1],
  ];
  for (const radius of [1, 2.4, 9, 80]) {
    const data = new Uint8ClampedArray(width * height * 4);
    for (const [x, y] of seeds) data[(y * width + x) * 4 + 3] = 128;
    outlinePixels({ data, width, height }, radius, "#ee1560");
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const d = Math.min(...seeds.map(([a, b]) => Math.hypot(x - a, y - b)));
        const expected =
          d === 0 ? 0 : Math.min(255, Math.max(0, Math.round(255 * (radius + 0.5 - d))));
        const offset = (y * width + x) * 4;
        assert.ok(Math.abs(data[offset + 3] - expected) <= 1);
        if (expected) assert.deepEqual([...data.slice(offset, offset + 3)], [238, 21, 96]);
      }
  }
});

test("preview and full-size sticker frames and logos use consistent geometry", () => {
  const original = { x: 0, y: 0, width: 400, height: 200 };
  assert.deepEqual(stickerFrame(original, 400, 200, defaults, 1), {
    box: { x: 40, y: 20, width: 320, height: 160 },
    radius: 12,
  });
  assert.equal(stickerFrame(original, 200, 100, defaults, 0.5).radius, 6);
  assert.deepEqual(watermarkBox(400, 200, 100, 50, defaults), {
    x: 356,
    y: 174,
    width: 36,
    height: 18,
  });
  assert.deepEqual(watermarkBox(200, 400, 100, 50, { ...defaults, watermarkPosition: "centre" }), {
    x: 82,
    y: 191,
    width: 36,
    height: 18,
  });
});

test("the suggested margin accounts for the preset and the shorter axis", () => {
  const alpha = new Uint8Array(100 * 160);
  for (let y = 15; y < 145; y++) alpha.fill(255, y * 100 + 6, y * 100 + 94);
  const issues = (preset: "amazon" | "etsy" | "original") =>
    inspectQuality({
      alpha,
      width: 100,
      height: 160,
      sourceWidth: 100,
      sourceHeight: 160,
      settings: { ...defaults, preset },
    }).map((i) => i.id);
  assert.deepEqual(issues("amazon"), []);
  assert.deepEqual(issues("etsy"), ["safe-area"]);
  assert.equal(presetPatch("etsy").padding, 10);
  assert.deepEqual(issues("original"), []);
});

test("saved edits reject arbitrary logo URLs and malformed or oversized data", () => {
  for (const watermarkPng of [
    "https://example.org/foo",
    "blob:invalid",
    "data:image/png;base64," + "a".repeat(400001),
    "data:image/svg+xml,<svg/>",
  ]) {
    assert.equal(validLogo(watermarkPng), false);
    assert.equal(
      sessionSchema.safeParse({
        version: 2,
        savedAt: 0,
        activeIndex: 0,
        items: [
          {
            name: "a.png",
            width: 50,
            height: 50,
            source: new Blob(),
            result: null,
            settings: { ...defaults, watermarkPng },
          },
        ],
      }).success,
      false,
    );
  }
});

test("a wide sticker respects the requested outside margin with no extra gap", () => {
  const { box, radius } = stickerFrame(
    { x: 50, y: 50, width: 400, height: 400 },
    500,
    500,
    { ...defaults, stickerWidth: 80, stickerPadding: 0 },
    1,
    10,
  );
  assert.equal(box.x - radius, 50);
  assert.equal(box.y + box.height + radius, 450);
});
