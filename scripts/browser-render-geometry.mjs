// npm run dev must be running at APP_URL: these checks import the editor modules through the
// dev server. They decode rendered pixels and downloads for the second audit's rendering
// findings: sheet tiles larger than their cell, explicit sizes on the trim preset, the mask
// and edge inspection views, and blur strength across preview and export sizes.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { launchChrome } from "./chrome.mjs";
import { appCandidates, e2eUrl } from "./app-url.mjs";
import { requireCutout } from "./require-server.mjs";

const appUrl = (await requireCutout(appCandidates("http://127.0.0.1:8080/"))).replace(/\/$/, "");
let browser, page;

beforeEach(async () => {
  browser = await launchChrome();
  page = await browser.newPage();
  page.setDefaultTimeout(20_000);
  await page.goto(e2eUrl(appUrl));
  await page.waitForFunction(() => Boolean(window.__cutoutTest?.useWorkspace));
  // Helpers shared by every check, defined once in the page.
  await page.evaluate(() => {
    const t = (window.__render = {});
    t.png = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    /** A subject with a red left half and a blue right half, inside transparent margins. */
    t.halves = async (width, height, box) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ff0000";
      ctx.fillRect(box.x, box.y, Math.floor(box.width / 2), box.height);
      ctx.fillStyle = "#0000ff";
      ctx.fillRect(
        box.x + Math.floor(box.width / 2),
        box.y,
        box.width - Math.floor(box.width / 2),
        box.height,
      );
      const blob = await t.png(canvas);
      return { result: blob, source: new File([blob], "halves.png", { type: "image/png" }) };
    };
    t.decode = async (blob) => {
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      return ctx;
    };
    /** Opaque red and blue pixel counts inside a rectangle. */
    t.count = (ctx, x, y, w, h) => {
      const data = ctx.getImageData(x, y, w, h).data;
      let red = 0,
        blue = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 250) continue;
        if (data[i] > 200 && data[i + 2] < 60) red++;
        else if (data[i + 2] > 200 && data[i] < 60) blue++;
      }
      return { red, blue };
    };
  });
});
afterEach(async () => {
  await browser?.close();
});

for (const kind of ["sprite", "contact"]) {
  test(`${kind} sheet fits an 800 × 400 subject into a 128 px cell without clipping`, async () => {
    // Given an 800 × 400 cutout, half red and half blue, much larger than the cell.
    const report = await page.evaluate(
      async ({ base, kind }) => {
        const t = window.__render;
        const { renderSheet } = await import(`${base}/src/lib/editor/sheet.ts`);
        const { defaults } = await import(`${base}/src/lib/editor/model.ts`);
        const item = await t.halves(800, 400, { x: 0, y: 0, width: 800, height: 400 });

        // When the real renderer builds the sheet.
        const sheet = await renderSheet([{ ...item, name: "halves.png", settings: defaults }], {
          kind,
          cell: 128,
          labels: false,
        });
        const ctx = await t.decode(sheet.blob);
        const frame = sheet.atlas ? Object.values(sheet.atlas)[0] : null;
        const area = frame ?? { x: 0, y: 0, w: sheet.width, h: sheet.height };
        return { frame, ...t.count(ctx, area.x, area.y, area.w, area.h) };
      },
      { base: appUrl, kind },
    );

    // Then the frame keeps the 2:1 shape and both halves arrive in similar amounts.
    if (report.frame) {
      assert.equal(report.frame.w, 128, JSON.stringify(report));
      assert.equal(report.frame.h, 64, JSON.stringify(report));
    }
    assert.ok(report.red > 3000 && report.blue > 3000, JSON.stringify(report));
    const balance = report.red / report.blue;
    assert.ok(balance > 0.9 && balance < 1.1, JSON.stringify(report));
  });
}

test("trim with an explicit 160 × 80 size downloads at that size with both ends visible", async () => {
  // Given a subject with transparent, off-grid margins and the trim preset at 160 × 80.
  const report = await page.evaluate(async (base) => {
    const t = window.__render;
    const { encodeExport } = await import(`${base}/src/lib/editor/export.ts`);
    const { defaults, presetPatch } = await import(`${base}/src/lib/editor/model.ts`);
    const item = await t.halves(800, 400, { x: 37, y: 23, width: 700, height: 330 });
    const settings = {
      ...defaults,
      ...presetPatch("trim"),
      trimPadding: 24,
      exportWidth: 160,
      exportHeight: 80,
    };

    // When the image is exported.
    const exported = await encodeExport({ ...item, settings });
    const ctx = await t.decode(exported.blob);
    const { width, height } = ctx.canvas;
    return {
      width,
      height,
      reported: [exported.width, exported.height],
      left: t.count(ctx, 0, 0, width / 2, height),
      right: t.count(ctx, width / 2, 0, width / 2, height),
    };
  }, appUrl);

  // Then the PNG measures exactly 160 × 80 and holds the red end and the blue end.
  assert.deepEqual([report.width, report.height], [160, 80]);
  assert.deepEqual(report.reported, [160, 80]);
  assert.ok(report.left.red > 1500 && report.left.blue === 0, JSON.stringify(report));
  assert.ok(report.right.blue > 1500 && report.right.red === 0, JSON.stringify(report));
});

