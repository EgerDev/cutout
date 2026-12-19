import assert from "node:assert/strict";
import test from "node:test";
import { defaults } from "./model.ts";
import { archiveNames, zipSettings, zipSizes } from "./zip-plan.ts";

test("ZIP sizes change only the canvas, preserving brush work and subject transforms", () => {
  const edit = {
    ...defaults,
    padding: 14,
    positionX: 30,
    flipX: true,
    rotate: 90,
    scale: 115,
    strokes: [{ mode: "erase" as const, size: 2, points: [{ x: 0.5, y: 0.5 }] }],
  };
  const source = { width: 1280, height: 960 };
  assert.equal(zipSettings(edit, source, null), edit);
  const widths = [1280, 1024, 720];
  for (const [index, size] of zipSizes.entries()) {
    assert.deepEqual(zipSettings(edit, source, size), {
      ...edit,
      preset: size,
      exportWidth: widths[index],
      exportHeight: 1280,
    });
  }
});

test("ZIP filenames count sources once, keep duplicate suffixes unique and use the chosen format", () => {
  const items = ["first", "second"].flatMap((id) =>
    zipSizes.map((size) => ({ id, name: "hat.jpg", size })),
  );
  assert.deepEqual(archiveNames(items, "jpeg", "catalogue-{n}-{name}"), [
    "catalogue-001-hat-square.jpg",
    "catalogue-001-hat-portrait.jpg",
    "catalogue-001-hat-story.jpg",
    "catalogue-002-hat-square.jpg",
    "catalogue-002-hat-portrait.jpg",
    "catalogue-002-hat-story.jpg",
  ]);
  const names = ["../cafe\u0301.png", "Café.JPG", "café-2.webp", "café.png"].map((name) => ({
    name,
  }));
  assert.deepEqual(archiveNames(names, "webp", "{name}"), [
    "café.webp",
    "Café-2.webp",
    "café-2-2.webp",
    "café-3.webp",
  ]);
  assert.deepEqual(archiveNames(names.slice(0, 2), "png", "  "), [
    "café-cutout.png",
    "Café-cutout-2.png",
  ]);
});

test("ZIP names are bounded, flat, and safe even for control characters and reserved device names", () => {
  const names = ["..\\/A\u202e\u0000.png", "CON.svg", "lpt1.svg", "💡.png"].map((name) => ({
    name,
  }));
  assert.deepEqual(archiveNames(names, "png", "../{name}"), [
    "A.png",
    "_CON.png",
    "_lpt1.png",
    "image.png",
  ]);
  const long = { name: "界".repeat(100) + ".png", size: "portrait" as const };
  const files = archiveNames([long, long], "avif");
  assert.ok(files.every((file) => Buffer.byteLength(file) <= 255));
  assert.ok(files[1].endsWith("-portrait-2.avif"));
});
