import assert from "node:assert/strict";
import test from "node:test";
import { bitmapToPng, readAndCloseBitmap } from "./canvas.ts";

test("failed canvas draws release both the input bitmap and the backing canvas", async (t) => {
  const failure = new Error("canvas allocation failed");
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      drawImage: () => {
        throw failure;
      },
    }),
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { createElement: () => canvas },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "document", original);
    else Reflect.deleteProperty(globalThis, "document");
  });
  let closed = 0;
  const bitmap = {
    width: 1024,
    height: 768,
    close: () => {
      closed++;
    },
  } as ImageBitmap;
  assert.throws(() => readAndCloseBitmap(bitmap), failure);
  assert.deepEqual([closed, canvas.width, canvas.height], [1, 0, 0]);
  await assert.rejects(bitmapToPng(bitmap), failure);
  assert.deepEqual([closed, canvas.width, canvas.height], [2, 0, 0]);
});