test("the size fields show the automatic trim size the download measures", async () => {
  // Given a finished 2400 × 1200 cutout with an off-grid subject and the trim preset.
  await page.evaluate(async () => {
    const t = window.__render;
    const { defaults, presetPatch } = await import("/src/lib/editor/model.ts");
    const item = await t.halves(2400, 1200, { x: 113, y: 71, width: 2077, height: 993 });
    const store = window.__cutoutTest.useWorkspace;
    store.setState({
      items: [
        {
          id: "trim",
          name: "halves.png",
          source: item.source,
          sourceUrl: URL.createObjectURL(item.source),
          preview: null,
          resultBlob: item.result,
          resultUrl: URL.createObjectURL(item.result),
          width: 2400,
          height: 1200,
          status: "done",
        },
      ],
      activeId: "trim",
      phase: "result",
      settings: { trim: { ...defaults, ...presetPatch("trim"), trimPadding: 24 } },
      errorMessage: null,
    });
    window.__trimItem = item;
  });
  await page.getByRole("button", { name: "Adjust", exact: true }).click();
  const width = page.getByRole("spinbutton", { name: "Width" });
  const height = page.getByRole("spinbutton", { name: "Height" });
  // The sheet stays inert while it slides in; then the measured trim size arrives.
  await page.waitForFunction(() => {
    const input = document.querySelector(".export-size input");
    return input?.value === String(2077 + 48) && !input.closest("[inert]");
  });
  const shown = [Number(await width.inputValue()), Number(await height.inputValue())];

  // When the same image downloads with no size typed, and after a width is typed.
  const download = await page.evaluate(async () => {
    const { encodeExport } = await import("/src/lib/editor/export.ts");
    const { activeSettings } = await import("/src/lib/editor/state.ts");
    const settings = activeSettings(window.__cutoutTest.useWorkspace.getState());
    const exported = await encodeExport({ ...window.__trimItem, settings });
    return [exported.width, exported.height];
  });
  await page.locator("#cutout-adjust:not([inert])").waitFor();
  await width.focus();
  await page.keyboard.press("Tab");
  const untouched = await page.evaluate(() => {
    const s = window.__cutoutTest.useWorkspace.getState().settings.trim;
    return [s.exportWidth, s.exportHeight];
  });
  await width.fill("1000");
  await width.press("Enter");
  const typed = await page.evaluate(() => {
    const s = window.__cutoutTest.useWorkspace.getState().settings.trim;
    return [s.exportWidth, s.exportHeight];
  });

  // Then the fields match the decoded export, tabbing through keeps the size automatic,
  // and a typed width keeps the trim crop's shape rather than the source's 2:1.
  assert.deepEqual(shown, [2077 + 48, 993 + 48]);
  assert.deepEqual(download, shown);
  assert.deepEqual(untouched, [null, null]);
  assert.deepEqual(typed, [1000, Math.round(1000 / ((2077 + 48) / (993 + 48)))]);
});

test("mask and edge renders keep foreground, background and edge distinct", async () => {
  // Given opaque, half-transparent and transparent thirds over a solid colour background.
  const report = await page.evaluate(async (base) => {
    const t = window.__render;
    const { renderCanvas } = await import(`${base}/src/lib/editor/render.ts`);
    const { defaults } = await import(`${base}/src/lib/editor/model.ts`);
    const canvas = document.createElement("canvas");
    canvas.width = 300;
    canvas.height = 100;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "rgb(200, 40, 40)";
    ctx.fillRect(0, 0, 100, 100);
    ctx.fillStyle = "rgba(200, 40, 40, 0.5)";
    ctx.fillRect(100, 0, 100, 100);
    const blob = await t.png(canvas);
    const input = {
      result: blob,
      source: new File([blob], "thirds.png", { type: "image/png" }),
      settings: { ...defaults, background: { type: "color", color: "#2266ff" } },
    };
    const sample = async (mode) => {
      const view = await renderCanvas(input, { mode, maxSide: 300 });
      const data = view.getContext("2d").getImageData(0, 0, 300, 100).data;
      const at = (x) => Array.from(data.slice((50 * 300 + x) * 4, (50 * 300 + x) * 4 + 4));
      return { opaque: at(50), half: at(150), clear: at(250) };
    };
    return { mask: await sample("mask"), edge: await sample("edge") };
  }, appUrl);

  // Then the mask layer carries the subject's alpha, and the edge view is opaque with only
  // the partly transparent pixels lit.
  const { mask, edge } = report;
  assert.deepEqual(mask.opaque, [255, 255, 255, 255], JSON.stringify(report));
  assert.ok(Math.abs(mask.half[3] - 128) <= 3, JSON.stringify(report));
  assert.equal(mask.clear[3], 0, JSON.stringify(report));
  assert.deepEqual(edge.opaque, [0, 0, 0, 255], JSON.stringify(report));
  assert.deepEqual(edge.half, [255, 255, 255, 255], JSON.stringify(report));
  assert.deepEqual(edge.clear, [0, 0, 0, 255], JSON.stringify(report));
});

