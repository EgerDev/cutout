import assert from "node:assert/strict";
import test from "node:test";
import { maskSize } from "./mask-export.ts";

test("mask sizing respects both device budgets before editing a restored cutout", () => {
  const limits = { pixels: 16_000_000, side: 4096 };
  const result = { width: 2048, height: 2048 };
  assert.deepEqual(maskSize({ width: 4000, height: 4000 }, result, limits), {
    width: 4000,
    height: 4000,
  });
  const tooMany = { width: 4096, height: 4096 };
  assert.deepEqual(maskSize(tooMany, result, limits), result);
  assert.throws(() => maskSize(tooMany, tooMany, limits), /too large/);
  const tooWide = { width: 5000, height: 1000 };
  const reduced = { width: 4096, height: 819 };
  assert.deepEqual(maskSize(tooWide, reduced, limits), reduced);
  assert.throws(() => maskSize(tooWide, tooWide, limits), /too large/);
});

test("mask sizing preserves orientation and allows uniform rounding", () => {
  const limits = { pixels: 16_000_000, side: 4096 };
  const portrait = { width: 2731, height: 4096 };
  const processed = { width: 1366, height: 2048 };
  assert.deepEqual(maskSize(portrait, processed, limits), portrait);
  assert.deepEqual(maskSize({ width: 4096, height: 2731 }, processed, limits), processed);
});
