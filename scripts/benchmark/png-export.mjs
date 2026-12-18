// Run against the same local dev server before and after changing the encoder.
import assert from "node:assert/strict";
import { launchChrome } from "../chrome.mjs";

const browser = await launchChrome();
try {
  const page = await browser.newPage();
  await page.goto(new URL("/sample.jpg", process.argv[2] ?? "http://127.0.0.1:8080").href);
  const measurement = await page.evaluate(async () => {
    const { encodeExport } = await import("/src/lib/editor/export.ts");
    const { defaults } = await import("/src/lib/editor/model.ts");
    const canvas = document.createElement("canvas");
    canvas.width = 3000;
    canvas.height = 4000;
    const bitmap = await createImageBitmap(await (await fetch("/sample.jpg")).blob());
    canvas.getContext("2d").drawImage(bitmap, 300, 400, 2400, 3200);
    bitmap.close();
    const result = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    const source = new File([result], "subject.png", { type: "image/png" });
    const settings = { ...defaults, targetKB: Math.ceil(result.size / 1000) };
    const samples = [];
    for (let i = 0; i < 8; i++) {
      const start = performance.now();
      const encoded = await encodeExport({ result, source, settings });
      if (i) samples.push(performance.now() - start);
      if (
        !encoded.metTarget ||
        encoded.blob.size > settings.targetKB * 1000 ||
        encoded.width !== 3000 ||
        encoded.height !== 4000
      )
        throw new Error("Expected original dimensions within target");
    }
    return { bytes: result.size, samples, medianMs: samples.toSorted((a, b) => a - b)[3] };
  });
  assert.ok(measurement.medianMs > 0);
  console.log(browser.version(), measurement);
} finally {
  await browser.close();
}