test("the stage shows a grey ramp in mask view and a lit band in edge view", async () => {
  // Given a finished cutout with opaque, half-transparent and transparent thirds and a colour
  // background, so a stray plate would be visible.
  await page.evaluate(async () => {
    const t = window.__render;
    const { defaults } = await import("/src/lib/editor/model.ts");
    const canvas = document.createElement("canvas");
    canvas.width = 600;
    canvas.height = 200;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "rgb(200, 40, 40)";
    ctx.fillRect(0, 0, 200, 200);
    ctx.fillStyle = "rgba(200, 40, 40, 0.5)";
    ctx.fillRect(200, 0, 200, 200);
    const blob = await t.png(canvas);
    const file = new File([blob], "thirds.png", { type: "image/png" });
    window.__cutoutTest.useWorkspace.setState({
      items: [
        {
          id: "thirds",
          name: file.name,
          source: file,
          sourceUrl: URL.createObjectURL(file),
          preview: null,
          resultBlob: blob,
          resultUrl: URL.createObjectURL(blob),
          width: 600,
          height: 200,
          status: "done",
        },
      ],
      activeId: "thirds",
      phase: "result",
      settings: { thirds: { ...defaults, background: { type: "color", color: "#2266ff" } } },
      errorMessage: null,
    });
  });
  const stage = page.locator(".stage-media");
  await stage.waitFor();

  const shoot = async (mode) => {
    // When the inspection mode is switched and its preview has settled.
    await page.evaluate((mode) => {
      const store = window.__cutoutTest.useWorkspace;
      store.getState().setInspectMode(mode);
    }, mode);
    await page.waitForFunction(
      (mode) => {
        const s = window.__cutoutTest.useWorkspace.getState();
        return (
          s.inspectMode === mode &&
          !s.previewBusy &&
          (mode === "mask" ? Boolean(s.previewUrl) : Boolean(s.previewBitmap))
        );
      },
      mode,
      { timeout: 10_000 },
    );
    await page.waitForTimeout(400);
    const shot = (await stage.screenshot()).toString("base64");
    return page.evaluate(
      async ({ shot, mode }) => {
        const bitmap = await createImageBitmap(
          await (await fetch(`data:image/png;base64,${shot}`)).blob(),
        );
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(bitmap, 0, 0);
        // The 3:1 image is contained in the stage box.
        const scale = Math.min(bitmap.width / 600, bitmap.height / 200);
        const ox = (bitmap.width - 600 * scale) / 2,
          oy = (bitmap.height - 200 * scale) / 2;
        const at = (x) =>
          Array.from(
            ctx.getImageData(Math.round(ox + x * scale), Math.round(oy + 100 * scale), 1, 1).data,
          );
        const stage = document.querySelector(".stage-media");
        return {
          mode,
          gpu: stage?.getAttribute("data-gpu") ?? "dom",
          masking: stage?.getAttribute("data-masking") ?? null,
          opaque: at(100),
          half: at(300),
          clear: at(500),
        };
      },
      { shot, mode },
    );
  };

  const mask = await shoot("mask");
  const edge = await shoot("edge");
  console.log("stage inspection samples", JSON.stringify({ mask, edge }));
  const grey = (px) => (px[0] + px[1] + px[2]) / 3;

  // Then the mask view shows light subject, dark background and a middle grey edge; the edge
  // view lights only the half-transparent third.
  assert.equal(mask.masking, "true");
  assert.ok(grey(mask.opaque) > 220, JSON.stringify(mask));
  assert.ok(grey(mask.clear) < 40, JSON.stringify(mask));
  assert.ok(grey(mask.half) > 90 && grey(mask.half) < 170, JSON.stringify(mask));
  assert.ok(grey(edge.opaque) < 30, JSON.stringify(edge));
  assert.ok(grey(edge.clear) < 30, JSON.stringify(edge));
  assert.ok(grey(edge.half) > 225, JSON.stringify(edge));
});

