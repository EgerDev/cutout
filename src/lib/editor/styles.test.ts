import assert from "node:assert/strict";
import { test } from "node:test";
import { defaults, type EditSettings } from "./model.ts";
import { editorActions, editorDefaults, type Get, type Set } from "./state.ts";
import { applyStyleTo, makeStyle, readStyles, STYLE_LIMIT } from "./styles.ts";

const studio: EditSettings = {
  ...defaults,
  exposure: 0.7,
  warmth: 15,
  contrast: 12,
  saturation: -10,
  preset: "portrait",
  padding: 15,
  exportWidth: 960,
  exportHeight: 1200,
  positionY: 75,
  flipX: true,
  background: { type: "gradient", from: "#aacc00", to: "#001122", angle: 157 },
  strokes: [{ mode: "erase", size: 0.1, points: [{ x: 0.4, y: 0.6 }] }],
  hints: [{ kind: "keep", size: 0.1, points: [{ x: 0.1, y: 0.8 }] }],
  backgroundBlob: new Blob(["private"]),
  backgroundImageUrl: "blob:private",
};

test("only named light, framing and background settings survive a round trip", () => {
  const entry = makeStyle("  Studio  ", studio);
  const raw = JSON.stringify([entry]);
  assert.doesNotMatch(
    raw,
    /blob|private|url|stroke|hint|source|watermark|metadata|quality|format/i,
  );
  const [restored] = readStyles(raw);
  assert.deepEqual(restored, entry);
  assert.equal(entry.name, "Studio");
  const result = applyStyleTo(defaults, restored!);
  for (const key of Object.keys(entry.settings) as (keyof EditSettings)[])
    assert.deepEqual(result[key], studio[key]);
  assert.equal(result.strokes, defaults.strokes);
  assert.equal(result.hints, defaults.hints);
});

test("untrusted local data cannot inject edits, URLs, oversized dimensions or invalid colours", () => {
  const style = makeStyle("Studio", studio);
  const invalid = (patch: object) =>
    readStyles(JSON.stringify([{ name: style.name, settings: { ...style.settings, ...patch } }]));
  for (const patch of [
    { exposure: 3 },
    { exportWidth: 4097 },
    { exportHeight: 1.1 },
    { preset: "custom" },
    { background: { type: "image", url: "https://example.invalid/" } },
    { background: { type: "color", color: "url(https://example.invalid/)" } },
  ])
    assert.throws(() => invalid(patch));
  assert.deepEqual(invalid({ strokes: studio.strokes, backgroundImageUrl: "blob:external" }), [
    style,
  ]);
  assert.throws(() => makeStyle("  ", studio));
  assert.throws(() => makeStyle("x".repeat(49), studio));
  assert.throws(() =>
    makeStyle("Image", { ...studio, background: { type: "image", url: "blob:private" } }),
  );
  assert.throws(() => readStyles(JSON.stringify([style, style])));
  assert.throws(() =>
    readStyles(
      JSON.stringify(
        Array.from({ length: STYLE_LIMIT + 1 }, (_, i) => ({ ...style, name: String(i) })),
      ),
    ),
  );
});

test("solid, blur and transparent styles retain target-specific edits and handle JPEG", () => {
  const apply = (patch: Partial<EditSettings>) =>
    applyStyleTo(
      { ...studio, exportFormat: "jpeg" },
      makeStyle("Style", { ...defaults, ...patch }),
    );
  const solid = apply({ background: { type: "color", color: "#123abc" } });
  assert.equal(solid.customColor, "#123abc");
  assert.equal(solid.exportFormat, "jpeg");
  assert.equal(solid.strokes, studio.strokes);
  assert.equal(solid.hints, studio.hints);
  assert.equal(solid.backgroundBlob, studio.backgroundBlob);
  const blurred = apply({ background: { type: "blur" }, blurAmount: 52, blurDepth: true });
  assert.equal(blurred.blurAmount, 52);
  assert.equal(blurred.blurDepth, true);
  assert.equal(apply({}).exportFormat, "png");
});

function workspace() {
  const result = new Blob();
  let state = {
    ...editorDefaults,
    items: [
      { id: "a", status: "done", resultBlob: result },
      { id: "b", status: "done", resultBlob: new Blob() },
    ],
    activeId: "a",
    settings: { a: defaults, b: studio },
  } as unknown as ReturnType<Get>;
  const set: Set = (patch) => {
    state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  };
  const get = () => state;
  return { ...editorActions(get, set), get, result };
}

test("batch styles are one undo step and active styles leave neighbours alone", () => {
  const { get, applyStyle, undo, redo } = workspace();
  const original = get().settings;
  applyStyle(makeStyle("Studio", studio), "active");
  assert.equal(get().settings.b, original.b);
  const active = get().settings;
  applyStyle(makeStyle("Bright", { ...defaults, warmth: 40 }), "batch");
  assert.deepEqual(
    Object.values(get().settings).map((s) => s.warmth),
    [40, 40],
  );
  assert.equal(get().settings.b.strokes, studio.strokes);
  assert.equal(get().settings.a.strokes, defaults.strokes);
  assert.equal(get().past.length, 2);
  undo();
  assert.equal(get().settings, active);
  undo();
  assert.equal(get().settings, original);
  redo();
  assert.equal(get().settings, active);
});

test("a variant can only restore to its original active cutout and participates in undo", () => {
  const { get, result, restoreVariant, undo, redo } = workspace();
  const settings = { ...defaults, warmth: 15, strokes: studio.strokes };
  restoreVariant({ id: "b", result: get().items[1]!.resultBlob!, settings });
  restoreVariant({ id: "a", result: new Blob(), settings });
  assert.equal(get().past.length, 0);
  restoreVariant({ id: "a", result, settings });
  assert.equal(get().settings.a, settings);
  assert.equal(get().items[0]!.resultBlob, result);
  assert.equal(get().settings.b, studio);
  undo();
  assert.equal(get().settings.a, defaults);
  redo();
  assert.equal(get().settings.a, settings);
});
