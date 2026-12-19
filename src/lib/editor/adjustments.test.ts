import assert from "node:assert/strict";
import test from "node:test";
import { backgroundCrop } from "./background-crop.ts";
import { passthrough } from "./export.ts";
import { defaults, historyLabel } from "./model.ts";
import { sessionSchema } from "./session.ts";
import { applyTone, neutralTone, subjectLooks } from "./subject-tone.ts";

test("looks preserve alpha and hidden colours, and Neutral leaves every byte alone", () => {
  const input = new Uint8ClampedArray([160, 90, 32, 255, 90, 52, 3, 81, 76, 49, 222, 0]);
  for (const { tone, name } of subjectLooks) {
    const data = input.slice();
    applyTone(data, tone);
    assert.equal(data[3], 255);
    assert.deepEqual(data.slice(7), input.slice(7));
    if (name === "Neutral") assert.deepEqual(data, input);
    else assert.notDeepEqual(data, input);
    if (name === "Mono") assert.ok(data[0] === data[1] && data[1] === data[2]);
  }
});

test("every manual tone adjustment disables the transparent PNG shortcut unless bypassed", () => {
  for (const key of Object.keys(neutralTone)) {
    const settings = { ...defaults, [key]: 1 };
    assert.equal(passthrough(settings), false, key);
    assert.equal(passthrough({ ...settings, toneEnabled: false }), true, key);
  }
  const sample = new Uint8ClampedArray([70, 100, 150, 255]);
  applyTone(sample, { ...neutralTone, exposure: 1 });
  assert.deepEqual([...sample], [140, 200, 255, 255]);
  assert.equal(historyLabel("a:exposure,contrast,saturation,warmth,toneEnabled"), "Subject look");
});

test("background crop stays inside the image for wide, tall and zoomed canvases", () => {
  assert.deepEqual(backgroundCrop(2, 1, defaults), { x: 0.25, y: 0, width: 0.5, height: 1 });
  assert.deepEqual(
    backgroundCrop(1, 2, { ...defaults, backgroundZoom: 200, backgroundX: 0, backgroundY: 100 }),
    { x: 0, y: 0.75, width: 0.5, height: 0.25 },
  );
  for (const aspect of [0.1, 0.75, 1, 3, 10]) {
    const crop = backgroundCrop(aspect, 1.5, {
      ...defaults,
      backgroundZoom: 300,
      backgroundX: 100,
      backgroundY: 100,
    });
    assert.equal(crop.x + crop.width, 1);
    assert.equal(crop.y + crop.height, 1);
    assert.ok(Math.abs((crop.width * aspect) / crop.height - 1.5) < 1e-10);
  }
});

test("local workspace accepts adjusted values and rejects invalid tone or crop values", () => {
  const settings = {
    ...defaults,
    ...subjectLooks[2].tone,
    backgroundZoom: 220,
    backgroundMirror: true,
    backgroundY: 0,
  };
  const saved = (patch = {}) =>
    sessionSchema.safeParse({
      version: 2,
      savedAt: 1,
      activeIndex: 0,
      items: [
        {
          name: "sample.png",
          source: new Blob(["image"]),
          result: null,
          width: 10,
          height: 10,
          settings: { ...settings, ...patch },
        },
      ],
    });
  const parsed = saved();
  assert.ok(parsed.success);
  assert.deepEqual(parsed.data.items[0]?.settings, settings);
  for (const patch of [
    { exposure: 2.1 },
    { backgroundX: -1 },
    { backgroundZoom: 0 },
    { warmth: 110 },
    { toneEnabled: 1 },
  ])
    assert.equal(saved(patch).success, false);
});