test("background blur covers the same share of the image in preview and export", async () => {
  // Given a hard black/white source behind a small subject, with blur 28 and automatic size.
  const report = await page.evaluate(async (base) => {
    const t = window.__render;
    const { renderCanvas } = await import(`${base}/src/lib/editor/render.ts`);
    const { MATTE_PREVIEW_MAX } = await import(`${base}/src/lib/editor/canvas.ts`);
    const { defaults } = await import(`${base}/src/lib/editor/model.ts`);
    const photo = document.createElement("canvas");
    photo.width = 2400;
    photo.height = 1200;
    const pctx = photo.getContext("2d");
    pctx.fillStyle = "#000";
    pctx.fillRect(0, 0, 1200, 1200);
    pctx.fillStyle = "#fff";
    pctx.fillRect(1200, 0, 1200, 1200);
    const sourceBlob = await t.png(photo);
    const cut = document.createElement("canvas");
    cut.width = 2400;
    cut.height = 1200;
    const cctx = cut.getContext("2d");
    cctx.fillStyle = "#f00";
    cctx.fillRect(100, 100, 40, 40);
    const input = {
      result: await t.png(cut),
      source: new File([sourceBlob], "split.png", { type: "image/png" }),
      settings: { ...defaults, background: { type: "blur" }, blurAmount: 28 },
    };
    // Width of the soft transition on the middle row, as a share of the canvas width.
    const spread = (canvas) => {
      const row = canvas
        .getContext("2d")
        .getImageData(0, Math.floor(canvas.height / 2), canvas.width, 1).data;
      let soft = 0;
      for (let i = 0; i < row.length; i += 4) if (row[i] > 25 && row[i] < 230) soft++;
      return soft / canvas.width;
    };

    // When the preview size and the full export size are rendered.
    const preview = await renderCanvas(input, { maxSide: 1200, matteMaxSide: MATTE_PREVIEW_MAX });
    const full = await renderCanvas(input);
    const out = {
      preview: { width: preview.width, spread: spread(preview) },
      full: { width: full.width, spread: spread(full) },
    };
    preview.width = full.width = 0;
    return out;
  }, appUrl);

  // Then the blur spans the same fraction of the image at both sizes.
  assert.equal(report.preview.width, 1200, JSON.stringify(report));
  assert.equal(report.full.width, 2400, JSON.stringify(report));
  assert.ok(report.full.spread > 0.01, JSON.stringify(report));
  const ratio = report.preview.spread / report.full.spread;
  assert.ok(ratio > 0.8 && ratio < 1.25, JSON.stringify(report));
});

test("trim padding keeps its share of the image in the capped preview", async () => {
  // Given a 2400 × 1200 off-grid subject with 24 px trim padding.
  const report = await page.evaluate(async (base) => {
    const t = window.__render;
    const { renderCanvas } = await import(`${base}/src/lib/editor/render.ts`);
    const { MATTE_PREVIEW_MAX } = await import(`${base}/src/lib/editor/canvas.ts`);
    const { defaults, presetPatch } = await import(`${base}/src/lib/editor/model.ts`);
    const item = await t.halves(2400, 1200, { x: 113, y: 71, width: 2077, height: 993 });
    const input = { ...item, settings: { ...defaults, ...presetPatch("trim"), trimPadding: 24 } };
    // Left margin before the first opaque pixel on the middle row, as a share of the width.
    const measure = (canvas) => {
      const row = canvas
        .getContext("2d")
        .getImageData(0, Math.floor(canvas.height / 2), canvas.width, 1).data;
      let first = 0;
      while (first < canvas.width && row[first * 4 + 3] < 128) first++;
      return { width: canvas.width, height: canvas.height, margin: first / canvas.width };
    };

    // When it renders at preview size from the capped matte, and at full size.
    const preview = await renderCanvas(input, { maxSide: 1200, matteMaxSide: MATTE_PREVIEW_MAX });
    const full = await renderCanvas(input);
    const out = { preview: measure(preview), full: measure(full) };
    preview.width = full.width = 0;
    return out;
  }, appUrl);

  // Then the full render is the crop, and the preview has the same shape and margin share.
  const { preview, full } = report;
  assert.deepEqual([full.width, full.height], [2077 + 48, 993 + 48], JSON.stringify(report));
  assert.equal(preview.width, 1200, JSON.stringify(report));
  assert.ok(
    Math.abs(preview.width / preview.height - full.width / full.height) < 0.01,
    JSON.stringify(report),
  );
  assert.ok(Math.abs(preview.margin - full.margin) < 0.002, JSON.stringify(report));
});
